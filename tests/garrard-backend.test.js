// Garrard pipeline backend (portal-script/Garrard.gs) on a pretend Team Portal sheet. node tests/garrard-backend.test.js
const vm = require('vm'), fs = require('fs'), path = require('path');
const fails = []; const check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
function mkSheet() {
  const g = [];
  const sh = { g, getLastRow: () => g.length, getLastColumn: () => g.reduce((m, r) => Math.max(m, r.length), 0),
    getRange: (r, c, nr, nc) => ({
      getValues: () => { const out = []; for (let i = 0; i < (nr || 1); i++) { const row = g[r - 1 + i] || [], o = []; for (let j = 0; j < (nc || 1); j++) o.push(row[c - 1 + j] === undefined ? '' : row[c - 1 + j]); out.push(o); } return out; },
      setValues: v => { v.forEach((row, i) => { g[r - 1 + i] = g[r - 1 + i] || []; row.forEach((x, j) => { g[r - 1 + i][c - 1 + j] = x; }); }); return { setFontWeight: () => {} }; },
      setValue: v => { g[r - 1] = g[r - 1] || []; g[r - 1][c - 1] = v; return { setFontWeight: () => {} }; } }),
    appendRow: row => g.push(row.slice()), setFrozenRows: () => {} };
  return sh;
}
const tabs = {}, pushes = [], logs = [];
const ctx = { SpreadsheetApp: { getActive: () => ({ getSheetByName: n => tabs[n] || null, insertSheet: n => (tabs[n] = mkSheet()) }) },
  Utilities: { formatDate: (d, tz, f) => f === 'yyyy-MM-dd' ? new Date(d).toISOString().slice(0, 10) : String(d) },
  offersOf_: u => u.offers || [], isStaff_: u => !!u.staff, isAdmin_: u => !!u.admin, cleanEmail_: e => String(e || '').toLowerCase().trim(),
  str_: (v, m) => String(v == null ? '' : v).trim().slice(0, m || 200), fmt_: d => d ? new Date(d).toISOString() : '', log_: (...a) => logs.push(a),
  table_: () => [{ Email: 'rena@example.com', Name: 'Rena' }], pushSend_: (to, t, b) => { pushes.push([to, t, b]); return { ok: true }; }, ADMIN_EMAIL: 'h@example.com', SITE_LOGIN: 'https://maystone.uk/login/',
  console, JSON, Date, Math, Number, String, Array, Object, isNaN, isFinite };
vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../portal-script/Garrard.gs'), 'utf8'), ctx);
const lock = { waitLock: () => {} };
const rena = { Email: 'rena@example.com', Name: 'Rena', offers: ['HGM Leads', 'Garrard Construction'] }, kyle = { Email: 'kyle@example.com', Name: 'Kyle', offers: ['HGM Leads'] };
const harvey = { Email: 'h@example.com', Name: 'Harvey', staff: true, admin: true }, fin = { Email: 'f@example.com', Name: 'Fin', staff: true };
const G = (me, a, q) => ctx.garrard_(me, a, q || {}, lock);

check(!G(kyle, 'grFirms').ok, 'rep not on the Garrard offer is refused');
let r = G(rena, 'grFirms'); check(r.ok && r.firms.length === 0 && !tabs['Garrard pipeline'], 'empty before any firms; reading makes no tab');
check(!G(fin, 'grAddFirms', { text: 'X, Agent, Hove' }).ok, 'only Harvey adds firms');
const paste = ['Firm,Type,Town,Phone,Email,Website,Tier'];
for (let i = 1; i <= 14; i++) paste.push(`Example Agents ${i},Managing agent,Hove,01632 9601${String(i).padStart(2, '0')},info${i}@example.com,example.com,${i <= 3 ? 'C' : i <= 6 ? 'A' : 'B'}`);
paste.push('Example Agents 2,Managing agent,Hove,01632 960999,,,'); paste.push('"Quoted, Firm Ltd",Fit-out,Worthing,,,,A');
r = G(harvey, 'grAddFirms', { text: paste.join('\n') });
check(r.ok && r.added === 15 && r.skipped.length === 1, 'paste adds firms, skips heading and duplicates (' + r.added + ' added)');
const P = tabs['Garrard pipeline'].g, col = h => P[0].indexOf(h);
check(P[1][col('Firm ID')] === 'G1' && P[15][col('Firm')] === 'Quoted, Firm Ltd' && P[1][col('Phone')] === '01632960101', 'IDs, quoted names and phones keep their 0');
r = G(rena, 'grFirms'); check(r.ok && r.firms.length === 10, 'rep is dealt 10 firms');
check(r.firms[0].tier === 'A' && !r.firms.some(f => f.firm === 'Quoted, Firm Ltd'), 'tier A first; firms with no phone are not dealt');
check(r.firms.every(f => f.rep === undefined), 'reps don\'t get the holder field');
check(G(rena, 'grFirms').firms.length === 10, 'asking again does not deal more');
const id = r.firms[0].id, id2 = r.firms[1].id;
check(!G(rena, 'grLog', { id, outcome: 'Not interested' }).ok, 'Not interested needs a reason');
check(!G(rena, 'grLog', { id, outcome: 'Spoke', contact: 'Sam Example' }).ok, 'Spoke needs a line on what they said');
r = G(rena, 'grLog', { id, outcome: 'Spoke', said: 'uses 2 builders, small jobs get stuck', contact: 'Sam Example', role: 'Property manager', direct: '+44 1632 960555', jobsPm: '5-10', work: 'Voids, doors', needs: 'Insurance certs' });
check(r.ok && r.firm.stage === 'Spoke' && r.firm.direct === '01632960555' && r.firm.contact === 'Sam Example' && !r.firm.intro, 'Spoke saves the 4 answers, no intro yet');
check(!G(rena, 'grLog', { id, outcome: 'Send details', said: 'send it over' }).ok, 'Send details needs an email');
r = G(rena, 'grLog', { id, outcome: 'Send details', said: 'happy to have a backup, send details', cemail: 'Sam@Example.com' });
check(r.ok && r.firm.stage === 'Send details' && r.firm.intro && r.firm.introBy === 'Rena' && r.firm.contact === 'Sam Example', 'Send details stamps the intro to the rep; earlier answers kept');
const R = tabs['Garrard intro register'].g;
check(R.length === 2 && R[1][R[0].indexOf('Who called')] === 'Rena' && R[1][R[0].indexOf('Firm ID')] === id, 'intro register gets one dated row');
check(pushes.length === 1 && pushes[0][0][0] === 'h@example.com' && /send details/i.test(pushes[0][1]), 'Harvey gets an instant alert');
G(rena, 'grLog', { id, outcome: 'Send details', said: 'chased', cemail: 'sam@example.com' });
check(pushes.length === 1 && R.length === 2 && P[1 + Number(id.slice(1)) - 1][col('Intro by')] === 'Rena', 'second time: no second register row, intro never overwritten');
check(!G({ Email: 'x@example.com', offers: ['Garrard Construction'] }, 'grLog', { id, outcome: 'No answer' }).ok, 'cannot log someone else\'s firm');
r = G(rena, 'grLog', { id: id2, outcome: 'No answer' }); check(r.ok && r.firm.tries === 1 && r.firm.due > Date.now(), 'No answer: tries +1, back next day');
check(!G(rena, 'grLog', { id: id2, outcome: 'Call back' }).ok, 'Call back needs a time');
// call log + history + check-ins
const LG = tabs['Garrard call log'].g;
check(LG.length === 5 && LG[1][LG[0].indexOf('What they said')] === 'uses 2 builders, small jobs get stuck' && LG[1][LG[0].indexOf('Spoke to')] === 'Sam Example', 'every call goes in the call log with what they said and who');
let fm = G(rena, 'grFirms').firms.find(f => f.id === id);
check(fm.said === 'chased' && fm.by === 'Rena' && fm.spoken > 0, 'firm carries last spoken, last said, who');
let hs = G(rena, 'grHistory', { id });
check(hs.ok && hs.history.length === 3 && hs.history[0].said === 'chased' && hs.history[2].what === 'Spoke', 'history, newest first');
check(!G({ Email: 'x@example.com', offers: ['Garrard Construction'] }, 'grHistory', { id }).ok, 'another rep can\'t read that history');
check(!G(fin, 'grNote', { id, how: 'Email', said: '' }).ok, 'a check-in needs what was said');
r = G(fin, 'grNote', { id, how: 'Email', said: 'sent portfolio, they said thanks', next: new Date(Date.now() + 14 * 864e5).toISOString() });
check(r.ok && r.firm.said === 'sent portfolio, they said thanks' && r.firm.by === 'Fin' && r.firm.due > Date.now() + 13 * 864e5, 'check-in by Fin: last said + next check-in date');
check(!G(rena, 'grAdmin').ok && !G(rena, 'grJob', { firmId: id, job: 'x' }).ok, 'reps can\'t see the pipeline or log jobs');
check(!G(fin, 'grJob', { firmId: id, job: 'x' }).ok, 'only Harvey logs jobs');
// staff stage change stamps intro for a firm with none
const g12 = 'G12';
r = G(fin, 'grSaveFirm', { id: g12, firm: { stage: 'Details sent', contact: 'Jo' } }); check(r.ok && r.firm.stage === 'Details sent' && r.firm.introBy === 'Fin', 'staff setting Details sent stamps intro');
check(R.length === 3, 'register row for that too');
check(G(fin, 'grHistory', { id: g12 }).history.some(h => h.what === 'Moved to Details sent'), 'stage moves go in the history');
check(!G(fin, 'grSaveFirm', { id: g12, firm: { stage: 'Banana' } }).ok, 'unknown stage refused');
// jobs
check(!G(harvey, 'grJob', { firmId: id, job: '' }).ok, 'job needs a description');
check(!G(harvey, 'grJob', { firmId: id, job: 'Void flat', value: 'lots' }).ok, 'value must be pounds');
r = G(harvey, 'grJob', { firmId: id, job: 'Void flat refurb', site: 'Hove', value: '£2,400' });
check(r.ok && r.job.id === 'J1' && r.job.value === 2400 && r.job.cut === 240 && r.job.stage === 'New job', 'job logged with value and Maystone 10%');
check(pushes.length === 2 && /new job/i.test(pushes[1][1]), 'alert on a new job');
check(P[Number(id.slice(1))][col('Stage')] === 'Working with us', 'firm moves to Working with us when it sends a job (31 Dec)');
r = G(harvey, 'grJob', { firmId: 'G9', job: 'Doors' }); check(r.ok && R.length === 4 && R[3][R[0].indexOf('What happened')].includes('before an intro'), 'job for a firm with no intro stamps one first');
r = G(harvey, 'grJobSave', { id: 'J1', stage: 'Won', value: '3000' });
check(r.ok && r.job.stage === 'Won' && r.job.cut === 300 && r.job.passed && r.job.won, 'Won: 10% follows the value, passed-to-Ryan date filled');
r = G(harvey, 'grJobSave', { id: 'J2', stage: 'Quoted', value: 800 }); check(r.ok && r.job.quoted, 'Quoted stamps its date');
r = G(fin, 'grAdmin');
check(r.ok && r.money.won === 3000 && r.money.cut === 300 && r.money.quoted === 800 && r.stages['Won'] === 1 && r.stages['To call'] >= 10, 'admin: stages and money add up');
check(r.register.length === 3 && r.reps[0].name === 'Rena' && r.reps[0].details >= 1 && r.firms.find(f => f.id === id).repName === 'Rena', 'admin: register and reps');
check(!G(harvey, 'grJobSave', { id: 'J1', stage: 'Nope' }).ok, 'unknown job stage refused');

// ---- 31 Dec: the new pipeline (reps never pick a stage; every outcome sets the next call) ----
{
  const fr = G(rena, 'grFirms').firms.filter(f => f.stage === 'To call'), a = fr[0].id, b = fr[1].id, c = fr[2].id, d = fr[3].id, e = fr[4].id;
  let x = G(rena, 'grLog', { id: a, outcome: 'Got a name' }); check(!x.ok, 'Got a name needs a name');
  x = G(rena, 'grLog', { id: a, outcome: 'Got a name', contact: 'Sarah Example', reception: 'Jade', when: new Date(Date.now() + 3 * 3600e3).toISOString() });
  check(x.ok && x.firm.stage2 === 'Right person' && x.firm.reception === 'Jade' && x.firm.contact === 'Sarah Example' && x.firm.since > 0, 'Got a name: Right person, reception + who to ask for saved');
  check(x.firm.due > Date.now() + 2 * 3600e3, 'Got a name: next call at the time they gave');
  x = G(rena, 'grLog', { id: a, outcome: 'Got the route', said: 'fill in our contractor form', contact: 'Sarah Example' }); check(!x.ok && /add a contractor/.test(x.error), 'Got the route needs the route');
  const pushes0 = pushes.length;
  x = G(rena, 'grLog', { id: a, outcome: 'Got the route', said: 'fill in our contractor form', route: 'Contractor form on their website, needs £5m PL', sends: 'Tom, maintenance' });
  check(x.ok && x.firm.stage2 === 'Route confirmed' && x.firm.intro && x.firm.route.startsWith('Contractor form') && x.firm.sends === 'Tom, maintenance', 'Got the route: Route confirmed, intro stamped, route saved');
  check(pushes.length === pushes0 + 1 && /pack/i.test(pushes[pushes.length - 1][1]), 'Harvey told to send Ryan\'s pack');
  x = G(rena, 'grLog', { id: a, outcome: 'No answer' }); check(x.ok && x.firm.stage2 === 'Route confirmed', 'a later no answer never moves a firm back');
  for (let i = 0; i < 5; i++) x = G(rena, 'grLog', { id: b, outcome: 'No answer' });
  check(x.ok && x.firm.stage2 === 'Parked' && /5 tries/.test(x.firm.parked) && x.firm.due > Date.now() + 60 * 864e5, '5 no answers: parked, back in about 2-3 months');
  x = G(rena, 'grLog', { id: c, outcome: 'Not now', said: 'contract up for review in March' }); check(!x.ok, 'Not now needs a date');
  x = G(rena, 'grLog', { id: c, outcome: 'Not now', said: 'contract up for review in March', when: new Date(Date.now() + 60 * 864e5).toISOString() });
  check(x.ok && x.firm.stage2 === 'Parked' && /^Not now/.test(x.firm.parked) && x.firm.due > Date.now(), 'Not now: parked with a date to come back');
  x = G(rena, 'grLog', { id: d, outcome: 'Don\'t call again' });
  check(x.ok && x.firm.dnc && x.firm.stage2 === 'Parked', 'Don\'t call again: marked and parked');
  check(!G(rena, 'grLog', { id: d, outcome: 'No answer' }).ok, 'nobody can log a call to a firm that asked not to be called');
  const jobs0 = (tabs['Garrard jobs'] || { g: [[]] }).g.length;
  x = G(rena, 'grLog', { id: e, outcome: 'Got a job', said: 'leaking flat roof at one of their blocks, wants a price', contact: 'Ali Example', site: 'Hove' });
  check(x.ok && x.job && x.job.stage === 'New job' && x.firm.intro && tabs['Garrard jobs'].g.length === jobs0 + 1, 'Got a job: intro stamped first, then a New job for Harvey');
  check(G(rena, 'grFirms').firms.length >= 5, 'rep still holds open firms');
  check(G(harvey, 'grSaveFirm', { id: a, firm: { stage: 'Pack in' } }).firm.stage2 === 'Pack in', 'Harvey moves a firm to Pack in');
  check(G(harvey, 'grSaveFirm', { id: c, firm: { next: '' } }).ok, 'Harvey can clear a next call');
}
console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
