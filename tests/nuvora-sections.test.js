/* 2 Dec: Nuvora sections. Leads that are emailed / waiting on a call-back / between follow-up touches
   don't sit in Call now and don't stop a rep getting fresh leads. Pretend spreadsheet, no Google.
   node tests/nuvora-sections.test.js */
const fs = require('fs'), path = require('path');
const fails = []; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails.push(what); };
function sheet(name, rows) {
  const d = rows.map(r => r.slice());
  const pad = (r, c) => { while (d.length < r) d.push([]); d.forEach(x => { while (x.length < c) x.push(''); }); };
  return { name, d,
    getLastRow: () => d.length, getLastColumn: () => d.reduce((m, r) => Math.max(m, r.length), 0),
    getRange(r, c, nr, nc) { nr = nr || 1; nc = nc || 1; pad(r + nr - 1, c + nc - 1);
      const R = { getValues: () => d.slice(r - 1, r - 1 + nr).map(x => x.slice(c - 1, c - 1 + nc)), setValues: v => { v.forEach((row, i) => row.forEach((val, j) => { d[r - 1 + i][c - 1 + j] = val; })); return R; },
        setValue: v => { d[r - 1][c - 1] = v; return R; }, setNumberFormat: () => R, setFontWeight: () => R }; return R; },
    appendRow: r => { d.push(r.slice()); }, setFrozenRows: () => {}, clear: () => { d.length = 0; } };
}
const now = new Date(), H = 3600000, D = 86400000;
const LEAD = ['Lead ID', 'Clinic', 'Owner', 'Phone', 'Email', 'Website', 'City', 'State', 'Timezone', 'Nuvora notes', 'Week', 'Assigned to', 'Assigned at', 'Status', 'Tries', 'Tries today', 'Last called', 'Call back at', 'Booked for', 'Rep notes'];
const L = o => LEAD.map(h => o[h] === undefined ? '' : o[h]);
const K = 'kyle.private@example.com', R0 = [LEAD];
for (let i = 1; i <= 20; i++) R0.push(L({ 'Lead ID': 'E' + i, Clinic: 'Emailed ' + i, Phone: '+1404555' + String(1000 + i), State: 'GA', 'Assigned to': K, Status: 'Owner not in – email', Tries: 1, 'Last called': new Date(now - 2 * H), 'Call back at': new Date(+now + 2 * D) }));
for (let i = 1; i <= 5; i++) R0.push(L({ 'Lead ID': 'N' + i, Clinic: 'No answer ' + i, Phone: '+1404556' + String(1000 + i), State: 'GA', 'Assigned to': K, Status: 'No answer', Tries: 1, 'Last called': new Date(now - 1 * H) }));
R0.push(L({ 'Lead ID': 'OLD1', Clinic: 'Old no answer', Phone: '+14045570001', State: 'GA', 'Assigned to': K, Status: 'Voicemail', Tries: 2, 'Last called': new Date(now - 3 * D) }));
for (let i = 1; i <= 40; i++) R0.push(L({ 'Lead ID': 'F' + i, Clinic: 'Fresh ' + i, Phone: '+1404558' + String(1000 + i), State: 'GA', Status: 'New' }));
const sheets = {
  Leads: sheet('Leads', R0),
  Calls: sheet('Calls', [['Call ID', 'Rep email', 'Rep', 'Lead ID', 'Clinic', 'To', 'From', 'Started', 'Answered', 'Ended', 'Seconds', 'Billable mins', 'Est cost $', 'Twilio call ID', 'Result', 'Practice']]),
  Dialers: sheet('Dialers', [['Name', 'Email', 'On trial', 'US number', 'Calendly link', 'Telnyx credential ID', 'Notes'], ['Kyle Jones', K, true, '+14722442850', '', '', '']]),
  Settings: sheet('Settings', [['Setting', 'Value', 'Note'], ['Live (agreement signed)', 'Yes', ''], ['Leads per batch', 25, '']]),
  'Push queue': sheet('Push queue', [['When', 'To', 'Title', 'Body', 'URL', 'Any hour', 'Sent']])
};
const ss = { getUrl: () => 'x', getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = sheet(n, [])) };
const fmt = (d, tz, f) => { const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(d).forEach(x => { p[x.type] = x.value; });
  const mon = new Intl.DateTimeFormat('en-GB', { timeZone: tz, month: 'short' }).format(d), monL = new Intl.DateTimeFormat('en-GB', { timeZone: tz, month: 'long' }).format(d);
  return f.replace(/yyyy|yy|MMMM|MMM|MM|dd|d|HH|H|mm|m|EEE|h|a/g, t => ({ yyyy: p.year, yy: p.year.slice(2), MMMM: monL, MMM: mon, MM: p.month, dd: p.day, d: String(+p.day), HH: p.hour, H: String(+p.hour), mm: p.minute, m: String(+p.minute), EEE: p.weekday, h: String((+p.hour % 12) || 12), a: +p.hour < 12 ? 'AM' : 'PM' }[t])); };
const cache = {}; let portalMe = null; const fetched = [];
const G = { SpreadsheetApp: { openById: () => ss }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => k === 'SHEET_ID' ? 'x' : '' }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  Utilities: { formatDate: fmt, base64EncodeWebSafe: b => Buffer.from(b).toString('base64'), computeDigest: (a, s) => Array.from(require('crypto').createHash('sha256').update(s).digest()), DigestAlgorithm: { SHA_256: 1 }, newBlob: s => ({ getBytes: () => Array.from(Buffer.from(s)), getDataAsString: () => Buffer.from(s).toString() }), base64Encode: x => Buffer.from(String(x)).toString('base64') },
  UrlFetchApp: { fetch: (u, o) => { fetched.push({ u, o }); return { getContentText: () => JSON.stringify(/twilio/.test(u) ? { sid: 'CAx' } : /pushFlush/.test(String(o && o.payload)) ? { ok: true, sent: true, note: '02/12 19:40' } : portalMe), getResponseCode: () => 201 }; } },
  ContentService: { createTextOutput: s => ({ setMimeType: () => s }), MimeType: { JSON: 1 } }, console };
const src = fs.readFileSync(path.join(__dirname, '..', 'nuvora-dialler', 'Nuvora.gs'), 'utf8');
const api = new Function(...Object.keys(G), src + '\nreturn { doPost: doPost, NV_PARTNER_OK: NV_PARTNER_OK };')(...Object.values(G));
let sess = 0;
const as = (me) => { const session = 's' + (++sess); return (action, extra) => { portalMe = me; return JSON.parse(api.doPost({ postData: { contents: JSON.stringify(Object.assign({ action, session }, extra || {})) } })); }; };
const partner = as({ ok: true, admin: false, user: { email: 'tawio@example.com', name: 'Tawio Example', role: 'Partner – Nuvora' } });
const harvey = as({ ok: true, admin: true, user: { email: 'harvey@maystone.uk', name: 'Harvey Matthews', role: 'Admin' } });
const rep = as({ ok: true, admin: false, user: { email: 'kyle.private@example.com', name: 'Kyle Jones', role: 'Rep' } });
const col = h => sheets.Leads.d[0].indexOf(h), rowOf = id => sheets.Leads.d.find(r => r[0] === id);
let r = rep('nvLeads');
const byId = id => r.leads.find(l => l.id === id);
check(r.ok && r.leads.length === 26, 'Kyle sees his 26 leads');
check(byId('E1').due > Date.now(), 'emailed lead is not due until its call-back time');
check(byId('N1').due > Date.now(), 'no-answer lead from today waits until tomorrow');
check(byId('OLD1').due <= Date.now(), 'older no-answer lead (before this change) is due again');
const g = rep('nvGet');
check(g.ok && g.got === 24, 'Get leads tops Kyle up to 25 due leads (got ' + g.got + ', was 0 before this fix: ' + g.message + ')');
// follow-up touches: Day 1, 2, 3, 5, 8, 10, then park
const out = (id, status) => rep('nvOutcome', { id, status });
check(out('F1', 'No answer').ok, 'logs No answer on a fresh lead');
let f1 = rowOf('F1');
check(f1[col('Touches')] === 1 && f1[col('Next due')] instanceof Date && f1[col('Next due')] > now, 'touch 1 counted, next due tomorrow');
out('F1', 'Voicemail'); f1 = rowOf('F1');
check(f1[col('Touches')] === 1, 'a second try the same day is still touch 1');
const days = Math.round((f1[col('Next due')] - now) / D);
check(days >= 0 && days <= 1, 'next touch is the next day');
// pretend five more days of touches
for (let n = 2; n <= 6; n++) { f1 = rowOf('F1'); f1[col('Last touch day')] = 'old-' + n; out('F1', 'No answer'); }
f1 = rowOf('F1');
r = rep('nvLeads');
check(f1[col('Touches')] === 6 && byId('F1').parked === true && (byId('F1').due - Date.now()) > 25 * D, 'after the 6th touch the lead is parked for 30 days');
check(out('F2', 'Not interested').ok && rep('nvLeads').leads.find(l => l.id === 'F2').status === 'Not interested', 'Not interested still goes straight to Done');
console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASS'); process.exit(fails.length ? 1 : 0);
