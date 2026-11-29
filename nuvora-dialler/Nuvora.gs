/**
 * Maystone – Nuvora dialler backend (29 Nov 2026).
 *
 * A separate Apps Script web app, so the live portal script is not touched. The portal page (maystone.uk/login)
 * sends the rep's normal portal session; this script checks it with the portal ("me") and then:
 *   - says whether the rep is on the Nuvora trial (Dialers tab), their US number and Calendly link
 *   - deals Nuvora leads to them (Leads tab, filled from Nuvora's weekly upload)
 *   - gives the browser a short-lived Telnyx login token for click-to-call (only when calling is allowed)
 *   - logs every call (who, when, how long, estimated cost) and every outcome
 * Calling rules: manual click-to-call only, one call at a time, nothing after 22:00 UK, only 8am-8pm in the
 * clinic's own time zone, max 3 tries per lead per day, and nobody but staff can dial until
 * Settings > "Live (agreement signed)" is Yes.
 *
 * Setup (Harvey):
 *   1. Run setup() once: creates the "Maystone – Nuvora dialler" sheet (Leads, Dialers, Calls, Settings).
 *   2. Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone. Approve the permissions.
 *   3. In the portal (Admin > Nuvora): paste the Telnyx API key, then press "Set up Telnyx" (creates the
 *      calling profile, the connection and one login per dialer, and links your US numbers to the dialers).
 */

var PORTAL_API = 'https://script.google.com/macros/s/AKfycbyTMyA_Ut2nhNpUGAPh0Yt-DcIBOSwLOyFFeKCAOWDEAsJX8HpJdHxuADivs71IWXY/exec';
var STAFF_EMAILS = ['harvey@maystone.uk'];
var UK = 'Europe/London';
var TX = 'https://api.telnyx.com/v2/';

var LEAD_HEAD = ['Lead ID', 'Clinic', 'Owner', 'Phone', 'Email', 'Website', 'City', 'State', 'Timezone', 'Nuvora notes', 'Week',
  'Assigned to', 'Assigned at', 'Status', 'Tries', 'Tries today', 'Last called', 'Call back at', 'Booked for', 'Rep notes',
  'Booked by', 'Booked on', 'Call with Fred (UK)', 'Fred call result',
  // 29 Nov v3: shared calendar + the rep's brief for the second call + what happened on it
  'Call with', 'Spoke to', 'Decision maker joining', 'Clinic size', 'Gets patients from', 'Current agency', 'Room for more',
  'Quiet days', 'Treatments to grow', 'What interested them', 'Worries raised', 'Best contact', 'Temperature', 'Brief for the call',
  'Second call notes', 'Next step'];
var BRIEF = { spoke: 'Spoke to', dm: 'Decision maker joining', size: 'Clinic size', source: 'Gets patients from', agency: 'Current agency',
  room: 'Room for more', quiet: 'Quiet days', grow: 'Treatments to grow', why: 'What interested them', worries: 'Worries raised',
  contact: 'Best contact', temp: 'Temperature', brief: 'Brief for the call' };
var CALL_HEAD = ['Call ID', 'Rep email', 'Rep', 'Lead ID', 'Clinic', 'To', 'From', 'Started', 'Answered', 'Ended', 'Seconds',
  'Billable mins', 'Est cost $', 'Telnyx call ID', 'Result', 'Practice'];
var DIALER_HEAD = ['Name', 'Email', 'On trial', 'US number', 'Calendly link', 'Telnyx credential ID', 'Notes'];
var SETTINGS = [
  ['Live (agreement signed)', 'No', 'Yes = trial dialers can call. Until then only staff can test.'],
  ['Partner name', 'Nuvora Scaling', 'Shown on the screen: "Calling for ..."'],
  ['UK cut-off hour', 22, 'No calls at or after this hour, UK time.'],
  ['Earliest hour (their time)', 8, 'No calls before this hour in the clinic\'s time zone.'],
  ['Latest hour (their time)', 20, 'No calls at or after this hour in the clinic\'s time zone.'],
  ['Max tries per lead per day', 3, ''],
  ['Leads per batch', 25, '"Get leads" gives a rep this many at a time.'],
  ['Cost per minute $', 0.009, 'Telnyx US outbound ~$0.007 + browser $0.002 (checked 29 Nov 2026).'],
  ['Number cost per month $', 1, 'Per US number.'],
  ['Partner share of costs', 0.5, '50/50 agreed 28 Nov 2026.'],
  ['Daily spend limit $', 10, 'Set on the Telnyx calling profile as a safety cap.'],
  ['Trades yes rate', 0.057, 'Previews booked per trade call dialled: 66 of 1,161 (our own data, 25 Nov 2026). Used to make the leaderboard fair across offers.'],
  ['Min dials before weighting', 200, 'Until Nuvora has this many real dials, a Nuvora booking scores the same as a preview.'],
  ['Second call with', 'Fred & Taiwo', 'Who takes the booked call. One name = one shared calendar. Comma-separated (e.g. Fred, Taiwo) = a calendar each.'],
  ['Slot minutes', 30, 'Length of each bookable slot. A slot can only be booked once per calendar.'],
  ['Slot days', 'Mon,Tue,Wed,Thu,Fri', 'Days the second call can be booked.'],
  ['First slot (UK)', '08:00', 'Harvey 29 Nov: 8am–10pm UK for now.'],
  ['Last slot (UK)', '21:30', 'Last slot START time, UK (21:30 so the call ends by 22:00).'],
  ['Days ahead to book', 14, 'How far ahead reps can book.']
];
var FRED_RESULTS = ['Booked', 'Held', 'No-show', 'Cancelled', 'Rescheduled', 'Closed'];
var FREE_RESULTS = ['Cancelled', 'Rescheduled'];   // these give the slot back
var STATUSES = ['New', 'No answer', 'Voicemail', 'Call back', 'Booked', 'Not interested', 'Wrong number', 'Do not call'];
var CLOSED = ['Booked', 'Not interested', 'Wrong number', 'Do not call', 'Duplicate'];

/* US state -> time zone (main zone for states that span two). */
var STATE_TZ = {
  AL: 'America/Chicago', AK: 'America/Anchorage', AZ: 'America/Phoenix', AR: 'America/Chicago', CA: 'America/Los_Angeles',
  CO: 'America/Denver', CT: 'America/New_York', DE: 'America/New_York', DC: 'America/New_York', FL: 'America/New_York',
  GA: 'America/New_York', HI: 'Pacific/Honolulu', ID: 'America/Boise', IL: 'America/Chicago', IN: 'America/Indiana/Indianapolis',
  IA: 'America/Chicago', KS: 'America/Chicago', KY: 'America/New_York', LA: 'America/Chicago', ME: 'America/New_York',
  MD: 'America/New_York', MA: 'America/New_York', MI: 'America/Detroit', MN: 'America/Chicago', MS: 'America/Chicago',
  MO: 'America/Chicago', MT: 'America/Denver', NE: 'America/Chicago', NV: 'America/Los_Angeles', NH: 'America/New_York',
  NJ: 'America/New_York', NM: 'America/Denver', NY: 'America/New_York', NC: 'America/New_York', ND: 'America/Chicago',
  OH: 'America/New_York', OK: 'America/Chicago', OR: 'America/Los_Angeles', PA: 'America/New_York', RI: 'America/New_York',
  SC: 'America/New_York', SD: 'America/Chicago', TN: 'America/Chicago', TX: 'America/Chicago', UT: 'America/Denver',
  VT: 'America/New_York', VA: 'America/New_York', WA: 'America/Los_Angeles', WV: 'America/New_York', WI: 'America/Chicago',
  WY: 'America/Denver', PR: 'America/Puerto_Rico'
};
var STATE_NAMES = { alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
  'district of columbia': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS',
  kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS',
  missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI',
  'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA',
  'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY', 'puerto rico': 'PR' };

/* ---------------- setup ---------------- */
function setup() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('SHEET_ID'), ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create('Maystone – Nuvora dialler'); p.setProperty('SHEET_ID', ss.getId()); }
  tab_(ss, 'Leads', LEAD_HEAD);
  var d = tab_(ss, 'Dialers', DIALER_HEAD);
  if (d.getLastRow() < 2) d.getRange(2, 1, 3, 3).setValues([['Anil', '', true], ['Gabriel', '', true], ['Kyle', '', true]]);   // 29 Nov: Dylan off Nuvora, Kyle on
  tab_(ss, 'Calls', CALL_HEAD);
  var s = tab_(ss, 'Settings', ['Setting', 'Value', 'What it does']);
  var have = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; }) : [];
  SETTINGS.forEach(function (row) { if (have.indexOf(row[0]) === -1) s.appendRow(row); });
  return 'Ready: ' + ss.getUrl();
}
function tab_(ss, name, head) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var cur = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  head.forEach(function (h) { if (cur.indexOf(h) === -1) { cur.push(h); sh.getRange(1, cur.length).setValue(h); } });
  sh.getRange(1, 1, 1, cur.length).setFontWeight('bold'); sh.setFrozenRows(1);
  return sh;
}
function ss_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')); }
function settings_() {
  var c = CacheService.getScriptCache(), hit = c.get('settings'); if (hit) return JSON.parse(hit);
  var o = {}; SETTINGS.forEach(function (r) { o[r[0]] = r[1]; });
  var s = ss_().getSheetByName('Settings'); if (s && s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().forEach(function (r) { if (r[0]) o[r[0]] = r[1]; });
  c.put('settings', JSON.stringify(o), 120); return o;
}
function rows_(sh) {
  var lr = sh.getLastRow(), lc = sh.getLastColumn(); if (lr < 2) return { head: sh.getRange(1, 1, 1, lc).getValues()[0].map(String), rows: [] };
  var v = sh.getRange(1, 1, lr, lc).getValues(), head = v[0].map(String);
  return { head: head, rows: v.slice(1).map(function (r, i) { var o = { _row: i + 2 }; head.forEach(function (h, c) { if (h) o[h] = r[c]; }); return o; }) };
}
function setCells_(sh, head, row, obj) { Object.keys(obj).forEach(function (k) { var c = head.indexOf(k); if (c !== -1) sh.getRange(row, c + 1).setValue(obj[k]); }); }

/* ---------------- who is calling ---------------- */
function who_(session) {
  if (!session) return null;
  var key = 'who:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(session))).slice(0, 40);
  var c = CacheService.getScriptCache(), hit = c.get(key); if (hit) return JSON.parse(hit);
  var res = UrlFetchApp.fetch(PORTAL_API, { method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true, followRedirects: true,
    payload: JSON.stringify({ action: 'me', session: session }) });
  var m = null; try { m = JSON.parse(res.getContentText()); } catch (e) {}
  if (!m || !m.ok || !m.user || !m.user.email) return null;
  var w = { email: String(m.user.email).toLowerCase(), name: String(m.user.name || ''), staff: !!m.admin || STAFF_EMAILS.indexOf(String(m.user.email).toLowerCase()) !== -1 };
  c.put(key, JSON.stringify(w), 900); return w;
}
/** The rep's row on the Dialers tab. Fills in their email the first time, matched on first name. */
function dialer_(w) {
  var sh = ss_().getSheetByName('Dialers'), t = rows_(sh), first = w.name.split(' ')[0].toLowerCase();
  var d = t.rows.filter(function (r) { return String(r.Email).toLowerCase() === w.email; })[0];
  if (!d) {
    var cand = t.rows.filter(function (r) { return !String(r.Email).trim() && String(r.Name).split(' ')[0].toLowerCase() === first; });
    if (cand.length === 1) { d = cand[0]; d.Email = w.email; setCells_(sh, t.head, d._row, { Email: w.email }); }
  }
  return d || null;
}

/* ---------------- calling rules ---------------- */
function stateCode_(s) { s = String(s || '').trim(); if (/^[A-Za-z]{2}$/.test(s)) return s.toUpperCase(); return STATE_NAMES[s.toLowerCase()] || ''; }
function tzOf_(lead) { var tz = String(lead.Timezone || '').trim(); if (/\//.test(tz)) return tz; return STATE_TZ[stateCode_(lead.State)] || ''; }
function e164_(p) {
  var d = String(p || '').replace(/[^\d+]/g, '');
  if (/^\+1\d{10}$/.test(d)) return d;
  d = d.replace(/\D/g, '');
  if (d.length === 10) return '+1' + d;
  if (d.length === 11 && d.charAt(0) === '1') return '+' + d;
  return '';
}
function hourIn_(tz, now) { return Number(Utilities.formatDate(now, tz, 'H')) + Number(Utilities.formatDate(now, tz, 'm')) / 60; }
/** Why this lead can't be called right now, or '' if it can. */
function blocked_(lead, s, now, w) {
  if (String(s['Live (agreement signed)']).toLowerCase() !== 'yes' && !w.staff) return 'The Nuvora trial hasn\'t started yet (waiting for the signed agreement).';
  var uk = hourIn_(UK, now);
  if (uk >= Number(s['UK cut-off hour'])) return 'Calls stop at ' + s['UK cut-off hour'] + ':00 UK time.';
  if (CLOSED.indexOf(String(lead.Status)) !== -1) return 'This lead is closed (' + lead.Status + ').';
  if (!e164_(lead.Phone)) return 'This number isn\'t a valid US number.';
  var tz = tzOf_(lead); if (!tz) return 'No state or time zone for this clinic, so we can\'t check their local time.';
  var h = hourIn_(tz, now);
  if (h < Number(s['Earliest hour (their time)']) || h >= Number(s['Latest hour (their time)'])) return 'It\'s ' + Utilities.formatDate(now, tz, 'h:mm a') + ' for them. Call between ' + s['Earliest hour (their time)'] + 'am and ' + (Number(s['Latest hour (their time)']) - 12) + 'pm their time.';
  var today = Utilities.formatDate(now, UK, 'yyyy-MM-dd'), tt = String(lead['Tries today'] || '').split(':');
  if (tt[0] === today && Number(tt[1]) >= Number(s['Max tries per lead per day'])) return 'Already tried ' + tt[1] + ' times today.';
  return '';
}

/* ---------------- web app ---------------- */
function doGet() { return ContentService.createTextOutput('Maystone Nuvora dialler is running.'); }
function doPost(e) {
  var req = {}; try { req = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'Bad request.' }); }
  try {
    var w = who_(req.session); if (!w) return out_({ ok: false, auth: false, error: 'Please log in again.' });
    var a = String(req.action || '');
    if (a === 'nvMe') return out_(me_(w));
    if (a === 'nvBoard') return out_(board_());
    var d = dialer_(w), s = settings_();
    var on = w.staff || (d && d['On trial'] === true);
    if (!on) return out_({ ok: false, error: 'You\'re not on the Nuvora trial.' });
    if (a === 'nvLeads') return out_(leads_(w));
    if (a === 'nvGet') return out_(withLock_(function () { return deal_(w, s); }));
    if (a === 'nvStart') return out_(withLock_(function () { return start_(w, d, s, req); }));
    if (a === 'nvToken') return out_(token_(w, d, s));
    if (a === 'nvEnd') return out_(withLock_(function () { return end_(w, s, req); }));
    if (a === 'nvOutcome') return out_(withLock_(function () { return outcome_(w, req); }));
    if (a === 'nvBookings') return out_(bookings_(w, false));
    if (a === 'nvSlots') return out_(slots_(w, s, req));
    if (!w.staff) return out_({ ok: false, error: 'Staff only.' });
    if (a === 'nvAdmin') return out_(admin_(s));
    if (a === 'nvTestStart') return out_(testStart_(w, d, s, req));
    if (a === 'nvSetKey') return out_(setKey_(req.key));
    if (a === 'nvSetupTelnyx') return out_(withLock_(function () { return setupTelnyx_(s); }));
    if (a === 'nvSaveDialer') return out_(saveDialer_(req));
    if (a === 'nvSetDialer') return out_(withLock_(function () { return setDialer_(req); }));
    if (a === 'nvAllBookings') return out_(bookings_(w, true));
    if (a === 'nvMark') return out_(withLock_(function () { return mark_(req); }));
    return out_({ ok: false, error: 'Unknown action.' });
  } catch (err) { console.error(err); return out_({ ok: false, error: 'Something went wrong: ' + err.message }); }
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function withLock_(fn) { var l = LockService.getScriptLock(); if (!l.tryLock(20000)) return { ok: false, error: 'Busy, try again.' }; try { return fn(); } finally { l.releaseLock(); } }

function me_(w) {
  var s = settings_(), d = dialer_(w), on = w.staff || (d && d['On trial'] === true);
  if (!on) return { ok: true, on: false };
  var key = !!PropertiesService.getScriptProperties().getProperty('TELNYX_KEY');
  var now = new Date();
  return { ok: true, on: true, staff: w.staff, name: w.name, partner: s['Partner name'], live: String(s['Live (agreement signed)']).toLowerCase() === 'yes',
    number: d ? String(d['US number'] || '') : '', calendly: d ? String(d['Calendly link'] || '') : '',
    telnyx: key && !!(d && d['Telnyx credential ID'] && d['US number']),
    ukCutoff: Number(s['UK cut-off hour']), earliest: Number(s['Earliest hour (their time)']), latest: Number(s['Latest hour (their time)']),
    ukNow: Utilities.formatDate(now, UK, 'HH:mm') };
}
function leads_(w) {
  var t = rows_(ss_().getSheetByName('Leads')), s = settings_(), now = new Date();
  var mine = t.rows.filter(function (r) { return String(r['Assigned to']).toLowerCase() === w.email && String(r['Lead ID']).trim(); });
  var free = t.rows.filter(function (r) { return String(r['Lead ID']).trim() && !String(r['Assigned to']).trim() && CLOSED.indexOf(String(r.Status)) === -1; }).length;
  return { ok: true, free: free, leads: mine.map(function (r) {
    var tz = tzOf_(r);
    return { id: String(r['Lead ID']), clinic: r.Clinic, owner: r.Owner, phone: String(r.Phone), email: r.Email, website: r.Website, city: r.City, state: r.State,
      tz: tz, local: tz ? Utilities.formatDate(now, tz, 'h:mm a') : '', notes: r['Nuvora notes'], status: r.Status || 'New', tries: Number(r.Tries) || 0,
      last: r['Last called'] instanceof Date ? r['Last called'].getTime() : 0, cb: r['Call back at'] instanceof Date ? r['Call back at'].getTime() : String(r['Call back at'] || ''),
      booked: String(r['Booked for'] || ''), repNotes: r['Rep notes'], block: blocked_(r, s, now, w) };
  }) };
}
/** "Get leads": up to the batch size of unassigned leads, oldest upload first. */
function deal_(w, s) {
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), n = Number(s['Leads per batch']) || 25, now = new Date();
  var open = t.rows.filter(function (r) { return String(r['Assigned to']).toLowerCase() === w.email && CLOSED.indexOf(String(r.Status)) === -1 && String(r['Lead ID']).trim(); }).length;
  var want = Math.max(0, n - open), got = 0;
  t.rows.forEach(function (r) {
    if (got >= want || !String(r['Lead ID']).trim() || String(r['Assigned to']).trim() || CLOSED.indexOf(String(r.Status)) !== -1) return;
    setCells_(sh, t.head, r._row, { 'Assigned to': w.email, 'Assigned at': now, Status: r.Status || 'New' }); got++;
  });
  return { ok: true, got: got, message: got ? 'You\'ve got ' + got + ' more Nuvora leads.' : (open >= n ? 'Work through the ones you have first.' : 'No Nuvora leads left. New ones come in every Sunday.') };
}
/** Checks the rules and opens a call log row. The browser only dials after this says ok. */
function start_(w, d, s, req) {
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), lead = t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0];
  if (!lead) return { ok: false, error: 'Lead not found.' };
  if (String(lead['Assigned to']).toLowerCase() !== w.email && !w.staff) return { ok: false, error: 'That lead isn\'t on your list.' };
  var now = new Date(), why = blocked_(lead, s, now, w); if (why) return { ok: false, error: why };
  var practice = !!req.practice, today = Utilities.formatDate(now, UK, 'yyyy-MM-dd'), tt = String(lead['Tries today'] || '').split(':');
  if (!practice) setCells_(sh, t.head, lead._row, { Tries: (Number(lead.Tries) || 0) + 1, 'Tries today': today + ':' + ((tt[0] === today ? Number(tt[1]) || 0 : 0) + 1), 'Last called': now });
  var calls = ss_().getSheetByName('Calls'), id = 'C' + now.getTime().toString(36).toUpperCase();
  calls.appendRow([id, w.email, w.name, lead['Lead ID'], lead.Clinic, e164_(lead.Phone), d ? String(d['US number'] || '') : '', now, '', '', '', '', '', '', '', practice]);
  return { ok: true, callId: id, to: e164_(lead.Phone), from: d ? String(d['US number'] || '') : '' };
}
/** Staff only: a real test call to any US or UK number (e.g. Harvey's own mobile). Logged, costs real money. */
function testStart_(w, d, s, req) {
  var to = String(req.to || '').replace(/[^\d+]/g, '');
  if (/^07\d{9}$/.test(to)) to = '+44' + to.slice(1);
  if (!/^\+44\d{10}$/.test(to) && !e164_(to)) return { ok: false, error: 'Use a US number or a UK mobile.' };
  if (!/^\+44/.test(to)) to = e164_(to);
  if (hourIn_(UK, new Date()) >= Number(s['UK cut-off hour'])) return { ok: false, error: 'Calls stop at ' + s['UK cut-off hour'] + ':00 UK time.' };
  var now = new Date(), id = 'T' + now.getTime().toString(36).toUpperCase();
  ss_().getSheetByName('Calls').appendRow([id, w.email, w.name, 'TEST', 'Staff test call', to, d ? String(d['US number'] || '') : '', now, '', '', '', '', '', '', 'Staff test', false]);
  return { ok: true, callId: id, to: to, from: d ? String(d['US number'] || '') : '' };
}
function token_(w, d, s) {
  var key = PropertiesService.getScriptProperties().getProperty('TELNYX_KEY');
  if (!key) return { ok: false, error: 'Telnyx isn\'t connected yet.' };
  if (!d || !d['Telnyx credential ID']) return { ok: false, error: 'You don\'t have a calling login yet. Ask Harvey.' };
  if (hourIn_(UK, new Date()) >= Number(s['UK cut-off hour'])) return { ok: false, error: 'Calls stop at ' + s['UK cut-off hour'] + ':00 UK time.' };
  if (String(s['Live (agreement signed)']).toLowerCase() !== 'yes' && !w.staff) return { ok: false, error: 'The Nuvora trial hasn\'t started yet.' };
  var r = tx_('post', 'telephony_credentials/' + d['Telnyx credential ID'] + '/token', null, true);
  if (r.code >= 300) return { ok: false, error: 'Telnyx said no (' + r.code + ').' };
  return { ok: true, token: r.text, number: String(d['US number']) };
}
function end_(w, s, req) {
  var sh = ss_().getSheetByName('Calls'), t = rows_(sh), c = t.rows.filter(function (r) { return r['Call ID'] === req.callId && String(r['Rep email']).toLowerCase() === w.email; })[0];
  if (!c) return { ok: false, error: 'Call not found.' };
  var sec = Math.max(0, Math.min(4 * 3600, Math.round(Number(req.seconds) || 0))), mins = sec ? Math.ceil(sec / 60) : 0;
  setCells_(sh, t.head, c._row, { Answered: !!req.answered, Ended: new Date(), Seconds: sec, 'Billable mins': mins,
    'Est cost $': c.Practice === true ? 0 : Math.round(mins * Number(s['Cost per minute $']) * 10000) / 10000, 'Telnyx call ID': String(req.telnyxId || '') });
  return { ok: true };
}
function outcome_(w, req) {
  var st = String(req.status || ''); if (STATUSES.indexOf(st) === -1) return { ok: false, error: 'Pick an outcome.' };
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), lead = t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0];
  if (!lead || (String(lead['Assigned to']).toLowerCase() !== w.email && !w.staff)) return { ok: false, error: 'Lead not found.' };
  var set = { Status: st };
  if (req.notes != null) set['Rep notes'] = String(req.notes).slice(0, 1000);
  if (st === 'Call back') {
    var cb = req.at ? new Date(Number(req.at)) : null;
    if (cb && !isNaN(cb.getTime())) {
      var mineCb = t.rows.filter(function (r) { return String(r['Lead ID']) !== String(lead['Lead ID']) && String(r['Assigned to']).toLowerCase() === w.email && r.Status === 'Call back' && r['Call back at'] instanceof Date && r['Call back at'].getTime() === cb.getTime(); })[0];
      if (mineCb) return { ok: false, taken: true, error: 'You\'ve already got a call-back then (' + mineCb.Clinic + '). Pick another time.' };
      set['Call back at'] = cb;
    } else set['Call back at'] = String(req.when || '').slice(0, 60);
  }
  if (st === 'Booked') {
    var at = req.at ? new Date(Number(req.at)) : null, cfg = slotCfg_(settings_()), host = String(req.host || cfg.hosts[0]);
    if (!at || isNaN(at.getTime())) return { ok: false, error: 'Pick a slot for the call.' };
    if (cfg.hosts.indexOf(host) === -1) return { ok: false, error: 'Pick who the call is with.' };
    if (!slotOk_(cfg, at)) return { ok: false, error: 'That time isn\'t a bookable slot.' };
    var clash = taken_(t.rows, cfg).filter(function (b) { return b.host === host && b.at === at.getTime() && b.id !== String(lead['Lead ID']); })[0];
    if (clash) return { ok: false, taken: true, error: 'Someone just booked that slot (' + clash.by + '). Pick another.' };
    var b = req.brief || {};
    if (!String(b.spoke || '').trim() || !String(b.room || '').trim() || !String(b.why || '').trim()) return { ok: false, error: 'Fill in who you spoke to, room for more and what interested them.' };
    set['Booked for'] = Utilities.formatDate(at, UK, 'EEE d MMM HH:mm') + ' UK';
    set['Call with Fred (UK)'] = at; set['Call with'] = host; set['Booked by'] = w.name; set['Booked on'] = new Date();
    set['Fred call result'] = 'Booked';
    Object.keys(BRIEF).forEach(function (k) { if (b[k] != null) set[BRIEF[k]] = String(b[k]).slice(0, 600); });
  }
  setCells_(sh, t.head, lead._row, set);
  if (req.callId) {
    var cs = ss_().getSheetByName('Calls'), ct = rows_(cs), c = ct.rows.filter(function (r) { return r['Call ID'] === req.callId; })[0];
    if (c) setCells_(cs, ct.head, c._row, { Result: st });
  }
  return { ok: true };
}

/* ---------------- admin: costs, dialers, Telnyx setup ---------------- */
/* ---------------- bookings with Fred ---------------- */
function bookings_(w, all) {
  var t = rows_(ss_().getSheetByName('Leads')), now = Date.now();
  var list = t.rows.filter(function (r) { return r['Call with Fred (UK)'] instanceof Date && (all || String(r['Assigned to']).toLowerCase() === w.email); })
    .map(function (r) { var tz = tzOf_(r), at = r['Call with Fred (UK)'];
      return { id: String(r['Lead ID']), clinic: r.Clinic, owner: r.Owner, city: r.City, state: r.State, phone: all ? String(r.Phone) : '', by: r['Booked by'],
        on: r['Booked on'] instanceof Date ? r['Booked on'].getTime() : 0, at: at.getTime(), uk: Utilities.formatDate(at, UK, 'EEE d MMM, HH:mm'),
        theirs: tz ? Utilities.formatDate(at, tz, 'EEE h:mm a') : '', result: r['Fred call result'] || 'Booked', notes: r['Rep notes'],
        host: r['Call with'] || '', brief: brief_(r), after: r['Second call notes'] || '', next: r['Next step'] || '' }; })
    .sort(function (a, b) { return (a.at < now) - (b.at < now) || (a.at >= now ? a.at - b.at : b.at - a.at); });
  return { ok: true, bookings: list, results: FRED_RESULTS };
}
function mark_(req) {
  var r = String(req.result || ''); if (FRED_RESULTS.indexOf(r) === -1) return { ok: false, error: 'Pick a result.' };
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), lead = t.rows.filter(function (x) { return String(x['Lead ID']) === String(req.id); })[0];
  if (!lead) return { ok: false, error: 'Lead not found.' };
  var set = { 'Fred call result': r };
  if (req.after != null) set['Second call notes'] = String(req.after).slice(0, 2000);
  if (req.next != null) set['Next step'] = String(req.next).slice(0, 300);
  setCells_(sh, t.head, lead._row, set); return { ok: true };
}
function brief_(r) { var o = {}; Object.keys(BRIEF).forEach(function (k) { if (r[BRIEF[k]] !== '' && r[BRIEF[k]] != null) o[k] = String(r[BRIEF[k]]); }); return o; }

/* ---------------- shared calendar for the second call ---------------- */
function slotCfg_(s) {
  var hosts = String(s['Second call with'] || 'Fred & Taiwo').split(',').map(function (x) { return x.trim(); }).filter(String);
  var hm = function (v) { if (v instanceof Date) return v.getHours() * 60 + v.getMinutes(); var m = String(v || '').match(/(\d{1,2})[:.](\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
  return { hosts: hosts.length ? hosts : ['Fred & Taiwo'], mins: Number(s['Slot minutes']) || 30, days: String(s['Slot days'] || 'Mon,Tue,Wed,Thu,Fri').split(',').map(function (x) { return x.trim().slice(0, 3); }),
    first: hm(s['First slot (UK)'] || '08:00'), last: hm(s['Last slot (UK)'] || '21:30'), ahead: Number(s['Days ahead to book']) || 14 };
}
function slotOk_(cfg, at) {
  if (at.getTime() < Date.now()) return false;
  var day = Utilities.formatDate(at, UK, 'EEE'), mins = Number(Utilities.formatDate(at, UK, 'H')) * 60 + Number(Utilities.formatDate(at, UK, 'm'));
  return cfg.days.indexOf(day) !== -1 && mins >= cfg.first && mins <= cfg.last && (mins - cfg.first) % cfg.mins === 0 && at.getTime() < Date.now() + (cfg.ahead + 1) * 864e5;
}
function taken_(rows, cfg) {
  return rows.filter(function (r) { return r['Call with Fred (UK)'] instanceof Date && FREE_RESULTS.indexOf(String(r['Fred call result'])) === -1; })
    .map(function (r) { return { id: String(r['Lead ID']), at: r['Call with Fred (UK)'].getTime(), host: String(r['Call with'] || cfg.hosts[0]), by: String(r['Booked by'] || '').split(' ')[0], email: String(r['Assigned to']).toLowerCase(), clinic: r.Clinic }; });
}
/** Every slot for the next N days, per calendar, with who has taken it. Reps see who booked it, not which clinic (unless it's theirs). */
function slots_(w, s, req) {
  if (req.kind === 'cb') return cbSlots_(w, s, req);
  var cfg = slotCfg_(s), t = rows_(ss_().getSheetByName('Leads')), tk = taken_(t.rows, cfg), map = {};
  tk.forEach(function (b) { map[b.host + '|' + b.at] = b; });
  var lead = req.id ? t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0] : null, tz = lead ? tzOf_(lead) : '';
  var days = [], now = Date.now(), start = new Date(Utilities.formatDate(new Date(), UK, "yyyy-MM-dd'T'00:00:00") + 'Z');
  for (var i = 0; i <= cfg.ahead; i++) {
    var d0 = new Date(start.getTime() + i * 864e5), key = Utilities.formatDate(d0, 'UTC', 'yyyy-MM-dd'), dow = Utilities.formatDate(d0, 'UTC', 'EEE');
    if (cfg.days.indexOf(dow) === -1) continue;
    var list = [];
    for (var m = cfg.first; m <= cfg.last; m += cfg.mins) {
      var at = ukToDate_(key, m); if (at.getTime() < now + 30 * 60000) continue;
      list.push({ at: at.getTime(), uk: Utilities.formatDate(at, UK, 'HH:mm'), theirs: tz ? Utilities.formatDate(at, tz, 'h:mm a') : '',
        hosts: cfg.hosts.map(function (h) { var b = map[h + '|' + at.getTime()]; return b ? { host: h, by: b.by, mine: b.email === w.email, clinic: (w.staff || b.email === w.email) ? b.clinic : '' } : { host: h }; }) });
    }
    if (list.length) days.push({ date: key, label: Utilities.formatDate(d0, 'UTC', 'EEE d MMM'), slots: list });
  }
  return { ok: true, hosts: cfg.hosts, mins: cfg.mins, days: days };
}
/** Call-back calendar: every day, 30-min slots, 08:00–21:30 UK. Shows the rep's own call-backs + Fred/Taiwo calls (can't double up),
 *  the other lads' call-backs (just so everyone sees the team's day), and greys out times the clinic is shut. */
function cbSlots_(w, s, req) {
  var cfg = slotCfg_(s), t = rows_(ss_().getSheetByName('Leads')), now = Date.now(), map = {}, names = {};
  rows_(ss_().getSheetByName('Dialers')).rows.forEach(function (d) { if (d.Email) names[String(d.Email).toLowerCase()] = String(d.Name); });
  t.rows.forEach(function (r) {
    var mine = String(r['Assigned to']).toLowerCase() === w.email;
    if (r.Status === 'Call back' && r['Call back at'] instanceof Date) (map[r['Call back at'].getTime()] = map[r['Call back at'].getTime()] || []).push({ kind: 'Call back', mine: mine, by: mine ? 'You' : (names[String(r['Assigned to']).toLowerCase()] || String(r['Assigned to']).split('@')[0]), clinic: mine ? r.Clinic : '' });
    if (mine && r['Call with Fred (UK)'] instanceof Date && FREE_RESULTS.indexOf(String(r['Fred call result'])) === -1) (map[r['Call with Fred (UK)'].getTime()] = map[r['Call with Fred (UK)'].getTime()] || []).push({ kind: 'Second call', mine: true, by: 'You', clinic: r.Clinic });
  });
  var lead = req.id ? t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0] : null, tz = lead ? tzOf_(lead) : '';
  var early = Number(s['Earliest hour (their time)']) || 8, late = Number(s['Latest hour (their time)']) || 20, cut = Number(s['UK cut-off hour']) || 22;
  var days = [], start = new Date(Utilities.formatDate(new Date(), UK, "yyyy-MM-dd'T'00:00:00") + 'Z');
  for (var i = 0; i <= cfg.ahead; i++) {
    var d0 = new Date(start.getTime() + i * 864e5), key = Utilities.formatDate(d0, 'UTC', 'yyyy-MM-dd'), list = [];
    for (var m = cfg.first; m <= cfg.last; m += 30) {
      var at = ukToDate_(key, m); if (at.getTime() < now + 10 * 60000) continue;
      var h = tz ? hourIn_(tz, at) : 12, open = h >= early && h < late && m < cut * 60;
      list.push({ at: at.getTime(), uk: Utilities.formatDate(at, UK, 'HH:mm'), theirs: tz ? Utilities.formatDate(at, tz, 'h:mm a') : '', open: open, items: map[at.getTime()] || [] });
    }
    if (list.length) days.push({ date: key, label: Utilities.formatDate(d0, 'UTC', 'EEE d MMM'), slots: list });
  }
  return { ok: true, kind: 'cb', days: days };
}
/** yyyy-MM-dd + minutes after midnight, UK clock time -> Date (handles BST). */
function ukToDate_(key, mins) {
  var guess = new Date(key + 'T00:00:00Z').getTime() + mins * 60000;
  var shown = Number(Utilities.formatDate(new Date(guess), UK, 'H')) * 60 + Number(Utilities.formatDate(new Date(guess), UK, 'm'));
  var off = ((shown - mins) % 1440 + 1440) % 1440; if (off > 720) off -= 1440;
  return new Date(guess - off * 60000);
}

/* ---------------- one leaderboard across offers ----------------
 * Points for a "yes" are scaled by how hard that yes is to get. Trades: previews booked per dial (Settings, from our own data).
 * Nuvora: Fred calls booked per real dial, once there are enough dials. Until then a Nuvora booking = 1 point, same as a preview. */
function board_() {
  var c = CacheService.getScriptCache(), hit = c.get('board'); if (hit) return JSON.parse(hit);
  var s = settings_(), calls = rows_(ss_().getSheetByName('Calls')).rows.filter(function (r) { return r.Practice !== true && String(r['Lead ID']) !== 'TEST'; });
  var dials = calls.length, booked = calls.filter(function (r) { return r.Result === 'Booked'; }).length;
  var rate = dials ? booked / dials : 0, trades = Number(s['Trades yes rate']) || 0, enough = dials >= (Number(s['Min dials before weighting']) || 200);
  var weight = 1;
  if (enough && rate > 0 && trades > 0) weight = Math.max(1, Math.min(5, Math.round((trades / rate) * 2) / 2));
  var mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  var week = {};
  rows_(ss_().getSheetByName('Leads')).rows.forEach(function (r) {
    if (!(r['Booked on'] instanceof Date) || r['Booked on'] < mon || !r['Booked by']) return;
    var k = String(r['Booked by']); week[k] = (week[k] || 0) + 1;
  });
  var out = { ok: true, weight: weight, enough: enough, dials: dials, rate: Math.round(rate * 1000) / 10, tradesRate: Math.round(trades * 1000) / 10, week: week };
  c.put('board', JSON.stringify(out), 120); return out;
}

/** Admin "who's on Nuvora" switch: adds the rep to Dialers if new, or turns them on/off. */
function setDialer_(req) {
  var name = String(req.name || '').trim(), email = String(req.email || '').trim().toLowerCase(); if (!name || !email) return { ok: false, error: 'Missing rep.' };
  var sh = ss_().getSheetByName('Dialers'), t = rows_(sh), d = t.rows.filter(function (r) { return String(r.Email).toLowerCase() === email; })[0]
    || t.rows.filter(function (r) { return !String(r.Email).trim() && String(r.Name).split(' ')[0].toLowerCase() === name.split(' ')[0].toLowerCase(); })[0];
  if (d) setCells_(sh, t.head, d._row, { Email: email, 'On trial': req.on === true });
  else { var row = t.head.map(function (h) { return h === 'Name' ? name : h === 'Email' ? email : h === 'On trial' ? req.on === true : ''; }); sh.appendRow(row); }
  CacheService.getScriptCache().remove('board');
  return { ok: true, message: name + (req.on ? ' is on Nuvora.' : ' is off Nuvora.') + (req.on ? ' Press "Set up Telnyx" to give them a number and calling login.' : '') };
}

function admin_(s) {
  var calls = rows_(ss_().getSheetByName('Calls')).rows, dialers = rows_(ss_().getSheetByName('Dialers')).rows, months = {};
  calls.forEach(function (c) {
    if (c.Practice === true || !(c.Started instanceof Date)) return;
    var k = Utilities.formatDate(c.Started, UK, 'yyyy-MM'), m = months[k] = months[k] || { month: k, calls: 0, answered: 0, mins: 0, cost: 0, booked: 0, reps: {} };
    m.calls++; if (c.Answered === true) m.answered++; m.mins += Number(c['Billable mins']) || 0; m.cost += Number(c['Est cost $']) || 0; if (c.Result === 'Booked') m.booked++;
    var r = m.reps[c.Rep] = m.reps[c.Rep] || { calls: 0, mins: 0, booked: 0 }; r.calls++; r.mins += Number(c['Billable mins']) || 0; if (c.Result === 'Booked') r.booked++;
  });
  var nums = dialers.filter(function (d) { return String(d['US number']).trim(); }).length, share = Number(s['Partner share of costs']);
  var list = Object.keys(months).sort().reverse().map(function (k) { var m = months[k]; m.numbers = nums * Number(s['Number cost per month $']); m.total = Math.round((m.cost + m.numbers) * 100) / 100; m.partner = Math.round(m.total * share * 100) / 100; m.cost = Math.round(m.cost * 100) / 100; return m; });
  return { ok: true, months: list, dialers: dialers.map(function (d) { return { row: d._row, name: d.Name, email: d.Email, on: d['On trial'] === true, number: d['US number'], calendly: d['Calendly link'], cred: !!d['Telnyx credential ID'] }; }),
    sheet: ss_().getUrl(), keySet: !!PropertiesService.getScriptProperties().getProperty('TELNYX_KEY'), live: String(s['Live (agreement signed)']).toLowerCase() === 'yes' };
}
function saveDialer_(req) {
  var sh = ss_().getSheetByName('Dialers'), t = rows_(sh), d = t.rows.filter(function (r) { return r._row === Number(req.row); })[0];
  if (!d) return { ok: false, error: 'Dialer not found.' };
  var cal = String(req.calendly || '').trim();
  if (cal && !/^https:\/\/calendly\.com\//.test(cal)) return { ok: false, error: 'Calendly links start with https://calendly.com/' };
  setCells_(sh, t.head, d._row, { 'Calendly link': cal, 'On trial': req.on === true });
  return { ok: true };
}
function setKey_(key) {
  key = String(key || '').trim();
  if (!/^KEY[0-9A-Za-z_\-]{20,}$/.test(key)) return { ok: false, error: 'That doesn\'t look like a Telnyx API key (they start with KEY).' };
  PropertiesService.getScriptProperties().setProperty('TELNYX_KEY', key);
  var test = tx_('get', 'outbound_voice_profiles?page[size]=1');
  if (test.code !== 200) { PropertiesService.getScriptProperties().deleteProperty('TELNYX_KEY'); return { ok: false, error: 'Telnyx didn\'t accept that key (' + test.code + ').' }; }
  return { ok: true, message: 'Telnyx key saved. Now press "Set up Telnyx".' };
}
function tx_(method, path, body, raw) {
  var key = PropertiesService.getScriptProperties().getProperty('TELNYX_KEY');
  var o = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + key, Accept: raw ? 'text/plain' : 'application/json' } };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(TX + path, o), text = r.getContentText(), json = null;
  if (!raw) { try { json = JSON.parse(text); } catch (e) {} }
  return { code: r.getResponseCode(), json: json, text: text };
}
/**
 * One click: calling profile (US + Canada, plus UK for staff test calls only, daily spend cap), one credential connection, one login per dialer,
 * and your Telnyx US numbers linked to the connection and to the dialers in order. Safe to run again.
 */
function setupTelnyx_(s) {
  var p = PropertiesService.getScriptProperties(); if (!p.getProperty('TELNYX_KEY')) return { ok: false, error: 'Paste the Telnyx API key first.' };
  var log = [];
  var ovp = p.getProperty('TX_OVP');
  if (!ovp) {   // GB is allowed only so staff can ring their own UK mobile to test; reps can only dial US numbers (start_ checks)
    var r1 = tx_('post', 'outbound_voice_profiles', { name: 'Maystone Nuvora dialler', traffic_type: 'conversational', service_plan: 'global',
      whitelisted_destinations: ['US', 'CA', 'GB'], daily_spend_limit: String(Number(s['Daily spend limit $']).toFixed(2)), daily_spend_limit_enabled: true, concurrent_call_limit: 5 });
    if (r1.code >= 300) return { ok: false, error: 'Calling profile: ' + r1.text.slice(0, 200) };
    ovp = r1.json.data.id; p.setProperty('TX_OVP', ovp); log.push('Calling profile made (US/Canada, plus UK for staff test calls; $' + s['Daily spend limit $'] + '/day cap).');
  }
  var conn = p.getProperty('TX_CONN');
  if (!conn) {
    var user = 'maystone' + Utilities.getUuid().replace(/-/g, '').slice(0, 12), pass = Utilities.getUuid() + Utilities.getUuid();
    var r2 = tx_('post', 'credential_connections', { connection_name: 'Maystone Nuvora dialler', user_name: user, password: pass.slice(0, 60), outbound: { outbound_voice_profile_id: ovp } });
    if (r2.code >= 300) return { ok: false, error: 'Connection: ' + r2.text.slice(0, 200) };
    conn = r2.json.data.id; p.setProperty('TX_CONN', conn); log.push('Calling connection made.');
  }
  var nums = tx_('get', 'phone_numbers?page[size]=50&filter[country_iso_alpha2]=US');
  if (nums.code !== 200) return { ok: false, error: 'Numbers: ' + nums.text.slice(0, 200) };
  var list = (nums.json.data || []).filter(function (n) { return n.status === 'active' || !n.status; });
  list.forEach(function (n) { if (String(n.connection_id) !== String(conn)) { var r = tx_('patch', 'phone_numbers/' + n.id, { connection_id: conn }); log.push(r.code < 300 ? 'Linked ' + n.phone_number + '.' : 'Could not link ' + n.phone_number + '.'); } });
  var sh = ss_().getSheetByName('Dialers'), t = rows_(sh), used = t.rows.map(function (d) { return String(d['US number']); }), free = list.map(function (n) { return n.phone_number; }).filter(function (n) { return used.indexOf(n) === -1; });
  t.rows.forEach(function (d) {
    if (d['On trial'] !== true) return;
    var set = {};
    if (!String(d['US number']).trim() && free.length) set['US number'] = free.shift();
    if (!d['Telnyx credential ID']) {
      var r3 = tx_('post', 'telephony_credentials', { connection_id: conn, name: 'Maystone ' + d.Name, tag: 'nuvora' });
      if (r3.code < 300) set['Telnyx credential ID'] = r3.json.data.id; else log.push('No login for ' + d.Name + ': ' + r3.text.slice(0, 120));
    }
    if (Object.keys(set).length) { setCells_(sh, t.head, d._row, set); log.push(d.Name + ': ' + Object.keys(set).join(' + ') + ' set.'); }
  });
  var missing = t.rows.filter(function (d) { return d['On trial'] === true; }).length - list.length;
  if (missing > 0) log.push('Buy ' + missing + ' more US number' + (missing === 1 ? '' : 's') + ' in Telnyx, then press Set up Telnyx again.');
  return { ok: true, message: log.join(' ') || 'Everything was already set up.' };
}

/** Sunday import helper: paste Nuvora's rows into Leads (any order of their columns with matching headings),
 *  then run this to give them IDs and the week, and mark duplicate phone numbers so they're never dealt. */
function tidyLeads() {
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), seen = {}, week = Utilities.formatDate(new Date(), UK, 'yyyy-MM-dd'), n = 0, dup = [];
  t.rows.forEach(function (r) {
    var ph = e164_(r.Phone); if (!ph) return;
    if (seen[ph]) { dup.push(r._row); return; } seen[ph] = true;
    var set = {};
    if (!String(r['Lead ID']).trim()) set['Lead ID'] = 'N' + ('0000' + (r._row - 1)).slice(-4);
    if (!String(r.Week).trim()) set.Week = week;
    if (!String(r.Status).trim()) set.Status = 'New';
    if (Object.keys(set).length) { setCells_(sh, t.head, r._row, set); n++; }
  });
  dup.forEach(function (row) { setCells_(sh, t.head, row, { Status: 'Duplicate' }); });
  return n + ' leads tidied, ' + dup.length + ' duplicate numbers marked Duplicate (never dealt).';
}
