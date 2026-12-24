// Our own webinar page maystone.uk/webinar (21 Dec). Pretend backend. node tests/webinar.test.js [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8783, SHOTS = process.argv[2] || '';
const srv = http.createServer((q, s) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  const miss = !fs.existsSync(f); if (miss) f = path.join(ROOT, '404.html');
  s.writeHead(miss ? 404 : 200, { 'Content-Type': { '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' }[path.extname(f)] || 'text/html' }); s.end(fs.readFileSync(f));
}).listen(PORT);
const fails = []; const check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
const U = 'http://localhost:' + PORT;
async function run(b, dev, at, joinReply) {
  const c = await b.newContext(Object.assign({}, devices[dev])), got = { reg: null, join: 0 };
  await c.route('**/*', r => { const u = r.request().url();
    if (u.startsWith(U)) return r.continue();
    if (u.includes('src=webinar-info')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ on: false, url: null, session_at: at, slots: at ? [at, new Date(Date.parse(at) + 2 * 864e5).toISOString(), new Date(Date.parse(at) + 4 * 864e5).toISOString()] : [] }) });
    if (u.includes('src=webinar-register')) { got.reg = JSON.parse(r.request().postData()); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, session_at: (got.reg && got.reg.slot) || at }) }); }
    if (u.includes('src=webinar-code')) { got.code = JSON.parse(r.request().postData()); const ok = /^lions?$/i.test(got.code.code.trim()); return r.fulfill({ contentType: 'application/json', body: JSON.stringify(ok ? { ok: true, first: 'Sam', login: false } : { ok: false, error: "That's not today's code." }) }); }
    if (u.includes('src=webinar-join')) { got.join++; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(joinReply) }); }
    if (u.startsWith('https://meet.google.com/')) return r.fulfill({ body: '<title>Meet</title>meet' });
    return r.abort(); });
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  return { c, p, got, errs };
}
(async () => {
  const b = await chromium.launch(), soon = new Date(Date.now() + 2 * 864e5).toISOString();
  { const { c, p, got, errs } = await run(b, 'iPhone 13', soon, { ok: false, early: true });
    await p.goto(U + '/webinar/?first=Sam&email=sam%40example.invalid&phone=07700900123&ref=MS-AB234');
    await p.waitForTimeout(500);
    check(await p.inputValue('[name=first]') === 'Sam' && await p.inputValue('[name=email]') === 'sam@example.invalid', 'details pre-filled from the apply page');
    check(/(Next|Your) session: .*UK time/.test(await p.locator('#when').innerText()) && await p.locator('#count').isVisible(), 'shows the next session time + countdown');
    check(!/targets|text reminders/i.test(await p.content()), 'no targets / text-reminder wording');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'webinar-1.png'), fullPage: true });
    check(await p.locator('#slots button').count() === 3, 'shows 3 sessions to pick from');
    await p.locator('#slots button').nth(1).click();
    const second = await p.locator('#slots button').nth(1).getAttribute('data-t');
    check(/Your session/.test(await p.locator('#when').innerText()), 'picking a session updates the time');
    await p.click('#reg'); await p.waitForSelector('#s-ok.on', { timeout: 4000 });
    check(got.reg && got.reg.slot === second, 'seat saved for the picked session');
    check(got.reg && got.reg.email === 'sam@example.invalid' && got.reg.ref === 'MS-AB234', 'seat saved with email + reference');
    check(/You're booked in, Sam/.test(await p.locator('#s-ok').innerText()) && await p.locator('#ics').isVisible(), 'booked screen + Add to calendar');
    const ics = decodeURIComponent((await p.getAttribute('#ics', 'href')).split(',')[1]);
    check(/DTSTART:\d{8}T\d{6}Z/.test(ics) && /maystone\.uk\/webinar\/\?join=1/.test(ics), 'calendar file: start time + join link back to our page');
    await p.click('#join'); await p.waitForTimeout(400);
    check(/opens 15 minutes before/.test(await p.locator('#join-n').innerText()), 'too early: says when the room opens');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'webinar-2.png'), fullPage: true });
    await p.reload(); await p.waitForTimeout(500); check(await p.locator('#s-ok.on').count() === 1, 'coming back later: still shows they are booked');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: no sideways scroll');
    check(!errs.length, 'no script errors' + (errs[0] ? ': ' + errs[0] : '')); await c.close(); }
  { const { c, p, got } = await run(b, 'Desktop Chrome', new Date().toISOString(), { ok: true, meet: 'https://meet.google.com/abc-defg-hij' });
    await p.goto(U + '/webinar/'); await p.waitForTimeout(300);
    await p.click('#reg'); check(await p.locator('#f-e.show').isVisible() && !got.reg, 'empty form is blocked');
    await p.fill('[name=first]', 'Jo'); await p.fill('[name=email]', 'jo@example.invalid'); await p.fill('[name=phone]', '07700900999'); await p.click('#reg');
    await p.waitForSelector('#s-ok.on'); await p.click('#join'); await p.waitForURL(/meet\.google\.com/, { timeout: 4000 }).catch(() => {});
    check(got.join === 1 && /meet\.google\.com\/abc-defg-hij/.test(p.url()), 'Join during the session: logged then opens the Meet');
    await c.close(); }
  { const { c, p, got } = await run(b, 'Desktop Chrome', new Date().toISOString(), { ok: true, meet: 'https://meet.google.com/abc-defg-hij' });
    await p.goto(U + '/webinar/?join=1'); await p.waitForTimeout(500);
    check(await p.locator('#s-reg.on').count() === 1 && got.join === 0, 'calendar join link on a new device asks for details first');
    await c.close(); }
  { const { c, p, got } = await run(b, 'iPhone 13', new Date(Date.now() - 40 * 6e4).toISOString(), { ok: true, meet: 'https://meet.google.com/x' });
    await p.goto(U + '/webinar/?first=Sam&email=sam%40example.invalid&phone=07700900123'); await p.waitForTimeout(400);
    check(await p.locator('#known').isVisible() && !(await p.locator('[name=first]').isVisible()), 'from the application: no details asked again');
    await p.click('#reg'); await p.waitForSelector('#s-ok.on');
    await p.fill('#cc1 [name=code]', 'tiger'); await p.click('#cc1 button'); await p.waitForTimeout(300);
    check(/not today's code/.test(await p.locator('#cc1 .cc-n').innerText()), 'wrong code: clear message');
    await p.fill('#cc1 [name=code]', ' lions '); await p.click('#cc1 button'); await p.waitForTimeout(300);
    check(got.code && got.code.email === 'sam@example.invalid' && /Sam, you're in/.test(await p.locator('#cc1').innerText()) && /login is on its way/.test(await p.locator('#cc1').innerText()), 'right code: "you\'re in" + login on its way');
    await c.close(); }
  { const { c, p, got } = await run(b, 'iPhone 13', new Date(Date.now() - 40 * 6e4).toISOString(), {});
    await p.goto(U + '/webinar/'); await p.waitForTimeout(300);
    await p.fill('#cc2 [name=email]', 'new@example.invalid'); await p.fill('#cc2 [name=code]', 'LION'); await p.click('#cc2 button'); await p.waitForTimeout(300);
    check(got.code && got.code.email === 'new@example.invalid' && /you're in/.test(await p.locator('#cc2').innerText()), 'new phone: email + code on the main page works');
    await c.close(); }
  await b.close(); srv.close();
  console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASSED'); process.exit(fails.length ? 1 : 0);
})();
