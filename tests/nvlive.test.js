// Live help checks (3 Dec 2026). The real speech model can't be downloaded here, so the worker is faked:
// this checks the phrase matching, that call audio reaches the worker, that a pop-up shows, that silence is skipped,
// and that everything stops on hang-up. Run: node tests/nvlive.test.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), fails = [];
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const dir of ['login', 'login-test']) {
    const pg = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
    await pg.route('http://maystone.test/**', r => r.fulfill({ contentType: 'text/html', body: '<style>:root{--accent:#e0531f;--soft:#667}</style><div id="x"></div>' }));
    await pg.goto('http://maystone.test/');
    await pg.evaluate(() => {   // fake speech model: says whatever window.SAY holds
      window.SENT = 0; window.SAY = '';
      window.Worker = function () { const w = this; setTimeout(() => w.onmessage({ data: { type: 'ready' } }), 50);
        this.postMessage = (m) => { if (m.type === 'asr') { window.SENT++; window.LEN = m.audio.length; window.WHO = (window.WHO || []).concat(m.who); setTimeout(() => w.onmessage({ data: { type: 'text', who: m.who, text: m.who === 'rep' ? (window.REPSAY || '') : window.SAY, ms: 300 } }), 30); } };
        this.terminate = () => {}; };
      try { localStorage.setItem('maystone.nvlive', 'on'); } catch (e) {}
    });
    for (const f of ['objections.js', 'nvlive.js']) await pg.addScriptTag({ content: fs.readFileSync(path.join(ROOT, dir, f), 'utf8') });
    const m = t => pg.evaluate(t => MSLive.match(t), t);
    check((await m("Can you just send me an email with some info?")).includes('Just send me an email'), dir + ': "send me an email" heard');
    check((await m("We already have an agency that does all that")).includes("We've already got a marketing agency"), dir + ': agency heard');
    check((await m("Honestly we're pretty much fully booked right now")).includes("They say they're full"), dir + ': fully booked heard');
    check((await m("How much does something like that cost?")).includes('How much is it?'), dir + ': price heard');
    check((await m("She's with a patient at the moment")).indexOf("She's not in / with a patient") === 0, dir + ': with a patient -> the reception sidestep');
    check((await m("Sorry, what's this regarding?"))[0] === "What's it regarding?", dir + ': what is this regarding heard');
    check((await m("Can I ask who's calling?"))[0] === "Who's calling?", dir + ': who is calling heard');
    check((await m("Honestly she's not interested in that"))[0] === "She won't be interested", dir + ': the more exact match wins ("she\'s not interested" over "not interested")');
    check((await m("We use Podium for all our texting"))[0] === "We already use software / Podium", dir + ': software heard');
    check((await m("I'm the office manager, you can talk to me"))[0] === "I handle that / I'm the manager", dir + ': manager heard');
    check((await m("We don't accept sales calls")).indexOf("We don't take sales calls") === 0, dir + ': no sales calls heard');
    check((await m("We tried something like this before and it didn't work")).indexOf("Tried it before / burned by agencies") > -1, dir + ': tried before heard');
    check((await m("Hi, thanks for calling Glow Med Spa, how can I help you today?")).length === 0, dir + ': normal greeting pops nothing');
    check((await m("Yes, we are taking new patients")).length === 0, dir + ': "taking new patients" pops nothing');
    check((await m("Is that a business email you need?")).length === 0, dir + ': the word email alone pops nothing');
    const nt = l => pg.evaluate(l => MSLive.note(l), l);
    const n1 = await nt([{ who: 'clinic', text: "Hi, this is Jessica. We're pretty much fully booked." }, { who: 'rep', text: 'No worries, is the owner around?' }, { who: 'clinic', text: 'Call back Thursday after 3pm and ask for Sarah.' }]);
    check(/Pushback: They say they're full/.test(n1) && /thursday after 3pm/.test(n1) && /Sarah/.test(n1) && /Jessica/.test(n1), dir + ': auto-note has pushback, the time and names (' + n1 + ')');
    check(!/Pushback/.test(await nt([{ who: 'rep', text: 'Are you fully booked at the moment?' }])), dir + ': the rep saying an objection word is not counted as pushback');
    check((await nt([{ who: 'clinic', text: 'Sure, one moment.' }])) === '[auto] No pushback heard.', dir + ': no pushback says so');
    check((await nt([])) === '', dir + ': nothing heard = no note');
    // switch + status on the call screen
    await pg.evaluate(() => { document.getElementById('x').innerHTML = MSLive.html(); });
    check(await pg.locator('[data-nvl-on]').isChecked(), dir + ': switch shows on (remembered on this laptop)');
    await pg.waitForTimeout(200);
    // a connected call: a tone stands in for the clinic's audio
    await pg.evaluate(() => { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(), d = c.createMediaStreamDestination(); g.gain.value = 0.3; o.connect(g); g.connect(d); o.start(); window.TONE = { c, d, g };
      window.SAY = 'we already have a marketing team'; window.REPSAY = 'hi is the owner around'; MSLive.onCall({ getRemoteStream: () => d.stream, getLocalStream: () => d.stream }); });
    await pg.waitForTimeout(4200);
    check(await pg.evaluate(() => SENT) >= 1, dir + ': call audio reaches the speech model');
    check(await pg.evaluate(() => LEN) >= 16000, dir + ': sends at least a second of 16 kHz audio');
    const pop = await pg.locator('.nvl-pop').innerText().catch(() => '');
    check(pop.includes('within 5 minutes'), dir + ': agency answer pops up');
    const before = await pg.evaluate(() => SENT); await pg.waitForTimeout(3000);
    check((await pg.locator('.nvl-pop').count()) === 1, dir + ': same objection does not pop again straight away');
    await pg.evaluate(() => { TONE.g.gain.value = 0; }); await pg.waitForTimeout(500); const s0 = await pg.evaluate(() => SENT); await pg.waitForTimeout(5500);
    check(await pg.evaluate(s0 => SENT - s0 <= 1, s0), dir + ': silence is not sent to the model');
    await pg.evaluate(() => { document.getElementById('x').insertAdjacentHTML('beforeend', '<div class="nv-dial"><div data-nvhint hidden></div></div>'); window.SAY = 'can you just send me an email'; TONE.g.gain.value = 0.3; });
    await pg.waitForTimeout(3500);
    check(/easier to see it for your clinic/.test(await pg.locator('[data-nvhint]').innerText().catch(() => '')) && await pg.locator('[data-nvhint]').isVisible(), dir + ': on the dialler the answer shows in the dialling panel, not a box');
    await pg.evaluate(() => MSLive.stop());
    check(await pg.evaluate(() => /Clinic: we already have a marketing team/.test(MSLive.transcript()) && /Rep: hi is the owner around/.test(MSLive.transcript())), dir + ': transcript has both sides, labelled, kept after hang-up for the Save');
    check(await pg.evaluate(() => WHO.indexOf('clinic') > -1 && WHO.indexOf('rep') > -1), dir + ': both sides are sent to the speech model');
    check(await pg.evaluate(() => /We've already got a marketing agency|A2/.test(MSLive.pops())), dir + ': which answer popped up is kept for the Save');
    check(await pg.evaluate(() => /Pushback: We've already got a marketing agency/.test(MSLive.autoNote())), dir + ': auto-note written from the call');
    await pg.evaluate(() => MSLive.clear()); check(await pg.evaluate(() => MSLive.transcript() === ''), dir + ': cleared after Save');
    check(await pg.evaluate(() => MSLive.state.ctx === null && MSLive.state.timer === null && MSLive.state.heard === ''), dir + ': hang-up stops listening and clears the text');
    const nv = fs.readFileSync(path.join(ROOT, dir, 'nuvora.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, dir, 'index.html'), 'utf8');
    check(nv.includes('MSLive.onCall(tx)') && nv.includes('MSLive.stop()') && nv.includes('MSLive.onPractice()') && nv.includes('MSLive.html()'), dir + ': dialler hooks in place');
    check(html.includes('nvlive.js?v='), dir + ': script included');
    check(errs.length === 0, dir + ': no page errors ' + errs.join(' | '));
    await pg.close();
  }
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
