// Step 3d part 1: rep lead list from the database (Database.gs dbLeads_). Pretend sheet + pretend database. node tests/db-leads-read.test.js
const vm = require('vm'), fs = require('fs'), path = require('path');
const fails = []; const check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
const head = ['Lead ID', 'Business', 'Phone', 'Next contact', 'Called (tick)', 'Google reviews'];
const grid = [head, ['L1', 'Example A', '01632960001', new Date('2026-12-05T00:00:00Z'), true, 7], ['', '', '', '', '', ''], ['L2', 'Example B', '07700900002', '', false, '']];
const sheet = { getName: () => 'Rena', getLastRow: () => grid.length, getLastColumn: () => head.length,
  getRange: (r, c, nr, nc) => ({ getValues: () => grid.slice(r - 1, r - 1 + (nr || 1)).map(row => row.slice(c - 1, c - 1 + (nc || 1))) }) };
let DB = { L1: { 'Lead ID': 'L1', Business: 'Example A', Phone: '01632960001', 'Next contact': '2026-12-05T00:00:00.000Z', 'Called (tick)': true, 'Google reviews': 7 }, L2: { 'Lead ID': 'L2', Business: 'Example B', Phone: '07700900002', 'Called (tick)': false } };
let fetchCode = 200, props = {};
const src = fs.readFileSync(path.join(__dirname, '../portal-script/Database.gs'), 'utf8');
const ctx = { console, JSON, Date, Math, Number, String, Array, Object, isNaN, encodeURIComponent,
  CALL_LISTS_ID: 'x', ADMIN_EMAIL: 'h@x', LEAD_EDIT: { Outcome: 1 },
  SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet, getSheets: () => [sheet] }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) },
  Utilities: { formatDate: (d) => d.toISOString().slice(0, 10) },
  sbFetch_: (m, q) => fetchCode !== 200 ? { code: fetchCode } : { code: 200, json: q.indexOf('offset=0') !== -1 ? Object.keys(DB).map(k => ({ lead_id: k, data: DB[k] })) : [] },
  isStaff_: u => u.staff, isManager_: () => false, adminTab_: () => 'Harvey', appendRow_() {},
  leadTab_: (me, tab) => ({ sh: sheet, name: 'Rena' }),
  leadVal_: x => x instanceof Date ? x.toISOString().slice(0, 10) : x,
  repTabs_: () => [sheet] };
vm.createContext(ctx); vm.runInContext(src, ctx);
ctx.leads_ = (me, tab) => { const out = []; for (let i = 1; i < grid.length; i++) { if (!String(grid[i][0]).trim()) continue; const o = { _row: i + 1 }; head.forEach((h, c) => o[h] = ctx.leadVal_(grid[i][c])); out.push(o); } return { ok: true, tab: 'Rena', head, leads: out }; };
const rep = { Email: 'r@x' };
check(ctx.dbLeadsOn_() === false, 'off unless the request came from login-test (db: 1)');
vm.runInContext('DB_REQ = true', ctx);
check(ctx.dbLeadsOn_() === true, 'on for login-test'); props.DB_LEADS = 'off'; check(ctx.dbLeadsOn_() === false, 'DB_LEADS = off switches it off'); props = {};
let r = ctx.dbLeads_(rep);
const s = ctx.leads_(rep);
check(r && r.src === 'db' && r.leads.length === 2, 'reads the list from the database');
check(JSON.stringify(r.leads) === JSON.stringify(s.leads), 'identical to the sheet read (row numbers, dates, ticks, blanks)');
delete DB.L2; check(ctx.dbLeads_(rep) === null, 'a lead the database doesn\'t have = fall back to the sheet');
DB.L2 = { 'Lead ID': 'L2' }; DB.L9 = { 'Lead ID': 'L9', Business: 'Gone' };
check(!ctx.dbLeads_(rep).leads.some(o => o['Lead ID'] === 'L9'), 'leads moved off the tab in the sheet never show (sheet decides who is on the list)');
fetchCode = 500; let threw = false; try { ctx.dbLeads_(rep); } catch (e) { threw = true; } check(threw, 'database error throws (leads_ then reads the sheet)');
console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
