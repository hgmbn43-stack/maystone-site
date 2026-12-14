// Garrard lead scanner (portal-script/GarrardScan.gs) with a pretend PlanIt feed + pretend sheet. Made-up data only.
// node tests/garrard-scan.test.js
const vm = require('vm'), fs = require('fs'), path = require('path');
const fails = []; const check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
function mkSheet() {
  const g = [];
  return { g, getLastRow: () => g.length, getLastColumn: () => g.reduce((m, r) => Math.max(m, r.length), 0),
    getRange: (r, c, nr, nc) => ({
      getValues: () => { const out = []; for (let i = 0; i < (nr || 1); i++) { const row = g[r - 1 + i] || [], o = []; for (let j = 0; j < (nc || 1); j++) o.push(row[c - 1 + j] === undefined ? '' : row[c - 1 + j]); out.push(o); } return out; },
      setValues: v => { v.forEach((row, i) => { g[r - 1 + i] = g[r - 1 + i] || []; row.forEach((x, j) => { g[r - 1 + i][c - 1 + j] = x; }); }); return { setFontWeight: () => {} }; },
      setValue: v => { g[r - 1] = g[r - 1] || []; g[r - 1][c - 1] = v; return { setFontWeight: () => {} }; } }),
    appendRow: row => g.push(row.slice()), setFrozenRows: () => {} };
}
const D = 86400000, day = ms => new Date(ms).toISOString().slice(0, 10);
// Sompting is 50.8356,-0.3420. ~0.009 deg lat ≈ 1 km.
const app = (o) => ({ uid: o.uid, area_name: o.area || 'Adur and Worthing', app_state: o.state || 'Permitted', app_type: o.type || 'Full', description: o.desc,
  address: o.addr || o.uid + ' Example Road, Lancing BN15 9ZZ', postcode: o.pc || 'BN15 9ZZ', decided_date: day(Date.now() - D), start_date: day(Date.now() - 40 * D),
  location_y: 50.8356 + (o.km || 3) * 0.009, location_x: -0.3420, url: 'https://example.org/app/' + o.uid,
  other_fields: { agent_name: o.agent === null ? '' : 'A. Example', agent_company: o.agent === null ? '' : (o.agent || 'Example Architects Ltd'), agent_address: '1 Example St, Worthing' } });
let feed = {}; const fetched = []; let LIMIT = 0;
// pretend council pages (made-up applications, same HTML shape as the real ones checked 14 Dec)
const BH_LI = (k, ref, d, a) => `<li class="searchresult"> <div class="badges"><div class="badge-status"><div class="label">Status:</div><div class="value">Decided</div></div></div> <a href="/online-applications/applicationDetails.do?keyVal=${k}&amp;activeTab=summary" class="summaryLink"> <div class="summaryLinkTextClamp">${d}</div> </a> <p class="address"> ${a} </p> <p class="metaInfo"> Ref. No: ${ref} <span class="divider">&nbsp;</span> Received: Tue 10 Nov 2026 </p> </li>`;
const BH_LIST = '<ul>' + BH_LI('KX1', 'BH2026/00001', 'Erection of single storey rear extension', '1 Example Road Brighton BN1 1AA') + BH_LI('KX2', 'BH2026/00002', 'T1 Sycamore reduce crown', '2 Example Road Brighton BN1 1AB') + BH_LI('KX3', 'BH2026/00003', 'Loft conversion with rear dormer', '3 Example Road Hove BN3 1AA') + '</ul>';
const WEB = u => {
  if (/brighton-hove.*search\.do/.test(u)) return { c: 200, t: '<form><input type="hidden" name="_csrf" value="tok123"/></form>', h: { 'Set-Cookie': ['JSESSIONID=abc; Path=/', 'incap=1'] } };
  if (/weeklyListResults|pagedSearchResults/.test(u)) return { c: 200, t: BH_LIST };
  if (/activeTab=summary&keyVal=KX1/.test(u)) return { c: 200, t: '<table><tr><th>Decision</th><td>Approved</td></tr><tr><th>Decision Issued Date</th><td>Tue 08 Dec 2026</td></tr></table>' };
  if (/activeTab=summary&keyVal=KX3/.test(u)) return { c: 200, t: '<table><tr><th>Decision</th><td>Refused</td></tr></table>' };
  if (/activeTab=contacts&keyVal=KX1/.test(u)) return { c: 200, t: '<div class="agents"> <h3>Agent</h3> <p>Example Design Studio Ltd</p> <table class="agents"><tr><th scope="row">E-mail</th><td>hello@example.com</td></tr><tr><th scope="row">Phone</th><td>01273 000000</td></tr></table> </div>' };
  if (/postcodes\.io/.test(u)) return { c: 200, t: JSON.stringify({ result: [{ query: 'BN1 1AA', result: { eastings: 531000, northings: 104000 } }] }) };
  if (/rother.*getApplication&id=7/.test(u)) return { c: 200, t: '<div class="row"><div class="col-md-5"><strong>Agent:</strong> </div> <div class="col-md-7"> A Example (Example Rye Architects) </div></div><div class="row"><div class="col-md-5"><strong>Grid Reference:</strong> </div> <div class="col-md-7"> 517312, 115446 </div></div><div class="row"><div class="col-md-5"><strong>Decision Date:</strong> </div> <div class="col-md-7"> 09/12/2026 </div></div>' };
  if (/rother.*fa=getDeterminedWeeklyList/.test(u)) return { c: 200, t: '<table><tbody><tr> <td data-label="Application">RR/2026/0007/P</td> <td data-label="Location Details"> 7 Example Lane, Rye TN31 7AA </td> <td data-label="Proposal"> Two storey side extension </td> <td data-label="Decision"> Approved with Conditions </td> <td><a href="/planning/index.html?fa=getApplication&id=7">View</a></td></tr><tr> <td data-label="Application">RR/2026/0008/NA</td> <td data-label="Location Details"> Elsewhere </td> <td data-label="Proposal"> Single storey extension </td> <td data-label="Decision"> NO OBJECTION </td> <td><a href="/planning/index.html?fa=getApplication&id=8">View</a></td></tr></tbody></table>' };
  if (/rother.*fa=getReceivedWeeklyList/.test(u)) return { c: 200, t: '<table><tbody></tbody></table>' };
  return null;
};
const tabs = {}, pushes = [], props = {}, logs = [];
const ctx = { SpreadsheetApp: { getActive: () => ({ getSheetByName: n => tabs[n] || null, insertSheet: n => (tabs[n] = mkSheet()) }) },
  UrlFetchApp: { fetch: (u, o) => { fetched.push(u); const w = WEB(u); if (w) return { getResponseCode: () => w.c, getContentText: () => w.t, getAllHeaders: () => w.h || {} }; if (LIMIT) { LIMIT--; return { getResponseCode: () => 429, getContentText: () => JSON.stringify({ error: 'Rate limits exceeded, try again in 442s' }) }; } const area = decodeURIComponent((u.match(/[?&]auth=([^&]+)/) || [0, ''])[1]); const decided = /decided_start/.test(u);
    const recs = (feed[area] || []).filter(r => decided ? r.app_state !== 'Undecided' : r.app_state === 'Undecided');
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ records: recs, total: recs.length }) }; } },
  Utilities: { formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? new Date(d).toISOString().slice(0, 10) : f === 'yyyy-MM' ? new Date(d).toISOString().slice(0, 7) : new Date(d).toISOString().slice(0, 19), sleep: () => {}, base64Encode: s => s },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = String(v); } }) },
  LockService: { getScriptLock: () => { throw new Error('scanner must not take the script lock'); } },
  CacheService: { getScriptCache: () => ({ get: k => null, put: () => {}, remove: () => {} }) },
  ScriptApp: { getProjectTriggers: () => [], deleteTrigger: () => {} }, Logger: { log: () => {} },
  offersOf_: u => u.offers || [], isStaff_: u => !!u.staff, isAdmin_: u => !!u.admin, cleanEmail_: e => String(e || '').toLowerCase().trim(),
  str_: (v, m) => String(v == null ? '' : v).trim().slice(0, m || 200), fmt_: d => d ? new Date(d).toISOString().slice(0, 10) : '', log_: (...a) => logs.push(a),
  table_: () => [], pushSend_: (to, t, b) => { pushes.push([to, t, b]); return { ok: true }; }, ADMIN_EMAIL: 'h@example.com', SITE_LOGIN: '',
  json_: x => x, console, JSON, Date, Math, Number, String, Array, Object, isNaN, isFinite };
vm.createContext(ctx);
['Garrard.gs', 'GarrardTenders.gs', 'GarrardScan.gs'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '../portal-script/' + f), 'utf8'), ctx));
const C = (d, t) => ctx.grsClassify_(d, t);
// classifier
check(C('Single storey rear extension').job === 'Extension' && C('Single storey rear extension').size === 'M', 'single-storey extension = Extension, medium');
check(C('Erection of part single, part two storey rear extension').job === 'Two-storey extension', 'part single part two = two-storey, large');
check(C('Proposed loft conversion with rear dormer').job === 'Loft conversion', 'loft');
check(C('Conversion of integral garage to habitable room').job === 'Garage conversion' && C('Conversion of integral garage to habitable room').size === 'S', 'garage conversion = small');
check(C('Change of use from shop (Class E) to 2 no. flats').job === 'Change of use / conversion', 'change of use');
check(C('Erection of 1 no. detached dwelling').job === 'New home (1-2)', 'one new house');
check(!!C('Erection of 40 dwellings with access road').no, '40 homes = not Garrard (too big)');
check(!!C('Replacement roof tiles and new fascias').no, 'roofing only = specialist, dropped');
check(!!C('Installation of solar panels').no, 'solar only = dropped');
check(!!C('Approval of Details Reserved by Condition 3 (CMP) of AWDM/1/26').no, 'condition discharge = dropped');
check(!!C('Fell 1no. Oak (T1)', 'Trees').no, 'trees = dropped');
check(C('Rear extension and replacement roof').job === 'Extension', 'extension + roof = still Garrard');
check(C('Display of 1 no. illuminated fascia sign to shop', 'Advertising').kind === 'New occupier', 'new shop sign = New occupier (fit-out)');
check(!!C('Proposed dropped kerb').no, 'dropped kerb = dropped');
check(!!C('Construction of a two storey residential development comprising 4 no. dwellings').no, 'a 4-home development = too big, dropped');
check(!!C('Advertisement Consent for 3no. double sided non-illuminated post mounted signs', 'Advertising').no, 'post-mounted estate signs are not a new shop');
check(C('Change of use from shop to 2 no. flats').job === 'Change of use / conversion', '2 flats still counts');
// size + distance
const s = ctx.grsSettings_();
check(ctx.grsSizeOk_('L', 60, s) && ctx.grsSizeOk_('M', 24, s) && !ctx.grsSizeOk_('M', 30, s) && ctx.grsSizeOk_('S', 9, s) && !ctx.grsSizeOk_('S', 12, s), 'size rule: L anywhere, M ≤25 km, S ≤10 km');
check(Math.abs(ctx.grsKm_(50.8356 + 0.09, -0.3420) - 10) < 0.2, 'distance from Sompting works out (≈10 km)');
// scan
feed['Adur and Worthing'] = [
  app({ uid: 'A1', desc: 'Single storey rear extension', km: 3 }),
  app({ uid: 'A2', desc: 'Erection of two storey side extension', km: 2, agent: 'Repeat Design Ltd' }),
  app({ uid: 'A3', desc: 'Garage conversion to home office', km: 18 }),                  // small + far: dropped
  app({ uid: 'A4', desc: 'Replacement roof covering', km: 1 }),                           // specialist: dropped
  app({ uid: 'A5', desc: 'Proposed loft conversion with rear dormer', state: 'Undecided', km: 4, agent: 'Repeat Design Ltd' }),
  app({ uid: 'A6', desc: 'Listed building consent: single storey rear extension', type: 'Heritage', addr: 'A1 Example Road, Lancing BN15 9ZZ', km: 3 }),   // same address as A1
  app({ uid: 'A7', desc: 'Single storey rear extension', km: 5, state: 'Rejected' })     // refused: dropped
];
feed['Horsham'] = [app({ uid: 'H1', area: 'Horsham', desc: 'Single storey rear extension', km: 40 }), app({ uid: 'H2', area: 'Horsham', desc: 'Change of use of barn to dwelling', km: 40, agent: null })];
let r = ctx.grsRun_(true);
check(r.sum.dry && !tabs['Garrard leads'], 'dry run writes nothing');
const refs = r.leads.map(l => l.Ref.split(' ').pop()).sort().join(',');
check(refs === 'A1,A2,A5,BH2026/00001,H2,RR/2026/0007/P', 'kept A1 A2 A5 H2 + Brighton + Rother (dropped far-small, roofing, same-address, refused, far-medium): got ' + refs);
r = ctx.grsRun_(false);
const sh = tabs['Garrard leads'], head = sh.g[0], rows = sh.g.slice(1).map(x => Object.fromEntries(head.map((h, i) => [h, x[i]])));
check(rows.length === 6 && rows.every(x => x.Status === 'New' && /^GL\d+$/.test(x['Lead ID'])), 'scan adds 4 leads, status New, IDs GL…');
const a5 = rows.find(x => /A5$/.test(x.Ref)), a2 = rows.find(x => /A2$/.test(x.Ref)), h2 = rows.find(x => /H2$/.test(x.Ref));
check(a5.Kind === 'Submitted (early)' && rows.find(x => /A1$/.test(x.Ref)).Kind === 'Approved', 'approved vs submitted (early) kinds');
check(a2.Score > h2.Score, 'close large job from a repeat architect outranks a far one with no agent');
check(a2['Contact company'] === 'Repeat Design Ltd' && a2.Trades.indexOf('plumbing') !== -1 && a2.Size === 'L', 'architect company, trades, size on the row');
check(rows.every(x => x['Value £'] === ''), 'planning leads carry no made-up £ value');
check(!JSON.stringify(sh.g.filter(x => !/BH2026\/00001/.test(x.join('|')))).match(/0\d{9,10}/), 'no phone numbers invented (only the one Brighton publishes)');
// second run: nothing new; A5 approved since → moves to Approved
feed['Adur and Worthing'].find(x => x.uid === 'A5').app_state = 'Permitted';
r = ctx.grsRun_(false);
const rows2 = sh.g.slice(1).map(x => Object.fromEntries(head.map((h, i) => [h, x[i]])));
check(r.sum.added === 0 && rows2.length === 6, 'second run adds nothing (dedupe by ref)');
check(rows2.find(x => /A5$/.test(x.Ref)).Kind === 'Approved' && r.sum.updated === 1, 'submitted lead moves to Approved when the council decides');
check(fetched.every(u => /planit\.org\.uk.*pg_sz=200|brighton-hove\.gov\.uk|online\.rother\.gov\.uk|postcodes\.io/.test(u)) && !fetched.some(u => /planit.*auth=(Brighton|Rother)/.test(u)), 'reads PlanIt, Brighton + Rother direct, postcodes.io; never PlanIt for Brighton/Rother (Companies House skipped without a key)');
{ const bh = rows2.find(x => /^Brighton BH2026\/00001$/.test(x.Ref)), ro = rows2.find(x => /^Rother RR\/2026\/0007\/P$/.test(x.Ref));
  check(bh && bh.Kind === 'Approved' && bh['Contact company'] === 'Example Design Studio Ltd' && bh.Phone === '01273000000' && bh.Email === 'hello@example.com' && bh.Km === 13.8, 'Brighton direct: approved extension with the architect, phone, email, km from the postcode');
  check(!rows2.some(x => /BH2026\/0000[23]/.test(x.Ref)), 'Brighton: trees dropped, refused loft dropped');
  check(ro && ro.Kind === 'Approved' && ro['Contact company'] === 'Example Rye Architects' && ro.Contact === 'A Example' && ro.Km === 10 && ro.Size === 'L', 'Rother direct: approved two-storey with agent + company, km from the grid reference');
  check(!rows2.some(x => /\/NA$/.test(x.Ref)), 'Rother: other councils\' consultations (/NA) dropped');
  check(/read direct/.test(r.sum.health.Brighton) && /read direct/.test(r.sum.health.Rother), 'health says Brighton + Rother are read direct'); }
check(ctx.grsClassify_('Adjoining Authority Consultation - Arun DC - Erection of 2 No. semi-detached dwellings').no, 'adjoining authority consultations dropped');
// actions
const kyle = { Email: 'kyle@example.com', Name: 'Kyle', offers: ['Garrard Construction'] }, harvey = { Email: 'h@example.com', Name: 'Harvey', staff: true, admin: true }, other = { Email: 'x@example.com', Name: 'X', offers: ['HGM Leads'] };
const lock = { waitLock: () => {} }, act = (me, a, q) => ctx.garrard_(me, a, q || {}, lock);
check(act(other, 'grsList').ok === false, 'rep not on Garrard: refused');
let L = act(kyle, 'grsList');
check(L.ok && L.leads.length === 6 && L.leads.every(x => x.value === undefined) && !L.capacity, 'Kyle sees the 6 new leads, no money, no capacity');
check(L.leads[0].score >= L.leads[L.leads.length - 1].score, 'ranked best first');
const top = L.leads[0].id;
{ const e = act(kyle, 'grsSave', { id: top, status: 'Interested', said: 'send me details' }); check(/speak/i.test(e.error || ''), 'Interested needs who you spoke to: ' + JSON.stringify(e).slice(0, 120)); }
check(act(kyle, 'grsSave', { id: top, status: 'Quoting' }).ok === false, 'Kyle can\'t move to Quoting');
let s1 = act(kyle, 'grsSave', { id: top, status: 'Called', notes: 'rang, call back tue', next: new Date(Date.now() + D).toISOString() });
check(s1.ok && s1.lead.status === 'Called' && s1.lead.by === 'Kyle', 'Kyle logs Called');
check(act(harvey, 'grsSetup', { maxLive: 1 }).ok, 'Harvey sets max live jobs = 1');
let s2 = act(kyle, 'grsSave', { id: top, status: 'Interested', spoke: 'Sam (architect)', said: 'yes have garrard price it' });
const reg = tabs['Garrard intro register'].g, jobs = tabs['Garrard jobs'], firms = tabs['Garrard pipeline'];
check(s2.ok && s2.lead.status === 'Interested' && s2.lead.intro && reg.length === 2 && /Kyle/.test(reg[1].join('|')) && /ref /.test(reg[1].join('|')), 'Interested stamps the intro register (date, Kyle, ref)');
check(firms && firms.g.length === 2 && /Architect/.test(firms.g[1].join('|')) && /On their list/.test(firms.g[1].join('|')), 'architect added to the Garrard pipeline as On their list');
check(jobs && jobs.g.length === 2 && /New job/.test(jobs.g[1].join('|')) && s2.lead.jobId === undefined, 'a New job logged for Harvey (Kyle doesn\'t see the job id)');
const second = L.leads[1].id;
let s3 = act(kyle, 'grsSave', { id: second, status: 'Interested', spoke: 'Jo', said: 'keen' });
check(s3.ok && s3.lead.status === 'Overflow' && /live jobs/.test(s3.overflow) && jobs.g.length === 2 && reg.length === 3, 'Ryan full: next Interested goes to Overflow, still in the register, no job');
let H = act(harvey, 'grsList');
check(H.capacity.full && H.capacity.live === 1 && H.overflowTrades.building === 1 && H.leads.some(x => x.status === 'Overflow'), 'Harvey sees capacity full + overflow by trade');
let s4 = act(harvey, 'grsSave', { id: top, status: 'Quoting', value: 40000 });
check(s4.ok && /Quoted/.test(jobs.g[1].join('|')), 'Quoting moves the linked job to Quoted');
let s5 = act(harvey, 'grsSave', { id: top, status: 'Won', value: 40000 });
check(s5.ok && /Won/.test(jobs.g[1].join('|')) && jobs.g[1].indexOf(4000) !== -1, 'Won moves the job + Maystone 10% follows the value');
check(act(harvey, 'grsSetup', { maxLive: '' }).ok && !act(harvey, 'grsList').capacity.full, 'clearing the limit: not full');
let s6 = act(harvey, 'grsSave', { id: second, status: 'Interested' });
check(s6.ok && s6.lead.status === 'Interested' && jobs.g.length === 3, 'Harvey moves Overflow back when there\'s room: job logged');
check(act(kyle, 'grsSetup', { full: true }).ok === false, 'only Harvey changes capacity');
const k2 = act(kyle, 'grsList');
check(k2.leads.every(x => x.status !== 'Overflow' || false) && k2.leads.length >= 2, 'Kyle sees his own + new leads');
// third run: interested address now in the register → not re-added even if the ref changes
feed['Adur and Worthing'].push(app({ uid: 'A9', desc: 'Single storey rear extension (amended)', addr: rows.find(x => x['Lead ID'] === top) ? rows.find(x => x['Lead ID'] === top).Place : 'x', km: 3 }));
r = ctx.grsRun_(true);
check(!r.leads.some(l => /A9$/.test(l.Ref)), 'same address as a lead already passed on: skipped');
// the daily cycle: one area per run, backs off when PlanIt says so, then tenders, then done
{ const dt = ctx.Utilities.formatDate; ctx.Utilities.formatDate = (d, tz, f) => f === 'H' ? '7' : dt(d, tz, f); delete props.GRS_CYCLE; const n0 = fetched.length;
  let out = JSON.parse(ctx.grsScan()); const cy1 = JSON.parse(props.GRS_CYCLE);
  check(out.area === 'Adur and Worthing' && cy1.i === 1 && fetched.length - n0 === 2, 'first run of the day: one area (2 reads)');
  LIMIT = 1; out = JSON.parse(ctx.grsScan()); const cy2 = JSON.parse(props.GRS_CYCLE);
  check(out.limited === 442 && cy2.i === 1 && cy2.resume > Date.now() + 400000, 'PlanIt says wait: stops, remembers when to try again, same area next time');
  check(ctx.grsScan() === 'PlanIt asked us to wait', 'waits as told');
  cy2.resume = 0; props.GRS_CYCLE = JSON.stringify(cy2);
  for (let i = 0; i < 20; i++) ctx.grsScan();
  const cy3 = JSON.parse(props.GRS_CYCLE), last = JSON.parse(props.GRS_LAST);
  check(cy3.done && cy3.i === ctx.GRS_AREAS.length + 1 && last.tenders !== null && /Brighton/.test(Object.keys(last.health).join()), 'works through every area, then tenders + companies, writes the summary');
  check(ctx.grsScan() === 'done for today', 'rests until tomorrow');
  ctx.Utilities.formatDate = dt; }
console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASS');
process.exit(fails.length ? 1 : 0);
