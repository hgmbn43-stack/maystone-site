// Pipeline tab (18 Dec). Pretend backend, made-up people. node tests/pipeline.test.js [screenshot folder]; COPY=login for the live copy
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
  partners: [{ name: 'HGM Leads', what: 'Websites for tradespeople', commission: 260, status: 'Active', started: '1 Nov 2026', contact: '', reps: 3 }, { name: 'Nuvora Scaling', what: 'Booked calls for US clinics', commission: 0, status: 'Active', started: '30 Nov 2026', contact: '', reps: 1 }],
  sales: [{ id: 's1', date: '1 Dec', rep: 'kyle.example@example.com', partner: 'HGM Leads', customer: 'Example Plumbing', amount: 500, commission: 260, status: 'Cleared', source: 'Sheet', notes: '' }, { id: 's2', date: '2 Dec', rep: 'anil.example@example.com', partner: 'HGM Leads', customer: 'Example Roofing', amount: 500, commission: 260, status: 'Pending', source: 'Sheet', notes: '' }] };
const calls = []; let lastUser = null; const markCalls = [];
function backend(q, role) {
  if (/^pipe/.test(q.action)) return pipeBack(q, role);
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

const day = 864e5, iso = t => new Date(Date.now() - t).toISOString();
const PIPE_KEYS = ['applied','booked','attended','onboarded','trial','first_sale','pro','coach','team_leader','partner'];
const uuid = i => '0000000' + i + '-0000-4000-8000-' + String(i).padStart(12, '0');
const PEOPLE = [
  { name: 'Sam Example', phone: '07700900001', email: 'sam@example.com', stage: 'applied', stage_at: iso(5 * day), source: 'meta', ad: 'gym_hook', whatsapp_optin: true, link_code: 'meta-gym', answers: { status: 'Studying', hours: '10 to 20 hours', kit: 'Yes, all set', after: ['Build and lead my own team'], why: 'I love talking to people.' } },
  { name: 'Ava Example', phone: '+447700900002', email: 'ava@example.com', stage: 'booked', stage_at: iso(1 * day), source: 'form: Instagram', booking_at: new Date(Date.now() + day).toISOString() },
  { name: 'Leo Example', phone: '07700900003', stage: 'trial', stage_at: iso(9 * day), source: 'meta', ad: 'car_hook' },
  { name: 'Mia Example', phone: '07700900004', stage: 'first_sale', stage_at: iso(2 * day), source: 'referral', first_sale_at: iso(2 * day) },
  { name: 'Dormant Example', phone: '07700900005', stage: 'applied', stage_at: iso(20 * day), status: 'dormant', source: 'tiktok' }
].map((p, i) => Object.assign({ id: uuid(i + 1), status: 'active', created_at: iso((i + 3) * day), town: 'Brighton' }, p));
const pipeCalls = [];
function pipeBack(q, role) {
  pipeCalls.push(q);
  if (role === 'nopipe') return { ok: false, error: 'Unknown action: ' + q.action };
  if (q.action === 'pipeWebinarSave') return { ok: true };
  if (q.action === 'pipeLinkSave') return { ok: true, code: q.code, url: 'https://maystone.uk/go/' + q.code };
  if (q.action === 'pipeList') return { ok: true, people: PEOPLE, stages: PIPE_KEYS,
    events: [{ pipeline_id: uuid(1), type: 'applied', source: 'apply_form', details: { ad: 'gym_hook' }, at: iso(5 * day) }, { pipeline_id: uuid(2), type: 'booked', source: 'calcom', details: {}, at: iso(day) }, { pipeline_id: uuid(4), type: 'stage', from_stage: 'trial', to_stage: 'first_sale', source: 'stripe', at: iso(2 * day) }],
    funnel: [{ step: 0, visits: 100, visits_7d: 40 }, { step: 1, visits: 70, visits_7d: 30 }, { step: 2, visits: 60, visits_7d: 25 }, { step: 3, visits: 30, visits_7d: 12 }, { step: 4, visits: 28, visits_7d: 11 }, { step: 5, visits: 25, visits_7d: 10 }],
    webinar: role === 'admin' ? { url: 'https://maystone.base44.app/webinar', on: false, hook: 'https://x.supabase.co/functions/v1/pipeline-hook?src=webinar', key: 'k123', canEdit: true, connected: false, last_at: null, counts: { booked: 0, attended: 0, no_show: 0 } }
      : { url: 'https://maystone.base44.app/webinar', on: false, hook: 'h', key: '', canEdit: false, connected: true, last_at: iso(day), counts: { booked: 3, attended: 2, no_show: 1 } },
    links: [{ code: 'meta-gym', platform: 'meta', label: 'Meta ad: gym' }], clicks: [{ code: 'meta-gym', clicks: 40, clicks_7d: 12, applied: 1, sold: 0 }, { code: 'r-kyle', clicks: 5, clicks_7d: 5, applied: 0, sold: 0 }],
    stats: [{ source: 'meta', ad: 'gym_hook', furthest_step: 1 }, { source: 'meta', ad: 'car_hook', furthest_step: 5 }, { source: 'referral', furthest_step: 6, first_sale_at: iso(2 * day), days_to_first_sale_or_now: 6 }, { source: 'old anonymous', ad: 'x', furthest_step: 2 }] };
  return { ok: true };
}
(async () => {
  const b = await chromium.launch(), URL = 'http://localhost:' + PORT + '/' + COPY + '/';
  await run(b, 'admin', 'Desktop Chrome', async (p, shot, vis) => {
    await p.setViewportSize({ width: 1400, height: 950 }); await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 });
    check((await p.locator('#pn-top button').allInnerTexts()).join('|') === 'Overview|Pipeline|Partners|Team|Academy', 'Pipeline is a main tab, second');
    await p.click('#pn-top [data-pntop="pipeline"]'); await p.waitForSelector('.pl .st', { timeout: 8000 });
    check(await vis() === 'p-pipe', 'only the pipeline pane shows');
    check(await p.locator('.pl .st').count() === 10, '10 stage columns');
    check(await p.locator('.pl .dots i').count() === 5, 'every person is a dot (5)');
    const kp = await p.locator('.pl .kp b').allInnerTexts(); check(kp[0] === '5', 'KPI in the pipeline = 5');
    check(await p.locator('#pl-q .pq').count() === 2, 'needs-a-push = Sam (5d applied) + Leo (9d starter), not the dormant one');
    check(/car_hook/.test(await p.locator('.pl .sr').allInnerTexts().then(x => x.join())), 'ads listed by name');
    await shot('pipe-1-board');
    await p.click('#pl-q b[data-id="' + uuid(1) + '"]'); await p.waitForSelector('#pl-dr.open');
    const wa = await p.locator('#pl-dr a.wa:not(.call)').getAttribute('href'); check(/^https:\/\/wa\.me\/447700900001\?text=hey%20sam/.test(wa), 'WhatsApp link: UK number + drafted lowercase message');
    check(/I love talking to people/.test(await p.locator('#pl-dr').innerText()) && /\/go\/meta-gym/.test(await p.locator('#pl-dr').innerText()), 'person panel shows their application answers + link');
    check(/Strong application/.test(await p.locator('#pl-dr').innerText()), 'Sam gets the ⭐ (hours + team + kit)');
    await p.click('#pl-dr [data-pl="task"]'); await p.waitForTimeout(300); check(pipeCalls.some(c => c.action === 'pipeTask' && c.done === true), 'Mark onboarding task done saves');
    await shot('pipe-2-person');
    await p.click('#pl-dr [data-pl="nudge"]'); await p.waitForTimeout(400); check(pipeCalls.some(c => c.action === 'pipeNudge' && c.id === uuid(1)), 'Mark as nudged saves');
    await p.selectOption('#pl-mv', 'booked'); await p.click('#pl-dr [data-pl="move"]'); await p.waitForTimeout(300); check(pipeCalls.some(c => c.action === 'pipeMove' && c.stage === 'booked'), 'Move stage saves');
    const before = pipeCalls.filter(c => c.stage === 'left').length; await p.click('#pl-dr [data-pl="left"]'); await p.waitForTimeout(200);
    check(pipeCalls.filter(c => c.stage === 'left').length === before, 'Mark as left asks twice first'); await p.click('#pl-dr [data-pl="left"]'); await p.waitForTimeout(300);
    check(pipeCalls.some(c => c.stage === 'left'), 'second tap marks as left');
    await p.click('#pl-dr [data-pl="close"]');
    await p.click('.pl .st[data-s="4"]'); check(await p.locator('#pl-q .pq').count() === 1, 'tapping a column filters the push list');
    await p.fill('#pl-s', 'mia'); check(await p.locator('.pl .dots i').count() === 1, 'search finds Mia');
    check(/Step 3 · What you want[\s\S]*30[\s\S]*50%/.test(await p.locator('.pl').innerText()), 'drop-off chart: 60 → 30 at step 3 = 50%');
    await p.fill('#pl-s', ''); await p.click('[data-pl="star"]'); check(await p.locator('.pl .dots i').count() === 1, '⭐ Strong only filter'); await p.click('[data-pl="star"]');
    check(await p.locator('.pl .lt tbody tr').count() === 2, 'tracked links table: saved link + clicked-but-unnamed link');
    check(/40/.test(await p.locator('.pl .lt tbody tr').first().innerText()), 'clicks shown, busiest first');
    await p.fill('#pl-s', ''); await p.selectOption('#pl-lp', 'tt'); await p.fill('#pl-ln', 'Gym Video!'); await p.click('[data-pl="mklink"]'); await p.waitForTimeout(500);
    check(pipeCalls.some(c => c.action === 'pipeLinkSave' && c.code === 'tt-gym-video'), 'Make link: TikTok + "Gym Video!" = tt-gym-video');
    check(/maystone\.uk\/go\/tt-gym-video/.test(await p.locator('.pl .lkn').innerText()), 'new link shown ready to copy');
    await shot('pipe-4-links');
    const wtxt = await p.locator('.pl').innerText();
    check(/Webinar[\s\S]*Set the next session/.test(wtxt), 'webinar panel: asks for the next session');
    check(await p.locator('[data-pl="wcopy"][data-v="prompt"]').count() === 1 && await p.locator('[data-pl="wcopy"][data-v="key"]').count() === 1, 'webinar panel: copy prompt + copy key buttons for Harvey');
    await p.fill('#pl-wu', 'https://maystone.base44.app/webinar2'); await p.click('[data-pl="wsave"]'); await p.waitForTimeout(300);
    check(pipeCalls.some(c => c.action === 'pipeWebinarSave' && c.url === 'https://maystone.base44.app/webinar2'), 'webinar link saves');
    await p.fill('#pl-wt', '2026-12-22T18:00'); await p.fill('#pl-wm', 'https://meet.google.com/abc-defg-hij'); await p.click('[data-pl="wsess"]'); await p.waitForTimeout(300);
    check(pipeCalls.some(c => c.action === 'pipeWebinarSave' && /^2026-12-22T18:00/.test(c.session_at) && c.meet === 'https://meet.google.com/abc-defg-hij'), 'session date + Meet link save');
    await p.click('[data-pl="won"]'); await p.waitForTimeout(300); check(pipeCalls.some(c => c.action === 'pipeWebinarSave' && c.on === true), 'apply-page webinar button switches on');
    await p.click('#pn-top [data-pntop="partners"]'); check(await vis() !== 'p-pipe', 'other tabs still work');
  });
  await run(b, 'nopipe', 'iPhone 13', async (p, shot) => {
    await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 }); await p.click('#pn-top [data-pntop="pipeline"]'); await p.waitForTimeout(800);
    check(/isn't switched on/.test(await p.locator('.pl').innerText()), 'backend not deployed: says so instead of breaking');
  });
  await run(b, 'admin', 'iPhone 13', async (p, shot) => {
    await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 }); await p.click('#pn-top [data-pntop="pipeline"]'); await p.waitForSelector('.pl .st');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: no sideways scroll on the page'); await shot('pipe-3-phone');
  });
  await b.close(); srv.close(); console.log(fails.length ? fails.length + ' FAILED' : 'ALL PASSED'); process.exit(fails.length ? 1 : 0);
})();
