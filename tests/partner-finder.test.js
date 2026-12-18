// Partner finder (18 Dec). Pretend backend, made-up businesses. node tests/partner-finder.test.js [screenshot folder]; COPY=login for the live copy
// PF_DATA=<file> loads other made-up/real cards for screenshots only (never commit real data).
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
  partners: [{ name: 'HGM Leads', what: 'Websites for tradespeople', commission: 260, status: 'Active', started: '1 Nov 2026', contact: '', reps: 3 }, { name: 'Nuvora Scaling', what: 'Booked calls for US clinics', commission: 0, status: 'Active', started: '30 Nov 2026', contact: '', reps: 1 }],
  sales: [{ id: 's1', date: '1 Dec', rep: 'kyle.example@example.com', partner: 'HGM Leads', customer: 'Example Plumbing', amount: 500, commission: 260, status: 'Cleared', source: 'Sheet', notes: '' }, { id: 's2', date: '2 Dec', rep: 'anil.example@example.com', partner: 'HGM Leads', customer: 'Example Roofing', amount: 500, commission: 260, status: 'Pending', source: 'Sheet', notes: '' }] };
const calls = []; let lastUser = null; const markCalls = [];
function backend(q, role) {
  if (/^pf/.test(q.action)) return pfBack(q, role);
  if (/^pipe/.test(q.action)) return { ok: true, people: [], events: [], stats: [], links: [], clicks: [], funnel: [], stages: [] };
  calls.push(q.action); const mgr = role !== 'admin' && role !== 'nopf'; if (q.action === 'adminSaveUser') { lastUser = q.user; return OV; } if (q.action === 'adminMarkLeft') { markCalls.push(q); return q.dry ? { ok: true, dry: true, name: 'Kyle Example', trades: 12, nuvoraLeads: 3, closer: 2, nuvoraOff: true } : Object.assign({}, OV, { left: { ok: true, name: 'Kyle Example', trades: 12, nuvoraLeads: 3, closer: 2, nuvoraOff: true } }); }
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


const day = 864e5, ago = n => new Date(Date.now() - n * day).toISOString().slice(0, 10);
const P = (id, name, tier, score, x) => Object.assign({ id, name, tier, score, what: name + ' sells a coaching offer (made up).', niche: 'Coaching', commission: '$50 per booked call', ticket: '$3,000', country: 'US', role: 'Setter', status: 'New', found: ago(1),
  pts: { warm: 30, money: 20, proof: 10, hiring: 10, reach: 5, pays: 5, uk: 3 }, reasons: ['Lead warmth: warm inbound (30)'], first: 'yo, saw you\'re hiring setters. worth a quick chat?', sources: [{ site: 'Example board', url: 'https://example.com/job/' + id, date: ago(2) }] }, x || {});
let OPPS = [
  P('alpha-coaching', 'Alpha Coaching', 'S', 82, { handle: '@alpha.coach' }),
  P('bravo-media', 'Bravo Media', 'A', 66, { email: 'hello@bravo.example' }),
  P('charlie-ltd', 'Charlie Ltd', 'A', 61, { status: 'Sent', lastContact: ago(4) }),
  P('delta-agency', 'Delta Agency', 'B', 50, { status: 'Sent', lastContact: ago(1) }),
  P('echo-labs', 'Echo Labs', 'C', 30, { niche: 'Software' }),
  P('foxtrot-mlm', 'Foxtrot Opportunity', 'Binned', 0, { binReason: 'MLM.' }),
  P('golf-studio', 'Golf Studio', 'B', 47, { status: 'Replied', lastContact: ago(2) })
];
if (process.env.PF_DATA) OPPS = JSON.parse(fs.readFileSync(process.env.PF_DATA, 'utf8'));
const pfCalls = [];
function pfBack(q, role) {
  pfCalls.push(q);
  if (role === 'nopf') return { ok: false, error: 'Unknown action: ' + q.action };
  if (role !== 'admin') return { ok: false, error: 'Only Harvey can see the partner finder.' };
  if (q.action === 'pfList') return { ok: true, opps: OPPS, runs: [{ day: ago(0), data: { found: 3 } }] };
  if (q.action === 'pfSave') { const o = OPPS.find(x => x.id === q.id); if (!o) return { ok: false, error: 'Which business?' }; Object.assign(o, q.patch); if (q.patch.tier) o.tierByHand = true; return { ok: true, opp: o }; }
  return { ok: false, error: 'Unknown action.' };
}
(async () => {
  const b = await chromium.launch(), URL = 'http://localhost:' + PORT + '/' + COPY + '/';
  await run(b, 'admin', 'Desktop Chrome', async (p, shot, vis) => {
    await p.setViewportSize({ width: 1400, height: 950 }); await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 });
    await p.click('#pn-top [data-pntop="partners"]'); await p.waitForSelector('[data-pnfinder]', { timeout: 8000 });
    check(true, 'Harvey sees the Partner finder card on Partners');
    await shot('pf-0-partners');
    await p.click('[data-pnfinder]'); await p.waitForSelector('.pf .tc', { timeout: 8000 });
    check(await vis() === 'p-finder', 'only the finder pane shows');
    if (!process.env.PF_DATA) {
      check(await p.locator('.pf .tc').count() === 5, '5 tier cards: S A B C Binned');
      check(await p.locator('.pf .tl').count() === 1 && /Alpha/.test(await p.locator('.pf .tl').innerText()), 'opens on S: Alpha only');
    }
    await shot('pf-1-ranking');
    if (process.env.PF_DATA) { await p.hover('.pf .tl >> nth=0'); await p.waitForTimeout(200); await shot('pf-1b-hover'); }
    await p.click('.pf .tc[data-v="A"]');
    if (!process.env.PF_DATA) check(await p.locator('.pf .tl').count() === 2, 'A tier shows Bravo + Charlie');
    await p.hover('.pf .tl >> nth=0'); await p.waitForTimeout(150); check(await p.locator('#pf-tip').isVisible(), 'hover shows a summary');
    if (!process.env.PF_DATA) {
      await p.click('.pf .tc[data-v="S"]'); await p.click('.pf .tl[data-id="alpha-coaching"]'); await p.waitForSelector('#pf-dr.open');
      check(await p.locator('#pf-dr .fx').count() === 7, 'side panel: 7-line score breakdown');
      check((await p.locator('#pf-dr a.go').getAttribute('href')) === 'https://ig.me/m/alpha.coach', 'contact button = Instagram DM');
      await shot('pf-2-panel');
      await p.click('#pf-dr [data-pfd="sent"]'); await p.waitForTimeout(300);
      check(pfCalls.some(c => c.action === 'pfSave' && c.id === 'alpha-coaching' && c.patch.status === 'Sent'), 'Mark as messaged saves status Sent');
      await p.click('#pf-dr [data-pfd="tier"][data-v="A"]'); await p.waitForTimeout(300);
      check(pfCalls.some(c => c.action === 'pfSave' && c.patch.tier === 'A'), 'tier change saves (set by hand)');
      await p.click('#pf-dr [data-pfd="close"]');
      await p.click('.pf .tc[data-v="A"]'); await p.click('.pf .tl[data-id="bravo-media"]'); await p.waitForSelector('#pf-dr.open');
      check(/^mailto:hello@bravo\.example\?body=/.test(await p.locator('#pf-dr a.go').getAttribute('href')), 'no Instagram: email with the first message');
      await p.click('#pf-dr [data-pfd="close"]');
    } else { await p.click('.pf .tc[data-v="S"]'); await p.click('.pf .tl >> nth=0'); await p.waitForSelector('#pf-dr.open'); await p.waitForTimeout(400); await shot('pf-2-panel'); await p.click('#pf-dr [data-pfd="close"]'); }
    await p.click('.pf [data-pf="page"][data-v="pipe"]'); await p.waitForSelector('.pf .col');
    check(await p.locator('.pf .col').count() === 7, 'pipeline: 7 columns');
    check((await p.locator('.pf .ch span').allInnerTexts()).join('|') === 'To message|Messaged|Replied|Call booked|Trial|Partner|Dead', 'pipeline column names');
    if (!process.env.PF_DATA) {
      check(await p.locator('.pf .chase .cq button').count() === 1 && /Charlie/.test(await p.locator('.pf .chase').innerText()), 'chase today = Charlie (messaged 4 days ago), not Delta (1 day)');
      await p.evaluate(() => { const c = document.querySelector('.pf .pc[data-id="golf-studio"]'), z = document.querySelector('.pf .col[data-st="Call booked"]'), dt = new DataTransfer();   // Playwright's mouse drag doesn't start HTML5 drags here, so send the browser's own drag events
        c.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); z.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); z.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }); await p.waitForTimeout(400);
      check(pfCalls.some(c => c.action === 'pfSave' && c.id === 'golf-studio' && c.patch.status === 'Call booked'), 'drag to Call booked saves');
    }
    await shot('pf-3-pipeline');
    await p.click('#pn-top [data-pntop="team"]'); check(!(await p.locator('#pf-dr.open').count()), 'leaving the finder closes its panel');
  });
  for (const role of ['manager', 'limited']) await run(b, role, 'Desktop Chrome', async (p) => {
    await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 }); await p.click('#pn-top [data-pntop="partners"]'); await p.waitForTimeout(800);
    check(!(await p.locator('[data-pnfinder]').count()), role + ' (Fin / Kameron) does NOT see the Partner finder');
    check(!pfCalls.some(c => c.action === 'pfList' && c._r === role), role + ': nothing asked for');
  });
  await run(b, 'nopf', 'iPhone 13', async (p) => {
    await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 }); await p.click('#pn-top [data-pntop="partners"]'); await p.click('[data-pnfinder]'); await p.waitForTimeout(800);
    check(/isn't switched on/.test(await p.locator('.pf').innerText()), 'backend not deployed: says so instead of breaking');
  });
  await run(b, 'admin', 'iPhone 13', async (p, shot) => {
    await p.goto(URL); await p.waitForSelector('#pn-top button', { timeout: 10000 }); await p.click('#pn-top [data-pntop="partners"]'); await p.click('[data-pnfinder]'); await p.waitForSelector('.pf .tc');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: no sideways scroll on the page'); await shot('pf-4-phone');
  });
  await b.close(); srv.close(); console.log(fails.length ? fails.length + ' FAILED' : 'ALL PASSED'); process.exit(fails.length ? 1 : 0);
})();
