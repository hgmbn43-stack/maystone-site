/* ---------------- Recruitment pipeline (18 Dec 2026) ----------------
   Reads the live pipeline from the database (tables pipeline_people / pipeline_events / view pipeline_stats in maystone-db,
   filled by the apply form + the pipeline-hook edge function). Staff only (Harvey + managers). Uses the portal's own
   database key (sbFetch_ in Supabase.gs), so nothing new to paste.
   Router line for Code.gs (before the isStaff_ check, next to the gr/rc ones):
     if (a.indexOf('pipe') === 0) return json_(pipe_(me, a, req));   // Pipeline.gs
   Actions: pipeList (everything for the board), pipeMove (move someone a stage / mark left), pipeNudge (stamp a nudge),
            pipeNote (save notes), pipeLinkSave (name a tracked link), pipeTask (onboarding task done). Reps never reach any of this. Nothing here sends a message: WhatsApp opens on Harvey's phone. */
var PIPE_STAGES = ['applied', 'booked', 'attended', 'onboarded', 'trial', 'first_sale', 'pro', 'coach', 'team_leader', 'partner'];
var PIPE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pipe_(me, a, req) {
  if (!isStaff_(me)) return { ok: false, error: 'Only Harvey and managers can see the pipeline.' };
  try {
    if (a === 'pipeList') return pipeList_();
    if (a === 'pipeMove') return pipeMove_(me, req);
    if (a === 'pipeNudge') return pipeNudge_(me, req);
    if (a === 'pipeNote') return pipeNote_(me, req);
    if (a === 'pipeLinkSave') return pipeLinkSave_(me, req);
    if (a === 'pipeTask') return pipeTask_(me, req);
  } catch (e) { return { ok: false, error: 'Pipeline problem: ' + String(e && e.message || e).slice(0, 160) }; }
  return { ok: false, error: 'Unknown action.' };
}

function pipeGet_(path) {
  var r = sbFetch_('GET', path);
  if (r.code !== 200 || !Array.isArray(r.json)) throw new Error(path.split('?')[0] + ' ' + r.code + ' ' + String(r.text || '').slice(0, 120));
  return r.json;
}

function pipeList_() {
  var people = pipeGet_('pipeline_people?select=id,name,phone,email,town,area,stage,stage_at,status,source,campaign,ad,whatsapp_optin,checkin_pref,booking_at,first_sale_at,last_nudged_at,flag,notes,created_at,link_code,answers,task_done_at' +
    '&status=in.(active,dormant)&order=created_at.desc&limit=2000');
  var events = pipeGet_('pipeline_events?select=pipeline_id,type,from_stage,to_stage,source,details,at&order=at.desc&limit=400');
  var stats = pipeGet_('pipeline_stats?select=stage,status,source,ad,furthest_step,first_sale_at,days_to_first_sale_or_now&limit=10000');
  var links = [], clicks = [];
  try { links = pipeGet_('pipeline_links?select=code,platform,label,made_by,created_at&order=created_at.desc&limit=500');
        clicks = pipeGet_('pipeline_link_stats?select=code,clicks,clicks_7d,applied,sold&limit=1000'); } catch (e) {}   // tracked links (18 Dec): never break the board
  var funnel = []; try { funnel = pipeGet_('pipeline_funnel?select=step,visits,visits_7d'); } catch (e) {}   // application drop-off
  return { ok: true, people: people, events: events, stats: stats, links: links, clicks: clicks, funnel: funnel, stages: PIPE_STAGES, at: new Date().toISOString() };
}

function pipeWho_(me) { return String(me.Name || me.Email || 'staff').split(' ')[0]; }

function pipeEvent_(id, type, details) {
  sbFetch_('POST', 'pipeline_events', [{ pipeline_id: id, type: type, source: 'portal', details: details || {} }], { Prefer: 'return=minimal' });
}

function pipeMove_(me, req) {
  var id = String(req.id || ''), stage = String(req.stage || '');
  if (!PIPE_UUID.test(id)) return { ok: false, error: 'Who?' };
  var patch;
  if (stage === 'left') patch = { status: 'left' };
  else if (PIPE_STAGES.indexOf(stage) !== -1) patch = { stage: stage, status: 'active', flag: null };
  else return { ok: false, error: 'Unknown stage.' };
  var r = sbFetch_('PATCH', 'pipeline_people?id=eq.' + id, patch, { Prefer: 'return=minimal' });
  if (r.code >= 300) return { ok: false, error: 'Could not save (' + r.code + ').' };
  pipeEvent_(id, stage === 'left' ? 'left' : 'moved', { by: pipeWho_(me), to: stage });
  return { ok: true };
}

function pipeNudge_(me, req) {
  var id = String(req.id || '');
  if (!PIPE_UUID.test(id)) return { ok: false, error: 'Who?' };
  var r = sbFetch_('PATCH', 'pipeline_people?id=eq.' + id, { last_nudged_at: new Date().toISOString() }, { Prefer: 'return=minimal' });
  if (r.code >= 300) return { ok: false, error: 'Could not save (' + r.code + ').' };
  pipeEvent_(id, 'nudge', { by: pipeWho_(me) });
  return { ok: true };
}

function pipeNote_(me, req) {
  var id = String(req.id || '');
  if (!PIPE_UUID.test(id)) return { ok: false, error: 'Who?' };
  var r = sbFetch_('PATCH', 'pipeline_people?id=eq.' + id, { notes: String(req.notes || '').slice(0, 2000) || null }, { Prefer: 'return=minimal' });
  if (r.code >= 300) return { ok: false, error: 'Could not save (' + r.code + ').' };
  return { ok: true };
}

/* Onboarding task (the 'show you mean it' step before a login): tick done / untick. */
function pipeTask_(me, req) {
  var id = String(req.id || '');
  if (!PIPE_UUID.test(id)) return { ok: false, error: 'Who?' };
  var r = sbFetch_('PATCH', 'pipeline_people?id=eq.' + id, { task_done_at: req.done ? new Date().toISOString() : null }, { Prefer: 'return=minimal' });
  if (r.code >= 300) return { ok: false, error: 'Could not save (' + r.code + ').' };
  pipeEvent_(id, req.done ? 'task_done' : 'task_undone', { by: pipeWho_(me) });
  return { ok: true };
}

/* Tracked links: save a maystone.uk/go/<code> link with its label (the link works without this; saving just names it on the board). */
function pipeLinkSave_(me, req) {
  var code = String(req.code || '').toLowerCase().trim();
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(code)) return { ok: false, error: 'Use letters, numbers and dashes only (max 40).' };
  var row = { code: code, platform: String(req.platform || '').slice(0, 40) || null, label: String(req.label || '').slice(0, 80) || null, made_by: pipeWho_(me) };
  var r = sbFetch_('POST', 'pipeline_links?on_conflict=code', [row], { Prefer: 'resolution=merge-duplicates,return=minimal' });
  if (r.code >= 300) return { ok: false, error: 'Could not save (' + r.code + ').' };
  return { ok: true, code: code, url: 'https://maystone.uk/go/' + code };
}

/* Confirmation email to a new applicant (18 Dec, Harvey: "do the confirmation email").
   Called from publicForm_ in Code.gs, only on the first application from that email address within the hour:
     if (kind === 'apply' && n === 0) { try { applyConfirm_(f, email, phone); } catch (err) { log_('system', 'apply confirm failed', err.message); } }
   Sent as the script owner (harvey@maystone.uk), replies come back to Harvey. Plain text, no links, no claims. */
function applyConfirm_(f, email, phone) {
  var first = String(f.first || '').trim().slice(0, 60) || 'there';
  var m = String(f.note || '').match(/\bMS-[A-Z2-9]{5}\b/), ref = m ? m[0] : '';
  var subject = 'Your Maystone application' + (ref ? ' (' + ref + ')' : '');
  var body = 'Hi ' + first + ',\n\n'
    + 'Thanks for applying to Maystone. Your application is in and we\'ll read it ourselves.\n\n'
    + 'If it looks like a fit, we\'ll call you on ' + phone + ' for a quick chat about how it all works.\n\n'
    + (ref ? 'Your reference is ' + ref + ' if you need it.\n\n' : '')
    + 'Speak soon,\nHarvey\nMaystone Sales Group';
  GmailApp.sendEmail(email, subject, body, { name: 'Harvey at Maystone', replyTo: ADMIN_EMAIL });
  log_(email, 'apply', 'confirmation sent');
}

/* Editor test: sends the confirmation to Harvey's own inbox only, so he can see it. */
function applyConfirmTest() {
  applyConfirm_({ first: 'Harvey', note: 'Ref MS-TEST2 | Found us: test' }, ADMIN_EMAIL, '07700 900123');
}

/* Editor check, read-only: run pipeSelfTest from the Apps Script editor. */
function pipeSelfTest() {
  var o = pipeList_();
  Logger.log('pipeline: ' + o.people.length + ' people, ' + o.events.length + ' events, ' + o.stats.length + ' stats rows, ' + o.links.length + ' links, ' + o.clicks.length + ' clicked codes');
}
