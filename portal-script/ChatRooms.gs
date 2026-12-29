/* ---------------- Chat rooms (29 Dec 2026, Harvey: "split into rooms, a bit like Discord") ----------------
   A NEW FILE. RepPortal.gs sends it four actions: rpChat2 (read), rpSay2 (send), rpEdit (change your own message), rpDel (Harvey removes one).
   The old rpChat / rpSay are untouched, so the live page carries on as it was until this is switched on.

   Rooms (CR_ROOMS below):
     Announcements  everyone reads it, only Harvey and Kameron post, every post buzzes everyone.
     Everyone       the old room. All the old messages stay in it.
     Help           private: one per rep. Only that rep, Harvey and Kameron see it. Either of them can reply. A rep's message buzzes them both.
     Wins           built, switched off (on: false). Flip it to switch it on.
     Offer rooms    one per offer, only people on that offer (and Harvey and Kameron) see it. Add a line with offer: and on: true.
   Direct messages work as before (Harvey can read them all, the page says so).
   Partner logins (Tawio) see no team rooms and get no room buzzes. Their direct messages are unchanged.

   Editing: anyone can change their own message. It shows "edited", buzzes nobody, and every earlier wording is kept in the sheet;
   only Harvey is sent the earlier wording. Nobody can change someone else's. Harvey can remove any message: it stays in the sheet,
   everyone else sees "Message removed".

   Where it's kept: CR_TAB. While CR_TEST is true it's a separate tab, "Portal chat rooms (test)", filled once from "Portal chat" by
   crSeedTest(), and buzzes only go to Harvey (saying who they would have gone to). Going live: CR_TEST = false, run crGoLive()
   (adds the new columns to "Portal chat"), and the page swaps rpChat/rpSay for rpChat2/rpSay2. */
var CR_TEST = true;
var CR_TAB = CR_TEST ? 'Portal chat rooms (test)' : 'Portal chat';
var CR_HEAD = ['At', 'From', 'To', 'Text', 'Edited', 'Earlier wording', 'Removed', 'Removed by'];
var CR_KEEP = 1500, CR_MAX = 1000;
var CR_ROOMS = [
  { id: 'ann', n: 'Announcements', d: 'From Harvey and Kameron. Every post buzzes everyone.', post: 'boss', on: true },
  { id: 'all', n: 'Everyone', d: 'Everyone on the team', on: true },
  { id: 'wins', n: 'Wins', d: 'Bookings and sales', on: false },
  { id: 'offer:rec', n: 'AI Receptionist', d: 'Everyone on the AI Receptionist', offer: /receptionist/i, on: false },
  { id: 'offer:web', n: 'Websites', d: 'Everyone on HGM Leads websites', offer: /hgm/i, on: false }
];

function crBoss_(u) { return !!u && (isAdmin_(u) || (typeof limited_ === 'function' && limited_(u))); }   // Harvey and Kameron
function crPartner_(u) { var r = String((u && u.Role) || ''); return (typeof PARTNER_ROLE !== 'undefined' && r === PARTNER_ROLE) || /^partner/i.test(r); }
function crRoom_(id) { for (var i = 0; i < CR_ROOMS.length; i++) if (CR_ROOMS[i].id === id && CR_ROOMS[i].on) return CR_ROOMS[i]; return null; }
/** Can this person see this room? */
function crSees_(u, room) {
  if (!room || crPartner_(u)) return false;
  if (room.offer && !crBoss_(u)) return offersOf_(u).some(function (o) { return room.offer.test(o); });
  return true;
}
function crCanPost_(u, room) { return crSees_(u, room) && (room.post !== 'boss' || crBoss_(u)); }
/** 'help:<email>' is that rep's Help room. */
function crHelpOf_(to) { var m = /^help:(.+)$/.exec(String(to)); return m ? cleanEmail_(m[1]) : ''; }
function crSeesHelp_(u, email) { return !crPartner_(u) && (crBoss_(u) || cleanEmail_(u.Email) === email); }

function crRoute_(me, a, req, lock) {
  if (a === 'rpChat2') return crRead_(me, req);
  if (a === 'rpSay2') return crSay_(me, req, lock);
  if (a === 'rpEdit') return crEdit_(me, req, lock);
  if (a === 'rpDel') return crDel_(me, req, lock);
  return { ok: false, error: 'Unknown action.' };
}
function crTab_() { return rpTab_(CR_TAB, CR_HEAD); }
function crMs_(v) { if (!v) return 0; var t = (v instanceof Date) ? v.getTime() : new Date(v).getTime(); return isNaN(t) ? 0 : t; }
function crBump_(t) { var c = CacheService.getScriptCache(), at = Math.max(t || Date.now(), (Number(c.get('cr:last')) || 0) + 1); try { c.put('cr:last', String(at), 21600); } catch (e) {} return at; }

/** The page's id for where a row was said: 'all', 'ann', 'room:..', 'help:<key>', or the other person's key (a direct message). */
function crWhere_(t) { var h = crHelpOf_(t); if (h) return 'help:' + rpChatKey_(h); if (crRoomId_(t)) return t; return 'dm'; }
function crRoomId_(t) { return t === 'all' || t === 'ann' || t === 'wins' || /^offer:/.test(t); }

function crRead_(me, req) {
  if (req.asrep && isAdmin_(me) && typeof rpAsRep_ === 'function') me = rpAsRep_(me);   // Harvey's "See the rep portal": the chat as a rep sees it
  var mine = cleanEmail_(me.Email), boss = isAdmin_(me), b2 = crBoss_(me), since = Number(req.since) || 0, c = CacheService.getScriptCache();
  var out = { ok: true, me: rpChatKey_(mine), all: boss, b2: b2, partner: crPartner_(me), test: CR_TEST, now: Date.now(), msgs: [],
    rooms: CR_ROOMS.filter(function (r) { return r.on && crSees_(me, r); }).map(function (r) { return { id: r.id, n: r.n, d: r.d, post: crCanPost_(me, r) }; }) };
  if (!out.partner) out.help = b2 ? 'all' : 'help:' + rpChatKey_(mine);   // b2: Harvey and Kameron see every Help room
  if (req.folk) { var F = rpChatFolk_(); out.folk = Object.keys(F).map(function (k) { return { k: k, n: F[k].n, r: F[k].r, p: F[k].p }; }); }
  var last = Number(c.get('cr:last')) || 0; if (since && last && since >= last) return out;
  var sh = SpreadsheetApp.getActive().getSheetByName(CR_TAB), n = sh ? sh.getLastRow() - 1 : 0, mx = 0;
  if (n > 0) {
    var from = Math.max(2, n + 2 - CR_KEEP), w = Math.max(4, Math.min(CR_HEAD.length, sh.getLastColumn()));
    sh.getRange(from, 1, n + 2 - from, w).getValues().forEach(function (r) {
      var at = crMs_(r[0]), f = cleanEmail_(r[1]), t = String(r[2]).trim().toLowerCase(), x = String(r[3]); if (!at || !f || !x) return;
      var ed = crMs_(r[4]), rm = crMs_(r[6]), ch = Math.max(at, ed, rm); if (ch > mx) mx = ch; if (ch <= since) return;
      var where = crWhere_(t), ok;
      if (where === 'dm') ok = boss || f === mine || t === mine;
      else if (where.indexOf('help:') === 0) ok = crSeesHelp_(me, crHelpOf_(t));
      else ok = crSees_(me, crRoom_(t));
      if (!ok) return;
      var m = { at: at, f: rpChatKey_(f), t: where === 'dm' ? rpChatKey_(t) : where, x: x };
      if (ed) m.e = ed;
      if (rm) { m.rm = 1; if (!boss) m.x = ''; }
      if (boss && ed) { try { m.o = JSON.parse(String(r[5] || '[]')); } catch (e) { m.o = []; } }   // the earlier wording: Harvey only
      out.msgs.push(m);
    });
  }
  try { c.put('cr:last', String(Math.max(mx, last) || 1), 21600); } catch (e) {}
  return out;
}

function crSay_(me, req, lock) {
  var mine = cleanEmail_(me.Email), to = String(req.to || ''), x = String(req.text || '').replace(/[\r\n\t]+/g, ' ').trim(), toE;
  if (!x) return { ok: false, error: 'There\'s nothing to send.' };
  if (x.length > CR_MAX) return { ok: false, error: 'That\'s too long for one message. Split it in two.' };
  if (to === 'help') { if (crPartner_(me)) return { ok: false, error: 'You can\'t post there.' }; toE = 'help:' + mine; }
  else if (/^help:[a-f0-9]{12}$/.test(to)) {
    var hp = rpChatFolk_()[to.slice(5)]; if (!hp) return { ok: false, error: 'They\'re not on here any more.' };
    if (!crSeesHelp_(me, hp.e)) return { ok: false, error: 'You can\'t post there.' }; toE = 'help:' + hp.e;
  } else if (crRoomId_(to)) {
    var room = crRoom_(to); if (!room || !crCanPost_(me, room)) return { ok: false, error: room && room.post === 'boss' ? 'Only Harvey and Kameron post in ' + room.n + '.' : 'You can\'t post there.' }; toE = to;
  } else {
    var p = /^[a-f0-9]{12}$/.test(to) ? rpChatFolk_()[to] : null; if (!p || p.e === mine) return { ok: false, error: 'They\'re not on here any more.' }; toE = p.e;
  }
  lock.waitLock(20000); var at = crBump_(Date.now());
  crTab_().appendRow([new Date(at), mine, toE, rpText_(x), '', '', '', '']); SpreadsheetApp.flush();
  crBuzz_(me, mine, toE, x);
  return { ok: true, at: at, f: rpChatKey_(mine), t: crWhere_(toE) === 'dm' ? to : crWhere_(toE), x: x };
}

/** Finds the row for a message by its time (each one is unique to the millisecond). */
function crFind_(at) {
  var sh = SpreadsheetApp.getActive().getSheetByName(CR_TAB), n = sh ? sh.getLastRow() - 1 : 0; if (n < 1) return null;
  var from = Math.max(2, n + 2 - CR_KEEP), v = sh.getRange(from, 1, n + 2 - from, Math.max(4, Math.min(CR_HEAD.length, sh.getLastColumn()))).getValues();
  for (var i = v.length - 1; i >= 0; i--) if (crMs_(v[i][0]) === at) return { sh: sh, row: from + i, v: v[i] };
  return null;
}
function crCols_(sh) { if (sh.getLastColumn() < CR_HEAD.length) sh.getRange(1, 1, 1, CR_HEAD.length).setValues([CR_HEAD]).setFontWeight('bold'); }

function crEdit_(me, req, lock) {
  var at = Number(req.at) || 0, x = String(req.text || '').replace(/[\r\n\t]+/g, ' ').trim();
  if (!x) return { ok: false, error: 'There\'s nothing there. To take it down, ask Harvey.' };
  if (x.length > CR_MAX) return { ok: false, error: 'That\'s too long for one message.' };
  lock.waitLock(20000); var hit = crFind_(at); if (!hit) return { ok: false, error: 'That message isn\'t there any more.' };
  if (cleanEmail_(hit.v[1]) !== cleanEmail_(me.Email)) return { ok: false, error: 'You can only change your own messages.' };
  if (crMs_(hit.v[6])) return { ok: false, error: 'That message was removed.' };
  var was = String(hit.v[3]); if (was === x) return { ok: true, at: at, x: x, same: true };
  var old = []; try { old = JSON.parse(String(hit.v[5] || '[]')); } catch (e) {}
  old.push({ at: crMs_(hit.v[4]) || at, x: was });
  crCols_(hit.sh); var now = crBump_(Date.now());
  hit.sh.getRange(hit.row, 4, 1, 3).setValues([[rpText_(x), new Date(now), rpText_(JSON.stringify(old))]]); SpreadsheetApp.flush();
  return { ok: true, at: at, x: x, e: now };   // no buzz for an edit
}

function crDel_(me, req, lock) {
  if (!isAdmin_(me)) return { ok: false, error: 'Only Harvey can remove a message.' };
  var at = Number(req.at) || 0; lock.waitLock(20000); var hit = crFind_(at); if (!hit) return { ok: false, error: 'That message isn\'t there any more.' };
  if (crMs_(hit.v[6])) return { ok: true, at: at };
  crCols_(hit.sh); var now = crBump_(Date.now());
  hit.sh.getRange(hit.row, 7, 1, 2).setValues([[new Date(now), cleanEmail_(me.Email)]]); SpreadsheetApp.flush();
  log_(me.Email, 'chat message removed', new Date(at).toISOString());
  return { ok: true, at: at, rm: now };
}

/** Who gets a buzz. Goes on the "Push queue" tab like every other alert (quiet 8pm to 8am).
    While CR_TEST is on, only Harvey gets it, with who it would have gone to. */
function crBuzz_(me, mine, toE, x) {
  try {
    if (typeof pushQueue_ !== 'function') return;
    var c = CacheService.getScriptCache(), name = String(me.Name || 'Maystone').trim(), first = name.split(/\s+/)[0], to = [], title, users = table_('Users').filter(function (u) { return cleanEmail_(u.Email) && String(u.Status) === 'Active'; });
    var help = crHelpOf_(toE), room = crRoomId_(toE) ? crRoom_(toE) : null;
    if (help) {
      if (help === mine) { users.forEach(function (u) { if (crBoss_(u) && cleanEmail_(u.Email) !== mine) to.push(cleanEmail_(u.Email)); }); title = first + ' in Help'; }
      else { to.push(help); title = first + ' replied in Help'; }
    } else if (room) {
      if (room.id !== 'ann') { var k = 'cr:buzz:' + room.id + ':' + sha_(mine).slice(0, 12); if (c.get(k)) return; c.put(k, '1', 120); }   // a run of messages in a room: one buzz
      users.forEach(function (u) { var e = cleanEmail_(u.Email); if (e !== mine && crSees_(u, room)) to.push(e); });
      title = room.id === 'ann' ? 'Announcement from ' + first : name + ' in ' + room.n;
    } else { to.push(toE); title = name; }
    if (!to.length) return;
    var body = x.slice(0, 160);
    if (CR_TEST) { body = '(test, would buzz ' + to.length + ': ' + to.map(function (e) { var u = findUser_(e); return String((u && u.Name) || e).split(/\s+/)[0]; }).join(', ') + ') ' + body; to = [ADMIN_EMAIL]; }
    pushQueue_().appendRow([new Date(), to.join(', '), title, rpText_(body.slice(0, 220)), SITE_LOGIN + '#chat', false, '']);
  } catch (e) {}
}

/** Run once from the editor, while CR_TEST is on: copies every message from "Portal chat" into the test tab, so Everyone has all the old ones. */
function crSeedTest() {
  if (!CR_TEST) throw new Error('Only for the test tab.');
  var src = SpreadsheetApp.getActive().getSheetByName(RP_CHAT), sh = crTab_();
  if (sh.getLastRow() > 1) { Logger.log('The test tab already has ' + (sh.getLastRow() - 1) + ' messages. Nothing copied.'); return; }
  var n = src ? src.getLastRow() - 1 : 0; if (n < 1) { Logger.log('No old messages.'); return; }
  var v = src.getRange(2, 1, n, 4).getValues().map(function (r) { return [r[0], r[1], r[2], r[3] === '' ? '' : rpText_(String(r[3])), '', '', '', '']; });
  sh.getRange(2, 1, v.length, CR_HEAD.length).setValues(v); CacheService.getScriptCache().remove('cr:last');
  Logger.log(v.length + ' old messages copied into ' + CR_TAB + '.');
}
/** Going live: adds the four new column headings to "Portal chat". Old rows are left exactly as they are. */
function crGoLive() {
  if (CR_TEST) throw new Error('Set CR_TEST = false first.');
  crCols_(crTab_()); CacheService.getScriptCache().remove('cr:last'); Logger.log('Portal chat has the new columns.');
}
