/**
 * Team map – live team tree for the portal (v2, 30 Nov 2026).
 *  POST {action:'teamMap', session}             -> staff (Admin + Managers): everyone; reps: themselves + their whole downline (applicants included).
 *  POST {action:'teamMapSetUnder', session, name, under}  -> staff only: who someone sits under (writes the "Team map" tab).
 * Colours (Harvey's rules): red = no calls for 2+ working days or under 50 calls in 7 days; green = 150+ calls in 7 days or 3+ previews;
 * yellow = 50–149 calls; blue = joined in the last 2 days, no calls yet; grey = applied, no login yet.
 * If someone leaves (Status not Active) or is hidden, the people under them move up to whoever was above them.
 */

var TEAM_MAP_HEAD = ['Name', 'Sits under', 'Show on map', 'Role', 'Team name', 'Ambassador', 'Note'];
var TEAM_MAP_SEED = [
  ['Fin', 'Harvey', 'Yes', 'Head coach', 'Head coach', '', 'Everyone sits under Fin unless a row here or a referral says otherwise'],
  ['Anil', 'Fin', 'Yes', 'Coach', 'The Lions', '', ''],
  ['Gabriel', 'Anil', 'Yes', '', '', '', 'Coached by Anil (Gabriel referred Anil)'],
  ['Ethan', 'Anil', 'Yes', '', '', '', ''],
  ['Harvey A', 'Anil', 'Yes', '', '', '', ''],
  ['Leon', 'Dylan', 'Yes', '', '', '', ''],
  ['Dylan', '', 'Yes', '', '', 'Yes', 'Farnham'],
  ['Abdullah', '', 'No', '', '', '', ''],
  ['Ted', '', 'No', '', '', '', 'Removed from WhatsApp 29 Nov'],
  ['Harley', '', 'No', '', '', '', 'Removed from WhatsApp 29 Nov'],
  ['Lukas', '', 'No', '', '', 'Yes', 'Bristol'],
  ['Max', '', 'No', '', '', 'Yes', 'Southampton'],
  ['Moses', '', 'No', '', '', 'Yes', 'Nottingham'],
  ['Oscar', '', 'No', '', '', 'Yes', 'Manchester']
];
var TM_CACHE = 'teamMap:v2';

/* ---------- entry points ---------- */

function teamMap_(me, asName) {
  var m = teamModel_(), staff = isStaff_(me), meKey = sha_(cleanEmail_(me.Email)).slice(0, 12);
  var self = null; m.people.forEach(function (p) { if (p.key === meKey) self = p; });
  var viewAs = null;
  if (staff && asName) m.people.forEach(function (p) { if (p.stage !== 'applied' && p.name.toLowerCase() === String(asName).toLowerCase()) viewAs = p; });
  if (staff && viewAs) { self = viewAs; staff = false; }
  var asList = isStaff_(me) ? m.people.filter(function (p) { return p.stage !== 'applied' && p.under; }).map(function (p) { return p.name; }) : [];
  if (staff) {
    return { ok: true, mode: 'admin', isAdmin: isAdmin_(me), now: m.now, updated: m.now, centre: m.centre, me: self ? self.name : '',
      people: m.people, left: m.left, ambassadors: m.ambassadors, applications: m.applications, waiting: m.waiting,
      roles: (isAdmin_(me) ? ROLES : MANAGER_CAN_SET), statuses: USER_STATUS, refresh: 5, partner: teamDefaultPartner_() };
  }
  if (!self) return { ok: true, mode: 'rep', now: m.now, updated: m.now, centre: '', me: '', people: [], left: [], ambassadors: [], applications: [], waiting: [], refresh: 30 };
  // A rep sees the whole tree, but stats and contact details only for themselves and everyone below them.
  // Everyone else is just a name, who they sit under and their team name (no colour, no numbers).
  var below = {}, add = function (n) { m.people.forEach(function (p) { if (p.under === n && !below[p.name]) { below[p.name] = true; add(p.name); } }); };
  add(self.name);
  var strip = function (p) { var o = {}; for (var k in p) if (['edit', 'make', 'earned'].indexOf(k) === -1) o[k] = p[k]; return o; };
  var outline = function (p) { return { key: p.key, name: p.name, full: p.full, under: p.under, role: p.role, team: p.team, colour: p.colour === 'boss' ? 'boss' : 'other', other: true }; };
  var people = m.people.filter(function (p) { return p === self || below[p.name] || p.stage !== 'applied'; })
    .map(function (p) { return p === self || below[p.name] ? strip(p) : outline(p); });
  var waiting = m.waiting.filter(function (w) { return below[w.name]; }).map(strip);
  return { ok: true, mode: 'rep', now: m.now, updated: m.now, centre: m.centre, me: self.name, people: people, left: [], ambassadors: [],
    applications: [], waiting: waiting, refresh: 30, viewingAs: viewAs ? viewAs.name : '', asList: asList };
}

function teamMapSetUnder_(me, name, under) {
  if (!isStaff_(me)) return { ok: false, error: 'Only Harvey and Fin can move people.' };
  name = str_(name, 40); under = str_(under, 40);
  if (!name) return { ok: false, error: 'Who are you moving?' };
  teamMapRows_();
  var sh = SpreadsheetApp.getActive().getSheetByName('Team map'), v = sh.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]).trim().toLowerCase() === name.toLowerCase()) { sh.getRange(i + 1, 2).setValue(under); CacheService.getScriptCache().remove(TM_CACHE); log_(me.Email, 'team map', name + ' now under ' + (under || '(automatic)')); return { ok: true }; }
  sh.appendRow([name, under, 'Yes', '', '', '', '']);
  CacheService.getScriptCache().remove(TM_CACHE);
  log_(me.Email, 'team map', name + ' now under ' + (under || '(automatic)'));
  return { ok: true };
}

/* ---------- the model (shared by everyone, cached 4s) ---------- */

function teamModel_() {
  var cache = CacheService.getScriptCache(), hit = cache.get(TM_CACHE);
  if (hit) return JSON.parse(hit);
  var tz = 'Europe/London', now = new Date(), DAY = 86400000, ms = now.getTime();
  var day = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); }, today = day(now);
  var cap = function (w) { w = String(w || ''); return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ''; };
  var title = function (s) { return String(s || '').trim().split(/\s+/).map(cap).join(' '); };
  // Weekly race: Monday 00:00 UK to now (resets every Monday). lwSame = last week up to the same point.
  var dow = Number(Utilities.formatDate(now, tz, 'u')), wkStart = day(new Date(ms - (dow - 1) * DAY)), lwStart = day(new Date(ms - (dow + 6) * DAY));

  // Calls and previews from the Log.
  var stats = {}, lg = sheet_('Log'), last = lg.getLastRow(), from = Math.max(2, last - 8000);
  var rows = last >= 2 ? lg.getRange(from, 1, last - from + 1, 3).getValues() : [];
  rows.forEach(function (r) {
    var t = r[0] instanceof Date ? r[0] : new Date(r[0]); if (isNaN(t.getTime())) return;
    var who = cleanEmail_(r[1]), act = String(r[2]); if (!who) return;
    var s = stats[who] || (stats[who] = { today: 0, d3: 0, d7: 0, prev7: 0, prevToday: 0, lastCall: '', lastAt: '', w2: 0, pw2: 0, wk: 0, wkP: 0, lw: 0, lwP: 0, lwS: 0, lwPS: 0 });
    var age = ms - t.getTime(), d = day(t), thisWk = d >= wkStart, lastWk = !thisWk && d >= lwStart, same = lastWk && age >= 7 * DAY;
    if (act === 'call logged' || act === 'AI receptionist') { if (thisWk) s.wk++; else if (lastWk) { s.lw++; if (same) s.lwS++; } }
    else if (act === 'preview booked') { if (thisWk) s.wkP++; else if (lastWk) { s.lwP++; if (same) s.lwPS++; } }
    if (act === 'call logged' || act === 'AI receptionist') { if (d === today) s.today++; if (age < 3 * DAY) s.d3++; if (age < 7 * DAY) s.d7++; else if (age < 14 * DAY) s.w2++; s.lastCall = d; s.lastAt = Utilities.formatDate(t, tz, "yyyy-MM-dd'T'HH:mm"); }
    else if (act === 'preview booked') { if (age < 7 * DAY) s.prev7++; else if (age < 14 * DAY) s.pw2++; if (d === today) s.prevToday++; }
  });
  var act = activityMap_();
  // Sales per rep (refunds don't count).
  var sales = {};
  table_('Sales').forEach(function (x) {
    var e = cleanEmail_(x['Rep email']); if (!e || /refund/i.test(String(x.Status))) return;
    var d = x.Date instanceof Date ? x.Date : new Date(x.Date), o = sales[e] || (sales[e] = { n: 0, n7: 0, wk: 0, lw: 0, earned: 0 });
    o.n++; if (!isNaN(d.getTime()) && ms - d.getTime() < 7 * DAY) o.n7++;
    if (!isNaN(d.getTime())) { var sd = day(d); if (sd >= wkStart) o.wk++; else if (sd >= lwStart) o.lw++; } o.earned += Number(x.Commission) || 0;
  });

  var rowsMap = teamMapRows_(), byRow = {};
  rowsMap.forEach(function (r) { byRow[r.name.toLowerCase()] = r; });
  var row = function (n) { return byRow[String(n).toLowerCase()] || {}; };

  // Everyone with a login (any status), founder first, then by join date, for short names.
  var users = table_('Users').map(function (u) {
    var e = cleanEmail_(u.Email), s = stats[e] || {}, a = act[e] || {};
    return { key: sha_(e).slice(0, 12), email: e, full: title(u.Name), role: str_(u.Role, 20), status: str_(u.Status, 10),
      joined: u.Joined ? day(new Date(u.Joined)) : '', lastLogin: u['Last login'] ? day(new Date(u['Last login'])) : '',
      today: s.today || 0, calls3: s.d3 || 0, calls7: s.d7 || 0, prev7: s.prev7 || 0, prevToday: s.prevToday || 0, prevAll: Number(a['Previews booked']) || 0,
      lastCall: s.lastCall || '', lastAt: s.lastAt || '', callsPrev: s.w2 || 0, prevPrev: s.pw2 || 0, sales: (sales[e] || {}).n || 0, sales7: (sales[e] || {}).n7 || 0, earned: (sales[e] || {}).earned || 0,
      wkCalls: s.wk || 0, wkPrev: s.wkP || 0, wkSales: (sales[e] || {}).wk || 0, lwCalls: s.lw || 0, lwPrev: s.lwP || 0, lwSales: (sales[e] || {}).lw || 0, lwCallsSame: s.lwS || 0, lwPrevSame: s.lwPS || 0,
      phone: str_(u.Phone, 30), founder: e === ADMIN_EMAIL,
      edit: { email: e, name: str_(u.Name, 80), role: str_(u.Role, 20), status: str_(u.Status, 10), partner: str_(u.Partner, 80), callListTab: str_(u['Call list tab'], 60), commission: Number(u['Commission per sale']) || 0, phone: str_(u.Phone, 30), notes: str_(u.Notes, 500) } };
  }).sort(function (a, b) { return (b.founder - a.founder) || String(a.joined).localeCompare(String(b.joined)); });

  var taken = {};
  var nameFor = function (full, lastName) {
    var w = String(full).trim().split(/\s+/), f = cap(w[0]), n = f;
    if (taken[f.toLowerCase()]) { var l = (w[1] || lastName || '').charAt(0); n = f + (l ? ' ' + l.toUpperCase() : ' 2'); }
    taken[n.toLowerCase()] = taken[f.toLowerCase()] = true; return n;
  };
  users.forEach(function (u) { u.name = u.founder ? 'Harvey' : nameFor(u.full); if (u.founder) taken.harvey = true; });

  // Applications (last 45 days), matched to logins by email, then by name.
  var byEmail = {}; users.forEach(function (u) { byEmail[u.email] = u; });
  var apps = table_('Applications').filter(function (a) {
    var d = a.Date instanceof Date ? a.Date : new Date(a.Date); return !isNaN(d.getTime()) && ms - d.getTime() < 45 * DAY && !/delete me/i.test(String(a['Last name']));
  }).map(function (a) {
    var note = String(a.Note || ''), d = a.Date instanceof Date ? a.Date : new Date(a.Date);
    var e = cleanEmail_(a.Email), u = byEmail[e];
    return { date: Utilities.formatDate(d, tz, "yyyy-MM-dd'T'HH:mm"), first: title(a['First name']), last: title(a['Last name']),
      based: str_(a.Based, 60), sentBy: str_((note.match(/sent by ([^)]+)\)/i) || [])[1] || '', 60), found: str_((note.match(/Found us:\s*([^(|]+)/i) || [])[1] || '', 60),
      experience: str_(a.Experience, 40), email: e, phone: str_(a.Mobile, 30), userKey: u ? u.key : '' };
  }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  var hasApp = {}; apps.forEach(function (a) { if (a.userKey) hasApp[a.userKey] = true; });
  apps.forEach(function (a) {
    if (a.userKey) return;
    var f = a.first.toLowerCase(), l = a.last.toLowerCase();
    var m = users.filter(function (u) { var w = u.full.toLowerCase().split(' '); return !u.founder && !hasApp[u.key] && w[0] === f && (w.length < 2 || !l || w.slice(1).join(' ') === l); });
    if (m.length === 1) { a.userKey = m[0].key; hasApp[m[0].key] = true; }
  });
  var refOf = {}; apps.forEach(function (a) { if (a.userKey && a.sentBy) refOf[a.userKey] = a.sentBy; });
  var phoneOf = {}; apps.forEach(function (a) { if (a.userKey && a.phone) phoneOf[a.userKey] = a.phone; });

  var byName = {}; users.forEach(function (u) { byName[u.name.toLowerCase()] = u; });
  var boss = users.filter(function (u) { return u.founder; })[0];
  var centreRow = rowsMap.filter(function (r) { return /head coach/i.test(r.role); })[0];
  var centre = (centreRow && byName[centreRow.name.toLowerCase()]) || byName.fin || boss;
  var friendly = /^(a |an )?(friend|mate|someone|other)/i;
  var resolve = function (sent) {
    sent = String(sent || '').trim(); if (!sent || friendly.test(sent)) return null;
    var w = sent.split(/\s+/), f = w[0].toLowerCase();
    var c = users.filter(function (u) { return u.name.split(' ')[0].toLowerCase() === f; });
    if (c.length > 1 && w[1]) { var mm = c.filter(function (u) { return u.full.toLowerCase().indexOf(w[1].toLowerCase()) !== -1; }); if (mm.length) c = mm; }
    if (c.length > 1) c = c.filter(function (u) { return u.founder; }).concat(c.filter(function (u) { return !u.founder; }));
    return c[0] || null;
  };

  // Who sits under who, for everyone (leavers too, so their people can move up).
  users.forEach(function (u) {
    if (u === boss) { u.under = ''; return; }
    var r = row(u.name), ref = resolve(refOf[u.key]);
    u.referredBy = ref && ref !== u ? ref.name : (refOf[u.key] && !friendly.test(refOf[u.key]) ? refOf[u.key] : '');
    var over = r.under && byName[r.under.toLowerCase()];
    u.under = over ? over.name : (ref && ref !== u ? (ref.founder ? centre.name : ref.name) : (u === centre ? boss.name : centre.name));
  });
  // Break loops.
  users.forEach(function (u) { var seen = {}, q = u; while (q && q.under) { if (seen[q.name]) { u.under = centre.name; break; } seen[q.name] = true; q = byName[q.under.toLowerCase()]; } });

  var visible = function (u) { var r = row(u.name); return u.status === 'Active' && !(r.name && !r.show); };
  var upTo = function (n) { var q = byName[String(n).toLowerCase()], guard = 0; while (q && !visible(q) && guard++ < 50) q = byName[String(q.under).toLowerCase()]; return q ? q.name : centre.name; };

  var people = [], left = [];
  users.forEach(function (u) {
    var r = row(u.name);
    if (!visible(u)) {
      var lf = { name: u.name, full: u.full, under: u.under || '', joined: u.joined, lastLogin: u.lastLogin, lastAt: u.lastAt, prevAll: u.prevAll || 0, sales: u.sales || 0 };
      if (u.status !== 'Active') left.push(Object.assign(lf, { status: u.status, note: u.status === 'Left' ? 'left the team' : 'login ' + u.status.toLowerCase() }));
      else if (r.note && !r.ambassador) left.push(Object.assign(lf, { status: 'Hidden', note: r.note }));
      return;
    }
    var p = { key: u.key, name: u.name, full: u.full, under: u.under ? upTo(u.under) : '', role: u.founder ? 'Founder' : (r.role || (u.role === 'Manager' ? 'Manager' : 'Rep')), team: r.team || '',
      joined: u.joined, lastLogin: u.lastLogin, today: u.today, calls3: u.calls3, calls7: u.calls7, prev7: u.prev7, prevToday: u.prevToday, prevAll: u.prevAll, lastCall: u.lastCall, lastAt: u.lastAt, callsPrev: u.callsPrev, prevPrev: u.prevPrev, sales: u.sales, sales7: u.sales7, earned: u.earned,
      wkCalls: u.wkCalls, wkPrev: u.wkPrev, wkSales: u.wkSales, lwCalls: u.lwCalls, lwPrev: u.lwPrev, lwSales: u.lwSales, lwCallsSame: u.lwCallsSame, lwPrevSame: u.lwPrevSame,
      referredBy: u.referredBy || '', note: r.note && !r.ambassador ? r.note : '', email: u.email, phone: u.phone || phoneOf[u.key] || '', edit: u.edit };
    var c = colour_(p, today); p.colour = c.colour; p.why = c.why; p.gap = c.gap;
    people.push(p);
  });
  var onMap = {}; people.forEach(function (p) { onMap[p.name.toLowerCase()] = p; });

  // Applicants with no login yet.
  var seen = {}, waiting = [];
  apps.slice().reverse().forEach(function (a) {
    if (a.userKey) return; var k = (a.first + ' ' + a.last).toLowerCase(); if (seen[k]) return; seen[k] = true;
    if ((ms - new Date(a.date + ':00').getTime()) / DAY > 21) return;
    var n = nameFor(a.first, a.last), r = row(n); if (r.name && !r.show) return;
    var ref = resolve(a.sentBy), refOn = ref && onMap[upTo(ref.name).toLowerCase()];
    var under = ref ? (ref.founder ? centre.name : upTo(ref.name)) : '';
    var p = { key: 'app-' + sha_(k).slice(0, 10), name: n, full: a.first + ' ' + a.last, under: under, referredBy: ref ? ref.name : a.sentBy, role: 'Applicant', stage: 'applied',
      joined: a.date.slice(0, 10), applied: a.date, where: a.based, email: a.email, phone: a.phone, make: { name: a.first + ' ' + a.last, email: a.email, phone: a.phone }, colour: 'applied', why: 'Applied ' + a.date.slice(8, 10) + '/' + a.date.slice(5, 7) + ', no login yet' };
    waiting.push(p);
    if (refOn) people.push(p);
  });

  var out = { now: Utilities.formatDate(now, tz, "yyyy-MM-dd'T'HH:mm:ss"), centre: centre.name, people: people, left: left, waiting: waiting,
    ambassadors: rowsMap.filter(function (r) { return r.ambassador; }).map(function (r) { return { name: r.name, where: r.note }; }),
    applications: apps.slice().reverse().map(function (a) { return { date: a.date, first: a.first, last: a.last, based: a.based, sentBy: a.sentBy, found: a.found, hasLogin: !!a.userKey }; }) };
  try { cache.put(TM_CACHE, JSON.stringify(out), 4); } catch (e) {}
  return out;
}

/** Working days (Mon–Fri) strictly between the last call and today. */
function workdaysGap_(lastCall, today) {
  if (!lastCall) return null;
  var d = new Date(lastCall + 'T12:00:00Z'), end = new Date(today + 'T12:00:00Z'), n = 0;
  d.setUTCDate(d.getUTCDate() + 1);
  while (d < end) { var w = d.getUTCDay(); if (w && w < 6) n++; d.setUTCDate(d.getUTCDate() + 1); }
  return n;
}
function colour_(p, today) {
  if (p.role === 'Founder' || /head coach|manager/i.test(p.role)) return { colour: 'boss', why: '' };
  var gap = workdaysGap_(p.lastCall, today), age = Math.round((new Date(today + 'T12:00:00Z') - new Date((p.joined || today) + 'T12:00:00Z')) / 86400000);
  if (!p.lastCall) return age < 2 ? { colour: 'new', why: 'Just joined', gap: null } : { colour: 'red', why: p.lastLogin ? 'Logged in, no calls yet' : 'Never logged in', gap: null };
  if (gap >= 2) return { colour: 'red', why: 'No calls for ' + gap + ' working days', gap: gap };
  if (p.calls7 >= 150 || p.prev7 >= 3) return { colour: 'green', why: p.calls7 + ' calls, ' + p.prev7 + ' previews this week', gap: gap };
  if (p.calls7 >= 50) return { colour: 'yellow', why: p.calls7 + ' calls this week', gap: gap };
  return { colour: 'red', why: 'Only ' + p.calls7 + ' calls this week', gap: gap };
}

function teamMapRows_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName('Team map');
  if (!sh) {
    sh = ss.insertSheet('Team map'); sh.appendRow(TEAM_MAP_HEAD);
    sh.getRange(2, 1, TEAM_MAP_SEED.length, TEAM_MAP_HEAD.length).setValues(TEAM_MAP_SEED);
    sh.setFrozenRows(1); sh.getRange(1, 1, 1, TEAM_MAP_HEAD.length).setFontWeight('bold');
  }
  return table_('Team map').map(function (r) {
    return { name: str_(r.Name, 40), under: str_(r['Sits under'], 40), show: !/^no$/i.test(String(r['Show on map']).trim()),
      role: str_(r.Role, 30), team: str_(r['Team name'], 40), ambassador: /^yes$/i.test(String(r.Ambassador).trim()), note: str_(r.Note, 120) };
  });
}

/** Run from the editor to check the feed. */
function teamMapTest() {
  CacheService.getScriptCache().remove(TM_CACHE);
  var m = teamModel_();
  Logger.log('people ' + m.people.length + ', waiting ' + m.waiting.length + ', left ' + m.left.length + ', centre ' + m.centre);
  m.people.forEach(function (p) { Logger.log(p.name + ' < ' + p.under + ' | ' + p.colour + ' | ' + p.why); });
  var kyle = m.people.filter(function (p) { return p.name === 'Kyle'; })[0];
  if (kyle) { var r = teamMap_({ Email: kyle.email, Role: 'Rep', Status: 'Active' }); Logger.log('Kyle sees: ' + r.people.map(function (p) { return p.name; }).join(', ')); }
}

function teamDefaultPartner_() {
  var p = table_('Partners').filter(function (x) { return String(x.Status) === 'Active'; })[0] || table_('Partners')[0] || {};
  return { name: str_(p.Name, 80), commission: Number(p['Commission per sale']) || 0 };
}

/* ---------- 8am team email ---------- */
var TEAM_MORNING_COACHES = false;   // coaches get their own team's version once Harvey says so

function teamMorningEmail() {
  var now = new Date(); if (now.getDay() === 0) return;              // not Sundays
  CacheService.getScriptCache().remove(TM_CACHE);
  var m = teamModel_(), DAY = 86400000, ms = now.getTime();
  var monday = Number(Utilities.formatDate(now, 'Europe/London', 'u')) === 1;
  // Monday: last week's winners (Mon–Sun) and a message ready to paste in the group. Nothing is posted automatically.
  var weekly = function (reps, esc) {
    var top = function (k) { var a = reps.filter(function (p) { return p[k] > 0; }).sort(function (a, b) { return b[k] - a[k]; }); return a.length ? a[0] : null; };
    var c = top('lwCalls'), v = top('lwPrev'), sl = top('lwSales');
    var tot = function (k) { return reps.reduce(function (t, p) { return t + (p[k] || 0); }, 0); };
    var msg = 'last week\'s results lads 🏆\n\n' + (c ? 'most calls: ' + c.name.toLowerCase() + ' with ' + c.lwCalls + '\n' : '') + (v ? 'most previews: ' + v.name.toLowerCase() + ' with ' + v.lwPrev + '\n' : '') + (sl ? 'most sales: ' + sl.name.toLowerCase() + ' with ' + sl.lwSales + '\n' : '') +
      '\nteam total: ' + tot('lwCalls') + ' calls, ' + tot('lwPrev') + ' previews' + (tot('lwSales') ? ', ' + tot('lwSales') + ' sales' : '') + '\n\nnew week, everyone\'s back on 0. let\'s go';
    return '<h3 style="margin:18px 0 4px">Last week\'s winners (Mon–Sun)</h3>' +
      '<ul><li>Most calls: ' + (c ? '<b>' + esc(c.name) + '</b> (' + c.lwCalls + ')' : 'nobody') + '</li><li>Most previews: ' + (v ? '<b>' + esc(v.name) + '</b> (' + v.lwPrev + ')' : 'nobody') + '</li><li>Most sales: ' + (sl ? '<b>' + esc(sl.name) + '</b> (' + sl.lwSales + ')' : 'nobody') + '</li></ul>' +
      '<p style="margin:10px 0 4px;color:#6B7588">Ready to paste in the group (not sent):</p><pre style="background:#F4F6F9;padding:10px;border-radius:8px;white-space:pre-wrap;font-family:Arial,sans-serif">' + esc(msg) + '</pre>';
  };
  var to = table_('Users').filter(function (u) { return u.Status === 'Active' && (u.Role === 'Admin' || u.Role === 'Manager'); }).map(function (u) { return cleanEmail_(u.Email); }).filter(String);
  var send = function (addr, who, people, waiting) {
    var reps = people.filter(function (p) { return p.under && p.stage !== 'applied' && p.colour !== 'boss'; });
    var red = reps.filter(function (p) { return p.colour === 'red'; }), green = reps.filter(function (p) { return p.colour === 'green'; });
    var joined = reps.filter(function (p) { return p.joined && ms - new Date(p.joined + 'T12:00:00').getTime() < 1.5 * DAY; });
    var applied = waiting.filter(function (w) { return ms - new Date(w.applied + ':00').getTime() < DAY; });
    var calls = reps.reduce(function (t, p) { return t + (p.calls7 || 0); }, 0), prev = reps.reduce(function (t, p) { return t + (p.prev7 || 0); }, 0);
    var li = function (arr, f) { return arr.length ? '<ul>' + arr.map(function (p) { return '<li>' + f(p) + '</li>'; }).join('') + '</ul>' : '<p style="color:#6B7588">None.</p>'; };
    var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var html = '<div style="font-family:Arial,sans-serif;color:#16233A;max-width:560px">' +
      '<h2 style="margin:0 0 4px">' + esc(who) + ' – team this morning</h2>' +
      '<p style="margin:0 0 14px;color:#6B7588">' + reps.length + ' reps · ' + calls + ' calls and ' + prev + ' previews in the last 7 days · ' + green.length + ' green, ' + red.length + ' red</p>' +
      '<h3 style="color:#E0483D;margin:14px 0 4px">Needs a push (' + red.length + ')</h3>' + li(red, function (p) { return '<b>' + esc(p.name) + '</b> – ' + esc(p.why) + (p.under && p.under !== m.centre ? ' (' + esc(p.under) + '\'s team)' : ''); }) +
      '<h3 style="margin:14px 0 4px">Joined</h3>' + li(joined, function (p) { return '<b>' + esc(p.name) + '</b>' + (p.under ? ' – under ' + esc(p.under) : ''); }) +
      '<h3 style="margin:14px 0 4px">Applied since yesterday</h3>' + li(applied, function (p) { return '<b>' + esc(p.full) + '</b>' + (p.where ? ', ' + esc(p.where) : '') + (p.referredBy ? ' – sent by ' + esc(p.referredBy) : ''); }) +
      (monday ? weekly(reps, esc) : '') +
      '<p style="margin-top:18px"><a href="https://maystone.uk/login/">Open the team map</a></p></div>';
    var subject = (monday ? 'Last week\'s winners + ' : '') + 'Team this morning: ' + red.length + ' need a push' + (applied.length ? ', ' + applied.length + ' applied' : '');
    try { GmailApp.sendEmail(addr, subject, 'Open in an email app that shows HTML.', { htmlBody: html, from: FROM_ALIAS, name: FROM_NAME }); }
    catch (e) { GmailApp.sendEmail(addr, subject, 'Open in an email app that shows HTML.', { htmlBody: html, name: FROM_NAME }); }
  };
  to.forEach(function (addr) { send(addr, 'Maystone', m.people, m.waiting); });
  if (TEAM_MORNING_COACHES) {
    m.people.filter(function (p) { return p.under && p.stage !== 'applied' && p.colour !== 'boss' && m.people.some(function (q) { return q.under === p.name; }); }).forEach(function (c) {
      var u = table_('Users').filter(function (x) { return sha_(cleanEmail_(x.Email)).slice(0, 12) === c.key; })[0]; if (!u) return;
      var r = teamMap_({ Email: u.Email, Role: 'Rep', Status: 'Active' });
      send(cleanEmail_(u.Email), c.name + '\'s', r.people, r.waiting);
    });
  }
  log_('system', 'team morning email', to.join(', '));
}

/** Run once from the editor: 8am every day (Sundays skipped inside). */
function installTeamMorning() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'teamMorningEmail') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('teamMorningEmail').timeBased().everyDays(1).atHour(8).inTimezone('Europe/London').create();
}
