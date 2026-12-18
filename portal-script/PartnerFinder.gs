/* ---------------- Partner finder (18 Dec 2026) ----------------
   Harvey's partner tier list, moved from the Claude page into admin › Partners. HARVEY ONLY: Fin, Kameron, managers
   and reps are refused here (isAdmin_ = Harvey's login), and the page never shows it to them.
   Data: tables partner_opps (one row per business) + partner_runs (one row per morning search) in maystone-db
   (db-sql/2026-12-18-partner-finder.sql). The 06:33 morning search writes through partner_opps_upsert(), which never
   touches the fields Harvey changes here (status, dead reason, last contact, tier set by hand).
   Uses the portal's own database key (sbFetch_ in Supabase.gs), so nothing new to paste.
   Router line for Code.gs (before the isStaff_ check, next to the pipe/gr/rc ones):
     if (a.indexOf('pf') === 0) return json_(pf_(me, a, req));   // PartnerFinder.gs
   Actions: pfList (everything for the board), pfSave (status / dead reason / tier for one business).
   Nothing here sends a message: the contact button opens Instagram, email or the listing on Harvey's own device. */
var PF_TIERS = ['S', 'A', 'B', 'C', 'Binned'];
var PF_STATUSES = ['New', 'Sent', 'Replied', 'Call booked', 'Trial', 'Partner', 'Dead'];
var PF_DEAD = ['No reply', 'Not interested', 'Bad fit', 'Too small', 'Wants in-house', 'Pricing', 'Other'];
var PF_ID = /^[a-z0-9][a-z0-9-]{0,80}$/;

function pf_(me, a, req) {
  if (!isAdmin_(me)) return { ok: false, error: 'Only Harvey can see the partner finder.' };
  try {
    if (a === 'pfList') return pfList_();
    if (a === 'pfSave') return pfSave_(me, req);
  } catch (e) { return { ok: false, error: 'Partner finder problem: ' + String(e && e.message || e).slice(0, 160) }; }
  return { ok: false, error: 'Unknown action.' };
}

function pfGet_(path) {
  var r = sbFetch_('GET', path);
  if (r.code !== 200 || !Array.isArray(r.json)) throw new Error(path.split('?')[0] + ' ' + r.code + ' ' + String(r.text || '').slice(0, 120));
  return r.json;
}

/* database row -> the same shape the tier list page used */
function pfCard_(x) {
  var e = x.extra || {};
  return { id: x.id, name: x.name, what: x.what, niche: x.niche, commission: x.commission, ticket: x.ticket, country: x.country,
    role: x.role, tier: x.tier, score: x.score, pts: x.pts, reasons: x.reasons, first: x.first_message, handle: x.handle,
    email: x.email, contactUrl: x.contact_url, sources: x.sources, status: x.status, deadReason: x.dead_reason,
    lastContact: x.last_contact, tierByHand: !!x.tier_by_hand, found: x.found, signals: e.signals, check: e.check,
    binReason: e.binReason, estMonth: e.estMonth, updatedAt: x.updated_at, searchAt: x.search_at, harveyAt: x.harvey_at };
}

function pfList_() {
  var rows = pfGet_('partner_opps?select=*&order=score.desc.nullslast&limit=5000');
  var runs = []; try { runs = pfGet_('partner_runs?select=day,data,at&order=day.desc&limit=7'); } catch (e) {}   // never break the board
  return { ok: true, opps: rows.map(pfCard_), runs: runs, at: new Date().toISOString() };
}

function pfToday_() { return Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd'); }

function pfSave_(me, req) {
  var id = String(req.id || ''), p = req.patch || {}, row = {};
  if (!PF_ID.test(id)) return { ok: false, error: 'Which business?' };
  if (p.status != null) {
    if (PF_STATUSES.indexOf(p.status) === -1) return { ok: false, error: 'Unknown status.' };
    row.status = p.status;
    if (p.status !== 'New' && p.status !== 'Dead') row.last_contact = pfToday_();   // moving it on counts as contact today
    if (p.status !== 'Dead') row.dead_reason = null;
  }
  if (p.deadReason != null) { if (PF_DEAD.indexOf(p.deadReason) === -1) return { ok: false, error: 'Unknown reason.' }; row.dead_reason = p.deadReason; }
  if (p.tier != null) { if (PF_TIERS.indexOf(p.tier) === -1) return { ok: false, error: 'Unknown tier.' }; row.tier = p.tier; row.tier_by_hand = true; }
  if (!Object.keys(row).length) return { ok: false, error: 'Nothing to save.' };
  row.harvey_at = new Date().toISOString();
  var r = sbFetch_('PATCH', 'partner_opps?id=eq.' + encodeURIComponent(id), row, { Prefer: 'return=representation' });
  if (r.code >= 300 || !Array.isArray(r.json) || !r.json.length) return { ok: false, error: 'Could not save (' + r.code + ').' };
  return { ok: true, opp: pfCard_(r.json[0]) };
}

/* editor check: read-only, writes nothing */
function pfSelfTest() {
  var r = pfList_(), t = {};
  r.opps.forEach(function (o) { t[o.tier] = (t[o.tier] || 0) + 1; });
  Logger.log('partner_opps: ' + r.opps.length + ' ' + JSON.stringify(t) + ' · runs: ' + r.runs.length);
}
