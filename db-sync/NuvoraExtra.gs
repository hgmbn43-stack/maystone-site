
/* Nuvora dialler only. setCells_ notes every Leads / Leads on hold row it writes (nvxNote_); out_ (the reply of every
   dialler request) sends them all to the database in one go (nvxFlush_). Same shape as the portal's 10-minute copy:
   tab 'Nuvora' / 'Nuvora on hold', offer nuvora, Clinic -> business, City -> town, Status -> outcome (live tab only),
   owner from "Assigned to" (blank = unassigned). Twilio call webhooks and timers are left to the 10-minute copy. */
var NVX_PENDING = {};
var NVX_TABS = { 'Leads': 'Nuvora', 'Leads on hold': 'Nuvora on hold' };
function nvxNote_(sh, head, row) {
  try { var n = sh.getName(); if (!NVX_TABS[n]) return; (NVX_PENDING[n] = NVX_PENDING[n] || { sh: sh, rows: {} }).rows[row] = 1; } catch (e) {}
}
/** Pure: one dialler sheet row -> one leads row. _who = the Assigned to email (owner looked up afterwards). */
function nvxLeadRow_(hd, r, sheetName) {
  var tab = NVX_TABS[sheetName], col = function (h) { return hd.indexOf(h); }, cId = col('Lead ID'), id = cId >= 0 ? String(r[cId] || '').trim() : '';
  if (!tab || !id) return null;
  var data = {};
  for (var j = 0; j < hd.length; j++) { var x = r[j]; if (x === '' || x === null || x === undefined || !hd[j]) continue; x = dbxIso_(x); if (typeof x === 'string' && x.length > 5000) x = x.substr(0, 5000); data[hd[j]] = x; }
  var g = function (h) { var c = col(h); return c >= 0 && r[c] !== '' && r[c] !== null && r[c] !== undefined ? String(r[c]) : null; };
  return { lead_id: id, offer_id: 'nuvora', tab: tab, owner_id: null, business: g('Clinic'), trade: 'Aesthetic clinic', town: g('City'), phone: g('Phone'),
    outcome: tab === 'Nuvora' ? g('Status') : null, data: data, _who: tab === 'Nuvora' ? String(g('Assigned to') || '').trim().toLowerCase() : '' };
}
function nvxPeople_() {
  var c = CacheService.getScriptCache(), hit = c.get('nvxppl'); if (hit) return JSON.parse(hit);
  var r = dbxFetch_('GET', 'people?select=id,email&limit=2000'); if (r.code !== 200) throw new Error('people ' + r.code);
  var m = {}; JSON.parse(r.text).forEach(function (p) { m[String(p.email || '').toLowerCase()] = p.id; });
  try { c.put('nvxppl', JSON.stringify(m), 600); } catch (e) {}
  return m;
}
function nvxFlush_() {
  var pend = NVX_PENDING; NVX_PENDING = {};
  try {
    if (!dbxOn_()) return 0;
    var out = [];
    Object.keys(pend).forEach(function (n) {
      var p = pend[n], lc = p.sh.getLastColumn(), hd = p.sh.getRange(1, 1, 1, lc).getValues()[0].map(function (x) { return String(x).trim(); });
      Object.keys(p.rows).forEach(function (r) { var x = nvxLeadRow_(hd, p.sh.getRange(Number(r), 1, 1, lc).getValues()[0], n); if (x) out.push(x); });
    });
    if (!out.length) return 0;
    var ppl = out.some(function (x) { return x._who; }) ? nvxPeople_() : {};
    out.forEach(function (x) { x.owner_id = x._who ? (ppl[x._who] || null) : null; delete x._who; });
    for (var i = 0; i < out.length; i += 300) { var p2 = dbxFetch_('POST', 'leads?on_conflict=lead_id', out.slice(i, i + 300), 'resolution=merge-duplicates,return=minimal'); if (p2.code >= 300) throw new Error(p2.code + ' ' + String(p2.text).slice(0, 160)); }
    return out.length;
  } catch (e) { console.error('db copy: ' + (e && e.message || e)); return 0; }
}
