
/* ===================== Phone notifications (2 Dec 2026): OneSignal web push =====================
 * Lives at the end of Code.gs in the portal script. Wired in doPost just before the cz2 line:
 *   if (a === 'pushId' || a === 'pushTest' || a === 'pushOn') return json_(push_(me, a));
 * - The REST API key is a Script property, ONESIGNAL_KEY. Harvey pastes it (Project Settings > Script properties). Never put it in code.
 * - Each person has a private random "Push ID" (extra column on the Users tab). The portal page logs their device in to OneSignal with it.
 * - Anything that wants to notify someone adds a row to the "Push queue" tab of the Team Portal sheet:
 *     When | To | Title | Body | URL | Any hour | Sent
 *   To = emails and/or "tab:<call list tab>" separated by commas. The view tracker and the Nuvora dialler write rows there
 *   (they can't call OneSignal themselves without new Google permissions). pushPump() runs every minute and sends them.
 * - Quiet hours: nothing before 8am or after 8pm UK unless "Any hour" is TRUE (Nuvora call-backs follow US hours).
 * - Run installPush() once from the editor to start the 1-minute pump.
 */
var PUSH_APP = '2fad0e35-0a41-43c1-adbf-bc714abd54da';
var PUSH_HEAD = ['When', 'To', 'Title', 'Body', 'URL', 'Any hour', 'Sent'];

function pushCol_(sh) {
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); }), c = head.indexOf('Push ID');
  if (c === -1) { c = head.length; sh.getRange(1, c + 1).setValue('Push ID').setFontWeight('bold'); }
  return c + 1;
}
/** { email: pushId } for everyone who has one. make = an email to create an ID for if it has none. */
function pushIds_(make) {
  var sh = sheet_('Users'), col = pushCol_(sh), v = sh.getDataRange().getValues(), out = {};
  make = cleanEmail_(make || '');
  for (var i = 1; i < v.length; i++) {
    var e = cleanEmail_(v[i][0]); if (!e) continue;
    var id = String(v[i][col - 1] || '').trim();
    if (!id && e === make) { id = Utilities.getUuid(); sh.getRange(i + 1, col).setValue(id); }
    if (id) out[e] = id;
  }
  return out;
}
function push_(me, a) {
  if (a === 'pushId') { var id = pushIds_(me.Email)[cleanEmail_(me.Email)]; return id ? { ok: true, id: id } : { ok: false, error: 'No login found.' }; }
  if (a === 'pushOn') {   // 27 Dec: the first time someone turns their alerts on, Harvey gets a buzz so he can message them while they're on it
    var u = findUser_(me.Email) || {}, was = String(u['Alerts on'] || '').trim();
    if (!was) { userColSet_(me.Email, 'Alerts on', new Date()); log_(me.Email, 'alerts on', ''); if (!isAdmin_(me)) pushQueue_().appendRow([new Date(), ADMIN_EMAIL, 'Alerts on', String(u.Name || me.Email).trim().split(/\s+/)[0] + ' just turned their alerts on. Good time to message them.', SITE_LOGIN + '#team', true, '']); }
    return { ok: true, first: !was };
  }
  if (a === 'pushTest') { var r = pushSend_([me.Email], 'Maystone', 'Test: your notifications are working 👍', SITE_LOGIN); return r.ok ? { ok: true } : r; }
  return { ok: false, error: 'Unknown action.' };
}
/** Sends one notification to these logins (emails). Returns { ok, error? }. */
function pushSend_(emails, title, body, url) {
  var key = PropertiesService.getScriptProperties().getProperty('ONESIGNAL_KEY');
  if (!key) return { ok: false, error: 'Notifications aren\'t switched on yet (Harvey needs to add the key).' };
  var ids = pushIds_(), to = [];
  (emails || []).forEach(function (e) { var id = ids[cleanEmail_(e)]; if (id && to.indexOf(id) === -1) to.push(id); });
  if (!to.length) return { ok: false, error: 'Nobody on that list has notifications set up.' };
  try {
    var res = UrlFetchApp.fetch('https://api.onesignal.com/notifications?c=push', { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Key ' + key },
      payload: JSON.stringify({ app_id: PUSH_APP, target_channel: 'push', include_aliases: { external_id: to }, headings: { en: String(title || 'Maystone').slice(0, 60) }, contents: { en: String(body || '').slice(0, 180) }, url: url || SITE_LOGIN, priority: /#nvcall/.test(url || '') ? 10 : 5, ttl: /#nvcall/.test(url || '') ? 60 : 86400 }) });
    var code = res.getResponseCode();
    if (code >= 300) return { ok: false, error: 'OneSignal said ' + code + ': ' + res.getContentText().slice(0, 160) };
    return { ok: true };
  } catch (e) { return { ok: false, error: String(e && e.message || e).slice(0, 160) }; }
}
function pushQueue_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Push queue');
  if (!sh) { sh = ss.insertSheet('Push queue'); sh.getRange(1, 1, 1, PUSH_HEAD.length).setValues([PUSH_HEAD]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
/** Every minute: sends the waiting rows in "Push queue". Old rows (10+ min) are marked expired, never sent late. */
function pushPump() {
  var sh = SpreadsheetApp.getActive().getSheetByName('Push queue'); if (!sh) return;
  var last = sh.getLastRow(); if (last < 2) return;
  var from = Math.max(2, last - 59), v = sh.getRange(from, 1, last - from + 1, PUSH_HEAD.length).getValues(), todo = [];
  for (var i = 0; i < v.length; i++) if (!String(v[i][6]).trim() && String(v[i][1]).trim()) todo.push(i);
  if (!todo.length) return;
  var lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return;
  try {
    var now = new Date(), hr = Number(Utilities.formatDate(now, 'Europe/London', 'H')), tabs = null;
    todo.forEach(function (i) {
      var r = v[i], cell = sh.getRange(from + i, 7);
      if (String(cell.getValue()).trim()) return;   // another run got there first
      var when = r[0] instanceof Date ? r[0].getTime() : 0, any = r[5] === true || /^(true|yes)$/i.test(String(r[5]));
      if (!when || now.getTime() - when > 10 * 60000) { cell.setValue('expired'); return; }
      if (!any && (hr < 8 || hr >= 20)) { cell.setValue('quiet hours'); return; }
      var emails = [];
      String(r[1]).split(',').forEach(function (t) {
        t = t.trim(); if (!t) return;
        if (/^tab:/i.test(t)) {
          if (!tabs) { tabs = {}; table_('Users').forEach(function (u) { var k = String(u['Call list tab'] || '').trim().toLowerCase(); if (k && u.Status === 'Active') tabs[k] = cleanEmail_(u.Email); }); }
          var e = tabs[t.slice(4).trim().toLowerCase()]; if (e) emails.push(e);
        } else emails.push(cleanEmail_(t));
      });
      var res = pushSend_(emails, r[2], r[3], r[4]);
      cell.setValue(res.ok ? Utilities.formatDate(now, 'Europe/London', 'dd/MM HH:mm') : 'not sent: ' + String(res.error).slice(0, 120));
    });
  } finally { lock.releaseLock(); }
}
/** Run once from the editor: makes the queue tab and starts the 1-minute pump. Safe to run again. */
function installPush() {
  pushQueue_(); pushCol_(sheet_('Users'));
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'pushPump') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('pushPump').timeBased().everyMinutes(1).create();
  Logger.log('Push pump running every minute. Key set: ' + !!PropertiesService.getScriptProperties().getProperty('ONESIGNAL_KEY'));
}

/** 2 Dec: send the waiting pushes now instead of waiting for the 1-minute pump (used for "X is calling you now"). */
function pushFlush_() {
  var c = CacheService.getScriptCache(); if (c.get('pushFlush')) return { ok: true, note: 'just ran' }; c.put('pushFlush', '1', 2);
  pushPump();
  var sh = SpreadsheetApp.getActive().getSheetByName('Push queue'), last = sh ? sh.getLastRow() : 0, v = last > 1 ? String(sh.getRange(last, 7).getValue()) : '';
  var raw = last > 1 ? sh.getRange(last, 7).getValue() : '';   // Sheets turns the 'dd/MM HH:mm' stamp into a date
  return { ok: true, sent: raw instanceof Date || /^\d/.test(v), note: v };
}
