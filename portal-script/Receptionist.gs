/* ---------------- AI Receptionist offer (4 Dec 2026, built on login-test; NOT deployed until Harvey says switch) ----------------
   Reps on the "AI Receptionist" offer ring the no-answer trades leads on the "AI receptionist list" tab in Call Lists
   (the portal adds them there after a missed call since 14 Nov). Nothing here touches the rep tabs or the lead pool:
   it only reads that one tab and writes its own "RC ..." columns at the end of it (added by heading the first time).
   Goal of a call: the owner rings the DEMO NUMBER to hear the receptionist answer as a sample business.
   No prices on calls: Harvey or Fin call back and quote.
   Script and objection answers are drafts until Harvey OKs them (scriptOk / answersOk); reps get nothing until then.
   Router line for Code.gs (before the isStaff_ check):
     if (a.indexOf('rc') === 0) return json_(recep_(me, a, req, lock));   // Receptionist.gs */
var RC_TAB = 'AI receptionist list';
var RC_COLS = ['RC status', 'RC rep', 'RC tries', 'RC last call', 'RC next call', 'RC why', 'RC contact', 'RC mobile', 'RC notes', 'RC result'];
var RC_OUT = ['No answer', 'Call back', 'Not interested', 'Demo booked'];
var RC_CLOSED = ['Not interested', 'Demo booked'];
var RC_BATCH = 15;   // open leads a rep holds at once
var RC_BLOCK = ['03330159114'];   // David Blundell's live line: never the demo number

function rcOn_(u) { return offersOf_(u).some(function (n) { return /receptionist/i.test(n); }); }
function rcDigits_(v) { var d = String(v || '').replace(/[^\d+]/g, ''); if (/^\+?44/.test(d)) d = '0' + d.replace(/^\+?44/, ''); if (/^[1-9]\d{9}$/.test(d)) d = '0' + d; return d; }
function rcSettings_() {
  var raw = PropertiesService.getScriptProperties().getProperty('RC_SETTINGS'), s = {};
  try { s = JSON.parse(raw || '{}'); } catch (e) { s = {}; }
  return { demoNumber: s.demoNumber || '', script: s.script || '', scriptOk: !!s.scriptOk, answers: Array.isArray(s.answers) ? s.answers : [], answersOk: !!s.answersOk, by: s.by || '', at: s.at || '' };
}
/** What a rep is allowed to see: drafts stay hidden until Harvey OKs them. */
function rcPublic_(s, staff) {
  var o = { demoNumber: s.demoNumber, script: s.scriptOk ? s.script : '', scriptOk: s.scriptOk, answers: s.answersOk ? s.answers : [], answersOk: s.answersOk };
  if (staff) { o.draftScript = s.script; o.draftAnswers = s.answers; o.by = s.by; o.at = s.at; }
  return o;
}
function rcSheet_(readOnly) {
  var sh = SpreadsheetApp.openById(CALL_LISTS_ID).getSheetByName(RC_TAB);
  if (!sh) return null;
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  if (!readOnly) RC_COLS.forEach(function (c) { if (head.indexOf(c) === -1) { sh.getRange(1, head.length + 1).setValue(c).setFontWeight('bold'); head.push(c); } });
  return { sh: sh, head: head };
}
function rcRows_(t) {
  var n = t.sh.getLastRow() - 1; if (n < 1) return [];
  var vals = t.sh.getRange(2, 1, n, t.head.length).getValues();
  return vals.map(function (r, i) { var o = { _row: i + 2 }; t.head.forEach(function (h, c) { o[h] = r[c]; }); return o; }).filter(function (o) { return String(o['Lead ID']).trim(); });
}
function rcSet_(t, row, fields) {
  Object.keys(fields).forEach(function (k) { var c = t.head.indexOf(k); if (c !== -1) t.sh.getRange(row, c + 1).setValue(fields[k]); });
}
function rcLead_(o) {
  var next = o['RC next call'] ? new Date(o['RC next call']).getTime() : 0;
  return { id: String(o['Lead ID']).trim(), business: str_(o.Business, 120), trade: str_(o.Trade, 60), town: str_(o.Town, 60), phone: rcDigits_(o.Phone),
    status: o['RC status'] || 'New', tries: Number(o['RC tries'] || 0), last: o['RC last call'] ? fmt_(o['RC last call'], true) : '', due: next || 0,
    why: str_(o['RC why'], 300), contact: str_(o['RC contact'], 80), mobile: str_(o['RC mobile'], 30), notes: str_(o['RC notes'], 500) };
}

function recep_(me, a, req, lock) {
  var staff = isStaff_(me);
  if (!staff && !rcOn_(me)) return { ok: false, error: 'You\'re not on the AI Receptionist offer.' };
  if (!staff && (a === 'rcLeads' || a === 'rcOutcome') && typeof onbLeadsLocked_ === 'function' && onbLeadsLocked_(me)) return { ok: false, error: 'Your leads unlock once your agreement is signed. Harvey will send it over.' };   // Onboard.gs, 24 Dec
  if (a === 'rcMe') return { ok: true, settings: rcPublic_(rcSettings_(), staff) };
  if (a === 'rcLeads') { lock.waitLock(30000); return rcLeads_(me); }
  if (a === 'rcOutcome') { lock.waitLock(20000); return rcOutcome_(me, req); }
  if (!staff) return { ok: false, error: 'Only the admin can do that.' };
  if (a === 'rcAdmin') return rcAdmin_();
  if (a === 'rcDemoResult') { lock.waitLock(20000); return rcDemoResult_(me, req.id, req.result); }
  if (a === 'rcSaveSettings') { if (!isAdmin_(me)) return { ok: false, error: 'Only Harvey can change the script, answers or demo number.' }; lock.waitLock(20000); return rcSaveSettings_(me, req.settings || {}); }
  return { ok: false, error: 'Unknown action.' };
}

/** The rep's open leads; tops them up to RC_BATCH from unclaimed rows (oldest first). */
function rcLeads_(me) {
  var t = rcSheet_(); if (!t) return { ok: false, error: 'The AI receptionist list isn\'t there yet.' };
  var rows = rcRows_(t), email = cleanEmail_(me.Email), mine = [], free = 0;
  rows.forEach(function (o) {
    var rep = cleanEmail_(o['RC rep']);
    if (rep === email) mine.push(o);
    else if (!rep && !o['RC status'] && rcDigits_(o.Phone)) free++;
  });
  var open = mine.filter(function (o) { return RC_CLOSED.indexOf(o['RC status']) === -1; }).length;
  for (var i = 0; i < rows.length && open < RC_BATCH; i++) {
    var o = rows[i]; if (cleanEmail_(o['RC rep']) || o['RC status'] || !rcDigits_(o.Phone)) continue;
    rcSet_(t, o._row, { 'RC rep': email, 'RC status': 'New' }); o['RC rep'] = email; o['RC status'] = 'New'; mine.push(o); open++; free--;
  }
  return { ok: true, free: Math.max(0, free), leads: mine.map(rcLead_) };
}

function rcOutcome_(me, q) {
  var out = String(q.outcome || ''); if (RC_OUT.indexOf(out) === -1) return { ok: false, error: 'Pick an outcome.' };
  var t = rcSheet_(); if (!t) return { ok: false, error: 'The AI receptionist list isn\'t there yet.' };
  var id = String(q.id || '').trim(), o = rcRows_(t).filter(function (x) { return String(x['Lead ID']).trim() === id; })[0];
  if (!o) return { ok: false, error: 'That lead isn\'t on the list any more.' };
  if (cleanEmail_(o['RC rep']) !== cleanEmail_(me.Email) && !isStaff_(me)) return { ok: false, error: 'That lead is someone else\'s.' };
  var now = new Date(), f = { 'RC status': out, 'RC last call': now, 'RC tries': Number(o['RC tries'] || 0) + 1 };
  if (out === 'No answer') { var nx = new Date(now.getTime() + 3 * 3600000); if (Number(Utilities.formatDate(now, 'Europe/London', 'H')) >= 16) { nx = new Date(now.getTime() + 86400000); nx.setHours(10, 0, 0, 0); } f['RC next call'] = nx; }
  if (out === 'Call back') { var w = new Date(q.when); if (isNaN(w.getTime()) || w.getTime() < now.getTime() - 60000) return { ok: false, error: 'Pick when to call them back.' }; f['RC next call'] = w; }
  if (out === 'Not interested') { var why = str_(q.why, 300); if (!why) return { ok: false, error: 'Say why they weren\'t interested.' }; f['RC why'] = why; f['RC next call'] = ''; }
  if (out === 'Demo booked') {
    var name = str_(q.contact, 80), mob = rcDigits_(q.mobile);
    if (!name) return { ok: false, error: 'Add their name.' };
    if (!/^0\d{9,10}$/.test(mob)) return { ok: false, error: 'Add a UK number Harvey or Fin can ring them on.' };
    var cb = q.when ? new Date(q.when) : null;
    f['RC contact'] = name; f['RC mobile'] = mob; f['RC next call'] = cb && !isNaN(cb.getTime()) ? cb : '';
  }
  if (q.notes) f['RC notes'] = str_(q.notes, 500);
  rcSet_(t, o._row, f);
  log_(me.Email, 'AI receptionist', id + ' · ' + out);
  Object.keys(f).forEach(function (k) { o[k] = f[k]; });
  return { ok: true, lead: rcLead_(o) };
}

function rcAdmin_() {
  var t = rcSheet_(); if (!t) return { ok: false, error: 'The AI receptionist list isn\'t there yet.' };
  var rows = rcRows_(t), names = {}, today = Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd'), reps = {};
  table_('Users').forEach(function (u) { names[cleanEmail_(u.Email)] = u.Name; });
  var n = { list: rows.length, claimed: 0, calledToday: 0, demos: 0, notInterested: 0 }, demos = [];
  rows.forEach(function (o) {
    var rep = cleanEmail_(o['RC rep']); if (!rep) return; n.claimed++;
    var r = reps[rep] = reps[rep] || { name: names[rep] || rep, leads: 0, today: 0, demos: 0, no: 0 }; r.leads++;
    if (o['RC last call'] && Utilities.formatDate(new Date(o['RC last call']), 'Europe/London', 'yyyy-MM-dd') === today) { n.calledToday++; r.today++; }
    if (o['RC status'] === 'Not interested') { n.notInterested++; r.no++; }
    if (o['RC status'] === 'Demo booked') { n.demos++; r.demos++; var l = rcLead_(o); l.rep = r.name; l.result = o['RC result'] || ''; l.callAt = o['RC next call'] ? fmt_(o['RC next call'], true) : ''; l.booked = o['RC last call'] ? fmt_(o['RC last call'], true) : ''; demos.push(l); }
  });
  demos.reverse();
  return { ok: true, nums: n, reps: Object.keys(reps).map(function (k) { return reps[k]; }), demos: demos, settings: rcPublic_(rcSettings_(), true) };
}

function rcDemoResult_(me, id, result) {
  var ok = ['', 'Rang the demo', 'Quoted', 'Sold', 'Not for them']; if (ok.indexOf(String(result || '')) === -1) return { ok: false, error: 'Unknown result.' };
  var t = rcSheet_(), o = t && rcRows_(t).filter(function (x) { return String(x['Lead ID']).trim() === String(id || '').trim(); })[0];
  if (!o) return { ok: false, error: 'That lead isn\'t on the list any more.' };
  rcSet_(t, o._row, { 'RC result': result || '' }); log_(me.Email, 'AI receptionist result', id + ' · ' + (result || 'cleared'));
  return { ok: true };
}

function rcSaveSettings_(me, s) {
  var cur = rcSettings_();
  if (s.demoNumber != null) {
    var d = rcDigits_(s.demoNumber);
    if (d && !/^0\d{9,10}$/.test(d)) return { ok: false, error: 'That doesn\'t look like a UK number.' };
    if (RC_BLOCK.indexOf(d) !== -1) return { ok: false, error: 'That\'s David Blundell\'s live line. Use the demo number.' };
    cur.demoNumber = d;
  }
  if (s.script != null) { var ns = String(s.script).slice(0, 4000); if (ns !== cur.script) cur.scriptOk = false; cur.script = ns; }   // changed wording goes back to draft until OK'd again
  if (s.scriptOk != null) cur.scriptOk = !!s.scriptOk && !!cur.script;
  if (Array.isArray(s.answers)) { var na = s.answers.slice(0, 40).map(function (x) { return [str_(x[0], 80), str_(x[1], 200), str_(x[2], 600), str_(x[3], 300)]; }).filter(function (x) { return x[0] && x[2]; }); if (JSON.stringify(na) !== JSON.stringify(cur.answers)) cur.answersOk = false; cur.answers = na; }
  if (s.answersOk != null) cur.answersOk = !!s.answersOk && cur.answers.length > 0;
  cur.by = me.Email; cur.at = fmt_(new Date(), true);
  PropertiesService.getScriptProperties().setProperty('RC_SETTINGS', JSON.stringify(cur));
  log_(me.Email, 'AI receptionist settings', (s.demoNumber != null ? 'demo number ' : '') + (s.script != null ? 'script ' : '') + (s.scriptOk != null ? 'scriptOk=' + cur.scriptOk + ' ' : '') + (s.answers ? 'answers ' : '') + (s.answersOk != null ? 'answersOk=' + cur.answersOk : ''));
  return { ok: true, settings: rcPublic_(cur, true) };
}

/* ---------------- Demo line lookup (4 Dec) ----------------
   The xAI "Maystone Demo Line" agent (0333 015 2486) POSTs {"phone": "..."} to
   <portal web app>/exec?rclookup=<RC_LOOKUP_KEY>  (a key in the path, /exec/rclookup/<key>, is refused by Google's front door)  and gets {"found":true,"business":"...","trade":"..."} or {"found":false}.
   Business name + trade only, from the "AI receptionist list" tab. Nothing else ever leaves.
   Code.gs: first line of doPost AND doGet:  if (e && ((e.parameter && e.parameter.rclookup) || (e.postData && /"rclookup"/.test(e.postData.contents || '')))) return rcLookupHttp_(e);
   Body form (for xAI fixed body fields): {"rclookup":"<key>","phone":"..."} to plain .../exec.
   Key: run rcLookupSetup() once in the editor (makes RC_LOOKUP_KEY in Script properties, logs the URL). */
function rcLookupSetup() {
  var p = PropertiesService.getScriptProperties(), k = p.getProperty('RC_LOOKUP_KEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); p.setProperty('RC_LOOKUP_KEY', k); }
  var url = ScriptApp.getService().getUrl() + '?rclookup=' + k; console.log(url); return url;
}
function rcKey10_(v) { var d = String(v || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }
function rcOut_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function rcLookupHttp_(e) {
  var out = { found: false };
  try {
    var key = PropertiesService.getScriptProperties().getProperty('RC_LOOKUP_KEY');
    var body = {}; try { body = JSON.parse((e.postData && e.postData.contents) || '{}') || {}; } catch (x) { body = {}; }
    var given = (e.parameter && e.parameter.rclookup) || body.rclookup || String(e.pathInfo || '').replace(/^rclookup\//, '');   // key as ?rclookup= or as a fixed body field
    if (!key || String(given) !== key) return rcOut_(out);
    var phone = body.phone || '';
    if (!phone && e.parameter) phone = e.parameter.phone || '';
    var k10 = rcKey10_(phone); if (!k10) return rcOut_(out);
    var cache = CacheService.getScriptCache(), raw = cache.get('rcmap'), map = null;
    if (raw) { try { map = JSON.parse(raw); } catch (x) { map = null; } }
    if (!map) {
      map = {}; var t = rcSheet_(true);
      if (t) rcRows_(t).forEach(function (o) { var kk = rcKey10_(o.Phone); if (kk && !map[kk]) map[kk] = [str_(o.Business, 80), str_(o.Trade, 40)]; });
      try { cache.put('rcmap', JSON.stringify(map), 600); } catch (x) {}
    }
    var hit = map[k10];
    if (hit && hit[0]) out = { found: true, business: hit[0], trade: hit[1] || '' };
  } catch (err) { console.error(err); }
  return rcOut_(out);
}
/** Read-only check from the editor: looks up the first 3 numbers on the list as +44 and as 0..., plus a made-up one. Logs only true/false. */
function rcLookupSelfTest() {
  var key = PropertiesService.getScriptProperties().getProperty('RC_LOOKUP_KEY'), t = rcSheet_(true), rows = rcRows_(t).filter(function (o) { return rcKey10_(o.Phone); }).slice(0, 3), out = [];
  var ask = function (p) { return JSON.parse(rcLookupHttp_({ parameter: { rclookup: key }, postData: { contents: JSON.stringify({ phone: p }) } }).getContent()); };
  rows.forEach(function (o) { var k = rcKey10_(o.Phone), a = ask('+44 ' + k), b = ask('0' + k); out.push([a.found && a.business === str_(o.Business, 80), b.found && b.business === str_(o.Business, 80), Object.keys(a).join(',')]); });
  out.push(['made-up number found:', ask('07700 900123').found]); out.push(['wrong key found:', JSON.parse(rcLookupHttp_({ parameter: { rclookup: 'nope' }, postData: { contents: JSON.stringify({ phone: rows[0] && rows[0].Phone }) } }).getContent()).found]);
  console.log(JSON.stringify(out)); return out;
}

/* ---------- Copy for the Supabase lookup (13 Dec 2026) ----------
   Grok can't follow the web app's 302, so the demo line uses the Supabase edge function rc-lookup instead
   (https://rtvxprqetgqajcmcfsrx.supabase.co/functions/v1/rc-lookup). This copies ONLY last-10-digits + business + trade
   from the "AI receptionist list" tab into table rc_lookup, and removes numbers no longer on the tab.
   Timer: installRcLookupSync() (every 15 min). Off: removeRcLookupSync(). Uses sbFetch_ (Supabase.gs). */
function rcLookupSync() {
  var t = rcSheet_(true); if (!t) return 'no AI receptionist list tab';
  var seen = {}, rows = [], now = new Date().toISOString();
  rcRows_(t).forEach(function (o) { var k = rcKey10_(o.Phone), b = str_(o.Business, 80); if (k && b && !seen[k]) { seen[k] = 1; rows.push({ phone10: k, business: b, trade: str_(o.Trade, 40), synced_at: now }); } });
  for (var i = 0; i < rows.length; i += 500) {
    var r = sbFetch_('POST', 'rc_lookup?on_conflict=phone10', rows.slice(i, i + 500), { Prefer: 'resolution=merge-duplicates,return=minimal' });
    if (r.code >= 300) throw new Error('rc_lookup copy ' + r.code + ' ' + String(r.text || '').slice(0, 160));
  }
  var d = rows.length ? sbFetch_('DELETE', 'rc_lookup?synced_at=lt.' + encodeURIComponent(now), undefined, { Prefer: 'return=minimal' }) : { code: 0 };
  var msg = rows.length + ' numbers copied' + (d.code >= 300 ? ' (old rows not cleared: ' + d.code + ')' : '');
  console.log(msg); return msg;
}
function installRcLookupSync() { removeRcLookupSync(); ScriptApp.newTrigger('rcLookupSync').timeBased().everyMinutes(15).create(); return 'rc lookup copy every 15 min'; }
function removeRcLookupSync() { var n = 0; ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'rcLookupSync') { ScriptApp.deleteTrigger(t); n++; } }); return n + ' removed'; }
