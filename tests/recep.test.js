// AI Receptionist offer (TEST copy, 4 Dec). Pretend backend, made-up people and businesses. node tests/recep.test.js [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8779, SHOTS = process.argv[2] || '', COPY = process.env.COPY || 'login-test';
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
  partners: (COPY === 'login' ? [{ name: 'AI Receptionist', what: 'AI receptionist for UK trades', commission: 0, status: 'Active', started: '4 Dec 2026', contact: '', reps: 0 }] : []).concat([{ name: 'HGM Leads', what: 'Websites for tradespeople', commission: 260, status: 'Active', started: '1 Nov 2026', contact: '', reps: 3 }, { name: 'Nuvora Scaling', what: 'Booked calls for US clinics', commission: 0, status: 'Active', started: '30 Nov 2026', contact: '', reps: 1 }]),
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
function backend(q, role) {
  if (/^rc/.test(q.action)) { calls.push(q.action); return rc(q); }
  calls.push(q.action); const mgr = role !== 'admin'; if (q.action === 'adminSaveUser') { lastUser = q.user; return OV; } if (q.action === 'adminMarkLeft') { markCalls.push(q); return q.dry ? { ok: true, dry: true, name: 'Kyle Example', trades: 12, nuvoraLeads: 3, closer: 2, nuvoraOff: true } : Object.assign({}, OV, { left: { ok: true, name: 'Kyle Example', trades: 12, nuvoraLeads: 3, closer: 2, nuvoraOff: true } }); }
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
  // 1. Harvey, backend not switched on yet: test card, practice copy, drafts hidden from reps
  await run(b, 'admin', 'Desktop Chrome', async (p, shot, vis) => {
    await p.setViewportSize({ width: 1280, height: 900 }); await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 });
    await p.locator('[data-pntop=partners]').click(); await p.waitForSelector('.pn-card');
    check(await p.locator('.pn-card', { hasText: 'AI Receptionist' }).count() === 1, 'Partners has an AI Receptionist card');
    await p.locator('.pn-card', { hasText: 'AI Receptionist' }).click(); await p.waitForSelector('.pn-head');
    check((await p.locator('#pn-sub button').allInnerTexts()).join('|') === 'Demos booked|Reps|Training|What reps see|Team tree' && await vis() === 'p-recep', 'card has Demos booked, Reps, Training, What reps see, Team tree; opens on Demos booked');
    await p.waitForSelector('#pn-p-recep .rc-prac');
    const t = await p.locator('#pn-p-recep').innerText();
    check(/Practice copy/.test(t) && /DRAFT · reps see nothing/.test(t), 'backend off: practice copy, script + answers marked DRAFT');
    check(await p.locator('[data-rcscript]').inputValue().then(v => /from Maystone/.test(v) && !/£|\d+%/.test(v)), 'draft script pre-filled for Harvey, no prices or stats');
    check(/Rep pay\s*Not recorded yet/.test(await p.locator('.pn-head').innerText()), 'deal terms block shown to Harvey (nothing invented)');
    await p.locator('[data-rcnum]').fill('0333 015 9114'); await p.locator('[data-rcsavenum]').click(); await p.waitForTimeout(200);
    check(/David Blundell/.test(await p.locator('[data-rcamsg]').innerText()), 'David Blundell\'s line is refused as the demo number'); await shot('r1-admin-practice');
    await p.locator('[data-pnsub="myview"]').click(); await p.waitForTimeout(1200);
    await p.locator('#a-myview [data-go=leads]').first().click(); await p.waitForSelector('#a-myview #rc-root .ms-lrow2', { timeout: 8000 });
    const mv = await p.locator('#a-myview #rc-root').innerText();
    check(await p.locator('#a-myview #ms-leads').count() === 0 && await p.locator('#a-myview #nv-root').count() === 0, 'What reps see shows the AI Receptionist list, not trades or Nuvora');
    check(await p.locator('#a-myview #rc-root .ms-lstats').count() === 1 && await p.locator('#a-myview #rc-root .ms-lfil').count() === 1 && await p.locator('#a-myview #rc-root .ms-lhead').count() === 1, 'same layout as the websites Leads page: stats, filters, table');
    check(/Example Plumbing \(example\)/.test(mv) && /Demo number[\s\S]*Not set yet/i.test(mv), 'rep view (practice): example leads, demo number not set yet');
    await p.locator('#a-myview [data-rcopen]').first().click(); await p.waitForSelector('.ms-drawer .ms-qa');
    const cd = await p.locator('.ms-drawer').innerText();
    check(/Script coming soon/.test(cd) && /Objection answers coming soon/.test(cd), 'lead card (side drawer like websites): What to say + objections EMPTY until Harvey OKs them');
    check((await p.locator('.ms-drawer [data-rcout]').allInnerTexts()).join('|') === '✓ Demo booked|No answer|Not interested|Call back later', 'lead card: the 4 outcomes as quick buttons');
    await p.locator('.ms-drawer [data-rcout="Demo booked"]').click();
    check(/No demo number yet/.test(await p.locator('.ms-drawer [data-box="Demo booked"]').innerText()), 'Demo booked is blocked while there is no demo number'); await shot('r2-rep-card-practice');
    await p.locator('.ms-drawer [data-rcout="Not interested"]').click(); await p.locator('.ms-drawer [data-rcwhy]').first().click(); await p.waitForTimeout(300);
    check(await p.locator('.ms-drawer').count() === 0 && /Not interested\s*1/i.test(await p.locator('#a-myview .ms-lfil').innerText()), 'practice: tapping a reason saves Not interested straight away');
  });
  // 2. Harvey, backend live: numbers, demos list, settings OK flow
  RC_LIVE = true;
  await run(b, 'admin', 'Desktop Chrome', async (p, shot) => {
    await p.setViewportSize({ width: 1280, height: 900 }); await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 });
    await p.locator('[data-pntop=partners]').click(); await p.locator('.pn-card', { hasText: 'AI Receptionist' }).click();
    await p.waitForFunction(() => /Demos booked\s*2/.test(document.querySelector('.pn-head').innerText), null, { timeout: 8000 }).catch(() => {});
    const hd = await p.locator('.pn-head').innerText();
    check(/On the list\s*700/.test(hd) && /Called today\s*12/.test(hd) && /Demos booked\s*2/.test(hd), 'numbers at the top: on the list, called today, demos');
    const t = await p.locator('#pn-p-recep').innerText();
    check(!/Practice copy/.test(t) && /Example Roof/.test(t) && /Bob/.test(t) && /Rena Example/.test(t), 'Demos booked lists who to ring, when, and who booked it');
    await p.locator('[data-rcokscript="1"]').click(); await p.waitForTimeout(400);
    check(calls.includes('rcSaveSettings'), 'OK this wording saves to the backend'); await shot('r3-admin-live');
  });
  await run(b, 'limited', 'Desktop Chrome', async (p) => {
    await p.goto(URL); await p.waitForSelector('#pn-top button'); await p.locator('[data-pntop=partners]').click(); await p.locator('.pn-card', { hasText: 'AI Receptionist' }).click(); await p.waitForSelector('#pn-p-recep h3');
    check(await p.locator('.rc-harvey').isHidden() && await p.locator('.pn-terms').isHidden(), 'Fin/Kameron: see demos, not the set-up or deal terms');
  });
  // 3. Rep on HGM + AI Receptionist, backend live, demo number set
  RCB.set.demoNumber = '01632960999'; RCB.set.scriptOk = true; RCB.set.script = 'Example script'; RCB.set.answersOk = true; RCB.set.answers = [['Too busy', 'busy', 'Example answer', 'Example tip']];
  await run(b, 'rcrep', 'iPhone 13', async (p, shot) => {
    await p.addInitScript(() => { try { sessionStorage.clear(); localStorage.removeItem('maystone.offer'); } catch (e) {} });
    await p.goto(URL); await p.waitForSelector('.ms-pick', { timeout: 10000 });
    check((await p.locator('.ms-pick [data-offer]').evaluateAll(x => x.map(b => b.dataset.offer))).join() === 'trades,recep', 'rep on 2 offers picks at login: Trades websites or AI Receptionist'); await shot('r4-picker');
    await p.locator('.ms-pick [data-offer=recep]').click(); await p.waitForTimeout(500);
    await p.locator('[data-go=leads]').first().click(); await p.waitForSelector('#rc-root .ms-lrow2', { timeout: 8000 });
    check(/You.re in: AI Receptionist/i.test(await p.locator('.ms-offer-strip').innerText()) && /01632 960999/.test(await p.locator('#rc-root .rc-demo').innerText()), 'Leads = AI Receptionist list, demo number from the setting');
    await p.locator('[data-rcopen=L9002]').click(); await p.waitForSelector('.ms-drawer');
    check(await p.locator('.ms-drawer a[href="tel:07700900009"]').count() === 1 && /Example script/.test(await p.locator('.ms-drawer .rc-say').last().innerText()), 'lead card: Call button + OK\'d script');
    await p.locator('.ms-drawer details.ob summary').click(); await p.locator('.ms-drawer details.ob input').fill('busy'); await p.waitForTimeout(200);
    check(/Example answer/.test(await p.locator('.ms-drawer .ob-out').innerText()), 'objection search box finds the OK\'d answer');
    check(await p.locator('.ms-drawer [data-rcdialbox] button, .ms-drawer .ms-dact button').count() === 0, 'calling from the laptop hidden while it is switched off');
    await p.locator('.ms-drawer [data-rcout="Demo booked"]').click();
    check(await p.locator('.ms-drawer [name=mobile]').inputValue() === '07700900009' && /01632 960999/.test(await p.locator('.ms-drawer .rc-give').innerText()), 'Demo booked: shows the number to give, pre-fills their mobile'); await shot('r5-demo-booked');
    await p.locator('.ms-drawer [name=contact]').fill('Tom'); await p.locator('.ms-drawer [data-box="Demo booked"] [data-rcsave]').click(); await p.waitForTimeout(500);
    const sv = RCB.saved.find(x => x.outcome === 'Demo booked');
    check(sv && sv.id === 'L9002' && sv.contact === 'Tom' && sv.mobile === '07700900009', 'Demo booked saves name + number for Harvey/Fin');
    check(!calls.includes('getLeads') && !calls.includes('saveLead'), 'nothing touches the trades leads');
    // laptop calling switched on (pretend Twilio)
    RCB.dial = true;
    await p.evaluate(() => { window.__tx = null; window.Twilio = { Device: function () { return { connect: () => { const h = {}; const tx = { on: (e, f) => { (h[e] = h[e] || []).push(f); }, fire: e => (h[e] || []).forEach(f => f()), disconnect: () => tx.fire('disconnect') }; window.__tx = tx; return Promise.resolve(tx); }, destroy() {} }; } }; window.MSRecep._dial.info = null; });
    await p.locator('[data-rcopen=L9001]').click(); await p.waitForSelector('.ms-drawer');
    await p.waitForSelector('.ms-drawer .ms-dact button', { timeout: 5000 }).catch(() => {});
    check(/Call from laptop/.test(await p.locator('.ms-drawer .ms-dact').innerText()) && /Use my phone/.test(await p.locator('.ms-drawer .ms-dact').innerText()), 'switched on: "Call from laptop" + "Use my phone"');
    await p.locator('.ms-drawer .ms-dact button').click(); await p.waitForFunction(() => window.__tx, null, { timeout: 5000 });
    await p.evaluate(() => window.__tx.fire('accept')); await p.waitForTimeout(1200);
    check(/Connected/.test(await p.locator('.ms-drawer .rc-call').innerText()) && RCB.dialed.includes('L9001'), 'call connects, timer runs, logged against the lead');
    await p.locator('.ms-drawer .ms-x').click(); check(await p.locator('.ms-drawer').count() === 1, "can't close the lead card mid-call");
    await p.locator('.ms-drawer [data-rchang]').click(); await p.waitForTimeout(400);
    check(/Call ended/.test(await p.locator('.ms-drawer [data-rcdialbox]').innerText()) && RCB.ended.length === 1 && RCB.ended[0].callId === 'U1', 'hang up ends the call and saves its length'); await shot('r6-laptop-call');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'fits a phone (no sideways scroll)');
  });
  await b.close(); srv.close();
  console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
})();
