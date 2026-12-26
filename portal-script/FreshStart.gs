/* ---------------- Fresh closing list (26 Dec 2026, Harvey: "remove everything on my closing list going into the new year") ----------------
   Moves every lead that's on the closing list off its rep tab and onto one tab, "Closing list cleared 26 Dec". Nothing is deleted:
   each row is copied across whole, by heading, with the tab it came from, then taken off the rep tab. Paid and finished ones are left alone.
   freshDry() only counts. freshGo() does it. To put one back: copy its row from that tab onto the rep tab it names. */
var FRESH_TAB = 'Closing list cleared 26 Dec', FRESH_OPEN = ['overdue', 'today', 'tried', 'tomorrow', 'later', 'cold', 'quiet', 'chase', 'awaiting', 'notsent'];
function freshDry() { return fresh_(true); }
function freshGo() { return fresh_(false); }
function fresh_(dry) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.openById(CALL_LISTS_ID), rows = czRows_(ss), bySec = {}, want = {}, left = {};
    rows.forEach(function (o) { var s = String(o.section || ''); if (FRESH_OPEN.indexOf(s) === -1) { left[s || 'none'] = (left[s || 'none'] || 0) + 1; return; } bySec[s] = (bySec[s] || 0) + 1; (want[o.tab] = want[o.tab] || {})[String(o.id).trim()] = 1; });
    var plan = [], heads = ['Moved from', 'Moved at'];
    Object.keys(want).forEach(function (tab) {
      var sh = ss.getSheetByName(tab); if (!sh) return; var lr = sh.getLastRow(), lc = sh.getLastColumn(), v = sh.getRange(1, 1, lr, lc).getValues(), hd = v[0].map(function (h) { return String(h).trim(); }), cO = hd.indexOf('Outcome');
      hd.forEach(function (h) { if (h && heads.indexOf(h) === -1) heads.push(h); });
      for (var i = 1; i < v.length; i++) { var id = String(v[i][0]).trim(); if (want[tab][id] && cO !== -1 && /^yes/i.test(String(v[i][cO]))) plan.push({ tab: tab, sh: sh, row: i + 1, hd: hd, vals: v[i] }); }
    });
    var byTab = {}; plan.forEach(function (p) { byTab[p.tab] = (byTab[p.tab] || 0) + 1; });
    var res = { dry: dry, onTheList: Object.keys(bySec).reduce(function (a, k) { return a + bySec[k]; }, 0), moving: plan.length, bySection: bySec, byTab: byTab, leftAlone: left };
    if (dry || !plan.length) { Logger.log(JSON.stringify(res)); return res; }
    var out = ss.getSheetByName(FRESH_TAB) || ss.insertSheet(FRESH_TAB), had = out.getLastRow();
    if (!had) { out.appendRow(heads); had = 1; } else heads = out.getRange(1, 1, 1, out.getLastColumn()).getValues()[0].map(String);
    var now = new Date(), block = plan.map(function (p) { return heads.map(function (h, c) { if (c === 0) return p.tab; if (c === 1) return now; var x = p.hd.indexOf(h); return x === -1 ? '' : p.vals[x]; }); });
    out.getRange(had + 1, 1, block.length, heads.length).setValues(block); SpreadsheetApp.flush();
    if (out.getLastRow() - had < plan.length) throw new Error('copies not all written, nothing removed');
    var per = {}; plan.forEach(function (p) { (per[p.tab] = per[p.tab] || { sh: p.sh, rows: [] }).rows.push(p.row); });
    Object.keys(per).forEach(function (t) { deleteRowsList_(per[t].sh, per[t].rows); });
    SpreadsheetApp.flush(); try { if (typeof fastBump_ === 'function') fastBump_(); } catch (e) {}
    log_(ADMIN_EMAIL, 'closing list cleared', plan.length + ' leads moved to "' + FRESH_TAB + '"');
    res.after = czRows_(ss).filter(function (o) { return FRESH_OPEN.indexOf(String(o.section)) !== -1; }).length;
    Logger.log(JSON.stringify(res)); return res;
  } finally { lock.releaseLock(); }
}
