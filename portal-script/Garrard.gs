/* ---------------- Garrard Construction pipeline (5 Dec 2026, built on login-test; NOT deployed until Harvey says switch) ----------------
   Maystone finds work for Garrard Construction (Ryan) from managing agents, block managers and fit-out firms, for 10% of the jobs.
   Maystone controls the pipeline: Ryan sees NONE of this (his own login comes later and only shows his jobs, team and paperwork).
   Three tabs in the Team Portal sheet, made the first time they're needed:
     "Garrard pipeline"        one row per target firm (stage, who holds it, the 4 call-kit answers, intro date + who)
     "Garrard jobs"            one row per job a firm sends us (passed to Ryan, quoted, won, value, Maystone's 10%)
     "Garrard intro register"  append-only: date + firm + who called, written the FIRST time a firm shows interest,
                               and always before a job can be passed to Ryan. Never edited or cleared by the portal.
   Stages: firm  To call → Spoke → Send details → Details sent → On their list   (or Not interested)
           job   New job → Passed to Ryan → Quoted → Won   (or Lost)
   Who: staff (Harvey, Fin) see and do everything. Reps whose Offers include "Garrard Construction" are dealt firms to ring
        and log calls (up to "Send details"). Only Harvey adds firms in bulk, logs jobs and sets values.
   Alerts: push to Harvey the moment a rep logs "Send details" and when a job is logged.
   Router line for Code.gs (before the isStaff_ check, next to the rc one):
     if (a.indexOf('gr') === 0) return json_(garrard_(me, a, req, lock));   // Garrard.gs */
var GR_TAB = 'Garrard pipeline', GR_JOBS = 'Garrard jobs', GR_REG = 'Garrard intro register';
var GR_COLS = ['Firm ID', 'Firm', 'Type', 'Town', 'Phone', 'Email', 'Website', 'Tier', 'Stage', 'Rep', 'Tries', 'Last call', 'Next call',
  'Contact name', 'Contact role', 'Direct line', 'Contact email', 'Jobs per month', 'Common work', 'Requirements', 'Notes', 'Why not',
  'Intro date', 'Intro by', 'Added', 'Added by', 'Last spoken', 'Last said', 'Last by',
  'Reception', 'Sends jobs', 'Route', 'Parked why', 'Stage since', 'Do not call'];   // 31 Dec: new pipeline (who to ask for, how they add contractors, why parked)
var GR_JOB_COLS = ['Job ID', 'Firm ID', 'Firm', 'Job', 'Site', 'Contact', 'Stage', 'Value £', 'Maystone 10% £', 'Logged', 'Logged by',
  'Passed to Ryan', 'Quoted', 'Won', 'Notes'];
var GR_REG_COLS = ['Date', 'Firm ID', 'Firm', 'Contact', 'Who called', 'What happened'];
var GR_LOG = 'Garrard call log';   // every call, check-in and stage move, one row each, never edited (7 Dec)
var GR_LOG_COLS = ['When', 'Firm ID', 'Firm', 'Who', 'What happened', 'What they said', 'Spoke to'];
var GR_HOW = ['Call', 'Email', 'Visit', 'Text', 'Note'];
var GR_STAGES = ['To call', 'Spoke', 'Send details', 'Details sent', 'On their list', 'Not interested',   // old names, still accepted
  'Right person', 'Spoke to them', 'Route confirmed', 'Pack in', 'Approved', 'Working with us', 'Parked'];   // 31 Dec pipeline
var GR_NEW = ['To call', 'Right person', 'Spoke to them', 'Route confirmed', 'Pack in', 'Approved', 'Working with us'];   // in order; Parked sits outside
var GR_OLD = { 'Spoke': 'Spoke to them', 'Send details': 'Route confirmed', 'Details sent': 'Pack in', 'On their list': 'Approved', 'Not interested': 'Parked' };
var GR_REP_OUT = ['No answer', 'Call back', 'Spoke', 'Send details', 'Not interested',   // old outcomes, still accepted
  'Got a name', 'Call back booked', 'Got the route', 'Got a job', 'Not now', 'Not a fit', 'Don\'t call again'];   // 31 Dec
var GR_TRIES = 5;      // tries with no answer before a firm is parked for a while
var GR_REST = 75;      // days a firm rests after GR_TRIES with no answer
function grStage_(s) { s = String(s || 'To call'); return GR_OLD[s] || s; }
function grRank_(s) { var i = GR_NEW.indexOf(grStage_(s)); return i === -1 ? -1 : i; }
function grUp_(o, to) { return grRank_(o.Stage) >= grRank_(to) ? grStage_(o.Stage) : to; }   // never moves a firm backwards
function grAt_(ms, hour) { var d = new Date(ms); d.setHours(hour, 0, 0, 0); return d; }
function grWorkDays_(from, n) { var d = new Date(from); while (n > 0) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) n--; } d.setHours(10, 0, 0, 0); return d; }
var GR_JOB_STAGES = ['New job', 'Passed to Ryan', 'Quoted', 'Won', 'Lost'];
var GR_CUT = 0.10;     // Maystone's share of a job (the 10% deal with Ryan)
var GR_BATCH = 10;     // firms a rep holds at once (the list is small)

function grOn_(u) { return offersOf_(u).some(function (n) { return /garrard/i.test(n); }); }
function grDigits_(v) { var d = String(v || '').replace(/[^\d+]/g, ''); if (/^\+?44/.test(d)) d = '0' + d.replace(/^\+?44/, ''); if (/^[1-9]\d{9}$/.test(d)) d = '0' + d; return d; }
function grMoney_(v) { var n = Number(String(v == null ? '' : v).replace(/[£,\s]/g, '')); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN; }
/** A tab with these headings (adds missing headings at the end; never moves existing columns). */
function grTab_(name, cols, readOnly) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(name);
  if (!sh) { if (readOnly) return null; sh = ss.insertSheet(name); sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold'); sh.setFrozenRows(1); }
  var w = Math.max(1, sh.getLastColumn()), head = sh.getRange(1, 1, 1, w).getValues()[0].map(function (h) { return String(h).trim(); });
  if (!readOnly) cols.forEach(function (c) { if (head.indexOf(c) === -1) { sh.getRange(1, head.length + 1).setValue(c).setFontWeight('bold'); head.push(c); } });
  return { sh: sh, head: head };
}
function grRows_(t, key) {
  if (!t) return [];
  var n = t.sh.getLastRow() - 1; if (n < 1) return [];
  return t.sh.getRange(2, 1, n, t.head.length).getValues().map(function (r, i) { var o = { _row: i + 2 }; t.head.forEach(function (h, c) { o[h] = r[c]; }); return o; })
    .filter(function (o) { return String(o[key] || '').trim(); });
}
function grSet_(t, row, f) { Object.keys(f).forEach(function (k) { var c = t.head.indexOf(k); if (c !== -1) t.sh.getRange(row, c + 1).setValue(f[k]); }); }
function grAppend_(t, obj) { t.sh.appendRow(t.head.map(function (h) { return obj[h] === undefined ? '' : obj[h]; })); }
function grMs_(v) { var x = v ? new Date(v).getTime() : 0; return isNaN(x) ? 0 : x; }
function grFirm_(o, staff) {
  var f = { id: String(o['Firm ID']).trim(), firm: str_(o.Firm, 120), type: str_(o.Type, 60), town: str_(o.Town, 60), phone: grDigits_(o.Phone),
    email: str_(o.Email, 120), website: str_(o.Website, 160), tier: str_(o.Tier, 4), stage: o.Stage || 'To call', tries: Number(o.Tries || 0),
    last: o['Last call'] ? fmt_(o['Last call'], true) : '', due: grMs_(o['Next call']),
    contact: str_(o['Contact name'], 80), role: str_(o['Contact role'], 80), direct: grDigits_(o['Direct line']), cemail: str_(o['Contact email'], 120),
    jobsPm: str_(o['Jobs per month'], 40), work: str_(o['Common work'], 300), needs: str_(o['Requirements'], 300), notes: str_(o.Notes, 800), why: str_(o['Why not'], 300),
    intro: o['Intro date'] ? fmt_(o['Intro date'], true) : '', introBy: str_(o['Intro by'], 80),
    lastCall: grMs_(o['Last call']), spoken: grMs_(o['Last spoken']), said: str_(o['Last said'], 300), by: str_(o['Last by'], 80),
    stage2: grStage_(o.Stage), reception: str_(o.Reception, 120), sends: str_(o['Sends jobs'], 120), route: str_(o.Route, 300), parked: str_(o['Parked why'], 300),
    since: grMs_(o['Stage since']), dnc: String(o['Do not call'] || '') === 'Yes' };
  if (staff) f.rep = cleanEmail_(o.Rep);
  return f;
}
function grJob_(o) {
  var v = grMoney_(o['Value £']);
  return { id: String(o['Job ID']).trim(), firmId: String(o['Firm ID']).trim(), firm: str_(o.Firm, 120), job: str_(o.Job, 300), site: str_(o.Site, 160), contact: str_(o.Contact, 120),
    stage: o.Stage || 'New job', value: isNaN(v) ? 0 : v, cut: Number(o['Maystone 10% £'] || 0), logged: o.Logged ? fmt_(o.Logged, true) : '', by: str_(o['Logged by'], 80),
    passed: o['Passed to Ryan'] ? fmt_(o['Passed to Ryan'], true) : '', quoted: o.Quoted ? fmt_(o.Quoted, true) : '', won: o.Won ? fmt_(o.Won, true) : '', notes: str_(o.Notes, 800) };
}
function grName_(me) { return str_(me.Name || me.Email, 80); }
function grAlert_(title, body) { try { if (typeof pushSend_ === 'function') pushSend_([ADMIN_EMAIL], title, body, (typeof SITE_LOGIN !== 'undefined' ? SITE_LOGIN : '') + '#garrard'); } catch (e) {} }
/** Stamps the intro (date + who called) once, on the firm row AND in the register. Never overwrites an earlier intro. */
function grIntro_(t, o, who, what) {
  if (o['Intro date']) return false;
  var now = new Date(), reg = grTab_(GR_REG, GR_REG_COLS);
  grAppend_(reg, { 'Date': now, 'Firm ID': String(o['Firm ID']).trim(), 'Firm': o.Firm, 'Contact': [o['Contact name'], o['Contact role']].filter(Boolean).join(', '), 'Who called': who, 'What happened': what });
  grSet_(t, o._row, { 'Intro date': now, 'Intro by': who }); o['Intro date'] = now; o['Intro by'] = who;
  return true;
}

/** One line in the call log; a real conversation also updates Last spoken / Last said / Last by on the firm. */
function grLogLine_(t, o, who, what, said, spoke) {
  var now = new Date(), lg = grTab_(GR_LOG, GR_LOG_COLS);
  grAppend_(lg, { 'When': now, 'Firm ID': String(o['Firm ID']).trim(), 'Firm': o.Firm, 'Who': who, 'What happened': what, 'What they said': said || '', 'Spoke to': spoke || '' });
  if (said || spoke) { var f = { 'Last spoken': now, 'Last by': who }; if (said) f['Last said'] = said; grSet_(t, o._row, f); Object.keys(f).forEach(function (k) { o[k] = f[k]; }); }
}
/** The history of one firm, newest first. Reps only for firms they hold. */
function grHistory_(me, staff, q) {
  var t = grTab_(GR_TAB, GR_COLS, true), id = String(q.id || '').trim(), o = grRows_(t, 'Firm ID').filter(function (x) { return String(x['Firm ID']).trim() === id; })[0];
  if (!o) return { ok: false, error: 'That firm isn\'t on the list any more.' };
  if (!staff && cleanEmail_(o.Rep) !== cleanEmail_(me.Email)) return { ok: false, error: 'That firm is someone else\'s.' };
  var lines = grRows_(grTab_(GR_LOG, GR_LOG_COLS, true), 'Firm ID').filter(function (x) { return String(x['Firm ID']).trim() === id; })
    .map(function (x) { return { at: grMs_(x.When), who: str_(x.Who, 80), what: str_(x['What happened'], 120), said: str_(x['What they said'], 500), spoke: str_(x['Spoke to'], 120) }; });
  if (staff) grRows_(grTab_(GR_JOBS, GR_JOB_COLS, true), 'Job ID').filter(function (x) { return String(x['Firm ID']).trim() === id; }).forEach(function (x) {
    [['Passed to Ryan', 'Passed to Ryan: '], ['Quoted', 'Quoted: '], ['Won', 'Won: ']].forEach(function (k) { if (x[k[0]]) lines.push({ at: grMs_(x[k[0]]), who: k[0] === 'Logged' ? str_(x['Logged by'], 80) : '', what: k[1] + str_(x.Job, 100), said: '', spoke: '', job: true }); });
  });
  lines.sort(function (a, b) { return b.at - a.at; });
  return { ok: true, id: id, history: lines.slice(0, 200) };
}
/** Harvey/Fin or the rep holding it: a check-in (call, email, visit, text or a note) without moving the stage. */
function grNote_(me, staff, q) {
  var t = grTab_(GR_TAB, GR_COLS), id = String(q.id || '').trim(), o = grRows_(t, 'Firm ID').filter(function (x) { return String(x['Firm ID']).trim() === id; })[0];
  if (!o) return { ok: false, error: 'That firm isn\'t on the list any more.' };
  if (!staff && cleanEmail_(o.Rep) !== cleanEmail_(me.Email)) return { ok: false, error: 'That firm is someone else\'s.' };
  var how = GR_HOW.indexOf(q.how) !== -1 ? q.how : 'Note', said = str_(q.said, 500), spoke = str_(q.spoke, 120);
  if (!said) return { ok: false, error: 'Write what was said.' };
  grLogLine_(t, o, grName_(me), how === 'Note' ? 'Note' : how + ' (check-in)', said, how === 'Note' ? '' : (spoke || o['Contact name'] || '-'));
  if (q.next) { var n = new Date(q.next); if (!isNaN(n.getTime())) grSet_(t, o._row, { 'Next call': n }); o['Next call'] = n; }
  log_(me.Email, 'Garrard note', id + ' · ' + how);
  return { ok: true, firm: grFirm_(o, staff) };
}

function garrard_(me, a, req, lock) {
  var staff = isStaff_(me);
  if (!staff && !grOn_(me)) return { ok: false, error: 'You\'re not on the Garrard offer.' };
  if (a === 'grFirms') { lock.waitLock(30000); return grFirms_(me, staff); }
  if (a === 'grLog') { lock.waitLock(20000); return grLog_(me, staff, req); }
  if (a === 'grHistory') return grHistory_(me, staff, req);
  if (a === 'grNote') { lock.waitLock(20000); return grNote_(me, staff, req); }
  if (a.indexOf('grs') === 0) return grsRoute_(me, staff, a, req, lock);   // lead scanner (GarrardScan.gs, 13 Dec)
  if (!staff) return { ok: false, error: 'Only the admin can do that.' };
  if (a === 'grAdmin') return grAdmin_();
  if (a === 'grSaveFirm') { lock.waitLock(20000); return grSaveFirm_(me, req); }
  if (a === 'grtList') return grtList_();                                   // tender radar (GarrardTenders.gs)
  if (a === 'grtSave') { lock.waitLock(20000); return grtSaveRow_(me, req); }
  if (a === 'grtWinner') { lock.waitLock(30000); return grtWinner_(me, req); }
  if (!isAdmin_(me)) return { ok: false, error: 'Only Harvey can do that.' };
  if (a === 'grAddFirms') { lock.waitLock(30000); return grAddFirms_(me, req.text); }
  if (a === 'grJob') { lock.waitLock(20000); return grJobAdd_(me, req); }
  if (a === 'grJobSave') { lock.waitLock(20000); return grJobSave_(me, req); }
  return { ok: false, error: 'Unknown action.' };
}

/** A rep's firms (topped up to GR_BATCH from unheld "To call" firms, tier A first). Staff get every firm. */
function grFirms_(me, staff) {
  var t = grTab_(GR_TAB, GR_COLS, true); if (!t) return { ok: true, free: 0, firms: [] };
  var rows = grRows_(t, 'Firm ID');
  if (staff) return { ok: true, free: rows.filter(function (o) { return !cleanEmail_(o.Rep) && (o.Stage || 'To call') === 'To call'; }).length, firms: rows.map(function (o) { return grFirm_(o, true); }) };
  var email = cleanEmail_(me.Email), mine = rows.filter(function (o) { return cleanEmail_(o.Rep) === email; });
  var open = mine.filter(function (o) { return ['Parked', 'Approved', 'Working with us'].indexOf(grStage_(o.Stage)) === -1; }).length;
  var tier = function (o) { return { A: 0, B: 1, C: 2 }[String(o.Tier || '').trim().toUpperCase()]; };
  var free = rows.filter(function (o) { return !cleanEmail_(o.Rep) && (o.Stage || 'To call') === 'To call' && grDigits_(o.Phone) && String(o['Do not call'] || '') !== 'Yes'; })
    .sort(function (x, y) { return (tier(x) === undefined ? 3 : tier(x)) - (tier(y) === undefined ? 3 : tier(y)) || x._row - y._row; });
  if (open < GR_BATCH && free.length) t = grTab_(GR_TAB, GR_COLS);   // writing: make sure all headings exist
  while (open < GR_BATCH && free.length) { var o = free.shift(); grSet_(t, o._row, { 'Rep': email, 'Stage': o.Stage || 'To call' }); o.Rep = email; o.Stage = o.Stage || 'To call'; mine.push(o); open++; }
  return { ok: true, free: free.length, firms: mine.map(function (o) { return grFirm_(o, false); }) };
}

/** A call logged by a rep (or staff). Saves the call-kit answers whatever the outcome.
    31 Dec: every outcome moves the firm itself (reps never pick a stage) and sets the next call, so "Ring next" is always right. */
function grLog_(me, staff, q) {
  var out = String(q.outcome || ''); if (GR_REP_OUT.indexOf(out) === -1) return { ok: false, error: 'Pick what happened.' };
  var t = grTab_(GR_TAB, GR_COLS), id = String(q.id || '').trim(), o = grRows_(t, 'Firm ID').filter(function (x) { return String(x['Firm ID']).trim() === id; })[0];
  if (!o) return { ok: false, error: 'That firm isn\'t on the list any more.' };
  if (!staff && cleanEmail_(o.Rep) !== cleanEmail_(me.Email)) return { ok: false, error: 'That firm is someone else\'s.' };
  if (String(o['Do not call'] || '') === 'Yes' && out !== 'Don\'t call again') return { ok: false, error: 'They asked not to be called again.' };
  var now = new Date(), was = o.Stage || 'To call', tries = Number(o.Tries || 0) + 1, f = { 'Last call': now, 'Tries': tries };
  var ans = { 'Contact name': str_(q.contact, 80), 'Contact role': str_(q.role, 80), 'Direct line': grDigits_(q.direct), 'Contact email': str_(q.cemail, 120).toLowerCase(),
    'Jobs per month': str_(q.jobsPm, 40), 'Common work': str_(q.work, 300), 'Requirements': str_(q.needs, 300),
    'Reception': str_(q.reception, 120), 'Sends jobs': str_(q.sends, 120), 'Route': str_(q.route, 300) };
  Object.keys(ans).forEach(function (k) { if (ans[k]) f[k] = ans[k]; });   // never blank an answer someone already logged
  if (q.notes != null && str_(q.notes, 800) !== str_(o.Notes, 800)) f.Notes = str_(q.notes, 800);
  var said = str_(q.said, 500), when = q.when ? new Date(q.when) : null; if (when && isNaN(when.getTime())) when = null;
  var future = function (msg) { if (!when || when.getTime() < now.getTime() - 60000) return msg; return ''; };
  var need = '';
  if (out === 'No answer') {
    if (tries >= GR_TRIES && grRank_(was) <= 1) { f.Stage = 'Parked'; f['Parked why'] = 'No answer after ' + tries + ' tries'; f['Next call'] = grAt_(now.getTime() + GR_REST * 86400000, 10); }
    else f['Next call'] = when && when.getTime() > now.getTime() ? when : grAt_(now.getTime() + (tries % 2 ? 2 : 1) * 86400000, tries % 2 ? 16 : 10);   // try a different time of day
  }
  if (out === 'Call back' || out === 'Call back booked') { need = future('Pick when to ring them back.'); f['Next call'] = when; if (out === 'Call back booked') f.Stage = grUp_(o, 'Spoke to them'); }
  if (out === 'Got a name') {
    if (!(f['Contact name'] || o['Contact name'])) need = 'Who should you ask for? Put their name in.';
    f.Stage = grUp_(o, 'Right person'); f['Next call'] = when && when.getTime() > now.getTime() ? when : grAt_(now.getTime() + 86400000, 10);
  }
  if (out === 'Spoke') { f.Stage = ['Send details', 'Details sent', 'On their list'].indexOf(o.Stage) === -1 ? 'Spoke' : o.Stage; f['Next call'] = ''; }
  if (out === 'Got the route') {
    if (!(f.Route || o.Route)) need = 'How do they add a contractor? (their form, a portal, or a pack to someone)';
    if (!(f['Contact name'] || o['Contact name'])) need = need || 'Who did you speak to?';
    if (!said) need = need || 'Write a line on what they said, so whoever rings next knows.';
    f.Stage = grUp_(o, 'Route confirmed'); f['Next call'] = when && when.getTime() > now.getTime() ? when : grWorkDays_(now, 2);
  }
  if (out === 'Got a job') {
    if (!said) need = 'What\'s the job? Write what they said.';
    if (!(f['Contact name'] || o['Contact name'])) need = need || 'Who did you speak to?';
    f.Stage = grUp_(o, 'Spoke to them'); f['Next call'] = grWorkDays_(now, 2);
  }
  if (out === 'Not now') { need = future('When should we try them again?'); if (!said) need = need || 'Why not now? One line, so the next call makes sense.'; f.Stage = 'Parked'; f['Parked why'] = 'Not now: ' + said; f['Next call'] = when; }
  if (out === 'Not a fit') { var why0 = str_(q.why, 300) || said; if (!why0) need = 'Why aren\'t they a fit?'; f.Stage = 'Parked'; f['Parked why'] = 'Not a fit: ' + why0; f['Why not'] = why0; f['Next call'] = ''; }
  if (out === 'Don\'t call again') { f.Stage = 'Parked'; f['Parked why'] = 'Asked not to be called again'; f['Do not call'] = 'Yes'; f['Next call'] = ''; }
  if (out === 'Not interested') { var why = str_(q.why, 300); if (!why) return { ok: false, error: 'Say why they weren\'t interested.' }; f.Stage = 'Not interested'; f['Why not'] = why; f['Next call'] = ''; }
  if (out === 'Send details') {
    var name = f['Contact name'] || o['Contact name'], em = f['Contact email'] || o['Contact email'];
    if (!name) return { ok: false, error: 'Get a name: who should Harvey address it to?' };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(em || ''))) return { ok: false, error: 'Add the email Harvey should send Garrard\'s details to.' };
    f.Stage = ['Details sent', 'On their list'].indexOf(o.Stage) === -1 ? 'Send details' : o.Stage; f['Next call'] = '';
  }
  if (need) return { ok: false, error: need };
  if ((out === 'Spoke' || out === 'Send details') && !said) return { ok: false, error: 'Write a line on what they said, so whoever rings next knows.' };
  if (f.Stage && f.Stage !== was) f['Stage since'] = now;
  var talked = ['Spoke', 'Send details', 'Not interested', 'Call back booked', 'Got the route', 'Got a job', 'Not now', 'Not a fit', 'Don\'t call again'].indexOf(out) !== -1;
  if (talked) { f['Last spoken'] = now; if (said) f['Last said'] = said; f['Last by'] = grName_(me); }
  grSet_(t, o._row, f); Object.keys(f).forEach(function (k) { o[k] = f[k]; });
  var whenTxt = f['Next call'] instanceof Date ? ' (next: ' + Utilities.formatDate(f['Next call'], 'Europe/London', 'EEE d MMM, HH:mm') + ')' : '';
  grLogLine_(t, o, grName_(me), out + whenTxt, out === 'Not interested' ? (said || f['Why not']) : said, talked ? (o['Contact name'] || 'someone') : '');
  if (out === 'Send details' && ['Send details', 'Details sent', 'On their list'].indexOf(was) === -1) {   // alert once, when a firm first asks
    var fresh = grIntro_(t, o, grName_(me), 'Interested: send details');
    grAlert_('Garrard: send details', String(o.Firm) + ' wants Garrard\'s details · ' + o['Contact name'] + ' · logged by ' + grName_(me) + (fresh ? '' : ' (intro already on file)'));
  }
  if (out === 'Got the route' && grRank_(was) < grRank_('Route confirmed')) {
    grIntro_(t, o, grName_(me), 'Route confirmed: ' + str_(o.Route, 100));
    grAlert_('Garrard: send Ryan\'s pack', String(o.Firm) + ' · ' + str_(o.Route, 80) + ' · ' + (o['Contact name'] || '') + ' · ' + grName_(me));
  }
  var res = { ok: true };
  if (out === 'Got a job') {   // dated intro first, then a New job for Harvey (never straight to Ryan)
    grIntro_(t, o, grName_(me), 'Job: ' + said.slice(0, 100));
    var jr = grJobAdd_(me, { firmId: id, job: said, site: str_(q.site, 160), contact: o['Contact name'] || '' }, true);
    if (jr && jr.ok) res.job = jr.job;
    grAlert_('Garrard: a job', String(o.Firm) + ' · ' + said.slice(0, 80) + ' · ' + grName_(me));
  }
  log_(me.Email, 'Garrard call', id + ' · ' + out);
  res.firm = grFirm_(o, staff); return res;
}

/** Harvey/Fin: change a firm's stage, holder or details. Stage "Details sent"/"On their list" also stamps the intro if missing. */
function grSaveFirm_(me, q) {
  var t = grTab_(GR_TAB, GR_COLS), id = String(q.id || '').trim(), o = grRows_(t, 'Firm ID').filter(function (x) { return String(x['Firm ID']).trim() === id; })[0];
  if (!o) return { ok: false, error: 'That firm isn\'t on the list any more.' };
  var p = q.firm || {}, f = {};
  if (p.stage != null) { if (GR_STAGES.indexOf(p.stage) === -1) return { ok: false, error: 'Unknown stage.' }; f.Stage = p.stage; }
  if (p.rep != null) f.Rep = cleanEmail_(p.rep);
  var txt = { firm: ['Firm', 120], type: ['Type', 60], town: ['Town', 60], email: ['Email', 120], website: ['Website', 160], tier: ['Tier', 4], contact: ['Contact name', 80], role: ['Contact role', 80],
    cemail: ['Contact email', 120], jobsPm: ['Jobs per month', 40], work: ['Common work', 300], needs: ['Requirements', 300], notes: ['Notes', 800], why: ['Why not', 300],
    reception: ['Reception', 120], sends: ['Sends jobs', 120], route: ['Route', 300], parked: ['Parked why', 300] };
  Object.keys(txt).forEach(function (k) { if (p[k] != null) f[txt[k][0]] = str_(p[k], txt[k][1]); });
  if (p.phone != null) f.Phone = grDigits_(p.phone);
  if (p.direct != null) f['Direct line'] = grDigits_(p.direct);
  if (f.Firm === '') return { ok: false, error: 'The firm needs a name.' };
  if (p.next != null) { var nx = p.next ? new Date(p.next) : ''; if (nx && isNaN(nx.getTime())) return { ok: false, error: 'Pick a date for the next call.' }; f['Next call'] = nx; }
  if (p.dnc != null) f['Do not call'] = p.dnc ? 'Yes' : '';
  var moved = f.Stage && f.Stage !== (o.Stage || 'To call');
  if (moved) f['Stage since'] = new Date();
  grSet_(t, o._row, f); Object.keys(f).forEach(function (k) { o[k] = f[k]; });
  if (moved) grLogLine_(t, o, grName_(me), 'Moved to ' + f.Stage, '', '');
  if (['Send details', 'Details sent', 'On their list', 'Route confirmed', 'Pack in', 'Approved', 'Working with us'].indexOf(o.Stage) !== -1) grIntro_(t, o, String(q.introBy || '').trim() ? str_(q.introBy, 80) : grName_(me), 'Stage set to ' + o.Stage);
  log_(me.Email, 'Garrard firm', id + ' · ' + Object.keys(f).join(', '));
  return { ok: true, firm: grFirm_(o, true) };
}

/** Harvey: paste firms, one per line: Firm, Type, Town, Phone, Email, Website, Tier (tabs or commas; a heading row is skipped).
    Skips firms already on the list (same name or same phone). */
function grAddFirms_(me, text) {
  var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  if (!lines.length) return { ok: false, error: 'Paste at least one firm.' };
  if (lines.length > 300) return { ok: false, error: 'That\'s more than 300 lines. Add them in smaller batches.' };
  var t = grTab_(GR_TAB, GR_COLS), rows = grRows_(t, 'Firm ID'), names = {}, phones = {}, max = 0, added = 0, skipped = [];
  rows.forEach(function (o) { names[String(o.Firm).trim().toLowerCase()] = 1; var p = grDigits_(o.Phone); if (p) phones[p] = 1; var m = String(o['Firm ID']).match(/^G(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  lines.forEach(function (l, i) {
    var c = (l.indexOf('\t') !== -1 ? l.split('\t') : l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map(function (x) { return x.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'); })).map(function (x) { return String(x).trim(); });
    if (i === 0 && /^firm|^name|^company/i.test(c[0])) return;
    var firm = str_(c[0], 120), ph = grDigits_(c[3]);
    if (!firm) return;
    if (names[firm.toLowerCase()] || (ph && phones[ph])) { skipped.push(firm); return; }
    names[firm.toLowerCase()] = 1; if (ph) phones[ph] = 1;
    grAppend_(t, { 'Firm ID': 'G' + (++max), 'Firm': firm, 'Type': str_(c[1], 60), 'Town': str_(c[2], 60), 'Phone': ph, 'Email': str_(c[4], 120), 'Website': str_(c[5], 160), 'Tier': str_(c[6], 4).toUpperCase(), 'Stage': 'To call', 'Tries': 0, 'Added': new Date(), 'Added by': grName_(me) });
    added++;
  });
  log_(me.Email, 'Garrard add firms', added + ' added, ' + skipped.length + ' skipped');
  return { ok: true, added: added, skipped: skipped };
}

/** Harvey: a firm has sent a job. The firm must be introduced first (stamped now if it isn't). Alerts Harvey's phone. */
function grJobAdd_(me, q, quiet) {
  var t = grTab_(GR_TAB, GR_COLS), id = String(q.firmId || '').trim(), o = grRows_(t, 'Firm ID').filter(function (x) { return String(x['Firm ID']).trim() === id; })[0];
  if (!o) return { ok: false, error: 'Pick the firm the job came from.' };
  var job = str_(q.job, 300); if (!job) return { ok: false, error: 'Say what the job is.' };
  grIntro_(t, o, String(q.introBy || '').trim() ? str_(q.introBy, 80) : grName_(me), 'Job logged before an intro was on file');
  var to = GR_NEW.indexOf(grStage_(o.Stage)) !== -1 || grStage_(o.Stage) === 'Parked' ? 'Working with us' : 'On their list';   // they sent a job: they work with us
  if (o.Stage !== to) grSet_(t, o._row, { 'Stage': to, 'Stage since': new Date() });
  var j = grTab_(GR_JOBS, GR_JOB_COLS), max = 0; grRows_(j, 'Job ID').forEach(function (x) { var m = String(x['Job ID']).match(/^J(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  var v = q.value === '' || q.value == null ? 0 : grMoney_(q.value); if (isNaN(v)) return { ok: false, error: 'The value should be a number of pounds.' };
  var row = { 'Job ID': 'J' + (max + 1), 'Firm ID': id, 'Firm': o.Firm, 'Job': job, 'Site': str_(q.site, 160), 'Contact': str_(q.contact, 120), 'Stage': 'New job',
    'Value £': v || '', 'Maystone 10% £': v ? Math.round(v * GR_CUT * 100) / 100 : '', 'Logged': new Date(), 'Logged by': grName_(me), 'Notes': str_(q.notes, 800) };
  grAppend_(j, row);
  grLogLine_(t, o, grName_(me), 'Job in: ' + job.slice(0, 100), '', '');
  if (!quiet) grAlert_('Garrard: new job', String(o.Firm) + ' · ' + job.slice(0, 80));
  log_(me.Email, 'Garrard job', row['Job ID'] + ' · ' + id);
  return { ok: true, job: grJob_(row) };
}

/** Harvey: move a job on (Passed to Ryan / Quoted / Won / Lost), set its value. Maystone's 10% follows the value. */
function grJobSave_(me, q) {
  var j = grTab_(GR_JOBS, GR_JOB_COLS), id = String(q.id || '').trim(), o = grRows_(j, 'Job ID').filter(function (x) { return String(x['Job ID']).trim() === id; })[0];
  if (!o) return { ok: false, error: 'That job isn\'t there any more.' };
  var f = {}, now = new Date();
  if (q.stage != null) {
    if (GR_JOB_STAGES.indexOf(q.stage) === -1) return { ok: false, error: 'Unknown stage.' };
    if (q.stage !== 'New job' && q.stage !== 'Lost') {   // nothing goes to Ryan without a dated intro
      var t = grTab_(GR_TAB, GR_COLS, true), firm = grRows_(t, 'Firm ID').filter(function (x) { return String(x['Firm ID']).trim() === String(o['Firm ID']).trim(); })[0];
      if (!firm || !firm['Intro date']) return { ok: false, error: 'That firm has no intro on file yet. Set its stage first so the intro is dated.' };
    }
    f.Stage = q.stage;
    var stamp = { 'Passed to Ryan': 'Passed to Ryan', 'Quoted': 'Quoted', 'Won': 'Won' }[q.stage];
    if (stamp && !o[stamp]) f[stamp] = now;
    if ((q.stage === 'Quoted' || q.stage === 'Won') && !o['Passed to Ryan']) f['Passed to Ryan'] = now;
  }
  if (q.value != null) { var v = q.value === '' ? 0 : grMoney_(q.value); if (isNaN(v)) return { ok: false, error: 'The value should be a number of pounds.' }; f['Value £'] = v || ''; f['Maystone 10% £'] = v ? Math.round(v * GR_CUT * 100) / 100 : ''; }
  if (q.notes != null) f.Notes = str_(q.notes, 800);
  if (q.site != null) f.Site = str_(q.site, 160);
  if (q.contact != null) f.Contact = str_(q.contact, 120);
  grSet_(j, o._row, f); Object.keys(f).forEach(function (k) { o[k] = f[k]; });
  log_(me.Email, 'Garrard job', id + ' · ' + Object.keys(f).join(', '));
  return { ok: true, job: grJob_(o) };
}

/** Harvey/Fin: the whole pipeline: firms, jobs, the intro register, counts per stage, reps, money. */
function grAdmin_() {
  var firms = grRows_(grTab_(GR_TAB, GR_COLS, true), 'Firm ID'), jobs = grRows_(grTab_(GR_JOBS, GR_JOB_COLS, true), 'Job ID'), reg = grRows_(grTab_(GR_REG, GR_REG_COLS, true), 'Firm ID');
  var names = {}, reps = {}, today = Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd');
  table_('Users').forEach(function (u) { names[cleanEmail_(u.Email)] = u.Name; });
  var stages = {}; GR_STAGES.concat(GR_JOB_STAGES).forEach(function (s) { stages[s] = 0; });
  firms.forEach(function (o) {
    stages[o.Stage || 'To call'] = (stages[o.Stage || 'To call'] || 0) + 1;
    var rep = cleanEmail_(o.Rep); if (!rep) return;
    var r = reps[rep] = reps[rep] || { email: rep, name: names[rep] || rep, firms: 0, today: 0, spoke: 0, details: 0, no: 0 }; r.firms++;
    if (o['Last call'] && Utilities.formatDate(new Date(o['Last call']), 'Europe/London', 'yyyy-MM-dd') === today) r.today++;
    if (o.Stage === 'Spoke') r.spoke++;
    if (['Send details', 'Details sent', 'On their list'].indexOf(o.Stage) !== -1) r.details++;
    if (o.Stage === 'Not interested') r.no++;
  });
  var js = jobs.map(grJob_), money = { won: 0, cut: 0, quoted: 0, open: 0 };
  js.forEach(function (x) { stages[x.stage] = (stages[x.stage] || 0) + 1; if (x.stage === 'Won') { money.won += x.value; money.cut += x.cut; } else if (x.stage === 'Quoted') money.quoted += x.value; if (['New job', 'Passed to Ryan', 'Quoted'].indexOf(x.stage) !== -1) money.open++; });
  Object.keys(money).forEach(function (k) { money[k] = Math.round(money[k] * 100) / 100; });
  return { ok: true, stages: stages, firms: firms.map(function (o) { var f = grFirm_(o, true); f.repName = f.rep ? (names[f.rep] || f.rep) : ''; return f; }), jobs: js.reverse(),
    register: reg.map(function (o) { return { date: fmt_(o.Date, true), firmId: String(o['Firm ID']), firm: str_(o.Firm, 120), contact: str_(o.Contact, 160), who: str_(o['Who called'], 80), what: str_(o['What happened'], 120) }; }).reverse(),
    reps: Object.keys(reps).map(function (k) { return reps[k]; }), money: money, cut: GR_CUT };
}
