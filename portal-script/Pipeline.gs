/* ---------------- Recruitment pipeline (18 Dec 2026) ----------------
   Reads the live pipeline from the database (tables pipeline_people / pipeline_events / view pipeline_stats in maystone-db,
   filled by the apply form + the pipeline-hook edge function). Staff only (Harvey + managers). Uses the portal's own
   database key (sbFetch_ in Supabase.gs), so nothing new to paste.
   Router line for Code.gs (before the isStaff_ check, next to the gr/rc ones):
     if (a.indexOf('pipe') === 0) return json_(pipe_(me, a, req));   // Pipeline.gs
   Actions: pipeList (everything for the board), pipeMove (move someone a stage / mark left), pipeNudge (stamp a nudge),
            pipeNote (save notes), pipeLinkSave (name a tracked link), pipeTask (onboarding task done), pipeWebinarSave (Harvey: webinar page link). Reps never reach any of this. Nothing here sends a message: WhatsApp opens on Harvey's phone. */
var PIPE_STAGES = ['applied', 'booked', 'attended', 'onboarded', 'trial', 'first_sale', 'pro', 'coach', 'team_leader', 'partner'];
var PIPE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pipe_(me, a, req) {
  if (!isStaff_(me)) return { ok: false, error: 'Only Harvey and managers can see the pipeline.' };
  try {
    if (a === 'pipeList') return pipeList_(me);
    if (a === 'pipeMove') return pipeMove_(me, req);
    if (a === 'pipeNudge') return pipeNudge_(me, req);
    if (a === 'pipeNote') return pipeNote_(me, req);
    if (a === 'pipeLinkSave') return pipeLinkSave_(me, req);
    if (a === 'pipeTask') return pipeTask_(me, req);
    if (a === 'pipeWebinarSave') return pipeWebinarSave_(me, req);
  } catch (e) { return { ok: false, error: 'Pipeline problem: ' + String(e && e.message || e).slice(0, 160) }; }
  return { ok: false, error: 'Unknown action.' };
}

function pipeGet_(path) {
  var r = sbFetch_('GET', path);
  if (r.code !== 200 || !Array.isArray(r.json)) throw new Error(path.split('?')[0] + ' ' + r.code + ' ' + String(r.text || '').slice(0, 120));
  return r.json;
}

function pipeList_(me) {
  var people = pipeGet_('pipeline_people?select=id,name,phone,email,town,area,stage,stage_at,status,source,campaign,ad,whatsapp_optin,checkin_pref,booking_at,first_sale_at,last_nudged_at,flag,notes,created_at,link_code,answers,task_done_at,stayed_at,login_at' +
    '&status=in.(active,dormant)&order=created_at.desc&limit=2000');
  var events = pipeGet_('pipeline_events?select=pipeline_id,type,from_stage,to_stage,source,details,at&order=at.desc&limit=400');
  var stats = pipeGet_('pipeline_stats?select=stage,status,source,ad,furthest_step,first_sale_at,days_to_first_sale_or_now&limit=10000');
  var links = [], clicks = [];
  try { links = pipeGet_('pipeline_links?select=code,platform,label,made_by,created_at&order=created_at.desc&limit=500');
        clicks = pipeGet_('pipeline_link_stats?select=code,clicks,clicks_7d,applied,sold&limit=1000'); } catch (e) {}   // tracked links (18 Dec): never break the board
  var funnel = []; try { funnel = pipeGet_('pipeline_funnel?select=step,visits,visits_7d'); } catch (e) {}   // application drop-off
  var webinar = null; try { webinar = pipeWebinar_(me); } catch (e) {}
  var week1 = {}; try { week1 = onbWeek1_(people); } catch (e) {}   // first-week calls, conversations, checks (Onboard.gs, 24 Dec)
  var steps = {}; try { steps = rpSteps_(people); } catch (e) {}   // how far each new person has got (RepPortal.gs, 29 Dec)
  var checks = []; try { checks = onbChecks_(); } catch (e) {}   // webinar connection panel (20 Dec)
  return { ok: true, people: people, events: events, stats: stats, links: links, clicks: clicks, funnel: funnel, webinar: webinar, week1: week1, steps: steps, checks: checks, stages: PIPE_STAGES, at: new Date().toISOString() };
}

/* Webinar connection (20 Dec 2026). The webinar page (Kameron's Base44 app) POSTs to the pipeline-hook with ?src=webinar
   and the shared key from pipeline_settings: registered -> Booked, joined -> Showed up, no_show -> flag.
   The key is only ever shown to Harvey (ADMIN_EMAIL); managers see whether it's connected. */
var PIPE_HOOK = 'https://rtvxprqetgqajcmcfsrx.supabase.co/functions/v1/pipeline-hook?src=webinar';
function pipeIsAdmin_(me) { return String(me && me.Email || '').toLowerCase() === String(ADMIN_EMAIL).toLowerCase(); }
function pipeWebinar_(me) {
  var rows = pipeGet_('pipeline_settings?select=key,value,updated_at&key=in.(webinar_key,webinar_url,webinar_on,webinar_session_at,webinar_meet)'), set = {};
  rows.forEach(function (r) { set[r.key] = r.value; });
  var ev = pipeGet_('pipeline_events?select=type,at&source=eq.webinar&order=at.desc&limit=500');
  var n = { booked: 0, attended: 0, no_show: 0 };
  ev.forEach(function (e) { if (n.hasOwnProperty(e.type)) n[e.type]++; });
  return { url: set.webinar_url || '', on: set.webinar_on === 'yes', session_at: set.webinar_session_at || '', meet: pipeIsAdmin_(me) ? (set.webinar_meet || '') : (set.webinar_meet ? 'set' : ''), hook: PIPE_HOOK, key: pipeIsAdmin_(me) ? (set.webinar_key || '') : '', canEdit: pipeIsAdmin_(me),
           connected: ev.length > 0, last_at: ev.length ? ev[0].at : null, counts: n };
}
function pipeWebinarSave_(me, req) {
  if (!pipeIsAdmin_(me)) return { ok: false, error: 'Only Harvey can change the webinar link.' };
  if (req.on === true || req.on === false) {   // show / hide the button on the apply page
    var t = sbFetch_('POST', 'pipeline_settings?on_conflict=key', [{ key: 'webinar_on', value: req.on ? 'yes' : 'no', updated_at: new Date().toISOString() }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
    if (t.code >= 300) return { ok: false, error: 'Could not save (' + t.code + ').' };
    return { ok: true, on: req.on };
  }
  if (req.session_at !== undefined || req.meet !== undefined) {   // next session time + Google Meet link (our page maystone.uk/webinar)
    var at = String(req.session_at || '').trim(), meet = String(req.meet || '').trim(), rows = [], now = new Date().toISOString();
    if (at && isNaN(Date.parse(at))) return { ok: false, error: 'That date and time didn\'t work.' };
    if (meet && !/^https:\/\/(meet\.google\.com|[a-z0-9.-]*zoom\.us|teams\.microsoft\.com|teams\.live\.com)\/\S{3,200}$/.test(meet)) return { ok: false, error: 'Paste the full Google Meet link (https://meet.google.com/...).' };
    rows.push({ key: 'webinar_session_at', value: at ? new Date(at).toISOString() : '', updated_at: now });
    rows.push({ key: 'webinar_meet', value: meet, updated_at: now });
    var s2 = sbFetch_('POST', 'pipeline_settings?on_conflict=key', rows, { Prefer: 'resolution=merge-duplicates,return=minimal' });
    if (s2.code >= 300) return { ok: false, error: 'Could not save (' + s2.code + ').' };
    return { ok: true };
  }
  var url = String(req.url || '').trim();
  if (!/^https:\/\/[^\s"'<>]{4,300}$/.test(url)) return { ok: false, error: 'Paste the full webinar page link (https://...).' };
  var r = sbFetch_('POST', 'pipeline_settings?on_conflict=key', [{ key: 'webinar_url', value: url, updated_at: new Date().toISOString() }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
  if (r.code >= 300) return { ok: false, error: 'Could not save (' + r.code + ').' };
  return { ok: true, url: url };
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
  var first = applyFirst_(f.first), m = String(f.note || '').match(/\bMS-[A-Z2-9]{5}\b/), ref = m ? m[0] : '';
  // 29 Dec 2026, Harvey's wording. It used to say "we'll call you", so people waited for a call instead of saving a seat.
  applySend_(email, 'Your Maystone application' + (ref ? ' (' + ref + ')' : ''), ['Hi ' + first + ',',
    'Thanks for applying to Maystone. Your application\'s in.', 'The next step is one of our live sessions. It\'s free, takes about an hour, and you can ask us anything.', null,
    'If you\'ve already saved your seat, you\'re sorted. Any questions, just reply to this.', 'Harvey\nMaystone Sales Group']);
  log_(email, 'apply', 'confirmation sent');
}
function applyFirst_(n) { var w = String(n || '').trim().split(/\s+/)[0] || ''; return w ? w.charAt(0).toUpperCase() + w.slice(1, 30) : 'there'; }
/** Plain and simple, so it lands like a normal email. null in the list is where the link to the sessions goes. */
function applySend_(to, subject, L) {
  var U = 'https://maystone.uk/webinar/', E = function (x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>'); };
  GmailApp.sendEmail(to, subject, L.map(function (x) { return x === null ? 'Pick a day here: ' + U : x; }).join('\n\n'), { name: 'Harvey at Maystone', replyTo: ADMIN_EMAIL,
    htmlBody: '<div style="font:400 16px/1.55 Helvetica,Arial,sans-serif;color:#22364C;max-width:560px">' + L.map(function (x) { return '<p style="margin:0 0 16px">' + (x === null ? '<a href="' + U + '" style="display:inline-block;padding:13px 22px;border-radius:10px;background:#0E2036;color:#F8F6F2;font-weight:700;text-decoration:none">Pick a day</a>' : E(x)) + '</p>'; }).join('') + '</div>' });
}

/* ---------------- Applied, but hasn't saved a seat (29 Dec 2026, Harvey: "set something up so that never happens again") ----------------
   Goes round with the calendar sync (rpCalSync, every 15 minutes). Only people who applied after it was switched on.
     1. The next day (20 hours or more after they applied, 10am to 6pm): one email, once.
     2. Two days after they applied, still no seat: Harvey's phone buzzes, once, so he can message them.
   Written on their history first (seat_reminder, harvey_told), so nobody gets it twice. Stops the moment they save a seat, move stage, or are marked as left.
   Off: set APPLY_CHASE to false and save. applyChaseDry says who's due and sends nothing. */
var APPLY_CHASE = true, APPLY_FROM = '2026-12-29T19:00:00Z';
function applyChaseDue_(p, ev, now) {
  var age = (now - Date.parse(p.created_at)) / 3600000, h = Number(Utilities.formatDate(new Date(now), 'Europe/London', 'H')), had = function (t) { return ev.some(function (e) { return e.pipeline_id === p.id && e.type === t; }); };
  if (p.stage !== 'applied' || p.booking_at || p.login_at || !p.email || Date.parse(p.created_at) < Date.parse(APPLY_FROM)) return null;
  if (age >= 48 && h >= 9 && h < 20 && !had('harvey_told')) return 'harvey_told';
  if (age >= 20 && age < 24 * 7 && h >= 10 && h < 18 && !had('seat_reminder')) return 'seat_reminder';
  return null;
}
function applyChase_(now, dry) {
  if (!APPLY_CHASE && !dry) return [];
  var L = pipeGet_('pipeline_people?select=id,name,email,stage,booking_at,login_at,created_at&status=eq.active&stage=eq.applied&booking_at=is.null&created_at=gte.' + new Date(Math.max(Date.parse(APPLY_FROM), now - 14 * 86400000)).toISOString() + '&order=created_at.asc&limit=40');
  if (!L.length) return [];
  var ev = pipeGet_('pipeline_events?select=pipeline_id,type&type=in.(seat_reminder,harvey_told)&pipeline_id=in.(' + L.map(function (p) { return p.id; }).join(',') + ')&limit=1000'), out = [];
  L.forEach(function (p) {
    var k = applyChaseDue_(p, ev, now); if (!k) return; out.push(k + ' ' + p.name); if (dry) return;
    if (sbFetch_('POST', 'pipeline_events', [{ pipeline_id: p.id, type: k, source: 'portal', details: {} }], { Prefer: 'return=minimal' }).code >= 300) return;   // couldn't write it down: send nothing, try again next time
    var first = applyFirst_(p.name);
    if (k === 'harvey_told') pushQueue_().appendRow([new Date(now), ADMIN_EMAIL, rpText_(first + ' still hasn\'t saved a seat'), 'Applied two days ago. Give them a message, it\'s written for you.', SITE_LOGIN + '#pipeline', false, '']);
    else applySend_(p.email, 'Pick a day for your live session', ['Hi ' + first + ',', 'You applied to Maystone but haven\'t picked a day yet.', 'The next step is one of our live sessions. It\'s free, takes about an hour, and you can ask us anything.', null, 'If it\'s not for you any more, that\'s fine, just reply and say.', 'Harvey\nMaystone Sales Group']);
  });
  if (out.length && !dry) log_('system', 'applied, no seat', out.map(function (x) { return x.split(' ')[0]; }).join(', '));
  return out;
}
function applyChaseDry() { Logger.log('Due now: ' + (applyChase_(Date.now(), true).join(' | ') || 'nobody')); }

/* Editor test: sends the confirmation to Harvey's own inbox only, so he can see it. */
function applyConfirmTest() {
  applyConfirm_({ first: 'Harvey', note: 'Ref MS-TEST2 | Found us: test' }, ADMIN_EMAIL, '07700 900123');
}

/* Editor check, read-only: run pipeSelfTest from the Apps Script editor. */
function pipeSelfTest() {
  var o = pipeList_({ Email: ADMIN_EMAIL });
  Logger.log('pipeline: ' + o.people.length + ' people, ' + o.events.length + ' events, ' + o.stats.length + ' stats rows, ' + o.links.length + ' links, ' + o.clicks.length + ' clicked codes, webinar ' + (o.webinar ? (o.webinar.key ? 'key ok' : 'NO KEY') + ', ' + o.webinar.url : 'settings missing'));
}
