/* ---------------- Database: people, offers, mark-as-left (3 Dec 2026) ----------------
   Step 2 of claude/systems/database-spec.md. Supabase (Supabase.gs: sbFetch_) becomes the source for who someone is:
   Status, Role, Name, Phone, Call list tab, Notes and (where set) Offers.
   READS: table_('Users') hands back the sheet rows with those fields taken from the database, when database mode is on:
     - for everyone once Script property DB_PEOPLE = on (dbSwitchOn), or
     - for one request when the page sends db: 1 (only the test copy, maystone.uk/login-test/, does that).
     If the database can't be reached, the sheet is used as before (never a blank portal).
   WRITES: every change to a login goes to the sheet first (as always) and then to the database (setUserField_,
     userColSet_, appendObj_ call the hooks below). So the Users tab stays a full, current copy: rollback = dbSwitchOff().
   Offers: a blank sheet Offers cell stays blank (= HGM Leads, Nuvora from the dialler's own switch), because the dialler's
     "On trial" switch isn't in the database yet (step 4). Explicit lists and "None" come from the database.
   Not in the database (still sheet only): Partner, Commission per sale, Joined, Last login, Push ID. */
var DB_REQ = false, DB_MEMO = null, DB_CK = 'dbp1', DB_TTL = 60;
var DB_OFFER_NAME = { hgm: 'HGM Leads', nuvora: 'Nuvora Scaling', garrard: 'Garrard Construction' };
var DB_OFFER_ID = { 'hgm leads': 'hgm', 'nuvora scaling': 'nuvora', 'garrard construction': 'garrard' };
var DB_FIELDS = { 'Name': 'name', 'Role': 'role', 'Status': 'status', 'Phone': 'phone', 'Call list tab': 'call_list_tab', 'Notes': 'notes' };
var DB_AUDIT = ['marked left', 'offers set'];

function dbMode_() {
  if (DB_REQ) return true;
  try { return PropertiesService.getScriptProperties().getProperty('DB_PEOPLE') === 'on'; } catch (e) { return false; }
}
/** { email: { name, phone, role, status, tab, notes, offers: [ids] } } or null if the database can't be read. */
function dbPeople_() {
  if (DB_MEMO !== null) return DB_MEMO || null;
  var c = CacheService.getScriptCache(), hit = null;
  try { hit = c.get(DB_CK); } catch (e) {}
  if (hit) { DB_MEMO = JSON.parse(hit); return DB_MEMO; }
  try {
    var r = sbFetch_('GET', 'people?select=email,name,phone,role,status,call_list_tab,notes,person_offers(offer_id)&limit=2000');
    if (r.code !== 200 || !Array.isArray(r.json)) throw new Error('people ' + r.code + ' ' + String(r.text || '').slice(0, 120));
    var m = {};
    r.json.forEach(function (p) {
      m[String(p.email || '').trim().toLowerCase()] = { name: p.name, phone: p.phone, role: p.role, status: p.status, tab: p.call_list_tab, notes: p.notes,
        offers: (p.person_offers || []).map(function (o) { return o.offer_id; }) };
    });
    DB_MEMO = m; try { c.put(DB_CK, JSON.stringify(m), DB_TTL); } catch (e2) {}
    return m;
  } catch (e) { DB_MEMO = false; dbWarn_('read people', e); return null; }
}
function dbBump_() { DB_MEMO = null; try { CacheService.getScriptCache().remove(DB_CK); } catch (e) {} try { fastBump_(); } catch (e2) {} }
/** Sheet rows of Users with the database's values laid over them. Falls back to the sheet rows untouched. */
function dbUsers_(rows) {
  var m = dbPeople_(); if (!m) return rows;
  return rows.map(function (u) {
    var p = m[cleanEmail_(u.Email)]; if (!p) return u;
    var o = {}; for (var k in u) o[k] = u[k];
    if (p.name) o.Name = p.name;
    if (p.role) o.Role = p.role;
    if (p.status) o.Status = p.status;
    o.Phone = p.phone == null ? '' : p.phone;
    o['Call list tab'] = p.tab == null ? '' : p.tab;
    o.Notes = p.notes == null ? '' : p.notes;
    if (String(u.Offers || '').trim() || p.status === 'Left') o.Offers = dbOfferNames_(p.offers);
    return o;
  });
}
function dbOfferNames_(ids) {
  var n = (ids || []).map(function (id) { return DB_OFFER_NAME[id]; }).filter(String);
  return n.length ? n.join(', ') : 'None';
}

/* ---- writes: called right after the sheet has been written ---- */
function dbAfterUserSet_(email, field, value) {
  try {
    email = cleanEmail_(email); if (!email) return;
    if (field === 'Offers') return dbSetOffers_(email, value);
    var col = DB_FIELDS[field]; if (!col) return;
    var v = value instanceof Date ? value.toISOString() : String(value == null ? '' : value).trim(), body = {};
    if ((col === 'name' || col === 'role' || col === 'status') && !v) return;
    if (col === 'status') { if (USER_STATUS.indexOf(v) === -1) return; body.left_at = v === 'Left' ? new Date().toISOString() : null; }
    body[col] = v === '' ? null : v;
    var r = sbFetch_('PATCH', 'people?email=eq.' + encodeURIComponent(email), body, { Prefer: 'return=minimal' });
    if (r.code >= 300) throw new Error(field + ' ' + r.code + ' ' + String(r.text || '').slice(0, 160));
    dbBump_();
  } catch (e) { dbWarn_('write ' + field + ' for ' + email, e); }
}
function dbPersonId_(email) {
  var r = sbFetch_('GET', 'people?select=id&email=eq.' + encodeURIComponent(email));
  return r.code === 200 && r.json && r.json[0] ? r.json[0].id : null;
}
function dbSetOffers_(email, value) {
  try {
    var raw = String(value == null ? '' : value).trim(), ids = [];
    if (raw && !/^none$/i.test(raw)) raw.split(',').forEach(function (n) { var id = DB_OFFER_ID[n.trim().toLowerCase()]; if (id && ids.indexOf(id) === -1) ids.push(id); });
    if (!raw) return;   // blank = never set: leave the database as it is
    var pid = dbPersonId_(email); if (!pid) throw new Error('no person row');
    var d = sbFetch_('DELETE', 'person_offers?person_id=eq.' + pid); if (d.code >= 300) throw new Error('clear ' + d.code);
    if (ids.length) { var p = sbFetch_('POST', 'person_offers', ids.map(function (id) { return { person_id: pid, offer_id: id }; }), { Prefer: 'return=minimal' }); if (p.code >= 300) throw new Error('add ' + p.code + ' ' + String(p.text || '').slice(0, 120)); }
    dbBump_();
  } catch (e) { dbWarn_('write offers for ' + email, e); }
}
/** A new login (appendObj_('Users', …)). Offers: none given = HGM Leads, as at import (Partner logins get theirs on save). */
function dbAfterUserAdd_(obj) {
  try {
    var email = cleanEmail_(obj.Email); if (!email) return;
    var status = USER_STATUS.indexOf(String(obj.Status || '').trim()) !== -1 ? String(obj.Status).trim() : 'Active', role = String(obj.Role || 'Rep').trim();
    var t = function (x) { x = String(x == null ? '' : x).trim(); return x || null; };
    var row = { email: email, name: t(obj.Name) || email, phone: t(obj.Phone), role: role, status: status, call_list_tab: t(obj['Call list tab']), notes: t(obj.Notes), push_id: null };
    var r = sbFetch_('POST', 'people?on_conflict=email', [row], { Prefer: 'resolution=merge-duplicates,return=minimal' });
    if (r.code >= 300) throw new Error('add ' + r.code + ' ' + String(r.text || '').slice(0, 160));
    if (String(obj.Offers || '').trim()) dbSetOffers_(email, obj.Offers);
    else if (role.indexOf('Partner') !== 0) dbSetOffers_(email, 'HGM Leads');
    dbBump_();
  } catch (e) { dbWarn_('add login ' + obj.Email, e); }
}
/** Called from log_: the actions in DB_AUDIT also go to the database's audit_log. */
function dbAudit_(who, action, details) {
  if (DB_AUDIT.indexOf(action) === -1) return;
  try { sbFetch_('POST', 'audit_log', [{ actor: String(who || ''), action: action, details: String(details || '').slice(0, 1000) }], { Prefer: 'return=minimal' }); } catch (e) {}
}
/** One Log line per 10 minutes when the database misbehaves (the portal carries on with the sheet). */
function dbWarn_(what, e) {
  console.error('db: ' + what + ': ' + (e && e.message || e));
  try { var c = CacheService.getScriptCache(); if (c.get('dbwarn')) return; c.put('dbwarn', '1', 600); } catch (e2) {}
  try { appendRow_('Log', [new Date(), 'system', 'db problem', (what + ': ' + String(e && e.message || e)).slice(0, 300)]); } catch (e3) {}
}

/* ---- checks and the switch (run from the editor) ---- */
/** Sheet vs database, field by field. Logger shows the differences. Returns { ok, people, diffs: [...] }. */
function dbCompare() {
  DB_MEMO = null; try { CacheService.getScriptCache().remove(DB_CK); } catch (e) {}
  var m = dbPeople_(); if (!m) { Logger.log('STOP: database not readable'); return { ok: false, error: 'database not readable' }; }
  var rows = tableRaw_('Users'), diffs = [], seen = {}, norm = function (x) { return String(x == null ? '' : x).trim(); };
  rows.forEach(function (u) {
    var e = cleanEmail_(u.Email); if (!e) return; seen[e] = 1;
    var p = m[e]; if (!p) { diffs.push(e + ': not in the database'); return; }
    [['Status', p.status], ['Role', p.role], ['Name', p.name], ['Call list tab', p.tab], ['Phone', p.phone], ['Notes', p.notes]].forEach(function (f) {
      var a = norm(u[f[0]]), b = norm(f[1]);
      if (f[0] === 'Status' && !a) a = 'Active';
      if (f[0] === 'Role' && !a) a = 'Rep';
      if (f[0] === 'Phone') { a = a.replace(/\s/g, ''); b = b.replace(/\s/g, ''); }
      if (f[0] === 'Name' && !a) return;
      if (a !== b) diffs.push(e + ': ' + f[0] + ' sheet "' + a.slice(0, 40) + '" / db "' + b.slice(0, 40) + '"');
    });
    var so = norm(u.Offers);
    if (so && norm(u.Status) !== 'Left') {
      var want = (/^none$/i.test(so) ? [] : so.split(',').map(function (n) { return DB_OFFER_ID[n.trim().toLowerCase()]; }).filter(String)).sort().join(','), got = p.offers.slice().sort().join(',');
      if (want !== got) diffs.push(e + ': Offers sheet "' + so + '" / db "' + got + '"');
    }
    if (norm(u.Status) === 'Left' && p.offers.length) diffs.push(e + ': Left but still on ' + p.offers.join(','));
  });
  Object.keys(m).forEach(function (e) { if (!seen[e]) diffs.push(e + ': in the database, not in the sheet'); });
  Logger.log('people sheet ' + rows.length + ' / db ' + Object.keys(m).length + ' · differences ' + diffs.length + (diffs.length ? '\n' + diffs.join('\n') : ''));
  return { ok: diffs.length === 0, people: rows.length, diffs: diffs };
}
/** Read-only: what a few portal reads look like from the database vs the sheet. */
function dbSelfTest() {
  DB_REQ = true; DB_MEMO = null;
  var a = tableRaw_('Users'), b = table_('Users'), act = function (x) { return x.filter(function (u) { return u.Status === 'Active'; }).length; };
  var me = findUser_(ADMIN_EMAIL);
  Logger.log('sheet: ' + a.length + ' logins, ' + act(a) + ' active · database mode: ' + b.length + ' logins, ' + act(b) + ' active · admin found: ' + !!me + ' · switch: ' + (PropertiesService.getScriptProperties().getProperty('DB_PEOPLE') || 'off') + ' · mirror triggers: ' + ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'sbMirror'; }).length + ' · left_at column: ' + (sbFetch_('GET', 'people?select=left_at&limit=1').code === 200 ? 'yes' : 'NO'));
  DB_REQ = false;
}
/** THE SWITCH (Harvey's OK): the database becomes the source for people/offers, and the 10-minute sheet mirror stops. */
function dbSwitchOn() {
  sbMirror();   // last copy from the sheet, so both start identical
  var c = dbCompare(); if (!c.ok) { Logger.log('NOT SWITCHED: ' + c.diffs.length + ' differences (see above).'); return; }
  removeSbMirror();
  PropertiesService.getScriptProperties().setProperty('DB_PEOPLE', 'on'); dbBump_();
  log_('claude', 'database switch', 'people + offers + mark as left now read from the database; mirror removed');
  try { sbFetch_('POST', 'audit_log', [{ actor: 'claude', action: 'database switch', details: 'people/offers/mark-as-left read from the database; sheet mirror removed' }]); } catch (e) {}
  Logger.log('SWITCHED ON. Mirror triggers left: ' + ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'sbMirror'; }).length);
}
/** Rollback: back to reading the sheet (the sheet has every change, so nothing is lost). Mirror back on. */
function dbSwitchOff() {
  PropertiesService.getScriptProperties().setProperty('DB_PEOPLE', 'off'); dbBump_();
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'sbMirror'; })) installSbMirror();
  try { removeDbLeadsMirror(); } catch (e) {}   // the full mirror covers leads again
  log_('claude', 'database switch', 'OFF: reading the sheet again; mirror back on');
  Logger.log('SWITCHED OFF.');
}

/* ---- step 3 groundwork (3 Dec, Harvey: "safe first chunk") ---- */
/** Read-only: the columns of the database tables used by the leads step. */
function dbSchema() {
  var r = sbFetch_('GET', '');
  var d = (r.json && (r.json.definitions || (r.json.components && r.json.components.schemas))) || {};
  ['leads', 'lead_events', 'calls', 'people'].forEach(function (t) {
    var p = d[t] && d[t].properties; Logger.log(t + ': ' + (p ? Object.keys(p).map(function (k) { return k + (p[k].format ? ':' + p[k].format : ''); }).join(', ') : 'not found (' + r.code + ')'));
  });
}

/** Leads keep being copied (sheet -> database) every 10 min after the people switch: leads + Nuvora (upserts only, never deletes)
    and new lead lines from the portal Log -> lead_events. People are NOT copied (the database owns them now). */
function dbLeadsMirror() {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  try { SB_QUIET = true; sbImportLeadsGo(); sbImportNuvoraGo(); dbImportLogEvents(); }
  catch (e) { dbWarn_('leads mirror', e); }
  finally { lock.releaseLock(); }
}
function installDbLeadsMirror() {
  if (ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'dbLeadsMirror'; })) { Logger.log('already on'); return; }
  ScriptApp.newTrigger('dbLeadsMirror').timeBased().everyMinutes(10).create(); Logger.log('leads mirror on (every 10 min)');
}
function removeDbLeadsMirror() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dbLeadsMirror') ScriptApp.deleteTrigger(t); }); Logger.log('leads mirror off');
}
/** Every lead id in the database (paged: the database hands back 1,000 rows at a time). */
function dbLeadIds_() {
  var ids = {};
  for (var off = 0; off < 100000; off += 1000) {
    var r = sbFetch_('GET', 'leads?select=lead_id&order=lead_id&limit=1000&offset=' + off);
    if (r.code !== 200) throw new Error('lead ids ' + r.code);
    r.json.forEach(function (x) { ids[x.lead_id] = 1; }); if (r.json.length < 1000) break;
  }
  return ids;
}
/** Pure: Log rows -> lead_events rows. Only rows whose details name a lead that is in the database; newer than `after`. */
function dbLogToEvents_(rows, ids, pid, after) {
  var out = [], re = /\b(L\d{1,5}|GA\d{2,5}|TEST\d*)\b/g;
  rows.forEach(function (r) {
    var at = r[0] instanceof Date ? r[0] : new Date(r[0]); if (isNaN(at.getTime()) || (after && at.getTime() <= after)) return;
    var who = String(r[1] || '').trim().toLowerCase(), action = String(r[2] || '').trim(), det = String(r[3] || ''), seen = {}, m;
    if (!action) return;
    re.lastIndex = 0;
    while ((m = re.exec(det))) {
      var id = m[1]; if (seen[id] || !ids[id]) continue; seen[id] = 1;
      out.push({ lead_id: id, person_id: pid[who] || null, type: action, details: { src: 'log', who: who, text: det.slice(0, 300) }, at: at.toISOString() });
    }
  });
  return out;
}
/** Log tab -> lead_events. First run copies everything; later runs only lines newer than the last copied one. */
function dbImportLogEvents() {
  var sh = sheet_('Log'); if (!sh || sh.getLastRow() < 2) return;
  var last = sbFetch_('GET', 'lead_events?select=at&details-%3E%3Esrc=eq.log&order=at.desc&limit=1');
  if (last.code !== 200) throw new Error('lead_events read ' + last.code + ' ' + String(last.text || '').slice(0, 120));
  var after = last.json[0] ? new Date(last.json[0].at).getTime() : 0;
  var pr = sbFetch_('GET', 'people?select=id,email&limit=2000'), pid = {};
  (pr.json || []).forEach(function (p) { pid[String(p.email).toLowerCase()] = p.id; });
  var ev = dbLogToEvents_(sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues(), dbLeadIds_(), pid, after);
  for (var i = 0; i < ev.length; i += 500) { var r = sbFetch_('POST', 'lead_events', ev.slice(i, i + 500), { Prefer: 'return=minimal' }); if (r.code >= 300) throw new Error('lead_events add ' + r.code + ' ' + String(r.text || '').slice(0, 160)); }
  if (!SB_QUIET || ev.length) Logger.log('lead_events from the Log: ' + ev.length + ' new (after ' + (after ? new Date(after).toISOString() : 'start') + ') | DB now: ' + sbCount_('lead_events'));
  return ev.length;
}
