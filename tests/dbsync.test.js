/* db-sync/DbSync.gs: same lead row shape as the portal's copy, minus the owner. node tests/dbsync.test.js */
const fs = require('fs'), path = require('path');
const fails = []; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const posts = []; let props = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' };
const G = { PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null }) }, console: { error: () => {} }, Logger: { log: () => {} },
  UrlFetchApp: { fetch: (u, o) => { posts.push({ u, body: JSON.parse(o.payload || 'null') }); return { getResponseCode: () => 201, getContentText: () => '' }; } } };
const src = fs.readFileSync(path.join(__dirname, '..', 'db-sync', 'DbSync.gs'), 'utf8');
const api = new Function(...Object.keys(G), src + '\nreturn { dbxLeadRow_, dbxSyncRow_ };')(...Object.values(G));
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
props = {}; api.dbxSyncRow_(sh, 4);
check(posts.length === 1, 'no key pasted yet: does nothing');
props = { SUPABASE_URL: 'u', SUPABASE_KEY: 'k' }; G.UrlFetchApp.fetch = () => { throw new Error('Authorization is required'); };
let threw = false; try { api.dbxSyncRow_(sh, 4); } catch (e) { threw = true; } check(!threw, 'any error is swallowed (the tracker carries on)');
console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASSED'); process.exit(fails.length ? 1 : 0);
