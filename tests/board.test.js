// First week rules + team board (24 Dec). Made-up people, no network. node tests/board.test.js [screenshot folder]
const fs = require('fs'), path = require('path'), http = require('http'), { chromium, devices } = require('playwright');
const ROOT = path.join(__dirname, '..'), COPY = process.env.COPY || 'login', SHOTS = process.argv[2] || '';
const fails = [], check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
/* ---- backend ---- */
const DAY = 864e5, now = Date.now(), log = []; let users = [], ppl = [], props = {}, patches = {};
const G = { sheet_: () => ({ getLastRow: () => log.length + 1, getRange: () => ({ getValues: () => log }) }), cleanEmail_: e => String(e || '').trim().toLowerCase(), table_: () => users,
  Utilities: { formatDate: (d, tz, f) => { const x = new Date(d); return f === 'u' ? String(x.getUTCDay() || 7) : f === 'H' ? '12' : f === 'm' ? '0' : f === 's' ? '0' : x.toISOString(); } },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) }, pipeGet_: q => ppl.filter(p => !/stage=in/.test(q) || ['onboarded', 'trial'].includes(p.stage)),
  sbFetch_: (m, u, b) => { patches[u.split('eq.')[1]] = b; return { code: 204 }; }, pipeEvent_() {}, isStaff_: u => /admin|manager/i.test(u.Role),
  userColSet_: (e, c, v) => { users.find(u => u.Email === e)[c] = v; } };
const api = new Function(...Object.keys(G), fs.readFileSync(ROOT + '/portal-script/Onboard.gs', 'utf8') + ';return {onbWeekOne_,onbBoard_,onbWeek1_};')(...Object.values(G));
const add = (id, calls, convos, o = {}) => { const e = id + '@example.com'; users.push(Object.assign({ Email: e, Name: id[0].toUpperCase() + id.slice(1) + ' Example', Role: 'Rep', Status: 'Active', Contract: '' }, o.user));
  if (o.login != null) ppl.push({ id, email: e, stage: o.stage || 'trial', flag: o.flag || null, login_at: new Date(now - o.login * DAY).toISOString() });
  for (let i = 0; i < calls; i++) log.push([new Date(now - 60000 - i * 20000), e, 'AI receptionist', id + i + ' · ' + (i < convos ? 'Not interested' : 'No answer')]); };
const flag = id => (patches[id] || {}).flag;
add('jordan', 30, 9); add('harvey', 0, 0, { user: { Role: 'Admin' } }); add('fin', 12, 4, { user: { Role: 'Manager' } });
add('pass', 250, 50, { login: 3 }); add('nochat', 260, 40, { login: 3 }); add('fast', 500, 100, { login: 5 });
add('late', 100, 30, { login: 8 }); add('gone', 100, 30, { login: 15 }); add('wait', 0, 0, { login: 9, stage: 'onboarded', user: { Contract: 'Waiting' } });
add('signed', 40, 10, { login: 9, user: { Contract: 'Signed', 'Week start': new Date(now - 2 * DAY) } }); add('stuck', 5, 1, { login: 6, flag: 'stuck' });
log.sort((a, b) => a[0] - b[0]);   // the real Log is oldest first
api.onbWeekOne_();
check(flag('pass') === 'passed_week1', '250 calls + 50 conversations passes straight away'); check(flag('nochat') === undefined, '260 calls but 40 conversations: not passed, still in week one');
check(flag('fast') === 'fast_track', '500 + 100 = fast track'); check(flag('late') === 'missed_week1', 'day 8, under 250 = trial zone'); check(flag('gone') === 'due_to_go', 'day 15, never passed = due to go');
check(flag('wait') === undefined, 'contract waiting for 9 days: clock not running'); check(flag('signed') === undefined, 'signed 2 days ago: still in week one, not judged on the login date'); check(!('stuck' in patches), 'hourly "stuck" flag left alone');
check(props.ONB_BEAT === '500', 'new best score becomes the one to beat');
ppl.forEach(p => { if (patches[p.id] && patches[p.id].flag) p.flag = patches[p.id].flag; });
const T = api.onbBoard_({ Email: 'jordan@example.com', Role: 'Rep' }), N = api.onbBoard_({ Email: 'signed@example.com', Role: 'Rep' }), W = api.onbBoard_({ Email: 'wait@example.com', Role: 'Rep' });
check(T.mode === 'team' && T.rows[0].name === 'Fast E.' && T.rows.some(r => r.me && r.calls === 30), 'current rep: whole board, sorted, own row marked');
check(!/@|check|Contract/.test(JSON.stringify(T)), 'board has no emails or checks in it'); check(T.rows.some(r => r.name === 'Fin E.') && !T.rows.some(r => r.name === 'Harvey E.'), 'admins only show if they made calls');
check(N.mode === 'new' && !N.rows && N.me.calls === 40, 'new starter gets only their own numbers'); check(W.mode === 'new' && W.me.waiting, 'waiting on contract: told the week hasn\'t started');
check(api.onbBoard_({ Email: 'pass@example.com', Role: 'Rep' }).mode === 'team', 'passed: the full board opens');
/* ---- page ---- */
const srv = http.createServer((q, s) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f += '/index.html'; if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }[path.extname(f)] || 'text/html' }); s.end(fs.readFileSync(f)); }).listen(8794);
const ME = { ok: true, admin: false, manager: false, hasPassword: true, offers: ['AI Receptionist'], offersSet: true, user: { name: 'Sam Example', email: 's@example.com', role: 'Rep' }, mine: { previews: 0, sales: 0, pending: 0, cleared: 0, paidOut: 0 }, rank: 2, boardSize: 5, memberNo: 9, joined: '24 Dec 2026', training: [], events: [],
  leaderboard: [{ rank: 1, name: 'Jordan E.', role: 'Rep', previews: 2, sales: 0 }, { rank: 2, name: 'Sam E.', role: 'Rep', previews: 0, sales: 0, me: true }],
  dash: { callsToday: 0, streak: 0, best: 0, previewsWeek: 0, callbacksDue: 0, teamCallsToday: 12, feed: [{ who: 'Jordan', what: 'booked a preview', ago: 5 }], week: ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => ({ d, n: 0, na: 0, ans: 0, no: 0, cb: 0, yes: 0 })) } };
(async () => { const b = await chromium.launch();
  for (const [name, reply, dev] of [['new', N, 'iPhone 13'], ['team', T, 'iPhone 13'], ['team-desk', T, 'Desktop Chrome'], ['old', { ok: false, error: 'Unknown action.' }, 'Desktop Chrome']]) {
    const c = await b.newContext(Object.assign({}, devices[dev])), errs = [];
    await c.addInitScript(() => localStorage.setItem('maystone.session', 'x'));
    await c.route('**/*', r => { const u = r.request().url(); if (u.startsWith('http://localhost')) return r.continue(); if (!/script\.google/.test(u)) return r.abort(); let q = {}; try { q = JSON.parse(r.request().postData()); } catch (e) {}
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(q.action === 'me' ? ME : q.action === 'onbBoard' ? reply : q.action === 'nvMe' ? { ok: true, on: false } : { ok: true, modules: [], videos: [], events: [], callbacks: [], passMark: 8 }) }); });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('http://localhost:8794/' + COPY + '/'); await p.waitForSelector('.dx-hero', { timeout: 8000 }); await p.waitForTimeout(900);
    const box = p.locator('#bd-box');
    if (name === 'old') { check(await box.count() === 0 && await p.locator('.dx-ticker').isVisible(), 'backend not updated yet: page unchanged'); }
    else { const t = await box.innerText();
      if (name === 'new') check(/day 3 of 7/i.test(t) && /210 more calls and 40 more conversations/.test(t) && !(await p.locator('.dx-ticker').isVisible()) && !(await p.locator('.dx-podium').isVisible()), 'new starter home: own progress, team numbers hidden');
      else check(/Fast E\./.test(t) && /New/.test(t), name + ' home: top of the board shows');
      if (SHOTS) await box.screenshot({ path: SHOTS + '/board-' + name + '.png' });
      await p.locator('[data-go="board"]:visible').first().click().catch(() => {}); await p.waitForTimeout(400);
      if (name !== 'new') check(/Jordan E\./.test(await p.locator('#bd-box').innerText()), name + ' Leaderboard page: full board');
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + ': no sideways scroll'); }
    check(!errs.length, name + ': no script errors ' + (errs[0] || '')); await c.close(); }
  await b.close(); srv.close(); console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASSED'); process.exit(fails.length ? 1 : 0); })();
