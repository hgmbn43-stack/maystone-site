// Portal page checks (25 Nov 2026). Runs the real login/index.html in a headless browser with a fake backend,
// so nothing touches the live sheet. Run: node tests/portal.test.js  (needs: npm i playwright && npx playwright install chromium)
// Fails (exit 1) if booking, the ready link, "not interested" or the admin pages break, or the page throws an error.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8771;
const LINK = 'https://hgmbn43-stack.github.io/maystone-previews/p/T0001-test-plumbing/';
const srv = http.createServer((q, s) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  const ext = path.extname(f); s.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }[ext] || 'text/html' });
  s.end(fs.readFileSync(f));
}).listen(PORT);
const fails = [];
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const lead = () => ({ _row: 2, 'Lead ID': 'T0001', Business: 'Test Plumbing', Trade: 'Plumber', Town: 'Hove', Phone: '07700 900000', Priority: 'A', 'Google reviews': 5, 'Google rating': 5 });

const czRow = (id, biz, extra) => Object.assign({ tab: 'Kyle', id, business: biz, trade: 'Plumber', town: 'Hove', phone: '07700 900001', section: 'today', due: true, why: 'Preview sent, not opened yet', bookedBy: 'kyle', links: { client: LINK, preview: LINK, monthly: 'https://buy.stripe.com/x', oneoff: 'https://buy.stripe.com/y' }, views: 0, tries: 0 }, extra || {});
let WA_SENT = 0, REPLIED = false, NA = false; let LIMITED = false;
const czData = (admin) => ({ ok: true, canApprove: true, now: Date.now(), me: admin ? 'Harvey' : 'kyle', counts: { today: 1 }, labels: {}, admin, shared: admin, meKey: admin ? 'harvey' : 'kyle',
  closers: [{ key: 'harvey', name: 'Harvey' }, { key: 'fin', name: 'fin' }, { key: 'anil', name: 'Anil' }, { key: 'kyle', name: 'kyle' }],
  rows: [czRow('T0002', admin ? 'Harvey Own Ltd' : 'Kyle Own Ltd', Object.assign({ owner: admin ? 'harvey' : 'kyle', ownerName: admin ? 'Harvey' : 'kyle', wa: WA_SENT, waLast: WA_SENT ? Date.now() - 60000 : 0 }, REPLIED ? { replied: Date.now(), repliedOpen: true, why: 'Replied on WhatsApp just now – ring now' } : {}, NA ? { section: 'tried', due: false, tries: 1, lastTried: Date.now(), lastResult: 'No answer' } : {})),
    czRow('T0007', 'Seen Quiet Ltd', { views: 2, tries: 1, lastTried: Date.now() - 2 * 86400000, lastResult: 'No answer', due: false, section: 'tried', owner: admin ? 'harvey' : 'kyle' }),
    czRow('T0008', 'Not Paid Ltd', { views: 3, section: 'chase', why: 'Said yes yesterday, not paid yet', owner: admin ? 'harvey' : 'kyle' }),
    czRow('T0005', 'Callback Builders', { section: 'tomorrow', due: false, at: Date.now() + 86400000, time: '10:30', when: 'Thu 3 Dec 10:30', why: 'Asked for a call Thu 3 Dec at 10:30', views: 2, owner: admin ? 'harvey' : 'kyle' }),
    czRow('T0006', 'Landline Roofing', { phone: '01273 000000', section: 'cold', due: false, owner: admin ? 'harvey' : 'kyle' })],
  grabs: admin ? [] : [czRow('T0003', 'Grab Me Ltd', { tab: 'Ethan', bookedBy: 'Ethan', owner: '', ownerName: '' })],
  others: admin ? [czRow('T0004', 'Kyles Lead Ltd', { owner: 'kyle', ownerName: 'kyle' })] : [] });
async function session(b, admin, fn, closer) {
  const ctx = await b.newContext(devices['iPhone 13']), errs = [], calls = [];
  await ctx.addInitScript(() => { try { localStorage.setItem('maystone.session', 'test-session-not-real'); } catch (e) {} });
  let L = lead(), seen = 0;
  await ctx.route('**/*', async r => {
    const u = r.request().url();
    if (u.startsWith('http://localhost:' + PORT)) return r.continue();
    if (!u.includes('script.google.com')) return r.abort();
    const q = JSON.parse(r.request().postData() || '{}'); calls.push(q); let out = { ok: false, error: 'stub' };
    if (q.action === 'me') out = { ok: true, admin, manager: LIMITED, limited: LIMITED, hasPassword: true, user: { name: admin ? 'Harvey Matthews' : 'Test Rep', email: 'test@example.com', role: admin ? 'Admin' : 'Rep' },
      mine: { previews: 0, sales: 0, pending: 0, cleared: 0, paidOut: 0 }, training: [], events: [], dash: { week: [{ d: 'Mon', n: 0 }], feed: [], previewsToday: 0, callsToday: 0 }, leaderboard: [], rank: 1 };
    if (q.action === 'leads') out = { ok: true, tab: 'Test', tabs: [], head: Object.keys(L), editable: [], leads: [L] };
    if (q.action === 'bookNow') { L = Object.assign({}, L, { Outcome: 'Yes – send preview', 'Called (tick)': 'Answered', 'Preview link': LINK }); out = { ok: true, lead: L }; }
    if (q.action === 'saveLead') { L = Object.assign({}, L, q.fields); out = { ok: true, lead: L }; }
    if (q.action === 'leadSeen') { seen++; out = seen < 2 ? { ok: true, views: 0, lastViewed: 0 } : seen < 3 ? { ok: true, views: 1, lastViewed: Date.now() - 3000 } : { ok: true, views: 1, lastViewed: Date.now() - 3000, liked: Date.now() - 1000 }; }
    if (q.action === 'adminPreviews') out = { ok: true, previews: [] };
    if (q.action === 'closerList') out = { ok: true, now: Date.now(), me: 'Harvey', counts: {}, labels: {}, rows: [] };
    if (q.action === 'cz2Who') out = (admin || closer) ? { ok: true, closer: true } : { ok: false, error: 'Only the admin can do that.' };
    if (q.action === 'cz2List' || q.action === 'cz2Take' || q.action === 'cz2Give' || q.action === 'cz2Log') out = (admin || closer) ? czData(admin) : { ok: false, error: 'Closers only.' };
    if (q.action === 'cz2Lead') out = { ok: true, emails: [] };
    if (q.action === 'cz2Approve') out = { ok: true, note: 'Approved. It emails to them within 5 minutes.' };
    if (q.action === 'cz2Wa') { if ((q.set || 'new') === 'new') WA_SENT = Number(q.n) || 0; out = czData(admin); }
    if (q.action === 'cz2Reply') { REPLIED = true; out = czData(admin); }
    if (q.action === 'cz2Log' && q.act === 'na') { NA = true; out = czData(admin); }
    if (q.action === 'cz2Stats') out = { ok: true, replied: 1, msgs: [1, 2, 3, 4, 5].map(n => ({ n, sent: 6 - n, opened: n === 1 ? 2 : 0 })), closers: [{ name: 'kyle', leads: 23, contacted: 12, opened: 9, paid: 1, wa: 4 }] };
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(out) });
  });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  try { await fn(p, calls); } catch (e) { check(false, 'flow ran without getting stuck: ' + e.message.split('\n')[0]); }
  check(!errs.length, (admin ? 'admin' : 'rep') + ' page has no script errors' + (errs.length ? ': ' + errs[0] : ''));
  await ctx.close();
}
async function openLead(p) {
  await p.goto('http://localhost:' + PORT + '/' + (process.env.COPY || 'login') + '/'); await p.waitForTimeout(2000);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button,a')].find(x => /^\s*(My )?leads\s*$/i.test(x.textContent)); if (b) b.click(); });
  await p.waitForTimeout(1200); await p.locator('text=Test Plumbing').first().click({ timeout: 8000 }); await p.waitForTimeout(500);
}

(async () => {
  const b = await chromium.launch(process.env.PW_EXE ? { executablePath: process.env.PW_EXE } : {});
  await session(b, false, async (p, calls) => {          // rep books a preview in one tap
    await openLead(p);
    check(await p.locator('details.ob summary').isVisible(), 'lead card has the objection finder');
    await p.locator('details.ob summary').click(); await p.locator('details.ob input').fill('cheaper');
    check((await p.locator('details.ob .ob-say').innerText()).includes('one job worth'), 'objection finder answers on the real lead card');
    await p.locator('[data-qa=book]').click(); await p.waitForTimeout(1500);
    check(await p.locator('.ms-bookbox:not([data-nibox])').isVisible(), 'Booked a preview opens the booking box (not the not-interested box)');
    check(calls.some(c => c.action === 'bookNow'), 'one tap books it (bookNow)');
    check(await p.locator('.pv-ready').isVisible(), 'ready link box shows straight away');
    const sms = await p.getAttribute('.pv-ready a[href^="sms:"]', 'href');
    check(!!sms && decodeURIComponent(sms).includes('hi its test from maystone') && decodeURIComponent(sms).includes(LINK), 'Text them button has the right text and link');
    const wa = await p.getAttribute('.pv-ready a[data-pvwa]', 'href').catch(() => null);
    check(!!wa && /^https:\/\/wa\.me\/447\d{9}\?text=/.test(wa) && decodeURIComponent(wa).includes(LINK) && decodeURIComponent(wa).includes('hi its test from maystone'), 'WhatsApp them opens WhatsApp on the rep\'s phone with the preview link (' + (wa || '').slice(0, 30) + ')');
    await p.waitForTimeout(6500);
    check(/opened it/i.test(await p.locator('[data-seen]').innerText()), '"They\'ve opened it" shows when they open the preview');
    await p.waitForTimeout(5500);
    check(/I like it/.test(await p.locator('[data-seen]').innerText()), '"They tapped I like it" shows when they tap the button');
    await p.locator('[data-otc="Opened it on the call"]').click();
    await p.locator('.ms-drawer [type=submit]').nth(1).click(); await p.waitForTimeout(700);
    check(await p.locator('.ms-drawer .ms-err').isVisible(), 'Save asks for their email first');
    await p.fill('input[name="Client email"]', 'customer@example.com'); await p.locator('[data-agreed=No]').click();
    await p.locator('.ms-drawer [type=submit]').nth(1).click(); await p.waitForTimeout(1200);
    const s = calls.filter(c => c.action === 'saveLead').pop();
    check(!!s && s.fields['On the call'] === 'Opened it on the call' && s.fields['Client email'] === 'customer@example.com' && s.fields['CB agreed'] === 'No', 'Save sends email, call-back answer and On the call');
  });
  await session(b, false, async (p, calls) => {          // rep marks not interested with a reason
    await openLead(p);
    await p.locator('[data-qa=ni]').click(); await p.waitForTimeout(300);
    await p.locator('[data-ni="Gets calls like this all the time"]').click(); await p.waitForTimeout(1000);
    const s = calls.filter(c => c.action === 'saveLead').pop();
    check(!!s && /not interested/i.test(s.fields.Outcome) && s.fields['No reason'] === 'Gets calls like this all the time', 'Not interested saves with the reason');
  });
  await session(b, true, async (p) => {                  // admin pages load
    await p.goto('http://localhost:' + PORT + '/' + (process.env.COPY || 'login') + '/#closer'); await p.waitForTimeout(3000);
    check(!/Loading your calls/.test(await p.locator('body').innerText()), 'Closer page loads');
  });
  await session(b, true, async (p, calls) => {          // admin: own queue + Team view with Give to
    await p.goto('http://localhost:' + PORT + '/' + (process.env.COPY || 'login') + '/#closer'); await p.waitForTimeout(3000);
    const nm = await p.locator('#a-closer').innerText();
    check(/By name/.test(nm) && /Harvey Own Ltd/.test(nm) && /Kyles Lead Ltd/.test(nm) && nm.indexOf('Harvey Own Ltd') < nm.indexOf('Kyles Lead Ltd'), 'Closer opens on By name: A-Z, Harvey sees everyone\'s');
    await p.locator('#a-closer [data-czq]').fill('kyles'); await p.waitForTimeout(300);
    const nm2 = await p.locator('#a-closer').innerText();
    check(/Kyles Lead Ltd/.test(nm2) && !/Harvey Own Ltd/.test(nm2), 'By name search filters the list');
    await p.locator('#a-closer [data-czv=next]').click(); await p.waitForTimeout(300);
    const t = await p.locator('#r-closer, #v-admin:not([hidden]) #a-closer').first().innerText();
    check(/Harvey Own Ltd/.test(t) && !/Kyles Lead Ltd/.test(t), 'Admin Next call shows own lead, not Kyle\'s');
    await p.locator('#a-closer [data-czv=stats]').click(); await p.waitForTimeout(900);
    check(/Which WhatsApp gets the preview opened/.test(await p.locator('#a-closer').innerText()) && /Message 1/.test(await p.locator('#a-closer').innerText()), 'Harvey sees the What\'s working table');
    await p.locator('#a-closer [data-czv=team]').click(); await p.waitForTimeout(300);
    check(/Kyles Lead Ltd/.test(await p.locator('#r-closer, #v-admin:not([hidden]) #a-closer').first().innerText()), 'Team view lists other closers\' leads');
    await p.locator('#a-closer [data-give=fin]').first().click(); await p.waitForTimeout(800);
    const g = calls.filter(c => c.action === 'cz2Give').pop();
    check(!!g && g.to === 'fin' && g.id === 'T0004', 'Give to sends the lead and the closer');
  });
  await session(b, false, async (p, calls) => {          // rep closer (Kyle): Closer tab, own queue, Take it
    await p.goto('http://localhost:' + PORT + '/' + (process.env.COPY || 'login') + '/'); await p.waitForTimeout(2500);
    const nav = p.locator('.ms-nav[data-go=closer]').first();
    check(await nav.count() > 0, 'Closer tab shows for a rep who is a closer');
    await nav.click(); await p.waitForTimeout(1500);
    await p.locator('#r-closer [data-czv=next]').click(); await p.waitForTimeout(300);
    const t = await p.locator('#r-closer, #v-admin:not([hidden]) #a-closer').first().innerText();
    check(/Kyle Own Ltd/.test(t) && !/Grab Me Ltd/.test(t), 'Rep closer Next call shows only their own lead');
    await p.locator('#r-closer [data-czv=cbs]').click(); await p.waitForTimeout(300);
    check(/Callback Builders/.test(await p.locator('#r-closer').innerText()) && !/Landline Roofing/.test(await p.locator('#r-closer').innerText()), 'Call-backs view lists agreed times only');
    await p.locator('#r-closer [data-czv=wa]').click(); await p.waitForTimeout(300);
    const wa = p.locator('#r-closer [data-wa]').first();
    const href = await wa.getAttribute('href');
    check(/^https:\/\/wa\.me\/447700900001\?text=/.test(href) && /website%20preview/.test(href) && /reply%20stop/.test(href), 'WhatsApp button opens a drafted message 1 to the mobile');
    check(!/£|\$\d/.test(decodeURIComponent(href)), 'WhatsApp draft has no prices');
    await p.locator('#r-closer [data-wasent]').first().click(); await p.waitForTimeout(800);
    const ws = calls.filter(c => c.action === 'cz2Wa').pop();
    check(!!ws && ws.n === 1 && ws.id === 'T0002', 'Sent tick logs message 1');
    check(/message%202|did%20you%20get%20a%20chance/.test(await p.locator('#r-closer [data-wa]').first().getAttribute('href')) && /1 of 5 sent/.test(await p.locator('#r-closer').innerText()), 'message 2 is ready after the tick');
    check(/landlines/i.test(await p.locator('#r-closer').innerText()), 'landlines are kept apart (no WhatsApp)');
    const waTxt = await p.locator('#r-closer').innerText();
    check(/Opened it, gone quiet/.test(waTxt) && /what did you reckon/.test(waTxt) && /Said yes, not paid yet/.test(waTxt) && /payment link came through/.test(waTxt), 'WhatsApp tab has the opened-but-quiet and not-paid message sets');
    const payHref = await p.locator('#r-closer .cz-card', { hasText: 'Not Paid Ltd' }).locator('[data-wa]').getAttribute('href');
    check(!/£|\$\d|guarantee/i.test(decodeURIComponent(payHref)), 'not-paid message has no prices or promises');
    await p.locator('#r-closer .cz-card', { hasText: 'Kyle Own Ltd' }).locator('[data-wareply]').click(); await p.waitForTimeout(800);
    check(calls.some(c => c.action === 'cz2Reply' && c.id === 'T0002') && /Replied on WhatsApp/.test(await p.locator('#r-closer').innerText()), 'They replied puts the lead at the top of Next call');
    REPLIED = false; WA_SENT = 0;
    await p.reload(); await p.waitForTimeout(3000); await p.locator('.ms-nav[data-go=closer]').first().click(); await p.waitForTimeout(1200);
    await p.locator('#r-closer [data-czv=next]').click(); await p.waitForTimeout(300);
    await p.locator('#r-closer .cz-nx-card [data-act=na]').first().click(); await p.waitForTimeout(900);
    const pr = await p.locator('#r-closer').innerText();
    check(/Send the WhatsApp too/.test(pr) && await p.locator('#r-closer .cz-nx-card.hot [data-wa]').count() === 1, 'No answer offers the drafted WhatsApp straight away');
    await p.locator('#r-closer [data-waskip]').click(); await p.waitForTimeout(300);
    check(!/Send the WhatsApp too/.test(await p.locator('#r-closer').innerText()), 'the WhatsApp offer can be skipped');
    NA = false; WA_SENT = 0;
    await p.reload(); await p.waitForTimeout(3000); await p.locator('.ms-nav[data-go=closer]').first().click(); await p.waitForTimeout(1200);
    await p.locator('#r-closer [data-czv=grabs]').click(); await p.waitForTimeout(300);
    await p.locator('#r-closer [data-take]').first().click(); await p.waitForTimeout(800);
    const k = calls.filter(c => c.action === 'cz2Take').pop();
    check(!!k && k.id === 'T0003', 'Take it claims the lead');
    await p.locator('#r-closer [data-czv=next]').click(); await p.waitForTimeout(300);
    await p.locator('#r-closer [data-open]').first().click(); await p.waitForTimeout(500);
    const ap = p.locator('#r-closer [data-approve]');
    check(await ap.count() > 0, 'Approve button shows for a closer who can approve');
    await ap.first().click(); await p.waitForTimeout(800);
    const a2 = calls.filter(c => c.action === 'cz2Approve').pop();
    check(!!a2 && a2.id === 'T0002', 'Approve sends the right lead');
  }, true);
  await session(b, false, async (p) => {                 // normal rep: no Closer tab
    await p.goto('http://localhost:' + PORT + '/' + (process.env.COPY || 'login') + '/'); await p.waitForTimeout(2500);
    check(await p.locator('.ms-nav[data-go=closer]').count() === 0, 'Normal reps don\'t get a Closer tab');
    check(await p.locator('#push-box').isHidden(), 'notification box stays out of the way until asked');
    await p.locator('#pw-open').click(); await p.waitForTimeout(500);
    await p.locator('[data-pushopen]').click(); await p.waitForTimeout(400);
    check(/notifications/i.test(await p.locator('#push-box').innerText()), 'Settings opens the phone notifications box');
  });
  LIMITED = true;
  await session(b, true, async (p, calls) => {          // limited manager (Kameron): sees it all, only team logins + approve
    await p.goto('http://localhost:' + PORT + '/' + (process.env.COPY || 'login') + '/#closer'); await p.waitForTimeout(3000);
    check(await p.evaluate(() => document.body.classList.contains('lim')), 'Limited manager: page is in limited mode');
    check(await p.locator('#lim-note').isVisible(), 'Limited manager: sees the note saying what he can do');
    check(await p.locator('[data-act]:visible').count() === 0, 'Limited manager: no closer outcome buttons');
    await p.locator('#a-closer [data-czv=next]').click().catch(() => {}); await p.waitForTimeout(300);
    await p.locator('#a-closer [data-open]').first().click().catch(() => {}); await p.waitForTimeout(500);
    check(await p.locator('[data-approve]:visible').count() > 0, 'Limited manager: can still approve a preview');
    check(!calls.some(c => c.action === 'cz2Lock'), 'Limited manager: opening a lead doesn\'t lock it for the closers');
    check(await p.locator('#sync-btn').isHidden(), 'Limited manager: no Sync button');
    await p.evaluate(() => document.querySelector('#tabs button[data-tab=team]').click()); await p.waitForTimeout(400);
    check(await p.locator('#d-user summary').isVisible(), 'Limited manager: can create a login');
    await p.evaluate(() => document.querySelector('#tabs button[data-tab=training]').click()); await p.waitForTimeout(300);
    check(await p.locator('#d-train').isHidden(), 'Limited manager: can\'t add training');
    await p.evaluate(() => document.querySelector('#tabs button[data-tab=events]').click()); await p.waitForTimeout(300);
    check(await p.locator('#d-event').isHidden(), 'Limited manager: can\'t add group calls');
  });
  LIMITED = false;
  await b.close(); srv.close();
  console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
