// Objection finder checks (3 Dec 2026): search, chips, wiring on the lead card and the Nuvora screen. Run: node tests/objections.test.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), fails = [];
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails.push(what); };
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 390, height: 800 } });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  for (const dir of ['login', 'login-test']) {
    await pg.setContent('<style>:root{--accent:#e0531f;--soft:#667}</style><div id="x"></div>');
    await pg.addScriptTag({ content: fs.readFileSync(path.join(ROOT, dir, 'objections.js'), 'utf8') });
    await pg.evaluate(() => { document.getElementById('x').innerHTML = MSObj.html('trades') + MSObj.html('nuvora'); MSObj.wire(document); });
    const q = async (set, text) => { await pg.evaluate(s => { const d = document.querySelector('details[data-ob=' + s + ']'); d.open = true; }, set); const i = pg.locator('details[data-ob=' + set + '] input'); await i.fill(text); return (await pg.locator('details[data-ob=' + set + '] .ob-say').innerText().catch(() => '')); };
    check((await q('trades', 'cheaper')).includes('What\'s one job worth to you'), dir + ': "cheaper" gives the cheaper answer');
    check((await q('trades', 'wix')).includes('how far have you got'), dir + ': "wix" gives the Wix answer');
    check((await q('trades', 'how much')).includes('£500 one-off with the first year') && (await pg.locator('details[data-ob=trades] .ob-say').innerText()).includes('£10 a month'), dir + ': price answer has both prices');
    check((await q('nuvora', 'agency')).includes('within 5 minutes'), dir + ': Nuvora agency answer');
    await pg.locator('details[data-ob=trades] input').fill('zzzz');
    check((await pg.locator('details[data-ob=trades] .ob-none').count()) === 1, dir + ': no match says so');
    await pg.locator('details[data-ob=trades] input').fill('');
    check((await pg.locator('details[data-ob=trades] .ob-chips button').count()) === (await pg.evaluate(() => MSObj.sets.trades.length)), dir + ': empty search lists every objection');
    await pg.locator('details[data-ob=trades] .ob-chips button').nth(2).click();
    check((await pg.locator('details[data-ob=trades] .ob-say').innerText()).includes('best position'), dir + ': tapping a chip shows it');
    const sw = await pg.evaluate(() => document.documentElement.scrollWidth); check(sw <= 390, dir + ': fits a phone (no sideways scroll)');
    const html = fs.readFileSync(path.join(ROOT, dir, 'index.html'), 'utf8'), nv = fs.readFileSync(path.join(ROOT, dir, 'nuvora.js'), 'utf8');
    check(html.includes("MSObj.html('trades')") && html.includes('objections.js?v='), dir + ': lead card + script include in place');
    check(nv.includes("MSObj.html('nuvora')"), dir + ': Nuvora screen in place');
  }
  check(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
