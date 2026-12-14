/* ---------------- Garrard lead scanner (13 Dec 2026, built on login-test; NOT deployed until Harvey says) ----------------
   Every morning: pulls work Garrard can do from across Sussex, filters + ranks it, and drops it on one board
   (Partners › Garrard › Leads for Harvey/Fin, Leads › "Job leads" for reps on the Garrard offer, i.e. Kyle).
   NEVER contacts anyone. It finds and sorts; people call. Read-only to every outside source.
   Sources (plan: claude/garrard/lead-scanner-plan.md):
     Planning   PlanIt API (planit.org.uk, free, no key): approved + newly submitted applications for every Sussex
                council + South Downs NP. Agent/architect name, company and address come with most of them (no phone).
                Brighton (PlanIt copy stale since Feb 2026) + Rother (since Jul 2026): flagged on the board, direct scrape = next step.
     Tenders    rows already found by the tender radar ("Garrard tenders" tab, GarrardTenders.gs): Coming up / Open now only.
     Companies  Companies House: new property management / lettings companies with a Sussex registered office (only once
                Script property CH_KEY is set; Harvey pastes it).
     Lettings   new shop signs / shopfronts / change of use on commercial units (comes through planning).
   Filter: Garrard job types only (building, repairs, voids, plastering, carpentry, plumbing, small refurbs, extensions).
           Specialist-only work dropped (roofing, electrics, heating, groundworks/drainage, solar, trees…).
   Size + distance (Harvey can change): Large anywhere in Sussex · Medium within GRS_DEF.radiusM km · Small within radiusS km of Sompting.
   Dedupe: council ref / notice ID / company number; same address within 90 days; anything whose address or ref is already
           in the intro register. A lead from an architect who's already ours shows "Already ours" instead of a cold call.
   Board: New → Called → Interested → Quoting → Won / Lost, plus Overflow.
     Interested (rep or staff): the intro register is stamped FIRST (date, who called, who they spoke to), the architect/firm
       joins the Garrard pipeline, then a "New job" is logged for Harvey to pass to Ryan, unless Ryan is FULL, in which case
       the lead goes to Overflow (that's the signal for builder no.2). Harvey moves Overflow back when there's room.
     Quoting / Won / Lost (staff): also moves the linked job (Quoted / Won / Lost).
   Capacity (Harvey): max live jobs (New job + Passed to Ryan + Quoted + Won in the last 30 days), max £ won per month,
     or a manual "Ryan is full" switch. Blank = no limit.
   Value: tenders use the published value. Planning leads carry a SIZE band only (S/M/L): no made-up prices.
   Triggers: grsScan every 15 min (installGarrardScan / removeGarrardScan): from 06:00 one council per run (PlanIt rate limit),
     then tenders + Companies House, then done for the day (~09:30). grsDry('Arun') = one area, writes nothing.
   Router (inside garrard_ in Garrard.gs, before the "Only the admin" line):
     if (a.indexOf('grs') === 0) return grsRoute_(me, staff, a, req, lock);   */
var GRS_TAB = 'Garrard leads';
var GRS_COLS = ['Lead ID', 'Found', 'Source', 'Kind', 'Ref', 'Title', 'Job type', 'Trades', 'Size', 'Value £', 'Place', 'Postcode', 'Km',
  'Deadline', 'Council', 'Contact', 'Contact company', 'Contact address', 'Phone', 'Email', 'Link', 'Score', 'Why', 'Status', 'Rep',
  'Last call', 'Called by', 'Spoke to', 'What they said', 'Next date', 'Notes', 'Intro date', 'Intro by', 'Firm ID', 'Job ID', 'Updated'];
var GRS_STATUS = ['New', 'Called', 'Interested', 'Quoting', 'Won', 'Lost', 'Overflow'];
var GRS_REP_SET = ['Called', 'Interested', 'Lost'];                 // what a rep can move a lead to
var GRS_HOME = [50.836657, -0.335351], GRS_HOME_EN = [517312, 105446];   // Garrard, 1 Downlands Close, Sompting BN15 0JL (postcodes.io)
// days: PlanIt runs a few days behind the councils (14 Dec: newest Adur & Worthing decision was 9 Dec), so look back 10 days; repeats are skipped by ref.
var GRS_DEF = { maxLive: '', maxMonth: '', full: false, radiusM: 25, radiusS: 10, days: 10, maxTender: 300000 };   // maxTender: bigger public contracts are main-contractor work (first live dry run 14 Dec showed a £45m one)
var GRS_PLANIT = 'https://www.planit.org.uk/api/applics/json';
var GRS_AREAS = ['Adur and Worthing', 'Arun', 'Chichester', 'Crawley', 'Horsham', 'Mid Sussex', 'Lewes', 'Eastbourne', 'Wealden',
  'Hastings', 'South Downs', 'Brighton', 'Rother'];
var GRS_STALE = { 'Brighton': 'not covered: PlanIt copy stops Feb 2026 and the council site blocks automated reads', 'Rother': 'not covered: PlanIt copy stops Jul 2026 and the council site blocks automated reads' };
/* Never Garrard: noise and specialist-only work (unless the same description also has real building work). */
var GRS_NOISE = /(adjoining authorit|neighbouring authorit|consultation from|approval of details reserved|details reserved by condition|discharge of condition|non[- ]material amendment|variation of condition|removal of condition|lawful(ness)? (development )?certificate for (an )?existing|existing use|\btrees?\b|\btpo\b|\bfell(ing)?\b|crown (lift|reduc)|hedge|dropped kerb|vehicle crossover|telecom|\bmast\b|antenna|satellite dish|prior notification.*(agricultur|telecom|demolition))/i;
var GRS_SPECIALIST = /(re-?roof|roof covering|roof tiles|replacement roof|solar|photovoltaic|\bpv\b|heat pump|ev charg|electric(al)? (works|upgrade|rewire)|rewir|boiler|heating system|drainage|groundworks?|piling|demolition of|swimming pool|lift (installation|replacement)|fence|fencing|gates?\b|cladding replacement|window replacement|replacement windows|upvc windows)/i;
var GRS_BUILD = /(extension|loft|dormer|conversion|convert|refurb|fit[- ]?out|alteration|outbuilding|annexe|garden room|erection of (a|one|1|two|2) |change of use|shopfront|shop front|internal|kitchen|bathroom|remodel|reconfigur|garage)/i;
/* Job types in order: first match wins. [name, test, size S/M/L, trades] */
var GRS_JOBS = [
  ['Two-storey extension', /two[- ]storey|first floor (side |rear )?extension|double storey|part single.{0,20}part two/i, 'L', 'building, carpentry, plastering, plumbing, decorating'],
  ['Change of use / conversion', /change of use|conversion of .*(into|to) (\d+ )?(flats?|dwellings?|self[- ]contained|residential|offices?|shops?|holiday)|convert(ing|ed)? .*(into|to) (\d+ )?(flats?|dwellings?|self[- ]contained)/i, 'L', 'building, carpentry, plastering, plumbing, decorating'],
  ['New home (1-2)', /erection of (a|one|1|two|2) (no\.? )?(new )?(detached |semi-detached |chalet |single[- ]storey |two[- ]storey )?(dwelling|house|bungalow|home)s?/i, 'L', 'building, carpentry, plastering, plumbing, decorating'],
  ['Loft conversion', /loft|dormer|hip[- ]to[- ]gable|roof extension|mansard/i, 'M', 'carpentry, building, plastering'],
  ['Shop / office fit-out', /fit[- ]?out|shopfront|shop front|(internal alterations|refurbishment).{0,40}(shop|unit|office|premises|restaurant|cafe|salon)|(shop|unit|office|premises|restaurant|cafe|salon).{0,40}(internal alterations|refurbishment)/i, 'M', 'carpentry, plastering, decorating, building'],
  ['Extension', /extension|single[- ]storey|orangery|conservatory|wrap[- ]around|garden room extension/i, 'M', 'building, plastering, carpentry, decorating'],
  ['Refurbishment', /refurbish|renovat|internal alterations|remodel|reconfigur/i, 'M', 'building, plastering, carpentry, plumbing, decorating'],
  ['Garage conversion', /garage conversion|convert(ed|ing)? (the |an )?(existing |integral |attached )?garage|conversion of (the |an )?(existing |integral |attached )?garage/i, 'S', 'building, plastering, carpentry'],
  ['Outbuilding / annexe', /outbuilding|annexe|garden room|summer ?house|home office|garden studio/i, 'S', 'building, carpentry'],
  ['Alterations', /alteration|kitchen|bathroom|porch|internal works/i, 'S', 'building, plastering, carpentry']
];
/* A new sign on a commercial unit usually means a new tenant = a fit-out (the lettings signal). */
var GRS_BIG = /(residential development|(comprising|erection of|construction of|for) ([3-9]|\d{2,}|three|four|five|six|seven|eight|nine|ten)\b.{0,30}(dwellings|houses|homes|flats|apartments|units)|\b([3-9]|\d{2,}) no\.? (dwellings|houses|homes|flats|apartments))/i;   // 3+ homes = a main contractor's job, not Garrard's
var GRS_SIGN = /(fascia|projecting|hanging)( and (projecting|hanging|fascia))?.{0,30}signs?|shop ?front.{0,20}sign/i, GRS_COMMERCIAL = /(shop|unit|retail|store|cafe|restaurant|salon|office|premises|showroom|bar\b|pub\b|clinic|gym)/i;

function grsSettings_() { var s = {}; try { s = JSON.parse(PropertiesService.getScriptProperties().getProperty('GRS_SETTINGS') || '{}'); } catch (e) {} var o = {}; Object.keys(GRS_DEF).forEach(function (k) { o[k] = s[k] === undefined ? GRS_DEF[k] : s[k]; }); return o; }
function grsKm_(lat, lng) {
  lat = Number(lat); lng = Number(lng); if (!isFinite(lat) || !isFinite(lng) || (!lat && !lng)) return null;
  var r = function (x) { return x * Math.PI / 180; }, a = Math.pow(Math.sin(r(lat - GRS_HOME[0]) / 2), 2) + Math.cos(r(GRS_HOME[0])) * Math.cos(r(lat)) * Math.pow(Math.sin(r(lng - GRS_HOME[1]) / 2), 2);
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(a)) * 10) / 10;
}
/** Is this Garrard work? → { job, size, trades } or { no: reason }. */
function grsClassify_(desc, appType) {
  var d = String(desc || ''), t = String(appType || '');
  if (/advert/i.test(t) || /advertisement consent/i.test(d)) return GRS_SIGN.test(d) && !/post[- ]mount|totem|hoarding|banner|flag|board|estate|development|directional/i.test(d) ? { job: 'New occupier (new sign)', size: 'M', trades: 'carpentry, plastering, decorating', kind: 'New occupier' } : { no: 'advert' };
  if (GRS_BIG.test(d)) return { no: 'too big (3+ homes)' };
  if (/^(trees?|conditions|amendment)$/i.test(t)) return { no: t.toLowerCase() };
  if (GRS_NOISE.test(d)) return { no: 'not a build' };
  if (GRS_SPECIALIST.test(d) && !GRS_BUILD.test(d)) return { no: 'specialist only' };
  for (var i = 0; i < GRS_JOBS.length; i++) if (GRS_JOBS[i][1].test(d)) return { job: GRS_JOBS[i][0], size: GRS_JOBS[i][2], trades: GRS_JOBS[i][3] };
  return { no: 'not Garrard work' };
}
function grsSizeOk_(size, km, s) {
  if (size === 'L') return true;
  if (km == null) return size === 'M';           // no location: keep medium, drop small
  return size === 'M' ? km <= Number(s.radiusM || GRS_DEF.radiusM) : km <= Number(s.radiusS || GRS_DEF.radiusS);
}
function grsAddrKey_(a) { return String(a || '').toLowerCase().replace(/\b(flat|unit|apartment)\s*\w+\b/g, '').replace(/[^a-z0-9]/g, '').slice(0, 60); }
function grsPc_(s) { var m = String(s || '').toUpperCase().match(/\b([A-Z]{1,2}\d{1,2}[A-Z]?)\s*(\d[A-Z]{2})\b/); return m ? m[1] + ' ' + m[2] : ''; }
/** Score: bigger, closer, fresher, from an architect with several live jobs, with a contact = higher. */
function grsScore_(L, sameAgent) {
  var sz = { L: 40, M: 25, S: 10 }[L.Size] || 15, km = L.Km === '' || L.Km == null ? 20 : Number(L.Km), age = (Date.now() - new Date(L.Found || Date.now()).getTime()) / 86400000;
  var s = sz + Math.max(0, 30 - km) + (L.Kind === 'Approved' ? 10 : L.Kind === 'Open tender' ? 12 : L.Kind === 'New occupier' ? 8 : 0) + (age < 7 ? 15 : age < 14 ? 8 : 0)
    + Math.min(15, 5 * Math.max(0, (sameAgent || 1) - 1)) + (L['Contact company'] || L.Contact ? 5 : 0) + (L.Phone ? 5 : 0);
  if (L.Deadline) { var dl = (new Date(L.Deadline).getTime() - Date.now()) / 86400000; if (dl < 3) s -= 20; else if (dl < 21) s += 10; }
  return Math.round(s);
}

/* ---------- sources ---------- */
/* PlanIt is free and run by one person: it rate-limits hard (checked 13 Dec: ~15 quick requests, then 429 "try again in ~440s").
   So the scan reads ONE area per run, every 15 minutes from 06:00, and backs off when told to. */
function grsFetch_(url) {
  for (var tries = 0; tries < 2; tries++) {
    var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'User-Agent': 'Maystone lead scanner (harvey@maystone.uk), once a day' } }), c = r.getResponseCode(), j = null;
    try { j = JSON.parse(r.getContentText()); } catch (e) {}
    var wait = /try again in (\d+)/i.exec(String(j && j.error || r.getContentText()).slice(0, 300));
    if (c === 429 || wait) return { limited: wait ? Number(wait[1]) : 600 };
    if (c === 200 && j && !j.error) return j;
    if (c >= 500) { Utilities.sleep(4000); continue; }
    return null;
  }
  return null;
}
/** One PlanIt application → a lead (or null with why). */
function grsFromPlanit_(r, area, s) {
  var o = r.other_fields || {}, c = grsClassify_(r.description, r.app_type || o.application_type);
  if (c.no) return { drop: c.no };
  var km = r._km !== undefined ? r._km : grsKm_(r.location_y != null ? r.location_y : o.lat, r.location_x != null ? r.location_x : o.lng);
  if (!grsSizeOk_(c.size, km, s)) return { drop: 'too small for the distance' };
  var st = String(r.app_state || ''), kind = c.kind || (st === 'Permitted' || st === 'Conditions' ? 'Approved' : st === 'Undecided' ? 'Submitted (early)' : '');
  if (!kind) return { drop: st.toLowerCase() || 'decided' };
  return { lead: { 'Source': 'Planning', 'Kind': kind, 'Ref': String(r.area_name || area) + ' ' + String(r.uid || r.reference || r.name || ''), 'Title': str_(r.description, 300),
    'Job type': c.job, 'Trades': c.trades, 'Size': c.size, 'Value £': '', 'Place': str_(r.address, 160), 'Postcode': grsPc_(r.postcode || r.address), 'Km': km == null ? '' : km,
    'Deadline': '', 'Council': str_(r.area_name || area, 60), 'Contact': str_(o.agent_name, 100), 'Contact company': str_(o.agent_company, 120), 'Contact address': str_(o.agent_address, 200),
    'Phone': grDigits_(o.agent_phone), 'Email': str_(o.agent_email, 120), 'Link': str_(r.url || r.link, 300), 'Why': (kind === 'Approved' ? 'Approved ' + String(r.decided_date || '') : 'Submitted ' + String(r.start_date || '')) + ' · ' + c.job } };
}
/** Planning for every Sussex area: decided in the last few days + newly submitted. Returns {leads, health, dropped}. */
function grsPlanning_(s, areas) {
  var since = Utilities.formatDate(new Date(Date.now() - Number(s.days || 3) * 86400000), 'Europe/London', 'yyyy-MM-dd'), out = [], health = {}, dropped = {}, limited = 0;
  (areas || GRS_AREAS).forEach(function (area) {
    var got = 0, newest = '';
    if (limited) return;
    if (GRS_DIRECT[area]) {   // council read direct (PlanIt's copy is stale)
      try { var dr = GRS_DIRECT[area](s); dr.records.forEach(function (r) { var x = grsFromPlanit_(r, area, s); if (x.lead) out.push(x.lead); else dropped[x.drop] = (dropped[x.drop] || 0) + 1; }); Object.keys(dr.dropped).forEach(function (k) { dropped[k] = (dropped[k] || 0) + dr.dropped[k]; }); health[area] = 'read direct: ' + dr.listed + ' listed, ' + dr.records.length + ' checked'; }
      catch (e) { health[area] = 'direct read failed: ' + String(e && e.message || e).slice(0, 80); }
      return;
    }
    if (GRS_STALE[area]) { health[area] = GRS_STALE[area]; return; }   // PlanIt's copy is stale: don't spend requests on it
    ['decided_start=' + since, 'start_date=' + since].forEach(function (q) {
      for (var page = 1; page <= 5 && !limited; page++) {
        var j = grsFetch_(GRS_PLANIT + '?auth=' + encodeURIComponent(area) + '&' + q + '&pg_sz=200&page=' + page);
        if (j && j.limited) { limited = j.limited; health[area] = 'PlanIt busy, retrying'; return; }
        if (!j) { health[area] = 'feed didn\'t answer'; return; }
        var rs = j.records || []; got += rs.length;
        rs.forEach(function (r) { var d = String(r.decided_date || r.start_date || ''); if (d > newest) newest = d; var x = grsFromPlanit_(r, area, s); if (x.lead) out.push(x.lead); else dropped[x.drop] = (dropped[x.drop] || 0) + 1; });
        if (rs.length < 200) break;
        Utilities.sleep(3000);
      }
      Utilities.sleep(3000);
    });
    if (!health[area]) health[area] = GRS_STALE[area] ? GRS_STALE[area] : got + ' read' + (newest ? ', newest ' + newest : '');
  });
  return { leads: out, health: health, dropped: dropped, limited: limited };
}
/** Tender radar rows still worth a call (Coming up / Open now, not "Not for us", not specialist-only). */
function grsTenders_(s) {
  if (typeof grtTab_ !== 'function') return [];
  var t = grtTab_(true); if (!t) return [];
  return grRows_(t, 'Notice ID').filter(function (o) { return ['Coming up', 'Open now'].indexOf(String(o.Kind)) !== -1 && ['Not for us', 'Lost', 'Won'].indexOf(String(o.Status)) === -1; })
    .map(function (o) {
      var title = String(o.Title || ''), v = Number(o['Value £'] || 0);
      if (GRS_SPECIALIST.test(title) && !GRS_BUILD.test(title) && !/repair|maintenance|void/i.test(title)) return null;
      if (v && Number(s.maxTender || GRS_DEF.maxTender) && v > Number(s.maxTender || GRS_DEF.maxTender)) return null;
      var size = v >= 50000 ? 'L' : v >= 15000 ? 'M' : v > 0 ? 'S' : 'M', c = grsClassify_(title, ''), dl = o['Bids close'] || o['Engagement by'] || o['Tender expected'] || '';
      return { 'Source': 'Tender', 'Kind': o.Kind === 'Open now' ? 'Open tender' : 'Tender coming up', 'Ref': 'Tender ' + String(o['Notice ID']), 'Title': str_(title, 300),
        'Job type': c.job || str_(o['Work type'], 60) || 'Repairs / maintenance', 'Trades': c.trades || 'building, plastering, carpentry, plumbing, decorating', 'Size': size, 'Value £': v || '',
        'Place': str_(o.Where, 160), 'Postcode': grsPc_(o.Where), 'Km': '', 'Deadline': dl, 'Council': '', 'Contact': str_(o['Buyer contact'], 100), 'Contact company': str_(o.Buyer, 120),
        'Contact address': '', 'Phone': str_(o['Buyer phone'], 40), 'Email': str_(o['Buyer email'], 120), 'Link': str_(o.Link, 300), 'Why': String(o.Kind) + ' · ' + str_(o['Why it matched'], 120) };
    }).filter(Boolean);
}
/** New property management / lettings companies with a Sussex registered office, incorporated in the last 30 days. Needs CH_KEY. */
var GRS_SIC = ['68320', '68310', '81100'];   // property management fee/contract · estate/letting agents · combined facilities support (68209 'letting own property' dropped 14 Dec: mostly one-landlord buy-to-let companies)
function grsCompanies_(s) {
  var key = PropertiesService.getScriptProperties().getProperty('CH_KEY'); if (!key) return { leads: [], note: 'no Companies House key yet' };
  var from = Utilities.formatDate(new Date(Date.now() - 30 * 86400000), 'Europe/London', 'yyyy-MM-dd'), out = [];
  var auth = { muteHttpExceptions: true, headers: { Authorization: 'Basic ' + Utilities.base64Encode(key + ':') } };
  var r = UrlFetchApp.fetch('https://api.company-information.service.gov.uk/advanced-search/companies?company_status=active&incorporated_from=' + from + '&sic_codes=' + GRS_SIC.join(',') + '&size=5000', auth);
  if (r.getResponseCode() !== 200) return { leads: [], note: 'Companies House answered ' + r.getResponseCode() };
  var items = (JSON.parse(r.getContentText()).items || []);
  items.forEach(function (it) {
    var a = it.registered_office_address || {}, pc = grsPc_(a.postal_code);
    if (!pc || (typeof GRT_PC !== 'undefined' ? !GRT_PC.test(pc) : !/^BN/.test(pc))) return;
    out.push({ 'Source': 'Companies House', 'Kind': 'New company', 'Ref': 'CH ' + it.company_number, 'Title': 'New ' + ((it.sic_codes || []).indexOf('68320') !== -1 ? 'property management' : 'property / lettings') + ' company: ' + str_(it.company_name, 120),
      'Job type': 'Repairs / maintenance (new account)', 'Trades': 'building, plastering, carpentry, plumbing, decorating', 'Size': 'M', 'Value £': '', 'Place': [a.locality, a.postal_code].filter(Boolean).join(', '),
      'Postcode': pc, 'Km': '', 'Deadline': '', 'Council': '', 'Contact': '', 'Contact company': str_(it.company_name, 120), 'Contact address': [a.address_line_1, a.locality, a.postal_code].filter(Boolean).join(', '),
      'Phone': '', 'Email': '', 'Link': 'https://find-and-update.company-information.service.gov.uk/company/' + it.company_number, 'Why': 'Incorporated ' + String(it.date_of_creation || '') + ' · SIC ' + (it.sic_codes || []).join(' ') });
  });
  return { leads: out, note: out.length + ' Sussex of ' + items.length };
}


/* ---------- councils read direct (PlanIt's copy is stale) ----------
   Both return PlanIt-shaped records ({uid, area_name, app_state, description, address, postcode, decided_date, start_date,
   url, _km, other_fields:{agent_name, agent_company, agent_address, agent_phone, agent_email}}) so grsFromPlanit_ does the rest.
   Only applications that pass the job filter get their detail pages read. Applications already on the board aren't re-read
   (except a submitted one that's now in the decided list). Read-only; public pages; a few requests a day. */
/* 14 Dec: both councils' bot protection refuses Google's servers (Brighton 403, Rother captcha). We don't route around that.
   Readers kept for if a council allows it (or for parsing their alert emails); OFF until then. */
var GRS_DIRECT = {};   // e.g. { 'Brighton': grsBrighton_, 'Rother': grsRother_ }
function grsHttp_(url, opt) {
  opt = opt || {}; var o = { muteHttpExceptions: true, followRedirects: opt.follow !== false, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Maystone lead scanner; harvey@maystone.uk)' } };
  if (opt.cookie) o.headers.Cookie = opt.cookie; if (opt.payload) { o.method = 'post'; o.payload = opt.payload; o.contentType = 'application/x-www-form-urlencoded'; }
  var r = UrlFetchApp.fetch(url, o), h = r.getAllHeaders ? r.getAllHeaders() : {}, sc = h['Set-Cookie'] || h['set-cookie'] || [];
  if (!Array.isArray(sc)) sc = [sc];
  return { code: r.getResponseCode(), text: r.getContentText(), cookies: sc.map(function (c) { return String(c).split(';')[0]; }).filter(Boolean) };
}
function grsJar_(jar, add) { (add || []).forEach(function (c) { var k = c.split('=')[0]; jar = jar.filter(function (x) { return x.split('=')[0] !== k; }); jar.push(c); }); return jar; }
function grsTxt_(h) { return String(h || '').replace(/<br\s*\/?>/gi, ', ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim(); }
function grsMondays_(n, fmt) { var out = [], d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); for (var i = 0; i < n; i++) { out.push(Utilities.formatDate(new Date(d.getTime() - i * 7 * 86400000), 'Europe/London', fmt)); } return out; }
function grsKmEN_(e, n) { e = Number(e); n = Number(n); return isFinite(e) && isFinite(n) && e > 0 && n > 0 ? Math.round(Math.sqrt(Math.pow(e - GRS_HOME_EN[0], 2) + Math.pow(n - GRS_HOME_EN[1], 2)) / 100) / 10 : null; }
function grsPcKm_(pcs) {   // postcode → km from Sompting via postcodes.io (free, no key), 100 at a time
  var out = {}, list = pcs.filter(function (p, i) { return p && pcs.indexOf(p) === i; });
  for (var i = 0; i < list.length; i += 100) {
    try { var r = UrlFetchApp.fetch('https://api.postcodes.io/postcodes', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ postcodes: list.slice(i, i + 100) }), muteHttpExceptions: true });
      if (r.getResponseCode() === 200) (JSON.parse(r.getContentText()).result || []).forEach(function (x) { if (x.result) out[x.query] = grsKmEN_(x.result.eastings, x.result.northings); }); } catch (e) {}
  }
  return out;
}
function grsBoardRefs_() { var m = {}; try { grRows_(grsTab_(true), 'Lead ID').forEach(function (o) { m[String(o.Ref)] = String(o.Kind || ''); }); } catch (e) {} return m; }
function grsDecision_(d) {
  d = String(d || '');
  if (/refus|withdr|declin|invalid|not lawful|dismiss/i.test(d)) return 'Rejected';
  if (/approv|grant|permit|not required|lawful|allowed/i.test(d)) return 'Permitted';
  if (/objection|no comment|observations|completed|raise no|consult/i.test(d)) return 'Consultation';
  return d ? 'Other' : 'Undecided';
}
/** Brighton & Hove: Idox Public Access weekly lists (decided + validated, this week + last), then summary + contacts tabs. */
function grsBrighton_(s) {
  var base = 'https://publicaccess.brighton-hove.gov.uk/online-applications', known = grsBoardRefs_(), recs = [], dropped = {}, listed = 0, seen = {};
  grsMondays_(2, 'dd MMM yyyy').forEach(function (wk) {
    ['DC_Decided', 'DC_Validated'].forEach(function (dt) {
      var g = grsHttp_(base + '/search.do?action=weeklyList'), jar = grsJar_([], g.cookies), csrf = (g.text.match(/name="_csrf"\s+value="([^"]+)"/) || [])[1];
      if (!csrf) throw new Error('Brighton weekly list blocked (' + g.code + ')');
      var p = grsHttp_(base + '/weeklyListResults.do?action=firstPage', { cookie: jar.join('; '), payload: { _csrf: csrf, 'searchCriteria.parish': '', 'searchCriteria.ward': '', week: wk, dateType: dt, searchType: 'Application' } });
      jar = grsJar_(jar, p.cookies);
      var pg = grsHttp_(base + '/pagedSearchResults.do?action=page&searchCriteria.page=1&searchCriteria.resultsPerPage=100', { cookie: jar.join('; ') }), html = /searchresult/.test(pg.text) ? pg.text : p.text;
      var re = /<li class="searchresult">([\s\S]*?)<\/li>/g, m;
      while ((m = re.exec(html))) {
        var li = m[1], key = (li.match(/keyVal=([A-Z0-9]+)/) || [])[1], desc = grsTxt_((li.match(/summaryLinkTextClamp">([\s\S]*?)<\/div>/) || [])[1]),
          addr = grsTxt_((li.match(/<p class="address">([\s\S]*?)<\/p>/) || [])[1]), ref = (grsTxt_((li.match(/<p class="metaInfo">([\s\S]*?)<\/p>/) || [])[1]).match(/Ref\. No:\s*(\S+)/) || [])[1] || key;
        if (!key || seen[ref]) continue; seen[ref] = 1; listed++;
        var c = grsClassify_(desc, ''); if (c.no) { dropped[c.no] = (dropped[c.no] || 0) + 1; continue; }
        var old = known['Brighton ' + ref]; if (old && !(dt === 'DC_Decided' && /^Submitted/.test(old))) continue;
        var state = 'Undecided', dec = '', got = '';
        if (dt === 'DC_Decided') {
          Utilities.sleep(400);
          var sm = grsHttp_(base + '/applicationDetails.do?activeTab=summary&keyVal=' + key, { cookie: jar.join('; ') }).text, f = {};
          sm.replace(/<th[^>]*>\s*([\s\S]*?)\s*<\/th>\s*<td[^>]*>\s*([\s\S]*?)\s*<\/td>/g, function (z, k, v) { f[grsTxt_(k)] = grsTxt_(v); });
          state = grsDecision_(f.Decision); dec = f['Decision Issued Date'] || ''; got = f['Application Validated'] || '';
          if (state !== 'Permitted') { dropped[state === 'Rejected' ? 'Rejected' : 'not approved'] = (dropped[state === 'Rejected' ? 'Rejected' : 'not approved'] || 0) + 1; continue; }
        }
        Utilities.sleep(400);
        var ct = grsHttp_(base + '/applicationDetails.do?activeTab=contacts&keyVal=' + key, { cookie: jar.join('; ') }).text, ag = (ct.match(/<div class="agents">([\s\S]*?)<\/div>/) || [])[1] || '', af = {};
        ag.replace(/<th[^>]*>\s*([\s\S]*?)\s*<\/th>\s*<td[^>]*>\s*([\s\S]*?)\s*<\/td>/g, function (z, k, v) { af[grsTxt_(k).toLowerCase()] = grsTxt_(v); });
        var who = grsTxt_((ag.match(/<p>([\s\S]*?)<\/p>/) || [])[1]), firm = /\b(ltd|limited|llp|architect|design|planning|associates|studio|consult|surveyor|partnership|& co)\b/i.test(who);
        recs.push({ uid: ref, area_name: 'Brighton', app_state: state, app_type: '', description: desc, address: addr, postcode: grsPc_(addr), decided_date: dec, start_date: got,
          url: base + '/applicationDetails.do?activeTab=summary&keyVal=' + key,
          other_fields: { agent_name: firm ? '' : who, agent_company: firm ? who : '', agent_address: '', agent_phone: af.phone || af.telephone || '', agent_email: af['e-mail'] || af.email || '' } });
      }
      Utilities.sleep(800);
    });
  });
  var km = grsPcKm_(recs.map(function (r) { return r.postcode; })); recs.forEach(function (r) { r._km = km[r.postcode] !== undefined ? km[r.postcode] : null; });
  return { records: recs, dropped: dropped, listed: listed };
}
/** Rother: council weekly lists (determined + received, this week + last), then the application page for the agent + grid reference. */
function grsRother_(s) {
  var base = 'https://online.rother.gov.uk/planning/index.html', known = grsBoardRefs_(), recs = [], dropped = {}, listed = 0, seen = {};
  grsMondays_(2, 'dd/MM/yyyy').forEach(function (wk) {
    ['getDeterminedWeeklyList', 'getReceivedWeeklyList'].forEach(function (fa) {
      var t = grsHttp_(base + '?fa=' + fa, { payload: { week: wk, fa: fa } }).text;
      if (!/data-label="Proposal"/.test(t) && !/<tbody/.test(t)) throw new Error('Rother weekly list didn\'t load');
      var re = /<tr>([\s\S]*?)<\/tr>/g, m;
      while ((m = re.exec(t))) {
        var f = {}; m[1].replace(/<td data-label="([^"]+)"[^>]*>([\s\S]*?)<\/td>/g, function (z, k, v) { f[k] = grsTxt_(v); });
        var id = (m[1].match(/getApplication&(?:amp;)?id=(\d+)/) || [])[1], ref = f.Application; if (!ref || !id || seen[ref]) continue; seen[ref] = 1; listed++;
        if (/\/(NA|LBC|DPO|CON|DOC|NMA|TPO|TCA|ADV)$/i.test(ref)) { dropped['not a build'] = (dropped['not a build'] || 0) + 1; continue; }   // other councils' consultations, listed-building twins, conditions, trees, adverts
        var c = grsClassify_(f.Proposal, ''); if (c.no) { dropped[c.no] = (dropped[c.no] || 0) + 1; continue; }
        var state = fa === 'getReceivedWeeklyList' ? 'Undecided' : grsDecision_(f.Decision);
        if (state !== 'Permitted' && state !== 'Undecided') { dropped[state === 'Rejected' ? 'Rejected' : 'not approved'] = (dropped[state === 'Rejected' ? 'Rejected' : 'not approved'] || 0) + 1; continue; }
        var old = known['Rother ' + ref]; if (old && !(state === 'Permitted' && /^Submitted/.test(old))) continue;
        Utilities.sleep(500);
        var d = grsHttp_(base + '?fa=getApplication&id=' + id).text, g = {};
        d.replace(/<strong>\s*([^<:]+?)\s*:\s*<\/strong>\s*<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/g, function (z, k, v) { g[k.trim()] = grsTxt_(v); });
        var ag = String(g.Agent || ''), am = ag.match(/^(.*?)\s*\(([^)]*)\)\s*$/), en = String(g['Grid Reference'] || '').split(/[,\s]+/);
        recs.push({ uid: ref, area_name: 'Rother', app_state: state, app_type: '', description: f.Proposal, address: f['Location Details'] || g.Location || '', postcode: grsPc_(f['Location Details'] || g.Location),
          decided_date: g['Decision Date'] || '', start_date: g['Received Date'] || g['Valid Date'] || '', url: base + '?fa=getApplication&id=' + id, _km: grsKmEN_(en[0], en[1]),
          other_fields: { agent_name: am ? am[1] : ag, agent_company: am ? am[2] : '', agent_address: '' } });
      }
      Utilities.sleep(800);
    });
  });
  return { records: recs, dropped: dropped, listed: listed };
}

/* ---------- the daily scan ---------- */
function grsTab_(readOnly) { return grTab_(GRS_TAB, GRS_COLS, readOnly); }
function grsKnown_() {
  var refs = {}, addrs = {}, agents = {}, reg = {}, cutoff = Date.now() - 90 * 86400000;
  grRows_(grsTab_(true), 'Lead ID').forEach(function (o) {
    refs[String(o.Ref)] = o;
    var k = grsAddrKey_(o.Place); if (k && (grMs_(o.Found) > cutoff || ['New', 'Called', 'Interested', 'Quoting', 'Overflow'].indexOf(String(o.Status)) !== -1)) addrs[k] = o;
  });
  grRows_(grTab_(GR_REG, GR_REG_COLS, true), 'Firm ID').forEach(function (o) {
    var w = String(o['What happened'] || ''); var m = w.match(/\(ref ([^)]+)\)/); if (m) reg['ref:' + m[1]] = o;
    var a = w.match(/\(at ([^)]+)\)/); if (a) reg['addr:' + grsAddrKey_(a[1])] = o;
  });
  grRows_(grTab_(GR_TAB, GR_COLS, true), 'Firm ID').forEach(function (o) { if (o['Intro date']) agents[String(o.Firm).trim().toLowerCase()] = o; });
  return { refs: refs, addrs: addrs, agents: agents, reg: reg };
}
/** Runs the scan. dry = read everything, write nothing, return what it would add. */
function grsRun_(dry, opt) {
  opt = opt || {};
  var s = grsSettings_(), p = grsPlanning_(s, opt.areas), extras = opt.extras !== false, tenders = extras ? grsTenders_(s) : [], ch = extras ? grsCompanies_(s) : { leads: [], note: '' }, known = grsKnown_(), now = new Date();
  var all = p.leads.concat(tenders).concat(ch.leads), add = [], seen = {}, skipped = { 'already on the board': 0, 'same address': 0, 'in the intro register': 0 }, updated = 0;
  var t = dry ? null : grsTab_(), max = 0;
  grRows_(grsTab_(true), 'Lead ID').forEach(function (o) { var m = String(o['Lead ID']).match(/^GL(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  all.forEach(function (L) {
    var ref = String(L.Ref), ak = grsAddrKey_(L.Place), old = known.refs[ref];
    if (old) {   // already on the board: move it on if the council has decided since
      if (!dry && /^Submitted/.test(String(old.Kind)) && L.Kind === 'Approved') { grSet_(t, old._row, { 'Kind': 'Approved', 'Why': L.Why, 'Updated': now }); updated++; }
      skipped['already on the board']++; return;
    }
    if (seen[ref]) return; seen[ref] = 1;
    if (known.reg['ref:' + ref] || (ak && known.reg['addr:' + ak])) { skipped['in the intro register']++; return; }
    if (ak && (known.addrs[ak] || seen['a:' + ak])) { skipped['same address']++; return; }
    if (ak) seen['a:' + ak] = 1;
    var ours = known.agents[String(L['Contact company'] || L.Contact || '').trim().toLowerCase()];
    if (ours) L.Why = 'Already ours: ' + ours.Firm + (ours['Contact name'] ? ' (' + ours['Contact name'] + ')' : '') + ' · ' + L.Why;
    L['Lead ID'] = 'GL' + (++max); L.Found = now; L.Status = 'New'; L.Updated = now;
    add.push(L);
  });
  // repeat architects score higher: count live leads per agent (board + today's)
  var per = {}, keyOf = function (o) { return String(o['Contact company'] || o.Contact || '').trim().toLowerCase(); };
  grRows_(grsTab_(true), 'Lead ID').filter(function (o) { return ['New', 'Called', 'Interested', 'Quoting'].indexOf(String(o.Status)) !== -1; }).concat(add).forEach(function (o) { var k = keyOf(o); if (k) per[k] = (per[k] || 0) + 1; });
  add.forEach(function (L) { L.Score = grsScore_(L, per[keyOf(L)] || 1); });
  add.sort(function (a, b) { return b.Score - a.Score; });
  if (!dry) add.forEach(function (L) { grAppend_(t, L); });
  var sum = { at: now.toISOString(), dry: !!dry, added: add.length, updated: updated, skipped: skipped, dropped: p.dropped, health: p.health, limited: p.limited, tenders: extras ? tenders.length : null, companies: extras ? (ch.note || ch.leads.length) : null,
    byKind: add.reduce(function (m, L) { m[L.Kind] = (m[L.Kind] || 0) + 1; return m; }, {}) };
  return { sum: sum, leads: add };
}
/** Timer, every 15 min. From 06:00 UK each day it works through GRS_AREAS one area per run (PlanIt's rate limit), then
    tenders + Companies House once, then rests until tomorrow. Progress in Script property GRS_CYCLE. */
function grsScan() {
  var busy = CacheService.getScriptCache(); if (busy.get('grs_busy')) return 'busy'; busy.put('grs_busy', '1', 330);   // NOT the script lock: the portal's own saves wait on that
  try {
    var P = PropertiesService.getScriptProperties(), today = Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd'), hour = Number(Utilities.formatDate(new Date(), 'Europe/London', 'H'));
    var cy = {}; try { cy = JSON.parse(P.getProperty('GRS_CYCLE') || '{}'); } catch (e) {}
    if (cy.day !== today) { if (hour < 6) return 'waiting for 06:00'; cy = { day: today, i: 0, added: 0, health: {}, dropped: {}, done: false, top: '' }; }
    if (cy.done) return 'done for today';
    if (cy.resume && Date.now() < cy.resume) return 'PlanIt asked us to wait';
    var last = cy.i >= GRS_AREAS.length, r = grsRun_(false, last ? { areas: [], extras: true } : { areas: [GRS_AREAS[cy.i]], extras: false });
    cy.added += r.sum.added; Object.keys(r.sum.health).forEach(function (k) { cy.health[k] = r.sum.health[k]; });
    Object.keys(r.sum.dropped || {}).forEach(function (k) { cy.dropped[k] = (cy.dropped[k] || 0) + r.sum.dropped[k]; });
    if (r.leads[0] && (!cy.topScore || r.leads[0].Score > cy.topScore)) { cy.topScore = r.leads[0].Score; cy.top = String(r.leads[0]['Job type']) + ' · ' + String(r.leads[0].Place || '').split(',').slice(-2).join(',').trim(); }
    if (r.sum.limited) cy.resume = Date.now() + (r.sum.limited + 60) * 1000; else { cy.resume = 0; cy.i++; }
    if (last && !r.sum.limited) {
      cy.done = true;
      P.setProperty('GRS_LAST', JSON.stringify({ at: new Date().toISOString(), added: cy.added, health: cy.health, dropped: cy.dropped, tenders: r.sum.tenders, companies: r.sum.companies }));
      if (cy.added) grAlert_('Garrard: ' + cy.added + ' new job leads', 'Best: ' + cy.top);
    }
    P.setProperty('GRS_CYCLE', JSON.stringify(cy));
    return JSON.stringify({ area: last ? 'tenders + companies' : GRS_AREAS[cy.i - (r.sum.limited ? 0 : 1)], added: r.sum.added, limited: r.sum.limited || 0 });
  } finally { busy.remove('grs_busy'); }
}
/** Editor: what the scan would add for ONE area (default Adur and Worthing). Writes nothing. Logs no names, only counts + job types. */
function grsDry(area) { var r = grsRun_(true, { areas: [area || 'Adur and Worthing'], extras: true }); Logger.log(JSON.stringify(r.sum)); Logger.log(r.leads.slice(0, 15).map(function (L) { return L.Score + ' · ' + L.Kind + ' · ' + L['Job type'] + ' · ' + L.Size + ' · ' + (L.Km === '' ? '?' : L.Km + ' km') + ' · ' + (L['Contact company'] || L.Contact ? 'has agent' : 'no agent'); }).join('\n')); return r.sum; }
function installGarrardScan() { removeGarrardScan(); ScriptApp.newTrigger('grsScan').timeBased().everyMinutes(15).create(); return 'Garrard lead scan on (every 15 min from 06:00, one council at a time, done by ~09:30)'; }
function removeGarrardScan() { ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'grsScan') ScriptApp.deleteTrigger(tr); }); return 'Garrard lead scan off'; }

/* ---------- capacity ---------- */
function grsCapacity_() {
  var s = grsSettings_(), live = 0, month = 0, ym = Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM'), cut = Date.now() - 30 * 86400000;
  grRows_(grTab_(GR_JOBS, GR_JOB_COLS, true), 'Job ID').forEach(function (o) {
    var st = String(o.Stage || 'New job');
    if (['New job', 'Passed to Ryan', 'Quoted'].indexOf(st) !== -1 || (st === 'Won' && grMs_(o.Won) > cut)) live++;
    if (st === 'Won' && o.Won && Utilities.formatDate(new Date(o.Won), 'Europe/London', 'yyyy-MM') === ym) month += Number(grMoney_(o['Value £'])) || 0;
  });
  var full = !!s.full || (s.maxLive !== '' && s.maxLive != null && live >= Number(s.maxLive)) || (s.maxMonth !== '' && s.maxMonth != null && month >= Number(s.maxMonth));
  return { live: live, month: Math.round(month), maxLive: s.maxLive, maxMonth: s.maxMonth, manual: !!s.full, full: full, radiusM: s.radiusM, radiusS: s.radiusS,
    why: s.full ? 'switched to full' : full ? (s.maxLive !== '' && live >= Number(s.maxLive) ? live + ' live jobs (max ' + s.maxLive + ')' : '£' + Math.round(month) + ' won this month (max £' + s.maxMonth + ')') : '' };
}

/* ---------- portal actions ---------- */
function grsLead_(o, staff) {
  var x = { id: String(o['Lead ID']), found: grMs_(o.Found), source: str_(o.Source, 40), kind: str_(o.Kind, 40), ref: str_(o.Ref, 120), title: str_(o.Title, 300), job: str_(o['Job type'], 60),
    trades: str_(o.Trades, 120), size: str_(o.Size, 2), value: Number(o['Value £'] || 0), place: str_(o.Place, 160), pc: str_(o.Postcode, 10), km: o.Km === '' ? null : Number(o.Km),
    deadline: grMs_(o.Deadline), council: str_(o.Council, 60), contact: str_(o.Contact, 100), company: str_(o['Contact company'], 120), caddr: str_(o['Contact address'], 200),
    phone: grDigits_(o.Phone), email: str_(o.Email, 120), link: str_(o.Link, 300), score: Number(o.Score || 0), why: str_(o.Why, 300), status: String(o.Status || 'New'),
    lastCall: grMs_(o['Last call']), by: str_(o['Called by'], 80), spoke: str_(o['Spoke to'], 100), said: str_(o['What they said'], 500), next: grMs_(o['Next date']), notes: str_(o.Notes, 800),
    intro: o['Intro date'] ? fmt_(o['Intro date'], true) : '', introBy: str_(o['Intro by'], 80), firmId: str_(o['Firm ID'], 20), jobId: str_(o['Job ID'], 20) };
  if (staff) x.rep = cleanEmail_(o.Rep); else { delete x.value; delete x.jobId; }   // reps don't see money
  return x;
}
function grsRoute_(me, staff, a, req, lock) {
  if (a === 'grsList') return grsList_(me, staff);
  if (a === 'grsSave') { lock.waitLock(20000); return grsSave_(me, staff, req); }
  if (!staff) return { ok: false, error: 'Only the admin can do that.' };
  if (!isAdmin_(me)) return { ok: false, error: 'Only Harvey can do that.' };
  if (a === 'grsSetup') return grsSetup_(me, req);
  if (a === 'grsScanNow') { var r = grsRun_(true, { areas: [GRS_AREAS.indexOf(req.area) !== -1 ? req.area : GRS_AREAS[0]], extras: false }); return { ok: true, sum: r.sum, top: r.leads.slice(0, 10).map(function (L) { return { job: L['Job type'], size: L.Size, km: L.Km, kind: L.Kind, score: L.Score }; }) }; }   // dry only
  return { ok: false, error: 'Unknown action.' };
}
function grsList_(me, staff) {
  var rows = grRows_(grsTab_(true), 'Lead ID'), mine = cleanEmail_(me.Email);
  var list = rows.filter(function (o) { var st = String(o.Status || 'New'), rep = cleanEmail_(o.Rep); return staff || (st === 'New' && !rep) || rep === mine; })
    .map(function (o) { return grsLead_(o, staff); });
  list.sort(function (a, b) { return (a.next && a.next < Date.now() ? 0 : 1) - (b.next && b.next < Date.now() ? 0 : 1) || b.score - a.score; });
  var out = { ok: true, leads: list, statuses: GRS_STATUS };
  if (staff) {
    var last = {}; try { last = JSON.parse(PropertiesService.getScriptProperties().getProperty('GRS_LAST') || '{}'); } catch (e) {}
    var trades = {}; list.filter(function (x) { return x.status === 'Overflow'; }).forEach(function (x) { x.trades.split(/,\s*/).forEach(function (t) { if (t) trades[t] = (trades[t] || 0) + 1; }); });
    out.capacity = grsCapacity_(); out.last = last; out.overflowTrades = trades;
  }
  return out;
}
/** Status moves + call notes. Interested stamps the intro register FIRST, then pipeline firm, then job (or Overflow if Ryan is full). */
function grsSave_(me, staff, q) {
  var t = grsTab_(), id = String(q.id || '').trim(), o = grRows_(t, 'Lead ID').filter(function (x) { return String(x['Lead ID']).trim() === id; })[0];
  if (!o) return { ok: false, error: 'That lead isn\'t on the board any more.' };
  var who = grName_(me), cur = String(o.Status || 'New'), to = q.status ? String(q.status) : '', f = { 'Updated': new Date() };
  if (!staff) {
    if (o.Rep && cleanEmail_(o.Rep) !== cleanEmail_(me.Email)) return { ok: false, error: 'Someone else has this one.' };
    if (to && GRS_REP_SET.indexOf(to) === -1) return { ok: false, error: 'Harvey moves leads past Interested.' };
    if (['New', 'Called'].indexOf(cur) === -1 && to) return { ok: false, error: 'This one\'s already been passed on.' };
  }
  if (to && GRS_STATUS.indexOf(to) === -1) return { ok: false, error: 'Unknown status.' };
  ['contact', 'company', 'phone', 'email', 'notes'].forEach(function (k) { if (q[k] != null) f[{ contact: 'Contact', company: 'Contact company', phone: 'Phone', email: 'Email', notes: 'Notes' }[k]] = k === 'phone' ? grDigits_(q.phone) : str_(q[k], k === 'notes' ? 800 : 120); });
  if (q.next != null) { var n = q.next ? new Date(q.next) : ''; f['Next date'] = n && !isNaN(n.getTime()) ? n : ''; }
  var said = str_(q.said, 500), spoke = str_(q.spoke, 100);
  if (to === 'Called' || to === 'Interested' || (to === 'Lost' && !staff)) { f['Last call'] = new Date(); f['Called by'] = who; if (!staff || !o.Rep) f.Rep = cleanEmail_(me.Email); }
  if (said) f['What they said'] = said; if (spoke) f['Spoke to'] = spoke;
  if (to === 'Interested' || (to === 'Quoting' && !o['Intro date'])) {
    if (!(spoke || o['Spoke to'])) return { ok: false, error: 'Who did you speak to? It goes in the intro register.' };
    if (to === 'Interested' && !(said || o['What they said'])) return { ok: false, error: 'Write what they said.' };
  }
  Object.keys(f).forEach(function (k) { o[k] = f[k]; });
  var res = { ok: true };
  if (to === 'Interested' || to === 'Quoting' || to === 'Won') {
    if (!o['Intro date']) {   // 1) the proof it's ours, before anything reaches Ryan
      var firm = grsFirm_(o, who), reg = grTab_(GR_REG, GR_REG_COLS), when = new Date();
      grAppend_(reg, { 'Date': when, 'Firm ID': firm.id, 'Firm': firm.name, 'Contact': o['Spoke to'] || o.Contact || '', 'Who called': who,
        'What happened': 'Interested: ' + String(o['Job type'] || '') + ' (ref ' + String(o.Ref) + ') (at ' + String(o.Place || '') + ')' });
      f['Intro date'] = when; f['Intro by'] = who; f['Firm ID'] = firm.id; o['Intro date'] = when; o['Firm ID'] = firm.id;
    }
    if (!o['Job ID']) {   // 2) Ryan full? → Overflow instead of a job
      var cap = grsCapacity_();
      if (cap.full && to === 'Interested' && !q.force) { to = 'Overflow'; res.overflow = cap.why; }
      else { var jr = grsJob_(o, who); f['Job ID'] = jr; o['Job ID'] = jr; }
    }
  }
  if (o['Job ID'] && staff && (to === 'Quoting' || to === 'Won' || to === 'Lost')) {   // 3) the linked job moves with it
    var js = { 'Quoting': 'Quoted', 'Won': 'Won', 'Lost': 'Lost' }[to], jr2 = grJobSave_(me, { id: o['Job ID'], stage: js, value: q.value != null ? q.value : undefined });
    if (jr2 && jr2.ok === false) return jr2;
  }
  if (to) f.Status = to;
  grSet_(t, o._row, f); Object.keys(f).forEach(function (k) { o[k] = f[k]; });
  log_(me.Email, 'Garrard lead', id + ' · ' + (to || 'notes'));
  if (to === 'Interested') grAlert_('Garrard: lead interested', String(o['Job type']) + ' · ' + String(o['Contact company'] || o.Contact || '') + ' · ' + who);
  if (to === 'Overflow') grAlert_('Garrard: Ryan is full', 'A lead went to Overflow (' + String(o.Trades || '') + ')');
  res.lead = grsLead_(o, staff); return res;
}
/** Find or add the architect / buyer / company in the Garrard pipeline, stamped as introduced ("On their list"). */
function grsFirm_(o, who) {
  var t = grTab_(GR_TAB, GR_COLS), name = String(o['Contact company'] || o.Contact || o.Title || 'Unnamed').trim(), key = name.toLowerCase(), max = 0, hit = null;
  grRows_(t, 'Firm ID').forEach(function (x) { if (String(x.Firm).trim().toLowerCase() === key) hit = x; var m = String(x['Firm ID']).match(/^G(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  var now = new Date();
  if (!hit) {
    hit = { 'Firm ID': 'G' + (max + 1), 'Firm': str_(name, 120), 'Type': o.Source === 'Planning' ? 'Architect / agent' : o.Source === 'Tender' ? 'Public buyer' : 'Property company', 'Town': str_(o['Contact address'] || o.Place, 60),
      'Phone': grDigits_(o.Phone), 'Email': str_(o.Email, 120), 'Tier': 'A', 'Stage': 'On their list', 'Tries': 1, 'Rep': cleanEmail_(o.Rep), 'Contact name': str_(o['Spoke to'] || o.Contact, 80),
      'Intro date': now, 'Intro by': who, 'Added': now, 'Added by': who + ' (lead scanner)', 'Last spoken': now, 'Last said': str_(o['What they said'], 300), 'Last by': who };
    grAppend_(t, hit);
  } else {
    var f = { 'Last spoken': now, 'Last said': str_(o['What they said'], 300), 'Last by': who };
    if (!hit['Intro date']) { f['Intro date'] = now; f['Intro by'] = who; }
    if (['To call', 'Spoke', 'Not interested'].indexOf(String(hit.Stage || 'To call')) !== -1) f.Stage = 'On their list';
    grSet_(t, hit._row, f);
  }
  grAppend_(grTab_(GR_LOG, GR_LOG_COLS), { 'When': now, 'Firm ID': hit['Firm ID'], 'Firm': hit.Firm, 'Who': who, 'What happened': 'Lead interested: ' + String(o['Job type'] || ''), 'What they said': str_(o['What they said'], 500), 'Spoke to': str_(o['Spoke to'], 120) });
  return { id: String(hit['Firm ID']), name: String(hit.Firm) };
}
/** A "New job" for Harvey to pass to Ryan (never straight to Ryan). */
function grsJob_(o, who) {
  var j = grTab_(GR_JOBS, GR_JOB_COLS), max = 0; grRows_(j, 'Job ID').forEach(function (x) { var m = String(x['Job ID']).match(/^J(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  var v = Number(o['Value £'] || 0), id = 'J' + (max + 1);
  grAppend_(j, { 'Job ID': id, 'Firm ID': o['Firm ID'], 'Firm': o['Contact company'] || o.Contact || '', 'Job': str_(String(o['Job type'] || '') + ': ' + String(o.Title || ''), 300), 'Site': str_(o.Place, 160),
    'Contact': str_([o['Spoke to'], o.Phone, o.Email].filter(Boolean).join(' · '), 120), 'Stage': 'New job', 'Value £': v || '', 'Maystone 10% £': v ? Math.round(v * GR_CUT * 100) / 100 : '',
    'Logged': new Date(), 'Logged by': who + ' (lead ' + String(o['Lead ID']) + ')', 'Notes': 'From the lead scanner: ' + String(o.Source) + ' · ' + String(o.Ref) + (o.Link ? ' · ' + o.Link : '') });
  return id;
}
/** Harvey: capacity + distance settings. */
function grsSetup_(me, q) {
  var s = grsSettings_(), num = function (v) { if (v === '' || v == null) return ''; var n = Number(String(v).replace(/[£,\s]/g, '')); return isFinite(n) && n >= 0 ? n : null; };
  if (q.maxLive !== undefined) { var a = num(q.maxLive); if (a === null) return { ok: false, error: 'Max live jobs should be a number.' }; s.maxLive = a; }
  if (q.maxMonth !== undefined) { var b = num(q.maxMonth); if (b === null) return { ok: false, error: 'Max £ a month should be a number.' }; s.maxMonth = b; }
  if (q.radiusM !== undefined) { var c = num(q.radiusM); if (!c) return { ok: false, error: 'Medium-job distance should be a number of km.' }; s.radiusM = c; }
  if (q.radiusS !== undefined) { var d = num(q.radiusS); if (!d) return { ok: false, error: 'Small-job distance should be a number of km.' }; s.radiusS = d; }
  if (q.full !== undefined) s.full = !!q.full;
  PropertiesService.getScriptProperties().setProperty('GRS_SETTINGS', JSON.stringify(s));
  log_(me.Email, 'Garrard capacity', JSON.stringify(s));
  return { ok: true, capacity: grsCapacity_() };
}
