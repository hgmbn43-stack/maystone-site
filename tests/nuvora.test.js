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
  await ctx.addInitScript(() => { try { localStorage.setItem('maystone.session', 'test-session-not-real'); localStorage.removeItem('maystone.nv'); localStorage.removeItem('maystone.offer'); localStorage.removeItem('maystone.acx'); } catch (e) {} });
  await ctx.route('**/*', async r => {
    const u = r.request().url();
    if (u.startsWith('http://localhost:' + PORT)) return r.continue();
    if (!u.includes('script.google.com')) return r.abort();
    const q = JSON.parse(r.request().postData() || '{}'); let out = { ok: true };
    if (q.action === 'me') out = { ok: true, admin, manager: false, hasPassword: true, user: { name: admin ? 'Harvey Matthews' : 'Dylan Test', email: 'test@example.com', role: admin ? 'Admin' : 'Rep' }, mine: { previews: 0, sales: 0, pending: 0, cleared: 0, paidOut: 0 }, training: [], events: [], dash: { week: [{ d: 'Mon', n: 0 }], feed: [], previewsToday: 0, callsToday: 0 }, leaderboard: [{ name: 'Kyle Test', role: 'Rep', previews: 3, sales: 0, rank: 1 }, { name: 'Dylan Test', role: 'Rep', previews: 1, sales: 0, rank: 2, me: true }], rank: 2 };
    if (q.action === 'leads') out = { ok: true, leads: [] };
    if (q.action === 'academy') out = { ok: true, passMark: 8, modules: [], videos: [] };
    if (q.action === 'adminOverview') out = { ok: false };
    if (q.action === 'adminPreviews') out = { ok: true, previews: [] };
    if (q.action === 'cz2List') out = { ok: true, now: Date.now(), me: 'Harvey', counts: {}, labels: {}, rows: [], grabs: [], others: [], closers: [], admin: true };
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
// 2 Dec: offers are picked at the start. Switch offer -> Nuvora -> Leads.
async function toNuvora(p) { if (await p.locator('.ms-pick').count() === 0) { await p.locator('[data-repick]').first().click(); await p.waitForTimeout(300); } await p.locator('.ms-pick [data-offer="nuvora"]').click(); await p.waitForTimeout(500); await p.locator('[data-go="leads"]').first().click(); }
(async () => {
  const b = await chromium.launch();
  const U = 'http://localhost:' + PORT + '/login-test/?demo';
  // Tuesday 1 Dec 2026, 18:00 UK = 13:00 New York, 10:00 Los Angeles
  await run(b, false, async p => {
    await p.goto(U); await p.waitForTimeout(2500);
    check(await p.locator('.ms-pick [data-offer]').count() === 2 && await p.locator('[data-go]').count() === 0, 'a rep on two offers picks an offer first (2 Dec)');
    await p.locator('.ms-pick [data-offer="trades"]').click(); await p.waitForTimeout(600);
    check(await p.locator('[data-go="nuvora"]').count() === 0, 'no separate Nuvora menu item any more');
    check(await p.locator('#ms-main [data-repick]').count() === 1 && /hgm leads/i.test(await p.locator('.ms-offer-strip').first().innerText()), 'home says which offer you\'re in, with a Switch offer button');
    await p.locator('[data-go="leads"]').first().click(); await p.waitForTimeout(800);
    check(await p.locator('[data-offer]').count() === 0 && await p.locator('[data-repick]').count() === 1, 'Leads has no in-page switch any more, just Switch offer');
    check(await p.locator('#ms-leads').count() === 1, 'trades call list shows by default');
    await toNuvora(p); await p.waitForTimeout(900);
    check(/Nuvora Scaling/.test(await p.locator('.nv-hero').innerText()), 'Nuvora screen says who you\'re calling for');
    const n = await p.locator('.nv-row').count();
    check(n >= 4, 'callable clinics listed (' + n + ')');
    await p.screenshot({ path: '/tmp/nv_list.png' });
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Nuvora screen fits the phone (no sideways scroll)');
    if (/login-test/.test(p.url())) {   // 1 Dec: new outcomes (test copy first)
      await p.locator('.nv-row').first().click(); await p.waitForTimeout(400);
      await p.locator('[data-nv="dial"]').click(); await p.waitForTimeout(3500);
      check(/Try with reception/i.test(await p.locator('.nv-dial [data-nvsay]').innerText().catch(() => '')), '3 Dec: the reception line to try shows in the dialling panel');
      if (process.env.SHOT) { await p.evaluate(() => { const h = document.querySelector('[data-nvhint]'); h.innerHTML = '<b>We\'ve already got a marketing agency</b><span class="nvh">“makes sense. are they calling enquiries back within 5 minutes? that\'s usually where bookings get lost. worth a look with fred.”</span>'; h.hidden = false; }); await p.evaluate(() => document.querySelector('.nv-dial').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await p.screenshot({ path: process.env.SHOT }); }
      check(/From their website · Ads running/i.test(await p.locator('.nv-site').innerText().catch(() => '')) && /Podium/.test(await p.locator('.nv-site').innerText().catch(() => '')), '3 Dec: lead card shows what their website showed');
      check(await p.locator('[data-nvl-on]').count() === 1 && await p.locator('details.ob[data-ob="nuvora"]').count() === 1, '3 Dec: Live help switch + objection finder on the call screen');
      await p.locator('[data-nv="hang"]').click(); await p.waitForTimeout(400);
      check(await p.locator('[data-nvreach]').count() === 0, '3 Dec: practice calls do not ask who you got to (not counted)');
      check(await p.locator('[data-nvs="Owner not in – email"]').count() === 1 && await p.locator('[data-nvs="Call back – decision-maker"]').count() === 1, 'both new outcomes on the Call now screen');
      await p.locator('[data-nvs="Owner not in – email"]').click(); await p.waitForTimeout(900);
      await p.locator('[data-emf="name"]').fill('Dr Test Example'); await p.locator('[data-emf="to"]').fill('test@example.com');
      await p.locator('[data-nv="save"]').click(); await p.waitForTimeout(300);
      check(/Preview the email/.test(await p.locator('.nv-msg').innerText()), 'email outcome needs a preview before it sends');
      await p.locator('[data-nv="empreview"]').click(); await p.waitForTimeout(500);
      const pv = await p.locator('.nv-mail').innerText();
      check(/Unsubscribe/.test(pv) && /BN43 5GQ/.test(pv) && /Following up on my call/.test(pv) && !/\$\d/.test(pv), 'email preview has honest subject, postal address, unsubscribe, no prices');
      check(await p.locator('[data-nvwhenbox]').isVisible() && /Call back /.test(await p.locator('[data-nvwhenbox] .nv-picked').innerText()), 'call-back pre-filled 2 working days ahead');
      await p.locator('[data-nv="emsend"]').click(); await p.waitForTimeout(3500);
      await p.locator('[data-nv="close"]').click().catch(() => {}); await p.waitForTimeout(400);
      check(!/emailed · ask for Dr Test Example/.test(await p.locator('.nv-list').innerText().catch(() => '')), '2 Dec: emailed lead leaves Call now');
      await p.locator('[data-nvt="cbs"]').click(); await p.waitForTimeout(300);
      check(/emailed · ask for Dr Test Example/.test(await p.locator('.nv-list').innerText()), 'emailed lead shows ask-for in Call-backs');
      await p.locator('[data-nvt="now"]').click(); await p.waitForTimeout(300);
      await p.locator('.nv-row').nth(1).click(); await p.waitForTimeout(400);
      await p.locator('[data-nv="dial"]').click(); await p.waitForTimeout(3500); await p.locator('[data-nv="hang"]').click(); await p.waitForTimeout(400);
      await p.locator('[data-nvs="Call back – decision-maker"]').click(); await p.waitForTimeout(900);
      await p.locator('[data-nv="save"]').click(); await p.waitForTimeout(300);
      check(/time|spoke/i.test(await p.locator('.nv-msg').innerText()), 'decision-maker outcome needs a time and who they spoke to');
      await p.locator('[data-dm="spoke"]').fill('Ashley, front desk'); await p.locator('[data-dm="owner"]').fill('Jen Test');
      await p.waitForSelector('[data-cbslot]'); await p.locator('[data-cbslot]').nth(3).click();
      await p.locator('[data-nv="save"]').click(); await p.waitForTimeout(3500);
      await p.locator('[data-nv="close"]').click().catch(() => {}); await p.waitForTimeout(400);
      await p.locator('[data-nvt="cbs"]').click(); await p.waitForTimeout(300);
      check(/ask for Jen Test/.test(await p.locator('.nv-list').innerText()), 'decision-maker call-back shows ask-for in Call-backs');
      await p.locator('[data-nvt="now"]').click(); await p.waitForTimeout(300);
      check(/0\s*booked/i.test(await p.locator('[data-fun]').innerText()), 'neither new outcome counts as a booking');
    }
    check(/dials/i.test(await p.locator('[data-fun]').innerText()) && await p.locator('.nv-tier').count() >= 1, 'today strip + tier badges show');
    await p.locator('.nv-row').first().click(); await p.waitForTimeout(300);
    await p.locator('[data-nv="dial"]').click(); await p.waitForTimeout(600);
    check(/Ringing/.test(await p.locator('[data-nvstate]').innerText()), 'practice call rings');
    await p.waitForTimeout(3200);
    check(/Connected/.test(await p.locator('[data-nvstate]').innerText()), 'practice call connects with a timer');
    await p.screenshot({ path: '/tmp/nv_call.png' });
    await p.locator('[data-nv="hang"]').click(); await p.waitForTimeout(400);
    await p.locator('[data-nvs="Booked"]').click(); await p.waitForTimeout(500);
    check(await p.locator('.nv-slot.taken').count() >= 1 || await p.locator('.nv-days button').count() > 1, 'shared calendar loads with days and slots');
    await p.locator('[data-nv="save"]').click(); await p.waitForTimeout(300);
    check(/free slot/.test(await p.locator('.nv-msg').innerText()), 'Booked needs a slot');
    await p.locator('.nv-slot[data-slot]').first().click();
    await p.locator('[data-nv="save"]').click(); await p.waitForTimeout(300);
    check(/who you spoke to/.test(await p.locator('.nv-msg').innerText()), 'Booked needs the call brief');
    await p.locator('[data-bk="spoke"] [data-v="Owner"]').click(); await p.locator('[data-bk="room"] [data-v="Quiet days"]').click();
    await p.locator('[data-bk="source"] [data-v="Instagram"]').click(); await p.locator('[data-bk="source"] [data-v="Word of mouth"]').click();
    await p.locator('[data-bt="why"]').fill('Mondays are dead, wants more skin bookings');
    await p.screenshot({ path: '/tmp/nv_book.png', fullPage: true });
    await p.locator('[data-nv="save"]').click(); await p.waitForTimeout(900);
    check(await p.locator('.nv-card').count() === 1, 'after saving, the next clinic opens ready to call');
    await p.locator('[data-nv="close"]').click(); await p.waitForTimeout(200);
    await p.locator('[data-nvt="booked"]').click(); await p.waitForTimeout(700);
    const bk = await p.locator('.nv-bk').first().innerText();
    check(/13:00|13:30|14:00|1[4-9]:[03]0|20:[03]0/.test(bk), 'rep sees the booking with its UK time');
    await p.locator('.nv-bkd summary').first().click();
    check(/Instagram, Word of mouth/.test(await p.locator('.nv-bkd').first().innerText()), 'the brief is saved with the booking');
    const tc = await p.locator('[data-teamcal]').innerText();
    check(/You/.test(tc) && /(Kyle|Anil)/.test(tc), 'team calendar shows everyone\'s booked slots');
    await p.screenshot({ path: '/tmp/nv_booked.png', fullPage: true });
    await p.locator('[data-nvt="now"]').click(); await p.waitForTimeout(300);
    await p.locator('.nv-row', { hasText: ', GA' }).first().click(); await p.waitForTimeout(300);   // an Eastern clinic, so Gabriel's 3pm UK slot is in their hours
    await p.locator('[data-nvs="Call back"]').click(); await p.waitForTimeout(500);
    await p.locator('[data-cbday="1"]').click(); await p.waitForTimeout(200);
    check(await p.locator('.nv-hr').count() === 14, 'call-back calendar shows 8am–9pm hour rows (' + await p.locator('.nv-hr').count() + ')');
    check(/Gabriel/.test(await p.locator('.nv-cal').innerText()), 'the lads\' call-backs show on it');
    check(await p.locator('.nv-slot.shut').count() > 0, 'times the clinic is shut are greyed out');
    await p.locator('[data-cbslot]').nth(2).click();
    await p.screenshot({ path: '/tmp/nv_cb.png', fullPage: true });
    await p.locator('[data-nv="save"]').click(); await p.waitForTimeout(700);
    const tags = await p.locator('.nv-list').innerText().catch(() => '');
    const all = tags + await p.locator('#nv-root').innerText();
    check(/🕑 \w{3} \d{2}:\d{2}|Call back/.test(all), 'call-back saved with its time on the lead');
    // 2 Dec: No answer moves a lead to Follow-ups (next touch tomorrow), so Call now only shows who's due
    await p.waitForTimeout(3000); await p.locator('[data-nv="close"]').click().catch(() => {}); await p.waitForTimeout(400);
    await p.locator('[data-nvt="now"]').click(); await p.waitForTimeout(300);
    const fuName = (await p.locator('.nv-row b').first().innerText()).replace(/^[ABC]/, '').replace('✉️ emailed', '').trim();
    await p.locator('.nv-row').first().click(); await p.waitForTimeout(300);
    await p.locator('[data-nvs="No answer"]').click(); await p.locator('[data-nv="save"]').click(); await p.waitForTimeout(3500);
    await p.locator('[data-nv="close"]').click().catch(() => {}); await p.waitForTimeout(400);
    check(!(await p.locator('.nv-list').innerText().catch(() => '')).includes(fuName), '2 Dec: no-answer lead leaves Call now (' + fuName + ')');
    await p.locator('[data-nvt="follow"]').click(); await p.waitForTimeout(300);
    const fu = await p.locator('.nv-list').innerText().catch(() => '');
    check(fu.includes(fuName) && /Touch 2/.test(fu), '2 Dec: it waits in Follow-ups for touch 2');
    await p.screenshot({ path: '/tmp/nv_followups.png', fullPage: true });
    await p.locator('[data-go="board"]').first().click(); await p.waitForTimeout(600);
    check(/points/.test(await p.locator('#ms-main').innerText()), 'leaderboard ranks on points across offers');
    await p.locator('[data-go="tasks"]').first().click(); await p.waitForTimeout(1200);
    const ac = await p.locator('#ms-main').innerText();
    check(/Nuvora training/.test(ac) && /Sales skills/.test(ac), 'Academy shows Nuvora role track + Sales skills');
    check(/Pain points and the numbers/.test(ac) && /Objections/.test(ac), 'Nuvora track has the 5 new modules');
    await p.locator('[data-mod="X-NV1"]').first().click(); await p.waitForTimeout(800);
    check(/follow-up problem/.test(await p.locator('.ac-lesson').innerText()), 'Nuvora module 1 opens with Taiwo\'s offer');
    await p.locator('[data-go2="course"]').first().click(); await p.waitForTimeout(900);
    await p.locator('[data-mod="X-SK1"]').click(); await p.waitForTimeout(800);
    check(/myth/.test(await p.locator('.ac-lesson').innerText()), 'tone module flags the 93% myth');
    await p.locator('[data-start="X-SK1"]').click(); await p.waitForTimeout(500);
    for (const a of [1, 1, 1, 1, 1, 2]) { await p.locator('[data-opt="' + a + '"]').click(); await p.waitForTimeout(350); }
    await p.locator('[data-submit]').click(); await p.waitForTimeout(800);
    check(/Perfect score|Passed/.test(await p.locator('.ac-res').innerText()), 'skills test marks and passes');
  }, '2026-12-01T18:00:00Z');
  await run(b, false, async p => {
    await p.goto(U); await p.waitForTimeout(2500); if (await p.locator('.ms-pick [data-offer="trades"]').count()) { await p.locator('.ms-pick [data-offer="trades"]').click(); await p.waitForTimeout(500); }
    await p.locator('[data-go="leads"]').first().click(); await p.waitForTimeout(500);
    await toNuvora(p); await p.waitForTimeout(900);
    check(/Calls closed/.test(await p.locator('.nv-hero').innerText()), 'after 22:00 UK the dialler says calls are closed');
    check(await p.locator('[data-nvt="now"] em').innerText() === '0', 'and no lead is callable');
  }, '2026-12-01T22:30:00Z');
  await run(b, true, async p => {
    await p.goto(U); await p.waitForTimeout(2500); if (await p.locator('.ms-pick [data-offer="trades"]').count()) { await p.locator('.ms-pick [data-offer="trades"]').click(); await p.waitForTimeout(500); }
    await p.evaluate(() => { window.MSBridge.admin = () => ({ users: [{ name: 'Anil Test', email: 'a@x', role: 'Rep', status: 'Active' }, { name: 'Gabriel Test', email: 'g@x', role: 'Rep', status: 'Active' }, { name: 'Kyle Test', email: 'k@x', role: 'Rep', status: 'Active' }, { name: 'Dylan Test', email: 'd@x', role: 'Rep', status: 'Active' }] }); });
    await p.locator('[data-tab="nuvora"]').click(); await p.waitForTimeout(1500);
    const t = await p.locator('#a-nuvora').innerText();
    check(/Who's on Nuvora/.test(t) && /Calls booked with Fred/.test(t), 'admin pane has team switches and bookings');
    check(await p.locator('#a-nuvora .nv-sw.on').count() === 3, 'Anil, Gabriel, Kyle on; Dylan off');
    await p.locator('#a-nuvora [data-swn="Dylan Test"]').click(); await p.waitForTimeout(300);
    check(await p.locator('#a-nuvora .nv-sw.on').count() === 4, 'one tap puts someone on Nuvora');
    check(/Team calendar/.test(await p.locator('#a-nuvora').innerText()), 'admin sees the team calendar');
    const at = await p.locator('#a-nuvora').innerText();
    check(/Live today/.test(at) && /23 dials/.test(at) && /Google Calendar invites/.test(at), 'admin has the live board and calendar invite settings');
    await p.waitForSelector('[data-lines] table', { timeout: 5000 }).catch(() => {});
    await p.waitForSelector('[data-coachbox] table', { timeout: 5000 }).catch(() => {});
    check(/Example day/.test(await p.locator('[data-coachbox]').innerText().catch(() => '')) && /did the talking/i.test(await p.locator('[data-coachbox]').innerText().catch(() => '')), '3 Dec: admin has the coach summary');
    check(/Reception lines/.test(at) && /Past reception/i.test(await p.locator('[data-lines]').innerText().catch(() => '')), '3 Dec: admin has the reception lines table');
    await p.screenshot({ path: '/tmp/nv_admin.png', fullPage: true });
  }, '2026-12-01T18:00:00Z');
  await b.close(); srv.close();
  console.log(fails.length ? fails.length + ' failed' : 'All checks passed'); process.exit(fails.length ? 1 : 0);
})();
