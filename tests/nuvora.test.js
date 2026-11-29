// Nuvora dialler checks on the TEST copy (login-test/), practice mode, fake portal backend. Nothing real is rung.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8772;
const srv = http.createServer((q, s) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(f)] || 'text/html' }); s.end(fs.readFileSync(f));
}).listen(PORT);
const fails = []; const check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
async function run(b, admin, fn, time) {
  const ctx = await b.newContext(Object.assign({}, devices[admin ? 'Desktop Chrome' : 'iPhone 13'])); let errs = [];
  await ctx.addInitScript(() => { try { localStorage.setItem('maystone.session', 'test-session-not-real'); localStorage.removeItem('maystone.nv'); } catch (e) {} });
  await ctx.route('**/*', async r => {
    const u = r.request().url();
    if (u.startsWith('http://localhost:' + PORT)) return r.continue();
    if (!u.includes('script.google.com')) return r.abort();
    const q = JSON.parse(r.request().postData() || '{}'); let out = { ok: true };
    if (q.action === 'me') out = { ok: true, admin, manager: false, hasPassword: true, user: { name: admin ? 'Harvey Matthews' : 'Dylan Test', email: 'test@example.com', role: admin ? 'Admin' : 'Rep' }, mine: { previews: 0, sales: 0, pending: 0, cleared: 0, paidOut: 0 }, training: [], events: [], dash: { week: [{ d: 'Mon', n: 0 }], feed: [], previewsToday: 0, callsToday: 0 }, leaderboard: [], rank: 1 };
    if (q.action === 'adminOverview') out = { ok: false };
    if (q.action === 'adminPreviews') out = { ok: true, previews: [] };
    if (q.action === 'closerList') out = { ok: true, now: Date.now(), me: 'Harvey', counts: {}, labels: {}, rows: [] };
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1,3).join(' ')));
  if (time) await p.clock.setFixedTime(new Date(time));
  try { await fn(p); } catch (e) { check(false, 'flow ran: ' + e.message.split('\n')[0]); }
  errs = errs.filter(e => !/academy\.js/.test(e));   // the fake backend doesn't serve Academy data
  check(!errs.length, (admin ? 'admin' : 'rep') + ' page has no script errors' + (errs[0] ? ': ' + errs[0] : ''));
  await ctx.close();
}
(async () => {
  const b = await chromium.launch();
  // Tuesday 1 Dec 2026, 18:00 UK = 13:00 New York, 10:00 Los Angeles
  await run(b, false, async p => {
    await p.goto('http://localhost:' + PORT + '/login-test/'); await p.waitForTimeout(2500);
    const nav = p.locator('[data-go="nuvora"]').first();
    check(await nav.count() > 0, 'trial rep sees the Nuvora menu item');
    await nav.click(); await p.waitForTimeout(800);
    check(/Calling for Nuvora Scaling/.test(await p.locator('.nv-ban').innerText()), 'screen says "Calling for Nuvora Scaling"');
    check(await p.locator('.nv-card').count() >= 4, 'leads show (' + await p.locator('.nv-card').count() + ' callable now)');
    await p.locator('.nv-card').first().click(); await p.waitForTimeout(300);
    await p.locator('[data-nv="dial"]').click(); await p.waitForTimeout(600);
    check(/Ringing/.test(await p.locator('[data-nvstate]').innerText()), 'practice call rings');
    await p.waitForTimeout(3200);
    check(/Connected/.test(await p.locator('[data-nvstate]').innerText()), 'practice call connects with a timer');
    await p.locator('[data-nv="hang"]').click(); await p.waitForTimeout(400);
    await p.locator('[data-nvs="Booked"]').click(); await p.locator('[data-nvwhen]').fill('Tue 2pm'); await p.locator('[data-nv="save"]').click(); await p.waitForTimeout(600);
    check(/Done \(1\)/.test(await p.locator('.nv-f').innerText()), 'outcome saved (lead moved to Done)');
    await p.locator('.nv-card').first().click(); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/nv_rep.png', fullPage: false });
  }, '2026-12-01T18:00:00Z');
  await run(b, false, async p => {
    await p.goto('http://localhost:' + PORT + '/login-test/'); await p.waitForTimeout(2500);
    await p.locator('[data-go="nuvora"]').first().click(); await p.waitForTimeout(800);
    check(/Calls closed/.test(await p.locator('.nv-ban').innerText()), 'after 22:00 UK the dialler says calls are closed');
    check(await p.locator('.nv-card').count() === 0, 'and no lead is callable');
  }, '2026-12-01T22:30:00Z');
  await run(b, true, async p => {
    await p.goto('http://localhost:' + PORT + '/login-test/'); await p.waitForTimeout(2500);
    await p.locator('[data-tab="nuvora"]').click(); await p.waitForTimeout(1500);
    check(/Nuvora dialler/.test(await p.locator('#a-nuvora').innerText()), 'admin Nuvora tab shows setup, dialers and costs');
    check(await p.locator('#a-nuvora .nv-tbl tr').count() >= 4, 'three trial dialers listed');
    await p.screenshot({ path: '/tmp/nv_admin.png', fullPage: true });
  }, '2026-12-01T18:00:00Z');
  await b.close(); srv.close();
  console.log(fails.length ? fails.length + ' failed' : 'All checks passed'); process.exit(fails.length ? 1 : 0);
})();
