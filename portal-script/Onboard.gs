/* ---------------- New-rep onboarding + first-week standard (24 Dec 2026) ----------------
   Harvey's rules (24 Dec):
   - Entered the end-of-session code (pipeline_people.stayed_at) = stayed to the end -> a login is made automatically,
     on the AI Receptionist offer, Contract = "Waiting" (leads stay locked until Harvey sets it to "Signed").
   - First week = 7 days from when their leads unlock (Contract no longer "Waiting"), not from the login: 250 calls AND 50 conversations = passed
     (group chat, next step), 500 calls AND 100 conversations = fast track (first pick of offers). Both numbers are told to the reps.
     Under 250 -> they stay in the trial zone. Still not passed 14 days after that start -> "due to go"; they can appeal by
     emailing Maystone, Harvey decides. Nothing here removes anyone or messages anyone: it only makes the login and flags.
   Calls = 'call logged' (trades call lists) + 'AI receptionist' (one per call outcome) lines in the Log.
   Runs every 10 minutes: installOnboard() once from the editor. onbRun() can be run by hand any time; onbTest() is read-only. */
var ONB_STANDARD = 250, ONB_FAST = 500, ONB_FAST_CONVOS = 100, ONB_BEAT = 353,   // 353 = the real best 7 days so far (30 Nov 2026)
     ONB_WEEK_DAYS = 7, ONB_TRIAL_DAYS = 14, ONB_OFFER = 'AI Receptionist';
var ONB_CALL_ACTS = ['call logged', 'AI receptionist'];

function onbPeople_(q) { return pipeGet_('pipeline_people?select=id,name,email,phone,stage,status,flag,stayed_at,login_at,created_at&' + q + '&limit=500'); }
function onbPatch_(id, patch) { return sbFetch_('PATCH', 'pipeline_people?id=eq.' + id, patch, { Prefer: 'return=minimal' }); }

/** Week stats per email since each person's own start time, in one read of the Log:
    calls, convos (reached a real person: anything but no answer / voicemail / busy / dead / wrong number), demos,
    and the "check" reasons Harvey sees (never shown to the rep). */
var ONB_CONVOS = 50;   // conversations needed to pass, on top of the 250 calls (24 Dec, was 30)
var ONB_NA = /no answer|voicemail|busy|not in service|wrong number|dead|unobtainable/i;
function onbStats_(since) {
  var out = {}, emails = Object.keys(since); if (!emails.length) return out;
  emails.forEach(function (e) { out[e] = { calls: 0, convos: 0, demos: 0, fast: 0, night: 0, repeat: 0, last: 0, seen: {}, check: [] }; });
  var lg = sheet_('Log'), last = lg.getLastRow(), from = Math.max(2, last - 20000), tz = 'Europe/London';
  var rows = last >= 2 ? lg.getRange(from, 1, last - from + 1, 4).getValues() : [];
  rows.forEach(function (r) {
    var who = cleanEmail_(r[1]); if (!(who in since)) return;
    var act = String(r[2]), det = String(r[3] || ''), t = r[0] instanceof Date ? r[0] : new Date(r[0]);
    if (isNaN(t.getTime()) || t.getTime() < since[who]) return;
    var s = out[who];
    if (act === 'preview booked') { s.demos++; return; }
    if (ONB_CALL_ACTS.indexOf(act) === -1) return;
    var parts = det.split(' · '), lead = String(parts[0] || '').trim(), res = parts.slice(1).join(' · ');
    s.calls++;
    if (!ONB_NA.test(res)) s.convos++;
    if (/demo booked/i.test(res)) s.demos++;
    var ms = t.getTime(); if (s.last && ms - s.last < 15000) s.fast++; s.last = ms;          // logged within 15s of the last one
    var h = Number(Utilities.formatDate(t, tz, 'H')) + Number(Utilities.formatDate(t, tz, 'm')) / 60;
    if (h < 8 || h > 20.5) s.night++;                                                          // businesses are shut
    if (lead) { if (s.seen[lead] && ms - s.seen[lead] < 10 * 60000) s.repeat++; s.seen[lead] = ms; }   // same lead again within 10 mins
  });
  emails.forEach(function (e) {
    var s = out[e], c = s.calls;
    if (c >= 40 && s.fast / c >= 0.25) s.check.push(s.fast + ' calls logged within 15 seconds of the last');
    if (c >= 10 && s.night / c >= 0.1) s.check.push(s.night + ' calls logged at night (before 8am / after 8:30pm)');
    if (c >= 100 && s.convos / c < 0.05) s.check.push('only ' + s.convos + ' of ' + c + ' calls reached someone');
    if (s.repeat >= 5) s.check.push(s.repeat + ' times the same lead logged again within 10 minutes');
    delete s.seen; delete s.last;
  });
  return out;
}
/** Old name kept for Pipeline.gs: calls only. */
function onbCalls_(since) { var st = onbStats_(since), o = {}; Object.keys(st).forEach(function (e) { o[e] = st[e]; }); return o; }

/** 1) Logins for everyone who stayed to the end and hasn't got one. Returns what it did. */
function onbMakeLogins_() {
  var done = [], admin = findUser_(ADMIN_EMAIL) || { Email: ADMIN_EMAIL, Role: 'Admin' };
  onbPeople_('stayed_at=not.is.null&login_at=is.null&status=eq.active').forEach(function (p) {
    var email = cleanEmail_(p.email); if (!email) return;
    var now = new Date().toISOString();
    if (findUser_(email)) { onbPatch_(p.id, { login_at: now }); pipeEvent_(p.id, 'login', { by: 'system', note: 'already had a login' }); done.push(email + ' (had one)'); return; }
    var r = adminSaveUser_(admin, { email: email, name: String(p.name || '').trim() || email.split('@')[0], role: 'Rep', status: 'Active', partner: ONB_OFFER,
      phone: p.phone || '', notes: 'Auto login: stayed to the end of the webinar ' + Utilities.formatDate(new Date(), 'Europe/London', 'd MMM yyyy') }, true);
    if (r && r.ok === false) { log_('system', 'auto login failed', email + ': ' + r.error); return; }
    try { offersSave_(admin, email, [ONB_OFFER]); } catch (e) { log_('system', 'auto login offers', email + ': ' + e.message); }
    try { userColSet_(email, 'Contract', 'Waiting'); } catch (e) { log_('system', 'auto login contract', email + ': ' + e.message); }
    onbPatch_(p.id, { login_at: now, stage: 'onboarded', flag: null });
    pipeEvent_(p.id, 'login', { by: 'system', offer: ONB_OFFER });
    log_('system', 'auto login', email + ' · ' + ONB_OFFER);
    done.push(email);
  });
  return done;
}

/** When someone's first week starts: the moment their leads unlock. Kept in the Users column "Week start"
    (written the first time we see their Contract is no longer "Waiting"). null = still waiting on the contract. */
function onbStart_(u, loginAt, write) {
  if (!u || /^waiting$/i.test(String(u.Contract || '').trim())) return null;
  var w = u['Week start'], t = w ? new Date(w).getTime() : NaN;
  if (!isNaN(t)) return t;
  if (!String(u.Contract || '').trim()) return new Date(loginAt).getTime();   // had a login before contracts were tracked
  if (write) { var now = new Date(); userColSet_(u.Email, 'Week start', now); return now.getTime(); }
  return Date.now();
}
/** { email: start ms } for pipeline people with a login; people still waiting on the contract are left out. */
function onbStarts_(people, write) {
  var users = {}, out = {};
  table_('Users').forEach(function (u) { users[cleanEmail_(u.Email)] = u; });
  people.forEach(function (p) { var e = cleanEmail_(p.email); if (!e || !p.login_at) return; var t = onbStart_(users[e], p.login_at, write); if (t) out[e] = t; });
  return out;
}
/** For the Pipeline tab: first-week stats + start per person ({ waiting: true } until the contract is signed). */
function onbWeek1_(people) {
  var starts = onbStarts_(people, false), st = onbStats_(starts), out = {};
  people.forEach(function (p) { var e = cleanEmail_(p.email); if (!e || !p.login_at) return; if (starts[e]) { out[e] = st[e]; out[e].start = starts[e]; } else out[e] = { waiting: true, calls: 0, convos: 0, demos: 0, check: [] }; });
  return out;
}
function onbBeat_() { return Math.max(ONB_BEAT, Number(PropertiesService.getScriptProperties().getProperty('ONB_BEAT')) || 0); }

/** 2) First-week standard for everyone with a login from the pipeline. */
function onbWeekOne_() {
  var people = onbPeople_('login_at=not.is.null&status=eq.active&stage=in.(onboarded,trial)'), since = onbStarts_(people, true), by = {}, out = [];
  people.forEach(function (p) { var e = cleanEmail_(p.email); if (e && since[e]) by[e] = p; });
  var st = onbStats_(since), now = Date.now(), DAY = 86400000;
  Object.keys(by).forEach(function (e) {
    var p = by[e], x = st[e] || { calls: 0, convos: 0, check: [] }, n = x.calls, days = (now - since[e]) / DAY, patch = {};
    if (p.stage === 'onboarded' && n > 0) patch.stage = 'trial';                      // first call: in the trial zone
    var flag = p.flag;
    var inWeek = days <= ONB_WEEK_DAYS;
    if (flag === 'stuck') flag = null;                                                 // the hourly "stuck" flag isn't a first-week result
    if (inWeek && n >= ONB_FAST && x.convos >= ONB_FAST_CONVOS) flag = 'fast_track';
    else if (inWeek && n >= ONB_STANDARD && x.convos >= ONB_CONVOS && flag !== 'fast_track') flag = 'passed_week1';   // counts the moment they hit it
    else if (flag !== 'passed_week1' && flag !== 'fast_track') flag = days >= ONB_TRIAL_DAYS ? 'due_to_go' : days >= ONB_WEEK_DAYS ? 'missed_week1' : null;
    if (inWeek && !x.check.length && n > onbBeat_()) PropertiesService.getScriptProperties().setProperty('ONB_BEAT', String(n));   // a new score to beat
    if (flag !== p.flag && !(flag === null && p.flag === 'stuck')) { patch.flag = flag; pipeEvent_(p.id, flag || 'week1_cleared', { calls: n, convos: x.convos, days: Math.floor(days), check: x.check }); }
    if (Object.keys(patch).length) onbPatch_(p.id, patch);
    out.push(e + ': ' + n + ' calls, ' + x.convos + ' convos, day ' + Math.floor(days) + (flag ? ' · ' + flag : ''));
  });
  return out;
}

function onbRun() {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return;
  try { var a = onbMakeLogins_(), b = onbWeekOne_(); Logger.log('logins: ' + (a.join(', ') || 'none') + '\nweek one: ' + (b.join(' | ') || 'nobody')); }
  catch (e) { log_('system', 'onboarding run failed', String(e && e.message || e).slice(0, 200)); }
  finally { lock.releaseLock(); }
}

/** Editor, once: run onbRun every 10 minutes. */
function installOnboard() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'onbRun') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onbRun').timeBased().everyMinutes(10).create();
  Logger.log('onbRun every 10 minutes');
}

/** Every active rep's last 7 days, for the Pipeline tab's "Checks" box (anything that looks off). Staff only, never shown to reps. */
function onbChecks_() {
  var since = {}, names = {}, wk = Date.now() - 7 * 86400000;
  table_('Users').forEach(function (u) { var e = cleanEmail_(u.Email); if (e && String(u.Status) === 'Active' && !/admin|manager/i.test(String(u.Role))) { since[e] = wk; names[e] = String(u.Name || e); } });
  var st = onbStats_(since), out = [];
  Object.keys(st).forEach(function (e) { var x = st[e]; if (x.calls || x.check.length) out.push({ email: e, name: names[e], calls: x.calls, convos: x.convos, demos: x.demos, check: x.check }); });
  return out.sort(function (a, b) { return b.check.length - a.check.length || b.calls - a.calls; });
}

/* ---------- the team board (24 Dec) ----------
   onbBoard: a rep in their first week(s) gets ONLY their own progress. Everyone who has passed, the reps who were already in,
   and staff get the whole board: this week's calls (Monday to Sunday), new starters marked. First name + initial, no contact
   details, and never the "check" reasons. Router line in Code.gs, before the isStaff_ check:
     if (a === 'onbBoard') return json_(onbBoard_(me));   // Onboard.gs */
function onbBoard_(me) {
  var cache = CacheService.getScriptCache(), key = 'onb:board2', raw = cache.get(key), d = raw ? JSON.parse(raw) : null, email = cleanEmail_(me.Email);
  if (!d) {
    var tz = 'Europe/London', now = new Date(), dow = Number(Utilities.formatDate(now, tz, 'u')), wk = new Date(now.getTime() - (dow - 1) * 86400000);
    var mid = wk.getTime() - (Number(Utilities.formatDate(wk, tz, 'H')) * 3600 + Number(Utilities.formatDate(wk, tz, 'm')) * 60 + Number(Utilities.formatDate(wk, tz, 's'))) * 1000;
    var ppl = onbPeople_('login_at=not.is.null&status=eq.active'), starts = onbStarts_(ppl, false), first = onbStats_(starts), since = {}, users = {}, fresh = {};
    ppl.forEach(function (p) { var e = cleanEmail_(p.email); if (e && ['onboarded', 'trial'].indexOf(p.stage) !== -1 && p.flag !== 'passed_week1' && p.flag !== 'fast_track') fresh[e] = p.flag || ''; });
    table_('Users').forEach(function (u) { var e = cleanEmail_(u.Email); if (e && String(u.Status) === 'Active' && !/partner/i.test(String(u.Role))) { since[e] = mid; users[e] = u; } });
    var st = onbStats_(since), rows = [], news = {};
    Object.keys(users).forEach(function (e) {
      var x = st[e], u = users[e], nm = String(u.Name || e).trim().split(/\s+/), isNew = e in fresh;
      if (isNew) { var f = first[e] || { calls: 0, convos: 0, demos: 0 };
        news[e] = { waiting: !starts[e], calls: f.calls, convos: f.convos, demos: f.demos, day: starts[e] ? Math.floor((now.getTime() - starts[e]) / 86400000) + 1 : 0, flag: fresh[e] }; }
      if (/admin|manager/i.test(String(u.Role)) && !x.calls) return;                    // staff only show when they've been on the phone
      if (isNew && !starts[e]) return;                                                  // can't ring anyone yet
      rows.push({ e: e, name: nm[0] + (nm.length > 1 ? ' ' + nm[nm.length - 1].charAt(0) + '.' : ''), calls: x.calls, convos: x.convos, demos: x.demos, isNew: isNew, first: isNew ? { calls: news[e].calls, convos: news[e].convos, day: news[e].day } : null });
    });
    rows.sort(function (a, b) { return b.calls - a.calls || b.convos - a.convos; });
    d = { rows: rows, news: news, beat: onbBeat_() };
    try { cache.put(key, JSON.stringify(d), 60); } catch (e) {}
  }
  var bars = { pass: [ONB_STANDARD, ONB_CONVOS], fast: [ONB_FAST, ONB_FAST_CONVOS], beat: d.beat };
  if (d.news[email] && !isStaff_(me)) return { ok: true, mode: 'new', me: d.news[email], bars: bars };
  return { ok: true, mode: 'team', bars: bars, rows: d.rows.map(function (r) { return { name: r.name, calls: r.calls, convos: r.convos, demos: r.demos, isNew: r.isNew, first: r.first, me: r.e === email }; }) };
}

/** Leads stay locked for a new rep until Harvey sets their Users "Contract" cell to Signed. Blank = an older rep = never locked. */
function onbLeadsLocked_(me) { return /^waiting$/i.test(String((findUser_(me.Email) || {}).Contract || '').trim()); }

/** Editor, read-only: who would get a login and where everyone is on week one. Changes nothing. */
function onbTest() {
  var waiting = onbPeople_('stayed_at=not.is.null&login_at=is.null&status=eq.active').map(function (p) { return p.email + (findUser_(p.email) ? ' (has a login)' : ''); });
  var since = onbStarts_(onbPeople_('login_at=not.is.null&status=eq.active'), false);
  var c = onbStats_(since);
  Logger.log('would make logins for: ' + (waiting.join(', ') || 'nobody') + '\nweek one: ' + (Object.keys(c).map(function (e) { return e + ' ' + JSON.stringify(c[e]); }).join(' | ') || 'nobody'));
}
