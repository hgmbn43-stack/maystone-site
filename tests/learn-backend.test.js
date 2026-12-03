/* Reception lines that level up (Learn.gs) against a pretend spreadsheet (no Google, no real data).
   node tests/learn-backend.test.js */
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
  Utilities: { formatDate: fmt, base64EncodeWebSafe: b => Buffer.from(b).toString('base64'), computeDigest: (a, s) => Array.from(require('crypto').createHash('sha256').update(s).digest()), DigestAlgorithm: { SHA_256: 1 }, newBlob: s => ({ getBytes: () => Array.from(Buffer.from(s)), getDataAsString: () => Buffer.from(s).toString() }), base64Encode: x => Buffer.from(String(x)).toString('base64') },
  UrlFetchApp: { fetch: (u, o) => { fetched.push({ u, o }); return { getContentText: () => JSON.stringify(/twilio/.test(u) ? { sid: 'CAx' } : /pushFlush/.test(String(o && o.payload)) ? { ok: true, sent: true, note: '02/12 19:40' } : portalMe), getResponseCode: () => 201 }; } },
  ContentService: { createTextOutput: s => ({ setMimeType: () => s }), MimeType: { JSON: 1 } }, console };
const src = ['Nuvora.gs', 'Learn.gs'].map(f => fs.readFileSync(path.join(__dirname, '..', 'nuvora-dialler', f), 'utf8')).join('\n');
const api = new Function(...Object.keys(G), src + '\nreturn { doPost: doPost, learnStart_: learnStart_, learnOutcome_: learnOutcome_, linesStats_: linesStats_, lineFor_: lineFor_, answersFor_: answersFor_, learnDaily_: learnDaily_, learnMaybe_: learnMaybe_ };')(...Object.values(G));
let sess = 0;
const as = (me) => { const session = 's' + (++sess); return (action, extra) => { portalMe = me; return JSON.parse(api.doPost({ postData: { contents: JSON.stringify(Object.assign({ action, session }, extra || {})) } })); }; };
const partner = as({ ok: true, admin: false, user: { email: 'tawio@example.com', name: 'Tawio Example', role: 'Partner – Nuvora' } });
const harvey = as({ ok: true, admin: true, user: { email: 'harvey@maystone.uk', name: 'Harvey Matthews', role: 'Admin' } });
const rep = as({ ok: true, admin: false, user: { email: 'kyle.private@example.com', name: 'Kyle Jones', role: 'Rep' } });
const mgr = as({ ok: true, admin: true, limited: true, user: { email: 'k@example.com', name: 'Kam', role: 'Manager' } });


const KYLE = { email: 'kyle.private@example.com', name: 'Kyle Jones' }, ANIL = { email: 'anil.private@example.com' };
const col = (sh, h) => sh.d[0].indexOf(h);
// 1. first use makes the Lines tab with the current script as L1, and new Calls columns
const add = (id) => sheets.Calls.d.push([id, KYLE.email, 'Kyle Jones', 'GA001', 'Glow Example', '+14045550101', '+1', new Date(), '', '', '', '', '', '', '', false]);
add('c10'); let ln = api.learnStart_('c10');
check(ln && ln.id === 'L1' && /new patients/.test(ln.text), 'first call gets L1 = the current script');
check(sheets.Lines && sheets.Lines.d.length === 2, 'Lines tab made with one line');
check(['Line ID', 'Reached', 'Transcript'].every(h => col(sheets.Calls, h) > -1), 'Calls gets Line ID, Reached, Transcript columns');
check(sheets.Calls.d[sheets.Calls.d.length - 1][col(sheets.Calls, 'Line ID')] === 'L1', 'the call row is stamped with its line');
// 2. two active lines take turns
sheets.Lines.d.push(['L2', 'Test line two', 'Yes', new Date(), '']); delete cache.lines;
add('c11'); api.learnStart_('c11'); add('c12'); api.learnStart_('c12');
const picks = {}; for (let i = 0; i < 60; i++) { const x = api.lineFor_().id; picks[x] = (picks[x] || 0) + 1; }
check(picks.L1 > 10 && picks.L2 > 10, 'two active lines both get calls (' + JSON.stringify(picks) + ')');
// 3. a switched-off line is never handed out
sheets.Lines.d[2][2] = 'No'; delete cache.lines; const got = [1, 2, 3].map(i => { add('d' + i); return api.learnStart_('d' + i).id; });
check(got.every(x => x === 'L1'), 'a line switched off is not used');
// 4. stamping never touches a different row
add('c13'); sheets.Calls.d.push(['other', 'x', 'x', 'GA002', 'x', '', '', new Date(), '', '', '', '', '', '', '', false]);
api.learnStart_('c13'); check(sheets.Calls.d[sheets.Calls.d.length - 1][col(sheets.Calls, 'Line ID')] !== 'L1' || sheets.Calls.d[sheets.Calls.d.length - 1][0] === 'c13', 'only stamps the row it just added');
// 5. outcome saves who they got to + transcript, only on the rep's own call, junk refused
api.learnOutcome_(KYLE, { callId: 'c11', reached: 'Owner or manager', transcript: 'yeah this is the owner speaking' });
const r11 = sheets.Calls.d.find(r => r[0] === 'c11');
check(r11[col(sheets.Calls, 'Reached')] === 'Owner or manager' && /owner speaking/.test(r11[col(sheets.Calls, 'Transcript')]), 'reached + transcript saved on the call');
api.learnOutcome_(ANIL, { callId: 'c12', reached: 'Owner or manager', transcript: 'x' });
check(!sheets.Calls.d.find(r => r[0] === 'c12')[col(sheets.Calls, 'Reached')], "another rep can't write on Kyle's call");
api.learnOutcome_(KYLE, { callId: 'c12', reached: 'Made up value' });
check(!sheets.Calls.d.find(r => r[0] === 'c12')[col(sheets.Calls, 'Reached')], 'only the three set answers are saved');
api.learnOutcome_(KYLE, { callId: 'c12', reached: 'Reception only', transcript: 'a'.repeat(9000) });
check(sheets.Calls.d.find(r => r[0] === 'c12')[col(sheets.Calls, 'Transcript')].length === 5000, 'transcript capped at 5,000 characters');
// 6. stats
const st = api.linesStats_({ staff: true });
const s1 = st.lines.find(x => x.id === 'L1'), s2 = st.lines.find(x => x.id === 'L2');
check(st.ok && s2.stats.owner + s1.stats.owner === 1 && s1.stats.reception + s2.stats.reception === 1, 'stats count owner vs reception per line');
check(s2.active === false, 'stats show L2 switched off');
check(api.linesStats_({ staff: false }).ok === false, 'stats are staff only');
const kyle = as({ ok: true, admin: false, user: { email: KYLE.email, name: 'Kyle Jones', role: 'Rep' } });
check(harvey('nvLines').ok === true, 'Harvey can open nvLines');
check(kyle('nvLines').ok === false, 'a rep cannot open nvLines');

// 7. answers: seeded from the setter guide, sent with nvLeads, pops saved
delete cache.answers; const ans = api.answersFor_();
check(ans.length === 42 && ans.some(a => a.obj === "We've already got a marketing agency" && /within 5 minutes/.test(a.text)) && ans.some(a => a.obj === "What's it regarding?"), 'Answers tab starts with 2 versions of all 21 sidesteps + overturns');
const objs = {}; ans.forEach(a => { objs[a.obj] = (objs[a.obj] || 0) + 1; }); check(Object.values(objs).every(n => n === 2), 'every objection has exactly two versions to test');
check(!ans.some(a => /you pay nothing/i.test(a.text)), "never says 'you pay nothing' (Taiwo's never-say list)");
api.learnOutcome_(KYLE, { callId: 'c13', reached: 'Reception only', pops: 'A2,A5<script>' });
check(sheets.Calls.d.find(r => r[0] === 'c13')[col(sheets.Calls, 'Pops')] === 'A2,A5script', 'which answers popped up is saved (cleaned)');
// 8. the daily check on real results
const T0 = Date.now(); let k = 0;
const call = (line, reached, pops, result, transcript) => { const id = 'z' + (k++); const row = new Array(sheets.Calls.d[0].length).fill('');
  const set = (h, v) => { row[col(sheets.Calls, h)] = v; };
  set('Call ID', id); set('Rep email', KYLE.email); set('Lead ID', 'GA0' + k); set('Started', new Date(T0 - 3600e3)); set('Answered', true); set('Practice', false);
  set('Line ID', line); set('Reached', reached); set('Pops', pops || ''); set('Result', result || ''); set('Transcript', transcript || ''); sheets.Calls.d.push(row); };
sheets.Lines.d[2][2] = 'Yes'; sheets.Lines.d.push(['L3', 'Test line three', 'Yes', new Date(), '']);
for (let i = 0; i < 50; i++) call('L2', i < 30 ? 'Owner or manager' : 'Reception only');   // 60% past reception
for (let i = 0; i < 50; i++) call('L3', i < 5 ? 'Owner or manager' : 'Reception only');    // 10%
for (let i = 0; i < 10; i++) call('L1', i < 4 ? 'Owner or manager' : 'Reception only');    // too few to judge
for (let i = 0; i < 4; i++) call('L3', 'Reception only', 'A5', '', 'Clinic: we only take patients by referral\nRep: ok');
const res = api.learnDaily_();
const LN = id => sheets.Lines.d.find(r => r[0] === id), lc = h => col(sheets.Lines, h);
check(res.ok && res.switchedOff.indexOf('L3') > -1 && LN('L3')[lc('Active')] === 'No' && /Switched off/.test(LN('L3')[lc('Notes')]), 'a clear loser after 40+ real tries is switched off, with the reason');
check(LN('L2')[lc('Active')] === 'Yes' && LN('L1')[lc('Active')] === 'Yes', 'the winner and the too-early line stay on');
check(LN('L2')[lc('Weight')] === 1 && LN('L1')[lc('Weight')] < 1 && LN('L1')[lc('Weight')] >= 0.1, 'the winner gets the most calls, others keep at least a few (L1 weight ' + LN('L1')[lc('Weight')] + ')');
const HRD = sheets.Heard ? sheets.Heard.d.slice(1).map(r => r[0]) : [];
check(HRD.some(p => /by referral/.test(p)), 'pushback said on 3+ stuck calls shows in the Heard tab (' + HRD.slice(0, 3).join(' | ') + ')');
// the last active line is never switched off
sheets.Lines.d.forEach((r, i) => { if (i && r[0] !== 'L3') r[2] = 'No'; }); sheets.Lines.d.find(r => r[0] === 'L3')[2] = 'Yes'; api.learnDaily_();
check(LN('L3')[lc('Active')] === 'Yes', 'never switches off the only line left');
// 9. once a day, from nvLeads
sheets.Lines.d.forEach((r, i) => { if (i) r[2] = 'Yes'; });
let runs = 0; const orig = api.learnDaily_; props.LEARN_DAY = '';
api.learnMaybe_(); const first = props.LEARN_DAY; api.learnMaybe_();
check(first && props.LEARN_DAY === first && JSON.parse(props.LEARN_LAST).ok === true, 'daily check runs once a day and records the result');
const lr = kyle('nvLeads');
check(lr.ok && Array.isArray(lr.answers) && lr.answers.length >= 40, 'nvLeads sends the answer versions to the rep');

// 10. LeadCheck: clinics with an agency on their website are dealt last; the card gets what the site showed
{ const LD = sheets.Leads.d, hc = h => LD[0].indexOf(h);
  ['Lead tag', 'Ad tracking', 'Agency', 'Tools', 'Owner (website)'].forEach(h => { if (hc(h) < 0) { LD[0].push(h); LD.slice(1).forEach(r => r.push('')); } });
  LD.slice(1).forEach(r => { if (!r[hc('Assigned to')] && r[hc('Status')] !== 'Booked') r[hc('Assigned to')] = 'anil.private@example.com'; });
  const row = o => LD[0].map(h => o[h] === undefined ? '' : o[h]);
  LD.push(row({ 'Lead ID': 'GA010', Clinic: 'Agency Example', Phone: '+14045550110', State: 'GA', Status: 'New', 'Lead tag': 'Agency on it', Agency: 'Bright Pixel Studio' }));
  LD.push(row({ 'Lead ID': 'GA011', Clinic: 'Target Example', Phone: '+14045550111', State: 'GA', Status: 'New', 'Lead tag': 'Good target', 'Owner (website)': 'Dr. Sarah Lee (founder)' }));
  sheets.Settings.d.push(['Leads per batch', 1, '']); delete cache.settings;
  const g = kyle('nvGet'), who = id => LD.find(r => r[0] === id)[hc('Assigned to')];
  check(g.ok && who('GA011') === KYLE.email && !who('GA010'), 'deals the good target before the clinic with an agency (even though it sits lower in the sheet)');
  const l = kyle('nvLeads'), gl = (l.leads || []).find(x => x.id === 'GA011');
  check(gl && gl.site && gl.site.tag === 'Good target' && /Sarah Lee/.test(gl.site.owner), 'nvLeads sends what the website showed');
}

// 11. coach summary (staff only)
{ const c = harvey('nvCoach', { today: true });
  check(c.ok && c.calls > 50 && c.reps.length >= 1, 'coach summary counts today\'s real calls (' + c.calls + ')');
  const k = c.reps.find(x => x.rep === 'Kyle'); check(k && k.owner > 0 && k.reception > 0, 'per rep (by first name): got to owner vs stuck at reception');
  check(c.died.some(d => d.obj === 'A5' || /busy/i.test(d.obj)), 'pushback on stuck calls is listed');
  check(kyle('nvCoach').ok === false, 'reps cannot open the coach summary');
  const y = harvey('nvCoach'); check(y.ok && typeof y.day === 'string', 'yesterday\'s summary opens');
  check(JSON.stringify(c).indexOf('@') === -1, 'no email addresses in the summary');
}
process.exit(fails.length ? 1 : 0);
