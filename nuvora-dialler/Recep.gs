/* ---------------- AI Receptionist UK calls (5 Dec 2026) ----------------
   Reps on the portal's "AI Receptionist" offer ring UK trades leads from the laptop (Twilio browser calls), using the same
   Twilio account and TwiML app as the Nuvora dialler. Separate from Nuvora: own log tab "UK calls", never touches Leads/Calls.
   Settings tab rows (missing = off):
     "AI Receptionist calling"  Off | Test | Live   (Test = staff only, Live = reps on the offer too)
     "UK caller ID"             the UK number calls show, e.g. 01273110437 (must be a number on this Twilio account)
   Checks: the lead must be on the "AI receptionist list" tab in Call Lists and held by this rep (RC rep column), or the caller is staff.
   Code.gs hooks: doPost, before `var d = dialer_(w)`:  if (/^rc/.test(a)) return out_(rcRoute_(w, a, req));
                  twiml_ fast path allows +44 when the cached call has uk: true; slow path rebuilds UK calls from the "UK calls" tab.
                  who_ adds w.rc (portal offers include AI Receptionist), cache key who5. */
var RC_CALL_LISTS = '1QWrKee1Li45r1Zw2YcIV4XMSUyC-oFueAx4wWglWoEQ';
var RC_LIST_TAB = 'AI receptionist list';
var RC_LOG = 'UK calls';
var RC_LOG_HEAD = ['Call ID', 'Rep email', 'Rep', 'Lead ID', 'Business', 'To', 'From', 'Started', 'Ended', 'Seconds', 'Test'];

function rcRoute_(w, a, req) {
  var s = settings_();
  if (a === 'rcInfo') return rcInfo_(w, s);
  if (a === 'rcToken') return rcToken_(w, s);
  if (a === 'rcStart') return withLock_(function () { return rcStart_(w, s, req); });
  if (a === 'rcEnd') return withLock_(function () { return rcEnd_(w, req); });
  return { ok: false, error: 'Unknown action.' };
}
function rcMode_(s) { var m = String(s['AI Receptionist calling'] || 'Off').trim().toLowerCase(); return m === 'live' || m === 'test' ? m : 'off'; }
function rcFrom_(s) { var n = String(s['UK caller ID'] || '').replace(/[^\d+]/g, ''); if (/^0\d{10}$/.test(n)) n = '+44' + n.slice(1); if (/^44\d{10}$/.test(n)) n = '+' + n; return /^\+44\d{10}$/.test(n) ? n : ''; }
function rcE164_(v) { var d = String(v || '').replace(/[^\d+]/g, ''); if (/^\+44\d{10}$/.test(d)) return d; if (/^44\d{10}$/.test(d)) return '+' + d; if (/^0\d{10}$/.test(d)) return '+44' + d.slice(1); if (/^[1-9]\d{9}$/.test(d)) return '+44' + d; return ''; }
/** Why this person can't make UK calls right now ('' = they can). */
function rcBlock_(w, s) {
  var m = rcMode_(s);
  if (m === 'off') return 'Calling from the portal isn\'t switched on yet. Use your phone for now.';
  if (!rcFrom_(s)) return 'The UK calling number isn\'t set up yet. Use your phone for now.';
  if (!w.staff && (m !== 'live' || !w.rc)) return 'Calling from the portal isn\'t switched on for you yet. Use your phone for now.';
  if (hourIn_(UK, new Date()) >= Number(s['UK cut-off hour'])) return 'Calls stop at ' + s['UK cut-off hour'] + ':00 UK time.';
  return '';
}
function rcInfo_(w, s) { var why = rcBlock_(w, s); return { ok: true, on: !why, why: why, mode: rcMode_(s), from: rcFrom_(s) }; }
function rcToken_(w, s) {
  var why = rcBlock_(w, s); if (why) return { ok: false, error: why };
  var p = PropertiesService.getScriptProperties(), app = p.getProperty('TW_APP'), ksid = p.getProperty('TW_KEY_SID'), ksec = p.getProperty('TW_KEY_SECRET'), acc = p.getProperty('TW_SID');
  if (!app || !ksid || !ksec) return { ok: false, error: 'Calling isn\'t set up yet. Ask Harvey.' };
  var now = Math.floor(Date.now() / 1000), b64 = function (o) { return Utilities.base64EncodeWebSafe(typeof o === 'string' ? o : JSON.stringify(o)).replace(/=+$/, ''); };
  var head = b64({ typ: 'JWT', alg: 'HS256', cty: 'twilio-fpa;v=1' });
  var body = b64({ jti: ksid + '-rc-' + now, iss: ksid, sub: acc, iat: now, nbf: now - 5, exp: now + 4 * 3600,
    grants: { identity: idOf_(w.email), voice: { outgoing: { application_sid: app } } } });   // outgoing only: UK callbacks don't ring the browser
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(head + '.' + body, ksec)).replace(/=+$/, '');
  return { ok: true, token: head + '.' + body + '.' + sig, from: rcFrom_(s) };
}
function rcLog_() {
  var ss = ss_(), sh = ss.getSheetByName(RC_LOG);
  if (!sh) { sh = ss.insertSheet(RC_LOG); sh.appendRow(RC_LOG_HEAD); sh.setFrozenRows(1); }
  return sh;
}
/** The lead row on the AI receptionist list, if this person may ring it. */
function rcLead_(w, id) {
  var sh = SpreadsheetApp.openById(RC_CALL_LISTS).getSheetByName(RC_LIST_TAB); if (!sh) return null;
  var t = rows_(sh), lead = t.rows.filter(function (r) { return String(r['Lead ID']).trim() === String(id || '').trim(); })[0];
  if (!lead) return null;
  if (!w.staff && String(lead['RC rep'] || '').trim().toLowerCase() !== w.email) return null;
  return lead;
}
function rcStart_(w, s, req) {
  var why = rcBlock_(w, s); if (why) return { ok: false, error: why };
  var lead = rcLead_(w, req.id); if (!lead) return { ok: false, error: 'That lead isn\'t on your AI Receptionist list.' };
  var to = rcE164_(lead.Phone); if (!to) return { ok: false, error: 'That lead has no UK number.' };
  var cap = Number(s['UK calls per day (all reps)']) || 0;
  if (cap) { var today = Utilities.formatDate(new Date(), UK, 'yyyy-MM-dd'), n = rows_(rcLog_()).rows.filter(function (r) { return r.Started instanceof Date && Utilities.formatDate(r.Started, UK, 'yyyy-MM-dd') === today; }).length; if (n >= cap) return { ok: false, error: 'Today\'s UK call limit is used up. Use your phone or tell Harvey.' }; }
  var now = new Date(), id = 'U' + now.getTime().toString(36).toUpperCase(), from = rcFrom_(s);
  rcLog_().appendRow([id, w.email, w.name, String(lead['Lead ID']).trim(), String(lead.Business || ''), to, from, now, '', '', rcMode_(s) === 'test']);
  CacheService.getScriptCache().put('call:' + id, JSON.stringify({ email: w.email, from: from, to: to, staff: !!w.staff, uk: true }), 3600);
  return { ok: true, callId: id, to: to, from: from };
}
function rcEnd_(w, req) {
  var sh = rcLog_(), t = rows_(sh), c = t.rows.filter(function (r) { return r['Call ID'] === req.callId && String(r['Rep email']).toLowerCase() === w.email; })[0];
  if (!c) return { ok: false, error: 'Call not found.' };
  setCells_(sh, t.head, c._row, { Ended: new Date(), Seconds: Math.max(0, Math.round(Number(req.seconds) || 0)) });
  return { ok: true };
}
/** twiml_ slow path (cache gone): rebuild a UK call from the log. Returns the TwiML output, or null if it isn't a UK call. */
function rcTwiml_(q, email, xml, no) {
  if (!/^U/.test(String(q.CallId || ''))) return null;
  var s = settings_(), staff = STAFF_EMAILS.indexOf(email) !== -1;
  var c = rows_(rcLog_()).rows.filter(function (r) { return r['Call ID'] === q.CallId && String(r['Rep email']).toLowerCase() === email; })[0];
  var to = String(q.To || '').replace(/[^\d+]/g, '');
  if (!c || String(c.To) !== to || !/^\+44\d{10}$/.test(to)) return no('That number is not allowed.');
  if (rcMode_(s) === 'off' || (!staff && rcMode_(s) !== 'live')) return no('Calling is switched off.');
  if (hourIn_(UK, new Date()) >= Number(s['UK cut-off hour'])) return no('Calls are closed for today.');
  var from = rcFrom_(s); if (!from) return no('No calling number set up.');
  return xml('<Dial callerId="' + from + '" answerOnBridge="true" timeLimit="1800" timeout="30"><Number>' + to + '</Number></Dial>');
}
