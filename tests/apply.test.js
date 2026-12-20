// New application page + tracked /go/ links (18 Dec). Pretend backends. node tests/apply.test.js [screenshot folder]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8781, SHOTS = process.argv[2] || '';
const srv = http.createServer((q, s) => {   // like GitHub Pages: missing paths get 404.html
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  const miss = !fs.existsSync(f); if (miss) f = path.join(ROOT, '404.html');
  s.writeHead(miss ? 404 : 200, { 'Content-Type': { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' }[path.extname(f)] || 'text/html' }); s.end(fs.readFileSync(f));
}).listen(PORT);
const fails = []; const check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
const U = 'http://localhost:' + PORT;
let WEB = { on: false, url: null };   // what the portal's webinar switch says
async function ctx(b, dev) {
  const c = await b.newContext(Object.assign({}, devices[dev])), got = { sheet: null, pipe: null, clicks: [], steps: [] };
  await c.route('**/*', r => { const u = r.request().url();
    if (u.startsWith(U)) return r.continue();
    if (u.includes('script.google.com')) { got.sheet = JSON.parse(r.request().postData()); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    if (u.includes('src=step')) { got.steps.push(JSON.parse(r.request().postData()).step); return r.fulfill({ body: '{"ok":true}' }); }
    if (u.includes('src=click')) { got.clicks.push(JSON.parse(r.request().postData())); return r.fulfill({ body: '{"ok":true}' }); }
    if (u.includes('src=webinar-info')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(WEB) });
    if (u.includes('src=apply')) { got.pipe = JSON.parse(r.request().postData()); return r.fulfill({ body: '{"ok":true}' }); }
    return r.abort(); });
  const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  return { c, p, got, errs };
}
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };
async function fill(p, found) {
  await p.click('text=Start my application'); await shot(p, 'apply-1');
  await p.click('[data-step="1"] [data-next]'); check(await p.locator('[data-step="1"] label.bad').count() === 5, 'step 1 blocks with 5 empty fields');
  await p.fill('[name=first]', 'Test'); await p.fill('[name=last]', 'Person'); await p.fill('[name=phone]', '07700900123'); await p.fill('[name=email]', 't@example.invalid'); await p.fill('[name=town]', 'Brighton');
  await p.click('[data-step="1"] [data-next]');
  await p.click('[data-step="2"] [data-next]'); check(await p.locator('[data-step="2"] .q.bad').count() === 4, 'step 2 needs all four picks');
  await p.click('[data-q=status] >> text=Studying'); await p.click('[data-q=experience] >> text=None yet'); await p.click('[data-q=hours] >> text=10 to 20 hours'); await p.click('[data-q=kit] >> text=Yes, all set'); await shot(p, 'apply-2');
  await p.click('[data-step="2"] [data-next]');
  await p.click('[data-q=after] >> text=Extra money on the side'); await p.click('[data-q=after] >> text=Learn to sell properly'); await p.click('[data-q=after] >> text=A full-time income');
  check((await p.locator('[data-q=after] [aria-pressed=true]').count()) === 2, 'up to two goals: a third swaps one out');
  await p.fill('[name=why]', 'I like people.'); await p.click('[data-step="3"] [data-next]');
  check(await p.locator('#q-found').isVisible() === !!found, found ? 'untracked visitor is asked how they found us' : 'tracked visitor is NOT asked how they found us');
  if (found) await p.click('[data-q=found] >> text=' + found);
  await p.check('[name=wa]'); await p.click('#send'); check(await p.locator('#ok-e').isVisible(), 'must tick the call consent');
  await p.check('[name=ok]'); await p.click('#send'); check(await p.locator('#ok-e').isVisible(), 'must also tick 18+ / UK'); await p.check('[name=adult]'); await shot(p, 'apply-4'); await p.click('#send'); await p.waitForSelector('[data-step="5"].on', { timeout: 5000 });
}
(async () => {
  const b = await chromium.launch();
  { const { c, p, got, errs } = await ctx(b, 'iPhone 13');
    await p.goto(U + '/go/tt-gym-video'); await p.waitForURL(/\/apply\//, { timeout: 5000 });
    check(/utm_source=tiktok&utm_content=gym-video&go=tt-gym-video/.test(p.url()), '/go/tt-gym-video opens the application tagged tiktok · gym-video');
    check(got.clicks.length === 1 && got.clicks[0].code === 'tt-gym-video', 'the click is recorded once');
    await fill(p, null);
    check(/You're in the running, Test/.test(await p.locator('[data-step="5"]').innerText()), 'confirmation screen with their name');
    check(/^MS-[A-Z2-9]{5}$/.test(await p.locator('#d-ref').innerText()), 'reference number shown');
    check(got.sheet && got.sheet.action === 'apply' && got.sheet.form.based === 'Brighton' && /Hours: 10 to 20 hours/.test(got.sheet.form.note) && /Found us: tiktok · gym-video/.test(got.sheet.form.note), 'sheet + email get the application with the new answers in Note');
    check(got.pipe && got.pipe.go === 'tt-gym-video' && got.pipe.utm_source === 'tiktok' && got.pipe.answers.after.length === 2 && got.pipe.whatsapp_optin === true, 'pipeline gets link code, source, answers, WhatsApp opt-in');
    check(/^maystone\.uk\/go\/r-test-[a-z2-9]{5}$/.test(await p.locator('#my-link').innerText()), 'done screen: their own referral link');
    check(JSON.stringify([...new Set(got.steps)].sort()) === '[0,1,2,3,4,5]', 'drop-off beacons for every step, once each: ' + JSON.stringify(got.steps));
    check(got.pipe.answers.kit === 'Yes, all set' && got.pipe.answers.adult === 'yes', 'laptop + 18+ answers sent');
    await p.waitForTimeout(300); check(await p.locator('#web').isHidden(), 'webinar switch off: no "Save my seat" card');
    await shot(p, 'apply-5-done');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'phone: no sideways scroll');
    check(!errs.length, 'no script errors' + (errs[0] ? ': ' + errs[0] : '')); await c.close(); }
  { const { c, p, got } = await ctx(b, 'Desktop Chrome');
    await p.goto(U + '/go/r-kyle'); await p.waitForURL(/\/apply\//);
    check(/utm_source=referral/.test(p.url()) && await p.inputValue('[name=sentby]') === 'kyle', 'rep link /go/r-kyle fills "Who sent you" = kyle');
    await c.close(); }
  { const { c, p, got } = await ctx(b, 'Desktop Chrome');
    await p.goto(U + '/'); await p.click('a[href="/apply/"] >> nth=0'); await p.waitForURL(/\/apply\/$/);
    check(true, 'home page Apply buttons open the new page');
    WEB = { on: true, url: 'https://maystone.base44.app/webinar' };
    await fill(p, 'Instagram'); check(got.pipe && got.pipe.utm_source === 'form: Instagram', 'untracked: source = what they picked');
    await p.waitForSelector('#web:not([hidden])', { timeout: 3000 }).catch(() => {});
    const wh = await p.getAttribute('#web-go', 'href') || '';
    check(await p.locator('#web').isVisible() && /^https:\/\/maystone\.base44\.app\/webinar\?first=Test&email=[^&]+&phone=[^&]+&ref=MS-[A-Z2-9]{5}$/.test(wh), 'webinar switch on: "Save my seat" opens the webinar page with their details: ' + wh);
    WEB = { on: false, url: null };
    await c.close(); }
  { const { c, p } = await ctx(b, 'Desktop Chrome');
    await p.goto(U + '/apply/'); await p.click('text=Start my application'); await p.fill('[name=first]', 'Halfway'); await p.fill('[name=last]', 'Person');
    await p.fill('[name=phone]', '07700900123'); await p.fill('[name=email]', 'h@example.invalid'); await p.fill('[name=town]', 'Hove'); await p.press('[name=town]', 'Enter');
    check(await p.locator('[data-step="2"].on').count() === 1, 'Enter moves to the next step');
    await p.click('[data-q=status] >> text=Between jobs'); await p.reload();
    check(await p.locator('[data-step="2"].on').count() === 1 && await p.inputValue('[name=first]') === 'Halfway' && await p.locator('#resume.show').count() === 1, 'reload: picks up at step 2 with answers kept');
    check(await p.locator('[data-q=status] [aria-pressed=true]').innerText() === 'Between jobs', 'tapped answers kept too');
    await c.close(); }
  { const { c, p } = await ctx(b, 'Desktop Chrome');
    await p.goto(U + '/?go=apply&utm_source=meta&utm_content=ad1#apply'); await p.waitForURL(/\/apply\//);
    check(/utm_source=meta/.test(p.url()) && !/go=apply/.test(p.url()), 'old /?go=apply links still land on the new page, tags kept');
    await p.goto(U + '/go/BAD code!'); await p.waitForTimeout(400); check(/Page not found/.test(await p.content()), 'nonsense /go/ links show the normal not-found page');
    await c.close(); }
  await b.close(); srv.close(); console.log(fails.length ? fails.length + ' FAILED' : 'ALL PASSED'); process.exit(fails.length ? 1 : 0);
})();
