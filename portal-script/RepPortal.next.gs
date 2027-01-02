/* ---------------- The new rep portal (25 Dec 2026) ----------------
   A NEW FILE. Nothing that's already here is changed. Needs one line in Code.gs, in doPostRoute_, right next to the rc one
   (before the isStaff_ check):
     if (a.indexOf('rp') === 0) return json_(rp_(me, a, req, lock));   // RepPortal.gs
   Two actions, and that's all the new page uses once someone's logged in:
     rpGet { want: ['me', 'leads', 'online', 'calls', 'team', 'sales'] }   reads. No lock, except a few cells when it hands out new leads.
     rpDo  { ops: [ { op, do, ... } ] }                                    saves. Every press has its own id (op), so the same press sent
                                                                          twice is only ever counted once. The lock is held for the write and nothing else.
   Uses what's here already: findUser_, offersOf_, rcSheet_, rcRows_, rcSettings_, saveLead_, teamMap_, onbPeople_, onbStart_, eventsFor_.
   What a rep gets sent is only ever their own: their list, their calls, their sales. Of other people: the names on the team map, the numbers of
   people under them, and, once they've passed, how the people on their first week are doing. Nobody's email address is ever sent.
   It makes two tabs in the Team Portal sheet the first time it needs them: "Portal saves" (one line per press, so it can be undone and never
   counted twice) and "Portal prefs". Nothing has to be added by hand. */
var RP_READY = 15;        // leads a rep can ring RIGHT NOW. The old page counts every open one, so 15 no-answers and they've got nobody to ring
var RP_HOLD = 90;         // the most they can hold that are due in the next two days. Same two numbers, as the fix to Receptionist.gs
var RP_TRIES = 4;         // this many tries and nobody: left alone for two weeks
var RP_DAYS = 36;         // how far back their own calls go (this week and the four before)
var RP_LOG = 20000;       // lines of the Log read, same as Onboard.gs
var RP_UNDO = 720;        // minutes a call can be undone or changed for: the rest of that day. Never once Harvey's picked the booking up
var RP_SAVES = 'Portal saves', RP_SAVES_HEAD = ['Op', 'Pressed', 'Email', 'What', 'Lead ID', 'Offer', 'Before', 'After', 'Done', 'Undone', 'Got here'];
var RP_PREFS = 'Portal prefs', RP_PREFS_HEAD = ['Email', 'Prefs', 'Updated'];
var RP_CALL = 'AI receptionist', RP_NEVER = /want(s)? ringing again/i;
var RP_OUT = { na: 'No answer', back: 'Call back', no: 'Not interested', wrong: 'Wrong number', book: 'Demo booked' };

function rp_(me, a, req, lock) {
  if (a === 'rpGet') return rpGet_(me, req, lock);
  if (a === 'rpDo') return rpDo_(me, req, lock);
  if (a === 'rpStaff') return rpStaff_(me, req, lock);
  if (a === 'rpPic') return rpPic_(me, req, lock);
  if (a === 'rpNumbers') return rpNumbers_(me);
  if (a === 'rpChat') return rpChat_(me, req);
  if (a === 'rpSay') return rpSay_(me, req, lock);
  if (a === 'rpChat2' || a === 'rpSay2' || a === 'rpEdit' || a === 'rpDel') return crRoute_(me, a, req, lock);   // ChatRooms.gs (29 Dec, test copy)
  if (a === 'rpDemo') return rpDemo_(me, req);
  if (a === 'rpBook') return rpBook_(me);
  if (a === 'rpBookSave') return rpBookSave_(me, req, lock);
  if (a === 'rpBookCancel') return rpBookCancel_(me, req, lock);
  if (a === 'rpSignGet') return rpSignGet_(me);          // RepSign.gs
  if (a === 'rpSign') return rpSign_(me, req, lock);
  if (a === 'rpSignRead') return rpSignRead_(me, req);
  return { ok: false, error: 'Unknown action.' };
}

/* ================= reads ================= */
/** Each part stands on its own, so one that fails doesn't take the rest of the page with it. */
function rpGet_(me, req, lock) {
  RP_ROWS = null;
  var view = !!(req.asrep && isAdmin_(me)); if (view) me = rpAsRep_(me);   // 27 Dec: Harvey's "See the rep portal"
  var P = { me: rpMe_, leads: rpLeads_, online: rpOnline_, calls: rpCalls_, team: rpTeam_, sales: rpSales_, pics: rpPics_ }, out = { ok: true, now: Date.now(), who: cleanEmail_(me.Email) };
  if (view) P.leads = function () { return { ok: true, leads: rpViewLeads_(), lists: { rec: { free: 0, error: '' } } }; };   // made-up businesses: nothing real is ever handed to him here
  (Array.isArray(req.want) ? req.want : ['me']).forEach(function (k) {
    if (!P.hasOwnProperty(k)) return;
    try { out[k] = P[k](me, req, lock); } catch (e) { console.error(e); out[k] = { ok: false, error: 'Something went wrong. Try again in a minute.' }; }
  });
  return out;
}

/** Who they are, what they're on, whether their list's open, and where they are on their first week. */
function rpMe_(me) {
  var email = cleanEmail_(me.Email), names = String(me.Name || '').trim().split(/\s+/), offers = offersOf_(me), done = progressFor_(email), f = rpFirst_(me), s = rcOn_(me) ? rcPublic_(rcSettings_(), false) : null;
  return { ok: true, pic: rpPicIds_()[email] || '', name: String(me.Name || '').trim(), first: names[0] || 'there', email: email, role: String(me.Role || 'Rep'), staff: isStaff_(me), admin: isAdmin_(me), limited: limited_(me), staffInfo: isStaff_(me) ? rpStaffInfo_() : null, joined: me.Joined ? new Date(me.Joined).getTime() || 0 : 0,
    hasPassword: hasPassword_(email), offers: offers, locked: onbLeadsLocked_(me), sign: typeof rsState_ === 'function' ? rsState_(me) : null, signed: /^signed$/i.test(String(me.Contract || '').trim()), first7: f,
    pass: [ONB_STANDARD, ONB_CONVOS], events: eventsFor_(LEVEL[me.Role] || 1), lessons: Object.keys(done).filter(function (t) { return t.indexOf('Lesson: ') === 0; }).map(function (t) { return t.slice(8); }),
    prefs: rpPrefs_(email).prefs, recep: s ? { demo: s.demoNumber, script: s.script, scriptOk: s.scriptOk, answers: s.answers, answersOk: s.answersOk } : null };
}

/* ---------- the numbers, for Harvey and Kamron only: when people pick up, by hour, day and trade. Read-only, off the Log ---------- */
function rpNumbers_(me) {
  if (!isStaff_(me)) return { ok: false, error: 'Only Harvey and managers can see this.' };
  var c = CacheService.getScriptCache(), hit = c.get('rp:nums'); if (hit) return JSON.parse(hit);
  RP_ROWS = null; var since = Date.now() - RP_DAYS * 86400000, tz = 'Europe/London', es = table_('Users').map(function (u) { return cleanEmail_(u.Email); }).filter(String), by = rpCallsOf_(es, since);
  var H = {}, D = {}, T = {}, W = {}, trade = {}, t = rcSheet_(true), n = 0;
  if (t) rcRows_(t).forEach(function (o) { var id = String(o['Lead ID']).trim(); trade[id] = str_(o.Trade, 40); if (o['RC status'] === 'Not interested' && o['RC why']) { var w = str_(o['RC why'], 60); W[w] = (W[w] || 0) + 1; } });
  var add = function (o, k, x) { var a = o[k] = o[k] || [0, 0, 0]; a[0]++; if (x[1] !== 'n' && x[1] !== 'w') a[1]++; if (x[1] === 'd') a[2]++; };
  Object.keys(by).forEach(function (e) { by[e].forEach(function (x) { n++; var d = new Date(x[0]); add(H, Number(Utilities.formatDate(d, tz, 'H')), x); add(D, Number(Utilities.formatDate(d, tz, 'u')), x); if (x[3] === 'rec' && trade[x[2]]) add(T, trade[x[2]], x); }); });
  var out = { ok: true, days: RP_DAYS, calls: n, hours: H, wdays: D, trades: T, whys: W };
  try { c.put('rp:nums', JSON.stringify(out), 300); } catch (e) {} return out;
}

/* ---------- profile pictures ----------
   Kept on their own tab as a small square (the page shrinks it before it's sent, which also strips out where it was taken). The page asks for a picture by its id,
   and only gets ids for people it can already see, so nobody's email is needed. Nobody has to have one. */
var RP_PICS = 'Portal pictures', RP_PICS_HEAD = ['Email', 'Id', 'Picture', 'Updated'];
function rpPicIds_() {
  var c = CacheService.getScriptCache(), hit = c.get('rp:pics'); if (hit) return JSON.parse(hit);
  var sh = SpreadsheetApp.getActive().getSheetByName(RP_PICS), o = {}; if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) { var e = cleanEmail_(r[0]); if (e && r[1]) o[e] = String(r[1]); });
  try { c.put('rp:pics', JSON.stringify(o), 600); } catch (e) {} return o;
}
function rpPics_(me, req) {
  var ids = (Array.isArray(req.pics) ? req.pics : []).slice(0, 40).map(String), got = {}, sh = SpreadsheetApp.getActive().getSheetByName(RP_PICS); if (!sh || !ids.length || sh.getLastRow() < 2) return { ok: true, got: got };
  sh.getRange(2, 2, sh.getLastRow() - 1, 2).getValues().forEach(function (r) { var id = String(r[0]); if (id && ids.indexOf(id) !== -1) got[id] = String(r[1]); }); return { ok: true, got: got };
}
/** Your own picture on or off. Harvey can take anyone's down, and nobody but them can put one up. */
function rpPic_(me, req, lock) {
  var mine = cleanEmail_(me.Email), email = req.email ? cleanEmail_(req.email) : mine, pic = String(req.pic || '');
  if (email !== mine && (pic || !isAdmin_(me))) return { ok: false, error: 'You can only change your own picture.' };
  if (pic && (pic.length > 45000 || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+\/]+={0,2}$/.test(pic))) return { ok: false, error: 'That picture didn\'t work. Try a different one.' };
  lock.waitLock(20000); var sh = rpTab_(RP_PICS, RP_PICS_HEAD), n = sh.getLastRow() - 1, v = n > 0 ? sh.getRange(2, 1, n, 1).getValues() : [], row = 0, id = pic ? Utilities.getUuid().replace(/-/g, '') : '';
  for (var i = 0; i < v.length; i++) if (cleanEmail_(v[i][0]) === email) { row = i + 2; break; }
  if (row || pic) sh.getRange(row || sh.getLastRow() + 1, 1, 1, 4).setValues([[email, id, pic, new Date()]]);
  SpreadsheetApp.flush(); CacheService.getScriptCache().remove('rp:pics'); CacheService.getScriptCache().remove('rp:team:' + sha_(mine).slice(0, 16)); log_(me.Email, pic ? 'picture added' : 'picture taken down', email);
  return { ok: true, id: id };
}

/* ---------- Harvey's side. Everything else on it uses the actions the old portal already has ---------- */
/** Who's signed and who hasn't, off the Contract column on Users. The old portal never sends it. */
function rpStaffInfo_() { var c = {}; table_('Users').forEach(function (u) { var v = String(u.Contract || '').trim(); if (v) c[cleanEmail_(u.Email)] = v; }); return { contract: c, pics: rpPicIds_(), agr: typeof rsWaiting_ === 'function' ? rsWaiting_() : {} }; }
/** Harvey only: marks someone's agreement as signed, which opens their list. The same as typing Signed in their Contract cell. */
function rpStaff_(me, req, lock) {
  if (!isAdmin_(me)) return { ok: false, error: 'Only Harvey can do that.' };
  if (req['do'] !== 'signed') return { ok: false, error: 'Unknown action.' };
  var u = findUser_(cleanEmail_(req.email)); if (!u) return { ok: false, error: 'They haven\'t got a login yet.' };
  if (!/^waiting$/i.test(String(u.Contract || '').trim())) return { ok: false, error: 'They\'re not waiting to sign.' };
  lock.waitLock(20000); userColSet_(u.Email, 'Contract', 'Signed'); log_(me.Email, 'agreement signed', cleanEmail_(u.Email)); try { if (typeof rsApprove_ === 'function') rsApprove_(cleanEmail_(u.Email), cleanEmail_(me.Email)); } catch (e) { console.error(e); }
  try { CacheService.getScriptCache().remove('onb:board2'); if (typeof fastBump_ === 'function') fastBump_(); } catch (e) {}
  return { ok: true };
}

/** Everyone who came through the pipeline and has a login. Kept for a minute, and the last good copy for 6 hours in case the database is down. null = no idea. */
function rpPeople_() {
  var c = CacheService.getScriptCache(), hit = c.get('rp:ppl'); if (hit) return JSON.parse(hit);
  try {
    var l = onbPeople_('login_at=not.is.null&status=eq.active').map(function (p) { return { email: cleanEmail_(p.email), stage: p.stage, flag: p.flag || '', login_at: p.login_at }; }).filter(function (p) { return p.email; });
    try { c.put('rp:ppl', JSON.stringify(l), 60); c.put('rp:pplold', JSON.stringify(l), 21600); } catch (e) {}
    return l;
  } catch (e) { var old = c.get('rp:pplold'); return old ? JSON.parse(old) : null; }
}
function rpNew_(p) { return ['onboarded', 'trial'].indexOf(p.stage) !== -1 && ['passed_week1', 'fast_track'].indexOf(p.flag) === -1; }
/** Their first week. on = still on it (or didn't pass it). If we can't tell, on is true, so nobody's shown anything they shouldn't be. */
function rpFirst_(me) {
  var email = cleanEmail_(me.Email), all = rpPeople_(); if (!all) return { on: !isStaff_(me), known: false };
  var p = all.filter(function (x) { return x.email === email; })[0]; if (!p) return { on: false, known: true };
  if (!rpNew_(p)) return { on: false, known: true, passed: true, start: onbStart_(me, p.login_at, false) || 0 };
  var t = onbStart_(me, p.login_at, true);   // the clock starts the moment they open their list, not up to ten minutes later
  return { on: true, known: true, waiting: !t, start: t || 0, ends: t ? t + ONB_WEEK_DAYS * 86400000 : 0, last: t ? t + ONB_TRIAL_DAYS * 86400000 : 0, flag: p.flag };   // last: they get a second week if they need it
}

/* ---------- the list ---------- */
function rpTest_(me) { return /^test\b/i.test(String(me.Name || '')); }   // a login whose name starts with Test is never handed a real lead
function rpMs_(v) { var t = v instanceof Date ? v.getTime() : v ? new Date(v).getTime() : NaN; return isNaN(t) ? 0 : t; }
var RP_S = { 'New': 'new', '': 'new', 'No answer': 'try', 'Call back': 'back', 'Not interested': 'no', 'Demo booked': 'demo' };
/** One lead the way the page wants it, whichever list it's off. s: new, try, back, demo, no. */
function rpRec_(o) {
  var due = rpMs_(o['RC next call']), notes = str_(o['RC notes'], 600), m = notes.match(/^Ring: ([^.]*)\.\s*/), st = RP_S[String(o['RC status'] || '')] || 'new';
  return { id: String(o['Lead ID']).trim(), o: 'rec', b: str_(o.Business, 120), t: str_(o.Trade, 60), w: str_(o.Town, 60), p: rcDigits_(o.Phone), s: st, n: Number(o['RC tries'] || 0), due: st === 'demo' ? 0 : due,
    c: str_(o['RC contact'], 80), m: rcDigits_(o['RC mobile']), best: m ? m[1] : st === 'demo' && due ? Utilities.formatDate(new Date(due), 'Europe/London', 'EEE d MMM, HH:mm') : '', why: str_(o['RC why'], 300), note: m ? notes.slice(m[0].length) : notes, first: rpMs_(o.Added), last: rpMs_(o['RC last call']), res: st === 'demo' ? str_(o['RC result'], 40) : '' };   // res: what Harvey's marked it as on the old page
}
function rpReady_(l, now) { return l.s === 'new' || ((l.s === 'try' || l.s === 'back') && l.due <= now); }
function rpLeads_(me, req, lock) {
  if (onbLeadsLocked_(me)) return { ok: true, locked: true, leads: [] };
  var out = { ok: true, leads: [], lists: {} };
  if (rcOn_(me)) { var a = rpRecLeads_(me, lock); out.lists.rec = { free: a.free, error: a.error || '' }; out.leads = out.leads.concat(a.leads); }
  if (onOffer_(me, OFFER_HGM)) { var b = rpWebLeads_(me); out.lists.web = { error: b.error || '' }; out.leads = out.leads.concat(b.leads); }
  return out;
}
function rpRecLeads_(me, lock) {
  var t = rcSheet_(true); if (!t) return { leads: [], free: 0, error: 'The AI receptionist list isn\'t there yet.' };
  var rows = rcRows_(t), email = cleanEmail_(me.Email), now = Date.now(), mine = [], free = [];
  rows.forEach(function (o) { var rep = cleanEmail_(o['RC rep']); if (rep === email) mine.push(o); else if (!rep && !o['RC status'] && rcDigits_(o.Phone)) free.push(o); });
  var L = mine.map(rpRec_), held = L.filter(function (l) { return rpReady_(l, now + 2 * 86400000); }).length, need = Math.min(RP_READY - L.filter(function (l) { return rpReady_(l, now); }).length, RP_HOLD - held);
  if (need > 0 && free.length && !isStaff_(me) && !rpTest_(me)) { var got = rpDeal_(t, free, need, email, lock); L = L.concat(got.map(rpRec_)); free.length -= got.length; }
  // everything open, everyone booked in, and the last 100 that said no
  var no = L.filter(function (l) { return l.s === 'no'; }).sort(function (a, b) { return b.last - a.last; }).slice(0, 100);
  rpRang_(L.filter(function (l) { return l.s === 'demo' && !l.res && l.last > now - 14 * 86400000; }).slice(0, 60));
  return { leads: L.filter(function (l) { return l.s !== 'no'; }).concat(no), free: free.length };
}
/** Puts the last time they rang the demo number on each booking (rang). It comes off the table rc_rings, which the demo line alerts fill in. Until
    that's switched on there's no table, and this does nothing: it looks once every ten minutes, and a rep's list never waits on it going wrong. */
function rpRang_(booked) {
  var c = CacheService.getScriptCache(), by = {}, keys; if (!booked.length || c.get('rp:norings')) return;
  booked.forEach(function (l) { [l.p, l.m].forEach(function (n) { var k = rcKey10_(n); if (k) (by[k] = by[k] || []).push(l); }); }); keys = Object.keys(by); if (!keys.length) return;
  try {
    var r = sbFetch_('GET', 'rc_rings?select=phone10,at&phone10=in.(' + keys.join(',') + ')&order=at.desc&limit=300'); if (r.code !== 200 || !Array.isArray(r.json)) throw new Error('rc_rings ' + r.code);
    r.json.forEach(function (x) { var t = Date.parse(x.at); (by[x.phone10] || []).forEach(function (l) { if (t > l.last - 2 * 3600000 && t > (l.rang || 0)) l.rang = t; }); });   // two hours before the booking still counts: most of them ring it while the rep's on the line
  } catch (e) { try { c.put('rp:norings', '1', 600); } catch (e2) {} }
}
/** Hands out the oldest leads nobody's got. Everything's worked out first. The lock covers checking those few rows are still free, and marking them. */
function rpDeal_(t, free, need, email, lock) {
  var cs = t.head.indexOf('RC status'), cr = t.head.indexOf('RC rep'), pick = free.slice(0, need + 5), got = [];
  if (cs === -1 || cr === -1) { rcSheet_(false); return []; }                         // brand new tab: the headings go on now, the leads next time
  if (!lock.tryLock(4000)) return [];                                                 // someone's saving. They keep what they've got, and get topped up next time
  try {
    var a = pick[0]._row, z = pick[pick.length - 1]._row, lo = Math.min(cs, cr), v = t.sh.getRange(a, 1, z - a + 1, Math.max(cs, cr) + 1).getValues();
    for (var i = 0; i < pick.length && got.length < need; i++) {
      var o = pick[i], r = v[o._row - a]; if (String(r[0]).trim() !== String(o['Lead ID']).trim() || r[cs] || r[cr]) continue;   // moved, or gone to someone else a second ago
      if (Math.abs(cs - cr) === 1) t.sh.getRange(o._row, lo + 1, 1, 2).setValues([cs < cr ? ['New', email] : [email, 'New']]); else { t.sh.getRange(o._row, cs + 1).setValue('New'); t.sh.getRange(o._row, cr + 1).setValue(email); }
      o['RC status'] = 'New'; o['RC rep'] = email; got.push(o);
    }
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  return got;
}

/* ---------- websites: the rep's own tab in Call Lists ---------- */
/** Sheets turns 17:30 into a date in 1899. This gets the time back out, whichever way it's held. */
function rpHm_(v) { if (v instanceof Date) return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, 'Europe/London', 'HH:mm'); var m = String(v || '').match(/(\d{1,2})[:.](\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : ''; }
function rpWhen_(day, hm) { var d = day instanceof Date ? new Date(day.getTime()) : null, t = String(hm || '').split(':'); if (!d || isNaN(d.getTime())) return 0; d.setHours(Number(t[0]) || 9, Number(t[1]) || 0, 0, 0); return d.getTime(); }
function rpWeb_(o) {
  var out = String(o.Outcome || '').trim(), called = String(o['Called (tick)'] || '').trim(), st = o['Do not call'] === true ? 'no' : /^yes/i.test(out) ? 'demo' : /call\s*back/i.test(out) ? 'back' : out ? 'no' : called ? 'try' : 'new', hm = rpHm_(o['Callback time']), at = rpWhen_(o['Next contact'], hm);
  var note = str_(o['Call notes'], 3000), c = note.match(/^Ask for ([^.\n]{1,60})\.\s*/), r = c ? note.slice(c[0].length) : note, b = r.match(/^Ring: ([^.]*)\.\s*/), dead = /dead number|not in service/i.test(out + ' ' + called);
  return { id: String(o['Lead ID']).trim(), o: 'web', b: str_(o.Business, 120), t: str_(o.Trade, 60), w: str_(o.Town, 60), p: rcDigits_(o.Phone), s: st, n: Number(o.Tries || 0) + (called && !/^(no answer|voicemail|busy)/i.test(called) ? 1 : 0), due: st === 'back' ? at : 0, c: c ? c[1] : '', m: /@/.test(o['Client email']) ? str_(o['Client email'], 120) : rcDigits_(o['Client email']),
    best: b ? b[1] : st === 'demo' && at ? Utilities.formatDate(new Date(at), 'Europe/London', 'EEE d MMM') + (hm ? ', ' + hm : '') : '', why: st !== 'no' ? '' : o['Do not call'] === true ? 'Doesn\'t want ringing again' : dead ? 'Wrong number' : str_(o['No reason'], 120) || out, note: b ? r.slice(b[0].length) : r, first: 0, last: 0,
    r: Number(o['Google rating']) || 0, v: Number(o['Google reviews']) || 0, web: str_(o['What\'s wrong online'], 80), maps: /^https:/.test(o['Google Maps']) ? String(o['Google Maps']) : '', link: st === 'demo' && /^https:/.test(o['Preview link']) ? String(o['Preview link']) : '',
    res: st !== 'demo' ? '' : /^paid/i.test(String(o.Paid || '').trim()) ? 'Paid' : /^not interested/i.test(String(o['CB status'] || '')) ? 'Not for them' : Number(o.Views) > 0 ? 'Opened it' : String(o['Sent to client'] || '').trim() ? 'Preview sent' : '' };
}
function rpWebRows_(sh) { var lr = lastIdRowOf_(sh), h = headOf_(sh); if (lr < 2) return []; return sh.getRange(2, 1, lr - 1, h.length).getValues().map(function (r, i) { var o = { _row: i + 2 }; h.forEach(function (k, c) { if (k) o[k] = r[c]; }); return o; }).filter(function (o) { return String(o['Lead ID']).trim(); }); }
function rpWebLeads_(me) { var t = leadTab_(me, ''); if (t.error) return { leads: [], error: t.error }; return { leads: rpWebRows_(t.sh).map(rpWeb_) }; }

/** Google rating and what they've got online, for the receptionist leads. It's on the main call lists, so it's looked up by Lead ID after the list's on
    the screen, and remembered. Only for leads that are theirs. { id: [rating, reviews, online, maps] } */
function rpOnline_(me, req) {
  var c = CacheService.getScriptCache(), out = {}, email = cleanEmail_(me.Email), want = {}, t = rcSheet_(true); if (!t || onbLeadsLocked_(me)) return { ok: true, got: out };
  var ask = (Array.isArray(req.ids) ? req.ids : []).slice(0, 40).map(function (x) { return String(x); }), from = [];
  rcRows_(t).forEach(function (o) { var id = String(o['Lead ID']).trim(); if (cleanEmail_(o['RC rep']) === email && ask.indexOf(id) !== -1) { want[id] = 1; var f = String(o['From tab'] || '').trim(); if (f && from.indexOf(f) === -1) from.push(f); } });
  Object.keys(want).forEach(function (id) { var h = c.get('rp:on:' + id); if (h) { out[id] = JSON.parse(h); delete want[id]; } });
  if (Object.keys(want).length) {
    var ss = SpreadsheetApp.openById(CALL_LISTS_ID), tabs = from.concat([POOL_TAB]).map(function (n) { return ss.getSheetByName(n); }).filter(Boolean);
    repTabs_().forEach(function (s) { if (!tabs.some(function (x) { return x.getName() === s.getName(); })) tabs.push(s); });
    for (var i = 0; i < tabs.length && Object.keys(want).length; i++) {
      var sh = tabs[i], h = headOf_(sh), lr = lastIdRowOf_(sh); if (lr < 2 || h[0] !== 'Lead ID' || h.indexOf('Google rating') === -1) continue;
      sh.getRange(2, 1, lr - 1, 1).getValues().forEach(function (r, j) {
        var id = String(r[0]).trim(); if (!want[id]) return; var v = sh.getRange(j + 2, 1, 1, h.length).getValues()[0], g = function (k) { var x = h.indexOf(k); return x === -1 ? '' : v[x]; };
        out[id] = [Number(g('Google rating')) || 0, Number(g('Google reviews')) || 0, str_(g('What\'s wrong online'), 80), /^https:/.test(g('Google Maps')) ? String(g('Google Maps')) : '']; delete want[id];
        try { c.put('rp:on:' + id, JSON.stringify(out[id]), 21600); } catch (e) {}
      });
    }
    Object.keys(want).forEach(function (id) { out[id] = [0, 0, '', '']; });   // not on any list any more. Nothing to show, and no need to keep asking
  }
  return { ok: true, got: out };
}

/* ---------- calls: their own lines in the Log ---------- */
var RP_ROWS = null;
function rpRows_() { if (RP_ROWS) return RP_ROWS; var lg = sheet_('Log'), last = lg ? lg.getLastRow() : 0, from = Math.max(2, last - RP_LOG); return (RP_ROWS = last >= 2 ? lg.getRange(from, 1, last - from + 1, 4).getValues() : []); }
/** The Log's lines as calls: [when, what, lead, offer]. what: n no answer, w wrong number (a call, not a conversation), c call back, x said no, d booked in, s spoke to them.
    Counts exactly what Onboard.gs counts, so the page and the first-week pass can't disagree. */
function rpCallsOf_(emails, since) {
  var out = {}, web = {}; emails.forEach(function (e) { out[e] = []; });
  rpRows_().forEach(function (r) {
    var act = String(r[2]); if (act !== RP_CALL && act !== 'call logged' && act !== 'preview booked' && act !== 'outcome') return;
    var e = cleanEmail_(r[1]); if (!out.hasOwnProperty(e)) return; var t = rpMs_(r[0]); if (!t || t < since) return;
    var d = String(r[3] || '').split(' · '), id = String(d[0] || '').trim(), res = d.slice(1).join(' · ');
    if (act === RP_CALL) { out[e].push([t, /wrong number/i.test(res) ? 'w' : ONB_NA.test(res) ? 'n' : /demo booked/i.test(res) ? 'd' : /call back/i.test(res) ? 'c' : /not interested/i.test(res) ? 'x' : 's', id, 'rec']); return; }
    if (act === 'call logged') { var c = [t, /not in service|dead|wrong/i.test(res) ? 'w' : ONB_NA.test(res) ? 'n' : 's', id, 'web']; out[e].push(c); web[e + id] = c; return; }
    var w = web[e + id]; if (!w || Math.abs(t - w[0]) > 12e4) return;                    // a website call writes two lines, one after the other
    if (act === 'preview booked') w[1] = 'd'; else if (w[1] === 's') w[1] = /call\s*back/i.test(res) ? 'c' : /dead number/i.test(res) ? 'w' : 'x';
  });
  return out;
}
function rpCalls_(me) { var e = cleanEmail_(me.Email), since = Date.now() - RP_DAYS * 86400000; return { ok: true, since: since, calls: rpCallsOf_([e], since)[e] }; }

/* ---------- the team ---------- */
/** Midnight on Monday, London. */
function rpMonday_(ms) { var tz = 'Europe/London', d = new Date(ms), x = new Date(Utilities.formatDate(d, tz, 'yyyy'), Number(Utilities.formatDate(d, tz, 'M')) - 1, Number(Utilities.formatDate(d, tz, 'd')) - (Number(Utilities.formatDate(d, tz, 'u')) - 1)); return x.getTime(); }
function rpSum_(calls) { var s = { all: calls.length, spoke: 0, d: 0 }; calls.forEach(function (c) { if (c[1] !== 'n' && c[1] !== 'w') s.spoke++; if (c[1] === 'd') s.d++; }); return s; }
/** The live team map as they'd see it, plus who their people have spoken to. Then, only for someone who's passed, whoever's on their first week. */
function rpTeam_(me) {
  var c = CacheService.getScriptCache(), email = cleanEmail_(me.Email), key = 'rp:team:' + sha_(email).slice(0, 16), hit = c.get(key); if (hit) return JSON.parse(hit);
  var m = teamMap_({ Email: email, Name: me.Name, Role: 'Rep', Status: 'Active' }), keyOf = {}, mine = {}, all = {}, now = Date.now(), mon = rpMonday_(now), f = rpFirst_(me), staff = isStaff_(me);
  table_('Users').forEach(function (u) { var e = cleanEmail_(u.Email); if (e) { keyOf[sha_(e).slice(0, 12)] = e; all[e] = u; } });
  m.people.forEach(function (p) { if (!p.other && keyOf[p.key]) mine[keyOf[p.key]] = 1; });
  var lwk = mon - 7 * 86400000, d7 = now - 7 * 86400000, calls = rpCallsOf_(Object.keys(mine), Math.min(lwk, d7)), fresh = {}, first = [], today = Utilities.formatDate(new Date(now), 'Europe/London', 'yyyy-MM-dd');
  (rpPeople_() || []).forEach(function (p) { if (rpNew_(p) && all[p.email] && String(all[p.email].Status) === 'Active') { var t = onbStart_(all[p.email], p.login_at, false); fresh[p.email] = t || 0; } });
  var pics = rpPicIds_(), people = m.people.map(function (p) {
    var o = {}, e = keyOf[p.key]; if (e && pics[e]) o.pic = pics[e]; ['name', 'full', 'under', 'role', 'team', 'colour', 'other', 'stage'].forEach(function (k) { if (p[k] !== undefined && p[k] !== '') o[k] = p[k]; });
    if (p.other) return o;
    ['why', 'today', 'calls7', 'prev7', 'prevAll', 'wkCalls', 'wkPrev', 'wkSales', 'lwCalls', 'lwPrev', 'lwCallsSame', 'lwPrevSame', 'sales', 'joined', 'lastCall', 'lastAt', 'lastLogin', 'referredBy', 'where'].forEach(function (k) { if (p[k] !== undefined && p[k] !== '') o[k] = p[k]; });
    if (e) {   // the live map only counts website bookings. Theirs on the receptionist count as well here, and the colour's worked out again with the live map's own rule
      var c0 = calls[e] || [], cut = function (a, z) { return rpSum_(c0.filter(function (x) { return x[0] >= a && x[0] < z; })); }, s = cut(mon, now + 1);
      o.wkSpoke = s.spoke; o.wkPrev = s.d; o.lwPrev = cut(lwk, mon).d; o.lwPrevSame = cut(lwk, d7).d; o.prev7 = Math.max(Number(p.prev7) || 0, cut(d7, now + 1).d); o.prevAll = Math.max(Number(p.prevAll) || 0, o.prev7, s.d); if (e in fresh) o.trial = 1;
      if (p.colour !== 'boss') { var col = colour_({ role: p.role, lastCall: p.lastCall, joined: p.joined, lastLogin: p.lastLogin, calls7: p.calls7, prev7: o.prev7 }, today); o.colour = col.colour; o.why = String(col.why).replace(/previews/, 'booked'); }
    }
    if (e !== email && p.phone) o.phone = rcDigits_(p.phone);                                                                                     // their own people only, for the message button
    return o;
  });
  if (staff || (f.known && !f.on)) {
    var es = Object.keys(fresh).filter(function (e) { return e !== email && fresh[e] && now - fresh[e] < ONB_TRIAL_DAYS * 86400000; }), from = Math.min.apply(null, es.map(function (e) { return fresh[e]; }).concat([now])), cs = rpCallsOf_(es, from), name = {}; m.people.forEach(function (p) { name[keyOf[p.key]] = p.name; });
    es.forEach(function (e) {
      var mineC = cs[e].filter(function (x) { return x[0] >= fresh[e]; }), s = rpSum_(mineC), days = {}; mineC.forEach(function (x) { var d = Utilities.formatDate(new Date(x[0]), 'Europe/London', 'yyyy-MM-dd'); days[d] = (days[d] || 0) + 1; });
      first.push({ td: days[Utilities.formatDate(new Date(now), 'Europe/London', 'yyyy-MM-dd')] || 0, name: name[e] || '', full: String(all[e].Name || '').trim(), day: Math.floor((now - fresh[e]) / 86400000) + 1, all: s.all, sp: s.spoke, d: s.d, st: Object.keys(days).sort().map(function (d) { return days[d]; }) });
    });
    first.sort(function (a, b) { return b.all - a.all; });
  }
  var out = { ok: true, me: m.me, centre: m.centre, people: people, waiting: m.waiting.map(function (w) { return { name: w.name, full: w.full, under: w.under, where: w.where, referredBy: w.referredBy, stage: 'applied', colour: 'applied', role: 'Applicant', joined: w.joined, applied: w.applied, why: w.why }; }), first: first, trial: f.on };
  try { c.put(key, JSON.stringify(out), 45); } catch (e) {}
  return out;
}

/* ---------- pay ---------- */
/** Their own sales, newest first. What a receptionist sale pays isn't decided, so no figure for one ever leaves here, even if there's one in the sheet. */
function rpSales_(me) {
  var email = cleanEmail_(me.Email);
  return { ok: true, sales: table_('Sales').filter(function (s) { return cleanEmail_(s['Rep email']) === email; }).map(function (s) {
    var t = rpMs_(s.Date), rec = /receptionist/i.test(String(s.Partner));
    return { c: str_(String(s['Customer / lead']).replace(/^(L|GA)\d+\s+/, ''), 80), o: str_(s.Partner, 40), s: { 'Pending': 'pending', 'Cleared': 'cleared', 'Paid out': 'paid', 'Refunded': 'refunded' }[s.Status] || 'pending', sold: t, clears: t ? t + CLEAR_DAYS * 86400000 : 0, pay: rec ? null : Number(s.Commission) || 0 };
  }).sort(function (a, b) { return b.sold - a.sold; }).slice(0, 80) };
}

/* ================= saves ================= */
function rpTab_(name, head) { var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(name); if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setFontWeight('bold'); } return sh; }
/** Text that has to stay as it was typed. Without the ' Sheets eats the 0 off a phone number, turns "5pm" into a date and runs anything starting with =. */
function rpText_(v) { v = String(v == null ? '' : v); return v ? '\'' + v : ''; }
function rpDo_(me, req, lock) {
  var ops = (Array.isArray(req.ops) ? req.ops : []).slice(0, 10), done = [];
  for (var i = 0; i < ops.length; i++) {
    var q = ops[i] || {}, r;
    try { r = rpOne_(me, q, lock); } catch (e) { console.error(e); r = { ok: false, again: true, error: 'Something went wrong. Try again in a minute.' }; }
    try { lock.releaseLock(); } catch (e2) {}
    r.op = String(q.op || ''); done.push(r); if (r.again) break;     // the rest wait their turn, so nothing's ever saved out of order
  }
  try { if (typeof fastBump_ === 'function') fastBump_(); } catch (e3) {}
  return { ok: true, now: Date.now(), who: cleanEmail_(me.Email), done: done };
}
function rpNo_(code, error) { return { ok: false, code: code, error: error }; }
/** The line in "Portal saves" for a press we've had before. */
function rpFind_(op) {
  var sh = rpTab_(RP_SAVES, RP_SAVES_HEAD), last = sh.getLastRow(), from = Math.max(2, last - 4000); if (last < 2) return null;
  var v = sh.getRange(from, 1, last - from + 1, 1).getValues();
  for (var i = v.length - 1; i >= 0; i--) if (String(v[i][0]) === op) { var r = sh.getRange(from + i, 1, 1, RP_SAVES_HEAD.length).getValues()[0], o = { _row: from + i }; RP_SAVES_HEAD.forEach(function (h, c) { o[h] = r[c]; }); return o; }
  return null;
}
function rpOne_(me, q, lock) {
  var op = String(q.op || ''), what = String(q['do'] || ''), c = CacheService.getScriptCache(), email = cleanEmail_(me.Email);
  if (!/^[a-z0-9]{12,40}$/.test(op)) return rpNo_('bad', 'That didn\'t save. Refresh the page and try again.');
  var had = c.get('rp:op:' + op); if (had) return JSON.parse(had);                         // we've done this one. Same answer again, nothing counted twice
  var r;
  if (what === 'log' && q.fix) { var un = rpUndo_(me, { of: String(q.fix) }, lock); if (!un.ok) return un.code === 'late' ? rpNo_('late', 'Harvey\'s already picked that one up, so it stays as it was.') : un; }   // logged it wrong: the first one comes off, then this one goes on. If the first can't come off, neither happens
  if (what === 'lesson') r = rpLesson_(me, q); else if (what === 'prefs') r = rpSavePrefs_(me, q); else if (what === 'undo') r = rpUndo_(me, q, lock);
  else if (['log', 'move', 'note', 'again'].indexOf(what) !== -1) r = q.o === 'web' ? rpWebDo_(me, q, op, what, lock) : rpRecDo_(me, q, op, what, lock);
  else return rpNo_('bad', 'Unknown action.');
  if (r.ok) try { c.put('rp:op:' + op, JSON.stringify(r), 21600); } catch (e) {}
  return r;
}
/** When they pressed it, not when it got here. A call made with no signal at 10:05 was made at 10:05. Never in the future, never more than 3 days back. */
function rpAt_(q) { var n = Date.now(), t = Number(q.at) || n; return new Date(Math.min(n, Math.max(n - 3 * 86400000, t))); }
/** No answer: three hours later, or 10 the next morning after 4pm. Four tries and nobody (Harvey, 27 Dec 2026, it was six): two weeks. */
function rpNext_(at, tries) { var d = new Date(at.getTime() + 3 * 3600000); if (Number(Utilities.formatDate(at, 'Europe/London', 'H')) >= 16) { d = new Date(at.getTime() + 86400000); d.setHours(10, 0, 0, 0); } if (tries >= RP_TRIES) d = new Date(at.getTime() + 14 * 86400000); return d; }
/** Checks what they typed before anything's touched. Returns { error } or the clean version. */
function rpCheck_(q, at) {
  var out = String(q.out || ''), o = { out: out, contact: str_(q.contact, 80), note: q.note == null ? null : str_(q.note, q.o === 'web' ? 2900 : 480), why: str_(q.why, 300), best: str_(q.best, 80).replace(/(\d)\.(\d)/g, '$1:$2').replace(/\./g, ''), when: q.when ? new Date(Number(q.when) || q.when) : null };
  if (!RP_OUT.hasOwnProperty(out)) return { error: 'Pick how it went.' };
  if (out === 'back' && (!o.when || isNaN(o.when.getTime()) || o.when.getTime() < at.getTime() - 60000)) return { error: 'Pick when to call them back.' };
  if (out === 'no' && !o.why) return { error: 'Say what put them off.' };
  if (out === 'book') { if (!o.contact) return { error: 'Get their name first.' }; var m = String(q.mobile || '').trim(); o.mobile = q.o === 'web' && /@/.test(m) ? cleanEmail_(m) : rcDigits_(m); if (!o.mobile || (!/@/.test(o.mobile) && !/^0\d{9,10}$/.test(o.mobile))) return { error: 'That number doesn\'t look right.' }; }
  return o;
}

/* ---------- the receptionist list ---------- */
function rpGrab_(t, id, seen) {   // the row, found without the lock, then checked again with it
  var n = t.sh.getLastRow() - 1; if (n < 1) return 0; if (seen && String(t.sh.getRange(seen, 1).getValue()).trim() === id) return seen;
  var v = t.sh.getRange(2, 1, n, 1).getValues(); for (var i = 0; i < v.length; i++) if (String(v[i][0]).trim() === id) return i + 2; return 0;
}
function rpRow_(t, row) { var v = t.sh.getRange(row, 1, 1, t.head.length).getValues()[0], o = { _row: row }; t.head.forEach(function (h, c) { o[h] = v[c]; }); return o; }
/** Writes several cells of one row in as few goes as it can. */
function rpPut_(t, row, f) {
  var cs = Object.keys(f).map(function (k) { return [t.head.indexOf(k), f[k]]; }).filter(function (x) { return x[0] !== -1; }).sort(function (a, b) { return a[0] - b[0]; }), i = 0;
  while (i < cs.length) { var j = i; while (j + 1 < cs.length && cs[j + 1][0] === cs[j][0] + 1) j++; t.sh.getRange(row, cs[i][0] + 1, 1, j - i + 1).setValues([cs.slice(i, j + 1).map(function (x) { return x[1]; })]); i = j + 1; }
}
var RP_KEEP = ['RC status', 'RC tries', 'RC last call', 'RC next call', 'RC why', 'RC contact', 'RC mobile', 'RC notes'];
function rpPack_(o, keys) { var b = {}; keys.forEach(function (k) { var v = o[k]; b[k] = v instanceof Date ? { t: v.getTime() } : v === undefined ? '' : v; }); return b; }
function rpUnpack_(b) { var o = {}; Object.keys(b).forEach(function (k) { var v = b[k]; o[k] = v && typeof v === 'object' ? new Date(v.t) : typeof v === 'string' ? rpText_(v) : v; }); return o; }

function rpRecDo_(me, q, op, what, lock) {
  if (!rcOn_(me) && !isStaff_(me)) return rpNo_('offer', 'You\'re not on the AI Receptionist any more, so that one wasn\'t saved.');
  if (onbLeadsLocked_(me)) return rpNo_('locked', 'Your list opens when your agreement\'s signed.');
  var t = rcSheet_(true); if (!t) return { ok: false, again: true, error: 'The list isn\'t there right now.' };
  if (t.head.indexOf('RC status') === -1) t = rcSheet_(false);
  var id = String(q.id || '').trim(), email = cleanEmail_(me.Email), at = rpAt_(q), k = what === 'log' ? rpCheck_(q, at) : {}; if (k.error) return rpNo_('bad', k.error);
  var row = rpGrab_(t, id), old = Number(q.tries) > 0 ? rpFind_(op) : null, sv = rpTab_(RP_SAVES, RP_SAVES_HEAD), f, o, before; if (!row) return rpNo_('gone', 'That one\'s not on the list any more.');
  if (old && String(old.Done) === 'yes') return { ok: true, lead: rpRec_(rpRow_(t, row)), had: true };
  if (!lock.tryLock(20000)) return { ok: false, again: true, error: 'It\'s busy. That one\'s waiting its turn.' };
  // ---- locked from here: one row read, one line added, one row written ----
  o = rpRow_(t, row); if (String(o['Lead ID']).trim() !== id) { lock.releaseLock(); return { ok: false, again: true, error: 'The list moved. Trying again.' }; }
  if (cleanEmail_(o['RC rep']) !== email && !isStaff_(me)) { lock.releaseLock(); return rpNo_('taken', 'That one\'s with someone else now.'); }
  before = old ? JSON.parse(old.Before) : rpPack_(o, RP_KEEP); var tries = Number(before['RC tries'] || 0), was = String(before['RC status'] || '');   // if it fell over halfway last time, start again from how the row was before
  if (what === 'log') {
    f = { 'RC status': k.out === 'wrong' ? 'Not interested' : RP_OUT[k.out], 'RC last call': at, 'RC tries': tries + 1, 'RC next call': '' };
    if (k.out === 'na') f['RC next call'] = rpNext_(at, tries + 1); if (k.out === 'back') f['RC next call'] = k.when; if (k.out === 'no') f['RC why'] = rpText_(k.why); if (k.out === 'wrong') f['RC why'] = 'Wrong number';
    if (k.contact) f['RC contact'] = rpText_(k.contact); if (k.out === 'book') { f['RC mobile'] = rpText_(k.mobile); if (k.when && !isNaN(k.when.getTime())) f['RC next call'] = k.when; }
    var note = k.note === null ? str_(before['RC notes'], 600).replace(/^Ring: [^.]*\.\s*/, '') : k.note; if (k.out === 'book' && k.best) f['RC notes'] = rpText_(('Ring: ' + k.best + '. ' + note).trim()); else if (k.note !== null) f['RC notes'] = rpText_(note);
  } else if (what === 'move') {
    var w = new Date(Number(q.when)); if (isNaN(w.getTime()) || w.getTime() < at.getTime() - 60000) { lock.releaseLock(); return rpNo_('bad', 'Pick when to call them back.'); }
    f = { 'RC status': 'Call back', 'RC next call': w }; if (q.contact) f['RC contact'] = rpText_(str_(q.contact, 80)); if (q.note != null) f['RC notes'] = rpText_(str_(q.note, 480));
  } else if (what === 'note') { var b = str_(before['RC notes'], 500).match(/^Ring: [^.]*\.\s*/); f = { 'RC notes': rpText_(((b ? b[0] : '') + str_(q.note, 480)).trim()) }; }
  else { if (was !== 'Not interested') { lock.releaseLock(); return { ok: true, lead: rpRec_(o) }; } if (RP_NEVER.test(String(before['RC why']))) { lock.releaseLock(); return rpNo_('never', 'They asked not to be rung again, so they stay off.'); } f = { 'RC status': 'New', 'RC next call': '', 'RC why': '' }; }
  if (!old) { old = { _row: sv.getLastRow() + 1 }; sv.getRange(old._row, 1, 1, RP_SAVES_HEAD.length).setValues([[op, at, email, what === 'log' ? k.out : what, id, 'rec', '\'' + JSON.stringify(before), '\'' + JSON.stringify(rpPack_(f, ['RC status', 'RC last call'])), '', '', new Date()]]); }
  rpPut_(t, row, f); SpreadsheetApp.flush(); lock.releaseLock();
  // ---- unlocked: their line in the Log, then tick it off ----
  if (what === 'log') { var det = id + ' · ' + RP_OUT[k.out]; if (!(Number(q.tries) > 0 && rpLine_(email, RP_CALL, det, at))) appendRow_('Log', [at, email, RP_CALL, det]); if (k.out === 'no' && RP_NEVER.test(k.why)) try { rpNever_(id, me); } catch (e) { log_('system', 'do not call tick failed', id + ': ' + e.message); } }
  else if (what !== 'note') log_(email, what === 'move' ? 'call-back moved' : 'put back on list', id);
  sv.getRange(old._row, RP_SAVES_HEAD.indexOf('Done') + 1).setValue('yes');
  Object.keys(f).forEach(function (x) { o[x] = typeof f[x] === 'string' ? f[x].replace(/^'/, '') : f[x]; });
  return { ok: true, lead: rpRec_(o) };
}
/** Finds one line in the Log again (the last 600). Used when a press is sent twice, and when it's undone. Returns the row, or 0. */
function rpLine_(email, act, det, at) {
  var lg = sheet_('Log'), last = lg.getLastRow(), from = Math.max(2, last - 600); if (last < 2) return 0; var v = lg.getRange(from, 1, last - from + 1, 4).getValues();
  for (var i = v.length - 1; i >= 0; i--) if (cleanEmail_(v[i][1]) === email && String(v[i][2]) === act && String(v[i][3]) === det && Math.abs(rpMs_(v[i][0]) - at.getTime()) < 2000) return from + i; return 0;
}
/** Someone who's asked not to be rung again: ticks Do not call on the main lists too, or a websites rep could still ring them tomorrow. */
function rpNever_(id, me) {
  SpreadsheetApp.openById(CALL_LISTS_ID).getSheets().forEach(function (sh) {
    var h = headOf_(sh), d = h.indexOf('Do not call'), lr = lastIdRowOf_(sh); if (h[0] !== 'Lead ID' || d === -1 || lr < 2) return;
    sh.getRange(1, 1, lr, 1).getValues().forEach(function (r, i) { if (i && String(r[0]).trim() === id && String(sh.getRange(i + 1, 1).getValue()).trim() === id) { sh.getRange(i + 1, d + 1).setValue(true); log_(me.Email, 'do not call', id + ' (' + sh.getName() + ')'); } });
  });
}

/* ---------- the websites list. saveLead_ in Code.gs does the saving, so there's still only one place with those rules in ---------- */
var RP_WEB_KEEP = ['Called (tick)', 'Outcome', 'Client email', 'Call notes', 'Next contact', 'Callback time', 'Do not call', 'Tries', 'Booked by', 'CB agreed', 'No reason'];
/** "Tuesday after 5 (5 Jan)" as the nearest day and time: ['2027-01-05', '17:00']. Nothing in it to go on ("Any time"): today, now. */
function rpNear_(s, at) {
  var Z = 'Europe/London', two = function (n) { return (n < 10 ? '0' : '') + n; }, m = String(s).match(/\((\d{1,2}) ([A-Z][a-z]{2})\)/), mo = m ? 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3 + 1 : 0, w = String(s).replace(/\(.*?\)/g, '');
  var day = Utilities.formatDate(/tomorrow/i.test(w) ? new Date(at.getTime() + 86400000) : at, Z, 'yyyy-MM-dd'); if (mo >= 1 && mo % 1 === 0) { var d = day.slice(0, 4) + '-' + two(mo) + '-' + two(Number(m[1])); day = d < day ? (Number(day.slice(0, 4)) + 1) + d.slice(4) : d; }
  var n = w.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i), h = n ? Number(n[1]) : /afternoon/i.test(w) ? 14 : /evening|tonight/i.test(w) ? 18 : mo || /morning/i.test(w) ? 10 : -1; if (n && h < 12 && (/pm/i.test(n[3] || '') || (!n[3] && h < 8))) h += 12;
  return [day, h < 0 || h > 23 ? Utilities.formatDate(at, Z, 'HH:mm') : two(h) + ':' + (n && n[2] || '00')];
}
function rpWebDo_(me, q, op, what, lock) {
  if (!onOffer_(me, OFFER_HGM) && !isStaff_(me)) return rpNo_('offer', 'You\'re not on websites any more, so that one wasn\'t saved.');
  if (onbLeadsLocked_(me)) return rpNo_('locked', 'Your list opens when your agreement\'s signed.');
  var lt = leadTab_(me, ''); if (lt.error) return rpNo_('gone', lt.error);
  var id = String(q.id || '').trim(), email = cleanEmail_(me.Email), at = rpAt_(q), k = what === 'log' ? rpCheck_(q, at) : {}; if (k.error) return rpNo_('bad', k.error);
  var old = Number(q.tries) > 0 ? rpFind_(op) : null, sv = rpTab_(RP_SAVES, RP_SAVES_HEAD), day = function (d) { return Utilities.formatDate(d, 'Europe/London', 'yyyy-MM-dd'); }, hm = function (d) { return Utilities.formatDate(d, 'Europe/London', 'HH:mm'); };
  if (!lock.tryLock(20000)) return { ok: false, again: true, error: 'It\'s busy. That one\'s waiting its turn.' };
  var t = { sh: lt.sh, head: headOf_(lt.sh) }, row = rpGrab_(t, id); if (!row) { lock.releaseLock(); return rpNo_('gone', 'That one\'s gone back in the pool, so it\'s not on your list any more.'); }
  var o = rpRow_(t, row); if (old && String(old.Done) === 'yes') { lock.releaseLock(); return { ok: true, lead: rpWeb_(o), had: true }; }
  if (old) rpPut_(t, row, rpUnpack_(JSON.parse(old.Before)));                                    // it fell over halfway: back to how it was, then do it properly
  else { old = { _row: sv.getLastRow() + 1 }; sv.getRange(old._row, 1, 1, RP_SAVES_HEAD.length).setValues([[op, at, email, what === 'log' ? k.out : what, id, 'web', '\'' + JSON.stringify(rpPack_(o, RP_WEB_KEEP)), '', '', '', new Date()]]); }
  var cur = rpWeb_(o), f = {}, wantNote = what === 'log' ? k.note : q.note == null ? null : str_(q.note, 2900), who = str_(q.contact, 60) || cur.c, note = (who ? 'Ask for ' + who.replace(/\./g, '') + '. ' : '') + (k.out === 'book' && k.best ? 'Ring: ' + k.best + '. ' : what === 'note' && cur.best && /Ring: /.test(String(o['Call notes'])) ? 'Ring: ' + cur.best + '. ' : '') + (wantNote === null ? cur.note : wantNote);
  if (note.trim() !== String(o['Call notes'] || '').trim()) f['Call notes'] = rpText_(note.trim());
  var lg = sheet_('Log'), L0 = lg.getLastRow();
  if (what === 'log') {
    f['Called (tick)'] = { na: 'No answer', wrong: 'Not in service / not recognised' }[k.out] || 'Answered';
    if (k.out === 'na') f._try = true;
    if (k.out === 'back') { f.Outcome = 'Call back'; f['Next contact'] = day(k.when); f['Callback time'] = rpText_(hm(k.when)); }
    if (k.out === 'no') { f.Outcome = /already got a website/i.test(k.why) ? 'Already has a website' : /not trading/i.test(k.why) ? 'Not trading' : 'Not interested'; f['No reason'] = rpText_(k.why); if (RP_NEVER.test(k.why)) f['Do not call'] = true; }
    if (k.out === 'wrong') f.Outcome = 'Dead number';
    if (k.out === 'book') { f.Outcome = 'Yes – send preview'; f['Client email'] = k.mobile; if (k.when && !isNaN(k.when.getTime())) { f['CB agreed'] = 'Yes'; f['Next contact'] = day(k.when); f['Callback time'] = hm(k.when); } else f['CB agreed'] = 'No'; }
  } else if (what === 'move') { var w = new Date(Number(q.when)); if (isNaN(w.getTime())) { lock.releaseLock(); return rpNo_('bad', 'Pick when to call them back.'); } f.Outcome = 'Call back'; f['Next contact'] = day(w); f['Callback time'] = rpText_(hm(w)); }
  else if (what === 'again') { if (cur.s !== 'no') { lock.releaseLock(); return { ok: true, lead: cur }; } if (o['Do not call'] === true) { lock.releaseLock(); return rpNo_('never', 'They asked not to be rung again, so they stay off.'); } f.Outcome = ''; f['Called (tick)'] = ''; f['No reason'] = ''; }
  var r = saveLead_(me, '', row, id, f);
  if (!r.ok && f['CB agreed'] === 'No' && /day and time/i.test(String(r.error))) { var near = rpNear_(k.best, at); f['Next contact'] = near[0]; f['Callback time'] = near[1]; r = saveLead_(me, '', row, id, f); }   // an older saveLead_ wants a day and a time for every booking. It gets the nearest to what they said, and CB agreed stays No
  if (r.ok && k.out === 'book' && !/@/.test(k.mobile)) rpPut_(t, row, { 'Client email': rpText_(k.mobile) }); SpreadsheetApp.flush();   // the ' that keeps the 0 goes on after: saveLead_ doesn't know '07700 is a mobile, so it was refusing every website booked in with one
  if (!r.ok) { sv.getRange(old._row, RP_SAVES_HEAD.indexOf('Done') + 1).setValue('refused'); lock.releaseLock(); return rpNo_('bad', String(r.error).replace(/Harvey or Fin/g, 'Harvey')); }
  lock.releaseLock();
  // the Log: saveLead_ writes the time it got here, and only counts a second no-answer on the same lead as a "try". Both put right, on the lines it's just written.
  var L1 = lg.getLastRow(), called = false;
  if (L1 > L0) { var v = lg.getRange(L0 + 1, 1, L1 - L0, 4).getValues(); v.forEach(function (x, i) { if (cleanEmail_(x[1]) !== email) return; if (String(x[2]) === 'call logged' && String(x[3]).indexOf(id) === 0) called = true; if (Date.now() - at.getTime() > 60000) lg.getRange(L0 + 1 + i, 1).setValue(at); }); }
  if (what === 'log' && !called) appendRow_('Log', [at, email, 'call logged', id + ' · ' + f['Called (tick)']]);
  sv.getRange(old._row, RP_SAVES_HEAD.indexOf('Done') + 1).setValue('yes');
  if (k.out === 'no' && RP_NEVER.test(k.why)) try { rpNever_(id, me); } catch (e) { log_('system', 'do not call tick failed', id + ': ' + e.message); }
  return { ok: true, lead: rpWeb_(rpRow_(t, row)) };
}

/* ---------- undo: puts the row back, and the line in the Log stops counting. Nothing's deleted ---------- */
function rpUndo_(me, q, lock) {
  var email = cleanEmail_(me.Email), s = rpFind_(String(q.of || '')); if (!s) return { ok: true, none: true };                    // it never got here, so there's nothing to undo
  if (cleanEmail_(s.Email) !== email) return rpNo_('bad', 'That one isn\'t yours.'); if (String(s.Undone)) return { ok: true, had: true };
  if (Date.now() - rpMs_(s['Got here']) > RP_UNDO * 60000) return rpNo_('late', 'That was too long ago to undo.');
  var id = String(s['Lead ID']).trim(), web = String(s.Offer) === 'web', b = rpUnpack_(JSON.parse(s.Before)), at = new Date(rpMs_(s.Pressed)), t;
  if (web) { var lt = leadTab_(me, ''); if (lt.error) return rpNo_('gone', lt.error); t = { sh: lt.sh, head: headOf_(lt.sh) }; } else t = rcSheet_(true);
  var row = t && rpGrab_(t, id); if (!row) return rpNo_('gone', 'That one\'s not on your list any more.');
  if (!lock.tryLock(20000)) return { ok: false, again: true, error: 'It\'s busy. That one\'s waiting its turn.' };
  var o = rpRow_(t, row); if (String(o['Lead ID']).trim() !== id) { lock.releaseLock(); return { ok: false, again: true, error: 'The list moved. Trying again.' }; }
  if (!web) { if (cleanEmail_(o['RC rep']) !== email) { lock.releaseLock(); return rpNo_('taken', 'That one\'s with someone else now.'); } var a = JSON.parse(s.After || '{}'); if (a['RC status'] && (String(o['RC status']) !== a['RC status'] || String(o['RC result'] || ''))) { lock.releaseLock(); return rpNo_('late', 'Someone\'s already picked that one up, so it can\'t be undone.'); } }
  else if (String(o['Sent to client'] || '').trim() || String(o.Paid || '').trim()) { lock.releaseLock(); return rpNo_('late', 'Their preview\'s already gone out, so that can\'t be undone.'); }
  rpPut_(t, row, b); SpreadsheetApp.flush(); lock.releaseLock();
  var lg = sheet_('Log'), last = lg.getLastRow(), from = Math.max(2, last - 600), v = lg.getRange(from, 1, last - from + 1, 4).getValues(), acts = web ? ['call logged', 'preview booked', 'outcome'] : [RP_CALL];
  if (RP_OUT.hasOwnProperty(String(s.What))) v.forEach(function (x, i) { var gap = rpMs_(x[0]) - at.getTime(); if (cleanEmail_(x[1]) === email && acts.indexOf(String(x[2])) !== -1 && String(x[3]).split(' · ')[0].trim() === id && gap > -2000 && gap < (web ? 90000 : 2000)) lg.getRange(from + i, 3).setValue(x[2] + ' (undone)'); });   // moving a call-back or putting somebody back on the list isn't a call, so there's no line to take off. A website line can carry the time it got here, a bit after
  if (web && s.What === 'book' && sheet_('Callbacks')) { var cb = sheet_('Callbacks'), cv = cb.getDataRange().getValues(); for (var i = cv.length - 1; i >= 1; i--) if (String(cv[i][6]).indexOf(id + ' (') !== -1 && String(cv[i][7]) === 'Open') { cb.getRange(i + 1, 8).setValue('Deleted'); break; } }
  sheet_(RP_SAVES).getRange(s._row, RP_SAVES_HEAD.indexOf('Undone') + 1).setValue('yes');
  return { ok: true, lead: web ? rpWeb_(rpRow_(t, row)) : rpRec_(rpRow_(t, row)) };
}

/* ---------- lessons, and what they've picked for themselves ---------- */
function rpLesson_(me, q) {
  var id = String(q.id || ''), email = cleanEmail_(me.Email), t = 'Lesson: ' + id; if (!/^[a-z0-9-]{2,40}$/.test(id)) return rpNo_('bad', 'Which lesson?');
  ensureSheet_('Progress'); if (!progressFor_(email)[t]) appendRow_('Progress', [email, t, new Date()]); return { ok: true };
}
function rpPrefs_(email) { var sh = SpreadsheetApp.getActive().getSheetByName(RP_PREFS), v = sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : []; for (var i = v.length - 1; i >= 0; i--) if (cleanEmail_(v[i][0]) === email) { try { return { row: i + 2, prefs: JSON.parse(v[i][1]) }; } catch (e) { return { row: i + 2, prefs: {} }; } } return { row: 0, prefs: {} }; }
function rpSavePrefs_(me, q) {
  var email = cleanEmail_(me.Email), had = rpPrefs_(email), p = had.prefs, n = q.prefs || {};
  if (n.goal !== undefined) p.goal = Math.max(50, Math.min(1500, Math.round(Number(n.goal)) || 300));
  if (n.tour && p.tour !== 'done') p.tour = n.tour === 'done' || n.tour === 'skip' ? n.tour : 1;   // got to the end, or skipped it. 1 is from before 29 Dec, when it didn't say which
  var sh = rpTab_(RP_PREFS, RP_PREFS_HEAD); if (had.row) sh.getRange(had.row, 2, 1, 2).setValues([['\'' + JSON.stringify(p), new Date()]]); else sh.appendRow([email, '\'' + JSON.stringify(p), new Date()]);
  return { ok: true, prefs: p };
}

/* ---------------- How far each new person has got (29 Dec 2026, Harvey: "okay add that") ----------------
   For the Pipeline: link sent, logged in, password, tutorial, signed. The first call comes from the first week's numbers (Onboard.gs).
   Reads only. { email: { link, in, pw, tour, tourAt, sign, signAt, wait } }, times in ms, 0 when it hasn't happened. */
function rpSteps_(people) {
  var out = {}, ss = SpreadsheetApp.getActive(), ms = function (v) { var t = v ? new Date(v).getTime() : 0; return isNaN(t) ? 0 : t; },
    rows = function (n, w, most) { var sh = ss.getSheetByName(n), l = sh ? sh.getLastRow() : 0; if (l < 2) return []; var from = Math.max(2, l - most + 1); return sh.getRange(from, 1, l - from + 1, w).getValues(); };
  people.forEach(function (p) { var e = cleanEmail_(p.email); if (e && p.login_at) out[e] = { link: 0, in: 0, pw: 0, tour: '', tourAt: 0, sign: 0, signAt: 0, wait: 0 }; });
  if (!Object.keys(out).length) return out;
  table_('Users').forEach(function (u) { var o = out[cleanEmail_(u.Email)]; if (!o) return; o.in = ms(u['Last login']); o.sign = /^waiting$/i.test(String(u.Contract || '').trim()) ? 0 : 1; });
  rows('Passwords', 4, 5000).forEach(function (r) { var o = out[cleanEmail_(r[0])]; if (o && r[1]) o.pw = ms(r[3]) || 1; });
  rows(RP_PREFS, 3, 5000).forEach(function (r) { var o = out[cleanEmail_(r[0])], t; if (!o) return; try { t = JSON.parse(r[1]).tour; } catch (e) {} if (t) { o.tour = t === 'done' || t === 'skip' ? t : 'seen'; o.tourAt = ms(r[2]); } });
  rows('Log', 4, 8000).forEach(function (r) { var a = String(r[2]), o = a === 'welcome link sent' || a === 'login link sent' ? out[cleanEmail_(r[1])] : a === 'login link copied for' ? out[cleanEmail_(r[3])] : null; if (o) o.link = Math.max(o.link, ms(r[0])); });
  if (typeof rsRows_ === 'function') rsRows_().forEach(function (r) { var o = out[cleanEmail_(r.email)]; if (o) { o.signAt = ms(r.at); o.wait = r.ok ? 0 : 1; } });
  return out;
}

/* ================= run these from the editor ================= */
/** Run this first, before the line goes in Code.gs. Lists anything this file needs that isn't in the live script. Changes nothing. */
function rpNeeds() {
  var g = this, need = 'findUser_ offersOf_ onOffer_ rcOn_ rcSheet_ rcRows_ rcSettings_ rcPublic_ rcDigits_ leadTab_ headOf_ lastIdRowOf_ saveLead_ repTabs_ teamMap_ colour_ onbPeople_ onbStart_ onbLeadsLocked_ eventsFor_ progressFor_ hasPassword_ table_ sheet_ appendRow_ ensureSheet_ cleanEmail_ str_ sha_ log_ isStaff_ isAdmin_ limited_ userColSet_ deleteRowsList_ LEVEL ONB_STANDARD ONB_CONVOS ONB_WEEK_DAYS ONB_TRIAL_DAYS ONB_NA CLEAR_DAYS POOL_TAB OFFER_HGM CALL_LISTS_ID ADMIN_EMAIL'.split(' '), miss = need.filter(function (n) { try { return typeof g[n] === 'undefined'; } catch (e) { return true; } });
  var t = rcSheet_(true), u = sheet_('Users').getRange(1, 1, 1, sheet_('Users').getLastColumn()).getValues()[0].map(String); RC_COLS.forEach(function (c) { if (!t || t.head.indexOf(c) === -1) miss.push('AI receptionist list column: ' + c); }); ['Offers', 'Contract', 'Week start'].forEach(function (c) { if (u.indexOf(c) === -1) miss.push('Users column: ' + c); });
  var m = miss.length ? 'STOP. Missing: ' + miss.join(', ') : 'Everything it needs is there.'; Logger.log(m); return m;
}
/** Is everybody who's waiting to sign set up right? Looks at it the way the portal will when they log in. Changes nothing. */
function rpStarters() {
  var t = rcSheet_(true), rows = t ? rcRows_(t) : [], free = rows.filter(function (o) { return !cleanEmail_(o['RC rep']) && !o['RC status'] && rcDigits_(o.Phone); }).length, s = rcPublic_(rcSettings_(), false), out = [];
  table_('Users').filter(function (u) { return u.Status === 'Active' && onbLeadsLocked_(u); }).forEach(function (u) {
    var g = rpSignGet_(u), m = rpMe_(u); out.push(u.Name + ': offers ' + offersOf_(u).join(' + ') + ', receptionist ' + (rcOn_(u) ? 'on' : 'OFF') + ', list locked ' + m.locked + ', mobile ' + (rcDigits_(u.Phone) ? 'yes' : 'NO') + ', agreement ' + (g.ready ? 'ready, ' + g.doc.length + ' parts' : g.at ? 'signed' : 'NOT READY') + ', pass ' + m.pass.join('/') + ', leads he can see now ' + rpLeads_(u, {}, null).leads.length);
  });
  out.push('Leads nobody has yet: ' + free + ' of ' + rows.length, 'Tries before two weeks off: ' + RP_TRIES, 'Demo line: ' + s.demoNumber, 'Script approved: ' + s.scriptOk + ', answers approved: ' + s.answersOk, 'Script starts: ' + String(typeof s.script === 'string' ? s.script : JSON.stringify(s.script)).slice(0, 700));
  out.push('Timers: ' + ScriptApp.getProjectTriggers().map(function (x) { return x.getHandlerFunction(); }).join(', ')); Logger.log(out.join('\n')); return out.join('\n');
}
/** Reads everything as the person you name and says how long each bit took. Changes nothing... unless they're on their first day, when it starts their week, so use someone settled. */
function rpCheck() { var u = findUser_(ADMIN_EMAIL), lock = LockService.getScriptLock(), out = []; ['me', 'leads', 'calls', 'team', 'sales'].forEach(function (k) { var t = Date.now(), r = rpGet_(u, { want: [k] }, lock)[k]; out.push(k + ': ' + (r.ok ? 'fine' : 'NOT WORKING: ' + r.error) + ', ' + JSON.stringify(r).length + ' letters, ' + (Date.now() - t) + 'ms'); }); Logger.log(out.join('\n')); return out.join('\n'); }
/** Eight made-up leads for the test login (its name has to start with "Test"). Numbers are the ones Ofcom keeps for TV, so they never ring anyone. */
function rpTestSetup() {
  var u = table_('Users').filter(function (x) { return rpTest_(x) && x.Status === 'Active'; })[0]; if (!u) { Logger.log('Make a login first, with a name that starts with Test.'); return 'no test login'; }
  var t = rcSheet_(false), kinds = [['Roofing', 'Roofer'], ['Plumbing', 'Plumber'], ['Electrical', 'Electrician'], ['Fencing', 'Fencer'], ['Tiling', 'Tiler'], ['Joinery', 'Carpenter'], ['Heating', 'Heating engineer'], ['Landscapes', 'Landscaper']]; rpTestClean();
  kinds.forEach(function (k, i) { var o = { 'Lead ID': 'TEST-RP' + (i + 1), Business: 'Test ' + k[0] + ' (made up)', Trade: k[1], Town: 'Shoreham', Phone: '\'0163296010' + i, 'From tab': 'Test', Added: new Date(), 'RC status': 'New', 'RC rep': cleanEmail_(u.Email) }; t.sh.appendRow(t.head.map(function (h) { return o[h] === undefined ? '' : o[h]; })); });
  Logger.log('8 made-up leads on ' + u.Email + '\'s list.'); return 'ok';
}
/** Takes the made-up leads off again, and stops the test login's calls counting anywhere. */
function rpTestClean() {
  var t = rcSheet_(true), rows = rcRows_(t).filter(function (o) { return /^TEST-RP\d+$/.test(String(o['Lead ID']).trim()); }).map(function (o) { return o._row; }); if (rows.length) deleteRowsList_(t.sh, rows);
  var es = table_('Users').filter(rpTest_).map(function (u) { return cleanEmail_(u.Email); }), lg = sheet_('Log'), last = lg.getLastRow(), from = Math.max(2, last - 3000), n = 0;
  if (last >= 2) lg.getRange(from, 1, last - from + 1, 4).getValues().forEach(function (r, i) { if (es.indexOf(cleanEmail_(r[1])) !== -1 && /TEST-RP/.test(String(r[3])) && !/\(test\)$/.test(String(r[2]))) { lg.getRange(from + i, 3).setValue(r[2] + ' (test)'); n++; } });
  Logger.log(rows.length + ' made-up leads gone, ' + n + ' lines in the Log marked as a test.'); return 'ok';
}

/* ---------------- Chat (26 Dec 2026) ----------------
   One room everyone's in, and one-to-one. It all sits in one tab, "Portal chat": when, who from, who to ('all' or their email), what they said.
   Nobody's email leaves here: people are a short code made from it, the same one the team map uses.
   Harvey is sent every conversation, and the page tells everyone that he can read what's said. Everyone else is sent the room and their own. */
var RP_CHAT = 'Portal chat', RP_CHAT_HEAD = ['At', 'From', 'To', 'Text'], RP_CHAT_KEEP = 800, RP_CHAT_MAX = 1000;
function rpChatKey_(e) { return sha_(cleanEmail_(e)).slice(0, 12); }
function rpChatFolk_() {
  var o = {}, pics = rpPicIds_();
  table_('Users').forEach(function (u) { var e = cleanEmail_(u.Email); if (e && String(u.Status) === 'Active') o[rpChatKey_(e)] = { e: e, n: String(u.Name || '').trim(), r: isAdmin_(u) ? 'Founder' : limited_(u) ? 'Growth partner' : String(u.Role || 'Rep'), p: pics[e] || '' }; });
  return o;
}
function rpChat_(me, req) {
  var mine = cleanEmail_(me.Email), boss = isAdmin_(me), since = Number(req.since) || 0, c = CacheService.getScriptCache(), out = { ok: true, me: rpChatKey_(mine), all: boss, now: Date.now(), msgs: [] };
  if (req.folk) { var F = rpChatFolk_(); out.folk = Object.keys(F).map(function (k) { return { k: k, n: F[k].n, r: F[k].r, p: F[k].p }; }); }
  var last = Number(c.get('rp:chat:last')) || 0; if (since && last && since >= last) return out;                 // nothing new since they last asked: the sheet isn't opened
  var sh = SpreadsheetApp.getActive().getSheetByName(RP_CHAT), n = sh ? sh.getLastRow() - 1 : 0, mx = 0;
  if (n > 0) {
    var from = Math.max(2, n + 2 - RP_CHAT_KEEP);
    sh.getRange(from, 1, n + 2 - from, 4).getValues().forEach(function (r) {
      var at = new Date(r[0]).getTime() || 0, f = cleanEmail_(r[1]), t = String(r[2]).trim().toLowerCase(), x = String(r[3]); if (!at || !f || !x) return; if (at > mx) mx = at;
      if (at > since && (boss || t === 'all' || f === mine || t === mine)) out.msgs.push({ at: at, f: rpChatKey_(f), t: t === 'all' ? 'all' : rpChatKey_(t), x: x });
    });
  }
  try { c.put('rp:chat:last', String(mx || 1), 21600); } catch (e) {}
  return out;
}
function rpSay_(me, req, lock) {
  var mine = cleanEmail_(me.Email), to = String(req.to || ''), x = String(req.text || '').replace(/[\r\n\t]+/g, ' ').trim(), toE = 'all';
  if (!x) return { ok: false, error: 'There\'s nothing to send.' };
  if (x.length > RP_CHAT_MAX) return { ok: false, error: 'That\'s too long for one message. Split it in two.' };
  if (to !== 'all') { var p = /^[a-f0-9]{12}$/.test(to) ? rpChatFolk_()[to] : null; if (!p || p.e === mine) return { ok: false, error: 'They\'re not on here any more.' }; toE = p.e; }
  lock.waitLock(20000); var c = CacheService.getScriptCache(), at = Math.max(Date.now(), (Number(c.get('rp:chat:last')) || 0) + 1), k = 'rp:chat:sent:' + sha_(mine + '|' + toE + '|' + x).slice(0, 24), was = Number(c.get(k)) || 0;   // never two at the same instant, so nobody misses one
  if (was) return { ok: true, at: was, f: rpChatKey_(mine), t: to === 'all' ? 'all' : to, x: x };   // it went the first time but the answer got lost, so they've pressed Send again
  rpTab_(RP_CHAT, RP_CHAT_HEAD).appendRow([new Date(at), mine, toE, rpText_(x)]); SpreadsheetApp.flush();
  try { c.put('rp:chat:last', String(at), 21600); c.put(k, String(at), 100); } catch (e) {}
  rpChatBuzz_(me, mine, toE, x);
  return { ok: true, at: at, f: rpChatKey_(mine), t: to === 'all' ? 'all' : to, x: x };
}
/** Their phone buzzes. It goes on the "Push queue" tab, which the one-minute pump already sends from, quiet between 8pm and 8am.
    The room: one buzz for a run of messages from the same person, not one each (two minutes). */
function rpChatBuzz_(me, mine, toE, x) {
  try {
    if (typeof pushQueue_ !== 'function') return; var c = CacheService.getScriptCache(), to = [], name = String(me.Name || 'Maystone').trim();
    if (toE === 'all') { var k = 'rp:chat:buzz:' + sha_(mine).slice(0, 12); if (c.get(k)) return; c.put(k, '1', 120); table_('Users').forEach(function (u) { var e = cleanEmail_(u.Email); if (e && e !== mine && String(u.Status) === 'Active') to.push(e); }); }
    else to.push(toE);
    if (!to.length) return;
    pushQueue_().appendRow([new Date(), to.join(', '), toE === 'all' ? name + ' to everyone' : name, rpText_(x.slice(0, 160)), SITE_LOGIN + '#chat', false, '']);
  } catch (e) {}
}

/* ---------------- Booking a call with Harvey, and his Google Calendar (26 Dec 2026) ----------------
   Anyone with a login picks a time for fifteen minutes with Harvey. It goes in the tab "Portal bookings" and straight into Harvey's
   Google Calendar, so it's on his phone. A time is only offered if nothing's in his calendar then. One booking each at a time: picking
   another time moves it. No limit on how many a day yet (RP_BOOK_DAY = 0). Set it to 1 for one a day.
   rpCalSync (every 15 minutes, once rpCalSetup has been run) also keeps the live sessions and Harvey's call-backs in the calendar.
   Everything it puts in the calendar is marked as its own, and it only ever changes or removes what it put there. */
var RP_BOOK = 'Portal bookings', RP_BOOK_HEAD = ['Id', 'Made', 'Email', 'Name', 'Start', 'About', 'Status', 'Event', 'Changed'];
var RP_BOOK_TIMES = ['10:00', '11:30', '14:00', '15:30', '17:00', '18:30'];   // London time, Monday to Friday
var RP_BOOK_DAYS = 5;      // working days shown
var RP_BOOK_MINS = 15;     // how long a call is
var RP_BOOK_NOTICE = 120;  // minutes' notice Harvey gets
var RP_BOOK_DAY = 0;       // most calls in one day. 0 = no limit
var RP_BOOK_WHY = ['I\'m stuck on something', 'Go through my numbers', 'I want a different offer', 'Pay or my agreement'];
var RP_CAL_TAG = 'maystone';
function rpLon_(day, hm) { var g = new Date(day + 'T' + hm + ':00Z'), z = Utilities.formatDate(g, 'Europe/London', 'Z'), m = (Number(z.slice(1, 3)) * 60 + Number(z.slice(3, 5))) * (z.charAt(0) === '-' ? -1 : 1); return g.getTime() - m * 60000; }
function rpCal_() { return CalendarApp.getDefaultCalendar(); }
/** What's in Harvey's calendar between two times: [start, end] pairs. Kept for a minute so a page of people looking doesn't hammer it. */
function rpBusy_(from, to) {
  var c = CacheService.getScriptCache(), hit = c.get('rp:busy'); if (hit) { var h = JSON.parse(hit); if (h.f <= from && h.t >= to) return h.b; }
  var b = []; try { rpCal_().getEvents(new Date(from), new Date(to)).forEach(function (e) { if (!e.isAllDayEvent()) b.push([e.getStartTime().getTime(), e.getEndTime().getTime()]); }); } catch (e) { return null; }
  try { c.put('rp:busy', JSON.stringify({ f: from, t: to, b: b }), 60); } catch (e) {}
  return b;
}
function rpBookRows_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(RP_BOOK); if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, RP_BOOK_HEAD.length).getValues().map(function (r, i) { return { row: i + 2, id: String(r[0]), email: cleanEmail_(r[2]), name: String(r[3]), at: new Date(r[4]).getTime() || 0, why: String(r[5]), status: String(r[6]), ev: String(r[7]) }; });
}
function rpBookOpen_(rows, now) { return rows.filter(function (r) { return r.status === 'Booked' && r.at > now - RP_BOOK_MINS * 60000; }); }
function rpBook_(me) {
  var now = Date.now(), mine = cleanEmail_(me.Email), open = rpBookOpen_(rpBookRows_(), now), days = [], d = new Date(now), n = 0, first = 0, last = 0;
  for (var i = 0; i < 21 && days.length < RP_BOOK_DAYS; i++) {
    var t = new Date(now + i * 86400000), u = Number(Utilities.formatDate(t, 'Europe/London', 'u')), day = Utilities.formatDate(t, 'Europe/London', 'yyyy-MM-dd'); if (u > 5) continue;
    var sl = RP_BOOK_TIMES.map(function (hm) { return rpLon_(day, hm); }).filter(function (ms) { return ms > now + RP_BOOK_NOTICE * 60000; }); if (!sl.length) continue;
    days.push({ day: day, slots: sl }); if (!first) first = sl[0]; last = sl[sl.length - 1];
  }
  var busy = first ? rpBusy_(first, last + RP_BOOK_MINS * 60000) : [], len = RP_BOOK_MINS * 60000, per = {};
  open.forEach(function (r) { var k = Utilities.formatDate(new Date(r.at), 'Europe/London', 'yyyy-MM-dd'); per[k] = (per[k] || 0) + 1; });
  var my = open.filter(function (r) { return r.email === mine; })[0] || null;
  days = days.map(function (x) { return { day: x.day, slots: x.slots.map(function (ms) {
    var taken = open.some(function (r) { return r.at === ms && r.email !== mine; }) || (busy || []).some(function (b) { return b[0] < ms + len && b[1] > ms && !(my && my.at === ms); }) || (RP_BOOK_DAY > 0 && (per[x.day] || 0) >= RP_BOOK_DAY && !(my && my.at === ms));
    return [ms, taken ? 0 : 1]; }) }; });
  var out = { ok: true, now: now, days: days, why: RP_BOOK_WHY, mins: RP_BOOK_MINS, mine: my ? { at: my.at, why: my.why } : null, cal: busy !== null };
  if (isStaff_(me)) out.all = open.sort(function (a, b) { return a.at - b.at; }).map(function (r) { return { at: r.at, name: r.name, why: r.why, key: rpChatKey_(r.email) }; });
  return out;
}
function rpBookEvent_(r, u) {   // into Harvey's calendar. If the calendar can't be reached the booking still stands, and the timer puts it in later
  try { var ev = rpCal_().createEvent('Call: ' + r.name + ' (' + r.why + ')', new Date(r.at), new Date(r.at + RP_BOOK_MINS * 60000), { description: 'Booked on the Maystone portal. You ring them.' + (u && u.Phone ? '\nTheir number: ' + String(u.Phone) : '') }); ev.setTag(RP_CAL_TAG, 'book:' + r.id); try { ev.addPopupReminder(10); } catch (e) {} return ev.getId(); } catch (e) { return ''; }
}
function rpBookDrop_(evId) { if (!evId) return; try { var ev = rpCal_().getEventById(evId); if (ev && String(ev.getTag(RP_CAL_TAG) || '').indexOf('book:') === 0) ev.deleteEvent(); } catch (e) {} }
function rpBookSave_(me, req, lock) {
  var mine = cleanEmail_(me.Email), at = Number(req.at) || 0, w = Number(req.why), why = RP_BOOK_WHY[w] !== undefined ? RP_BOOK_WHY[w] : RP_BOOK_WHY[0];
  lock.waitLock(20000); CacheService.getScriptCache().remove('rp:busy');
  var b = rpBook_(me), ok = false; b.days.forEach(function (d) { d.slots.forEach(function (s) { if (s[0] === at && s[1]) ok = true; }); });
  if (!ok) return { ok: false, error: 'That time\'s just gone. Pick another.', book: b };
  var sh = rpTab_(RP_BOOK, RP_BOOK_HEAD), rows = rpBookOpen_(rpBookRows_(), Date.now()).filter(function (r) { return r.email === mine; }), now = new Date();
  rows.forEach(function (r) { if (r.at === at) return; sh.getRange(r.row, 7, 1, 3).setValues([['Moved', '', now]]); rpBookDrop_(r.ev); });
  var same = rows.filter(function (r) { return r.at === at; })[0];
  if (same) { sh.getRange(same.row, 6).setValue(why); }
  else { var r = { id: Utilities.getUuid().replace(/-/g, '').slice(0, 16), name: String(me.Name || '').trim(), at: at, why: why }, ev = rpBookEvent_(r, me); sh.appendRow([r.id, now, mine, r.name, new Date(at), why, 'Booked', ev, now]); }
  SpreadsheetApp.flush(); CacheService.getScriptCache().remove('rp:busy'); log_(me.Email, 'call booked with Harvey', Utilities.formatDate(new Date(at), 'Europe/London', 'EEE d MMM HH:mm') + ', ' + why);
  try { if (!same && typeof pushQueue_ === 'function' && mine !== ADMIN_EMAIL) pushQueue_().appendRow([new Date(), ADMIN_EMAIL, String(me.Name || '').trim() + ' booked a call', Utilities.formatDate(new Date(at), 'Europe/London', 'EEEE d MMMM, HH:mm') + '. ' + why, SITE_LOGIN + '#today', false, '']); } catch (e) {}
  return { ok: true, book: rpBook_(me) };
}
function rpBookCancel_(me, req, lock) {
  var mine = cleanEmail_(me.Email); lock.waitLock(20000); var sh = rpTab_(RP_BOOK, RP_BOOK_HEAD), n = 0;
  rpBookOpen_(rpBookRows_(), Date.now()).forEach(function (r) { if (r.email !== mine) return; sh.getRange(r.row, 7, 1, 3).setValues([['Cancelled', '', new Date()]]); rpBookDrop_(r.ev); n++; });
  SpreadsheetApp.flush(); CacheService.getScriptCache().remove('rp:busy'); if (n) log_(me.Email, 'call with Harvey cancelled', '');
  return { ok: true, book: rpBook_(me) };
}
/* Who's booked on each live session (27 Dec 2026). The title says how many, the names are inside, and only one with somebody on it reminds him.
   About an hour before, a session nobody's booked is closed to bookings (its date goes in webinar_skip, the same list a skipped session uses), so nobody turns up to an empty call. */
var RP_OFF_MINS = 65;   // the timer's every 15 minutes, so this closes it 50 to 65 minutes before
function rpSeats_(now) {
  return pipeGet_('pipeline_people?select=id,name,booking_at,status&status=in.(active,dormant)&booking_at=gte.' + encodeURIComponent(new Date(now - 3 * 3600000).toISOString()) + '&limit=1000')
    .map(function (p) { return { id: String(p.id), name: String(p.name || '').trim() || 'Somebody', at: new Date(p.booking_at).getTime() || 0 }; }).filter(function (p) { return p.at; });
}
function rpSeatsOn_(want, now, said) {
  var seats = rpSeats_(now), on = function (l, t) { return l.filter(function (p) { return p.at === t; }); };
  Object.keys(want).forEach(function (tag) {
    var x = want[tag], l = on(seats, x.at);
    if (!l.length && x.at - now <= RP_OFF_MINS * 60000 && rpSkip_(x.at, true)) {
      if (on(rpSeats_(now), x.at).length) { rpSkip_(x.at, false); l = on(rpSeats_(now), x.at); }   // somebody booked in that second: it's back on
      else { PropertiesService.getScriptProperties().setProperty('RP_OFF', String(x.at)); x.title = 'Live session: off, nobody booked'; x.desc = 'Nobody booked, so it\'s closed to new bookings. The next one\'s still open.'; x.remind = 0; said.notes.push('closed ' + new Date(x.at).toISOString()); return; }
    }
    x.title = 'Live session: ' + (l.length ? l.length + ' booked' : 'nobody yet'); x.remind = l.length ? 30 : 0;
    x.desc = (l.length ? 'Booked: ' + l.map(function (p) { return p.name; }).join(', ') : 'Nobody\'s booked yet. If that\'s still true an hour before, it closes by itself.') + '\n\n' + x.desc;
  });
  rpSeatTell_(seats.filter(function (p) { return want['session:' + p.at]; }), now);
}
/** Takes one session's date in or out of the website's list of days off. */
function rpSkip_(at, on) {
  var day = Utilities.formatDate(new Date(at), 'Europe/London', 'yyyy-MM-dd'), was = pipeGet_('pipeline_settings?select=key,value&key=eq.webinar_skip')[0];
  var l = String(was && was.value || '').split(/[,;\s]+/).filter(function (d) { return d && d !== day; }); if (on) l.push(day);
  var r = sbFetch_('POST', 'pipeline_settings?on_conflict=key', [{ key: 'webinar_skip', value: l.join(', '), updated_at: new Date().toISOString() }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
  if (r.code >= 300) throw new Error('days off ' + r.code); return true;
}
function rpCalFresh_(ev, x) {   // only touches it when something's changed
  if (x.keep) return; var v = [x.title, x.desc, x.remind].join('|'); if (ev.getTag('maystone_v') === sha_(v).slice(0, 16)) return;
  ev.setTitle(x.title); ev.setDescription(x.desc); ev.removeAllReminders(); if (x.remind) ev.addPopupReminder(x.remind); ev.setTag('maystone_v', sha_(v).slice(0, 16));
}
/** A buzz to Harvey for each new booking. Between 8pm and 8am it waits for the morning. An agreement signed overnight waits too. */
function rpSeatTell_(seats, now) {
  var hr = Number(Utilities.formatDate(new Date(now), 'Europe/London', 'H')); if (hr < 8 || hr >= 20) return;
  var P = PropertiesService.getScriptProperties(), raw = P.getProperty('RP_TOLD'), told = {}, next = {}, q = [];
  try { told = JSON.parse(raw || '{}'); } catch (e) {}
  seats.slice(0, 200).forEach(function (p) { var k = p.id.slice(0, 8) + p.at.toString(36); next[k] = 1; if (raw && !told[k]) q.push([p.name + ' booked the live session', Utilities.formatDate(new Date(p.at), 'Europe/London', 'EEEE d MMMM, HH:mm') + '. ' + seats.filter(function (o) { return o.at === p.at; }).length + ' booked on it so far.', '#sessions']); });
  try { var w = rsWaiting_(); Object.keys(w).forEach(function (e) { var h = Number(Utilities.formatDate(new Date(w[e].at), 'Europe/London', 'H')), k = 's' + w[e].at.toString(36); if (h >= 8 && h < 20) return; next[k] = 1; if (!told[k]) q.push([w[e].as + ' has signed', 'Have a look, then open their list.', '#logins']); }); } catch (e) {}
  P.setProperty('RP_TOLD', JSON.stringify(next));   // saved first, so a hiccup can't buzz him twice
  q.forEach(function (m) { pushQueue_().appendRow([new Date(), ADMIN_EMAIL, rpText_(m[0]), m[1], SITE_LOGIN + m[2], false, '']); });
}
/** Every 15 minutes: the live sessions and Harvey's call-backs, kept in step in his calendar. Also puts in any booking that didn't get there. */
function rpCalSync() {
  try { applyChase_(Date.now()); } catch (e) { log_('system', 'seat reminder failed', String(e && e.message || e).slice(0, 200)); }   // applied, no seat (Pipeline.gs, 29 Dec)
  var cal = rpCal_(), now = Date.now(), to = now + 21 * 86400000, want = {}, said = { added: 0, removed: 0, kept: 0, notes: [] };
  try {   // live sessions, off the same list the website shows
    var w = JSON.parse(UrlFetchApp.fetch(PIPE_HOOK.split('?')[0] + '?src=webinar-info', { muteHttpExceptions: true }).getContentText()), meet = '';
    try { (pipeGet_('pipeline_settings?select=key,value&key=in.(webinar_meet)') || []).forEach(function (r) { meet = String(r.value || ''); }); } catch (e) {}
    (w.slots || []).forEach(function (iso) { var t = new Date(iso).getTime(); if (t > now && t < to) want['session:' + t] = { title: 'Maystone live session', at: t, mins: 60, desc: 'The live session for applicants. People join from maystone.uk/webinar.' + (/^https:\/\/meet\.google\.com\//.test(meet) ? '\nYour Meet: ' + meet : ''), remind: 30 }; });
    try { rpSeatsOn_(want, now, said); } catch (e) { said.notes.push('seats: ' + e.message); Object.keys(want).forEach(function (k) { want[k].keep = 1; }); }   // can't see who's booked: leave the titles alone, close nothing
  } catch (e) { said.notes.push('sessions: ' + e.message); want.__noSessions = 1; }
  try {   // Harvey's own call-backs with a time on them
    var me = findUser_(ADMIN_EMAIL), r = me ? cz2List_(me) : null;
    if (r && r.ok) (r.rows || []).forEach(function (o) { if (!o.at || !o.time || o.at <= now || o.at >= to || ['overdue', 'today', 'tomorrow', 'later'].indexOf(o.section) === -1) return; want['ring:' + o.tab + ':' + o.id + ':' + o.at] = { title: 'Ring: ' + o.business, at: o.at, mins: 15, desc: [o.trade, o.town].filter(Boolean).join(', ') + (o.phone ? '\n' + o.phone : '') + '\nOn your closing list in the portal.', remind: 10 }; });
    else want.__noRings = 1;
  } catch (e) { said.notes.push('call-backs: ' + e.message); want.__noRings = 1; }
  var off = 'session:' + (PropertiesService.getScriptProperties().getProperty('RP_OFF') || '');
  var have = {}; cal.getEvents(new Date(now), new Date(to)).forEach(function (ev) {
    var tag = String(ev.getTag(RP_CAL_TAG) || ''); if (!tag || tag.indexOf('book:') === 0) return;
    var kind = tag.split(':')[0]; if ((kind === 'session' && want.__noSessions) || (kind === 'ring' && want.__noRings)) { have[tag] = 1; return; }   // couldn't read the list this time: leave what's there
    if (want[tag] && !have[tag]) { have[tag] = 1; said.kept++; if (kind === 'session') rpCalFresh_(ev, want[tag]); }
    else if (kind === 'session' && tag === off && !have[tag]) { have[tag] = 1; said.kept++; }   // closed by itself because nobody booked: it stays, saying so
    else { ev.deleteEvent(); said.removed++; }
  });
  Object.keys(want).forEach(function (tag) { if (tag.indexOf('__') === 0 || have[tag]) return; var x = want[tag], ev = cal.createEvent(x.title, new Date(x.at), new Date(x.at + x.mins * 60000), { description: x.desc }); ev.setTag(RP_CAL_TAG, tag); if (tag.indexOf('session:') === 0) rpCalFresh_(ev, x); else try { ev.addPopupReminder(x.remind); } catch (e) {} said.added++; });
  var sh = SpreadsheetApp.getActive().getSheetByName(RP_BOOK);   // a booking made while the calendar couldn't be reached
  if (sh) rpBookOpen_(rpBookRows_(), now).forEach(function (r) { if (r.ev) return; var id = rpBookEvent_(r, findUser_(r.email)); if (id) { sh.getRange(r.row, 8).setValue(id); said.added++; } });
  try { CacheService.getScriptCache().remove('rp:busy'); } catch (e) {}
  Logger.log(JSON.stringify(said)); return said;
}
/** Harvey runs this once, from the editor. Google asks him to allow the calendar, then the 15-minute timer goes on and the first lot goes in. */
function rpCalSetup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'rpCalSync') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('rpCalSync').timeBased().everyMinutes(15).create();
  var s = rpCalSync(); Logger.log('Calendar: ' + rpCal_().getName() + '. Timer on, every 15 minutes. ' + JSON.stringify(s)); return s;
}

/* ---------------- Demo line: answer as the business the rep's talking to (26 Dec 2026) ----------------
   The demo line looks up who's ringing by their number. On a merged call it's the REP's phone that rings it, so it never knew the business.
   The rep presses Demo on the lead: for the next 20 minutes a call from the rep's own mobile is answered as that business.
   One row in the lookup table, under the rep's number, dated 20 minutes ahead. The 15-minute copy of the list leaves it alone until
   that time's gone, then clears it. Business name and trade only. David Blundell's line never uses the lookup. */
var RP_DEMO_MINS = 20;
function rpDemo_(me, req) {
  if (!isStaff_(me) && !rcOn_(me)) return { ok: false, error: 'You\'re not on the AI Receptionist.' };
  var k = rcKey10_(me.Phone); if (!k && isMobile_(req.mobile)) { setUserField_(me.Email, 'Phone', String(req.mobile).replace(/[\s\-().]/g, '')); k = rcKey10_(req.mobile); log_(me.Email, 'mobile added', 'from the Demo button'); }   // 27 Dec: asked for once on the Demo button, saved to their login
  if (!k) return { ok: false, nomob: true, error: 'Pop your mobile in so the demo line knows it\'s you.' };
  var t = rcSheet_(true), id = String(req.id || '').trim(); if (!t || !id) return { ok: false, error: 'Can\'t find that business.' };
  var row = rcRows_(t).filter(function (o) { return String(o['Lead ID']).trim() === id; })[0], b = row ? str_(row.Business, 80) : '';
  if (!b) return { ok: false, error: 'Can\'t find that business.' };
  var r = sbFetch_('POST', 'rc_lookup?on_conflict=phone10', [{ phone10: k, business: b, trade: str_(row.Trade, 40), synced_at: new Date(Date.now() + RP_DEMO_MINS * 60000).toISOString() }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
  if (r.code >= 300) return { ok: false, error: 'The demo line couldn\'t be set just then. Try again.' };
  log_(me.Email, 'demo line set', id);
  return { ok: true, business: b, mins: RP_DEMO_MINS, demo: String(rcSettings_().demoNumber || '') };
}

/* ---------------- See the rep portal (27 Dec 2026) ----------------
   Harvey only (isAdmin_). He sees exactly what a rep on the AI Receptionist sees, with eight made-up businesses on Ofcom's TV numbers.
   The page saves nothing in this view, and leads are never dealt (P.leads is replaced, rpRecLeads_ never runs). */
function rpAsRep_(me) { return Object.assign({}, me, { Role: 'Rep', Offers: 'AI Receptionist', Contract: 'Signed' }); }
function rpViewLeads_() {
  var now = Date.now(), k = [['Roofing', 'Roofer', 'New'], ['Plumbing', 'Plumber', 'New'], ['Electrical', 'Electrician', 'New'], ['Fencing', 'Fencer', 'New'], ['Tiling', 'Tiler', 'No answer'], ['Joinery', 'Carpenter', 'Call back'], ['Heating', 'Heating engineer', 'New'], ['Landscapes', 'Landscaper', 'Demo booked']];
  return k.map(function (x, i) { return rpRec_({ 'Lead ID': 'VIEW-' + (i + 1), Business: 'Example ' + x[0] + ' (made up)', Trade: x[1], Town: 'Shoreham', Phone: '0163296010' + i, Added: new Date(now - 86400000), 'RC status': x[2], 'RC tries': x[2] === 'New' ? 0 : 1, 'RC next call': x[2] === 'Call back' ? new Date(now + 3600000) : x[2] === 'No answer' ? new Date(now - 60000) : '', 'RC last call': x[2] === 'New' ? '' : new Date(now - 7200000), 'RC contact': x[2] === 'Demo booked' ? 'Dave' : '' }); });
}
