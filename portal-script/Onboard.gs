/* ---------------- New-rep onboarding + first-week standard (24 Dec 2026) ----------------
   Harvey's rules (24 Dec):
   - Entered the end-of-session code (pipeline_people.stayed_at) = stayed to the end -> a login is made automatically,
     on the AI Receptionist offer, Contract = "Waiting" (leads stay locked until Harvey sets it to "Signed").
   - First week (7 days from the login): 250+ calls = passed -> ready for the next step (group chat, better offers, new contract).
     Under 250 -> they stay in the trial zone. Still not passed 14 days after the login -> "due to go"; they can appeal by
     emailing Maystone, Harvey decides. Nothing here removes anyone or messages anyone: it only makes the login and flags.
   Calls = 'call logged' (trades call lists) + 'AI receptionist' (one per call outcome) lines in the Log.
   Runs every 10 minutes: installOnboard() once from the editor. onbRun() can be run by hand any time; onbTest() is read-only. */
var ONB_STANDARD = 250, ONB_WEEK_DAYS = 7, ONB_TRIAL_DAYS = 14, ONB_OFFER = 'AI Receptionist';
var ONB_CALL_ACTS = ['call logged', 'AI receptionist'];

function onbPeople_(q) { return pipeGet_('pipeline_people?select=id,name,email,phone,stage,status,flag,stayed_at,login_at,created_at&' + q + '&limit=500'); }
function onbPatch_(id, patch) { return sbFetch_('PATCH', 'pipeline_people?id=eq.' + id, patch, { Prefer: 'return=minimal' }); }

/** Calls per email since each person's own start time, in one read of the Log. */
function onbCalls_(since) {
  var out = {}, emails = Object.keys(since); if (!emails.length) return out;
  emails.forEach(function (e) { out[e] = 0; });
  var lg = sheet_('Log'), last = lg.getLastRow(), from = Math.max(2, last - 20000);
  var rows = last >= 2 ? lg.getRange(from, 1, last - from + 1, 3).getValues() : [];
  rows.forEach(function (r) {
    var who = cleanEmail_(r[1]); if (!(who in since)) return;
    if (ONB_CALL_ACTS.indexOf(String(r[2])) === -1) return;
    var t = r[0] instanceof Date ? r[0] : new Date(r[0]); if (isNaN(t.getTime()) || t.getTime() < since[who]) return;
    out[who]++;
  });
  return out;
}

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

/** 2) First-week standard for everyone with a login from the pipeline. */
function onbWeekOne_() {
  var people = onbPeople_('login_at=not.is.null&status=eq.active&stage=in.(onboarded,trial)'), since = {}, by = {}, out = [];
  people.forEach(function (p) { var e = cleanEmail_(p.email); if (e) { since[e] = new Date(p.login_at).getTime(); by[e] = p; } });
  var calls = onbCalls_(since), now = Date.now(), DAY = 86400000;
  Object.keys(by).forEach(function (e) {
    var p = by[e], n = calls[e] || 0, days = (now - since[e]) / DAY, patch = {};
    if (p.stage === 'onboarded' && n > 0) patch.stage = 'trial';                      // first call: in the trial zone
    var flag = p.flag;
    if (n >= ONB_STANDARD && days <= ONB_WEEK_DAYS + 0.5) flag = 'passed_week1';      // hit 250 inside the first week
    else if (flag !== 'passed_week1') {
      if (days >= ONB_TRIAL_DAYS) flag = 'due_to_go';                                  // 2 weeks, never hit it
      else if (days >= ONB_WEEK_DAYS) flag = 'missed_week1';                           // week over, under 250
      else flag = null;
    }
    if (flag !== p.flag) { patch.flag = flag; pipeEvent_(p.id, flag || 'week1_cleared', { calls: n, days: Math.floor(days) }); }
    if (Object.keys(patch).length) onbPatch_(p.id, patch);
    out.push(e + ': ' + n + ' calls, day ' + Math.floor(days) + (flag ? ' · ' + flag : ''));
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

/** Leads stay locked for a new rep until Harvey sets their Users "Contract" cell to Signed. Blank = an older rep = never locked. */
function onbLeadsLocked_(me) { return /^waiting$/i.test(String((findUser_(me.Email) || {}).Contract || '').trim()); }

/** Editor, read-only: who would get a login and where everyone is on week one. Changes nothing. */
function onbTest() {
  var waiting = onbPeople_('stayed_at=not.is.null&login_at=is.null&status=eq.active').map(function (p) { return p.email + (findUser_(p.email) ? ' (has a login)' : ''); });
  var people = onbPeople_('login_at=not.is.null&status=eq.active'), since = {};
  people.forEach(function (p) { if (p.email) since[cleanEmail_(p.email)] = new Date(p.login_at).getTime(); });
  var c = onbCalls_(since);
  Logger.log('would make logins for: ' + (waiting.join(', ') || 'nobody') + '\nweek one: ' + (Object.keys(c).map(function (e) { return e + ' ' + c[e]; }).join(' | ') || 'nobody'));
}
