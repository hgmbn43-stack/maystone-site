/* ===================== Shared closing (1 Dec 2026) =====================
 * Fin, Anil and Kyle close too, alongside Harvey. Every booked preview has ONE owner, so no
 * customer gets rung by two people.
 * Owner = the "Closer" column if it's filled in; otherwise the person who booked it, if they are
 * a closer; otherwise nobody (up for grabs).
 * - Harvey (admin) and Fin (manager) work their own leads plus every unowned one, as before.
 *   Calling an unowned lead makes it theirs (czLog_ fills in Closer on the first logged call).
 * - Anil and Kyle work only their own; unowned ones show under "Up for grabs" with Take it.
 * - Agreeing a call-back time makes that closer the owner.
 * - Harvey sees everyone else's leads under "Team" and can give any lead to any closer.
 * Lives at the end of Code.gs in the portal script. Wired in doPost, before the Academy line:
 *   if (a.indexOf('cz2') === 0) return json_(cz2_(me, a, req, lock));
 * Uses closerList_, closerApplyLocks_, closerLead_, closerLock_, czLog_, czCount_ from the Closer code.
 */
var CZ2_EXTRA = ['asund23@gmail.com', 'kylejones170904@gmail.com'];   // closers who aren't Admin/Manager

// Who can approve a preview (ticks "Approved (Harvey)", which emails it to the customer within 5 minutes). Harvey always can.
var CZ2_APPROVERS = ['kamronmirgajadhar@gmail.com', 'asund23@gmail.com', 'kylejones170904@gmail.com'];   // 2 Dec, Harvey's say-so
function cz2CanApprove_(u) { return !!u && (u.Role === 'Admin' || (u.Status === 'Active' && CZ2_APPROVERS.indexOf(cleanEmail_(u.Email)) !== -1)); }

function isCloser_(u) {
  if (!u) return false;
  if (isStaff_(u)) return true;
  return u.Status === 'Active' && CZ2_EXTRA.indexOf(cleanEmail_(u.Email)) !== -1;
}
function cz2Closers_() {
  return table_('Users').filter(function (u) { return isCloser_(u); }).map(function (u) {
    var n = String(u.Name || u.Email || '').trim(), f = n.split(/\s+/)[0];
    return { email: cleanEmail_(u.Email), name: n.toLowerCase(), first: f, key: f.toLowerCase(), tab: String(u['Call list tab'] || '').trim().toLowerCase(),
             admin: u.Role === 'Admin', shared: u.Role === 'Admin' || u.Role === 'Manager' };
  });
}
/** Who owns a lead: Closer column, else the booker if they are Anil or Kyle, else '' (up for grabs). */
function cz2Owner_(closer, bookedBy, cl) {
  var c = String(closer || '').trim().split(/\s+/)[0].toLowerCase();
  if (c) return c;
  var b = String(bookedBy || '').trim().toLowerCase();
  if (!b) return '';
  for (var i = 0; i < cl.length; i++) if (!cl[i].shared && (b === cl[i].name || (cl[i].tab && b === cl[i].tab))) return cl[i].key;   // Harvey's and Fin's own bookings are up for grabs (1 Dec)
  return '';
}
function cz2Me_(me, cl) {
  var e = cleanEmail_(me.Email);
  return cl.filter(function (c) { return c.email === e; })[0] || { key: closerName_(me).toLowerCase(), admin: false, shared: false };
}
/** Splits the full closer list into: this closer's queue (rows), up-for-grabs (grabs) and, for Harvey, everyone else's (others). */
function cz2Split_(me, r) {
  if (!r || !r.ok || !r.rows) return r;
  var cl = cz2Closers_(), mine = cz2Me_(me, cl), names = {};
  cl.forEach(function (c) { names[c.key] = c.first; });
  var rows = [], grabs = [], others = [];
  r.rows.forEach(function (o) {
    o.owner = cz2Owner_(o.closer, o.bookedBy, cl);
    o.ownerName = o.owner ? (names[o.owner] || o.closer || o.owner) : '';
    if (o.owner === mine.key) rows.push(o);
    else if (!o.owner) (mine.shared ? rows : grabs).push(o);
    else if (mine.admin) others.push(o);
  });
  r.rows = rows; r.grabs = grabs; r.others = others;
  r.counts = czCount_(rows);
  r.admin = !!mine.admin; r.shared = !!mine.shared; r.meKey = mine.key;
  r.closers = cl.map(function (c) { return { key: c.key, name: c.first }; });
  return r;
}
function cz2List_(me) { var r = cz2Split_(me, closerApplyLocks_(me, closerList_(me))); if (r && r.ok) r.canApprove = cz2CanApprove_(me); return r; }

/** The lead's row on its rep tab (for owner checks and writing Closer). */
function cz2Row_(tab, id) {
  var sh = SpreadsheetApp.openById(CALL_LISTS_ID).getSheetByName(String(tab || ''));
  if (!sh || CZ_NOT_REP.indexOf(sh.getName()) !== -1) return null;
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  if (head[0] !== 'Lead ID') return null;
  id = String(id || '').trim(); if (!id) return null;
  var ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues(), row = 0;
  for (var i = 1; i < ids.length; i++) if (String(ids[i][0]).trim() === id) { row = i + 1; break; }
  if (!row) return null;
  var v = sh.getRange(row, 1, 1, head.length).getValues()[0];
  var g = function (h) { var c = head.indexOf(h); return c === -1 ? '' : String(v[c] || '').trim(); };
  return { sh: sh, row: row, head: head, closer: g('Closer'), bookedBy: g('Booked by') || sh.getName() };
}
function cz2SetCloser_(x, name) {
  var c = x.head.indexOf('Closer');
  if (c === -1) { c = x.head.length; x.sh.getRange(1, c + 1).setValue('Closer').setFontWeight('bold'); x.head.push('Closer'); }
  x.sh.getRange(x.row, c + 1).setValue(name);
  x.closer = name;
}

/** Adds a column to the end of a rep tab if it isn't there yet. */
function cz2Col_(x, h) { if (x.head.indexOf(h) === -1) { x.sh.getRange(1, x.head.length + 1).setValue(h).setFontWeight('bold'); x.head.push(h); } }
/** Harvey only: which WhatsApp message gets previews opened, and each closer's numbers. Read-only. */
function cz2Stats_(me) {
  var cl = cz2Closers_(), mine = cz2Me_(me, cl);
  if (!mine.admin) return { ok: false, error: 'Only Harvey can see this.' };
  var rows = czRows_(SpreadsheetApp.openById(CALL_LISTS_ID), Date.now()), names = {}, msgs = [], by = {}, replied = 0;
  cl.forEach(function (c) { names[c.key] = c.first; });
  for (var i = 1; i <= 5; i++) msgs.push({ n: i, sent: 0, opened: 0 });
  rows.forEach(function (o) {
    for (var k = 1; k <= Math.min(o.wa, 5); k++) msgs[k - 1].sent++;
    if (o.wa >= 1 && o.wa <= 5 && o.views) msgs[o.wa - 1].opened++;   // "never opened" messages stop once they open, so the last one sent is the one that did it
    if (o.replied) replied++;
    var key = cz2Owner_(o.closer, o.bookedBy, cl), b = by[key] = by[key] || { name: key ? (names[key] || key) : 'Up for grabs', leads: 0, contacted: 0, opened: 0, paid: 0, wa: 0 };
    b.leads++; if (o.tries || o.lastTried) b.contacted++; if (o.views) b.opened++; if (o.paid) b.paid++; b.wa += (o.wa || 0) + (o.waSeen || 0) + (o.waPay || 0);
  });
  return { ok: true, msgs: msgs, replied: replied, closers: Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.leads - a.leads; }) };
}

function cz2_(me, a, req, lock) {
  if (!isCloser_(me)) return { ok: false, error: 'Closers only.' };
  if (a === 'cz2Who') return { ok: true, closer: true, approve: cz2CanApprove_(me) };
  if (a === 'cz2List') return cz2List_(me);
  if (a === 'cz2Lead') return closerLead_(me, req.email);
  if (a === 'cz2Lock') return closerLock_(me, req.tab, req.id);
  if (a === 'cz2Stats') return cz2Stats_(me);
  if (a !== 'cz2Log' && a !== 'cz2Take' && a !== 'cz2Give' && a !== 'cz2Wa' && a !== 'cz2Reply' && a !== 'cz2Approve') return { ok: false, error: 'Unknown action.' };
  lock.waitLock(20000);
  var cl = cz2Closers_(), mine = cz2Me_(me, cl), x = cz2Row_(req.tab, req.id);
  if (!x) return { ok: false, error: 'That lead has moved. Refresh and try again.' };
  var owner = cz2Owner_(x.closer, x.bookedBy, cl), myName = closerName_(me), names = {};
  cl.forEach(function (c) { names[c.key] = c.first; });
  if (a === 'cz2Give') {
    if (!mine.admin) return { ok: false, error: 'Only Harvey can hand leads out.' };
    var to = String(req.to || '').trim().toLowerCase();
    if (!names[to]) return { ok: false, error: 'Pick one of the closers.' };
    cz2SetCloser_(x, names[to]);
    try { CacheService.getScriptCache().remove('lk:' + req.tab + '|' + req.id); } catch (e) {}
    log_(me.Email, 'closer give', String(req.id) + ' → ' + names[to]);
    return cz2List_(me);
  }
  if (a === 'cz2Approve') {
    if (!cz2CanApprove_(me)) return { ok: false, error: 'Only Harvey, Kamron, Kyle and Anil can approve previews.' };
    if (!mine.shared && owner && owner !== mine.key) return { ok: false, error: 'This one is ' + (names[owner] || x.closer) + '\'s. Ask them to approve it.' };
    var hv = x.sh.getRange(x.row, 1, 1, x.head.length).getValues()[0], col = function (h) { return x.head.indexOf(h); };
    var ca = col('Approved (Harvey)'), cl2 = col('Preview link'), co = col('Outcome'), cs = col('Sent to client');
    if (ca === -1) return { ok: false, error: 'No Approved column on that tab.' };
    if (co === -1 || !/^yes/i.test(String(hv[co]).trim())) return { ok: false, error: 'They haven\'t said yes to a preview.' };
    if (cl2 === -1 || !String(hv[cl2]).trim()) return { ok: false, error: 'The preview link isn\'t ready yet. Try again in a few minutes.' };
    if (cs !== -1 && String(hv[cs]).trim()) return { ok: true, note: 'Already sent ' + String(hv[cs]).trim() + '.' };
    if (hv[ca] === true) return { ok: true, note: 'Already approved. It sends within 5 minutes.' };
    x.sh.getRange(x.row, ca + 1).setValue(true);
    log_(me.Email, 'approved preview', String(req.id) + ' (' + req.tab + ')');
    return { ok: true, note: 'Approved. It emails to them within 5 minutes.' };
  }
  if (a === 'cz2Take') {
    if (owner && owner !== mine.key && !mine.admin) return { ok: false, error: (names[owner] || x.closer) + ' already has this one.' };
    cz2SetCloser_(x, myName);
    log_(me.Email, 'closer take', String(req.id));
    return cz2List_(me);
  }
  // cz2Log: only on your own leads, unowned ones, or anything if you're Harvey
  if (owner && owner !== mine.key && !mine.admin) return { ok: false, error: 'This one is ' + (names[owner] || x.closer) + '\'s now. Refresh your list.' };
  if (!owner && !mine.shared) return { ok: false, error: 'Tap Take it first, so nobody else rings them.' };
  if (a === 'cz2Reply') {   // the customer answered a WhatsApp: top of Next call until a closer logs a call
    cz2Col_(x, 'WA replied'); x.sh.getRange(x.row, x.head.indexOf('WA replied') + 1).setValue(new Date());
    log_(me.Email, 'closer whatsapp', String(req.id) + ' · they replied');
    return cz2List_(me);
  }
  if (a === 'cz2Wa') {   // closer sent WhatsApp message n from one of the three sets. Counts as a contact try (unless it follows a call just logged).
    var wcol = { 'new': 'WA sent', seen: 'WA seen', pay: 'WA pay' }[String(req.set || 'new')], n = Number(req.n);
    if (!wcol || !(n >= 1 && n <= 5)) return { ok: false, error: 'Bad message.' };
    var lt = x.head.indexOf('CB last tried'), ltv = lt === -1 ? null : x.sh.getRange(x.row, lt + 1).getValue();
    if (ltv instanceof Date && Date.now() - ltv.getTime() < 15 * 60000) {   // sent straight after a call that was just logged: same try, don't count it twice
      var lr = x.head.indexOf('CB last result');
      if (lr !== -1) { var c0 = x.sh.getRange(x.row, lr + 1), v0 = String(c0.getValue() || ''); if (!/WhatsApp/.test(v0)) c0.setValue(v0 + ' + WhatsApp'); }
    } else {
      var rw = czLog_(SpreadsheetApp.openById(CALL_LISTS_ID), req.tab, req.id, 'text', { note: 'WhatsApp ' + n + ' sent' }, myName);
      if (!rw.ok) return rw;
    }
    var y2 = cz2Row_(req.tab, req.id);
    if (y2) {
      cz2Col_(y2, wcol); cz2Col_(y2, 'WA last');
      y2.sh.getRange(y2.row, y2.head.indexOf(wcol) + 1).setValue(n); y2.sh.getRange(y2.row, y2.head.indexOf('WA last') + 1).setValue(new Date());
    }
    try { CacheService.getScriptCache().remove('lk:' + req.tab + '|' + req.id); } catch (e) {}
    log_(me.Email, 'closer whatsapp', String(req.id) + ' · ' + wcol + ' ' + n);
    return cz2List_(me);
  }
  var r = czLog_(SpreadsheetApp.openById(CALL_LISTS_ID), req.tab, req.id, req.act, req.opts || {}, myName);
  if (!r.ok) return r;
  if (req.act === 'cb') { var y = cz2Row_(req.tab, req.id); if (y) cz2SetCloser_(y, myName); }   // agreed a time = it's yours
  try { CacheService.getScriptCache().remove('lk:' + req.tab + '|' + req.id); } catch (e) {}
  var o = req.opts || {};
  log_(me.Email, 'closer call', String(req.id) + ' · ' + CZ_ACTS[req.act] + (req.act === 'cb' ? ' ' + o.date + ' ' + o.time : ''));
  return cz2List_(me);
}

/** Read-only check from the editor: how many leads each closer would get. Changes nothing. */
function cz2SelfTest() {
  var cl = cz2Closers_(), all = closerList_({ Name: 'Test', Email: 'test@example.com' }).rows, by = {};
  all.forEach(function (o) { var k = cz2Owner_(o.closer, o.bookedBy, cl) || '(up for grabs)'; by[k] = (by[k] || 0) + 1; });
  Logger.log(JSON.stringify({ closers: cl.map(function (c) { return c.first + (c.admin ? ' (admin)' : c.shared ? ' (shared)' : ''); }), leads: all.length, byOwner: by }));
}

/** One-off (1 Dec 2026, Harvey's say-so): puts Harvey's and Fin's open leads up for grabs by clearing their Closer cell.
 * Only open closer leads (not paid / not interested). Each cleared cell is written to the portal Log so it can be put back. */
function cz2FreeUp() {
  var cl = cz2Closers_(), rows = closerList_({ Name: 'Test', Email: 'test@example.com' }).rows, n = 0, ids = [];
  rows.forEach(function (o) {
    var c = String(o.closer || '').trim().split(/\s+/)[0].toLowerCase();
    if (c !== 'harvey' && c !== 'fin') return;
    var x = cz2Row_(o.tab, o.id); if (!x) return;
    var col = x.head.indexOf('Closer'); if (col === -1) return;
    x.sh.getRange(x.row, col + 1).setValue('');
    ids.push(o.tab + '!' + o.id + '=' + o.closer); n++;
  });
  log_(ADMIN_EMAIL, 'closer free-up', n + ' cleared: ' + ids.join(', ').slice(0, 45000));
  Logger.log(n + ' leads put up for grabs');
  cz2SelfTest();
}
