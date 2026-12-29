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
var DB_OFFER_NAME = { hgm: 'HGM Leads', nuvora: 'Nuvora Scaling', garrard: 'Garrard Construction', receptionist: 'AI Receptionist' };   // 15 Dec: + AI Receptionist
var DB_OFFER_ID = { 'hgm leads': 'hgm', 'nuvora scaling': 'nuvora', 'garrard construction': 'garrard', 'ai receptionist': 'receptionist' };   // a partner added later MUST be added here + to offers (else its tick silently drops)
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
    var unknown = [];
    if (raw && !/^none$/i.test(raw)) raw.split(',').forEach(function (n) { var id = DB_OFFER_ID[n.trim().toLowerCase()]; if (!id && n.trim()) unknown.push(n.trim()); if (id && ids.indexOf(id) === -1) ids.push(id); });
    if (unknown.length) dbWarn_('offers for ' + email, new Error('no database offer for: ' + unknown.join(', ') + ' (add it to DB_OFFER_ID + the offers table)'));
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
  ['leads', 'lead_events', 'calls', 'people', 'settings', 'offer_terms', 'offers', 'audit_log'].forEach(function (t) {
    var p = d[t] && d[t].properties; Logger.log(t + ': ' + (p ? Object.keys(p).map(function (k) { return k + (p[k].format ? ':' + p[k].format : ''); }).join(', ') : 'not found (' + r.code + ')'));
  });
}

/** Leads keep being copied (sheet -> database) every 10 min after the people switch: leads + Nuvora (upserts only, never deletes)
    and new lead lines from the portal Log -> lead_events. People are NOT copied (the database owns them now). */
function dbLeadsMirror() {
  var busy = CacheService.getScriptCache(); if (busy.get('dbm_busy')) return; busy.put('dbm_busy', '1', 420);   // NOT the script lock (29 Dec 2026): this takes over a minute, and every save in the portal waits on that
  try {
    SB_QUIET = true;
    var b = sbBuildLeads_(), d = dbLeadsDrift_(b.rows);
    for (var i = 0; i < b.rows.length; i += 300) { var r = sbFetch_('POST', 'leads?on_conflict=lead_id', b.rows.slice(i, i + 300), { Prefer: 'resolution=merge-duplicates,return=minimal' }); if (r.code >= 300) throw new Error('leads copy ' + r.code + ' ' + String(r.text || '').slice(0, 160)); }
    sbImportNuvoraGo(); dbImportLogEvents();
    try { dbCopyExtras(); } catch (e2) { dbWarn_('extras copy', e2); }
    dbDriftNote_(d);
  } catch (e) { dbWarn_('leads mirror', e); }
  finally { busy.remove('dbm_busy'); }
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


/* ---- step 3a: the portal writes a lead to the database the moment it changes (3 Dec) ----
   json_ (the one exit of every portal request) calls dbAfterAction_: after a successful lead action the changed row(s)
   are read back from the sheet and copied to the database (same shape as the 10-minute copy). Never stops the reply. */
var DB_LASTREQ = null, DB_ME = null;
var DB_LEAD_ACTIONS = ['saveLead', 'bookNow', 'closerLog', 'cz2Log', 'cz2Take', 'cz2Give', 'cz2Wa', 'cz2Reply', 'cz2Approve'];
function dbAfterAction_(o) {
  var q = DB_LASTREQ; DB_LASTREQ = null;
  try {
    if (!q || !o || o.ok === false) return;
    var a = String(q.action || '');
    if (DB_LEAD_ACTIONS.indexOf(a) !== -1 && q.tab && q.id) dbSyncLeads_(q.tab, [q.id]);
    else if (a === 'getLeads' && DB_ME) { var u = findUser_(DB_ME.Email), t = u && String(u['Call list tab'] || '').trim(); if (t) dbSyncLeads_(t, null); dbSyncLeads_(POOL_TAB, null); }
  } catch (e) { dbWarn_('lead copy after ' + (q && q.action), e); }
}
/** Owner (person id) for a call-list tab: same rules as the 10-minute copy. Cached 10 min. */
function dbOwnerOf_(tab) {
  var c = CacheService.getScriptCache(), hit = c.get('dbown'), m;
  if (hit) m = JSON.parse(hit); else {
    var pr = sbFetch_('GET', 'people?select=id,name,call_list_tab&limit=2000'); if (pr.code !== 200) throw new Error('people ' + pr.code);
    m = { tab: {}, first: {} };
    pr.json.forEach(function (p) { if (p.call_list_tab) m.tab[String(p.call_list_tab).toLowerCase().trim()] = p.id; var f = String(p.name || '').toLowerCase().trim().split(' ')[0]; if (f) (m.first[f] = m.first[f] || []).push(p.id); });
    try { c.put('dbown', JSON.stringify(m), 600); } catch (e) {}
  }
  var low = String(tab).toLowerCase().trim(); if (low === 'lead pool') return null;
  var base = low.replace(/\s*\d+$/, '').trim(), o = m.tab[low] || m.tab[base] || null;
  if (!o && m.first[base] && m.first[base].length === 1) o = m.first[base][0];
  return o;
}
/** Pure: one sheet row -> one leads row (same shape as sbBuildLeads_). */
function dbLeadRow_(hd, r, tab, owner) {
  var cId = hd.indexOf('Lead ID'), id = String(r[cId] || '').trim(); if (!id) return null;
  var data = {};
  for (var j = 0; j < hd.length; j++) { var x = r[j]; if (x === '' || x === null || x === undefined || !hd[j]) continue; x = sbIso_(x); if (typeof x === 'string' && x.length > 5000) x = x.substr(0, 5000); data[hd[j]] = x; }
  var g = function (k) { var c = hd.indexOf(k); return c >= 0 && r[c] !== '' && r[c] !== null && r[c] !== undefined ? String(r[c]) : null; };
  return { lead_id: id, offer_id: 'hgm', tab: tab, owner_id: owner, business: g('Business'), trade: g('Trade'), town: g('Town'), phone: g('Phone'), outcome: g('Outcome'), data: data };
}
/** Copies these lead ids (or the whole tab when ids is null) from one Call Lists tab to the database. */
function dbSyncLeads_(tab, ids) {
  tab = String(tab || '').trim(); if (!tab) return 0;
  var low = tab.toLowerCase(); if (SB_SKIP_TABS.indexOf(low) >= 0 || low === 'binned') return 0;
  var sh = SpreadsheetApp.openById(CALL_LISTS_ID).getSheetByName(tab); if (!sh) return 0;
  var lr = sh.getLastRow(), lc = sh.getLastColumn(); if (lr < 2 || !lc) return 0;
  var hd = sh.getRange(1, 1, 1, lc).getValues()[0].map(function (x) { return String(x).trim(); }), cId = hd.indexOf('Lead ID'); if (cId < 0) return 0;
  var owner = dbOwnerOf_(tab), vals = [];
  if (ids) {
    var want = {}; ids.forEach(function (x) { want[String(x).trim()] = 1; });
    sh.getRange(2, cId + 1, lr - 1, 1).getValues().forEach(function (x, i) { if (want[String(x[0]).trim()]) vals.push(sh.getRange(i + 2, 1, 1, lc).getValues()[0]); });
  } else vals = sh.getRange(2, 1, lr - 1, lc).getValues();
  var rows = vals.map(function (r) { return dbLeadRow_(hd, r, tab, owner); }).filter(Boolean);
  for (var i = 0; i < rows.length; i += 300) { var p = sbFetch_('POST', 'leads?on_conflict=lead_id', rows.slice(i, i + 300), { Prefer: 'resolution=merge-duplicates,return=minimal' }); if (p.code >= 300) throw new Error('lead copy ' + p.code + ' ' + String(p.text || '').slice(0, 160)); }
  return rows.length;
}

/* ---- drift: what the 10-minute copy finds different = what the instant copies missed (3c evidence) ---- */
function dbCanon_(o) { if (o === null || o === undefined) return ''; if (typeof o !== 'object') return String(o); return Object.keys(o).sort().map(function (k) { return k + '=' + dbCanon_(o[k]); }).join('|'); }
/** Pure: sheet rows vs database rows -> { leads: n changed, fresh: n new, cols: { column: n } }. */
function dbDriftCount_(rows, dbRows) {
  var by = {}, out = { leads: 0, fresh: 0, cols: {} };
  dbRows.forEach(function (x) { by[x.lead_id] = x; });
  rows.forEach(function (r) {
    var d = by[r.lead_id]; if (!d) { out.fresh++; return; }
    var diff = [];
    if (String(d.tab || '') !== String(r.tab || '')) diff.push('(tab)');
    if (String(d.owner_id || '') !== String(r.owner_id || '')) diff.push('(owner)');
    var a = r.data || {}, b = d.data || {}, keys = {}; Object.keys(a).forEach(function (k) { keys[k] = 1; }); Object.keys(b).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) { if (k.charAt(0) === '_') return; if (dbCanon_(a[k]) !== dbCanon_(b[k])) diff.push(k); });
    if (diff.length) { out.leads++; diff.forEach(function (k) { out.cols[k] = (out.cols[k] || 0) + 1; }); }
  });
  return out;
}
function dbLeadsDrift_(rows) {
  var db = [];
  for (var off = 0; off < 100000; off += 1000) {
    var r = sbFetch_('GET', 'leads?select=lead_id,tab,owner_id,data&offer_id=eq.hgm&order=lead_id&limit=1000&offset=' + off);
    if (r.code !== 200) throw new Error('drift read ' + r.code); db = db.concat(r.json); if (r.json.length < 1000) break;
  }
  return dbDriftCount_(rows, db);
}
/** Keeps a running tally per day in Script property DB_DRIFT (last 14 days). dbDriftReport() shows it. */
function dbDriftNote_(d) {
  if (!d) return;
  var p = PropertiesService.getScriptProperties(), all = {}; try { all = JSON.parse(p.getProperty('DB_DRIFT') || '{}'); } catch (e) {}
  var day = Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd'), t = all[day] || { runs: 0, leads: 0, fresh: 0, cols: {} };
  t.runs++; t.leads += d.leads; t.fresh += d.fresh; Object.keys(d.cols).forEach(function (k) { t.cols[k] = (t.cols[k] || 0) + d.cols[k]; });
  all[day] = t; Object.keys(all).sort().slice(0, -14).forEach(function (k) { delete all[k]; });
  p.setProperty('DB_DRIFT', JSON.stringify(all));
}
function dbDriftReport() {
  var all = {}; try { all = JSON.parse(PropertiesService.getScriptProperties().getProperty('DB_DRIFT') || '{}'); } catch (e) {}
  Object.keys(all).sort().forEach(function (k) { var t = all[k], top = Object.keys(t.cols).sort(function (a, b) { return t.cols[b] - t.cols[a]; }).slice(0, 12).map(function (c) { return c + ' ' + t.cols[c]; });
    Logger.log(k + ': ' + t.runs + ' copies, ' + t.leads + ' leads the instant copy missed, ' + t.fresh + ' new · by column: ' + (top.join(', ') || 'none')); });
}

/* ---- extras copied every 10 minutes (3 Dec): team tree, Nuvora dialler setup, notification queue, deal terms ----
   Sheets stay the source; these tables are replaced with the sheet's current rows each run (people.parent_id is only
   changed where the team map says something different). Tables: db-sql/2026-12-03-extras.sql. */
function dbTabRows_(ss, name) {
  var sh = ss.getSheetByName(name); if (!sh || sh.getLastRow() < 2) return [];
  var v = sh.getDataRange().getValues(), hd = v[0].map(function (x) { return String(x).trim(); });
  return v.slice(1).filter(function (r) { return r.join('') !== ''; }).map(function (r, i) { var o = { _row: i + 2 }; hd.forEach(function (h, j) { if (h) o[h] = r[j]; }); return o; });
}
function dbJson_(o) { var d = {}; Object.keys(o).forEach(function (k) { if (k.charAt(0) === '_' || o[k] === '' || o[k] === null || o[k] === undefined) return; d[k] = sbIso_(o[k]); }); return d; }
function dbReplace_(table, keyCol, rows) {
  var d = sbFetch_('DELETE', table + '?' + keyCol + '=not.is.null'); if (d.code >= 300) throw new Error(table + ' clear ' + d.code + ' ' + String(d.text || '').slice(0, 120));
  for (var i = 0; i < rows.length; i += 300) { var p = sbFetch_('POST', table, rows.slice(i, i + 300), { Prefer: 'return=minimal' }); if (p.code >= 300) throw new Error(table + ' add ' + p.code + ' ' + String(p.text || '').slice(0, 160)); }
  return rows.length;
}
/** Pure: team map rows + people -> { rows for team_map, parent changes { personId: parentId|null } }. */
function dbTeamTree_(tm, people) {
  var byName = {}, byFirst = {};
  people.forEach(function (p) { var n = String(p.name || '').trim().toLowerCase(); if (n) byName[n] = p.id; var f = n.split(/\s+/)[0]; if (f) (byFirst[f] = byFirst[f] || []).push(p.id); });
  var find = function (n) { n = String(n || '').trim().toLowerCase(); if (!n) return null; if (byName[n]) return byName[n]; var c = byFirst[n.split(/\s+/)[0]]; return c && c.length === 1 && n.split(/\s+/).length === 1 ? c[0] : null; };
  var rows = [], parents = {};
  tm.forEach(function (r) {
    var name = String(r['Name'] || '').trim(); if (!name) return;
    var pid = find(name), up = String(r['Sits under'] || '').trim(), par = up ? find(up) : null;
    rows.push({ name: name, sits_under: up || null, person_id: pid, parent_id: par, data: dbJson_(r) });
    if (pid && pid !== par) parents[pid] = par;
  });
  return { rows: rows, parents: parents };
}
function dbCopyExtras() {
  var out = {}, portal = SpreadsheetApp.getActive(), nv = SpreadsheetApp.openById(DIALLER_SHEET_ID), t = function (x) { x = String(x == null ? '' : x).trim(); return x || null; };
  // team tree
  var pr = sbFetch_('GET', 'people?select=id,name,parent_id&limit=2000'); if (pr.code !== 200) throw new Error('people ' + pr.code);
  var tree = dbTeamTree_(dbTabRows_(portal, 'Team map'), pr.json), cur = {}; pr.json.forEach(function (p) { cur[p.id] = p.parent_id || null; });
  out.team = dbReplace_('team_map', 'name', tree.rows); out.parentsChanged = 0;
  Object.keys(tree.parents).forEach(function (id) { if (cur[id] === tree.parents[id]) return; var r = sbFetch_('PATCH', 'people?id=eq.' + id, { parent_id: tree.parents[id] }, { Prefer: 'return=minimal' }); if (r.code < 300) out.parentsChanged++; });
  // Nuvora dialler setup
  out.dialers = dbReplace_('dialers', 'name', dbTabRows_(nv, 'Dialers').filter(function (r) { return t(r['Name']); }).map(function (r) {
    return { name: t(r['Name']), email: t(String(r['Email'] || '').toLowerCase()), on_trial: r['On trial'] === true || /^(true|yes)$/i.test(String(r['On trial'])), us_number: t(r['US number']), data: dbJson_(r) }; }));
  out.numbers = dbReplace_('phone_numbers', 'number', dbTabRows_(nv, 'Numbers').filter(function (r) { return t(r['Number']); }).map(function (r) {
    return { number: t(r['Number']), state: t(r['State']), use: t(r['Use']), data: dbJson_(r) }; }));
  var st = dbTabRows_(nv, 'Settings').filter(function (r) { var k = t(r['Setting']); return k && !/key|token|secret|password/i.test(k); }).map(function (r) { return { key: 'nuvora: ' + t(r['Setting']), value: String(r['Value'] == null ? '' : sbIso_(r['Value'])) }; });
  if (st.length) { var sp = sbFetch_('POST', 'settings?on_conflict=key', st, { Prefer: 'resolution=merge-duplicates,return=minimal' }); if (sp.code >= 300) throw new Error('settings ' + sp.code); }
  out.settings = st.length;
  // notification queue
  out.push = dbReplace_('push_queue', 'id', dbTabRows_(portal, 'Push queue').map(function (r) {
    var w = r['When'] instanceof Date ? r['When'].toISOString() : null;
    return { sheet_row: r._row, queued_at: w, recipient: t(r['To']), title: t(r['Title']), body: t(r['Body']), url: t(r['URL']), any_hour: r['Any hour'] === true, sent: t(r['Sent'] instanceof Date ? r['Sent'].toISOString() : r['Sent']) }; }));
  // deal terms (Harvey-only columns on Partners; empty until he OKs the wording)
  var terms = dbTabRows_(portal, 'Partners').map(function (r) { var id = DB_OFFER_ID[String(r['Name'] || '').trim().toLowerCase()]; return id ? { offer_id: id, rep_pay: t(r['Rep pay']), maystone_gets: t(r['Maystone gets']), agreement_signed: t(r['Agreement signed']) } : null; }).filter(Boolean);
  if (terms.length) { var tp = sbFetch_('POST', 'offer_terms?on_conflict=offer_id', terms, { Prefer: 'resolution=merge-duplicates,return=minimal' }); if (tp.code >= 300) throw new Error('offer_terms ' + tp.code + ' ' + String(tp.text || '').slice(0, 120)); }
  out.terms = terms.length;
  if (!SB_QUIET) Logger.log('extras copied: ' + JSON.stringify(out));
  return out;
}

/* ---- Step 3d, part 1 (4 Dec): the rep's lead LIST read from the database. login-test only (db: 1) until Harvey says switch. ----
   The sheet stays the source: every writer writes the sheet first and copies to the database (3a/3b).
   Safety: reads the sheet's Lead ID column (one thin column) for row numbers + to catch moves/deletes, takes every other
   column from the database. Any lead the database doesn't have, or any error = the old sheet read (nothing changes for the rep).
   Off switch: Script property DB_LEADS = off. Code.gs leads_() first line:
     if (dbLeadsOn_()) { var dbr = null; try { dbr = dbLeads_(me, tab); } catch (e) { dbWarn_('leads read', e); } if (dbr) return dbr; } */
function dbLeadsOn_() {
  if (!DB_REQ) return false;
  try { return PropertiesService.getScriptProperties().getProperty('DB_LEADS') !== 'off'; } catch (e) { return false; }
}
var DB_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/;
/** A database value back to what leadVal_ gives for the sheet cell. */
function dbLeadVal_(x) {
  if (x === null || x === undefined) return '';
  if (typeof x === 'string' && DB_ISO.test(x)) { var d = new Date(x); return isNaN(d.getTime()) ? x : leadVal_(d); }
  return x;
}
function dbLeadsByTab_(tab) {
  var m = {};
  for (var off = 0; off < 20000; off += 1000) {
    var r = sbFetch_('GET', 'leads?select=lead_id,data&tab=eq.' + encodeURIComponent(tab) + '&order=lead_id&limit=1000&offset=' + off);
    if (r.code !== 200 || !Array.isArray(r.json)) throw new Error('leads ' + r.code);
    r.json.forEach(function (x) { m[String(x.lead_id).trim()] = x.data || {}; }); if (r.json.length < 1000) break;
  }
  return m;
}
/** Same shape as leads_(). Returns null when it can't be trusted (then leads_ reads the sheet as before). */
function dbLeads_(me, tab) {
  var t = leadTab_(me, tab); if (t.error) return null;
  var sh = t.sh, lr = sh.getLastRow(), lc = sh.getLastColumn(); if (lr < 2) return null;
  var head = sh.getRange(1, 1, 1, lc).getValues()[0].map(String), ids = sh.getRange(1, 1, lr, 1).getValues();
  var db = dbLeadsByTab_(t.name), out = [];
  for (var i = 1; i < ids.length; i++) {
    var id = String(ids[i][0]).trim(); if (!id) continue;
    var d = db[id]; if (!d) return null;   // database is behind: use the sheet this time
    var o = { _row: i + 1 }; head.forEach(function (h) { if (h) o[h] = dbLeadVal_(d[h]); }); o[head[0]] = ids[i][0]; out.push(o);
  }
  var tabs = isStaff_(me) ? SpreadsheetApp.openById(CALL_LISTS_ID).getSheets().map(function (s) { return s.getName(); }).filter(function (n) { return n !== 'Summary' && !(isManager_(me) && n === adminTab_()); }) : [];
  return { ok: true, tab: t.name, tabs: tabs, head: head, editable: Object.keys(LEAD_EDIT), leads: out, src: 'db' };
}
/** Editor check (read-only): every rep tab read both ways; logs leads + fields that differ. */
function dbLeadsCompare() {
  var was = DB_REQ; DB_REQ = true; var rep = [], tot = { tabs: 0, leads: 0, fallback: 0, leadDiff: 0, fieldDiff: 0 }, fields = {};
  try {
    repTabs_().forEach(function (sh) {
      var fake = { Email: ADMIN_EMAIL, Role: 'Admin' }; DB_REQ = false; var a = leads_(fake, sh.getName()); DB_REQ = true; var b = dbLeads_(fake, sh.getName()); tot.tabs++;
      if (!a.ok) return; if (!b) { tot.fallback++; rep.push(sh.getName() + ': database behind (would read sheet)'); return; }
      var byId = {}; b.leads.forEach(function (o) { byId[String(o[a.head[0]])] = o; }); var nd = 0;
      a.leads.forEach(function (o) { tot.leads++; var x = byId[String(o[a.head[0]])], bad = 0;
        a.head.forEach(function (h) { if (!h) return; var p = o[h] === '' || o[h] === null ? '' : String(o[h]), q = !x || x[h] === '' || x[h] === null ? '' : String(x[h]); if (p !== q) { bad++; fields[h] = (fields[h] || 0) + 1; } });
        if (bad) { nd++; tot.leadDiff++; tot.fieldDiff += bad; } });
      if (nd) rep.push(sh.getName() + ': ' + nd + ' leads differ');
    });
  } finally { DB_REQ = was; }
  console.log(JSON.stringify({ tot: tot, fields: fields, tabs: rep })); return { tot: tot, fields: fields, tabs: rep };
}
/** Editor check (read-only): per tab, how many sheet leads the database lacks for that tab, and whether it has them under another tab. */
function dbLeadsMissing() {
  var all = {};
  for (var off = 0; off < 100000; off += 1000) { var r = sbFetch_('GET', 'leads?select=lead_id,tab&order=lead_id&limit=1000&offset=' + off); if (r.code !== 200) throw new Error('leads ' + r.code); r.json.forEach(function (x) { all[String(x.lead_id).trim()] = x.tab; }); if (r.json.length < 1000) break; }
  var out = [];
  repTabs_().forEach(function (sh) {
    var lr = sh.getLastRow(); if (lr < 2) { out.push(sh.getName() + ': empty'); return; }
    var ids = sh.getRange(2, 1, lr - 1, 1).getValues().map(function (x) { return String(x[0]).trim(); }).filter(String), none = 0, other = 0, ex = {};
    ids.forEach(function (id) { var t = all[id]; if (t === undefined) none++; else if (t !== sh.getName()) { other++; ex[t] = (ex[t] || 0) + 1; } });
    if (none || other) out.push(sh.getName() + ': ' + ids.length + ' leads, ' + none + ' not in db, ' + other + ' under another tab ' + JSON.stringify(ex));
  });
  console.log(JSON.stringify(out)); return out;
}

/* ---- One-off 4 Dec: duplicate Lead IDs (claude/systems/duplicate-leads-2026-12-04.md). Harvey's OK 4 Dec 19:00 ("get it all done").
   Keeps Kyle's rows (he called them) and the first pool copy of the pool-only ones. MOVES the extra UNTOUCHED copies
   (Called (tick) and Outcome blank) from Lead pool and Elliot to a new tab "Duplicates moved 4 Dec" (column A = Moved from,
   so no code treats it as a rep tab). Nothing is deleted without its copy written first. Dry run first. */
var DUP_POOL_ONLY = ['L1717', 'L254', 'L277', 'L281', 'L285', 'L289', 'L074', 'L242', 'L246', 'L250'];
var DUP_KYLE = ['L1290', 'L1292', 'L1294', 'L1298', 'L1300', 'L1302', 'L1304', 'L1242', 'L1248', 'L1250', 'L1252', 'L1254', 'L1256', 'L1258', 'L1260', 'L1262', 'L1266', 'L1282', 'L1284', 'L1286'];
function dbDupMoveDry() { return dbDupMove_(true); }
function dbDupMoveGo() { return dbDupMove_(false); }
function dbDupMove_(dry) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.openById(CALL_LISTS_ID), plan = [], skipped = [];
    var kyle = ss.getSheetByName('Kyle'), kIds = {}; kyle.getRange(2, 1, kyle.getLastRow() - 1, 1).getValues().forEach(function (x) { kIds[String(x[0]).trim()] = 1; });
    var notKyle = DUP_KYLE.filter(function (id) { return !kIds[id]; }); if (notKyle.length) throw new Error('not on Kyle any more: ' + notKyle.join(','));
    ['Lead pool', 'Elliot'].forEach(function (tab) {
      var sh = ss.getSheetByName(tab); if (!sh) return;
      var lr = sh.getLastRow(), lc = sh.getLastColumn(), v = sh.getRange(1, 1, lr, lc).getValues(), hd = v[0].map(String);
      var cC = hd.indexOf('Called (tick)'), cO = hd.indexOf('Outcome'), seen = {};
      for (var i = 1; i < v.length; i++) {
        var id = String(v[i][0]).trim(); if (!id) continue;
        var move = false;
        if (DUP_KYLE.indexOf(id) !== -1) move = true;
        else if (tab === 'Lead pool' && DUP_POOL_ONLY.indexOf(id) !== -1) { if (seen[id]) move = true; seen[id] = 1; }
        if (!move) continue;
        var touched = (cC >= 0 && String(v[i][cC]).trim() && v[i][cC] !== false) || (cO >= 0 && String(v[i][cO]).trim());
        if (touched) { skipped.push(tab + ' ' + id + ' (has a call logged)'); continue; }
        plan.push({ tab: tab, sh: sh, row: i + 1, id: id, hd: hd, vals: v[i] });
      }
    });
    var by = {}; plan.forEach(function (p) { by[p.tab] = (by[p.tab] || 0) + 1; });
    var res = { dry: dry, moving: plan.length, byTab: by, skipped: skipped };
    if (dry) { console.log(JSON.stringify(res)); return res; }
    var out = ss.getSheetByName('Duplicates moved 4 Dec') || ss.insertSheet('Duplicates moved 4 Dec');
    var hd0 = plan.length ? plan[0].hd : [];
    if (out.getLastRow() === 0) out.appendRow(['Moved from', 'Moved at', 'Why'].concat(hd0));
    var now = new Date();
    plan.forEach(function (p) { out.appendRow([p.tab, now, DUP_KYLE.indexOf(p.id) !== -1 ? 'Copy of a lead on Kyle\'s tab (Kyle called it)' : 'Extra copy in the pool'].concat(p.vals)); });
    SpreadsheetApp.flush();
    if (out.getLastRow() - 1 < plan.length) throw new Error('copies not all written, nothing removed');
    ['Lead pool', 'Elliot'].forEach(function (tab) {   // remove bottom-up so row numbers stay right; re-check the ID before each removal
      plan.filter(function (p) { return p.tab === tab; }).sort(function (a, b) { return b.row - a.row; }).forEach(function (p) {
        if (String(p.sh.getRange(p.row, 1).getValue()).trim() === p.id) p.sh.deleteRow(p.row); else res.skipped.push(tab + ' ' + p.id + ' (row moved, left alone)');
      });
    });
    try { log_(ADMIN_EMAIL, 'duplicates moved', plan.length + ' rows to "Duplicates moved 4 Dec"'); } catch (e) {}
    console.log(JSON.stringify(res)); return res;
  } finally { lock.releaseLock(); }
}

/** 15 Dec one-off (editor): the AI Receptionist offer row in the database. Ticking "AI Receptionist" on a login saved to the
    sheet but not the database (no offer id), so it read back as HGM only. Adds the row (copies 'kind' from the hgm row), then
    re-copies the sheet's Offers cell for anyone on AI Receptionist. Safe to run twice. */
function dbAddRecepOffer() {
  var got = sbFetch_('GET', 'offers?select=*&order=id'), rows = []; try { rows = JSON.parse(got.text || '[]'); } catch (e) {}
  var hgm = rows.filter(function (r) { return r.id === 'hgm'; })[0] || {}, row = { id: 'receptionist', name: 'AI Receptionist' };
  if ('kind' in hgm) row.kind = hgm.kind; if ('active' in hgm) row.active = true;
  var up = sbFetch_('POST', 'offers?on_conflict=id', [row], { Prefer: 'resolution=merge-duplicates,return=minimal' });
  var fixed = [];
  var uv = sheet_('Users').getDataRange().getValues(), oc = uv[0].map(function (x) { return String(x).trim(); }).indexOf('Offers');   // the SHEET cell (table_ reads people through the database)
  for (var i = 1; oc !== -1 && i < uv.length; i++) if (/ai receptionist/i.test(String(uv[i][oc] || ''))) { dbSetOffers_(uv[i][0], uv[i][oc]); fixed.push(cleanEmail_(uv[i][0])); }
  var out = 'offers before: ' + rows.map(function (r) { return r.id; }).join(',') + ' · upsert ' + up.code + ' · re-copied offers for ' + fixed.length + ' login(s)';
  Logger.log(out); return out;
}
/** Editor, read-only: one login's offers in the sheet vs the database, + the latest offer/db log lines. dbWhyOffers() = Jordan (15 Dec). */
function dbWhyOffers(email) {
  email = cleanEmail_(email || 'jsargeant9@outlook.com');
  var sh = sheet_('Users'), v = sh.getDataRange().getValues(), h = v[0].map(function (x) { return String(x).trim(); }), oc = h.indexOf('Offers'), pc = h.indexOf('Partner'), cell = '(no row)';
  for (var i = 1; i < v.length; i++) if (cleanEmail_(v[i][0]) === email) cell = 'row ' + (i + 1) + ' Offers="' + (oc === -1 ? '(no column)' : v[i][oc]) + '" Partner="' + (pc === -1 ? '' : v[i][pc]) + '"';
  var pid = dbPersonId_(email), po = pid ? sbFetch_('GET', 'person_offers?select=offer_id&person_id=eq.' + pid) : { text: '(no person row)' };
  var of = sbFetch_('GET', 'offers?select=id,name');
  var lg = sheet_('Log'), n = lg.getLastRow(), rows = n > 1 ? lg.getRange(Math.max(2, n - 300), 1, Math.min(300, n - 1), Math.min(4, lg.getLastColumn())).getValues() : [];
  var hits = rows.filter(function (r) { var s = r.join(' '); return /offers set|db problem|updated login/i.test(s) && (s.toLowerCase().indexOf(email) !== -1 || /db problem/i.test(s)); }).slice(-8).map(function (r) { return r.join(' | ').slice(0, 220); });
  var out = ['sheet: ' + cell, 'db person ' + pid + ' offers: ' + po.text, 'db offers: ' + of.text, 'log:'].concat(hits).join('\n');
  Logger.log(out); return out;
}
