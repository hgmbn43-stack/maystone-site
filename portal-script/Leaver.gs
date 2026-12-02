
/* ---------------- One "mark as left" for the whole system (2 Dec 2026) ----------------
   leaver_ is the ONE place that takes someone off the team. Everything that marks a person as left goes through it:
   the Mark as left button, saving a login with Status = Left, and (later) HQ after a WhatsApp check.
   It: sets Status = Left (login refused from then on) and Offers = None, puts their trades call-list leads back in
   the Lead pool (untouched + open, same rules as the nightly sweep; skipped if an active person shares the tab),
   frees the closer leads they owned (only for closers in CZ2_EXTRA, never if an active closer shares the first name),
   switches them off the Nuvora dialler and hands their open Nuvora leads back to the pool (Booked and closed leads stay
   for pay and history), and writes one line to the Log. Academy, at-risk list, leaderboard, team tree, reports and
   notifications already go by Status, so they follow on their own. History is never deleted.
   dry = true only counts. */
var NV_SHEET = '10jPU9xvduQLOQggHs2ulgwgiTCXgU-83t3A8lfM8M4k', NV_CLOSED = ['Booked', 'Not interested', 'Wrong number', 'Do not call', 'Duplicate'];
function leaver_(me, email, dry) {
  email = cleanEmail_(email); var u = findUser_(email);
  if (!u) return { ok: false, error: 'No login with that email.' };
  if (u.Role === 'Admin' || cleanEmail_(u.Email) === ADMIN_EMAIL) return { ok: false, error: 'The admin login can\'t be marked as left.' };
  if (!isAdmin_(me) && (u.Role === 'Manager' || u.Role === PARTNER_ROLE)) return { ok: false, error: 'Only Harvey can do that.' };
  var users = table_('Users'), act = users.filter(function (x) { return x.Status === 'Active' && cleanEmail_(x.Email) !== email; });
  var first = String(u.Name || '').trim().split(/\s+/)[0].toLowerCase(), rep = { ok: true, dry: !!dry, name: u.Name, email: email, was: u.Status, trades: 0, tradesNote: '', closer: 0, nuvoraLeads: 0, nuvoraOff: false };
  // 1. trades call list
  var tab = String(u['Call list tab'] || '').trim();
  if (tab && tab !== POOL_TAB) {
    if (act.some(function (x) { return String(x['Call list tab'] || '').trim().toLowerCase() === tab.toLowerCase(); })) rep.tradesNote = 'tab "' + tab + '" is shared with someone active, left alone';
    else { var ss = SpreadsheetApp.openById(CALL_LISTS_ID), sh = ss.getSheetByName(tab);
      if (sh) {
        if (dry) { var lr = lastIdRowOf_(sh), h = headOf_(sh); if (lr >= 2) sh.getRange(2, 1, lr - 1, h.length).getValues().forEach(function (r) { if (String(r[0]).trim() && (isUntouched_(r, h) || isOpenLead_(r, h))) rep.trades++; }); }
        else { var r2 = returnFrom_(sh, ensurePool_(ss, sh), 'leaver', tab); rep.trades = (r2.untouched || 0) + (r2.noAnswer || 0); }
      } }
  }
  // 2. closer leads they owned
  if (CZ2_EXTRA.indexOf(email) !== -1 && first && !act.some(function (x) { return isCloser_(x) && String(x.Name || '').trim().split(/\s+/)[0].toLowerCase() === first; })) {
    closerList_({ Name: 'Test', Email: 'test@example.com' }).rows.forEach(function (o) {
      if (String(o.closer || '').trim().split(/\s+/)[0].toLowerCase() !== first) return;
      rep.closer++; if (dry) return;
      var x = cz2Row_(o.tab, o.id); if (!x) return; var col = x.head.indexOf('Closer'); if (col !== -1) x.sh.getRange(x.row, col + 1).setValue('');
    });
  }
  // 3. Nuvora dialler: switch off + open leads back to the pool
  try {
    var nv = SpreadsheetApp.openById(NV_SHEET), dsh = nv.getSheetByName('Dialers'), dv = dsh.getDataRange().getValues(), dh = dv[0].map(String), de = dh.indexOf('Email'), dt = dh.indexOf('On trial'), dn = dh.indexOf('Name');
    var firstShared = act.some(function (x) { return String(x.Name || '').trim().split(/\s+/)[0].toLowerCase() === first; });
    for (var i = 1; i < dv.length; i++) {
      var de1 = String(dv[i][de] || '').trim().toLowerCase(), dn1 = String(dv[i][dn] || '').trim().split(/\s+/)[0].toLowerCase();
      if ((de1 && de1 === email) || (!de1 && first && dn1 === first && !firstShared)) { if (dv[i][dt] === true) { rep.nuvoraOff = true; if (!dry) dsh.getRange(i + 1, dt + 1).setValue(false); } }
    }
    var lsh = nv.getSheetByName('Leads'), lv = lsh.getDataRange().getValues(), lh = lv[0].map(String), la = lh.indexOf('Assigned to'), lt = lh.indexOf('Assigned at'), ls = lh.indexOf('Status');
    for (var j = 1; j < lv.length; j++) {
      if (String(lv[j][la] || '').trim().toLowerCase() !== email || NV_CLOSED.indexOf(String(lv[j][ls])) !== -1) continue;
      rep.nuvoraLeads++; if (dry) continue;
      lsh.getRange(j + 1, la + 1).setValue(''); if (lt !== -1) lsh.getRange(j + 1, lt + 1).setValue('');
    }
  } catch (e) { rep.nuvoraNote = 'Nuvora not checked: ' + String(e.message || e).slice(0, 80); }
  if (dry) return rep;
  // 4. the login itself (last, so a failure above leaves them as they were)
  setUserField_(email, 'Status', 'Left'); try { userColSet_(email, 'Offers', 'None'); } catch (e2) {}
  log_(me.Email, 'marked left', email + ' · trades leads back ' + rep.trades + ' · closer leads freed ' + rep.closer + ' · Nuvora leads back ' + rep.nuvoraLeads + (rep.nuvoraOff ? ' · off Nuvora' : '') + (rep.tradesNote ? ' · ' + rep.tradesNote : ''));
  try { fastBump_(); } catch (e3) {}
  return rep;
}
/** Everyone already set to Left: run the same tidy-up (their logins are already Left). */
function leaverSweep_(me, dry) {
  var out = [], tot = { people: 0, trades: 0, closer: 0, nuvoraLeads: 0, nuvoraOff: 0 };
  table_('Users').forEach(function (u) {
    if (u.Status !== 'Left' || u.Role === 'Admin') return;
    var r = leaver_(me, u.Email, dry); if (!r.ok) return;
    if (r.trades || r.closer || r.nuvoraLeads || r.nuvoraOff) { tot.people++; out.push(r); }
    tot.trades += r.trades; tot.closer += r.closer; tot.nuvoraLeads += r.nuvoraLeads; tot.nuvoraOff += r.nuvoraOff ? 1 : 0;
  });
  return { ok: true, dry: !!dry, total: tot, people: out.map(function (r) { return { name: r.name, trades: r.trades, closer: r.closer, nuvoraLeads: r.nuvoraLeads, nuvoraOff: r.nuvoraOff, note: r.tradesNote || r.nuvoraNote || '' }; }) };
}
