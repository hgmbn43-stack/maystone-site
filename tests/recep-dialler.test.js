/* AI Receptionist UK calls from the portal (nuvora-dialler/Recep.gs) against a pretend spreadsheet. node tests/recep-dialler.test.js */
const fs = require('fs'), path = require('path');
const fails = []; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails.push(what); };
function sheet(name, rows) {
  const d = rows.map(r => r.slice());
  const pad = (r, c) => { while (d.length < r) d.push([]); d.forEach(x => { while (x.length < c) x.push(''); }); };
  return { name, d,
    getLastRow: () => d.length, getLastColumn: () => d.reduce((m, r) => Math.max(m, r.length), 0),
    getRange(r, c, nr, nc) { nr = nr || 1; nc = nc || 1; pad(r + nr - 1, c + nc - 1);
      const R = { clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) { if (d[r - 1 + i]) d[r - 1 + i][c - 1 + j] = ''; } return R; }, getValue: () => d[r - 1][c - 1], getValues: () => d.slice(r - 1, r - 1 + nr).map(x => x.slice(c - 1, c - 1 + nc)), setValues: v => { v.forEach((row, i) => row.forEach((val, j) => { d[r - 1 + i][c - 1 + j] = val; })); return R; },
        setValue: v => { d[r - 1][c - 1] = v; return R; }, setNumberFormat: () => R, setFontWeight: () => R }; return R; },
    appendRow: r => { d.push(r.slice()); }, setFrozenRows: () => {}, clear: () => { d.length = 0; } };
}
const now = new Date(), H = 3600000, D = 86400000;
const LEAD = ['Lead ID', 'Clinic', 'Owner', 'Phone', 'Email', 'Website', 'City', 'State', 'Timezone', 'Nuvora notes', 'Week', 'Assigned to', 'Assigned at', 'Status', 'Tries', 'Tries today', 'Last called', 'Call back at', 'Booked for', 'Rep notes', 'Booked by', 'Booked on', 'Call with Fred (UK)', 'Fred call result', 'Call with', 'Spoke to', 'What interested them', 'Second call notes', 'Next step'];
const L = o => LEAD.map(h => o[h] === undefined ? '' : o[h]);
const sheets = {
  Leads: sheet('Leads', [LEAD,
    L({ 'Lead ID': 'GA001', Clinic: 'Glow Example', Owner: 'Dr A', Phone: '+14045550101', State: 'GA', Status: 'Booked', Tries: 2, 'Assigned to': 'kyle.private@example.com', 'Rep notes': 'Keen. Call after 2pm.', 'Booked by': 'Kyle Jones', 'Booked on': new Date(now - 2 * H), 'Call with Fred (UK)': new Date(now - 1 * H), 'Fred call result': 'Booked', 'Call with': 'Fred & Taiwo' }),
    L({ 'Lead ID': 'GA002', Clinic: 'Future Example', Phone: '+14045550102', State: 'GA', Status: 'Booked', Tries: 1, 'Assigned to': 'anil.private@example.com', 'Booked by': 'Anil Snud', 'Booked on': new Date(now - 3 * H), 'Call with Fred (UK)': new Date(+now + 2 * D), 'Fred call result': 'Booked' }),
    L({ 'Lead ID': 'GA003', Clinic: 'Untouched Example', Phone: '+14045550103', State: 'GA', Status: 'New' }),
    L({ 'Lead ID': 'TEST1', Clinic: 'TEST clinic', Phone: '+13034997111', Status: 'Booked', 'Booked by': 'Harvey', 'Booked on': new Date(now - 2 * H), 'Call with Fred (UK)': new Date(now - 1 * H) })]),
  Calls: sheet('Calls', [['Call ID', 'Rep email', 'Rep', 'Lead ID', 'Clinic', 'To', 'From', 'Started', 'Answered', 'Ended', 'Seconds', 'Billable mins', 'Est cost $', 'Twilio call ID', 'Result', 'Practice'],
    ['c1', 'kyle.private@example.com', 'Kyle Jones', 'GA001', 'Glow Example', '+14045550101', '+14722442850', new Date(now - 3 * H), new Date(now - 3 * H), new Date(now - 3 * H + 240000), 240, 4, 0.072, 'CA1', 'Booked', false],
    ['c2', 'anil.private@example.com', 'Anil Snud', 'GA002', 'Future Example', '+14045550102', '+14795528668', new Date(now - 4 * H), '', new Date(now - 4 * H + 20000), 0, 1, 0.018, 'CA2', 'No answer', false]]),
  Dialers: sheet('Dialers', [['Name', 'Email', 'On trial', 'US number', 'Calendly link', 'Telnyx credential ID', 'Notes'], ['Kyle Jones', 'kyle.private@example.com', true, '+14722442850', '', '', ''], ['Anil Snud', 'anil.private@example.com', true, '+14795528668', '', '', '']]),
  Settings: sheet('Settings', [['Setting', 'Value', 'Note'], ['Live (agreement signed)', 'Yes', '']]),
  'Push queue': sheet('Push queue', [['When', 'To', 'Title', 'Body', 'URL', 'Any hour', 'Sent']]),
  'AI receptionist list': sheet('AI receptionist list', [['Lead ID', 'Business', 'Trade', 'Town', 'Phone', 'From tab', 'Added', 'RC status', 'RC rep'], ['L9001', 'Example Gas', 'Plumber', 'Hove', 1632960001, 'Kyle', new Date(), 'New', 'rena@example.com'], ['L9002', 'Example Tiles', 'Tiler', 'Worthing', '01632960002', 'Kyle', new Date(), 'New', 'other@example.com']]),
  'Leads on hold': sheet('Leads on hold', [['Lead ID', 'Clinic', 'Phone'], ['H1', 'Held Example', '+14045550199']])
};
const ss = { getUrl: () => 'x', getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = sheet(n, [])) };
const fmt = (d, tz, f) => { const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(d).forEach(x => { p[x.type] = x.value; });
  const mon = new Intl.DateTimeFormat('en-GB', { timeZone: tz, month: 'short' }).format(d), monL = new Intl.DateTimeFormat('en-GB', { timeZone: tz, month: 'long' }).format(d);
  return f.replace(/yyyy|yy|MMMM|MMM|MM|dd|d|HH|H|mm|m|EEE|h|a/g, t => ({ yyyy: p.year, yy: p.year.slice(2), MMMM: monL, MMM: mon, MM: p.month, dd: p.day, d: String(+p.day), HH: p.hour, H: String(+p.hour), mm: p.minute, m: String(+p.minute), EEE: p.weekday, h: String((+p.hour % 12) || 12), a: +p.hour < 12 ? 'AM' : 'PM' }[t])); };
const cache = {}, props = {}; let portalMe = null; const fetched = [];
const G = { SpreadsheetApp: { openById: () => ss }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => k === 'SHEET_ID' ? 'x' : (props[k] || null), setProperty: (k, v) => { props[k] = v; } }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; }, removeAll: ks => ks.forEach(k => { delete cache[k]; }) }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  Utilities: { computeHmacSha256Signature: (m, k) => Array.from(require('crypto').createHmac('sha256', k).update(m).digest()), newBlob: x => ({ getBytes: () => Array.from(Buffer.from(String(x))), getDataAsString: () => '' }), formatDate: fmt, base64EncodeWebSafe: b => Buffer.from(b).toString('base64'), computeDigest: (a, s) => Array.from(require('crypto').createHash('sha256').update(s).digest()), DigestAlgorithm: { SHA_256: 1 }, newBlob: s => ({ getBytes: () => Array.from(Buffer.from(s)), getDataAsString: () => Buffer.from(s).toString() }), base64Encode: x => Buffer.from(String(x)).toString('base64') },
  UrlFetchApp: { fetch: (u, o) => { fetched.push({ u, o }); return { getContentText: () => JSON.stringify(/twilio/.test(u) ? { sid: 'CAx' } : /pushFlush/.test(String(o && o.payload)) ? { ok: true, sent: true, note: '02/12 19:40' } : portalMe), getResponseCode: () => 201 }; } },
  ContentService: { createTextOutput: s => ({ setMimeType: () => s }), MimeType: { JSON: 1 } }, console };
const src = ['Nuvora.gs', 'Learn.gs', 'Recep.gs'].map(f => fs.readFileSync(path.join(__dirname, '..', 'nuvora-dialler', f), 'utf8')).join('\n');
const api = new Function(...Object.keys(G), src + '\nreturn { twiml_: twiml_, doPost: doPost, learnStart_: learnStart_, learnOutcome_: learnOutcome_, linesStats_: linesStats_, lineFor_: lineFor_, answersFor_: answersFor_, learnDaily_: learnDaily_, learnMaybe_: learnMaybe_ };')(...Object.values(G));
let sess = 0;
const as = (me) => { const session = 's' + (++sess); return (action, extra) => { portalMe = me; return JSON.parse(api.doPost({ postData: { contents: JSON.stringify(Object.assign({ action, session }, extra || {})) } })); }; };

props.TW_APP = 'AP1'; props.TW_KEY_SID = 'SK1'; props.TW_KEY_SECRET = 'sec'; props.TW_SID = 'AC1';
const rena = as({ ok: true, admin: false, offers: ['HGM Leads', 'AI Receptionist'], offersSet: true, user: { email: 'rena@example.com', name: 'Rena Example', role: 'Rep' } });
const kyle = as({ ok: true, admin: false, offers: ['HGM Leads', 'Nuvora Scaling'], offersSet: true, user: { email: 'kyle.private@example.com', name: 'Kyle Jones', role: 'Rep' } });
const boss = as({ ok: true, admin: true, user: { email: 'harvey@maystone.uk', name: 'Harvey Matthews', role: 'Admin' } });
const setS = (k, v) => { const r = sheets.Settings.d.find(x => x[0] === k); if (r) r[1] = v; else sheets.Settings.d.push([k, v, '']); delete cache.settings; };
const tw = (callId, to, email) => api.doPost({ parameter: { CallSid: 'CA9', AccountSid: 'AC1', ApplicationSid: 'AP1', From: 'client:u' + Buffer.from(email).toString('hex'), To: to, CallId: callId } });
let r = rena('rcInfo'); check(r.ok && r.on === false && /isn't switched on/.test(r.why), 'off by default (no Settings rows)');
check(!rena('rcStart', { id: 'L9001' }).ok, 'off: no calls');
setS('AI Receptionist calling', 'Test'); setS('UK caller ID', '01273 110437');
check(!rena('rcToken').ok && boss('rcToken').ok, 'Test mode: staff can call, reps not yet');
setS('AI Receptionist calling', 'Live');
r = rena('rcToken'); check(r.ok && r.token && r.from === '+441273110437', 'Live: rep on the offer gets a calling token, caller ID = Brighton number');
check(!kyle('rcToken').ok, 'rep NOT on AI Receptionist: refused');
check(!rena('rcStart', { id: 'L9002' }).ok, 'a lead held by another rep: refused');
r = rena('rcStart', { id: 'L9001' });
check(r.ok && r.to === '+441632960001' && /^U/.test(r.callId), 'start: UK number made from the sheet (leading 0 lost in the sheet fixed)');
check(sheets['UK calls'] && sheets['UK calls'].d.length === 2 && sheets['UK calls'].d[1][3] === 'L9001', 'logged on its own "UK calls" tab');
check(sheets.Calls.d.length === 3 && !sheets.Leads.d.some(x => x[0] === 'L9001'), 'Nuvora Calls / Leads untouched');
let x = tw(r.callId, '+441632960001', 'rena@example.com'); check(/<Dial callerId="\+441273110437"[^>]*><Number>\+441632960001<\/Number>/.test(x), 'Twilio is told to dial the lead from the Brighton number');
check(/not allowed|Not allowed/.test(tw(r.callId, '+441632999999', 'rena@example.com')) || !/Number>\+441632999999/.test(tw(r.callId, '+441632999999', 'rena@example.com')), 'a different number on the same call is refused');
Object.keys(cache).filter(k => /^call:/.test(k)).forEach(k => delete cache[k]);
x = tw(r.callId, '+441632960001', 'rena@example.com'); check(/<Dial callerId="\+441273110437"/.test(x), 'still works after the cache is gone (rebuilt from the UK calls tab)');
x = tw(r.callId, '+441632960001', 'kyle.private@example.com'); check(!/<Dial/.test(x), 'someone else replaying the call ID: refused');
check(rena('rcEnd', { callId: r.callId, seconds: 42 }).ok && sheets['UK calls'].d[1][9] === 42, 'end saves the seconds');
setS('UK calls per day (all reps)', 1); check(!rena('rcStart', { id: 'L9001' }).ok, 'daily UK call limit respected');
const nv = kyle('nvLeads'); check(nv.ok !== false || /trial/.test(nv.error || ''), 'Nuvora actions still answer as before');
console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
