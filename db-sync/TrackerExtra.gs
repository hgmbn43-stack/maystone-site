
/** View tracker only: copy the lead a preview view/like just touched. */
function dbxTrack_(id) { try { var h = findLead_(id); if (h) dbxSyncRow_(h.sheet, h.row); } catch (e) { console.error('db copy: ' + (e && e.message || e)); } }
