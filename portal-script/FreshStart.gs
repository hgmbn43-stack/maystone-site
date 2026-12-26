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

/* ---------------- Putting some back (26 Dec 2026, Harvey: the ones who said "in the new year") ----------------
   Copies the named leads from the cleared tab onto Harvey's own tab, by heading, with Harvey as the closer, so they're on his closing
   list on the day already written in their "Next contact". The row on the cleared tab stays, marked as put back, so it's never done twice.
   freshBackDry() only says what it would do. freshBackGo() does it. */
var FRESH_BACK = ['L1474', 'L304', 'L1497', 'L718'], FRESH_BACK_TAB = 'Harvey';
function freshBackDry() { return freshBack_(true); }
function freshBackGo() { return freshBack_(false); }
function freshBack_(dry) {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.openById(CALL_LISTS_ID), src = ss.getSheetByName(FRESH_TAB), dst = ss.getSheetByName(FRESH_BACK_TAB); if (!src || !dst) throw new Error('tab missing');
    var sv = src.getRange(1, 1, src.getLastRow(), src.getLastColumn()).getValues(), sh = sv[0].map(function (h) { return String(h).trim(); }), dh = dst.getRange(1, 1, 1, dst.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
    var cId = sh.indexOf('Lead ID'), cFrom = sh.indexOf('Moved from'), dIds = dst.getLastRow() > 1 ? dst.getRange(2, 1, dst.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]).trim(); }) : [], plan = [], skipped = [];
    if (cId === -1 || dh[0] !== 'Lead ID') throw new Error('headings not as expected');
    FRESH_BACK.forEach(function (id) {
      var i = -1; for (var k = 1; k < sv.length; k++) if (String(sv[k][cId]).trim() === id) { i = k; break; }
      if (i === -1) { skipped.push(id + ': not on the cleared tab'); return; }
      if (/^PUT BACK/.test(String(sv[i][cFrom]))) { skipped.push(id + ': already put back'); return; }
      if (dIds.indexOf(id) !== -1) { skipped.push(id + ': already on ' + FRESH_BACK_TAB); return; }
      var get = function (h) { var x = sh.indexOf(h); return x === -1 ? '' : sv[i][x]; };
      if (get('Do not call') === true || /^not interested/i.test(String(get('CB status')))) { skipped.push(id + ': do not call or not interested'); return; }
      plan.push({ id: id, row: i + 1, from: String(sv[i][cFrom]), business: String(get('Business')), next: get('Next contact') instanceof Date ? Utilities.formatDate(get('Next contact'), 'Europe/London', 'yyyy-MM-dd') : String(get('Next contact')), vals: dh.map(function (h) { return h === 'Closer' ? 'Harvey' : get(h); }) });
    });
    var res = { dry: dry, putting: plan.map(function (p) { return p.id + ' ' + p.business + ' (was ' + p.from + ', next ' + p.next + ')'; }), skipped: skipped, missingHeads: sh.filter(function (h) { return h && h !== 'Moved from' && h !== 'Moved at' && dh.indexOf(h) === -1; }) };
    if (dry || !plan.length) { Logger.log(JSON.stringify(res)); return res; }
    var at = dst.getLastRow() + 1; dst.getRange(at, 1, plan.length, dh.length).setValues(plan.map(function (p) { return p.vals; })); SpreadsheetApp.flush();
    plan.forEach(function (p) { src.getRange(p.row, cFrom + 1).setValue('PUT BACK on ' + FRESH_BACK_TAB + ' 26 Dec (was ' + p.from + ')'); });
    SpreadsheetApp.flush(); try { if (typeof fastBump_ === 'function') fastBump_(); } catch (e) {}
    log_(ADMIN_EMAIL, 'closing list: put back', plan.map(function (p) { return p.id; }).join(', '));
    res.onListNow = czRows_(ss).filter(function (o) { return FRESH_BACK.indexOf(String(o.id).trim()) !== -1; }).map(function (o) { return o.id + ' ' + o.section + ' ' + (o.day || ''); });
    Logger.log(JSON.stringify(res)); return res;
  } finally { lock.releaseLock(); }
}
