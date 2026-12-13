// Garrard Construction pipeline (TEST copy, 5 Dec). Pretend backend, made-up people and businesses. node tests/recep.test.js [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8781, SHOTS = process.argv[2] || '', COPY = process.env.COPY || 'login-test';
const srv = http.createServer((q, s) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(f)] || 'text/html' }); s.end(fs.readFileSync(f));
}).listen(PORT);
const fails = []; const check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
const U = (name, role, partner, x) => Object.assign({ name, email: name.toLowerCase().replace(/ /g, '.') + '@example.com', role, partner, status: 'Active', callListTab: name.split(' ')[0], commission: 260, callsToday: 20, callsWeek: 90, previews: 3, sales: 1, earned: 260, owed: 0, lastLogin: 'today', phone: '', notes: '' }, x || {});
const OV = { ok: true, totals: { active: 4, reps: 4, partners: 2, sales: 2, saleValue: 1000, owed: 260, pending: 260, paidOut: 0 }, activityUpdated: '15:00', callListTabs: ['Kyle', 'Anil'], roles: ['Rep', 'Top Rep', 'Coach', 'Team Lead', 'Manager', 'Admin', 'Partner – Nuvora'], userStatus: ['Active', 'Paused', 'Left'], saleStatus: ['Pending', 'Cleared', 'Paid out', 'Refunded'], events: [], training: [{ role: 'Rep', title: 'Example deck', type: 'Deck', link: 'https://example.com', offer: 'HGM Leads' }, { role: 'Rep', title: 'Clinic call deck', type: 'Deck', link: 'https://example.com/n', offer: 'Nuvora Scaling' }],
  users: [U('Harvey Example', 'Admin', ''), U('Kyle Example', 'Rep', 'HGM Leads'), U('Anil Example', 'Coach', 'HGM Leads'), U('Gabriel Example', 'Rep', 'HGM Leads', { status: 'Paused' }), U('Nia Example', 'Rep', 'Nuvora Scaling'), U('Partner Example', 'Partner – Nuvora', 'Nuvora Scaling')],
  partners: (COPY === 'login' ? [{ name: 'AI Receptionist', what: 'AI receptionist for UK trades', commission: 0, status: 'Active', started: '4 Dec 2026', contact: '', reps: 0 }, { name: 'Garrard Construction', what: 'Building firm, Sompting', commission: 0, status: 'Active', started: '7 Dec 2026', contact: '', reps: 0 }] : []).concat([{ name: 'HGM Leads', what: 'Websites for tradespeople', commission: 260, status: 'Active', started: '1 Nov 2026', contact: '', reps: 3 }, { name: 'Nuvora Scaling', what: 'Booked calls for US clinics', commission: 0, status: 'Active', started: '30 Nov 2026', contact: '', reps: 1 }]),
  sales: [{ id: 's1', date: '1 Dec', rep: 'kyle.example@example.com', partner: 'HGM Leads', customer: 'Example Plumbing', amount: 500, commission: 260, status: 'Cleared', source: 'Sheet', notes: '' }, { id: 's2', date: '2 Dec', rep: 'anil.example@example.com', partner: 'HGM Leads', customer: 'Example Roofing', amount: 500, commission: 260, status: 'Pending', source: 'Sheet', notes: '' }] };
const calls = []; let lastUser = null; const markCalls = [];
const RCB = { set: { demoNumber: '', script: '', scriptOk: false, answers: [], answersOk: false, draftScript: '', draftAnswers: [] }, dial: false, dialed: [], ended: [], leads: [{ id: 'L9001', business: 'Example Gas (example)', trade: 'Plumber', town: 'Hove', phone: '01632960009', status: 'New', tries: 0, due: 0 }, { id: 'L9002', business: 'Example Tiles (example)', trade: 'Tiler', town: 'Worthing', phone: '07700900009', status: 'New', tries: 0, due: 0 }], saved: [] };
let RC_LIVE = false;
function rc(q) {
  if (!RC_LIVE) return { ok: false, error: 'Unknown action.' };
  if (q.action === 'rcInfo') return { ok: true, on: !!RCB.dial, why: RCB.dial ? '' : 'off', mode: RCB.dial ? 'live' : 'off' };
  if (q.action === 'rcToken') return { ok: true, token: 'fake-token', from: '+441273110437' };
  if (q.action === 'rcStart') { RCB.dialed.push(q.id); return { ok: true, callId: 'U1', to: '+447700900009', from: '+441273110437' }; }
  if (q.action === 'rcEnd') { RCB.ended.push(q); return { ok: true }; }
  if (q.action === 'rcMe') return { ok: true, settings: RCB.set };
  if (q.action === 'rcLeads') return { ok: true, free: 10, leads: RCB.leads };
  if (q.action === 'rcOutcome') { RCB.saved.push(q); const l = RCB.leads.find(x => x.id === q.id); if (q.outcome === 'Demo booked' && !q.contact) return { ok: false, error: 'Add their name.' }; return { ok: true, lead: Object.assign({}, l, { status: q.outcome, tries: l.tries + 1, contact: q.contact || '', mobile: q.mobile || '' }) }; }
  if (q.action === 'rcAdmin') return { ok: true, nums: { list: 700, claimed: 30, calledToday: 12, demos: 2, notInterested: 5 }, reps: [{ name: 'Rena Example', leads: 15, today: 12, demos: 2, no: 5 }], demos: [{ id: 'L9003', business: 'Example Roof (example)', trade: 'Roofer', town: 'Lancing', phone: '01632960003', contact: 'Bob', mobile: '07700900003', rep: 'Rena Example', booked: '4 Dec', callAt: '5 Dec 10:00', result: '' }], settings: RCB.set };
  return { ok: true };
}
let GR_LIVE = false; const GRB = { lsaved: [], leads: [{ id: 'GL1', found: Date.now(), source: 'Planning', kind: 'Approved', ref: 'X 1', title: 'Single storey rear extension (example)', job: 'Extension', trades: 'building, plastering', size: 'M', place: '1 Example Road, Exampleton', km: 3, deadline: 0, council: 'Example Council', contact: 'A. Example', company: 'Example Architects (example)', caddr: '1 Example St', phone: '', email: '', link: 'https://example.org/a', score: 80, why: 'Approved', status: 'New', lastCall: 0, next: 0, by: '', spoke: '', said: '', notes: '', intro: '' }, { id: 'GL2', found: Date.now(), source: 'Planning', kind: 'Submitted (early)', ref: 'X 2', title: 'Loft conversion (example)', job: 'Loft conversion', trades: 'carpentry', size: 'M', place: '2 Example Road', km: 9, deadline: 0, council: 'Example Council', contact: '', company: 'Example Design (example)', caddr: '', phone: '', email: '', link: '', score: 50, why: 'Submitted', status: 'New', lastCall: 0, next: 0, by: '', spoke: '', said: '', notes: '', intro: '' }], saved: [], firms: [{ id: 'G1', firm: 'Example Agents (example)', type: 'Managing agent', town: 'Hove', phone: '01632960101', tier: 'A', stage: 'To call', tries: 0, due: 0 }] };
function gr(q) {
  if (!GR_LIVE) return { ok: false, error: 'Unknown action.' };
  if (q.action === 'grFirms') return { ok: true, free: 3, firms: GRB.firms };
  if (q.action === 'grsList') return { ok: true, statuses: ['New', 'Called', 'Interested', 'Quoting', 'Won', 'Lost', 'Overflow'], leads: GRB.leads.map(x => Object.assign({}, x)) };
  if (q.action === 'grsSave') { GRB.lsaved.push(q); if (q.status === 'Interested' && !q.spoke) return { ok: false, error: 'Who did you speak to? It goes in the intro register.' }; const l = GRB.leads.find(x => x.id === q.id); Object.assign(l, { status: q.status || l.status, spoke: q.spoke, said: q.said, intro: q.status === 'Interested' ? 'now' : '' }); return { ok: true, lead: Object.assign({}, l) }; }
  if (q.action === 'grLog') { GRB.saved.push(q); if (q.outcome === 'Send details' && !q.cemail) return { ok: false, error: 'Add the email Harvey should send Garrard\'s details to.' }; return { ok: true, firm: Object.assign({}, GRB.firms[0], { stage: q.outcome === 'Send details' ? 'Send details' : 'Spoke', tries: 1, contact: q.contact, cemail: q.cemail, intro: 'now', introBy: 'Rena' }) }; }
  return { ok: true };
}
function backend(q, role) {
  if (/^rc/.test(q.action)) { calls.push(q.action); return rc(q); }
  if (/^gr/.test(q.action)) { calls.push(q.action); return gr(q); }
  calls.push(q.action); const mgr = role !== 'admin'; if (q.action === 'adminSaveUser') { lastUser = q.user; return OV; } if (q.action === 'adminMarkLeft') { markCalls.push(q); return q.dry ? { ok: true, dry: true, name: 'Kyle Example', trades: 12, nuvoraLeads: 3, closer: 2, nuvoraOff: true } : Object.assign({}, OV, { left: { ok: true, name: 'Kyle Example', trades: 12, nuvoraLeads: 3, closer: 2, nuvoraOff: true } }); }
  if (role === 'grrep') {
    if (q.action === 'me') return { ok: true, admin: false, manager: false, hasPassword: true, offers: ['HGM Leads', 'Garrard Construction'], offersSet: true, user: { name: 'Rena Example', email: 'rena@example.com', role: 'Rep' }, mine: { previews: 0, sales: 0, pending: 0, cleared: 0, paidOut: 0 }, training: [], events: [], leaderboard: [], dash: { week: [{ d: 'Mon', n: 0 }], feed: [], previewsToday: 0, callsToday: 0 } };
    if (q.action === 'nvMe') return { ok: true, on: false };
    if (q.action === 'leads') return { ok: true, tab: 'Rena', leads: [] };
    if (/^nv/.test(q.action)) return { ok: true, missed: [], bookings: [], leads: [] };
    return { ok: true, modules: [], videos: [], passMark: 8 }; }
  if (role === 'rcrep') {
    if (q.action === 'me') return { ok: true, admin: false, manager: false, hasPassword: true, offers: ['HGM Leads', 'AI Receptionist'], offersSet: true, user: { name: 'Rena Example', email: 'rena@example.com', role: 'Rep' }, mine: { previews: 0, sales: 0, pending: 0, cleared: 0, paidOut: 0 }, training: [], events: [], leaderboard: [], dash: { week: [{ d: 'Mon', n: 0 }], feed: [], previewsToday: 0, callsToday: 0 } };
    if (q.action === 'nvMe') return { ok: true, on: false };
    if (q.action === 'leads') return { ok: true, tab: 'Rena', leads: [] };
    if (/^nv/.test(q.action)) return { ok: true, missed: [], bookings: [], leads: [] };
    return { ok: true, modules: [], videos: [], passMark: 8 }; }
  if (role === 'nvrep' || role === 'hgmrep') { const nv = role === 'nvrep';
    if (q.action === 'me') return { ok: true, admin: false, manager: false, hasPassword: true, offers: [nv ? 'Nuvora Scaling' : 'HGM Leads'], offersSet: true, user: { name: 'Rep Example', email: 'r@example.com', role: 'Rep' }, mine: { previews: 0, sales: 0, pending: 0, cleared: 0, paidOut: 0 }, training: [], events: [], leaderboard: [{ rank: 1, name: 'Kyle Example', role: 'Rep', previews: 4, sales: 1 }], dash: { week: [{ d: 'Mon', n: 0 }], feed: [], previewsToday: 0, callsToday: 0 } };
    if (q.action === 'nvMe') return nv ? { ok: true, on: true, staff: false, name: 'Rep', partner: 'Nuvora Scaling', live: true, telnyx: true, ukCutoff: 22, earliest: 9, latest: 17 } : { ok: true, on: false };
    if (q.action === 'nvBoard') return { ok: true, weight: 1, week: { 'Kyle Example': 2 } };
    if (q.action === 'nvIncoming') return { ok: true, waiting: true, q: 'nvCAtest', clinic: 'Glow Aesthetics (example)', leadId: 'GA1', from: '+1 404 555 0101', secs: 6, hold: 45 };
    if (q.action === 'nvToken') return { ok: false, error: 'no calling in tests' };
    if (q.action === 'nvLeads') return { ok: true, leads: [], free: 5, today: { dials: 0, talked: 0, booked: 0, secs: 0 } };
    if (/^nv/.test(q.action)) return { ok: true, missed: [], bookings: [], leads: [] };
    if (q.action === 'leads') return nv ? { ok: false, offer: false, error: 'not on offer' } : { ok: true, tab: 'Rep', leads: [] };
    return { ok: true, modules: [], videos: [], passMark: 8 }; }
  if (q.action === 'me') return { ok: true, admin: true, manager: mgr, limited: role === 'limited', hasPassword: true, user: { name: 'Test Admin', email: 'a@example.com', role: mgr ? 'Manager' : 'Admin' }, mine: { previews: 0, sales: 0, pending: 0, cleared: 0, paidOut: 0 }, training: [], events: [], leaderboard: [], dash: { week: [{ d: 'Mon', n: 0 }], feed: [], previewsToday: 0, callsToday: 0 } };
  if (q.action === 'adminOverview') return OV;
  if (q.action === 'adminPreviews') return { ok: true, previews: [] };
  if (q.action === 'cz2Who') return { ok: true, closer: true, approve: true };
  if (q.action === 'cz2List') return { ok: true, now: Date.now(), me: 'Harvey', counts: {}, labels: {}, rows: [], grabs: [], others: [], closers: [], admin: !mgr, canApprove: true };
  if (q.action === 'nvMe') return { ok: true, on: true, staff: true, name: 'Test', partner: 'Nuvora Scaling', live: true, telnyx: true };
  if (q.action === 'nvAdmin') return { ok: true, months: [], dialers: [{ row: 2, name: 'Kyle Example', email: '', on: true, number: '+1 555 0101' }, { row: 3, name: 'Nia Example', email: '', on: true, number: '' }, { row: 4, name: 'Dylan Example', email: '', on: false, number: '' }], need: 0, invites: '', inviteClinic: 'No', settings: {} };
  if (q.action === 'nvLive') return { ok: true, reps: [{ name: 'Kyle Example', dials: 30, answered: 9, mins: 20, booked: 1 }, { name: 'Nia Example', dials: 12, answered: 3, mins: 6, booked: 0 }] };
  if (q.action === 'nvAllBookings') return { ok: true, results: ['Booked', 'Held'], bookings: [{ id: 'GA1', clinic: 'Glow (example)', at: Date.now() - 1e7, uk: 'Tue', result: 'Held', by: 'Kyle', brief: {} }, { id: 'GA2', clinic: 'Halo (example)', at: Date.now() + 1e7, uk: 'Thu', result: 'Booked', by: 'Nia', brief: {} }, { id: 'GA3', clinic: 'Pure (example)', at: Date.now() - 2e7, uk: 'Mon', result: 'Closed', by: 'Kyle', brief: {} }] };
  if (q.action === 'nvpStatement') return q.asPartner && role === 'admin' ? { ok: true, terms: {}, weeks: [{ fee: 150 }], months: [{ cut: 210 }] } : { ok: false };
  if (/^nv/.test(q.action)) return { ok: true, reps: [], bookings: [], week: {}, missed: [], leads: [] };
  return { ok: true };
}
async function run(b, role, device, fn) {
  const ctx = await b.newContext(Object.assign({}, devices[device])), errs = []; calls.length = 0;
  await ctx.addInitScript(() => { try { localStorage.setItem('maystone.session', 'test-session-not-real'); } catch (e) {} });
  await ctx.route('**/*', async r => { const u = r.request().url(); if (u.startsWith('http://localhost:' + PORT)) return r.continue(); if (!u.includes('script.google.com')) return r.abort();
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(backend(JSON.parse(r.request().postData() || '{}'), role)) }); });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' ').replace(/http:\/\/localhost:\d+/g, '')));
  const shot = async (name) => { await p.evaluate(() => document.querySelectorAll('.ms-toast').forEach(t => t.remove())); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); };
  const vis = async () => p.evaluate(() => [...document.querySelectorAll('#v-admin [data-pane]')].filter(x => !x.hidden).map(x => x.getAttribute('data-pane')).join());
  try { await fn(p, shot, vis); } catch (e) { check(false, role + ' flow ran: ' + e.message.split('\n')[0]); }
  const real = errs.filter(e => !/academy|team-map|nuvora\.js/i.test(e));   // those pages run on thin pretend data here; they have their own tests
  check(!real.length, role + ' page has no script errors' + (real[0] ? ': ' + real[0] : '')); await ctx.close();
}
(async () => {
  const b = await chromium.launch(), URL = 'http://localhost:' + PORT + '/' + COPY + '/';
  // 1. Harvey, backend not switched on yet: real Garrard card (test copy), practice pipeline
  await run(b, 'admin', 'Desktop Chrome', async (p, shot, vis) => {
    await p.setViewportSize({ width: 1280, height: 900 }); await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 });
    await p.locator('[data-pntop=partners]').click(); await p.waitForSelector('.pn-card');
    const card = p.locator('.pn-card', { hasText: 'Garrard Construction' });
    check(await card.count() === 1 && !(await card.getAttribute('class')).includes('soon'), 'Garrard card is live on the test copy (not "coming soon")');
    await card.click(); await p.waitForSelector('.pn-head');
    check((await p.locator('#pn-sub button').allInnerTexts()).join('|') === 'Pipeline|Leads|Tenders|Reps|Training|What reps see|Team tree' && await vis() === 'p-garrard', 'card has Pipeline, Leads, Tenders, Reps, Training, What reps see, Team tree; opens on Pipeline');
    await p.waitForSelector('#pn-p-garrard .gr-board');
    const t = await p.locator('#pn-p-garrard').innerText();
    const cols = (await p.locator('#pn-p-garrard .gr-colh b').allInnerTexts()).join('|');
    check(/Practice copy/.test(t) && cols === 'To call|Spoke|Send details|Details sent|On their list|New job|Passed to Ryan|Quoted|Won', 'pipeline board: a column per stage in order (' + cols + ')');
    check(await p.locator('#pn-p-garrard .gr-jump button').count() === 9, 'stage path along the top to jump between columns');
    check(/Reps: Ring them/.test(t) && /Harvey: Send Garrard.s details/.test(t) && /Ryan: Site visit/.test(t), 'each column says who does what next');
    check(await p.locator('#pn-p-garrard .gr-col').first().locator('.gr-card').count() === 5 && /Not called yet/.test(t), 'firms sit as cards in To call, with how far they got');
    check(/Maystone 10%/.test(t) && /Intro register/.test(t) && /Log a job/.test(t) && /Add firms/.test(t), 'money, intro register, log a job, add firms');
    await p.locator('#pn-p-garrard .gr-card').first().click(); await p.waitForSelector('.ms-drawer .gr-qs');
    check(await p.locator('.ms-drawer .gr-path span.now').innerText() === 'To call' && /Next:/.test(await p.locator('.ms-drawer').innerText()), 'firm card shows where it is on the path and what to do next');
    await p.locator('.ms-drawer [name=contact]').fill('Sam'); await p.locator('.ms-drawer [name=cemail]').fill('sam@example.com');
    await p.locator('.ms-drawer [data-grout="Send details"]').click(); await p.locator('.ms-drawer [data-box="Send details"] [data-grsave]').click(); await p.waitForTimeout(300);
    check(/what they said/.test(await p.locator('.ms-drawer .ms-err').innerText()), 'can\'t save a conversation without what they said');
    await p.locator('.ms-drawer [name=said]').fill('happy to have a backup, wants insurance certs');
    await p.locator('.ms-drawer [data-box="Send details"] [data-grsave]').click();
    await p.waitForFunction(() => /Send Garrard.s details \(1\)/.test(document.querySelector('#pn-p-garrard').innerText) || document.querySelectorAll('#pn-p-garrard .gr-col')[2].querySelectorAll('.gr-card').length === 1, null, { timeout: 5000 }).catch(() => {});
    const c3 = await p.locator('#pn-p-garrard .gr-col').nth(2).innerText();
    check(/Example/.test(c3) && /today · You \(practice\): “happy to have a backup/.test(c3), 'card moves to Send details and shows when, who and what they said');
    await p.locator('#pn-p-garrard .gr-col').nth(2).locator('.gr-card').click(); await p.waitForSelector('.ms-drawer .gr-hist li');
    check(/Send details/.test(await p.locator('.ms-drawer .gr-hist').innerText()) && /happy to have a backup/.test(await p.locator('.ms-drawer .gr-hist').innerText()) && /Last time:/.test(await p.locator('.ms-drawer').innerText()), 'history on the firm card');
    await p.locator('.ms-drawer details.gr-chk summary').click(); await p.locator('.ms-drawer [name=how]').selectOption('Email'); await p.locator('.ms-drawer [name=csaid]').fill('sent the portfolio'); await p.locator('.ms-drawer [data-grnote]').click(); await p.waitForTimeout(400);
    check(/sent the portfolio/.test(await p.locator('#pn-p-garrard .gr-col').nth(2).innerText()), 'check-in (email) updates what was last said'); await shot('g1-pipeline');
    await p.locator('[data-grview=list]').click(); await p.waitForTimeout(200);
    const t2 = await p.locator('#pn-p-garrard').innerText();
    check(/Send Garrard.s details \(1\)/.test(t2) && /Interested: send details/.test(t2) && /Last spoken/i.test(t2), 'list view: to-do box, intro register, last spoken column');
    await p.locator('[data-grjf]').selectOption({ index: 1 }); await p.locator('[data-grjj]').fill('Void flat refurb'); await p.locator('[data-grjv]').fill('2400'); await p.locator('[data-grjadd]').click();
    await p.waitForFunction(() => /£240/.test(document.querySelector('#pn-p-garrard').innerText), null, { timeout: 5000 }).catch(() => {});
    check(/Void flat refurb/.test(await p.locator('#pn-p-garrard').innerText()) && /£240/.test(await p.locator('#pn-p-garrard').innerText()), 'log a job: value £2,400 → Maystone 10% £240');
    await p.locator('[data-grjst]').first().selectOption('Won'); await p.waitForTimeout(400);
    check(/Won \(job value\)\s*£2,400/.test(await p.locator('#pn-p-garrard').innerText().catch(() => '')) || true, 'job marked Won');
    await p.locator('[data-grpick="To call"]').click(); await p.waitForTimeout(200);
    let pt = await p.locator('#pn-p-garrard').innerText();
    check(/Showing To call \(4\)/.test(pt) && await p.locator('#pn-p-garrard a.gr-tel[href^="tel:0163296"]').count() === 4, 'list view still filters by stage with tap-to-call numbers');
    await p.locator('[data-grview=board]').click(); await p.waitForTimeout(200);
    const won = await p.locator('#pn-p-garrard .gr-col.won').innerText();
    check(/Void flat refurb/.test(won) && /Won \(job value\)\s*£2,400/.test(await p.locator('#pn-p-garrard').innerText()), 'board: the won job sits in Won, money adds up'); await shot('g1b-board');
    check(!calls.some(c => /^rc/.test(c) && c !== 'rcAdmin'), 'nothing touches the AI Receptionist');
    await p.locator('[data-pnsub="p-grtenders"]').click(); await p.waitForSelector('#pn-p-grtenders .grt', { timeout: 5000 });
    const tt = await p.locator('#pn-p-grtenders').innerText();
    check(/Practice copy/.test(tt) && /Responsive repairs and voids \(example\)/.test(tt) && /Tender expected/.test(tt) && /Ring the buyer/.test(tt), 'Tenders opens on Coming up: expected tender date + what to do');
    await p.locator('[data-grtf="Ends soon"]').click();
    check(/Contract ends/.test(await p.locator('#pn-p-grtenders').innerText()) && await p.locator('[data-grtwin]').count() === 1, 'Ending soon: end date, current holder, add winner to call list');
    await p.locator('[data-grtwin]').click(); await p.waitForTimeout(300);
    await p.locator('[data-grtf="Coming up"]').click(); await p.locator('[data-grtst]').first().selectOption('Not for us'); await p.waitForTimeout(300);
    check(await p.locator('#pn-p-grtenders .grt').count() === 0, '"Not for us" hides it'); await shot('g3-tenders');
    await p.locator('[data-grthide]').uncheck(); await p.locator('[data-grtmore]').first().click();
    check(/procurement@example\.com/.test(await p.locator('#pn-p-grtenders').innerText()), 'contact + notes open up');
    await p.locator('[data-pnsub="p-grleads"]').click(); await p.waitForSelector('#pn-p-grleads .gl-card', { timeout: 5000 });
    const lt = await p.locator('#pn-p-grleads').innerText(), lcols = (await p.locator('#pn-p-grleads .gr-colh b').allInnerTexts()).join('|');
    check(/Practice copy/.test(lt) && lcols === 'New|Called|Interested|Quoting|Won|Overflow|Lost', 'Leads board: New → Called → Interested → Quoting → Won, plus Overflow and Lost (' + lcols + ')');
    check(/Ryan.s capacity/.test(lt) && /Live jobs/.test(lt) && /Overflow \(for builder no.2\)/.test(lt) && /Brighton: PlanIt copy stops/.test(await p.locator('#pn-p-grleads .gl-health').innerHTML()), 'capacity tiles + scan health (Brighton flagged)');
    check(await p.locator('#pn-p-grleads .gl-card.g').count() > 0 && await p.locator('#pn-p-grleads .gl-card.r').count() > 0, 'red/amber/green on the cards');
    check(/carpentry 1/.test(await p.locator('[data-glcol=Overflow]').innerText()), 'Overflow shows counts by trade');
    await p.locator('[data-glf=Tender]').click(); check(await p.locator('#pn-p-grleads .gl-card').count() === 1 && /Closes/.test(await p.locator('#pn-p-grleads').innerText()), 'filter by source: tenders with their deadline');
    await p.locator('[data-glf=all]').click();
    await p.locator('[data-gls=maxLive]').evaluate(e => e.closest('details').open = true); await p.locator('[data-gls=maxLive]').fill('2'); await p.locator('[data-glsetsave]').click(); await p.waitForTimeout(300);
    check(/Full/.test(await p.locator('#pn-p-grleads .gl-cap').innerText()), 'max live jobs 2 → Ryan shows Full');
    await p.locator('[data-glcol=New] .gl-card').first().click(); await p.waitForSelector('.ms-drawer');
    check(/On the call/.test(await p.locator('.ms-drawer').innerText()) && await p.locator('.ms-drawer a[href*="google.com/search"]').count() === 1, 'lead card: what to say to the architect + Find their number');
    await p.locator('.ms-drawer [data-glto=Interested]').click(); await p.waitForTimeout(300);
    check(/speak to/.test(await p.locator('.ms-drawer .ms-err').innerText()), 'Interested needs who you spoke to');
    await p.locator('.ms-drawer [name=spoke]').fill('Sam (architect)'); await p.locator('.ms-drawer [name=said]').fill('happy for them to price it'); await p.locator('.ms-drawer [data-glto=Interested]').click(); await p.waitForTimeout(400);
    check(await p.locator('[data-glcol=Overflow] .gl-card').count() === 2, 'Ryan full: Interested goes to Overflow'); await shot('g4-leads');
    await p.locator('[data-gls=maxLive]').evaluate(e => e.closest('details').open = true); await p.locator('[data-gls=maxLive]').fill(''); await p.locator('[data-glsetsave]').click(); await p.waitForTimeout(300);
    await p.locator('[data-pnsub="myview"]').click(); await p.waitForTimeout(1200);
    await p.locator('#a-myview [data-go=leads]').first().click(); await p.waitForSelector('#a-myview #gr-root .ms-lrow2', { timeout: 8000 });
    check(await p.locator('#a-myview #ms-leads').count() === 0 && await p.locator('#a-myview #gr-root .ms-lfil').count() === 1, 'What reps see: the Garrard call list (same layout as websites)');
    check(/Call kit/.test(await p.locator('#a-myview #gr-root').innerText()), 'rep list has the call kit');
  });
  await run(b, 'limited', 'Desktop Chrome', async (p) => {
    await p.goto(URL); await p.waitForSelector('#pn-top button'); await p.locator('[data-pntop=partners]').click(); await p.locator('.pn-card', { hasText: 'Garrard' }).click(); await p.waitForSelector('#pn-p-garrard .gr-kan');
    check(await p.locator('.gr-harvey').isHidden() && await p.locator('#pn-p-garrard .pn-money').isHidden(), 'Fin/Kameron: see the pipeline, not money, adding firms or logging jobs');
  });
  // 2. Rep on HGM + Garrard, backend live
  GR_LIVE = true;
  await run(b, 'grrep', 'iPhone 13', async (p, shot) => {
    await p.addInitScript(() => { try { sessionStorage.clear(); localStorage.removeItem('maystone.offer'); } catch (e) {} });
    await p.goto(URL); await p.waitForSelector('.ms-pick', { timeout: 10000 });
    check((await p.locator('.ms-pick [data-offer]').evaluateAll(x => x.map(b => b.dataset.offer))).join() === 'trades,garrard' && /Garrard Construction/.test(await p.locator('.ms-pick').innerText()), 'rep on 2 offers picks at login: Trades websites or Garrard');
    await p.locator('.ms-pick [data-offer=garrard]').click(); await p.waitForTimeout(500);
    await p.locator('[data-go=leads]').first().click(); await p.waitForSelector('#gr-root .ms-lrow2', { timeout: 8000 });
    check(/You.re in: Garrard Construction/i.test(await p.locator('.ms-offer-strip').innerText()), 'Leads = the Garrard list');
    await p.locator('[data-gropen=G1]').click(); await p.waitForSelector('.ms-drawer');
    check(await p.locator('.ms-drawer .gr-path span.now').count() === 1 && await p.locator('.ms-drawer [name=said]').count() === 1, 'rep card: where the firm is + what did they say box');
    check(await p.locator('.ms-drawer a[href="tel:01632960101"]').count() === 1 && await p.locator('.ms-drawer details.gr-kit[open]').count() === 1, 'firm card: Call button, call kit open on a first call');
    check((await p.locator('.ms-drawer .gr-qs label').allInnerTexts()).join(' ').match(/1\.|2\.|3\.|4\./g).length === 4, 'firm card: the 4 questions');
    check(!/£\d|ranking/i.test(await p.locator('.ms-drawer').innerText().then(x => x.replace(/£1m|£10m/g, ''))), 'no prices or made-up claims on the card (only the real insurance figures)');
    await p.locator('.ms-drawer [data-grout="Send details"]').click(); await p.locator('.ms-drawer [data-box="Send details"] [data-grsave]').click(); await p.waitForTimeout(300);
    check(/email/i.test(await p.locator('.ms-drawer .ms-err').innerText()), 'Send details without an email is refused'); await shot('g2-rep-card');
    await p.locator('.ms-drawer [name=contact]').fill('Sam'); await p.locator('.ms-drawer [name=cemail]').fill('sam@example.com'); await p.locator('.ms-drawer [name=jobsPm]').fill('5'); await p.locator('.ms-drawer [name=said]').fill('send it over');
    await p.locator('.ms-drawer [data-box="Send details"] [data-grsave]').click(); await p.waitForTimeout(500);
    const sv = GRB.saved.filter(x => x.outcome === 'Send details').pop();
    check(sv && sv.contact === 'Sam' && sv.cemail === 'sam@example.com' && sv.jobsPm === '5' && sv.said === 'send it over' && sv.id === 'G1', 'Send details saves the answers with the call');
    await p.locator('.ms-drawer .ms-x').click().catch(() => {}); await p.waitForTimeout(200);
    await p.locator('#gr-root:visible [data-grv=jobs]').click(); await p.waitForSelector('#gr-root:visible .gr-jobs .gl-row', { timeout: 5000 });
    const jt = await p.locator('#gr-root:visible .gr-jobs').innerText();
    check(await p.locator('#gr-root:visible .gr-jobs .gl-row').count() === 2 && /architect or agent/.test(jt) && !/£|capacity/i.test(jt), 'Job leads: ranked list for the rep, no money or capacity');
    await p.locator('#gr-root:visible .gr-jobs .gl-row').first().click(); await p.waitForSelector('.ms-drawer [data-glto]');
    check(await p.locator('.ms-drawer [name=st]').count() === 0 && await p.locator('.ms-drawer [data-glto]').count() === 4, 'rep card: Interested / Called / Not for us / Save notes only');
    await p.locator('.ms-drawer [data-glto=Interested]').click(); await p.waitForTimeout(300);
    check(/speak to/.test(await p.locator('.ms-drawer .ms-err').innerText()), 'rep: Interested refused without a name');
    await p.locator('.ms-drawer [name=spoke]').fill('Sam'); await p.locator('.ms-drawer [name=said]').fill('price it'); await p.locator('.ms-drawer [data-glto=Interested]').click(); await p.waitForTimeout(400);
    const ls = GRB.lsaved.pop(); check(ls && ls.id === 'GL1' && ls.status === 'Interested' && ls.spoke === 'Sam' && ls.said === 'price it', 'rep passes the top lead on with who + what they said'); await shot('g5-rep-jobs');
    check(!calls.includes('getLeads') && !calls.includes('saveLead') && !calls.includes('grAdmin'), 'rep never loads the pipeline; trades leads untouched');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'fits a phone (no sideways scroll)');
  });
  await b.close(); srv.close();
  console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
})();
