/* ---------------- Garrard tender radar (5 Dec 2026, built on login-test; NOT deployed until Harvey says) ----------------
   Watches the two public notice feeds for Sussex building work Garrard could do, BEFORE it's advertised where possible:
     Find a Tender (all above-threshold + every notice under the Procurement Act 2023): /api/1.0/ocdsReleasePackages
     Contracts Finder (smaller public contracts, often under £30k–£200k):            /Published/Notices/OCDS/Search
   Both are free, no key. Read-only: nothing is ever sent to them.
   What lands in the "Garrard tenders" tab (Team Portal sheet), one row per procurement (ocid), updated as it moves on:
     Coming up   = pipeline (UK1), preliminary market engagement (UK2), planned procurement (UK3), CF "planning"
                   → ring the buyer early: get registered, ask about engagement events. Expected tender date shown.
     Open now    = tender notice (UK4) or CF "tender": can bid until "Bids close".
     Awarded     = contract award / details (UK6, UK7) or CF "award": shows the winner (= a firm to call for subcontract
                   work) and the CONTRACT END date. When the end is within GR_ENDS_MONTHS the row becomes "Ends soon"
                   (it's likely to go back out to tender) and Harvey gets an alert.
   Filter (all must pass): in Sussex (postcode / NUTS region / buyer name) AND building work (CPV 45…, 507…, 50800000,
   or the words below in the title/description) AND not on the "skip" list (e.g. pure IT, consultancy, road surfacing).
   Harvey's pipeline per row: New → Looking at it → Called them → Registered / on their list → Bidding → Bid sent → Won / Lost,
   or Not for us. Nothing is ever deleted. Rows Harvey has touched keep his status and notes when the notice updates.
   Triggers: grTenderScan hourly (installTenderRadar), grTenderBackfill every 10 min until the history is in, then it stops.
   Off switch: removeTenderRadar(). */
var GRT_TAB = 'Garrard tenders';
var GRT_COLS = ['Notice ID', 'Source', 'Kind', 'Notice type', 'Title', 'Buyer', 'Buyer contact', 'Buyer email', 'Buyer phone', 'Where', 'Value £',
  'Work type', 'Why it matched', 'Published', 'Tender expected', 'Engagement by', 'Bids close', 'Contract start', 'Contract end', 'Winner', 'Link',
  'Status', 'Owner', 'Next step', 'Notes', 'Alerted', 'Added', 'Updated'];
var GRT_STATUS = ['New', 'Looking at it', 'Called them', 'On their list', 'Bidding', 'Bid sent', 'Won', 'Lost', 'Not for us'];
var GRT_ENDS_MONTHS = 12;            // an awarded contract ending within this many months shows as "Ends soon"
var GRT_ALERT_ENDS_MONTHS = 9;       // …and Harvey gets one alert when it's within 9 months
var GRT_FTS = 'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages';
var GRT_CF = 'https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search';
/* Sussex: all BN; RH10–RH20 (Crawley, Horsham, Mid Sussex); PO18–PO22 (Chichester, Bognor, Littlehampton);
   TN5–7, TN19–22, TN31–40 (East Sussex); GU28–29 (Petworth, Midhurst). NUTS 2016: UKJ21 Brighton & Hove, UKJ22 East Sussex,
   UKJ27/UKJ28 West Sussex (and the ITL versions TLJ21/22/27/28). */
var GRT_PC = /^(BN\d|RH(1\d|20)\b|PO(1[89]|2[012])\b|TN([567]|19|2[012]|3\d|40)\b|GU2[89]\b)/i;
var GRT_NUTS = /^(UKJ2[1278]|TLJ2[1278])/i;
var GRT_TOWNS = /\b(brighton|hove|sussex|worthing|adur|arun|chichester|horsham|crawley|lewes|eastbourne|hastings|rother district|wealden|shoreham|bognor|littlehampton|burgess hill|haywards heath|bexhill|newhaven|seaford|peacehaven|uckfield|east grinstead|lancing|sompting|steyning|pulborough|storrington|midhurst|petworth|selsey|rustington|angmering|hailsham|crowborough|battle|rye|polegate|henfield|hassocks|southwick|portslade|rottingdean|saltdean)\b/i;
var GRT_BUYERS = /\b(brighton|hove|sussex|worthing|adur|arun|chichester|horsham|crawley|lewes|eastbourne|hastings|rother district|wealden|saxon weald|southern water)\b/i;   // bodies based in Sussex (national bodies with a Sussex office don't count on their address alone)
var GRT_NATIONAL = /\b(department for|defra|environment agency|ministry|home office|national highways|network rail|crown commercial|hm courts|his majesty|natural england|forestry commission|dvla|dwp|nhs england|uk health security)\b/i;   // national bodies: an office postcode in Sussex doesn't mean the work is
var GRT_CPV = /^(45|507|5080|5085)/;   // construction works; repair & maintenance of building installations; misc repair; joinery/furniture repair
var GRT_WORDS = /(refurb|void|plaster|decorat|carpent|joiner|kitchen|bathroom|fit[- ]?out|building works?|minor works|small works|damp|mould|roofing|re-?roof|partition|adaptation|making good|responsive repair|reactive repair|planned maintenance|building maintenance|property maintenance|building repair|property repair|internal works|external works|alterations|extension|conversion|internal doors|fire doors?)/i;
var GRT_WORDS2 = /(repair|maintenance|works)[\s\S]{0,60}(building|property|properties|housing|homes|estate|premises|school|hall|centre|flats?|offices?|depot|library|pavilion|toilets)|(building|property|properties|housing|homes|estate|premises|school|hall|centre|flats?|offices?|depot|library|pavilion|toilets)[\s\S]{0,60}(repair|maintenance|works)/i;
var GRT_SKIP = /(equipment|imaging|scanner|software|licen[cs]e|consultan|legal services|insurance|catering|cleaning services|laboratory|medical|pharma|vehicle|fleet|road surfacing|resurfacing|highway|street ?light|it services|telecom|recruitment|training course|audit|advertis|grounds maintenance|lift maintenance|fire alarm monitoring)/i;

function grtNum_(v) { var n = Number(v); return isFinite(n) && n > 0 ? Math.round(n) : ''; }
function grtDate_(s) { if (!s) return ''; var d = new Date(s); return isNaN(d.getTime()) ? '' : d; }
function grtLatest_(a, b) { return !a ? b : !b ? a : (b.getTime() > a.getTime() ? b : a); }
/** Every document on a release, wherever OCDS puts it. */
function grtDocs_(r) {
  var d = [].concat(((r.planning || {}).documents) || [], ((r.tender || {}).documents) || []);
  (r.awards || []).forEach(function (a) { d = d.concat(a.documents || []); });
  (r.contracts || []).forEach(function (c) { d = d.concat(c.documents || []); });
  return d;
}
function grtBuyer_(r) {
  var b = (r.parties || []).filter(function (p) { return (p.roles || []).indexOf('buyer') !== -1; })[0] || {};
  return { name: String((b.name || (r.buyer || {}).name || '')).trim(), address: b.address || {}, contact: b.contactPoint || {} };
}
/** Where the work is: delivery postcodes / regions, then the buyer's address. */
function grtWhere_(r, buyer) {
  var pcs = [], regs = [];
  ((r.tender || {}).items || []).forEach(function (it) { (it.deliveryAddresses || []).forEach(function (a) { if (a.postalCode) pcs.push(String(a.postalCode).toUpperCase().trim()); if (a.region) regs.push(String(a.region).trim()); }); });
  ((r.tender || {}).lots || []).forEach(function (l) { ((l.deliveryAddresses) || []).forEach(function (a) { if (a.postalCode) pcs.push(String(a.postalCode).toUpperCase().trim()); if (a.region) regs.push(String(a.region).trim()); }); });
  if (buyer.address.postalCode) pcs.push(String(buyer.address.postalCode).toUpperCase().trim());
  if (buyer.address.region) regs.push(String(buyer.address.region).trim());
  return { pcs: pcs, regs: regs };
}
function grtCpvs_(r) {
  var t = r.tender || {}, out = [];
  if (t.classification && t.classification.id) out.push(String(t.classification.id));
  (t.items || []).forEach(function (it) { if (it.classification && it.classification.id) out.push(String(it.classification.id)); (it.additionalClassifications || []).forEach(function (c) { if (c.scheme === 'CPV' || /^\d{8}$/.test(String(c.id))) out.push(String(c.id)); }); });
  return out.filter(function (c, i) { return out.indexOf(c) === i; });
}
/** Is this release for Sussex building work? Returns why (for the sheet) or '' if not. */
function grtMatch_(r) {
  var t = r.tender || {}, buyer = grtBuyer_(r), w = grtWhere_(r, buyer), text = [t.title, t.description, r.description].join(' ');
  var dPcs = [], dRegs = [];   // delivery places only (not the buyer's office)
  [].concat(t.items || [], t.lots || []).forEach(function (it) { (it.deliveryAddresses || []).forEach(function (a) { if (a.postalCode) dPcs.push(String(a.postalCode).toUpperCase().trim()); if (a.region) dRegs.push(String(a.region).trim()); }); });
  var inPc = dPcs.filter(function (p) { return GRT_PC.test(p); })[0], inReg = dRegs.filter(function (g) { return GRT_NUTS.test(g); })[0];
  var outside = dPcs.length && !inPc;                                   // delivery postcodes given and none in Sussex
  var town = (String(t.title || '').match(GRT_TOWNS) || [])[0];
  var bPc = String(buyer.address.postalCode || '').toUpperCase().replace(/\s/g, '');
  if (inPc && !inReg && !GRT_BUYERS.test(buyer.name) && dPcs.every(function (p) { return p.replace(/\s/g, '') === bPc; }) && !town) inPc = '';   // a national body putting its own Sussex office as the place
  if (GRT_NATIONAL.test(buyer.name) && !inReg && !town) inPc = '';   // e.g. the Environment Agency's Worthing office on jobs in Hampshire or Lincolnshire
  var where = inPc || inReg || (!outside && (GRT_BUYERS.test(buyer.name) || GRT_TOWNS.test(buyer.name)) ? buyer.name : '') || (!outside && town ? town : '');
  if (!where) return '';
  if (GRT_SKIP.test(t.title || '')) return '';
  var cpv = grtCpvs_(r).filter(function (c) { return GRT_CPV.test(c); })[0], word = (text.match(GRT_WORDS) || text.match(GRT_WORDS2) || [])[0];
  if (word && word.length > 30) word = word.slice(0, 30) + '…';
  if (!cpv && !word) return '';
  if (!cpv && t.mainProcurementCategory && t.mainProcurementCategory !== 'works' && !/repair|maintenance|refurb|void|building/i.test(t.title || '')) return '';
  return 'Sussex: ' + where + ' · ' + (cpv ? 'CPV ' + cpv : '"' + word + '"');
}
/** One release → the fields we keep. kind: Coming up / Open now / Awarded / Cancelled. */
function grtRow_(r, source) {
  var t = r.tender || {}, tag = (r.tag || []).join(' '), docs = grtDocs_(r), buyer = grtBuyer_(r), w = grtWhere_(r, buyer);
  var types = docs.map(function (d) { return d.noticeType; }).filter(Boolean);
  var kind = /Cancel/i.test(tag) ? 'Cancelled' : /award|contract/i.test(tag) ? 'Awarded' : /tender/i.test(tag) ? 'Open now' : 'Coming up';
  var end = '', start = '';
  (t.lots || []).forEach(function (l) { var p = l.contractPeriod || {}; end = grtLatest_(end, grtDate_(p.endDate)); if (!start) start = grtDate_(p.startDate); });
  if (t.contractPeriod) { end = grtLatest_(end, grtDate_(t.contractPeriod.endDate)); start = start || grtDate_(t.contractPeriod.startDate); }
  (r.awards || []).forEach(function (a) { var p = a.contractPeriod || {}; end = grtLatest_(end, grtDate_(p.endDate)); start = start || grtDate_(p.startDate); });
  (r.contracts || []).forEach(function (c) { var p = c.period || {}; end = grtLatest_(end, grtDate_(p.endDate)); start = start || grtDate_(p.startDate); });
  var winners = []; (r.awards || []).forEach(function (a) { (a.suppliers || []).forEach(function (s) { if (s.name && winners.indexOf(s.name) === -1) winners.push(String(s.name).trim()); }); });
  var value = grtNum_((t.value || {}).amount) || grtNum_(((r.awards || [])[0] || {}).value && r.awards[0].value.amount) || grtNum_(((r.contracts || [])[0] || {}).value && r.contracts[0].value.amount);
  var eng = (((r.planning || {}).milestones) || []).filter(function (m) { return m.type === 'engagement'; })[0];
  var link = (docs.filter(function (d) { return d.url && /notice/i.test(d.documentType || '') ; }).pop() || docs.filter(function (d) { return d.url; })[0] || {}).url || '';
  var cpvs = grtCpvs_(r);
  return { 'Notice ID': String(r.ocid || r.id), 'Source': source, 'Kind': kind, 'Notice type': types.length ? types[types.length - 1] : (source === 'CF' ? 'CF ' + (r.tag || [''])[0] : ''),
    'Title': String(t.title || '').slice(0, 300), 'Buyer': buyer.name.slice(0, 160), 'Buyer contact': String(buyer.contact.name || '').slice(0, 120),
    'Buyer email': String(buyer.contact.email || '').slice(0, 160), 'Buyer phone': String(buyer.contact.telephone || '').slice(0, 40),
    'Where': (w.pcs.filter(function (p) { return GRT_PC.test(p); })[0] || w.pcs[0] || w.regs[0] || '').slice(0, 60), 'Value £': value,
    'Work type': cpvs.slice(0, 3).join(', '), 'Published': grtDate_(r.date), 'Tender expected': grtDate_(((t.communication) || {}).futureNoticeDate),
    'Engagement by': eng ? grtDate_(eng.dueDate) : '', 'Bids close': grtDate_((t.tenderPeriod || {}).endDate), 'Contract start': start, 'Contract end': end,
    'Winner': winners.join(', ').slice(0, 300), 'Link': link };
}

/* ---------- the sheet ---------- */
function grtTab_(readOnly) { return grTab_(GRT_TAB, GRT_COLS, readOnly); }
/** Adds new procurements and updates known ones. Never touches Status / Owner / Next step / Notes once set. Returns the new + changed rows. */
function grtSave_(found) {
  if (!found.length) return { added: [], moved: [] };
  var t = grtTab_(), rows = grRows_(t, 'Notice ID'), by = {}, added = [], moved = [], now = new Date();
  rows.forEach(function (o) { by[String(o['Notice ID']).trim()] = o; });
  found.sort(function (a, b) { return (a.Published || 0) - (b.Published || 0); });   // oldest first so the newest stage wins
  var order = { 'Coming up': 0, 'Open now': 1, 'Awarded': 2, 'Cancelled': 3 };
  found.forEach(function (f) {
    var o = by[f['Notice ID']];
    if (!o) {
      var row = Object.assign({}, f, { 'Status': 'New', 'Added': now, 'Updated': now });
      grAppend_(t, row); row._row = t.sh.getLastRow(); by[f['Notice ID']] = row; added.push(row); return;
    }
    if (o.Published && f.Published && new Date(o.Published).getTime() > f.Published.getTime() && order[f.Kind] <= order[o.Kind]) return;   // older news
    var upd = {};
    Object.keys(f).forEach(function (k) { var v = f[k]; if (v === '' || v == null) return; if (String(v) !== String(o[k] == null ? '' : o[k])) upd[k] = v; });
    if (!Object.keys(upd).length) return;
    upd.Updated = now; grSet_(t, o._row, upd);
    var was = o.Kind; Object.keys(upd).forEach(function (k) { o[k] = upd[k]; });
    if (upd.Kind && upd.Kind !== was) moved.push(o);
  });
  return { added: added, moved: moved };
}

/* ---------- reading the feeds ---------- */
function grtGet_(url) {
  for (var i = 0; i < 3; i++) {
    var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { Accept: 'application/json' } }), c = r.getResponseCode();
    if (c === 200) return JSON.parse(r.getContentText());
    if (c === 429 || c === 503 || c === 403) { var wait = Number((r.getHeaders() || {})['Retry-After']) || 5 * (i + 1); if (wait > 30) throw new Error('feed busy, wait ' + wait + 's'); Utilities.sleep(wait * 1000); continue; }   // Find a Tender allows ~20 quick pages then asks for 2 minutes
    throw new Error('feed answered ' + c);
  }
  throw new Error('feed busy');
}
function grtIso_(d) { return Utilities.formatDate(d, 'UTC', "yyyy-MM-dd'T'HH:mm:ss"); }
/** Walks one feed from `from` to `to` (both Dates), newest first, at most maxPages. Returns { found, pages, done, cursor }. */
function grtWalk_(source, from, to, maxPages, cursorUrl, stages) {
  var url = cursorUrl || (source === 'FTS' ? GRT_FTS + '?limit=100&updatedFrom=' + grtIso_(from) + '&updatedTo=' + grtIso_(to)
                                           : GRT_CF + '?limit=100&publishedFrom=' + grtIso_(from) + '&publishedTo=' + grtIso_(to)) + (cursorUrl || !stages ? '' : '&stages=' + stages);
  var found = [], pages = 0, seen = 0, t0 = Date.now();
  var err = '';
  while (url && pages < maxPages && Date.now() - t0 < 240000) {
    var j; try { j = grtGet_(url); } catch (e) { err = e.message; break; }   // feed busy: keep what we have, carry on from here next run
    pages++; if (source === 'FTS' && pages > 1) Utilities.sleep(2500);   // stay under Find a Tender's rate limit
    (j.releases || []).forEach(function (r) { seen++; var why = grtMatch_(r); if (why) { var row = grtRow_(r, source); row['Why it matched'] = why; found.push(row); } });
    url = j.links && j.links.next ? String(j.links.next) : '';
    if (url && !/^https?:/.test(url)) url = (source === 'FTS' ? 'https://www.find-tender.service.gov.uk' : 'https://www.contractsfinder.service.gov.uk') + url;
  }
  return { found: found, pages: pages, seen: seen, done: !url, cursor: url, error: err };
}

/** Hourly: new notices since the last scan on both feeds. Alerts Harvey once per scan. */
function grTenderScan() {
  var busy = CacheService.getScriptCache(); if (busy.get('grt_busy')) return 'busy'; busy.put('grt_busy', '1', 330);   // NOT the script lock: the portal's own saves wait on that
  try {
    var p = PropertiesService.getScriptProperties(), now = new Date(), out = [];
    var found = [];
    ['FTS', 'CF'].forEach(function (src) {
      var key = 'GRT_LAST_' + src, last = p.getProperty(key), from = last ? new Date(Number(last) - 3600000) : new Date(now.getTime() - 3 * 86400000);   // 1h overlap
      try { var w = grtWalk_(src, from, now, 40); found = found.concat(w.found); if (w.done) p.setProperty(key, String(now.getTime())); out.push(src + ' ' + w.seen + ' read, ' + w.found.length + ' matched' + (w.error ? ' (feed busy: ' + w.error + ')' : w.done ? '' : ' (more next run)')); }
      catch (e) { out.push(src + ' failed: ' + e.message); }
    });
    var s = grtSave_(found), ends = grtEndsSoon_();
    var heads = s.added.filter(function (o) { return o.Kind === 'Coming up' || o.Kind === 'Open now'; }).concat(s.moved.filter(function (o) { return o.Kind === 'Open now'; }));
    if (heads.length || ends.length) grtAlert_(heads, ends);
    var msg = out.join(' · ') + ' · ' + s.added.length + ' new, ' + s.moved.length + ' moved on, ' + ends.length + ' ending soon';
    p.setProperty('GRT_LAST_RUN', now.toISOString() + ' ' + msg);
    return msg;
  } finally { busy.remove('grt_busy'); }
}
/** Awarded contracts ending within GRT_ALERT_ENDS_MONTHS that haven't been alerted yet. Marks them so it's once only. */
function grtEndsSoon_() {
  var t = grtTab_(true); if (!t) return [];
  var lim = Date.now() + GRT_ALERT_ENDS_MONTHS * 30.5 * 86400000, out = [];
  grRows_(t, 'Notice ID').forEach(function (o) {
    if (o.Kind !== 'Awarded' || !o['Contract end'] || String(o.Alerted || '').indexOf('ends') !== -1) return;
    var e = new Date(o['Contract end']).getTime(); if (isNaN(e) || e < Date.now() || e > lim) return;
    grSet_(grtTab_(), o._row, { 'Alerted': String(o.Alerted || '') + ' ends ' + Utilities.formatDate(new Date(), 'Europe/London', 'd MMM yyyy') }); out.push(o);
  });
  return out;
}
function grtAlert_(heads, ends) {
  var bits = [];
  if (heads.length) bits.push(heads.length + ' new: ' + heads.slice(0, 3).map(function (o) { return o.Buyer + ' – ' + String(o.Title).slice(0, 50); }).join(' · '));
  if (ends.length) bits.push(ends.length + ' contract' + (ends.length === 1 ? '' : 's') + ' ending soon: ' + ends.slice(0, 2).map(function (o) { return o.Buyer; }).join(', '));
  grAlert_('Garrard tenders', bits.join(' | '));
}

/** Fills in the history (so contract end dates of past awards are known). Runs on a 10-min timer until it reaches
    GRT_BACK_MONTHS back on both feeds, then removes its own timer. Safe to run by hand from the editor too. */
var GRT_BACK_MONTHS = 36;
function grTenderBackfill() {
  var busy = CacheService.getScriptCache(); if (busy.get('grt_busy')) return 'busy'; busy.put('grt_busy', '1', 330);   // NOT the script lock: the portal's own saves wait on that
  try {
    var p = PropertiesService.getScriptProperties(), out = [], left = 0, t0 = Date.now(), found = [];
    ['CF', 'FTS'].forEach(function (src) {
      var key = 'GRT_BACK_' + src, st = JSON.parse(p.getProperty(key) || 'null'), stop = new Date(); stop.setMonth(stop.getMonth() - GRT_BACK_MONTHS);
      if (!st) st = { to: Date.now(), cursor: '' };
      if (st.done) { out.push(src + ' done'); return; }
      while (Date.now() - t0 < 270000) {
        var to = new Date(st.to), from = new Date(Math.max(stop.getTime(), to.getTime() - 14 * 86400000));   // two weeks at a time
        Utilities.sleep(200);
        var w = grtWalk_(src, from, to, 25, st.cursor || '', 'award');   // history: awards only (that's where the end dates and winners are)
        found = found.concat(w.found);
        if (w.done) { st.cursor = ''; st.to = from.getTime(); if (from.getTime() <= stop.getTime()) { st.done = true; break; } }
        else { st.cursor = w.cursor; }
        p.setProperty(key, JSON.stringify(st));
        if (w.error) break;   // feed busy: try again on the next timer
      }
      p.setProperty(key, JSON.stringify(st));
      out.push(src + (st.done ? ' done' : ' back to ' + Utilities.formatDate(new Date(st.to), 'Europe/London', 'd MMM yyyy')));
      if (!st.done) left++;
    });
    var s = grtSave_(found);
    if (!left) ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'grTenderBackfill') ScriptApp.deleteTrigger(tr); });
    var msg = out.join(' · ') + ' · ' + s.added.length + ' added';
    p.setProperty('GRT_BACK_LAST', new Date().toISOString() + ' ' + msg);
    return msg;
  } finally { busy.remove('grt_busy'); }
}
function installTenderRadar() {
  removeTenderRadar();
  ScriptApp.newTrigger('grTenderScan').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('grTenderBackfill').timeBased().everyMinutes(10).create();
  return 'tender radar on: scan hourly, history filling every 10 min until done';
}
function removeTenderRadar() {
  var n = 0; ScriptApp.getProjectTriggers().forEach(function (tr) { if (/^grTender(Scan|Backfill)$/.test(tr.getHandlerFunction())) { ScriptApp.deleteTrigger(tr); n++; } });
  return n + ' tender timer(s) removed';
}
/** Editor check, writes nothing: last 2 days of both feeds, how many matched, and the first few. */
function grTenderDry() {
  var now = new Date(), from = new Date(now.getTime() - 2 * 86400000), out = [];
  ['FTS', 'CF'].forEach(function (src) { var w = grtWalk_(src, from, now, 20); out.push(src + ': ' + w.seen + ' read, ' + w.found.length + ' matched'); w.found.slice(0, 8).forEach(function (f) { out.push('  ' + f.Kind + ' · ' + f.Buyer + ' · ' + f.Title.slice(0, 70) + ' · ' + f['Why it matched']); }); });
  Logger.log(out.join('\n')); return out.join('\n');
}

/* ---------- portal actions (Harvey / Fin) ---------- */
function grtList_() {
  var t = grtTab_(true), rows = grRows_(t, 'Notice ID'), now = Date.now(), lim = now + GRT_ENDS_MONTHS * 30.5 * 86400000;
  var d = function (v) { return v ? new Date(v).getTime() || 0 : 0; };
  var list = rows.map(function (o) {
    var end = d(o['Contract end']), kind = o.Kind;
    if (kind === 'Awarded' && end && end > now && end <= lim) kind = 'Ends soon';
    return { id: String(o['Notice ID']), source: o.Source, kind: kind, type: str_(o['Notice type'], 20), title: str_(o.Title, 300), buyer: str_(o.Buyer, 160),
      contact: str_(o['Buyer contact'], 120), email: str_(o['Buyer email'], 160), phone: str_(o['Buyer phone'], 40), where: str_(o.Where, 60), value: Number(o['Value £']) || 0,
      why: str_(o['Why it matched'], 160), published: d(o.Published), expected: d(o['Tender expected']), engage: d(o['Engagement by']), close: d(o['Bids close']),
      start: d(o['Contract start']), end: end, winner: str_(o.Winner, 300), link: /^https:\/\/www\.(find-tender|contractsfinder)\.service\.gov\.uk\//.test(String(o.Link)) ? String(o.Link) : '',
      status: o.Status || 'New', owner: str_(o.Owner, 80), next: d(o['Next step']), notes: str_(o.Notes, 800) };
  });
  var p = PropertiesService.getScriptProperties();
  return { ok: true, tenders: list, statuses: GRT_STATUS, lastRun: p.getProperty('GRT_LAST_RUN') || '', history: p.getProperty('GRT_BACK_LAST') || '' };
}
function grtSaveRow_(me, q) {
  var t = grtTab_(), id = String(q.id || '').trim(), o = grRows_(t, 'Notice ID').filter(function (x) { return String(x['Notice ID']).trim() === id; })[0];
  if (!o) return { ok: false, error: 'That notice isn\'t there any more.' };
  var f = {};
  if (q.status != null) { if (GRT_STATUS.indexOf(q.status) === -1) return { ok: false, error: 'Unknown status.' }; f.Status = q.status; if (!o.Owner) f.Owner = grName_(me); }
  if (q.notes != null) f.Notes = str_(q.notes, 800);
  if (q.next != null) { var n = q.next ? new Date(q.next) : ''; if (n && isNaN(n.getTime())) return { ok: false, error: 'Pick a date for the next step.' }; f['Next step'] = n; }
  if (q.owner != null) f.Owner = str_(q.owner, 80);
  grSet_(t, o._row, f); log_(me.Email, 'Garrard tender', id + ' · ' + Object.keys(f).join(', '));
  return { ok: true };
}
/** "Call the winner": adds the firm that won a contract to the Garrard call list (they may need a subcontractor). */
function grtWinner_(me, q) {
  var t = grtTab_(true), id = String(q.id || '').trim(), o = grRows_(t, 'Notice ID').filter(function (x) { return String(x['Notice ID']).trim() === id; })[0];
  if (!o || !o.Winner) return { ok: false, error: 'No winner on that notice.' };
  var name = String(q.name || o.Winner.split(',')[0]).trim();
  var r = grAddFirms_(me, '"' + name.replace(/"/g, '""') + '",Main contractor (won: ' + String(o.Buyer).replace(/[",]/g, ' ').slice(0, 60) + '),,,,,');
  if (r.ok && r.added) { var f = grRows_(grTab_(GR_TAB, GR_COLS), 'Firm ID').filter(function (x) { return String(x.Firm).trim() === name; })[0]; if (f) grSet_(grTab_(GR_TAB, GR_COLS), f._row, { 'Notes': 'Won "' + String(o.Title).slice(0, 120) + '" for ' + o.Buyer + (o['Contract end'] ? ', ends ' + fmt_(o['Contract end'], true) : '') + '. Find their number.' }); }
  return r.ok ? { ok: true, added: r.added, already: r.skipped.length > 0, name: name } : r;
}

/** One-off (editor): rows still "New" that today's filter wouldn't keep (national body, no Sussex place in the title)
    are set to "Not for us" with a note. Nothing is deleted. */
function grTenderTidy() {
  var t = grtTab_(true); if (!t) return 'no tab';
  var n = 0; t = grtTab_();
  grRows_(t, 'Notice ID').forEach(function (o) {
    if ((o.Status || 'New') !== 'New' || !GRT_NATIONAL.test(String(o.Buyer)) || GRT_TOWNS.test(String(o.Title)) || GRT_NUTS.test(String(o.Where))) return;
    grSet_(t, o._row, { 'Status': 'Not for us', 'Notes': (o.Notes ? o.Notes + ' · ' : '') + 'auto: national body, work not in Sussex' }); n++;
  });
  return n + ' set to Not for us';
}
