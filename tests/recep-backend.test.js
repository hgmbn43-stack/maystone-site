// AI Receptionist backend (portal-script/Receptionist.gs) on a pretend Call Lists tab. node tests/recep-backend.test.js
const vm = require('vm'); global.require = require; const vm2 = vm, fs = require('fs'), path = require('path');
const fails = []; const check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
const grid = [['Lead ID', 'Business', 'Trade', 'Town', 'Phone', 'From tab', 'Added']];
for (let i = 1; i <= 20; i++) grid.push(['L' + (9000 + i), 'Example ' + i, 'Plumber', 'Hove', i === 3 ? '' : 1632960000 + i, 'Kyle', new Date()]);
const sheet = { getLastRow: () => grid.length, getLastColumn: () => grid[0].length,
  getRange: (r, c, nr, nc) => ({ getValues: () => grid.slice(r - 1, r - 1 + (nr || 1)).map(row => { const o = []; for (let j = 0; j < (nc || 1); j++) o.push(row[c - 1 + j] === undefined ? '' : row[c - 1 + j]); return o; }),
    setValue: v => { grid[r - 1][c - 1] = v; return { setFontWeight: () => {} }; } }) };
const props = {}, logs = [];
const ctx = { CALL_LISTS_ID: 'x', SpreadsheetApp: { openById: () => ({ getSheetByName: n => n === 'AI receptionist list' ? sheet : null }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  Utilities: { getUuid: () => require('crypto').randomUUID(), formatDate: (d, tz, f) => f === 'H' ? '11' : f === 'yyyy-MM-dd' ? new Date(d).toISOString().slice(0, 10) : String(d) },
  offersOf_: u => u.offers, isStaff_: u => u.staff, isAdmin_: u => u.admin, cleanEmail_: e => String(e || '').toLowerCase().trim(),
  str_: (v, m) => String(v == null ? '' : v).trim().slice(0, m || 200), fmt_: d => String(d), log_: (...a) => logs.push(a), table_: () => [{ Email: 'rena@example.com', Name: 'Rena' }],
  CacheService: { getScriptCache: () => ({ get: () => null, put: () => {} }) }, ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } }, ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/X/exec' }) },
  require, console, JSON, Date, Math, Number, String, Array, Object, isNaN };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../portal-script/Receptionist.gs'), 'utf8'), ctx);
const lock = { waitLock: () => {} }, rena = { Email: 'rena@example.com', offers: ['HGM Leads', 'AI Receptionist'] }, kyle = { Email: 'kyle@example.com', offers: ['HGM Leads'] };
const harvey = { Email: 'h@example.com', offers: [], staff: true, admin: true }, fin = { Email: 'f@example.com', offers: [], staff: true, admin: false };
const R = (me, a, q) => ctx.recep_(me, a, q || {}, lock);
check(!R(kyle, 'rcLeads').ok, 'rep not on the offer is refused');
let r = R(rena, 'rcMe'); check(r.ok && r.settings.script === '' && r.settings.demoNumber === '', 'rep gets no script / number before set-up');
r = R(rena, 'rcLeads'); check(r.ok && r.leads.length === 15 && !r.leads.some(l => l.id === 'L9003'), 'rep is dealt 15 leads, skipping ones with no phone');
check(r.leads[0].phone === '01632960001', 'phone keeps its leading 0');
check(grid[0].includes('RC status') && grid[0].length === 17 && grid[0].slice(0, 7).join() === 'Lead ID,Business,Trade,Town,Phone,From tab,Added', 'adds its own RC columns at the end; original columns untouched');
check(R(rena, 'rcLeads').leads.length === 15, 'asking again does not deal more');
check(!R(rena, 'rcOutcome', { id: 'L9001', outcome: 'Not interested' }).ok, 'Not interested needs a reason');
check(R(rena, 'rcOutcome', { id: 'L9001', outcome: 'Not interested', why: 'Answers his own calls' }).ok, 'Not interested + reason saves');
check(!R(rena, 'rcOutcome', { id: 'L9002', outcome: 'Demo booked', contact: 'Tom', mobile: '123' }).ok, 'Demo booked needs a real UK number');
r = R(rena, 'rcOutcome', { id: 'L9002', outcome: 'Demo booked', contact: 'Tom', mobile: '+44 7700 900009' }); check(r.ok && r.lead.mobile === '07700900009', 'Demo booked saves name + mobile');
r = R(rena, 'rcOutcome', { id: 'L9004', outcome: 'No answer' }); check(r.ok && r.lead.due > Date.now() + 2 * 3600000 && r.lead.tries === 1, 'No answer: tries +1, back in ~3 hours');
check(!R(rena, 'rcOutcome', { id: 'L9005', outcome: 'Call back' }).ok, 'Call back needs a time');
check(R(rena, 'rcLeads').leads.length === 17, 'closed leads are topped up (15 open)');
check(!R({ Email: 'x@example.com', offers: ['AI Receptionist'] }, 'rcOutcome', { id: 'L9004', outcome: 'No answer' }).ok, 'cannot log someone else\'s lead');
check(!R(rena, 'rcAdmin').ok && !R(fin, 'rcSaveSettings', { settings: { demoNumber: '01632960999' } }).ok, 'reps cannot see admin; only Harvey changes set-up');
check(!R(harvey, 'rcSaveSettings', { settings: { demoNumber: '0333 015 9114' } }).ok, 'David Blundell\'s line refused as demo number');
check(R(harvey, 'rcSaveSettings', { settings: { demoNumber: '01632 960999', script: 'Draft words' } }).ok && R(rena, 'rcMe').settings.script === '', 'saved script stays hidden until OK\'d');
R(harvey, 'rcSaveSettings', { settings: { scriptOk: true } }); check(R(rena, 'rcMe').settings.script === 'Draft words', 'after OK, reps see it');
R(harvey, 'rcSaveSettings', { settings: { script: 'Changed words' } }); check(R(rena, 'rcMe').settings.script === '', 'changing the wording puts it back to draft');
R(harvey, 'rcSaveSettings', { settings: { answers: [['Busy', 'busy', 'Say this', 'tip']], answersOk: true } }); check(R(rena, 'rcMe').settings.answers.length === 1, 'answers OK\'d show to reps');
r = R(fin, 'rcAdmin'); check(r.ok && r.nums.demos === 1 && r.demos[0].contact === 'Tom' && r.reps[0].name === 'Rena', 'admin: demos booked, numbers, reps');
check(R(fin, 'rcDemoResult', { id: 'L9002', result: 'Quoted' }).ok && grid[2][grid[0].indexOf('RC result')] === 'Quoted', 'Fin can mark a demo result');
// demo line lookup
const url = ctx.rcLookupSetup(); const key = url.split('?rclookup=')[1];
check(/\/exec\?rclookup=[a-f0-9]{40}$/.test(url), 'lookup URL has a long key in the path');
const L = (path, body) => JSON.parse(ctx.rcLookupHttp_({ parameter: { rclookup: path.replace('rclookup/', '') }, postData: { contents: JSON.stringify(body) } }).t);
const colsBefore = grid[0].length;
let lk = L('rclookup/' + key, { phone: '+44 1632 960005' }); check(lk.found === true && lk.business === 'Example 5' && lk.trade === 'Plumber' && Object.keys(lk).join() === 'found,business,trade', 'lookup by +44 number: business + trade only');
check(L('rclookup/' + key, { phone: '01632 960005' }).found && L('rclookup/' + key, { phone: '1632960005' }).found, 'lookup works with 0 / spaces / no 0');
check(L('rclookup/' + key, { phone: '07700 900123' }).found === false, 'unknown number: found false');
check(L('rclookup/wrongkey', { phone: '01632960005' }).found === false, 'wrong key: found false');
check(JSON.stringify(L('rclookup/' + key, {})) === '{"found":false}', 'no phone: found false');
check(JSON.parse(ctx.rcLookupHttp_({ parameter: {}, postData: { contents: JSON.stringify({ rclookup: key, phone: '01632 960005' }) } }).t).found === true, 'key as a body field works too');
check(JSON.parse(ctx.rcLookupHttp_({ parameter: {}, postData: { contents: JSON.stringify({ rclookup: 'x', phone: '01632 960005' }) } }).t).found === false, 'wrong body key: found false');
check(grid[0].length === colsBefore, 'lookup never writes to the sheet');
console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
