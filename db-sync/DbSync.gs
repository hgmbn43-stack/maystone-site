/* ---------------- Database copy for the scripts that aren't the portal (3 Dec 2026) ----------------
   Same file in the view tracker, the sheet script and the Nuvora dialler. Step 3b of claude/systems/leads-write-map.md.
   After a script writes a lead row in the Call Lists sheet, dbxSyncRow_ reads that row back and copies it to the database
   (same shape as the portal's copy, but it never touches the lead's owner). Needs Script properties SUPABASE_URL + SUPABASE_KEY
   (Harvey pastes the key). No key = does nothing. Any error = logged, never stops the script's own work. */
function dbxOn_() { var p = PropertiesService.getScriptProperties(); return !!(p.getProperty('SUPABASE_URL') && p.getProperty('SUPABASE_KEY')); }
function dbxFetch_(method, path, body, prefer) {
  var p = PropertiesService.getScriptProperties(), h = { apikey: p.getProperty('SUPABASE_KEY') };
  if (prefer) h.Prefer = prefer;
  var o = { method: method, headers: h, muteHttpExceptions: true };
  if (body !== undefined) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(p.getProperty('SUPABASE_URL') + '/rest/v1/' + path, o);
  return { code: r.getResponseCode(), text: r.getContentText() };
}
function dbxIso_(v) { return (v instanceof Date && !isNaN(v.getTime())) ? v.toISOString() : v; }
/** Pure: one sheet row -> one leads row (no owner_id, so an upsert leaves the owner as it is). */
function dbxLeadRow_(hd, r, tab) {
  var cId = hd.indexOf('Lead ID'), id = String(r[cId] || '').trim(); if (cId < 0 || !id) return null;
  var data = {};
  for (var j = 0; j < hd.length; j++) { var x = r[j]; if (x === '' || x === null || x === undefined || !hd[j]) continue; x = dbxIso_(x); if (typeof x === 'string' && x.length > 5000) x = x.substr(0, 5000); data[hd[j]] = x; }
  var g = function (k) { var c = hd.indexOf(k); return c >= 0 && r[c] !== '' && r[c] !== null && r[c] !== undefined ? String(r[c]) : null; };
  return { lead_id: id, offer_id: 'hgm', tab: tab, business: g('Business'), trade: g('Trade'), town: g('Town'), phone: g('Phone'), outcome: g('Outcome'), data: data };
}
/** Copies these rows (1-based row numbers) of a Call Lists tab to the database. */
function dbxSyncRows_(sh, rows) {
  try {
    if (!dbxOn_() || !sh || !rows || !rows.length) return 0;
    var lc = sh.getLastColumn(), hd = sh.getRange(1, 1, 1, lc).getValues()[0].map(function (x) { return String(x).trim(); });
    if (hd.indexOf('Lead ID') < 0) return 0;
    var out = rows.map(function (n) { return dbxLeadRow_(hd, sh.getRange(n, 1, 1, lc).getValues()[0], sh.getName()); }).filter(Boolean);
    for (var i = 0; i < out.length; i += 300) { var p = dbxFetch_('POST', 'leads?on_conflict=lead_id', out.slice(i, i + 300), 'resolution=merge-duplicates,return=minimal'); if (p.code >= 300) throw new Error(p.code + ' ' + String(p.text).slice(0, 160)); }
    return out.length;
  } catch (e) { console.error('db copy: ' + (e && e.message || e)); return 0; }
}
function dbxSyncRow_(sh, row) { return dbxSyncRows_(sh, [row]); }
/** Editor check (read-only): is the key there and does the database answer? */
function dbxPing() { if (!dbxOn_()) { Logger.log('No SUPABASE_URL / SUPABASE_KEY in Script properties yet.'); return; } var r = dbxFetch_('GET', 'offers?select=id'); Logger.log('database answered ' + r.code + (r.code === 200 ? ' (OK)' : ': ' + String(r.text).slice(0, 200))); }
