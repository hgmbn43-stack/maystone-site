// Garrard tender radar (portal-script/GarrardTenders.gs) with pretend feeds + pretend sheet. node tests/garrard-tenders.test.js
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
const D = 86400000, NOW = Date.now(), iso = ms => new Date(ms).toISOString();
const rel = (o) => Object.assign({ ocid: 'ocds-x-' + o.n, id: 'r' + o.n, date: iso(o.date || NOW - D), tag: [o.tag || 'planning'],
  parties: [{ name: o.buyer || 'Adur & Worthing Councils', roles: ['buyer'], address: { postalCode: o.bpc || 'BN11 1HA', region: o.breg }, contactPoint: { name: 'Procurement', email: 'procure@example.com', telephone: '01632 960000' } }],
  tender: { title: o.title || 'Responsive repairs and voids', description: o.desc || '', mainProcurementCategory: o.cat || 'works', value: { amount: o.value || 300000 },
    items: [{ deliveryAddresses: o.dpc === null ? [] : [{ postalCode: o.dpc || 'BN11 3AA', region: o.dreg }], additionalClassifications: [{ scheme: 'CPV', id: o.cpv || '45453000' }] }],
    communication: o.expected ? { futureNoticeDate: iso(o.expected) } : undefined, tenderPeriod: o.close ? { endDate: iso(o.close) } : undefined,
    lots: o.end ? [{ contractPeriod: { startDate: iso(NOW - 900 * D), endDate: iso(o.end) } }] : [] },
  planning: o.tag === 'planning' || !o.tag ? { milestones: [{ type: 'engagement', dueDate: iso(NOW + 10 * D) }], documents: [{ noticeType: 'UK2', documentType: 'marketEngagementNotice', url: 'https://www.find-tender.service.gov.uk/Notice/1-2026' }] } : undefined,
  awards: o.winner ? [{ suppliers: [{ name: o.winner }] }] : undefined }, o.extra || {});
const feeds = { FTS: [], CF: [] }, fetched = [];
const tabs = {}, pushes = [], props = {};
const ctx = { SpreadsheetApp: { getActive: () => ({ getSheetByName: n => tabs[n] || null, insertSheet: n => (tabs[n] = mkSheet()) }) },
  UrlFetchApp: { fetch: (u) => { fetched.push(u); const src = /find-tender/.test(u) ? 'FTS' : 'CF', page = Number((u.match(/[?&]page=(\d+)/) || [0, 0])[1]); const all = feeds[src], chunk = all.slice(page * 2, page * 2 + 2), more = all.length > page * 2 + 2;
    return { getResponseCode: () => 200, getHeaders: () => ({}), getContentText: () => JSON.stringify({ releases: chunk, links: more ? { next: (src === 'FTS' ? 'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?cursor=x&page=' : 'https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?cursor=x&page=') + (page + 1) } : {} }) }; } },
  Utilities: { formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? new Date(d).toISOString().slice(0, 10) : new Date(d).toISOString().slice(0, 19), sleep: () => {} },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = String(v); } }) },
  LockService: { getScriptLock: () => { throw new Error('tender radar must not take the script lock'); } },
  CacheService: { getScriptCache: () => ({ get: k => null, put: () => {}, remove: () => {} }) },
  ScriptApp: { getProjectTriggers: () => [], deleteTrigger: () => {}, newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create: () => {} }), everyMinutes: () => ({ create: () => {} }) }) }) },
  Logger: { log: () => {} },
  offersOf_: u => u.offers || [], isStaff_: u => !!u.staff, isAdmin_: u => !!u.admin, cleanEmail_: e => String(e || '').toLowerCase().trim(),
  str_: (v, m) => String(v == null ? '' : v).trim().slice(0, m || 200), fmt_: d => d ? new Date(d).toISOString().slice(0, 10) : '', log_: () => {},
  table_: () => [], pushSend_: (to, t, b) => { pushes.push([to, t, b]); return { ok: true }; }, ADMIN_EMAIL: 'h@example.com', SITE_LOGIN: '',
  console, JSON, Date, Math, Number, String, Array, Object, isNaN, isFinite };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../portal-script/Garrard.gs'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../portal-script/GarrardTenders.gs'), 'utf8'), ctx);
const M = r => ctx.grtMatch_(r);
// matching
check(/BN11/.test(M(rel({ n: 1 }))), 'Sussex repairs notice matches');
check(!M(rel({ n: 2, buyer: 'Example Borough Council', bpc: 'M1 1AA', dpc: 'M2 2BB' })), 'outside Sussex: no');
check(!M(rel({ n: 3, title: 'Housing management software licence', cpv: '48000000', cat: 'goods' })), 'Sussex but software: no');
check(!M(rel({ n: 4, title: 'Imaging equipment maintenance', cpv: '50421000', cat: 'services' })), 'Sussex equipment maintenance: no');
check(!M(rel({ n: 5, buyer: 'Rotherham Metropolitan Borough Council', bpc: 'S60 2TH', dpc: null, title: 'Roof replacement', cpv: '45260000' })), 'Rotherham is not Rother');
{ const r6 = rel({ n: 6, buyer: 'Example Trust', bpc: 'SW1A 1AA', dpc: null }); r6.tender.items[0].deliveryAddresses = [{ region: 'UKJ22' }]; check(/UKJ22/.test(M(r6)), 'NUTS region code counts'); }
check(!M(rel({ n: 7, buyer: 'Environment Agency', bpc: 'BN11 1UR', dpc: 'BN11 1UR', title: 'Romsey Road Debris Screen Replacement', cpv: '45240000' })), 'national body using its Sussex office as the place: no');
check(!!(M(rel({ n: 8, buyer: 'Environment Agency', bpc: 'BN11 1UR', dpc: 'BN11 1UR', title: 'Pulborough Pumping Station refurbishment', cpv: '45240000' }))), '…unless the title names a Sussex place');
check(/"refurb/.test(M(rel({ n: 9, cpv: '79000000', cat: 'works', title: 'Community hall refurbishment' }))), 'building words count without a building CPV');
check(/BN43/.test(M(rel({ n: 10, buyer: 'Example Town Council', bpc: 'BN43 5AA', dpc: null }))) === false && !!M(rel({ n: 10, buyer: 'Shoreham Town Council', bpc: 'BN43 5AA', dpc: null })), 'no delivery place: a Sussex-named buyer counts');
check(!M(rel({ n: 31, buyer: 'Department for Environment, Food & Rural Affairs', bpc: 'SW1P 4DF', dpc: 'BN11 1UR', title: 'Black Sluice Gearbox Replacement', cpv: '45240000' })), 'national body, Sussex office as delivery place, no Sussex town: no');
// row shape
let row = ctx.grtRow_(rel({ n: 11, expected: NOW + 50 * D }), 'FTS');
check(row.Kind === 'Coming up' && row['Notice type'] === 'UK2' && row['Tender expected'] instanceof Date && row['Engagement by'] instanceof Date && row['Buyer email'] === 'procure@example.com' && /find-tender/.test(row.Link), 'Coming up row: type, expected date, engagement date, contact, link');
row = ctx.grtRow_(rel({ n: 12, tag: 'award', winner: 'Example Builders Ltd', end: NOW + 200 * D }), 'CF');
check(row.Kind === 'Awarded' && row.Winner === 'Example Builders Ltd' && row['Contract end'].getTime() === new Date(iso(NOW + 200 * D)).getTime(), 'award row: winner + contract end');
// scan
feeds.FTS = [rel({ n: 20, expected: NOW + 60 * D }), rel({ n: 21, buyer: 'Example Borough Council', bpc: 'M1 1AA', dpc: 'M2 2BB' }), rel({ n: 22, tag: 'tender', close: NOW + 14 * D, title: 'Sheltered housing kitchen replacements' })];
feeds.CF = [rel({ n: 23, tag: 'award', winner: 'Example Builders Ltd', end: NOW + 200 * D, title: 'Planned maintenance of council buildings' }), rel({ n: 24, tag: 'award', winner: 'Far Off Ltd', end: NOW + 700 * D })];
let msg = ctx.grTenderScan();
const T = tabs['Garrard tenders'].g, c = h => T[0].indexOf(h);
check(T.length === 5 && /FTS 3 read, 2 matched/.test(msg) && /CF 2 read, 2 matched/.test(msg), 'scan reads every page of both feeds, keeps the 4 Sussex ones (' + msg + ')');
check(fetched.some(u => /updatedFrom=/.test(u)) && fetched.some(u => /publishedFrom=/.test(u)), 'asks each feed only for new notices since the last run');
check(T.slice(1).every(r => r[c('Status')] === 'New'), 'new rows start as New');
check(pushes.length === 1 && /2 new/.test(pushes[0][2]) && /1 contract ending soon/.test(pushes[0][2]), 'one alert: 2 new heads-ups + 1 contract ending within 9 months (' + (pushes[0] || [])[2] + ')');
// the same procurement moves on: planning → tender; Harvey's status stays
let L = ctx.grtList_(); const first = L.tenders.find(t => t.id === 'ocds-x-20');
ctx.grtSaveRow_({ Email: 'h@example.com', Name: 'Harvey' }, { id: 'ocds-x-20', status: 'Called them', notes: 'spoke to Sam', next: iso(NOW + 7 * D) });
feeds.FTS = [rel({ n: 20, tag: 'tender', date: NOW, close: NOW + 30 * D })]; feeds.CF = [];
props.GRT_LAST_FTS = String(NOW - 3600000);
ctx.grTenderScan();
L = ctx.grtList_(); const moved = L.tenders.find(t => t.id === 'ocds-x-20');
check(first.kind === 'Coming up' && moved.kind === 'Open now' && moved.status === 'Called them' && moved.notes === 'spoke to Sam' && moved.owner === 'Harvey' && moved.close > NOW, 'notice moves Coming up → Open now; status, notes, owner kept');
check(pushes.length === 2 && /1 new/.test(pushes[1][2]), 'alert when a watched one opens for bids');
check(L.tenders.find(t => t.id === 'ocds-x-23').kind === 'Ends soon' && L.tenders.find(t => t.id === 'ocds-x-24').kind === 'Awarded', 'list: ending within 12 months = Ends soon');
ctx.grTenderScan(); check(pushes.length === 2, 'no repeat alerts for the same contract');
check(!ctx.grtSaveRow_({ Email: 'h@example.com' }, { id: 'ocds-x-20', status: 'Maybe' }).ok, 'unknown status refused');
// winner → call list
let w = ctx.grtWinner_({ Email: 'h@example.com', Name: 'Harvey' }, { id: 'ocds-x-23' });
const P = tabs['Garrard pipeline'].g;
check(w.ok && w.added === 1 && P[1][P[0].indexOf('Firm')] === 'Example Builders Ltd' && /Planned maintenance/.test(P[1][P[0].indexOf('Notes')]), 'add winner: firm on the Garrard call list with a note of what they won');
w = ctx.grtWinner_({ Email: 'h@example.com', Name: 'Harvey' }, { id: 'ocds-x-23' }); check(w.ok && w.added === 0 && w.already, 'adding twice: already on the list');
// router
check(ctx.garrard_({ Email: 'r@example.com', offers: ['Garrard Construction'] }, 'grtList', {}, { waitLock: () => {} }).ok === false, 'reps can\'t see tenders');
check(ctx.garrard_({ Email: 'f@example.com', staff: true }, 'grtList', {}, { waitLock: () => {} }).ok, 'Fin can');
// history fill
feeds.FTS = [rel({ n: 30, tag: 'award', winner: 'Old Win Ltd', end: NOW + 100 * D, date: NOW - 700 * D })]; feeds.CF = [];
fetched.length = 0; let bm = ctx.grTenderBackfill();
check(/CF done/.test(bm) && /FTS done/.test(bm) && fetched.every(u => /stages=award|cursor=/.test(u)) && ctx.grtList_().tenders.some(t => t.id === 'ocds-x-30' && t.kind === 'Ends soon'), 'history fill walks back 3 years, awards only, finds old contracts ending soon (' + bm + ')');
let n0 = fetched.length; ctx.grTenderBackfill(); check(fetched.length === n0, 'once done, it stops reading');
// link safety
T[1][c('Link')] = 'javascript:alert(1)'; check(ctx.grtList_().tenders[0].link === '', 'only gov notice links are passed to the page');
console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
