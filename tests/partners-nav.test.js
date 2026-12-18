// Admin view organised around partners (TEST copy). Pretend backend, made-up people. node tests/partners-nav.test.js [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8776, SHOTS = process.argv[2] || '', COPY = process.env.COPY || 'login-test';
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
  partners: [{ name: 'HGM Leads', what: 'Websites for tradespeople', commission: 260, status: 'Active', started: '1 Nov 2026', contact: '', reps: 3 }, { name: 'Nuvora Scaling', what: 'Booked calls for US clinics', commission: 0, status: 'Active', started: '30 Nov 2026', contact: '', reps: 1 }],
  sales: [{ id: 's1', date: '1 Dec', rep: 'kyle.example@example.com', partner: 'HGM Leads', customer: 'Example Plumbing', amount: 500, commission: 260, status: 'Cleared', source: 'Sheet', notes: '' }, { id: 's2', date: '2 Dec', rep: 'anil.example@example.com', partner: 'HGM Leads', customer: 'Example Roofing', amount: 500, commission: 260, status: 'Pending', source: 'Sheet', notes: '' }] };
const calls = []; let lastUser = null; const markCalls = [];
function backend(q, role) {
  calls.push(q.action); const mgr = role !== 'admin'; if (q.action === 'adminSaveUser') { lastUser = q.user; return OV; } if (q.action === 'adminMarkLeft') { markCalls.push(q); return q.dry ? { ok: true, dry: true, name: 'Kyle Example', trades: 12, nuvoraLeads: 3, closer: 2, nuvoraOff: true } : Object.assign({}, OV, { left: { ok: true, name: 'Kyle Example', trades: 12, nuvoraLeads: 3, closer: 2, nuvoraOff: true } }); }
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
  const real = errs.filter(e => !/academy|team-map|nuvora\.js/i.test(e));   // those pages run on thin pretend data here; they have their own tests check(!real.length, role + ' page has no script errors' + (real[0] ? ': ' + real[0] : '')); await ctx.close();
}
(async () => {
  const b = await chromium.launch(), URL = 'http://localhost:' + PORT + '/' + COPY + '/';
  await run(b, 'admin', 'Desktop Chrome', async (p, shot, vis) => {
    await p.setViewportSize({ width: 1280, height: 900 }); await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 });
    check((await p.locator('#pn-top button').allInnerTexts()).join('|') === 'Overview|Pipeline|Partners|Team|Academy', 'main tabs are Overview · Pipeline · Partners · Team · Academy');
    check(await p.locator('#tabs').isHidden(), 'the old row of 12 tabs is gone');
    check(await vis() === 'overview', 'opens on the whole-business Overview'); await shot('1-overview');
    await p.locator('[data-pntop=partners]').click(); await p.waitForSelector('.pn-card');
    const cards = await p.locator('.pn-card:not(.pn-find) h3').allInnerTexts();   // the Harvey-only Partner finder card sits above the partners (test copy, 18 Dec)
    if (COPY === 'login-test') check(await p.locator('.pn-find').count() === 1, 'Harvey sees the Partner finder card above the partners');
    check(cards.join('|') === 'HGM Leads|Nuvora Scaling|Garrard Construction' + (COPY === 'login-test' ? '|AI Receptionist' : ''), 'Partners shows a card each: HGM Leads, Nuvora Scaling, Garrard Construction' + (COPY === 'login-test' ? ' (+ AI Receptionist test card)' : '')); await shot('2-partners');
    await p.locator('.pn-card', { hasText: 'HGM Leads' }).click(); await p.waitForSelector('.pn-head');
    check((await p.locator('#pn-sub button').allInnerTexts()).join('|') === 'Closer|Previews|Sales|Reps|Training|What reps see|Team tree', 'HGM Leads has Closer, Previews, Sales, Reps, Training, What reps see, Team tree');
    check(await vis() === 'closer', 'HGM Leads opens on the Closer');
    const hd = await p.locator('.pn-head').innerText();
    check(/Active reps\s*2/i.test(hd) && /Calls today\s*60/i.test(hd) && /Previews booked\s*9/i.test(hd) && /Sales\s*2/i.test(hd) && /Owed to reps\s*£260/i.test(hd), 'HGM numbers at the top: reps, calls, previews, sales, owed');
    check(/Rep pay\s*£260 per sale/i.test(hd) && /Agreement signed/i.test(hd), 'HGM deal terms shown to Harvey'); await shot('3-hgm-closer');
    await p.locator('[data-pnsub="training"]').click(); await p.waitForTimeout(300);
    { const tt = await p.locator('#a-training').innerText(); check(/Example deck/.test(tt) && !/Clinic call deck/.test(tt), 'HGM › Training shows only HGM training'); }
    for (const [k, pane] of [['previews', 'previews'], ['sales', 'sales'], ['training', 'training'], ['myview', 'myview'], ['p-reps', 'p-reps'], ['p-tree', 'p-tree']]) { await p.locator('[data-pnsub="' + k + '"]').click(); await p.waitForTimeout(250); check(await vis() === pane, 'HGM › ' + k + ' shows its own page only'); }
    await p.locator('[data-pnsub="p-reps"]').click(); await p.waitForTimeout(200);
    const rt = await p.locator('#pn-p-reps').innerText();
    check(/Kyle Example/.test(rt) && /Gabriel Example/.test(rt) && !/Nia Example|Partner Example|Harvey Example/.test(rt), 'HGM › Reps lists only HGM reps'); await shot('4-hgm-reps');
    await p.locator('[data-pnback]').click(); await p.locator('.pn-card', { hasText: 'Nuvora Scaling' }).click(); await p.waitForSelector('.pn-head');
    check((await p.locator('#pn-sub button').allInnerTexts()).join('|') === 'Dialler & bookings|Reps|Training|What reps see|Team tree' && await vis() === 'nuvora', 'Nuvora has Dialler & bookings, Reps, Training, What reps see, Team tree and opens on the dialler admin');
    await p.waitForFunction(() => /Reps switched on/.test(document.querySelector('.pn-head').innerText), null, { timeout: 8000 });
    const nh = await p.locator('.pn-head').innerText();
    check(/Reps switched on\s*2/i.test(nh) && /Dials today\s*42/i.test(nh) && /Calls booked\s*3/i.test(nh) && /Held\s*2/i.test(nh) && /Closed\s*1/i.test(nh) && /£360/.test(nh), 'Nuvora numbers at the top: reps on, dials, booked, held, closed, owed'); await shot('5-nuvora');
    await p.locator('[data-pnsub="training"]').click(); await p.waitForTimeout(300);
    { const tt = await p.locator('#a-training').innerText(); check(/Clinic call deck/.test(tt) && !/Example deck/.test(tt), 'Nuvora › Training shows only Nuvora training'); }
    await p.locator('[data-pnsub="p-reps"]').click(); await p.waitForFunction(() => /Kyle Example/.test(document.querySelector('#pn-p-reps').innerText));
    check(!/Dylan Example/.test(await p.locator('#pn-p-reps').innerText()), 'Nuvora › Reps lists only reps switched on');
    await p.locator('[data-pnsub="myview"]').click(); await p.waitForTimeout(1200);
    check(await vis() === 'myview' && await p.locator('#a-myview .ms-pick').count() === 0 && await p.locator('#a-myview [data-offer]').count() === 0, 'Nuvora › What reps see opens the rep view with no offer switch');
    await p.locator('#a-myview [data-go=leads]').first().click(); await p.waitForTimeout(1200);
    check(await p.locator('#a-myview #nv-root').count() === 1 && await p.locator('#a-myview #ms-leads').count() === 0, 'Nuvora › What reps see shows the Nuvora dialler, not trades leads');
    await p.locator('[data-pnback]').click(); await p.locator('.pn-card', { hasText: 'Garrard' }).click(); await p.waitForTimeout(300);
    if (COPY === 'login') check(await vis() === 'p-soon' && /Coming soon/.test(await p.locator('#pn-p-soon').innerText()) && await p.locator('#pn-sub').isHidden(), 'Garrard Construction is an empty "coming soon" page');
    else check(await vis() === 'p-garrard' && await p.locator('#pn-sub').isVisible(), 'test copy: Garrard Construction opens its pipeline (tests/garrard.test.js covers it)'); await shot('6-garrard');
    await p.locator('[data-pntop=team]').click(); await p.waitForTimeout(200);
    check((await p.locator('#pn-sub button').allInnerTexts()).join('|') === 'Logins|Team map|Group calls' && await vis() === 'team', 'Team has Logins, Team map, Group calls');
    { const sec = await p.locator('#a-users .u-sec').allInnerTexts(); check(sec.length === 2 && /Active team \(6\)/.test(sec[0]) && /Left \(0\)/.test(sec[1]), 'Logins: two sections, Active team and Left'); check(await p.locator('#a-users .u-total').count() === 1, 'Logins: a total row for the active team'); }
    await p.locator('[data-markleft="kyle.example@example.com"]').click(); await p.waitForSelector('#a-users .u-confirm');
    check(/12 trades leads, 3 Nuvora leads and 2 closer leads go back to the pool, switched off Nuvora/.test(await p.locator('#a-users .u-confirm').innerText()) && markCalls.length === 1 && markCalls[0].dry === true, 'Mark as left: first tap only shows what will happen');
    await p.locator('[data-markleft-go]').click(); await p.waitForTimeout(500);
    check(markCalls.length === 2 && !markCalls[1].dry && markCalls[1].email === 'kyle.example@example.com', 'Mark as left: second tap does it, for the right person');
    check(await p.locator('[data-markleft="harvey.example@example.com"]').count() === 0, 'Mark as left: never offered on the admin login');
    await p.locator('[data-pnsub=events]').click(); await p.waitForTimeout(200); check(await vis() === 'events', 'Team › Group calls opens');
    await p.locator('[data-pnsub=teammap]').click(); await p.waitForTimeout(200); check(await vis() === 'teammap', 'Team › Team map opens (whole tree)'); await shot('7-team');
    await p.locator('[data-pntop=academy]').click(); await p.waitForTimeout(200); check(await vis() === 'academy', 'Academy opens');
    await p.locator('[data-pntop=partners]').click(); await p.locator('[data-pnedit]').click(); await p.waitForTimeout(200); check(await vis() === 'partners' && await p.locator('#d-partner').isVisible(), 'Harvey can still add or edit partner details');
  });
  await run(b, 'admin', 'iPhone 13', async (p, shot) => { await p.goto(URL + '#closer'); await p.waitForSelector('.pn-head', { timeout: 10000 });
    check(/HGM Leads/.test(await p.locator('.pn-head h2').innerText()) && await p.locator('[data-pnsub=closer].on').count() === 1, 'the /login/#closer shortcut lands inside HGM Leads › Closer');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'fits a phone (no sideways scroll)'); await shot('8-phone-closer'); });
  await run(b, 'limited', 'Desktop Chrome', async (p) => { await p.goto(URL); await p.waitForSelector('#pn-top button'); await p.locator('[data-pntop=partners]').click(); await p.waitForSelector('.pn-card');
    check(await p.locator('[data-pnedit]').isHidden(), 'Kameron/Fin: no "edit partner details"');
    await p.locator('.pn-card', { hasText: 'HGM Leads' }).click(); await p.waitForSelector('.pn-head');
    check(await p.locator('.pn-terms').isHidden() && await p.locator('.pn-money').first().isHidden(), 'Kameron/Fin: deal terms and money owed hidden');
    check(await p.evaluate(() => document.body.classList.contains('lim')) && await p.locator('#lim-note').isVisible(), 'Kameron: view-only lock-down still on');
    await p.locator('[data-pnback]').click(); await p.locator('.pn-card', { hasText: 'Nuvora' }).click(); await p.waitForFunction(() => /Reps switched on/.test(document.querySelector('.pn-head').innerText));
    check(!/owes/i.test(await p.locator('.pn-head').innerText()) && !calls.includes('nvpStatement'), 'Kameron/Fin: Nuvora money never asked for'); });
  await run(b, 'nvrep', 'iPhone 13', async (p) => { await p.goto(URL); await p.waitForTimeout(3000);
    check(await p.locator('.ms-pick').count() === 0 && await p.locator('[data-go=leads]').count() > 0, 'rep on Nuvora only: straight in, no picker');
    await p.locator('[data-go=leads]').first().click(); await p.waitForTimeout(1200);
    check(await p.locator('#nv-root').count() === 1 && await p.locator('#ms-leads').count() === 0 && await p.locator('[data-offer]').count() === 0, 'rep on Nuvora only: Leads is the Nuvora dialler, no trades list, no switch');
    check(!calls.includes('leads') && !calls.includes('cz2Who') && !calls.includes('getLeads'), 'rep on Nuvora only: the page never asks for trades leads or the closer');
    await p.locator('[data-go=board]').first().click(); await p.waitForTimeout(600);
    check(await p.locator('[data-bf=trades]').count() === 0, 'rep on Nuvora only: no HGM Leads leaderboard'); });
  await run(b, 'nvrep', 'iPhone 13', async (p, shot) => { await p.goto(URL + '#nvcall'); await p.waitForSelector('#nv-pushcall [data-pc=yes]', { timeout: 15000 }).catch(() => {});
    const t = await p.locator('#nv-pushcall').innerText().catch(() => '');
    check(/Glow Aesthetics/.test(t) && /Answer/.test(t) && /about 39s left/.test(t), 'tapping the call push opens a full-screen Answer for the waiting clinic');
    check(calls.includes('nvIncoming') && !/#nvcall/.test(p.url()), 'it asks the dialler who is waiting, then clears #nvcall from the address'); await shot('9-answer-from-push');
    await p.locator('[data-pc=yes]').click(); await p.waitForTimeout(1500);
    check(/Couldn.t connect|Connecting/.test(await p.locator('#nv-pushcall').innerText()), 'Answer tries to join the call (no real calling in tests)'); });
  await run(b, 'hgmrep', 'iPhone 13', async (p) => { await p.goto(URL); await p.waitForTimeout(3000);
    check(await p.locator('.ms-pick').count() === 0, 'rep on HGM Leads only: straight in, no picker');
    await p.locator('[data-go=leads]').first().click(); await p.waitForTimeout(1200);
    check(await p.locator('#nv-root').count() === 0 && await p.locator('[data-offer]').count() === 0 && calls.includes('leads'), 'rep on HGM Leads only: trades leads, nothing from Nuvora'); });
  await run(b, 'admin', 'Desktop Chrome', async (p) => { await p.setViewportSize({ width: 1280, height: 900 }); await p.goto(URL); await p.waitForSelector('#pn-top button'); await p.locator('[data-pntop=team]').click(); await p.waitForTimeout(500);
    await p.locator('[data-edit="nia.example@example.com"]').click(); await p.waitForTimeout(300);
    check((await p.locator('#u-offers input:checked').evaluateAll(x => x.map(i => i.value))).join() === 'Nuvora Scaling' && await p.locator('#u-offers input:not([disabled])').count() === 2, 'login form: tick boxes for each partner, showing the rep\'s offers');
    await p.locator('#u-offers input[value="HGM Leads"]').check(); const before = calls.length; await p.locator('#u-save').click(); await p.waitForTimeout(600);
    check(calls.slice(before).includes('adminSaveUser') && lastUser && lastUser.offers.join() === 'HGM Leads,Nuvora Scaling', 'login form: saving sends the list of offers'); });
  await b.close(); srv.close();
  console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
})();
