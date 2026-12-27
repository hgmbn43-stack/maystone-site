/* ---------------- One list of people (27 Dec 2026) ----------------
   Harvey: "in team tree we got jordan but then i look on the pipeline and jordans not there ... make it so everythings connected".
   The logins (Users sheet) are the master list. Every 10 minutes, and straight after a login is added:
   - an Active login (Rep, Top Rep, Coach, Team Lead; not Admin, Manager or partner logins) with no Pipeline row gets one.
     Stage by what they've done (Harvey, 27 Dec): Coach -> coach, Team Lead -> team_leader, Top Rep -> pro,
     a sale logged (not refunded) -> first_sale, everyone else -> trial. These rows have no login_at, so the
     first-week 250/50 check (Onboard.gs) never measures them: no missed / due-to-go flags for people already in.
   - a login marked Left -> their Pipeline row goes to Left too (never the other way round).
   - a Pipeline row with no name gets the login's name.
   New logins from the new portal's Add a login with "Start them on the trial" ticked (psTrial): Contract = Waiting
   (leads locked until Harvey marks them signed), Pipeline row at Onboarded with login_at = now, so the first week
   counts from when he unlocks them, same as people who come through the live session.
   Never deletes, never messages anyone. Editor: psDry (reads only), psRunNow, installPeopleSync, removePeopleSync. */
var PS_ROLES = { 'Rep': 1, 'Top Rep': 1, 'Coach': 1, 'Team Lead': 1 };
var PS_STAGE_BY_ROLE = { 'Coach': 'coach', 'Team Lead': 'team_leader', 'Top Rep': 'pro' };

function ps_(me, a, req) {
  if (!isStaff_(me)) return { ok: false, error: 'Staff only.' };
  try {
    if (a === 'psTrial') return psTrial_(me, req);
    if (a === 'psSync') return { ok: true, did: psSync_(false) };
  } catch (e) { return { ok: false, error: 'People sync problem: ' + String(e && e.message || e).slice(0, 160) }; }
  return { ok: false, error: 'Unknown action.' };
}

function psPipe_() {
  var r = sbFetch_('GET', 'pipeline_people?select=id,name,email,phone,stage,status,login_at&limit=5000');
  if (r.code !== 200 || !Array.isArray(r.json)) throw new Error('pipeline read ' + r.code);
  var by = {}; r.json.forEach(function (p) { var e = cleanEmail_(p.email); if (e && !by[e]) by[e] = p; });
  return by;
}
function psSales_() {
  var n = {}; table_('Sales').forEach(function (s) { var e = cleanEmail_(s['Rep email']); if (e && !/refund/i.test(String(s.Status || ''))) n[e] = (n[e] || 0) + 1; });
  return n;
}
function psStage_(u, sales) {
  return PS_STAGE_BY_ROLE[u.Role] || (sales[cleanEmail_(u.Email)] ? 'first_sale' : 'trial');
}

/** The sync. dry = only say what it would do. */
function psSync_(dry) {
  var busy = CacheService.getScriptCache();
  if (!dry) { if (busy.get('ps_busy')) return ['busy']; busy.put('ps_busy', '1', 300); }   // not the script lock: portal saves wait on that
  var did = [];
  try {
    var pipe = psPipe_(), sales = psSales_(), add = [];
    table_('Users').forEach(function (u) {
      var e = cleanEmail_(u.Email); if (!e) return;
      var st = String(u.Status || '').trim(), p = pipe[e], name = String(u.Name || '').trim();
      if (p && /^left$/i.test(st) && p.status === 'active') {
        did.push(e + ': login left -> Left on the pipeline');
        if (!dry) { sbFetch_('PATCH', 'pipeline_people?id=eq.' + p.id, { status: 'left' }, { Prefer: 'return=minimal' }); pipeEvent_(p.id, 'left', { by: 'system', note: 'login marked Left' }); }
        return;
      }
      if (p && !String(p.name || '').trim() && name) {
        did.push(e + ': name filled in');
        if (!dry) sbFetch_('PATCH', 'pipeline_people?id=eq.' + p.id, { name: name }, { Prefer: 'return=minimal' });
      }
      if (p && st === 'Active' && !String(u.Phone || '').trim() && isMobile_(p.phone)) {   // 27 Dec: their mobile off the application, so the receptionist Demo button works straight away
        did.push(e + ': mobile filled in from their application');
        if (!dry) setUserField_(e, 'Phone', String(p.phone).replace(/[\s\-().]/g, ''));
      }
      if (p || st !== 'Active' || !PS_ROLES[u.Role]) return;
      var stage = /^waiting$/i.test(String(u.Contract || '').trim()) ? 'onboarded' : psStage_(u, sales);
      add.push({ e: e, u: u, stage: stage });
      did.push(e + ': added to the pipeline at ' + stage);
    });
    if (!dry && add.length) {
      var rows = add.map(function (x) {
        var waiting = x.stage === 'onboarded';
        return { name: String(x.u.Name || '').trim() || x.e.split('@')[0], email: x.e, phone: String(x.u.Phone || '').trim() || null,
          stage: x.stage, status: 'active', source: waiting ? 'portal login' : 'already in the team',
          login_at: waiting ? new Date().toISOString() : null,
          notes: waiting ? 'Added from the logins: contract waiting.' : 'Already in the team when the pipeline was joined up to the logins (27 Dec 2026). Not measured on the first-week 250.' };
      });
      var r = sbFetch_('POST', 'pipeline_people', rows, { Prefer: 'return=representation' });
      if (r.code >= 300) throw new Error('pipeline add ' + r.code + ' ' + String(r.text || '').slice(0, 160));
      (r.json || []).forEach(function (p) { pipeEvent_(p.id, 'added', { by: 'system', from: 'logins', stage: p.stage }); });
    }
    if (!dry && did.length) log_('system', 'people sync', did.join(' | ').slice(0, 290));
  } finally { if (!dry) busy.remove('ps_busy'); }
  return did;
}

/** Add a login, "Start them on the trial" (new portal). trial true: Contract Waiting + Pipeline at Onboarded, counted from unlock.
    trial false: just make sure they're on the pipeline (by what they've done, not measured). */
function psTrial_(me, req) {
  var e = cleanEmail_(req.email), u = findUser_(e);
  if (!u) return { ok: false, error: 'No login with that email.' };
  if (!PS_ROLES[u.Role]) return { ok: true, skipped: 'not a rep login' };
  var pipe = psPipe_(), p = pipe[e], now = new Date().toISOString();
  if (req.trial) {
    userColSet_(e, 'Contract', 'Waiting');
    if (p) {
      sbFetch_('PATCH', 'pipeline_people?id=eq.' + p.id, { stage: 'onboarded', status: 'active', login_at: p.login_at || now, flag: null }, { Prefer: 'return=minimal' });
      pipeEvent_(p.id, 'login', { by: pipeWho_(me), trial: true });
    } else {
      var r = sbFetch_('POST', 'pipeline_people', [{ name: String(u.Name || '').trim() || e.split('@')[0], email: e, phone: String(u.Phone || '').trim() || null,
        stage: 'onboarded', status: 'active', source: 'portal login', login_at: now, notes: 'Added by ' + pipeWho_(me) + ' on the trial.' }], { Prefer: 'return=representation' });
      if (r.code >= 300) return { ok: false, error: 'Could not add them to the pipeline (' + r.code + ').' };
      (r.json || []).forEach(function (x) { pipeEvent_(x.id, 'login', { by: pipeWho_(me), trial: true }); });
    }
    log_(me.Email, 'trial start', e + ' · contract waiting');
    return { ok: true, trial: true };
  }
  return { ok: true, did: psSync_(false) };
}

function psDry() { Logger.log(psSync_(true).join('\n') || 'nothing to do'); }
function psRunNow() { Logger.log(psSync_(false).join('\n') || 'nothing to do'); }
function psTimer() { try { psSync_(false); } catch (e) { log_('system', 'people sync failed', String(e && e.message || e).slice(0, 200)); } }
function installPeopleSync() { removePeopleSync(); ScriptApp.newTrigger('psTimer').timeBased().everyMinutes(10).create(); Logger.log('people sync every 10 minutes'); }
function removePeopleSync() { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'psTimer') ScriptApp.deleteTrigger(t); }); }
