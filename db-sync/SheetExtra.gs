
/** Sheet script only: copies the rows of a range that changed between `before` (read earlier) and now. */
function dbxChanged_(sh, first, before) {
  try {
    if (!dbxOn_() || !sh || !before || !before.length) return 0;
    var after = sh.getRange(first, 1, before.length, before[0].length).getValues(), rows = [];
    for (var i = 0; i < after.length; i++) if (JSON.stringify(after[i]) !== JSON.stringify(before[i])) rows.push(first + i);
    return rows.length ? dbxSyncRows_(sh, rows) : 0;
  } catch (e) { console.error('db copy: ' + (e && e.message || e)); return 0; }
}
