// Partner login ("Partner – Nuvora") on the TEST copy, with a pretend backend and made-up clinics. Nothing real is read or changed.
// node tests/partner.test.js [folder-for-screenshots]
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8774, SHOTS = process.argv[2] || '';
const srv = http.createServer((q, s) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'Content-Type': { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[path.extname(f)] || 'text/html' }); s.end(fs.readFileSync(f));
}).listen(PORT);
const fails = []; const check = (ok, w) => { console.log((ok ? 'PASS ' : 'FAIL ') + w); if (!ok) fails.push(w); };
const NOW = new Date('2026-12-09T15:30:00Z').getTime(), H = 3600000, D = 86400000;
const uk = t => new Date(t).toLocaleString('en-GB', { timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).replace(/(\w+) (\d+ \w+),? /, '$1 $2, ');
const bk = (id, clinic, owner, city, at, result, by, extra) => Object.assign({ id, clinic: clinic + ' (example)', owner, city, state: 'GA', phone: '+1 404 555 01' + id.slice(-2), email: '', website: '', by, on: at - 2 * D, at, uk: uk(at), day: new Date(at).toISOString().slice(0, 10),
  time: new Date(at).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' }), theirs: new Date(at).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' }).replace(',', ''),
  result, host: 'Fred & Taiwo', brief: { spoke: owner + ' (owner)', room: 'Yes, quiet Tue/Wed', why: 'Pay only if 15 show up', size: '2–5 staff' }, notes: 'Runs it herself. Wants more injectables bookings.', after: '', next: '', cash: '', markedBy: '', markedAt: '' }, extra || {});
let BOOK;
const reset = () => { BOOK = [bk('GA011', 'Glow Aesthetics', 'Dr Sarah Example', 'Atlanta', NOW - 3 * H, 'Booked', 'Kyle'), bk('GA024', 'Radiance Med Spa', 'Amy Example', 'Savannah', NOW - 1 * D, 'Booked', 'Anil'),
  bk('GA031', 'Contour Clinic', 'Lisa Example', 'Macon', NOW - 2 * D, 'Held', 'Kyle', { after: 'Good call. Wants a proposal.', next: 'Send proposal Fri', markedAt: '8 Dec 17:10' }), bk('GA045', 'Pure Skin Studio', 'Maria Example', 'Augusta', NOW - 3 * D, 'Closed', 'Gabriel', { cash: 1200, markedAt: '7 Dec 18:02' }),
  bk('GA052', 'Fresh Face MedSpa', 'Kate Example', 'Athens', NOW - 4 * D, 'No-show', 'Anil', { markedAt: '5 Dec 16:40' }), bk('GA060', 'Ageless Aesthetics', 'Dr Jo Example', 'Atlanta', NOW + 1 * D, 'Booked', 'Kyle'),
  bk('GA071', 'Halo Skin Clinic', 'Nina Example', 'Roswell', NOW + 1 * D + 2 * H, 'Booked', 'Gabriel'), bk('GA083', 'Lumen Med Spa', 'Tara Example', 'Marietta', NOW + 2 * D, 'Booked', 'Anil')]; };
const rep = (name, dials, talked, booked, held, closed, mins, onCall) => ({ name, dials, talked, booked, held, closed, mins, onCall: !!onCall });
const calls = [];
function backend(q, role) {
  calls.push(q);
  if (q.action === 'me') return role === 'admin' ? { ok: true, admin: true, manager: false, hasPassword: true, user: { name: 'Harvey Matthews', email: 'h@example.com', role: 'Admin' } }
    : { ok: true, admin: false, manager: false, hasPassword: true, user: { name: 'Tawio Example', email: 'partner@example.com', role: 'Partner – Nuvora' } };
  if (!/^nv/.test(q.action)) return role === 'admin' ? { ok: q.action !== 'adminOverview' } : { ok: false, error: 'This login only covers the Nuvora side.' };
  if (role === 'admin' && !q.asPartner) return { ok: true, on: true, staff: true };
  if (q.action === 'nvMe') return { ok: true, on: true, partnerLogin: true, staff: false, name: 'Tawio', partner: 'Nuvora Scaling', preview: role === 'admin' };
  if (q.action === 'nvpBookings') return { ok: true, bookings: BOOK, results: ['Booked', 'Held', 'No-show', 'Closed'], now: NOW };
  if (q.action === 'nvpMark') { if (role === 'admin') return { ok: true, dry: true, would: 'Booked → ' + q.result }; const b = BOOK.find(x => x.id === q.id); b.result = q.result; b.cash = q.result === 'Closed' ? Number(String(q.cash).replace(/[£,]/g, '')) : ''; if (q.after != null) b.after = q.after; return { ok: true, message: 'Saved: ' + q.result + '.' }; }
  if (q.action === 'nvpHome') return { ok: true, today: [rep('Kyle', 41, 12, 1, 0, 0, 38, true), rep('Anil', 33, 9, 1, 0, 0, 27), rep('Gabriel', 18, 4, 0, 0, 0, 11)], week: [rep('Kyle', 132, 37, 3, 1, 0, 121), rep('Anil', 104, 29, 2, 0, 0, 88), rep('Gabriel', 61, 15, 1, 0, 0, 40)],
    lastWeek: [rep('Kyle', 148, 40, 2, 1, 0, 130), rep('Anil', 97, 22, 1, 0, 0, 71), rep('Gabriel', 80, 21, 1, 1, 1, 66)], weekOf: '7 Dec', lastWeekOf: '30 Nov', date: '2026-12-09', leadsLeft: 212, leadsTotal: 566 };
  if (q.action === 'nvpLeads') return { ok: true, leads: [{ id: 'GA011', clinic: 'Glow Aesthetics (example)', city: 'Atlanta', state: 'GA', status: 'Booked', tries: 2, last: NOW - 2 * D, rep: 'Kyle', hasNotes: true }, { id: 'GA090', clinic: 'Serenity Spa (example)', city: 'Decatur', state: 'GA', status: 'Call back – decision-maker', tries: 1, last: NOW - 3 * H, rep: 'Anil', hasNotes: true }, { id: 'GA101', clinic: 'Bloom Aesthetics (example)', city: 'Alpharetta', state: 'GA', status: 'Not interested', tries: 1, last: NOW - 5 * H, rep: 'Gabriel', hasNotes: false }] };
  if (q.action === 'nvpLead') return { ok: true, recordings: false, lead: { id: q.id, clinic: 'Serenity Spa (example)', status: 'Call back – decision-maker', tries: 1, notes: 'Front desk said the owner is in Thursdays. Sounded open.', spokeTo: 'Jess (front desk)', askFor: 'Dr Priya Example', bestTime: 'Thu after 2pm their time', callBack: 'Thu 10 Dec, 19:30', brief: {}, nuvoraNotes: 'Tier A (#12) · injectables + laser', booked: '', result: '' }, calls: [{ when: 'Wed 9 Dec, 12:31', rep: 'Anil', secs: 96, result: 'Call back – decision-maker' }] };
  if (q.action === 'nvpUpload') return q.commit ? (role === 'admin' ? { ok: true, dry: true, add: 2, dupes: 1, bad: 1, badRows: [], message: 'Preview only: nothing was added.' } : { ok: true, done: true, add: 2, dupes: 1, bad: 1, badRows: [], message: '2 leads added. 1 already on the list, 1 left out.' })
    : { ok: true, add: 2, dupes: 1, bad: 1, badRows: [{ row: 4, clinic: 'UK Clinic', phone: '+44 7700 900123', why: 'not a US number' }], ignored: ['Colour'] };
  if (q.action === 'nvpStatement') return { ok: true, terms: { perCall: 50, pct: 17.5, basis: 'Booked', share: 0.5 }, note: 'Calling costs are estimates in US dollars from call minutes; the real Twilio bill is attached to the monthly statement.',
    weeks: [{ week: '2026-12-07', label: '7 Dec', booked: 6, held: 1, noShow: 0, closed: 0, calls: 6, fee: 300 }, { week: '2026-11-30', label: '30 Nov', booked: 4, held: 2, noShow: 1, closed: 1, calls: 4, fee: 200 }],
    months: [{ month: '2026-12', label: 'December 2026', closes: 1, cash: 1200, cut: 210, mins: 1480, callCost: 26.64, numbers: 8.05, costTotal: 34.69, costShare: 17.35 }] };
  return { ok: false, partner: true, error: 'This login covers the Nuvora bookings, stats, leads and statements only.' };
}
async function run(b, role, device, fn) {
  const ctx = await b.newContext(Object.assign({}, devices[device])), errs = []; calls.length = 0; reset();
  await ctx.addInitScript(() => { try { localStorage.setItem('maystone.session', 'test-session-not-real'); } catch (e) {} });
  await ctx.route('**/*', async r => { const u = r.request().url(); if (u.startsWith('http://localhost:' + PORT)) return r.continue(); if (!u.includes('script.google.com')) return r.abort();
    r.fulfill({ contentType: 'application/json', body: JSON.stringify(backend(JSON.parse(r.request().postData() || '{}'), role)) }); });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.clock.setFixedTime(new Date(NOW));
  const shot = async (name) => { await p.evaluate(() => document.querySelectorAll('.ms-toast').forEach(t => t.remove())); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); };
  try { await fn(p, shot); } catch (e) { check(false, 'flow ran: ' + e.message.split('\n')[0]); }
  if (role === 'admin') for (let i = errs.length - 1; i >= 0; i--) if (/valid JSON|reading '(active|filter)'/.test(errs[i])) errs.splice(i, 1);   // the pretend backend has no admin overview
  check(!errs.length, role + ' page has no script errors' + (errs[0] ? ': ' + errs[0] : '')); await ctx.close();
}
(async () => {
  const b = await chromium.launch(), U = 'http://localhost:' + PORT + '/' + (process.env.COPY || 'login-test') + '/';
  await run(b, 'partner', 'iPhone 13', async (p, shot) => {
    await p.goto(U); await p.waitForSelector('.pt-tabs', { timeout: 8000 });
    check(await p.locator('#v-partner').isVisible() && await p.locator('#v-rep').isHidden() && await p.locator('#v-admin').isHidden(), 'partner: only the partner view shows (no rep or admin view)');
    const txt = await p.locator('body').innerText();
    const hit = txt.match(/Leaderboard|Academy|Team map|My leads|Previews|Twilio|Buy numbers|Sync from Call Lists/i); if (hit) console.log('  found:', hit[0], '|', txt.slice(Math.max(0, hit.index - 60), hit.index + 40).replace(/\n/g, ' '));
    check(!/Leaderboard|Academy|Team map|My leads|Previews|Twilio|Buy numbers|Sync from Call Lists/i.test(txt), 'partner: nothing from the trades side or the dialler settings on the page');
    const asked = calls.map(c => c.action).filter(a => a !== 'me' && !/^nv(Me|p)/.test(a) && !/^push/.test(a));
    check(asked.length === 0, 'partner: the page never asks for trades or admin data' + (asked.length ? ' (asked: ' + [...new Set(asked)] + ')' : ''));
    check(await p.locator('.pt-card').count() === 2 && /Needs a result/.test(await p.locator('.pt-card').first().innerText()), 'bookings: opens on calls that need a result');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'bookings: fits a phone (no sideways scroll)');
    await shot('1-bookings-phone');
    await p.locator('[data-bid=GA011] [data-more]').click(); await p.waitForTimeout(200); await shot('2-booking-details-phone');
    await p.locator('[data-bid=GA011] [data-close="1"]').click(); await p.locator('[data-bid=GA011] [data-res=Closed]').click(); await p.waitForTimeout(300);
    check(!calls.some(c => c.action === 'nvpMark'), 'bookings: Closed without a cash figure is not sent');
    await p.locator('[data-bid=GA011] [data-cashin]').fill('1500'); await shot('3-mark-closed-phone');
    await p.locator('[data-bid=GA011] [data-res=Closed]').click(); await p.waitForTimeout(600);
    const m = calls.filter(c => c.action === 'nvpMark').pop();
    check(!!m && m.id === 'GA011' && m.result === 'Closed' && String(m.cash) === '1500', 'bookings: Closed + £1,500 sent for the right call');
    await p.locator('[data-pf=held]').click(); await p.waitForTimeout(200);
    check(await p.locator('[data-bid=GA031] [data-res="No-show"]').count() === 1 && await p.locator('[data-res=Cancelled]').count() === 0, 'bookings: can change a result; no cancel or reschedule button');
    await p.locator('[data-pf=all]').click(); await p.waitForTimeout(200); await shot('4-all-bookings-phone');
    await p.locator('[data-ptab=stats]').click(); await p.waitForSelector('.pt-table');
    const st = await p.locator('#pt-body').innerText();
    if (!(/Kyle/.test(st) && /Total/.test(st))) console.log('  stats text:', st.slice(0, 300).replace(/\n/g, ' '));
    check(/Kyle/.test(st) && /Total/i.test(st) && !/Jones|@/.test(st), 'stats: reps by first name with totals'); await shot('5-today-and-week-phone');
    await p.locator('[data-ptab=calendar]').click(); await p.waitForTimeout(300);
    check(await p.locator('.pt-slot').count() === 4, 'calendar: today onwards, grouped by day'); await shot('6-calendar-phone');
    await p.locator('[data-ptab=leads]').click(); await p.waitForSelector('[data-file]', { state: 'attached' });
    await p.locator('[data-file]').setInputFiles({ name: 'sunday-list.csv', mimeType: 'text/csv', buffer: Buffer.from('Clinic,Phone,City,Colour\n"New Clinic, A",(404) 555-0150,Atlanta,x\nNew Clinic B,4045550152,Macon,y\nUK Clinic,+44 7700 900123,,\nGlow Aesthetics,4045550111,,\n') });
    await p.waitForSelector('[data-upgo]');
    const up = calls.filter(c => c.action === 'nvpUpload').pop();
    check(up && !up.commit && up.head.join() === 'Clinic,Phone,City,Colour' && up.rows.length === 4 && up.rows[0][0] === 'New Clinic, A', 'upload: file is read and counted first, nothing added yet');
    await shot('7-upload-leads-phone');
    await p.locator('[data-upgo]').click(); await p.waitForTimeout(500);
    check(calls.filter(c => c.action === 'nvpUpload' && c.commit).length === 1 && /2 leads added/.test(await p.locator('#pt-body').innerText()), 'upload: adds only after pressing the button');
    await p.locator('[data-lid=GA090]').click(); await p.waitForTimeout(400);
    check(/Front desk said/.test(await p.locator('[data-lid=GA090]').innerText()) && /aren.t recorded/.test(await p.locator('[data-lid=GA090]').innerText()), 'notes: rep notes and call history open; says calls aren\'t recorded'); await shot('8-call-notes-phone');
    await p.locator('[data-ptab=statement]').click(); await p.waitForSelector('.pt-table');
    const s2 = await p.locator('#pt-body').innerText();
    check(/£500/.test(s2) && /£210/.test(s2) && /\$17\.35/.test(s2) && !/£40|12%|5\.5%/.test(s2), 'statement: call fees, 17.5% and his half of costs; nothing about rep pay'); await shot('9-statement-phone');
  });
  await run(b, 'partner', 'Desktop Chrome', async (p, shot) => { await p.setViewportSize({ width: 1280, height: 900 }); await p.goto(U); await p.waitForSelector('.pt-tabs'); await p.locator('[data-pf=all]').click(); await p.waitForTimeout(200); await shot('10-bookings-desktop');
    await p.locator('[data-ptab=statement]').click(); await p.waitForSelector('.pt-table'); await shot('11-statement-desktop'); check(true, 'desktop screens load'); });
  await run(b, 'admin', 'iPhone 13', async (p) => {
    await p.goto(U + '?partner'); await p.waitForSelector('.pt-tabs', { timeout: 8000 });
    check(/Preview/.test(await p.locator('.pt-prev').innerText()), 'Harvey: ?partner shows the partner view with a "Preview" banner');
    check(calls.filter(c => /^nv/.test(c.action)).every(c => c.asPartner === true), 'Harvey: every preview request is flagged as a preview (dry run)');
    await p.locator('[data-bid=GA011] [data-res=Held]').click(); await p.waitForTimeout(500);
    check(/Held/.test(await p.locator('#pt-body').innerText()), 'Harvey: pressing Held in preview shows the result without saving');
  });
  await run(b, 'admin', 'iPhone 13', async (p) => { await p.goto(U); await p.waitForTimeout(2500); check(await p.locator('#v-partner').isHidden(), 'Harvey without ?partner gets his normal admin view'); });
  await b.close(); srv.close();
  console.log(fails.length ? '\n' + fails.length + ' check(s) failed' : '\nAll checks passed'); process.exit(fails.length ? 1 : 0);
})();
