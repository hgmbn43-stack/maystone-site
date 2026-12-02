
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
  var ofs = offersClean_(list); offersCol_();
  setUserField_(email, 'Offers', ofs.length ? ofs.join(', ') : 'None');
  if (ofs.length) setUserField_(email, 'Partner', ofs[0]);
  log_(me.Email, 'offers set', email + ' · ' + (ofs.join(', ') || 'none'));
  return ofs;
}
