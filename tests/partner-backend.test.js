/* Runs the partner part of nuvora-dialler/Nuvora.gs against a pretend spreadsheet (no Google, no real data).
   node tests/partner-backend.test.js */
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
  'Leads on hold': sheet('Leads on hold', [['Lead ID', 'Clinic', 'Phone'], ['H1', 'Held Example', '+14045550199']])
};
const ss = { getUrl: () => 'x', getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = sheet(n, [])) };
const fmt = (d, tz, f) => { const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' }).formatToParts(d).forEach(x => { p[x.type] = x.value; });
  const mon = new Intl.DateTimeFormat('en-GB', { timeZone: tz, month: 'short' }).format(d), monL = new Intl.DateTimeFormat('en-GB', { timeZone: tz, month: 'long' }).format(d);
  return f.replace(/yyyy|yy|MMMM|MMM|MM|dd|d|HH|H|mm|m|EEE|h|a/g, t => ({ yyyy: p.year, yy: p.year.slice(2), MMMM: monL, MMM: mon, MM: p.month, dd: p.day, d: String(+p.day), HH: p.hour, H: String(+p.hour), mm: p.minute, m: String(+p.minute), EEE: p.weekday, h: String((+p.hour % 12) || 12), a: +p.hour < 12 ? 'AM' : 'PM' }[t])); };
const cache = {}; let portalMe = null;
const G = { SpreadsheetApp: { openById: () => ss }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => k === 'SHEET_ID' ? 'x' : '' }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  Utilities: { formatDate: fmt, base64EncodeWebSafe: b => Buffer.from(b).toString('base64'), computeDigest: (a, s) => Array.from(require('crypto').createHash('sha256').update(s).digest()), DigestAlgorithm: { SHA_256: 1 }, newBlob: s => ({ getBytes: () => Array.from(Buffer.from(s)) }) },
  UrlFetchApp: { fetch: () => ({ getContentText: () => JSON.stringify(portalMe) }) },
  ContentService: { createTextOutput: s => ({ setMimeType: () => s }), MimeType: { JSON: 1 } }, console };
const src = fs.readFileSync(path.join(__dirname, '..', 'nuvora-dialler', 'Nuvora.gs'), 'utf8');
const api = new Function(...Object.keys(G), src + '\nreturn { doPost: doPost, NV_PARTNER_OK: NV_PARTNER_OK };')(...Object.values(G));
let sess = 0;
const as = (me) => { const session = 's' + (++sess); return (action, extra) => { portalMe = me; return JSON.parse(api.doPost({ postData: { contents: JSON.stringify(Object.assign({ action, session }, extra || {})) } })); }; };
const partner = as({ ok: true, admin: false, user: { email: 'tawio@example.com', name: 'Tawio Example', role: 'Partner – Nuvora' } });
const harvey = as({ ok: true, admin: true, user: { email: 'harvey@maystone.uk', name: 'Harvey Matthews', role: 'Admin' } });
const rep = as({ ok: true, admin: false, user: { email: 'kyle.private@example.com', name: 'Kyle Jones', role: 'Rep' } });
const mgr = as({ ok: true, admin: true, limited: true, user: { email: 'k@example.com', name: 'Kam', role: 'Manager' } });

// 1. everything that isn't his is refused
const BLOCKED = ['nvBoard', 'nvLeads', 'nvGet', 'nvStart', 'nvToken', 'nvEnd', 'nvOutcome', 'nvEmailPreview', 'nvBookings', 'nvSlots', 'nvMissed', 'nvMissedDone', 'nvAdmin', 'nvLive', 'nvAllMissed', 'nvSetSetting', 'nvAddTestLead', 'nvTestStart', 'nvSetKey', 'nvSetupCalls', 'nvDebug', 'nvBuyLocal', 'nvBuyNumbers', 'nvSaveDialer', 'nvSetDialer', 'nvAllBookings', 'nvMark', 'madeUpAction'];
const notRefused = BLOCKED.filter(a => { const r = partner(a, { key: 'Live (agreement signed)', value: 'No', id: 'GA001', result: 'Cancelled' }); return !(r.ok === false && r.partner === true); });
check(notRefused.length === 0, 'partner: all ' + BLOCKED.length + ' dialler/admin actions refused' + (notRefused.length ? ' (NOT refused: ' + notRefused + ')' : ''));
check(sheets.Settings.d[1][1] === 'Yes', 'partner: the Live switch is untouched');
// 2. nothing private in anything he can read
const reads = ['nvMe', 'nvpHome', 'nvpBookings', 'nvpLeads', 'nvpStatement'].map(a => [a, partner(a)]).concat([['nvpLead', partner('nvpLead', { id: 'GA001' })]]);
check(reads.every(x => x[1].ok), 'partner: his six screens load' + reads.filter(x => !x[1].ok).map(x => ' ' + x[0] + ':' + x[1].error).join(''));
const blob = JSON.stringify(reads);
check(!/private@example\.com|Jones|Snud|\+1472244|\+1479552|TEST clinic|TW_|Twilio call|CA1/.test(blob.replace(/real Twilio bill/g, '')), 'partner: no rep emails, surnames, rep numbers, test leads or Twilio details in what he sees');
check(/"Kyle"/.test(blob) && /"Anil"/.test(blob), 'partner: reps shown by first name');
const home = reads[1][1], kyle = home.week.find(r => r.name === 'Kyle');
check(!!kyle && kyle.dials === 1 && kyle.talked === 1 && kyle.booked === 1, 'partner: weekly stats count dials, talked and booked per rep');
const bk = reads[2][1];
check(bk.bookings.length === 2 && bk.results.join() === 'Booked,Held,No-show,Closed', 'partner: sees every real booking; can\'t cancel or move one');
check(reads[5][1].lead.notes === 'Keen. Call after 2pm.' && reads[5][1].calls.length === 1 && reads[5][1].recordings === false, 'partner: can read call notes and call history on a Nuvora lead');
// 3. marking outcomes
check(partner('nvpMark', { id: 'GA002', result: 'Held' }).ok === false, 'partner: can\'t mark a call that hasn\'t happened yet');
check(partner('nvpMark', { id: 'GA001', result: 'Cancelled' }).ok === false, 'partner: can\'t cancel a booking');
check(partner('nvpMark', { id: 'GA001', result: 'Closed' }).ok === false, 'partner: Closed needs the cash figure');
check(partner('nvpMark', { id: 'TEST1', result: 'Held' }).ok === false, 'partner: can\'t touch test leads');
const m1 = partner('nvpMark', { id: 'GA001', result: 'Closed', cash: '£1,200', after: 'Signed on the call' });
const row = sheets.Leads.d[1], col = h => sheets.Leads.d[0].indexOf(h);
check(m1.ok && row[col('Fred call result')] === 'Closed' && row[col('Cash collected £')] === 1200 && row[col('Marked by')] === 'tawio@example.com' && row[col('Marked at')] instanceof Date, 'partner: Closed + £1,200 saved with who and when');
const log = sheets['Partner log'];
const mlog = log && log.d.find(r => r[2] === 'marked');
check(!!mlog && mlog[1] === 'tawio@example.com' && mlog[3] === 'GA001' && mlog[5] === 'Booked' && mlog[6] === 'Closed £1200', 'partner: the change is in the Partner log (who / when / lead / before / after)');
check(!!log && log.d.filter(r => r[2] === 'refused').length === BLOCKED.length, 'partner: every refused attempt is logged too');
// 4. statement
const st = partner('nvpStatement');
const feeCalls = st.weeks.reduce((n, w) => n + w.calls, 0), fee = st.weeks.reduce((n, w) => n + w.fee, 0), cut = st.months.reduce((n, m) => n + m.cut, 0);
check(st.terms.perCall === 50 && st.terms.pct === 17.5 && feeCalls === 2 && fee === 100, 'statement: £50 per booked call (2 calls = £100)');
check(cut === 210, 'statement: 17.5% of £1,200 first-month cash = £210');
check(st.months[0].costShare > 0 && Math.abs(st.months[0].costShare - st.months[0].costTotal / 2) < 0.006, 'statement: his half of the calling costs');
check(!/"40"|12%|5\.5/.test(JSON.stringify(st)), 'statement: nothing about what Maystone pays reps');
// 5. upload
const up = { head: ['Business Name', 'Phone', 'City', 'State', 'Notes', 'Colour'], rows: [['New Clinic A', '(404) 555-0150', 'Atlanta', 'GA', 'Tier A', 'x'], ['Glow again', '404-555-0101', '', '', '', ''], ['On hold again', '4045550199', '', '', '', ''], ['UK one', '+44 7700 900123', '', '', '', ''], ['', '4045550151', '', '', '', ''], ['New Clinic B', '14045550152', 'Macon', 'GA', '', '']] };
const p1 = partner('nvpUpload', up), before = sheets.Leads.d.length;
check(p1.ok && p1.add === 2 && p1.dupes === 2 && p1.bad === 2 && before === 5, 'upload: count first (2 new, 2 already on the list, 2 rejected), nothing written');
const p2 = partner('nvpUpload', Object.assign({ commit: true }, up)), added = sheets.Leads.d.slice(before);
check(p2.ok && p2.done && added.length === 2 && added[0][col('Status')] === 'New' && added[0][col('Phone')] === '+14045550150' && /^W\d{6}-0001$/.test(added[0][0]) && added[0][col('Nuvora notes')] === 'Tier A', 'upload: 2 leads added as New with US numbers and IDs');
check(log.d.some(r => r[2] === 'uploaded leads' && /2 added/.test(r[6])), 'upload: logged');
check(partner('nvpUpload', Object.assign({ commit: true }, up)).ok === false, 'upload: the same file twice adds nothing');
// 6. Harvey's preview never writes
const h1 = harvey('nvpMark', { asPartner: true, id: 'GA001', result: 'Held' });
check(h1.ok && h1.dry === true && row[col('Fred call result')] === 'Closed', 'Harvey preview: marking is a dry run');
const n0 = sheets.Leads.d.length, h2 = harvey('nvpUpload', Object.assign({ asPartner: true, commit: true }, { head: ['Clinic', 'Phone'], rows: [['Preview Clinic', '4045550160']] }));
check(h2.ok && h2.dry === true && sheets.Leads.d.length === n0, 'Harvey preview: upload is a dry run');
check(harvey('nvSetKey', { asPartner: true }).partner === true, 'Harvey preview: blocked actions are blocked for him too');
check(harvey('nvAdmin').ok === true, 'Harvey without the preview flag is still full staff');
// 7. nobody else gets in
check(rep('nvpBookings', { asPartner: true }).ok === false || !rep('nvpBookings', { asPartner: true }).bookings, 'a rep can\'t reach partner screens (even with the preview flag)');
check(!mgr('nvpStatement', { asPartner: true }).weeks, 'a limited manager can\'t reach partner screens');
console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
