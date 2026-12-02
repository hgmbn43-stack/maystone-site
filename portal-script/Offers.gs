
/* ---------------- Offers per rep (2 Dec 2026) ----------------
   A rep can be on several partners' offers. The list lives in the Users column "Offers" (partner names, comma-separated)
   and is set from the rep's login in Admin > Team. It replaces the single "Sells for" field (Partner is kept in step = first offer).
   Blank = never set = HGM Leads (so nobody lost access the day this arrived). "None" = switched off everything.
   Every request is checked: a rep who isn't on HGM Leads is refused the trades side (leads, call-backs, closer) and gets no
   trades training. The Nuvora side is checked by the dialler script (its own "On trial" switch AND this list once it's set).
   Staff (Harvey, managers) are never limited by offers. */
var OFFER_HGM = 'HGM Leads';
var HGM_ONLY = ['leads', 'getLeads', 'saveLead', 'bookNow', 'leadSeen', 'callbacks', 'saveCallback', 'deleteCallback'];
function offersOf_(u) {
  var raw = String((u && u.Offers) || '').trim();
  if (!raw) return [OFFER_HGM];
  if (/^none$/i.test(raw)) return [];
  return raw.split(',').map(function (x) { return x.trim(); }).filter(String);
}
function onOffer_(u, name) { return offersOf_(u).indexOf(name) !== -1; }
function offersCol_() {
  var sh = sheet_('Users'), head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  if (head.indexOf('Offers') === -1) sh.getRange(1, head.length + 1).setValue('Offers').setFontWeight('bold');
}
/** Keeps only real partner names, in the Partners tab's order. */
function offersClean_(list) {
  var want = (Array.isArray(list) ? list : String(list || '').split(',')).map(function (x) { return String(x).trim().toLowerCase(); });
  return table_('Partners').map(function (p) { return String(p.Name || '').trim(); }).filter(function (n) { return n && want.indexOf(n.toLowerCase()) !== -1; });
}
function offersSave_(me, email, list) {
  var ofs = offersClean_(list);
  userColSet_(email, 'Offers', ofs.length ? ofs.join(', ') : 'None');   // by heading: setUserField_ only knows the original columns
  if (ofs.length) setUserField_(email, 'Partner', ofs[0]);
  log_(me.Email, 'offers set', email + ' · ' + (ofs.join(', ') || 'none'));
  return ofs;
}

/* ---- 2 Dec (later): extra columns that aren't in SHEETS: written by their heading, added to the sheet the first time ---- */
function sheetColSet_(name, row, header, value) {
  var sh = sheet_(name), head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); }), c = head.indexOf(header);
  if (c === -1) { c = head.length; sh.getRange(1, c + 1).setValue(header).setFontWeight('bold'); }
  sh.getRange(row, c + 1).setValue(value);
}
function userColSet_(email, header, value) {
  var rows = sheet_('Users').getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) if (cleanEmail_(rows[i][0]) === cleanEmail_(email)) { sheetColSet_('Users', i + 1, header, value); return true; }
  return false;
}
/** Deal terms on a partner (Harvey only, same as the rest of the partner form): Rep pay, Maystone gets, Agreement signed. */
function partnerExtras_(d) {
  var name = str_(d.name, 80).toLowerCase(), rows = sheet_('Partners').getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) if (String(rows[i][0]).trim().toLowerCase() === name) {
    if (d.repPay !== undefined) sheetColSet_('Partners', i + 1, 'Rep pay', str_(d.repPay, 200));
    if (d.maystone !== undefined) sheetColSet_('Partners', i + 1, 'Maystone gets', str_(d.maystone, 200));
    if (d.signed !== undefined) sheetColSet_('Partners', i + 1, 'Agreement signed', ['Yes', 'No'].indexOf(d.signed) !== -1 ? d.signed : '');
    return;
  }
}
/** Which offer a training item belongs to (blank = HGM Leads). Set on the row adminSaveTraining_ just added. */
function trainingOffer_(d) { var o = offersClean_([d.offer])[0]; if (!o || o === OFFER_HGM) return; sheetColSet_('Training', sheet_('Training').getLastRow(), 'Offer', o); }
function trainingOfferOf_(t) { return String((t && t.Offer) || '').trim() || OFFER_HGM; }
