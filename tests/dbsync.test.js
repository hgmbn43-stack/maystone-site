/* db-sync/DbSync.gs: same lead row shape as the portal's copy, minus the owner. node tests/dbsync.test.js */
const fs = require('fs'), path = require('path');
const fails = []; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const posts = []; let props = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' };
const nvCache = {};
const G = { CacheService: { getScriptCache: () => ({ get: k => nvCache[k] || null, put: (k, v) => { nvCache[k] = v; } }) }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null }) }, console: { error: () => {} }, Logger: { log: () => {} },
  UrlFetchApp: { fetch: (u, o) => { if (/people\?/.test(u)) return { getResponseCode: () => 200, getContentText: () => JSON.stringify([{ id: 'p-kyle', email: 'kyle@example.com' }]) }; posts.push({ u, body: JSON.parse(o.payload || 'null') }); return { getResponseCode: () => 201, getContentText: () => '' }; } } };
const src = fs.readFileSync(path.join(__dirname, '..', 'db-sync', 'DbSync.gs'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'db-sync', 'SheetExtra.gs'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', 'db-sync', 'NuvoraExtra.gs'), 'utf8');
const api = new Function(...Object.keys(G), src + '\nreturn { dbxLeadRow_, dbxSyncRow_, dbxChanged_, nvxNote_, nvxFlush_, nvxLeadRow_ };')(...Object.values(G));
const H = ['Lead ID', 'Business', 'Trade', 'Town', 'Phone', 'Outcome', 'Views', 'Last viewed'];
const d = new Date('2026-12-03T11:00:00Z');
const r = api.dbxLeadRow_(H, ['L5', 'Biz', 'Plumber', 'Hove', '', 'Yes', 3, d], 'Rep A');
check(r.lead_id === 'L5' && r.tab === 'Rep A' && !('owner_id' in r) && r.data.Views === 3 && r.data['Last viewed'] === d.toISOString() && r.phone === null, 'row: data, dates as ISO, blanks out, NO owner (so it is never overwritten)');
const pd = fs.readFileSync(path.join(__dirname, '..', 'portal-script', 'Database.gs'), 'utf8');
check(/offer_id: 'hgm', tab: tab, owner_id: owner, business: g\('Business'\), trade: g\('Trade'\), town: g\('Town'\), phone: g\('Phone'\), outcome: g\('Outcome'\), data: data/.test(pd), 'same columns as the portal\'s dbLeadRow_');
const rows = { 1: H, 4: ['L5', 'Biz', 'Plumber', 'Hove', '', 'Yes', 4, d] };
const sh = { getName: () => 'Rep A', getLastColumn: () => H.length, getRange: (n) => ({ getValues: () => [rows[n]] }) };
api.dbxSyncRow_(sh, 4);
check(posts.length === 1 && /leads\?on_conflict=lead_id/.test(posts[0].u) && posts[0].body[0].data.Views === 4, 'sync: one upsert of that row');
// changed rows only
const grid = { 1: H, 2: ['L1', 'A', '', '', '', '', 0, ''], 3: ['L2', 'B', '', '', '', '', 0, ''], 4: ['L5', 'Biz', 'Plumber', 'Hove', '', 'Yes', 4, d] };
const sh2 = { getName: () => 'Rep A', getLastColumn: () => H.length, getRange: (r, c, nr, nc) => ({ getValues: () => Array.from({ length: nr || 1 }, (_, k) => grid[r + k].slice(0, nc || H.length)) }) };
const before = sh2.getRange(2, 1, 3, H.length).getValues(); grid[3] = ['L2', 'B', '', '', '', 'Yes', 0, '']; posts.length = 0;
const n = api.dbxChanged_(sh2, 2, before);
check(n === 1 && posts.length === 1 && posts[0].body.length === 1 && posts[0].body[0].lead_id === 'L2' && posts[0].body[0].outcome === 'Yes', 'sheet script: only the row that changed is copied');
posts.length = 1;
// Nuvora dialler: notes rows, one batch at the reply
const NH = ['Lead ID', 'Clinic', 'Owner', 'Phone', 'City', 'State', 'Assigned to', 'Status', 'Tries'];
const nvGrid = { 1: NH, 2: ['GA001', 'Glow Example', 'Dr A', '+14045550101', 'Atlanta', 'GA', 'Kyle@example.com', 'No answer', 2], 3: ['GA002', 'Other', '', '', 'Macon', 'GA', '', 'New', 0] };
const nvSheet = name => ({ getName: () => name, getLastColumn: () => NH.length, getRange: (r) => ({ getValues: () => [nvGrid[r]] }) });
posts.length = 0;
const leadsSh = nvSheet('Leads');
api.nvxNote_(leadsSh, NH, 2); api.nvxNote_(leadsSh, NH, 2); api.nvxNote_(leadsSh, NH, 3); api.nvxNote_(nvSheet('Calls'), [], 5);
check(posts.length === 0, 'dialler: nothing sent while the request is still working');
const nn = api.nvxFlush_();
const nb = posts[0] && posts[0].body;
check(nn === 2 && posts.length === 1 && nb.length === 2, 'dialler: one batch at the reply, each lead once, Calls tab ignored');
const g1 = nb.find(x => x.lead_id === 'GA001'), g2 = nb.find(x => x.lead_id === 'GA002');
check(g1.offer_id === 'nuvora' && g1.tab === 'Nuvora' && g1.business === 'Glow Example' && g1.town === 'Atlanta' && g1.outcome === 'No answer' && g1.owner_id === 'p-kyle' && !('_who' in g1), 'dialler: Nuvora row shape, owner from Assigned to');
check(g2.owner_id === null, 'dialler: unassigned lead has no owner (so handing a lead back clears it)');
posts.length = 0; api.nvxFlush_(); check(posts.length === 0, 'dialler: a reply with no lead changes sends nothing');
const hold = api.nvxLeadRow_(NH, nvGrid[2], 'Leads on hold');
check(hold.tab === 'Nuvora on hold' && hold.outcome === null && hold._who === '', 'dialler: on-hold rows have no outcome or owner (as at import)');
posts.length = 1;
props = {}; api.dbxSyncRow_(sh, 4);
check(posts.length === 1, 'no key pasted yet: does nothing');
props = { SUPABASE_URL: 'u', SUPABASE_KEY: 'k' }; G.UrlFetchApp.fetch = () => { throw new Error('Authorization is required'); };
let threw = false; try { api.dbxSyncRow_(sh, 4); } catch (e) { threw = true; } check(!threw, 'any error is swallowed (the tracker carries on)');
console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASSED'); process.exit(fails.length ? 1 : 0);
