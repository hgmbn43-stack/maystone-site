/* Maystone portal – Nuvora Scaling offer (v2, 29 Nov 2026).
 * - Lives inside Leads: reps on Nuvora get an offer switch (UK trades by day, Nuvora US clinics in the evening).
 * - Manual click-to-call in the browser via Twilio (Voice JS SDK), one call at a time; practice mode until Twilio is connected.
 * - Bookings with Fred (UK + clinic time), admin bookings view with held / no-show results.
 * - One fair leaderboard across offers (MSNuvora.board).
 * Only reps switched on in Admin > Nuvora (and staff) see any of it.
 */
(function () {
  var API = window.NV_API || '';
  var DEMO = !API || /[?&]demo\b/.test(location.search);
  var SDK = 'https://cdn.jsdelivr.net/npm/@twilio/voice-sdk@2.18.5/dist/twilio.min.js';
  var NV = { me: null, leads: null, free: 0, tab: 'now', open: null, call: null, client: null, tokenAt: 0, asked: false, cbs: [], board: null, mine: null };
  var OUT = [['No answer', '📵'], ['Voicemail', '📨'], ['Call back', '🕑'], ['Owner not in – email', '✉️'], ['Call back – decision-maker', '👤'], ['Booked', '📅'], ['Not interested', '✋'], ['Wrong number', '❌'], ['Do not call', '⛔']];
  var CLOSED = ['Booked', 'Not interested', 'Wrong number', 'Do not call', 'Duplicate'];
  /* 1 Dec: these go in the call-back calendar. Only Booked counts as a booking (and gets paid). */
  var CBK = ['Call back', 'Owner not in – email', 'Call back – decision-maker'], EMO = 'Owner not in – email', DMO = 'Call back – decision-maker';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var B = function () { return window.MSBridge || {}; };
  var toast = function (h, ok) { if (B().toast) B().toast(h, ok); };
  var confetti = function () { if (B().confetti) B().confetti(); };
  var initials = function (s) { return String(s || '?').replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || '?'; };
  var first = function (s) { return String(s || '').replace(/^(dr|mr|mrs|ms|miss)\.?\s+/i, '').split(' ')[0]; };

  /* ---------- backend (or the practice copy) ---------- */
  function call(action, data) {
    if (DEMO) return Promise.resolve(demo(action, data || {}));
    var body = Object.assign({ action: action, session: B().session ? B().session() : '' }, data || {});
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: 'Couldn\'t reach the dialler. Check your connection.' }; });
  }
  var D = null;
  function tzHour(tz, d) { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', hour12: false }).format(d || new Date())) % 24; }
  function tzTime(tz, d, opt) { return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz, hour: 'numeric', minute: '2-digit' }, opt || {})).format(d || new Date()); }
  function demo(a, q) {
    var now = new Date(), uk = tzHour('Europe/London', now);
    if (!D) {
      var mk = function (i, clinic, owner, city, st, tz, notes) { return { id: 'DEMO' + i, clinic: clinic, owner: owner, phone: '+1 555 01' + (10 + i), email: '', website: '', city: city, state: st, tz: tz, notes: notes || 'Example clinic for practice. Not a real business.', status: 'New', tries: 0, repNotes: '' }; };
      D = { leads: [mk(1, 'Glow Aesthetics (example)', 'Dr Sarah Example', 'Miami', 'FL', 'America/New_York', 'ALREADY EMAILED BY NUVORA · Tier A (#1) · Owner runs the clinic herself. Busy Thursdays.'), mk(2, 'Radiance Med Spa (example)', 'Jen Example', 'Austin', 'TX', 'America/Chicago', 'Tier A (#2) · Example clinic for practice. Not a real business.'),
        mk(3, 'Ageless Skin Studio (example)', 'Maria Example', 'Denver', 'CO', 'America/Denver'), mk(4, 'Pure Glow Clinic (example)', 'Amy Example', 'San Diego', 'CA', 'America/Los_Angeles'),
        mk(5, 'Contour Aesthetics (example)', 'Lisa Example', 'Atlanta', 'GA', 'America/New_York', 'Tier B (#40) · Example clinic for practice. Not a real business.'), mk(6, 'Fresh Face MedSpa (example)', 'Kate Example', 'Chicago', 'IL', 'America/Chicago')], calls: 0, bookings: [] };
      D.leads[0].site = { tag: 'Ads running', ads: 'Meta Pixel', agency: '', tools: 'Podium', owner: '' };   // practice copy of a website check
    }
    var block = function (l) {
      if (uk >= 22) return 'Calls stop at 22:00 UK.';
      if (CLOSED.indexOf(l.status) !== -1) return 'Closed (' + l.status + ').';
      var h = tzHour(l.tz, now); if (h < 8 || h >= 20) return 'It\'s ' + tzTime(l.tz, now) + ' for them. Call 8am–8pm their time.';
      return '';
    };
    if (a === 'nvMe') return { ok: true, on: true, staff: true, name: 'You', partner: 'Nuvora Scaling', live: false, number: '', calendly: 'https://calendly.com/', telnyx: false, ukCutoff: 22, earliest: 8, latest: 20 };
    if (a === 'nvLeads') return { ok: true, free: 18, leads: D.leads.map(function (l) { return Object.assign({}, l, { local: tzTime(l.tz, now), block: block(l) }); }) };
    if (a === 'nvGet') return { ok: true, got: 0, message: 'Practice mode: these 6 example clinics are all you get.' };
    if (a === 'nvStart') { var l = D.leads.filter(function (x) { return x.id === q.id; })[0], b = block(l); if (b) return { ok: false, error: b }; l.tries++; return { ok: true, callId: 'P' + (++D.calls), to: l.phone, from: '', line: { id: 'L1', text: 'Example line to try with reception (practice copy)' } }; }
    if (a === 'nvEnd') return { ok: true };
    if (a === 'nvCoach') return { ok: true, day: 'Example day (practice copy)', calls: 3, reps: [{ rep: 'Example', dials: 3, picked: 2, owner: 1, reception: 1, booked: 0, talk: 55 }], died: [{ obj: 'Example objection', calls: 1 }], through: [], best: [], heard: [] };
    if (a === 'nvLines') return { ok: true, lines: [{ id: 'L1', text: 'Example line (practice copy)', active: true, notes: '', stats: { calls: 12, answered: 7, owner: 2, reception: 5, booked: 1, words: 6 } }],
      answers: [{ id: 'A2', obj: 'Example objection', text: 'Example answer (practice copy)', active: true, weight: 1, notes: '', stats: { shown: 4, wins: 1 } }], heard: [{ phrase: 'example phrase', calls: 3 }] };
    if (a === 'nvEmailPreview') { var pl = D.leads.filter(function (x) { return x.id === q.id; })[0]; return Object.assign({ ok: true, to: q.to }, mailText(pl, q.name, 'Kyle (example)', '+1 555 0100')); }
    if (a === 'nvSlots') return q.kind === 'cb' ? demoCb(q, now) : demoSlots(q, now);
    if (a === 'nvOutcome') {
      var o = D.leads.filter(function (x) { return x.id === q.id; })[0];
      if (q.status === 'Booked') {
        if (!q.at) return { ok: false, error: 'Pick a slot for the call.' };
        var bq = q.brief || {}; if (!bq.spoke || !bq.room || !bq.why) return { ok: false, error: 'Fill in who you spoke to, room for more and what interested them.' };
        var host = q.host || 'Fred & Taiwo', clash = demoTaken().filter(function (t) { return t.host === host && t.at === Number(q.at) && t.id !== o.id; })[0];
        if (clash) return { ok: false, taken: true, error: 'Someone just booked that slot (' + clash.by + '). Pick another.' };
        D.bookings = D.bookings.filter(function (b) { return b.id !== o.id; });
        D.bookings.push({ id: o.id, clinic: o.clinic, owner: o.owner, city: o.city, state: o.state, by: 'You', host: host, brief: bq, at: Number(q.at), on: Date.now(), theirs: tzTime(o.tz, new Date(Number(q.at)), { weekday: 'short' }), result: 'Booked', after: '', next: '' });
      }
      if (q.status === DMO && (!q.dm || !q.dm.owner || !q.dm.spoke)) return { ok: false, error: 'Fill in who you spoke to and the owner\'s name.' };
      if (q.status === EMO) { var e0 = q.em || {}; if (!e0.name) return { ok: false, error: 'Type the owner\'s name.' }; if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e0.to || '')) return { ok: false, error: 'That email doesn\'t look right.' }; if (o.noEmail) return { ok: false, error: 'This clinic asked not to be emailed. Call only.' }; o.emailed = Date.now(); o.ownerEmail = e0.to; o.ask = e0.name; }
      if (q.status === DMO) { o.ask = q.dm.owner; o.gate = q.dm.spoke; o.bestTime = q.dm.best || ''; o.direct = q.dm.direct || ''; }
      if ((q.status === EMO || q.status === DMO) && !q.at) return { ok: false, error: 'Pick a time to call back.' };
      if (CBK.indexOf(q.status) !== -1 && q.at) {
        var dup = (D.cbs || []).filter(function (c) { return c.at === Number(q.at) && c.id !== o.id; })[0];
        if (dup) return { ok: false, taken: true, error: 'You\'ve already got a call-back then (' + dup.clinic + '). Pick another time.' };
        D.cbs = (D.cbs || []).filter(function (c) { return c.id !== o.id; }).concat([{ id: o.id, at: Number(q.at), kind: 'Call back', mine: true, by: 'You', clinic: o.clinic, ask: o.ask || '' }]); o.cb = Number(q.at);
      }
      o.status = q.status; if (q.notes != null) o.repNotes = q.notes;
      if (FOLLOW.indexOf(q.status) !== -1) { o.touches = (o.touches || 0) + 1; var gap = [1, 1, 2, 3, 2][o.touches - 1]; var nd = new Date(); nd.setHours(0, 0, 0, 0); nd.setDate(nd.getDate() + (o.touches >= 6 ? 30 : gap || 1)); o.due = nd.getTime(); o.parked = o.touches >= 6; }
      else if (CBK.indexOf(q.status) !== -1 && q.at) o.due = Number(q.at) - 15 * 60000;
      else o.due = 0;
      return { ok: true };
    }
    if (a === 'nvBookings' || a === 'nvAllBookings') return { ok: true, bookings: D.bookings, results: ['Booked', 'Held', 'No-show', 'Cancelled', 'Rescheduled', 'Closed'] };
    if (a === 'nvMark') { D.bookings.forEach(function (b) { if (b.id === q.id) { b.result = q.result; if (q.after != null) b.after = q.after; if (q.next != null) b.next = q.next; } }); return { ok: true }; }
    if (a === 'nvMissed' || a === 'nvAllMissed') return { ok: true, missed: D.missed || [] };
    if (a === 'nvMissedDone') { D.missed = (D.missed || []).filter(function (m) { return m.row !== q.row; }); return { ok: true }; }
    if (a === 'nvLive') return { ok: true, reps: [{ name: 'Kyle', dials: 23, answered: 6, mins: 14, booked: 1, last: Date.now() - 120000, onCall: true }, { name: 'Gabriel', dials: 11, answered: 3, mins: 6, booked: 0, last: Date.now() - 3600000, onCall: false }] };
    if (a === 'nvSetSetting') return { ok: true, message: 'Practice copy: not saved.' };
    if (a === 'nvBoard') return { ok: true, weight: 1, enough: false, dials: 0, rate: 0, tradesRate: 5.7, week: { 'You': D.bookings.length, 'Kyle (example)': 2, 'Gabriel (example)': 1 } };
    if (a === 'nvAdmin') return { ok: true, months: [], dialers: [{ row: 2, name: 'Anil', email: '', on: true, number: '', calendly: '', cred: false }, { row: 3, name: 'Gabriel', email: '', on: true, number: '', calendly: '', cred: false }, { row: 4, name: 'Kyle', email: '', on: true, number: '', calendly: '', cred: false }], sheet: '', keySet: false, live: false };
    if (a === 'nvSetDialer') return { ok: true, message: 'Practice copy: not saved.' };
    return { ok: false, error: 'Practice mode: that needs the real dialler.' };
  }

  /* practice copy of the shared calendar: Mon–Fri 08:00–21:30 UK, 30-min slots, two made-up bookings by other reps */
  function demoTaken() {
    var out = D.bookings.filter(function (b) { return ['Cancelled', 'Rescheduled'].indexOf(b.result) === -1; }).map(function (b) { return { id: b.id, at: b.at, host: b.host || 'Fred & Taiwo', by: 'You', mine: true, clinic: b.clinic }; });
    if (!D.fake) { var t = Date.now(), d = new Date(t + 864e5), k = 0; D.fake = []; while (D.fake.length < 2 && k < 10) { var dd = new Date(d.getTime() + k * 864e5); if ([0, 6].indexOf(dd.getUTCDay()) === -1) D.fake.push({ id: 'F' + k, at: ukAt(dd.toISOString().slice(0, 10), D.fake.length ? 18 * 60 : 14 * 60), host: 'Fred & Taiwo', by: D.fake.length ? 'Anil' : 'Kyle' }); k++; } }
    return out.concat(D.fake);
  }
  function ukAt(key, mins) { var g = new Date(key + 'T00:00:00Z').getTime() + mins * 60000, sh = tzHour('Europe/London', new Date(g)) * 60 + new Date(g).getUTCMinutes(), off = ((sh - mins) % 1440 + 1440) % 1440; if (off > 720) off -= 1440; return g - off * 60000; }
  /** Same wording as intro_() in the dialler script. Only used for the practice copy. */
  function mailText(l, name, repName, num) {
    var who = String(name || '').trim().split(/\s+/).filter(String), hi = !who.length ? 'there' : /^(dr|mr|mrs|ms|miss)\.?$/i.test(who[0]) && who.length > 1 ? who[0].replace(/\.$/, '') + ' ' + who[who.length - 1] : who[0];
    var rep = first(repName) || 'The Nuvora team', clinic = l.clinic || 'your clinic';
    return { from: rep + ' at Maystone Sales Group <harvey@maystone.uk>', subject: 'Following up on my call to ' + clinic, text: ['Hi ' + hi + ',', '',
      'I called ' + clinic + ' today and missed you, so I thought I\'d drop you a quick note instead.', '',
      'I\'m ' + rep + ' from Maystone Sales Group. We work with Nuvora Scaling, who help aesthetic clinics fill their diaries: their team calls every new enquiry within 5 minutes and books patients in with a deposit, so they turn up. It\'s performance-based: 15 booked appointments in 30 days, or you don\'t pay their monthly fee.', '',
      'Would you be open to a quick call with Fred, Nuvora\'s co-founder, to see if it\'s a fit for ' + clinic + '? Just reply with a time that suits you and I\'ll set it up.', '',
      'Thanks,', rep, 'Maystone Sales Group, for Nuvora Scaling' + (num ? ' · ' + num : ''), '', '—',
      'You\'re getting this because ' + clinic + '\'s contact details are listed publicly. Don\'t want emails from us? Unsubscribe here: [unsubscribe link]',
      'Sent by Maystone Sales Group on behalf of Nuvora Scaling. Maystone Sales Group, 14 New Timber Gardens, Shoreham-by-Sea, BN43 5GQ, United Kingdom'].join('\n') };
  }
  function demoCb(q, now) {
    var lead = q.id && D.leads.filter(function (x) { return x.id === q.id; })[0], days = [], t0 = now.getTime();
    if (!D.cbs) D.cbs = [];
    var map = {}; D.cbs.forEach(function (c) { (map[c.at] = map[c.at] || []).push(c); });
    D.bookings.forEach(function (b) { (map[b.at] = map[b.at] || []).push({ kind: 'Second call', mine: true, by: 'You', clinic: b.clinic }); });
    var fk = ukAt(new Date(t0 + 864e5).toISOString().slice(0, 10), 15 * 60); (map[fk] = map[fk] || []).push({ kind: 'Call back', mine: false, by: 'Gabriel' });
    for (var i = 0; i <= 14; i++) {
      var key = new Date(t0 + i * 864e5).toISOString().slice(0, 10), list = [];
      for (var m = 8 * 60; m <= 21 * 60 + 30; m += 30) {
        var at = ukAt(key, m); if (at < t0 + 10 * 60000) continue;
        var h = lead ? tzHour(lead.tz, new Date(at)) : 12;
        list.push({ at: at, uk: ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2), theirs: lead ? tzTime(lead.tz, new Date(at)) : '', open: h >= 8 && h < 20 && m < 22 * 60, items: map[at] || [] });
      }
      if (list.length) days.push({ date: key, label: new Date(key + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }), slots: list });
    }
    return { ok: true, kind: 'cb', days: days };
  }
  function demoSlots(q, now) {
    var lead = q.id && D.leads.filter(function (x) { return x.id === q.id; })[0], tk = demoTaken(), days = [], t0 = now.getTime();
    for (var i = 0; i <= 14; i++) {
      var d0 = new Date(t0 + i * 864e5), key = d0.toISOString().slice(0, 10), dow = new Date(key + 'T12:00:00Z').getUTCDay(); if (dow === 0 || dow === 6) continue;
      var list = [];
      for (var m = 8 * 60; m <= (q.late ? 23 * 60 + 30 : 21 * 60 + 30); m += 30) {
        var at = ukAt(key, m); if (at < t0 + 30 * 60000) continue;
        var b = tk.filter(function (x) { return x.at === at; })[0];
        list.push({ at: at, late: m > 21 * 60 + 30, uk: ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2), theirs: lead ? tzTime(lead.tz, new Date(at)) : '', hosts: [b ? { host: 'Fred & Taiwo', by: b.by, mine: !!b.mine, clinic: b.mine ? b.clinic : '' } : { host: 'Fred & Taiwo' }] });
      }
      if (list.length) days.push({ date: key, label: new Date(key + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }), slots: list });
    }
    return { ok: true, hosts: ['Fred & Taiwo'], mins: 30, days: days };
  }

  /* ---------- who sees it ---------- */
  function init(m, rerender) {
    if (rerender) NV.cbs.push(rerender);
    if (NV.asked) return; NV.asked = true;
    if (!API && !window.NV_ALLOW_DEMO) return;   // live portal with no dialler connected: show nothing
    try { var c = JSON.parse(localStorage.getItem('maystone.nv') || 'null'); if (c && c.email === (m && m.user && m.user.email)) NV.me = c.me; } catch (e) {}
    NV.mEmail = m && (m.user && m.user.email || m.email) || '';
    refreshMe(0);
    call('nvBoard').then(function (r) { if (r && r.ok) { var was = JSON.stringify(NV.board || {}); NV.board = r; if (was !== JSON.stringify(r)) NV.cbs.forEach(function (f) { try { f('board'); } catch (e) {} }); } });
  }
  /** Ask the dialler who this person is (on Nuvora? calling ready?). Retries if the portal login wasn't ready yet. */
  function refreshMe(tries) {
    return call('nvMe').then(function (r) {
      if (!r || !r.ok) { if ((tries || 0) < 4) return new Promise(function (ok) { setTimeout(function () { ok(refreshMe((tries || 0) + 1)); }, 2500); }); return NV.me; }
      var was = JSON.stringify(NV.me || {}); NV.me = r;
      try { localStorage.setItem('maystone.nv', JSON.stringify({ email: NV.mEmail, me: r })); } catch (e) {}
      if (was !== JSON.stringify(r)) NV.cbs.forEach(function (f) { try { f(); } catch (e) {} });
      return r;
    });
  }
  var on = function () { return !!(NV.me && NV.me.on); };
  var offer = function (v) { if (v) { try { localStorage.setItem('maystone.offer', v); } catch (e) {} return v; } try { return localStorage.getItem('maystone.offer') || 'trades'; } catch (e) { return 'trades'; } };

  /* ---------- time helpers ---------- */
  var ukHour = function () { return tzHour('Europe/London'); };
  var ukNow = function () { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' }).format(new Date()); };
  var mmss = function (s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); };

  /* ---------- styles ---------- */
  function css() {
    if (document.getElementById('nv-css')) return;
    var st = document.createElement('style'); st.id = 'nv-css';
    st.textContent = [
      '.nv{--nv:#0E7C66;--nv2:#0A5C4C;--nvs:rgba(14,124,102,.12)}',
      '.nv-offers{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 18px}',
      '.nv-offer{display:flex;gap:12px;align-items:center;text-align:left;padding:14px 16px;border-radius:18px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer;font:inherit}',
      '.nv-offer i{font-style:normal;font-size:26px;line-height:1}.nv-offer b{display:block;font-size:15px}.nv-offer small{color:var(--muted);font-size:13px}',
      '.nv-offer.on{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 22%,transparent)}.nv-offer.nvo.on{border-color:var(--nv);box-shadow:0 0 0 3px var(--nvs)}',
      '.nv-hero{position:relative;overflow:hidden;border-radius:22px;padding:20px 22px;margin-bottom:16px;color:#fff;background:linear-gradient(135deg,#0E7C66,#0B3B52)}',
      '.nv-hero.practice{background:linear-gradient(135deg,#5B3FA8,#24366B)}.nv-hero.off{background:linear-gradient(135deg,#6B2A23,#2B2440)}',
      '.nv-hero h2{margin:2px 0 4px;font-size:22px;color:#fff}.nv-hero p{margin:0;opacity:.88;font-size:14px}.nv-kick{font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.8;font-weight:700}',
      '.nv-hstat{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.nv-hstat span{background:rgba(255,255,255,.16);border-radius:999px;padding:6px 12px;font-size:13px;font-weight:600}',
      '.nv-say{margin-top:12px;font-size:13px;opacity:.9}',
      '.nv .ms-empty{background:transparent;color:var(--muted);border:1px dashed var(--line)}.nv-tools{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}',
      '.nv-tabs{display:flex;gap:6px;overflow-x:auto;margin-bottom:12px;padding-bottom:2px}.nv-tabs button{flex:none;border:1px solid var(--line);background:var(--bg);color:var(--ink);border-radius:999px;padding:8px 14px;font:600 14px var(--body);cursor:pointer}',
      '.nv-tabs button.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}.nv-tabs em{font-style:normal;opacity:.65;margin-left:4px}',
      '.nv-list{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}.nv-row{min-width:0;display:flex;gap:12px;align-items:center;padding:12px 14px;border:1px solid var(--line);border-radius:16px;background:var(--bg);color:var(--ink);cursor:pointer;text-align:left;width:100%;font:inherit}',
      '.nv-row:hover{border-color:var(--nv)}.nv-av{flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-weight:800;color:#fff;background:linear-gradient(135deg,#0E7C66,#2B6CB0)}',
      '.nv-row .nv-mid{flex:1;min-width:0}.nv-row b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.nv-row small{color:var(--muted);font-size:13px}',
      '.nv-tag{flex:none;font-size:12px;font-weight:700;border-radius:999px;padding:5px 10px;background:var(--chip);color:var(--ink)}.nv-tag.go{background:var(--nvs);color:var(--nv)}.nv-tag.wait{background:rgba(154,91,0,.14);color:var(--warn,#9A5B00)}.nv-tag.done{background:rgba(30,122,75,.14);color:var(--good,#1E7A4B)}',
      '.nv-card{border:1px solid var(--line);border-radius:22px;background:var(--bg);color:var(--ink);padding:20px;margin-bottom:16px}',
      '.nv-top{display:flex;gap:14px;align-items:center}.nv-top .nv-av{width:56px;height:56px;font-size:20px}.nv-top h3{margin:0;font-size:19px}.nv-top p{margin:2px 0 0;color:var(--muted);font-size:14px}',
      '.nv-back{margin-left:auto;align-self:flex-start;border:0;background:var(--chip);color:var(--ink);border-radius:999px;padding:8px 12px;font:600 13px var(--body);cursor:pointer}',
      '.nv-facts{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.nv-facts span{background:var(--chip);border-radius:10px;padding:6px 10px;font-size:13px}',
      '.nv-note{border-left:3px solid var(--nv);background:var(--nvs);border-radius:10px;padding:10px 12px;font-size:14px;margin:10px 0}.nv-note small{display:block;color:var(--muted);font-size:12px;margin-bottom:2px}',
      '.nv-dial{display:flex;flex-direction:column;align-items:center;gap:10px;padding:18px 0 8px}',
      '.nv-btn{width:84px;height:84px;border-radius:50%;border:0;cursor:pointer;display:grid;place-items:center;font-size:32px;color:#fff;background:#16A34A;box-shadow:0 10px 24px rgba(22,163,74,.35);transition:transform .12s}',
      '.nv-btn:hover{transform:scale(1.04)}.nv-btn[disabled]{background:#94A3B8;box-shadow:none;cursor:not-allowed}.nv-btn.hang{background:#DC2626;box-shadow:0 10px 24px rgba(220,38,38,.35)}',
      '.nv-ring{position:relative}.nv-ring.live::after{content:"";position:absolute;inset:-8px;border-radius:50%;border:3px solid rgba(22,163,74,.5);pointer-events:none;animation:nvp 1.4s ease-out infinite}',
      '@keyframes nvp{0%{transform:scale(.9);opacity:1}100%{transform:scale(1.25);opacity:0}}',
      '.nv-state{font-weight:700;font-size:15px}.nv-timer{font:700 34px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.02em}.nv-why{color:var(--warn,#9A5B00);font-size:14px;text-align:center}',
      '.nv-ctl{display:flex;gap:18px;align-items:center}.nv-sm{width:56px;height:56px;border-radius:50%;border:1px solid var(--line);background:var(--chip);color:var(--ink);cursor:pointer;font-size:20px}.nv-sm.on{background:var(--ink);color:var(--bg)}',
      '.nv-outs{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin-top:8px}.nv-out{border:1.5px solid var(--line);background:var(--bg);color:var(--ink);border-radius:14px;padding:12px 10px;font:600 14px var(--body);cursor:pointer;text-align:left}',
      '.nv-out i{font-style:normal;margin-right:6px}.nv-out.on{border-color:var(--nv);background:var(--nvs)}',
      '.nv-field{margin-top:10px}.nv-field label{font-size:13px;color:var(--muted);font-weight:600}.nv-field input,.nv-field textarea{margin-top:4px}',
      '.nv-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:10px 0}' +
      '.nv-say{margin:0;max-width:520px;text-align:center;padding:0 12px;font-size:16px;line-height:1.45}.nv-coach{box-sizing:border-box;width:100%;max-width:560px;margin:4px 0;padding:12px 16px;border-radius:14px;border-left:5px solid var(--accent);background:rgba(224,83,31,.16);box-shadow:0 0 0 1px rgba(224,83,31,.35);text-align:left;line-height:1.45;animation:nvCoach .9s ease-out}@keyframes nvCoach{0%{box-shadow:0 0 0 6px rgba(224,83,31,.55)}100%{box-shadow:0 0 0 1px rgba(224,83,31,.35)}}@media (prefers-reduced-motion:reduce){.nv-coach{animation:none}}.nv-say small,.nv-coach b{display:block;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}.nv-coach b{color:var(--accent)}.nv-coach .nvh{display:block;margin-top:4px;font-size:20px;font-weight:700;line-height:1.35}.nv-coach small{display:block;margin-top:2px;color:var(--muted);font-size:13px}.nv-reach{display:flex;flex-wrap:wrap;gap:8px}' +
      '.nv-script{margin-top:14px;border:1px solid var(--line);border-radius:14px;padding:10px 14px;font-size:14px}.nv-script summary{cursor:pointer;font-weight:700}.nv-script p{margin:8px 0}',
      '.nv-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}',
      '.nv-bk{display:flex;gap:12px;align-items:center;padding:12px 14px;border:1px solid var(--line);border-radius:16px;background:var(--bg);margin-bottom:8px}.nv-bk .nv-when{flex:none;text-align:center;min-width:64px;border-radius:12px;background:var(--nvs);color:var(--nv);padding:6px 8px;font-weight:800;line-height:1.15}',
      '.nv-bk .nv-when small{display:block;font-weight:600;font-size:11px}.nv-bk select{width:auto;min-height:36px;padding:4px 8px;font-size:13px}',
      '.nv-adm h3{margin:22px 0 8px}.nv-steps{display:grid;gap:6px;margin:8px 0}.nv-steps div{display:flex;gap:10px;align-items:center;font-size:14px}.nv-steps b{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:12px;background:var(--chip)}.nv-steps .ok b{background:#16A34A;color:#fff}',
      '.nv-team{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}.nv-mate{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:14px;padding:10px 12px;background:var(--bg)}.nv-mate .nv-av{width:34px;height:34px;font-size:13px}',
      '.nv-sw{margin-left:auto;position:relative;width:46px;height:26px;border-radius:999px;border:0;background:var(--line-2);cursor:pointer}.nv-sw::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:left .15s}.nv-sw.on{background:var(--nv)}.nv-sw.on::after{left:23px}',
      '.nv-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}.nv-kpis div{border:1px solid var(--line);border-radius:14px;padding:10px 12px}.nv-kpis b{display:block;font-size:20px}.nv-kpis small{color:var(--muted)}',
      '.nv-tbl{width:100%;border-collapse:collapse;font-size:14px}.nv-tbl td,.nv-tbl th{padding:8px;border-bottom:1px solid var(--line);text-align:left}',
      '.nv-book{margin-top:14px;border:1px solid var(--line);border-radius:18px;padding:14px}.nv-book h4,.nv-h{margin:6px 0 2px;font-size:16px}.nv-h{margin-top:22px}.nv-hint{color:var(--muted);font-size:13px;margin:0 0 10px}',
      '.nv-days{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:10px}.nv-days button{flex:none;min-width:66px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);border-radius:14px;padding:8px 6px;font:600 12px var(--body);cursor:pointer;text-align:center;line-height:1.25}',
      '.nv-days b{display:block;font-size:14px}.nv-days em{display:block;font-style:normal;color:var(--nv);font-size:11px}.nv-days .full em{color:var(--muted)}.nv-days button.on{border-color:var(--nv);background:var(--nvs)}',
      '.nv-slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px}.nv-slot{border:1.5px solid var(--line);background:var(--bg);color:var(--ink);border-radius:12px;padding:8px 6px;cursor:pointer;font:inherit;text-align:center;line-height:1.2}',
      '.nv-slot b{display:block;font-size:15px}.nv-slot small{font-size:11px;color:var(--muted)}.nv-slot.on{border-color:var(--nv);background:var(--nv);color:#fff}.nv-slot.on small{color:#fff}.nv-slot.taken{opacity:.45;cursor:not-allowed;text-decoration:line-through}.nv-slot.taken small{text-decoration:none}',
      '.nv-cal{display:grid;gap:4px;max-height:420px;overflow-y:auto;padding-right:2px}.nv-hr{display:grid;grid-template-columns:44px 1fr 1fr;gap:6px;align-items:stretch}.nv-hl{font:700 12px var(--body);color:var(--muted);align-self:center}',
      '.nv-slot{position:relative}.nv-slot.shut{opacity:.35;cursor:not-allowed}.nv-slot.mine{opacity:1;text-decoration:none;background:var(--chip);border-style:dashed}.nv-who{position:absolute;top:4px;right:6px;font:600 10px var(--body);font-style:normal;color:var(--accent)}',
      '.nv-live{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:12px 0;padding:12px;border-radius:16px;background:var(--nvs);border:1px solid var(--nv)}.nv-live small{display:block;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.05em}.nv-live b{display:block;font-size:17px}.nv-live span{font-size:13px;color:var(--soft,var(--muted))}',
      '.nv-missed{border:1px solid var(--accent);border-radius:16px;padding:10px 14px;margin-bottom:12px}.nv-missed h4{margin:2px 0 8px}.nv-mrow{display:flex;gap:8px;align-items:center;padding:6px 0;border-top:1px solid var(--line)}.nv-mrow span{flex:1;min-width:0}.nv-mrow small{display:block;color:var(--muted);font-size:12px}',
      '.nv-incoming{position:fixed;z-index:9999;left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:14px;align-items:center;padding:14px 18px;border-radius:22px;background:#0B3B52;color:#fff;box-shadow:0 18px 40px rgba(0,0,0,.35)}.nv-incoming small{display:block;opacity:.8;font-size:11px;text-transform:uppercase;letter-spacing:.06em}.nv-incoming b{display:block;font-size:18px}.nv-incoming span{font-size:13px;opacity:.85}.nv-incoming .nv-btn{width:58px;height:58px;font-size:24px}',
      '.nv-livegrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}.nv-lv{border:1px solid var(--line);border-radius:14px;padding:10px 12px}.nv-lv b{display:block}.nv-lv small{color:var(--muted)}.nv-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;background:#94A3B8}.nv-dot.on{background:#16A34A;box-shadow:0 0 0 4px rgba(22,163,74,.2)}.nv-dot.recent{background:#F59E0B}',
      '.nv-late{display:block;margin:10px 0 0;font-size:13px;color:var(--muted)}.nv-slot.late{border-style:dashed}',
      '.nv-picked{font-weight:700;margin:10px 0 4px;color:var(--nv)}',
      '.nv-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.nv-chip{border:1.5px solid var(--line);background:var(--bg);color:var(--ink);border-radius:999px;padding:7px 12px;font:600 13px var(--body);cursor:pointer}.nv-chip.on{border-color:var(--nv);background:var(--nvs);color:var(--nv)}',
      '.nv-bkd{margin:-4px 0 10px;padding:0 14px 6px;font-size:14px}.nv-bkd summary{cursor:pointer;color:var(--muted);font-weight:600;font-size:13px;padding:4px 0}',
      '.nv-brv{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px 14px;margin:6px 0 10px}.nv-brv small{display:block;color:var(--muted);font-size:12px}.nv-brv span{white-space:pre-wrap}',
      '.nv-tcd h5{margin:12px 0 4px;font-size:13px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}.nv-tc{display:flex;gap:12px;padding:7px 10px;border:1px solid var(--line);border-radius:10px;margin-bottom:4px;font-size:14px}.nv-tc b{min-width:44px}',
      '.nv-fun{margin:12px 0 4px;padding:12px 14px;border-radius:18px;border:1px solid var(--line);background:linear-gradient(135deg,rgba(14,124,102,.10),rgba(91,61,170,.10))}',
      '.nv-fun-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;text-align:center}.nv-fun-row b{display:block;font-size:22px;line-height:1.1;font-variant-numeric:tabular-nums}.nv-fun-row small{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}',
      '.nv-fun-row .bk b{color:#E0A100}.nv-fun-x{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;font-size:12.5px}.nv-fun-x span{padding:3px 9px;border-radius:99px;background:var(--bg);border:1px solid var(--line)}.nv-fun-x .hot{border-color:#F26B1D;color:#F26B1D;font-weight:700}',
      '.nv-pop{animation:nvpop .45s ease}@keyframes nvpop{0%{transform:scale(1)}40%{transform:scale(1.35)}100%{transform:scale(1)}}',
      '.nv-tier{display:inline-block;font-size:11px;font-weight:800;padding:1px 7px;border-radius:99px;margin-right:6px;vertical-align:1px}.nv-tier.A{background:#F5C542;color:#3a2a00}.nv-tier.B{background:#C9D3DF;color:#1d2733}.nv-tier.C{background:#D9A27A;color:#3a1f0a}.nv-em{font-size:11px;padding:1px 7px;border-radius:99px;border:1px solid var(--line);margin-left:4px;vertical-align:1px}',
      '.nv-row small .nv-askfor{display:inline;font-size:inherit;color:#F26B1D;white-space:normal}.nv-ask b{font-size:16px}.nv-emk{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}',
      '.nv-mail{margin-top:12px;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:#fff;color:#111}.nv-mail dl{margin:0;padding:10px 14px;background:#f3f4f6;font-size:13px;display:grid;grid-template-columns:auto 1fr;gap:3px 10px}.nv-mail dt{color:#666}.nv-mail dd{margin:0;word-break:break-word}.nv-mail pre{margin:0;padding:14px;white-space:pre-wrap;font:14px/1.5 Arial,sans-serif;word-break:break-word}.nv-mail .nv-acts{padding:0 14px 14px}',
      '.nv-tip{margin:10px 0;padding:10px 14px;border-radius:14px;border:1px dashed #F26B1D;font-size:14px}.nv-tip small{display:block;color:#F26B1D;font-weight:700;font-size:12px;margin-bottom:2px}',
      '.nv-win{position:fixed;inset:0;z-index:9999;pointer-events:none;display:grid;place-items:center;background:rgba(6,10,20,.72);animation:nvfade .25s ease}.nv-win div{max-width:320px;margin:16px;padding:26px 24px;border-radius:24px;text-align:center;color:#fff;background:linear-gradient(135deg,#0E7C66,#5B3DAA);box-shadow:0 20px 60px rgba(0,0,0,.4);animation:nvpop .5s ease}.nv-win i{font-size:54px;font-style:normal;display:block}.nv-win b{display:block;font-size:30px;letter-spacing:.04em;margin:6px 0}.nv-win span{display:block;opacity:.9;margin-top:4px}@keyframes nvfade{from{opacity:0}to{opacity:1}}',
      '@media (max-width:560px){.nv-offer{padding:10px 12px;gap:8px}.nv-offer i{font-size:20px}.nv-offer b{font-size:14px}.nv-offer small{font-size:12px}.nv-card{padding:16px}}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------- offer switch (top of Leads) ---------- */
  function offerBar() {
    css(); var cur = offer();
    return '<div class="nv nv-offers" role="tablist" aria-label="Which offer">' +
      '<button type="button" class="nv-offer' + (cur !== 'nuvora' ? ' on' : '') + '" data-offer="trades" aria-selected="' + (cur !== 'nuvora') + '"><i>🇬🇧</i><span><b>Trades websites</b><small>UK tradespeople · daytime</small></span></button>' +
      '<button type="button" class="nv-offer nvo' + (cur === 'nuvora' ? ' on' : '') + '" data-offer="nuvora" aria-selected="' + (cur === 'nuvora') + '"><i>🇺🇸</i><span><b>Nuvora Scaling</b><small>US clinics · afternoons &amp; evenings</small></span></button></div>';
  }

  /* ---------- the dialler ---------- */
  function mount(root, m) {
    css(); NV.root = root; NV.m = m; root.classList.add('nv');
    if (!NV.me) { root.innerHTML = '<div class="ms-empty">Loading the Nuvora dialler…</div>'; init(m); setTimeout(function () { if (NV.root === root) mount(root, m); }, 1500); return; }
    if (!on()) { root.innerHTML = '<div class="ms-empty">You\'re not on the Nuvora offer.</div>'; return; }
    draw(); load(); buzz();
    if (!DEMO && NV.me.telnyx && !NV.warm) { NV.warm = true; setTimeout(function () { client().catch(function () { NV.warm = false; }); }, 300); }
  }
  function load() {
    call('nvMissed').then(function (r) { if (r && r.ok) { var was = JSON.stringify(NV.missed || []); NV.missed = r.missed; if (was !== JSON.stringify(r.missed) && !NV.open) draw(); } });
    call('nvBookings').then(function (r) { if (r.ok) { NV.mine = r.bookings; if (NV.tab === 'booked') draw(); } });
    return call('nvLeads').then(function (r) { if (!r.ok) { say(r.error); return; } NV.leads = r.leads; NV.free = r.free; funSync(r.today); if (window.MSLive && MSLive.setAnswers) MSLive.setAnswers(r.answers); draw(); });
  }
  function say(t) { var e = NV.root && NV.root.querySelector('.nv-msg'); if (e) { e.textContent = t || ''; e.hidden = !t; } }
  function hero() {
    var me = NV.me, practice = DEMO || !me.telnyx, late = ukHour() >= (me.ukCutoff || 22), notLive = !me.live && !me.staff;
    var cls = late || notLive ? 'off' : practice ? 'practice' : '';
    var status = late ? '⛔ Calls closed until tomorrow' : notLive ? '⏳ Trial not started yet' : practice ? '🎯 Practice mode · nobody gets rung' : '🟢 Live · ' + esc(me.number);
    var east = tzTime('America/New_York'), west = tzTime('America/Los_Angeles');
    return '<div class="nv-hero ' + cls + '"><div class="nv-kick">You\'re calling for</div><h2>' + esc(me.partner || 'Nuvora Scaling') + '</h2>' +
      '<p>Owner-led aesthetic clinics in the US. Book the owner in with Fred.</p>' +
      '<div class="nv-hstat"><span>' + status + '</span><span>🇬🇧 ' + ukNow() + '</span><span>New York ' + east + '</span><span>LA ' + west + '</span></div>' +
      '<div class="nv-say">Say "' + esc(me.partner || 'Nuvora Scaling') + '", not Maystone · no prices · no med names · no promises · stop at ' + (me.ukCutoff || 22) + ':00 UK</div></div>';
  }
  // 2 Dec: sections. Call now = due now (callable first, then out-of-hours). Call-backs / Follow-ups wait until due. Done = closed or parked.
  var FOLLOW = ['No answer', 'Voicemail'];
  function isDue(l) { return !(Number(l.due) > Date.now()); }
  function groups() {
    var L = (NV.leads || []).slice(), open = function (l) { return CLOSED.indexOf(l.status) === -1 && !l.parked; };
    var due = L.filter(function (l) { return open(l) && isDue(l); });
    var now = due.filter(function (l) { return !l.block; }).sort(function (a, b) { return (CBK.indexOf(b.status) !== -1) - (CBK.indexOf(a.status) !== -1) || (a.due || 0) - (b.due || 0); });
    return { now: now.concat(due.filter(function (l) { return l.block; })), callable: now,
      cbs: L.filter(function (l) { return open(l) && !isDue(l) && CBK.indexOf(l.status) !== -1; }).sort(function (a, b) { return a.due - b.due; }),
      follow: L.filter(function (l) { return open(l) && !isDue(l) && CBK.indexOf(l.status) === -1; }).sort(function (a, b) { return a.due - b.due; }),
      done: L.filter(function (l) { return !open(l); }) };
  }
  /* ---------- keeping it fun: today's run, your bests, team buzz. This device only. No targets: reps choose their own day. ---------- */
  var TIPS = [
    ['Pain question', '"when an enquiry comes in at 9pm, how fast does someone actually call them back?"'],
    ['Pain question', '"in a normal week, how many people book and just don\'t turn up?"'],
    ['Pain question', '"how do most new patients find you right now?"'],
    ['Pain question', '"which treatments would you most like to fill?"'],
    ['One fact', 'Only 12% of people enquiring at aesthetic clinics got a reply the same day (RealSelf survey). Ask how fast they reply.'],
    ['One fact', 'Replying to an online enquiry within the hour made it about 7× more likely to qualify (Harvard Business Review). Industry research, not our results.'],
    ['If they\'re full', '"oh nice, is that across everything, or are there treatments with a bit more space?"'],
    ['The close', '"so you\'ve got room, and you only pay us if we fill it. any reason you wouldn\'t want to see how it works?"'],
    ['Booking', 'Always offer two times: "fred can do [day] at [time] or [day] at [time]?"'],
    ['Voice', 'Smile before they pick up. Slow down on "15 booked appointments in 30 days".']
  ];
  function funDay() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date()); }
  function fun() {
    var f = null; try { f = JSON.parse(localStorage.getItem('maystone.nvfun') || 'null'); } catch (e) {}
    if (!f || !f.best) f = { best: { dials: 0, talked: 0, booked: 0 } };
    if (f.day !== funDay()) { f.day = funDay(); f.dials = 0; f.talked = 0; f.booked = 0; f.secs = 0; f.run = 0; f.lastAt = 0; f.pb = {}; }
    return f;
  }
  function funSave(f) { try { localStorage.setItem('maystone.nvfun', JSON.stringify(f)); } catch (e) {} }
  var FUN_WORD = { dials: 'dials', talked: 'conversations', booked: 'bookings' };
  function bump(k, n) {
    var f = fun(); f[k] = (f[k] || 0) + (n || 1);
    if (k === 'dials') { f.run = Date.now() - (f.lastAt || 0) < 15 * 60000 ? (f.run || 0) + 1 : 1; f.lastAt = Date.now(); if ([10, 25, 50, 75, 100, 150].indexOf(f.dials) !== -1) toast('<b>' + f.dials + ' dials today 🔥</b><span>Every no gets you closer to the yes.</span>', true); }
    if (FUN_WORD[k]) { var had = f.best[k] || 0; if (f[k] > had) { if (had > 0 && !f.pb[k]) { f.pb[k] = 1; toast('<b>New personal best 🏆</b><span>Most ' + FUN_WORD[k] + ' you\'ve done in a day.</span>', true); } f.best[k] = f[k]; } }
    funSave(f); funPaint(k);
  }
  function funHTML() {
    var f = fun(), b = NV.board && NV.board.week || {}, me = NV.me && NV.me.name, mins = Math.round((f.secs || 0) / 60);
    var team = Object.keys(b).filter(function (k) { return b[k] > 0; }).sort(function (x, y) { return b[y] - b[x]; }).slice(0, 4).map(function (k) { return esc(first(k) || k) + ' ' + b[k]; });
    return '<div class="nv-fun" data-fun><div class="nv-fun-row">' +
      '<div data-fk="dials"><b>' + (f.dials || 0) + '</b><small>dials</small></div><div data-fk="talked"><b>' + (f.talked || 0) + '</b><small>talked</small></div>' +
      '<div class="bk" data-fk="booked"><b>' + (f.booked || 0) + '</b><small>booked</small></div><div data-fk="secs"><b>' + (mins < 60 ? mins + 'm' : Math.floor(mins / 60) + 'h' + ('0' + mins % 60).slice(-2)) + '</b><small>talk time</small></div></div>' +
      '<div class="nv-fun-x">' + ((f.run || 0) >= 3 ? '<span class="hot">🔥 ' + f.run + ' calls in a row</span>' : '<span>Today, on this phone</span>') +
      (f.best.dials ? '<span>🏆 Your best day: ' + f.best.dials + (f.best.dials === 1 ? ' dial' : ' dials') + (f.best.booked ? ' · ' + f.best.booked + ' booked' : '') + '</span>' : '') +
      (team.length ? '<span>📅 Booked this week: ' + team.join(' · ') + '</span>' : '') + '</div></div>';
  }
  /** 2 Dec: take the dialler's own log as the truth (calls made on another phone or laptop count too). */
  function funSync(t) {
    if (!t || t.day !== funDay()) return; var f = fun();
    ['dials', 'talked', 'booked', 'secs'].forEach(function (k) { if ((t[k] || 0) > (f[k] || 0)) f[k] = t[k]; if (FUN_WORD[k] && f[k] > (f.best[k] || 0)) f.best[k] = f[k]; });
    funSave(f);
  }
  function funPaint(k) {
    var e = NV.root && NV.root.querySelector('[data-fun]'); if (!e) return;
    var d = document.createElement('div'); d.innerHTML = funHTML(); var n = d.firstChild; e.parentNode.replaceChild(n, e);
    var c = k && n.querySelector('[data-fk="' + k + '"] b'); if (c) { c.classList.add('nv-pop'); }
  }
  function win(l, at) {
    var f = fun(), box = document.createElement('div'); box.className = 'nv-win';
    var when = at ? new Date(at).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) + ' UK' : '';
    box.innerHTML = '<div><i>🎉</i><b>BOOKED</b><span>' + esc(l.clinic) + '</span><span>with ' + esc(PICK.host || 'Fred & Taiwo') + (when ? ' · ' + esc(when) : '') + '</span><span style="margin-top:12px;font-weight:700">' + (f.booked > 1 ? 'That\'s ' + f.booked + ' today. Lovely.' : 'First one today. Get in.') + '</span></div>';
    document.body.appendChild(box); setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 2600);
    try { navigator.vibrate && navigator.vibrate([90, 50, 160]); } catch (e) {}
  }
  /** Team buzz: when someone else books, everyone online hears about it. */
  function buzz() {
    if (NV.buzz) return; NV.buzz = setInterval(function () {
      if (document.hidden || !NV.root || !document.body.contains(NV.root)) return;
      call('nvBoard').then(function (r) {
        if (!r || !r.ok) return; var old = NV.board && NV.board.week || null, me = NV.me && NV.me.name; NV.board = r;
        if (old) Object.keys(r.week || {}).forEach(function (k) { if (k !== me && (r.week[k] || 0) > (old[k] || 0)) { toast('<b>🎉 ' + esc(first(k) || k) + ' just booked a clinic</b><span>On the board for the week.</span>', true); confetti(); } });
        funPaint();
      });
    }, 60000);
  }
  function tipFor(c) { if (c.tip == null) c.tip = Math.floor(Math.random() * TIPS.length); var t = TIPS[c.tip]; return '<div class="nv-tip"><small>💡 Try this on this call · ' + esc(t[0]) + '</small>' + esc(t[1]) + '</div>'; }
  /** LeadCheck: what the clinic's own website shows (checked by the portal every 15 min). */
  function siteHTML(l) {
    var w = l.site || {}; if (!w.tag) return '';
    var bits = [];
    if (w.owner && !l.owner) bits.push('Ask for <b>' + esc(w.owner) + '</b> (from their website, check it)');
    if (w.agency) bits.push('Agency on their site: <b>' + esc(w.agency) + '</b>. Lead with speed of follow-up, not ads.');
    else if (w.ads) bits.push('Ads running (' + esc(w.ads) + '). They pay for enquiries, so ask how fast they get called back.');
    if (w.tools) bits.push('Uses ' + esc(w.tools) + '.');
    if (w.tag === 'Good target') bits.push('No agency or ads found on their site.');
    if (w.tag === 'Couldn\'t check') bits.push('Their website didn\'t load when we checked.');
    return '<div class="nv-note nv-site"><small>From their website · ' + esc(w.tag) + '</small>' + bits.join('<br>') + '</div>';
  }
  function tierOf(l) { var m = /Tier ([ABC])/.exec(l.notes || ''); return m ? m[1] : ''; }
  /** Learn.gs: the reception line this call is testing, and who the rep got to afterwards. */
  function sayHTML(c) { return '<p class="nv-say" data-nvsay' + (c && c.line ? '><small>Try with reception · ' + esc(c.line.id) + '</small>' + esc(c.line.text) : ' hidden>') + '</p>'; }
  function coachHTML(x) {
    if (!x.calls) return '<div class="ms-empty">No real calls saved for ' + esc(x.day || 'that day') + ' yet.</div>';
    var pc = function (a, b) { return b ? Math.round(a / b * 100) + '%' : '–'; };
    var h = '<p style="margin:0 0 8px"><b>' + esc(x.day) + '</b> · ' + x.calls + ' real calls</p>';
    h += '<table class="nv-tbl"><tr><th>Rep</th><th>Dials</th><th>Picked up</th><th>Got to owner</th><th>Stuck at reception</th><th>Past reception</th><th>Booked</th><th>Rep did the talking</th></tr>' + (x.reps || []).map(function (r) {
      return '<tr><td><b>' + esc(r.rep) + '</b></td><td>' + r.dials + '</td><td>' + r.picked + '</td><td>' + r.owner + '</td><td>' + r.reception + '</td><td>' + pc(r.owner, r.owner + r.reception) + '</td><td>' + r.booked + '</td><td>' + (r.talk == null ? '<small>needs Live help</small>' : r.talk + '%') + '</td></tr>';
    }).join('') + '</table>';
    var list = function (arr) { return arr && arr.length ? '<ul>' + arr.map(function (o) { return '<li>' + esc(o.obj) + ' · ' + o.calls + ' calls</li>'; }).join('') + '</ul>' : '<p style="color:var(--muted)">Nothing yet (needs Live help on).</p>'; };
    h += '<div class="nv-grid2"><div><b>Pushback on calls that got stuck</b>' + list(x.died) + '</div><div><b>Pushback on calls that got through</b>' + list(x.through) + '</div></div>';
    h += '<b>Calls worth a listen</b>' + ((x.best || []).length ? '<ul>' + x.best.map(function (b) { return '<li><b>' + esc(b.rep) + '</b> · ' + esc(b.clinic) + ' (' + esc(b.lead) + ') · ' + Math.round(b.secs / 60 * 10) / 10 + ' min' + (b.booked ? ' · <b>booked</b>' : ' · got to the owner') + (b.line ? ' · line ' + esc(b.line) : '') + (b.opener ? '<br><small>Opened with: “' + esc(b.opener) + '”</small>' : '') + '</li>'; }).join('') + '</ul>' : '<p style="color:var(--muted)">None yet.</p>');
    if ((x.heard || []).length) h += '<b>New pushback to answer</b><ul>' + x.heard.map(function (o) { return '<li>“' + esc(o.phrase) + '” · ' + o.calls + ' calls</li>'; }).join('') + '</ul>';
    return h;
  }
  function answersHTML(x) {
    var groups = {}; (x.answers || []).forEach(function (a) { (groups[a.obj] = groups[a.obj] || []).push(a); });
    var h = '<h3 style="margin-top:18px">Objection answers</h3><p style="color:var(--muted);margin:0 0 8px">When the clinic pushes back, Live help shows one version. Every day the dialler checks which version led to the owner or a booking and shows the winners more often. A clear loser is switched off after ' + 40 + ' tries. Add a new version as a new row in the Answers tab (same objection name).</p>';
    h += Object.keys(groups).map(function (k) {
      return '<table class="nv-tbl" style="margin-bottom:10px"><tr><th>' + esc(k) + '</th><th>Shown</th><th>Owner / booked after</th><th>Share of pop-ups</th></tr>' + groups[k].map(function (a) {
        var t = a.stats, pc = t.shown ? Math.round(t.wins / t.shown * 100) + '%' : '–', tot = groups[k].filter(function (v) { return v.active; }).reduce(function (s2, v) { return s2 + (v.weight || 1); }, 0);
        return '<tr' + (a.active ? '' : ' style="opacity:.55"') + '><td><b>' + esc(a.id) + '</b>' + (a.active ? '' : ' (off)') + '<br><small>' + esc(a.text) + '</small>' + (a.notes ? '<br><small style="color:var(--muted)">' + esc(a.notes) + '</small>' : '') + '</td><td>' + t.shown + '</td><td>' + pc + (t.shown && t.shown < 20 ? '<br><small>too early to tell</small>' : '') + '</td><td>' + (a.active && tot ? Math.round((a.weight || 1) / tot * 100) + '%' : '–') + '</td></tr>';
      }).join('') + '</table>';
    }).join('');
    h += '<h3 style="margin-top:18px">Clinics keep saying (no answer yet)</h3>' + ((x.heard || []).length ? '<p style="color:var(--muted);margin:0 0 8px">Phrases from the last 7 days on calls that got stuck. If one is real pushback, add an answer for it.</p><ul>' + x.heard.map(function (hh) { return '<li>“' + esc(hh.phrase) + '” · ' + hh.calls + ' calls</li>'; }).join('') + '</ul>' : '<p style="color:var(--muted)">Nothing yet. This fills up once calls with Live help on have been saved.</p>');
    return h;
  }
  function lastCall(l) { var c = NV.call; return c && c.id === l.id && c.ended && c.answeredAt && !c.sim ? c : null; }
  function reachHTML(l) {
    if (!lastCall(l)) return '';
    return '<div class="nv-field"><label>Who did you get to? *</label><div class="nv-reach">' + ['Reception only', 'Owner or manager', 'Voicemail / nobody'].map(function (x) { return '<button type="button" class="nv-chip' + (NV.reach === x ? ' on' : '') + '" data-nvreach="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div></div>';
  }
  function draw() {
    var root = NV.root; if (!root) return;
    if (['now', 'cbs', 'follow', 'booked', 'done'].indexOf(NV.tab) === -1) NV.tab = 'now';
    var me = NV.me, g = groups(), open = NV.open && (NV.leads || []).filter(function (l) { return l.id === NV.open; })[0];
    var upcoming = (NV.mine || []).filter(function (b) { return b.at >= Date.now() - 3600000; });
    var html = hero() + funHTML() + '<div class="msg nv-msg" hidden></div>';
    if (open) html += leadCard(open);
    else {
      html += '<div class="nv-tools"><button type="button" class="ms-btn acc" data-nv="get">+ Get more leads' + (NV.free ? ' · ' + NV.free + ' waiting' : '') + '</button>' +
        (me.calendly ? '<a class="ms-btn ghost" target="_blank" rel="noopener" href="' + esc(me.calendly) + '">My Calendly</a>' : '') + '<button type="button" class="ms-btn ghost" data-nv="reload">↻</button></div>' +
        '<div class="nv-tabs">' + [['now', 'Call now', g.callable.length], ['cbs', 'Call-backs', g.cbs.length], ['follow', 'Follow-ups', g.follow.length], ['booked', 'Booked', upcoming.length], ['done', 'Done', g.done.length]].map(function (x) { return '<button type="button" data-nvt="' + x[0] + '" class="' + (NV.tab === x[0] ? 'on' : '') + '">' + x[1] + '<em>' + x[2] + '</em></button>'; }).join('') + '</div>';
      if (NV.tab === 'booked') html += bookingsHTML(NV.mine || [], false) + '<h3 class="nv-h">Team calendar · who\'s booked when</h3><p class="nv-hint">Every call booked with Fred &amp; Taiwo by the whole team, so nobody double-books.</p><div data-teamcal>' + teamCalHTML(NV.team, false) + '</div>';
      else if (NV.leads === null) html += '<div class="ms-empty">Loading leads…</div>';
      if (NV.tab === 'now' && NV.missed && NV.missed.length) html += '<div class="nv-missed"><h4>📲 Missed call-backs (' + NV.missed.length + ')</h4>' + NV.missed.map(function (m) { var ld = (NV.leads || []).filter(function (x) { return x.id === m.id; })[0]; return '<div class="nv-mrow"><span><b>' + esc(m.clinic || m.from) + '</b><small>' + esc(new Date(m.at).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' })) + ' UK · ' + esc(m.from) + '</small></span>' + (ld ? '<button type="button" class="ms-btn acc" data-nvo="' + esc(ld.id) + '">Ring back</button>' : '') + '<button type="button" class="ms-btn ghost" data-mdone="' + m.row + '">Done</button></div>'; }).join('') + '</div>';
      else {
        var list = g[NV.tab] || [];
        html += list.length ? '<div class="nv-list">' + list.map(rowHTML).join('') + '</div>' : '<div class="ms-empty">' + (NV.tab === 'now' ? 'Nobody due right now. Tap "Get more leads" for fresh clinics.' : NV.tab === 'cbs' ? 'No call-backs waiting. They show in Call now 15 mins before the time.' : NV.tab === 'follow' ? 'No follow-ups waiting. No answer / voicemail leads come back here on their next touch day (Day 2, 3, 5, 8, 10).' : 'Nothing here yet.') + '</div>';
      }
    }
    root.innerHTML = html; wire();
  }
  function rowHTML(l) {
    var done = CLOSED.indexOf(l.status) !== -1, cls = done ? 'done' : l.block ? 'wait' : 'go';
    var cbt = CBK.indexOf(l.status) !== -1 && typeof l.cb === 'number' && l.cb ? new Date(l.cb).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) : '';
    var ico = l.status === EMO ? '✉️ ' : l.status === DMO ? '👤 ' : '🕑 ';
    var dueT = Number(l.due) > Date.now() ? new Date(Number(l.due)).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/London' }) : '';
    var tag = done ? l.status : l.parked ? '💤 Parked till ' + dueT : cbt ? (l.cb <= Date.now() + 15 * 60000 ? '🔔 Call back now' : ico + cbt) : dueT ? '🔁 Touch ' + ((l.touches || 0) + 1) + ' · ' + dueT : l.block ? '🕗 ' + (l.local || 'later') : '📞 ' + (l.local || 'now');
    if (l.parked) { done = true; cls = 'done'; } else if (dueT && !cbt) cls = 'wait';
    return '<button type="button" class="nv-row" data-nvo="' + esc(l.id) + '"><span class="nv-av">' + esc(initials(l.clinic)) + '</span><span class="nv-mid"><b>' + (tierOf(l) ? '<span class="nv-tier ' + tierOf(l) + '">' + tierOf(l) + '</span>' : '') + (l.site && l.site.tag === 'Agency on it' ? '<span class="nv-tier" title="Agency on their website">agency</span>' : '') + esc(l.clinic) + (/ALREADY EMAILED/.test(l.notes || '') ? '<span class="nv-em">✉️ emailed</span>' : '') + '</b><small>' + (l.ask && CBK.indexOf(l.status) !== -1 ? '<b class="nv-askfor">' + (l.status === EMO ? '✉️ emailed · ' : '👤 ') + 'ask for ' + esc(l.ask) + '</b> · ' : '') + esc([l.ask && CBK.indexOf(l.status) !== -1 ? '' : l.owner, [l.city, l.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')) + (l.tries ? ' · tried ' + l.tries + '×' : '') + (l.status !== 'New' && !done ? ' · ' + esc(l.status) : '') + '</small></span><span class="nv-tag ' + cls + '">' + esc(tag) + '</span></button>';
  }
  function leadCard(l) {
    var c = NV.call, mine = c && c.id === l.id, inCall = mine && !c.ended, busy = c && !c.ended && !mine;
    var why = l.block || (busy ? 'You\'re on another call.' : '');
    var who = first(l.owner) || 'them';
    var dial = inCall
      ? '<div class="nv-dial"><div class="nv-state" data-nvstate>' + esc(c.label || 'Calling…') + '</div><div class="nv-timer" data-nvtimer>' + (c.answeredAt ? mmss((Date.now() - c.answeredAt) / 1000) : '0:00') + '</div>' + sayHTML(c) +
        '<div class="nv-coach" data-nvhint hidden></div>' +
        '<div class="nv-ctl"><button type="button" class="nv-sm' + (c.muted ? ' on' : '') + '" data-nv="mute" aria-label="Mute">' + (c.muted ? '🔇' : '🎙️') + '</button><span class="nv-ring live"><button type="button" class="nv-btn hang" data-nv="hang" aria-label="Hang up">✕</button></span><span style="width:56px"></span></div></div>'
      : '<div class="nv-dial"><span class="nv-ring"><button type="button" class="nv-btn" data-nv="dial"' + (why ? ' disabled' : '') + ' aria-label="Call ' + esc(who) + '">📞</button></span>' +
        (why ? '<div class="nv-why">' + esc(why) + '</div>' : '<div class="nv-state">Call ' + esc(who) + ' · ' + esc(l.phone) + '</div>') + '</div>';
    var showOut = inCall || (mine && c.ended) || CLOSED.indexOf(l.status) === -1 || NV.rebook === l.id;
    var dr = NV.draft && NV.draft.id === l.id ? NV.draft : { notes: l.repNotes || '' };
    return '<div class="nv-card"><div class="nv-top"><span class="nv-av">' + esc(initials(l.clinic)) + '</span><div><h3>' + esc(l.clinic) + '</h3><p>' + esc([l.owner, [l.city, l.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')) + '</p></div><button type="button" class="nv-back" data-nv="close">← Back</button></div>' +
      '<div class="nv-facts">' + (l.local ? '<span>🕑 Their time ' + esc(l.local) + '</span>' : '') + '<span>Status: ' + esc(l.status) + '</span>' + (l.tries ? '<span>Tried ' + l.tries + '×</span>' : '') + (l.website ? '<span><a target="_blank" rel="noopener" href="' + esc(/^https?:/.test(l.website) ? l.website : 'https://' + l.website) + '">Website</a></span>' : '') + '</div>' +
      (inCall ? '<div class="nv-live"><div><small>On the phone with</small><b>' + esc(l.owner || 'the owner') + '</b><span>' + esc(l.clinic) + '</span></div><div><small>Number</small><b>' + esc(l.phone) + '</b><span>' + esc([l.city, l.state].filter(Boolean).join(', ')) + '</span></div><div><small>Their time</small><b>' + esc(l.local || '') + '</b><span>' + (l.tries ? 'Tried ' + l.tries + '×' : 'First call') + (l.last ? ' · last ' + esc(new Date(l.last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) : '') + '</span></div></div>' : '') +
      (l.ask ? '<div class="nv-note nv-ask"><small>' + (l.status === EMO ? '✉️ Owner wasn\'t in, intro email sent' : '👤 Ask for the owner') + '</small><b>Ask for ' + esc(l.ask) + '</b>' + (l.gate ? '<br>You spoke to: ' + esc(l.gate) : '') + (l.bestTime ? '<br>Best time to catch them: ' + esc(l.bestTime) : '') + (l.direct ? '<br>Direct number: ' + esc(l.direct) : '') + (l.emailed ? '<br>Emailed ' + esc(l.ownerEmail || '') + ' on ' + esc(new Date(l.emailed).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })) : '') + '</div>' : '') +
      (l.noEmail ? '<div class="nv-note"><small>⛔ Asked not to be emailed</small>Call only.</div>' : '') +
      (inCall ? tipFor(c) : '') +
      (l.notes ? '<div class="nv-note"><small>From Nuvora (screened by Nuvora)</small>' + esc(l.notes) + '</div>' : '') + siteHTML(l) +
      (l.repNotes && inCall ? '<div class="nv-note"><small>Your notes from last time</small>' + esc(l.repNotes) + '</div>' : '') +
      (l.website && inCall ? '<p style="margin:6px 0"><a target="_blank" rel="noopener" href="' + esc(/^https?:/.test(l.website) ? l.website : 'https://' + l.website) + '">Open their website</a></p>' : '') +
      dial +
      (showOut ? '<div><b style="font-size:14px">How did it go?</b><div class="nv-outs">' + OUT.map(function (o) { return '<button type="button" class="nv-out' + ((dr.pick || l.status) === o[0] ? ' on' : '') + '" data-nvs="' + esc(o[0]) + '"><i>' + o[1] + '</i>' + esc(o[0]) + '</button>'; }).join('') + '</div>' +
        '<div class="nv-book" data-nvdmbox hidden><h4>Who did you speak to?</h4><p class="nv-hint">This goes in your call-back so you ask for the right person. It\'s not a booking: only Booked counts.</p>' +
          '<div class="nv-brief"><label>Who you spoke to (name + role)</label><input data-dm="spoke" placeholder="e.g. Ashley, front desk" value="' + esc(dr.dm && dr.dm.spoke || '') + '">' +
          '<label>The owner\'s name</label><input data-dm="owner" placeholder="e.g. Dr Sarah Jones" value="' + esc(dr.dm && dr.dm.owner || l.owner || '') + '">' +
          '<label>Best time to catch the owner</label><input data-dm="best" placeholder="e.g. after 2pm their time, Tuesdays" value="' + esc(dr.dm && dr.dm.best || '') + '">' +
          '<label>Direct number (if you got one)</label><input data-dm="direct" inputmode="tel" placeholder="Optional" value="' + esc(dr.dm && dr.dm.direct || '') + '"></div></div>' +
        '<div class="nv-book" data-nvembox hidden><h4>Email the owner</h4>' + (l.noEmail ? '<p class="nv-hint">⛔ This clinic asked not to be emailed. Pick another outcome.</p>' : '<p class="nv-hint">You\'ll see the email before it goes. It\'s a set template: you can\'t edit the wording.</p>' +
          '<div class="nv-brief"><label>Owner\'s name</label><input data-emf="name" placeholder="e.g. Dr Sarah Jones" value="' + esc(dr.em && dr.em.name || l.owner || '') + '">' +
          '<label>Best email</label><input data-emf="to" type="email" inputmode="email" placeholder="owner@clinic.com" value="' + esc(dr.em && dr.em.to || l.email || '') + '">' +
          '<div class="nv-emk"><button type="button" class="nv-chip' + (dr.em && dr.em.kind === 'clinic' ? '' : ' on') + '" data-emk="owner">Owner\'s own email</button><button type="button" class="nv-chip' + (dr.em && dr.em.kind === 'clinic' ? ' on' : '') + '" data-emk="clinic">Clinic\'s general email</button></div></div>' +
          '<button type="button" class="ms-btn ghost" data-nv="empreview">Preview the email</button><div data-nvempv></div>') + '</div>' +
        '<div class="nv-book" data-nvwhenbox hidden><h4 data-nvwhenh>When should you call them back?</h4><p class="nv-hint">Tap a time. Grey = the clinic\'s shut then. Your other call-backs and calls with Fred &amp; Taiwo are blocked so you can\'t double up; the lads\' call-backs show so you can see the team\'s day.</p><div data-nvcb><div class="ms-empty">Loading your calendar…</div></div></div>' +
        '<div class="nv-book" data-nvbookbox hidden><h4>1. Pick a slot for the call with ' + esc(hostLabel()) + '</h4><p class="nv-hint">Grey slots are already taken by the team. Times are UK, their time underneath.</p><div data-nvslots><div class="ms-empty">Loading the calendar…</div></div>' +
          '<h4>2. What happened on your call</h4><p class="nv-hint">This is the brief ' + esc(hostLabel()) + ' reads before the call. The more detail, the better the call goes.</p>' + briefForm() + '</div>' +
        reachHTML(l) + '<div class="nv-field"><label for="nv-notes">Notes</label><textarea id="nv-notes" rows="2" data-nvnotes placeholder="What they said, best time, who to ask for">' + esc(dr.notes || '') + '</textarea></div>' +
        '<div class="nv-acts"><button type="button" class="ms-btn acc" data-nv="save">Save</button>' + (NV.me.calendly ? '<a class="ms-btn ghost" data-nvcal target="_blank" rel="noopener" href="' + esc(calLink(l)) + '">Book in my Calendly</a>' : '') + '</div></div>' : '') +
      '<details class="nv-script"><summary>What to say</summary><p><b>1. Open:</b> "hi, i was just wondering, are you taking on any new patients at the moment?"</p><p><b>2. Reveal (straight away):</b> "perfect, that\'s actually why i\'m calling. i\'m not booking in myself, sorry to get your hopes up. my name\'s ' + esc(first(NV.me.name) || '[you]') + ', i\'m calling from nuvora."</p><p><b>3. Owner:</b> "am i speaking to the owner?" / "is that ' + esc(who) + '?"</p><p><b>4. Their number:</b> "and if you could fill those spaces, roughly how many more a month could you take?" (put it in the brief)</p><p><b>5. Pitch:</b> "nice, so [number] more a month. we get you 15 booked appointments in 30 days, and if we don\'t hit 15 you don\'t pay our monthly fee. every patient pays a deposit before they\'re booked, so they turn up."</p><p><b>6. Close:</b> "so you\'ve got room, and you only pay us if we fill it. any reason you wouldn\'t want to see how it works?"</p><p><b>7. Book:</b> "quick call with fred, our co-founder. [day] at [time] or [day] at [time]?" Their time zone. Tap Booked, take email + mobile.</p><p><b>Full?</b> "is that across everything, or are there treatments with a bit more space?"</p><p><b>Price?</b> "it\'s performance based, fred runs the numbers on the call. you don\'t pay our monthly fee until we\'ve booked you 15."</p><p><b>Pain questions:</b> "when an enquiry comes in at 9pm, how fast does someone call them back?" · "how many no-shows in a normal week?" Then one fact: industry research found only 12% of aesthetic enquiries got a same-day reply (RealSelf). More in Academy → Pain points.</p><p><b>Never:</b> prices, "you pay nothing", US results, medicine names, anything about a patient\'s body.</p></details>' + (window.MSLive ? MSLive.html() : '') + (window.MSObj ? MSObj.html('nuvora') : '') + '</div>';
  }
  var SLOTS = null, PICK = { at: 0, host: '', day: 0, brief: {} };
  function hostLabel() { var h = SLOTS && SLOTS.hosts; return h && h.length === 1 ? h[0] : 'Fred & Taiwo'; }
  var BF = [
    ['spoke', 'Who did you speak to? *', 'chips', ['Owner', 'Manager', 'Practitioner', 'Receptionist']],
    ['dm', 'Will the decision maker be on the call?', 'chips', ['Yes', 'No', 'Not sure']],
    ['size', 'Clinic size', 'chips', ['Just them', '2–5 staff', '6+ staff']],
    ['source', 'Where do their patients come from now?', 'multi', ['Instagram', 'Facebook / Meta ads', 'Google', 'Word of mouth', 'An agency', 'Not sure']],
    ['agency', 'Agency they use (if any)', 'text', 'Name, and what they do for them'],
    ['room', 'Room for more appointments? *', 'chips', ['Yes', 'Quiet days', 'Full most weeks']],
    ['quiet', 'Quiet days or times', 'text', 'e.g. Mondays, mornings, January'],
    ['grow', 'Treatments they want more of', 'text', 'e.g. skin, laser, injectables (no brand names)'],
    ['why', 'What got them interested? *', 'area', 'Their words if you can: what made them say yes to the call'],
    ['worries', 'Worries or objections they raised', 'area', 'e.g. price, tried ads before, already has an agency'],
    ['contact', 'Best number or email for the call', 'text', 'If different from the lead'],
    ['temp', 'How keen were they?', 'chips', ['🔥 Hot', 'Warm', 'Unsure']],
    ['brief', 'Anything else they should know', 'area', 'Names, tone, anything said off-script']
  ];
  function briefForm(v) {
    v = v || {};
    return '<div class="nv-brief">' + BF.map(function (f) {
      var id = 'nvb-' + f[0], lab = '<label for="' + id + '">' + esc(f[1]) + '</label>';
      if (f[2] === 'chips' || f[2] === 'multi') { var cur = String(v[f[0]] || '').split(', '); return '<div class="nv-field"><label>' + esc(f[1]) + '</label><div class="nv-chips" data-bk="' + f[0] + '" data-multi="' + (f[2] === 'multi') + '">' + f[3].map(function (o) { return '<button type="button" class="nv-chip' + (cur.indexOf(o) !== -1 ? ' on' : '') + '" data-v="' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div></div>'; }
      if (f[2] === 'area') return '<div class="nv-field">' + lab + '<textarea id="' + id + '" rows="2" data-bt="' + f[0] + '" placeholder="' + esc(f[3]) + '">' + esc(v[f[0]] || '') + '</textarea></div>';
      return '<div class="nv-field">' + lab + '<input id="' + id + '" data-bt="' + f[0] + '" placeholder="' + esc(f[3]) + '" value="' + esc(v[f[0]] || '') + '"></div>';
    }).join('') + '</div>';
  }
  function readBrief(root) {
    var o = {};
    root.querySelectorAll('[data-bk]').forEach(function (g) { var on = Array.prototype.map.call(g.querySelectorAll('.nv-chip.on'), function (b) { return b.dataset.v; }); if (on.length) o[g.dataset.bk] = on.join(', '); });
    root.querySelectorAll('[data-bt]').forEach(function (t) { if (t.value.trim()) o[t.dataset.bt] = t.value.trim(); });
    return o;
  }
  function briefHTML(b) {
    var x = b.brief || {}, rows = BF.filter(function (f) { return x[f[0]]; }).map(function (f) { return '<div><small>' + esc(f[1].replace(' *', '')) + '</small><span>' + esc(x[f[0]]) + '</span></div>'; }).join('');
    return rows ? '<div class="nv-brv">' + rows + '</div>' : '<p class="nv-hint">No brief saved for this one.</p>';
  }
  /** Slot picker: calendar tabs (if more than one), day chips, slot grid. Taken slots greyed with who booked them. */
  function slotsHTML() {
    var S = SLOTS; if (!S) return '<div class="ms-empty">Loading the calendar…</div>';
    if (!S.days.length) return '<div class="ms-empty">No free slots in the next two weeks. Tell Harvey.</div>';
    if (!PICK.host || S.hosts.indexOf(PICK.host) === -1) PICK.host = S.hosts[0];
    var day = S.days[PICK.day] || S.days[0], hi = S.hosts.indexOf(PICK.host);
    var free = function (d) { return d.slots.filter(function (x) { return !x.hosts[hi].by; }).length; };
    return (S.hosts.length > 1 ? '<div class="nv-tabs">' + S.hosts.map(function (h) { return '<button type="button" data-host="' + esc(h) + '" class="' + (h === PICK.host ? 'on' : '') + '">' + esc(h) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="nv-days">' + S.days.map(function (d, i) { var n = free(d); return '<button type="button" data-day="' + i + '" class="' + (i === PICK.day ? 'on' : '') + (n ? '' : ' full') + '"><b>' + esc(d.label.split(' ')[0]) + '</b>' + esc(d.label.split(' ').slice(1).join(' ')) + '<em>' + (n ? n + ' free' : 'full') + '</em></button>'; }).join('') + '</div>' +
      '<div class="nv-slots">' + day.slots.map(function (x) { var t = x.hosts[hi]; return t.by ? '<button type="button" class="nv-slot taken" disabled title="' + esc(t.clinic || '') + '"><b>' + esc(x.uk) + '</b><small>' + (t.mine ? 'Yours' : 'Taken · ' + esc(t.by)) + '</small></button>'
        : '<button type="button" class="nv-slot' + (PICK.at === x.at ? ' on' : '') + (x.late ? ' late' : '') + '" data-slot="' + x.at + '"><b>' + (x.late ? '🌙 ' : '') + esc(x.uk) + '</b><small>' + (x.theirs ? esc(x.theirs) + ' them' : 'free') + '</small></button>'; }).join('') + '</div>' +
      '<label class="nv-late"><input type="checkbox" data-late' + (PICK.late ? ' checked' : '') + '> Need a later time? Show after-10pm UK slots (exceptions only: only if they can\'t do earlier)</label>' +
      '<p class="nv-picked" data-picked>' + (PICK.at ? '✓ ' + esc(PICK.host) + ' · ' + new Date(PICK.at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) + ' UK' : 'No slot picked yet.') + '</p>';
  }
  function loadSlots(id) {
    var box = NV.root && NV.root.querySelector('[data-nvslots]');
    return call('nvSlots', { id: id || '', late: !!PICK.late }).then(function (r) { if (!r.ok) { if (box) box.innerHTML = '<div class="ms-empty">' + esc(r.error) + '</div>'; return; } SLOTS = r; paintSlots(); });
  }
  function paintSlots() {
    var box = NV.root && NV.root.querySelector('[data-nvslots]'); if (!box) return;
    box.innerHTML = slotsHTML();
    box.querySelectorAll('[data-host]').forEach(function (b) { b.onclick = function () { PICK.host = b.dataset.host; PICK.at = 0; paintSlots(); }; });
    box.querySelectorAll('[data-day]').forEach(function (b) { b.onclick = function () { PICK.day = Number(b.dataset.day); paintSlots(); }; });
    box.querySelectorAll('[data-slot]').forEach(function (b) { b.onclick = function () { PICK.at = Number(b.dataset.slot); paintSlots(); }; });
    var lt = box.querySelector('[data-late]'); if (lt) lt.onchange = function () { PICK.late = lt.checked; if (!lt.checked && PICK.at) { var sl = SLOTS && [].concat.apply([], SLOTS.days.map(function (d) { return d.slots; })).filter(function (x) { return x.at === PICK.at; })[0]; if (sl && sl.late) PICK.at = 0; } loadSlots(NV.open); };
  }
  var CB = { data: null, day: 0, at: 0 };
  /** Call-back calendar: day strip + hour rows with :00 and :30. */
  function cbHTML() {
    var S = CB.data; if (!S) return '<div class="ms-empty">Loading your calendar…</div>';
    if (!S.days.length) return '<div class="ms-empty">No times left.</div>';
    var day = S.days[CB.day] || S.days[0], hours = {};
    day.slots.forEach(function (x) { var h = x.uk.slice(0, 2); (hours[h] = hours[h] || []).push(x); });
    var mineCount = function (d) { return d.slots.filter(function (x) { return x.items.some(function (i) { return i.mine; }); }).length; };
    var hl = function (h) { h = Number(h); return (h % 12 || 12) + (h < 12 ? 'am' : 'pm'); };
    return '<div class="nv-days">' + S.days.map(function (d, i) { var n = mineCount(d); return '<button type="button" data-cbday="' + i + '" class="' + (i === CB.day ? 'on' : '') + '"><b>' + esc(d.label.split(' ')[0]) + '</b>' + esc(d.label.split(' ').slice(1).join(' ')) + '<em>' + (n ? n + ' yours' : '&nbsp;') + '</em></button>'; }).join('') + '</div>' +
      '<div class="nv-cal">' + Object.keys(hours).map(function (h) {
        return '<div class="nv-hr"><span class="nv-hl">' + hl(h) + '</span>' + hours[h].map(function (x) {
          var mine = x.items.filter(function (i) { return i.mine; })[0], others = x.items.filter(function (i) { return !i.mine; }).map(function (i) { return i.by; });
          if (mine) return '<button type="button" class="nv-slot taken mine" disabled><b>' + esc(x.uk) + '</b><small>' + esc(mine.kind === 'Second call' ? 'Fred call' : 'Call-back') + (mine.clinic ? ': ' + esc(mine.clinic.replace(/\s*\(example\)/, '')) : '') + '</small></button>';
          if (!x.open) return '<button type="button" class="nv-slot shut" disabled><b>' + esc(x.uk) + '</b><small>' + (x.theirs ? esc(x.theirs) + ' · shut' : 'too late') + '</small></button>';
          return '<button type="button" class="nv-slot' + (CB.at === x.at ? ' on' : '') + '" data-cbslot="' + x.at + '"><b>' + esc(x.uk) + '</b><small>' + (x.theirs ? esc(x.theirs) + ' them' : 'free') + '</small>' + (others.length ? '<i class="nv-who">' + esc(others.join(', ')) + '</i>' : '') + '</button>';
        }).join('') + '</div>';
      }).join('') + '</div>' +
      '<p class="nv-picked">' + (CB.at ? '✓ Call back ' + new Date(CB.at).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) + ' UK' : 'No time picked yet.') + '</p>';
  }
  function loadCb(id) { return call('nvSlots', { kind: 'cb', id: id || '' }).then(function (r) { var box = NV.root && NV.root.querySelector('[data-nvcb]'); if (!r.ok) { if (box) box.innerHTML = '<div class="ms-empty">' + esc(r.error) + '</div>'; return; } CB.data = r; if (CB.auto && !CB.at) autoCb(); paintCb(); }); }
  /** "Owner not in – email": default call-back = 2 working days on, same time of day (or the next open slot that day). The rep can tap another. */
  function autoCb() {
    var S = CB.data; if (!S || !S.days.length) return;
    var d = new Date(), n = 0; while (n < 2) { d = new Date(d.getTime() + 864e5); var wd = d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'Europe/London' }); if (wd !== 'Sat' && wd !== 'Sun') n++; }
    var want = d.toLocaleDateString('en-GB', { timeZone: 'Europe/London' }), nowHm = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
    for (var i = 0; i < S.days.length; i++) {
      var open = S.days[i].slots.filter(function (x) { return x.open && !x.items.some(function (it) { return it.mine; }); });
      if (!open.length || new Date(open[0].at).toLocaleDateString('en-GB', { timeZone: 'Europe/London' }) !== want) continue;
      var pickS = open.filter(function (x) { return x.uk >= nowHm; })[0] || open[open.length - 1];
      CB.day = i; CB.at = pickS.at; return;
    }
  }
  function paintCb() {
    var box = NV.root && NV.root.querySelector('[data-nvcb]'); if (!box) return;
    box.innerHTML = cbHTML();
    box.querySelectorAll('[data-cbday]').forEach(function (b) { b.onclick = function () { CB.day = Number(b.dataset.cbday); paintCb(); }; });
    box.querySelectorAll('[data-cbslot]').forEach(function (b) { b.onclick = function () { var y = box.querySelector('.nv-cal').scrollTop; CB.at = Number(b.dataset.cbslot); paintCb(); box.querySelector('.nv-cal').scrollTop = y; }; });
    var cal = box.querySelector('.nv-cal'), firstOpen = cal && (cal.querySelector('.nv-slot.on') || cal.querySelector('[data-cbslot]')); if (firstOpen && !CB.at) cal.scrollTop = Math.max(0, firstOpen.parentNode.offsetTop - cal.offsetTop - 4);
  }
  /** Team calendar: every taken slot coming up, so everyone sees what's booked. */
  function teamCalHTML(S, admin) {
    if (!S) return '<div class="ms-empty">Loading the team calendar…</div>';
    var rows = [];
    S.days.forEach(function (d) { var taken = []; d.slots.forEach(function (x) { x.hosts.forEach(function (h) { if (h.by) taken.push('<div class="nv-tc"><b>' + esc(x.uk) + '</b><span>' + (S.hosts.length > 1 ? esc(h.host) + ' · ' : '') + (h.mine ? 'You' : esc(h.by)) + (h.clinic ? ' · ' + esc(h.clinic) : '') + '</span></div>'); }); }); if (taken.length) rows.push('<div class="nv-tcd"><h5>' + esc(d.label) + '</h5>' + taken.join('') + '</div>'); });
    return rows.length ? rows.join('') : '<div class="ms-empty">Nothing booked in the next two weeks yet.</div>';
  }
  function bookingsHTML(list, admin) {
    if (!list.length) return '<div class="ms-empty">' + (admin ? 'No calls booked with Fred yet.' : 'You haven\'t booked anyone with Fred yet. Your bookings show here with the time.') + '</div>';
    var res = ['Booked', 'Held', 'No-show', 'Cancelled', 'Rescheduled', 'Closed'];
    return list.map(function (b) {
      var d = new Date(b.at), day = d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'Europe/London' }), dm = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' }), hm = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
      return '<div class="nv-bk"><div class="nv-when"><small>' + day + ' ' + dm + '</small>' + (Number(hm.slice(0, 2)) >= 22 ? '🌙 ' : '') + hm + '</div><div style="flex:1;min-width:0"><b>' + esc(b.clinic) + '</b><br><small style="color:var(--muted)">' + esc([b.owner, [b.city, b.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')) + (b.theirs ? ' · their time ' + esc(b.theirs) : '') + (admin ? ' · booked by <b>' + esc(b.by) + '</b>' : '') + '</small></div>' +
        (admin ? '<select data-mark="' + esc(b.id) + '" aria-label="Result">' + res.map(function (r) { return '<option' + (r === b.result ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select>' : '<span class="nv-tag ' + (b.result === 'Held' || b.result === 'Closed' ? 'done' : b.result === 'No-show' || b.result === 'Cancelled' ? 'wait' : 'go') + '">' + esc(b.result) + '</span>') + '</div>' +
        '<details class="nv-bkd"><summary>' + (b.host ? 'With ' + esc(b.host) + ' · ' : '') + 'the brief' + (b.after ? ' · what happened' : '') + '</summary>' + briefHTML(b) +
        (admin ? '<div class="nv-field"><label>What happened on the call with ' + esc(b.host || 'Fred & Taiwo') + '</label><textarea rows="3" data-after="' + esc(b.id) + '" placeholder="How it went, what they asked, price discussed, why they did or didn\'t go ahead">' + esc(b.after || '') + '</textarea></div><div class="nv-field"><label>Next step</label><input data-next="' + esc(b.id) + '" value="' + esc(b.next || '') + '" placeholder="e.g. sending proposal Fri, follow-up call Tue 3pm"></div><button type="button" class="ms-btn acc" data-aftersave="' + esc(b.id) + '">Save notes</button>'
          : (b.after ? '<div class="nv-note"><small>What happened on the call</small>' + esc(b.after) + (b.next ? '<br><b>Next:</b> ' + esc(b.next) : '') + '</div>' : '') + (b.at > Date.now() && b.result === 'Booked' || b.result === 'Rescheduled' ? '<button type="button" class="ms-btn ghost" data-rebook="' + esc(b.id) + '">Change the time</button>' : '')) + '</details>';
    }).join('');
  }
  function calLink(l) {
    var u = NV.me.calendly; if (!u) return '';
    var q = []; if (l.owner) q.push('name=' + encodeURIComponent(l.owner)); if (l.email) q.push('email=' + encodeURIComponent(l.email)); q.push('utm_source=maystone', 'utm_content=' + encodeURIComponent(l.id));
    return u + (u.indexOf('?') === -1 ? '?' : '&') + q.join('&');
  }
  function wire() {
    var root = NV.root, pick = null, lead = function () { return (NV.leads || []).filter(function (l) { return l.id === NV.open; })[0]; };
    root.querySelectorAll('[data-nvt]').forEach(function (b) { b.onclick = function () { NV.tab = b.dataset.nvt; draw(); if (NV.tab === 'booked') { load(); call('nvSlots', {}).then(function (r) { if (r.ok) { NV.team = r; var tc = NV.root.querySelector('[data-teamcal]'); if (tc) tc.innerHTML = teamCalHTML(r, false); } }); } }; });
    root.querySelectorAll('[data-rebook]').forEach(function (b) { b.onclick = function () { NV.rebook = b.dataset.rebook; NV.open = b.dataset.rebook; draw(); var t = NV.root.querySelector('[data-nvs="Booked"]'); if (t) t.click(); }; });
    root.querySelectorAll('[data-bk] .nv-chip').forEach(function (c) { c.onclick = function () { var g = c.parentNode; if (g.dataset.multi !== 'true') g.querySelectorAll('.nv-chip').forEach(function (x) { if (x !== c) x.classList.remove('on'); }); c.classList.toggle('on'); }; });
    root.querySelectorAll('[data-nvo]').forEach(function (b) { b.onclick = function () { NV.open = b.dataset.nvo; draw(); try { root.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }; });
    var nt = root.querySelector('[data-nvnotes]'); if (nt) nt.oninput = function () { NV.draft = Object.assign(NV.draft && NV.draft.id === NV.open ? NV.draft : { id: NV.open }, { notes: nt.value }); };
    if (NV.draft && NV.draft.id === NV.open && NV.draft.pick) pick = NV.draft.pick;
    root.querySelectorAll('[data-nvs]').forEach(function (b) { b.onclick = function () {
      pick = b.dataset.nvs; NV.draft = Object.assign(NV.draft && NV.draft.id === NV.open ? NV.draft : { id: NV.open }, { pick: pick }); root.querySelectorAll('[data-nvs]').forEach(function (x) { x.classList.toggle('on', x === b); });
      var box = root.querySelector('[data-nvwhenbox]'); if (box) { box.hidden = CBK.indexOf(pick) === -1; if (CBK.indexOf(pick) !== -1) { var wh = root.querySelector('[data-nvwhenh]'); if (wh) wh.textContent = pick === EMO ? 'When will you call back? (2 working days picked for you, tap to change)' : pick === DMO ? 'When will you call back to catch the owner?' : 'When should you call them back?'; CB = { data: null, day: 0, at: 0, auto: pick === EMO }; paintCb(); loadCb(NV.open); } }
      var dmb = root.querySelector('[data-nvdmbox]'); if (dmb) dmb.hidden = pick !== DMO;
      var emb = root.querySelector('[data-nvembox]'); if (emb) emb.hidden = pick !== EMO;
      NV.preview = null; var pv = root.querySelector('[data-nvempv]'); if (pv) pv.innerHTML = '';
      var bb = root.querySelector('[data-nvbookbox]'); if (bb) { bb.hidden = pick !== 'Booked'; if (pick === 'Booked') { PICK.at = 0; PICK.day = 0; PICK.late = false; SLOTS = null; paintSlots(); loadSlots(NV.open); } }
    }; });
    if (pick && CBK.indexOf(pick) !== -1 && NV.draft && NV.draft.id === NV.open) {   // redraw (e.g. after hang-up): keep the boxes the rep had open
      var wb0 = root.querySelector('[data-nvwhenbox]'); if (wb0) { wb0.hidden = false; if (CB.data) paintCb(); else loadCb(NV.open); }
      var d0 = root.querySelector('[data-nvdmbox]'); if (d0) d0.hidden = pick !== DMO;
      var e0 = root.querySelector('[data-nvembox]'); if (e0) e0.hidden = pick !== EMO;
    }
    var act = function (k, fn) { var b = root.querySelector('[data-nv="' + k + '"]'); if (b) b.onclick = fn; };
    act('reload', function () { load(); });
    root.querySelectorAll('[data-mdone]').forEach(function (b) { b.onclick = function () { var row = Number(b.dataset.mdone); NV.missed = (NV.missed || []).filter(function (m) { return m.row !== row; }); draw(); call('nvMissedDone', { row: row }); }; });
    act('close', function () { if (NV.call && !NV.call.ended) return; NV.open = null; NV.rebook = null; draw(); });
    act('get', function () { call('nvGet').then(function (r) { toast('<b>' + esc(r.ok ? r.message : r.error) + '</b>', r.ok); load(); }); });
    act('dial', function () { dial(lead()); });
    act('hang', function () { hangup(); });
    act('mute', function () { var c = NV.call; if (!c) return; c.muted = !c.muted; try { if (c.tx) c.tx.mute(c.muted); } catch (e) {} draw(); });
    var readDm = function () { var o = {}; root.querySelectorAll('[data-dm]').forEach(function (i) { o[i.dataset.dm] = i.value.trim(); }); return o; };
    var readEm = function () { var o = {}; root.querySelectorAll('[data-emf]').forEach(function (i) { o[i.dataset.emf] = i.value.trim(); }); var k = root.querySelector('[data-emk].on'); o.kind = k ? k.dataset.emk : 'owner'; return o; };
    root.querySelectorAll('[data-emk]').forEach(function (b) { b.onclick = function () { root.querySelectorAll('[data-emk]').forEach(function (x) { x.classList.toggle('on', x === b); }); NV.draft = Object.assign(NV.draft && NV.draft.id === NV.open ? NV.draft : { id: NV.open }, { em: readEm() }); }; });
    root.querySelectorAll('[data-dm],[data-emf]').forEach(function (i) { i.oninput = i.onchange = function () { NV.draft = Object.assign(NV.draft && NV.draft.id === NV.open ? NV.draft : { id: NV.open }, { dm: readDm(), em: readEm() }); NV.preview = null; var pv = root.querySelector('[data-nvempv]'); if (pv && i.dataset.emf) pv.innerHTML = ''; }; });
    act('empreview', function () {
      var l = lead(), em = readEm(); if (!l) return;
      if (!em.name) { say('Type the owner\'s name.'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.to)) { say('That email doesn\'t look right.'); return; }
      call('nvEmailPreview', { id: l.id, name: em.name, to: em.to }).then(function (r) {
        var pv = root.querySelector('[data-nvempv]'); if (!pv) return;
        if (!r.ok) { say(r.error); return; }
        NV.preview = { id: l.id, to: em.to, name: em.name };
        pv.innerHTML = '<div class="nv-mail"><dl><dt>To</dt><dd>' + esc(em.to) + '</dd><dt>From</dt><dd>' + esc(r.from) + '</dd>' + (r.replyTo ? '<dt>Replies to</dt><dd>' + esc(r.replyTo) + '</dd>' : '') + '<dt>Subject</dt><dd><b>' + esc(r.subject) + '</b></dd></dl><pre>' + esc(r.text) + '</pre>' +
          '<div class="nv-acts"><button type="button" class="ms-btn acc" data-nv="emsend">Send email &amp; save</button></div></div>';
        var sb = pv.querySelector('[data-nv="emsend"]'); if (sb) sb.onclick = function () { NV.sendNow = true; root.querySelector('[data-nv="save"]').click(); };
        try { pv.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      });
    });
    root.querySelectorAll('[data-nvreach]').forEach(function (b) { b.onclick = function () { NV.reach = b.getAttribute('data-nvreach'); root.querySelectorAll('[data-nvreach]').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    act('save', function () {
      var l = lead(); if (!l) return;
      if (NV.call && !NV.call.ended && NV.call.id === l.id) { say('Hang up first, then Save. Your notes stay.'); return; }
      var st = pick || (l.status !== 'New' ? l.status : ''); if (!st) { say('Tap how the call went first.'); return; }
      var lc = lastCall(l); if (lc && !NV.reach) { say('Tap who you got to first: reception, or the owner or manager.'); return; }
      var send = NV.sendNow; NV.sendNow = false;
      var at = st === 'Booked' ? PICK.at : CBK.indexOf(st) !== -1 ? CB.at : 0, wv = '', notes = (root.querySelector('[data-nvnotes]') || {}).value, brief = st === 'Booked' ? readBrief(root) : null;
      if (CBK.indexOf(st) !== -1 && pick && !at) { say('Tap a time to call them back.'); return; }
      var dm = st === DMO ? readDm() : null, em = st === EMO ? readEm() : null;
      if (st === DMO && (!dm.spoke || !dm.owner)) { say('Fill in who you spoke to and the owner\'s name.'); return; }
      if (st === EMO && pick) {
        if (!NV.preview || NV.preview.id !== l.id || NV.preview.to !== em.to || NV.preview.name !== em.name) { say('Tap "Preview the email" first and check it.'); return; }
        if (!send) { say('Check the email, then tap "Send email & save".'); return; }
        em.send = true;
      }
      if (st === 'Booked' && !at) { say('Pick a free slot for the call with ' + hostLabel() + '.'); return; }
      if (st === 'Booked' && (!brief.spoke || !brief.room || !brief.why)) { say('Fill in who you spoke to, room for more and what got them interested.'); return; }
      call('nvOutcome', { id: l.id, status: st, at: at || '', host: st === 'Booked' ? PICK.host : '', late: st === 'Booked' && !!PICK.late, brief: brief, dm: dm, em: em, when: at ? new Date(at).toLocaleString('en-GB', { timeZone: 'Europe/London' }) : '', notes: notes, callId: NV.call && NV.call.id === l.id ? NV.call.callId : '', reached: lc ? NV.reach : '', transcript: lc && window.MSLive && MSLive.transcript ? MSLive.transcript() : '', pops: lc && window.MSLive && MSLive.pops ? MSLive.pops() : '' }).then(function (r) {
        if (!r.ok) { say(r.error); if (r.taken) { if (CBK.indexOf(st) !== -1) { CB.at = 0; loadCb(l.id); } else { PICK.at = 0; loadSlots(l.id); } } return; }
        NV.rebook = null; NV.draft = null;
        NV.preview = null;
        toast(st === 'Booked' ? '<b>Booked in with ' + esc(PICK.host || 'Fred & Taiwo') + ' 🎉</b><span>The slot is yours and it\'s on the leaderboard.</span>' : st === EMO ? '<b>Email sent ✉️</b><span>Call-back is in your calendar.</span>' : st === DMO ? '<b>Saved 👤</b><span>Call-back is in your calendar: ask for ' + esc(dm.owner) + '.</span>' : '<b>Saved</b>', true);
        if (st === 'Booked') { bump('booked'); win(l, at); confetti(); NV.board = null; call('nvBoard').then(function (x) { if (x.ok) NV.board = x; }); }
        var nxt = groups().callable.filter(function (x) { return x.id !== l.id; })[0];
        NV.call = null; NV.open = null; NV.reach = null; if (window.MSLive && MSLive.clear) MSLive.clear();
        load().then(function () { var n2 = nxt && (NV.leads || []).filter(function (x) { return x.id === nxt.id && !x.block && CLOSED.indexOf(x.status) === -1 && isDue(x); })[0]; if (n2 && NV.autoNext !== false) { NV.open = n2.id; draw(); toast('<b>Next: ' + esc(n2.clinic) + '</b><span>Tap the green button when you\'re ready.</span>', true); } });
      });
    });
  }
  /** "2026-12-01T19:30" typed as UK time -> epoch ms. */
  function ukLocalToMs(v) {
    var guess = new Date(v + ':00Z').getTime();
    var off = new Date(guess).toLocaleString('en-GB', { timeZone: 'Europe/London', timeZoneName: 'short' }).indexOf('BST') !== -1 ? 3600000 : 0;
    return guess - off;
  }

  /* ---------- calling ---------- */
  function loadSdk() {
    if (window.Twilio && window.Twilio.Device) return Promise.resolve();
    return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = SDK; s.onload = ok; s.onerror = function () { bad(new Error('Couldn\'t load the calling software.')); }; document.head.appendChild(s); });
  }
  /** A Twilio "Device" for outgoing calls. Tokens last 4 hours; refreshed before they run out. */
  function client() {
    if (NV.client && Date.now() - NV.tokenAt < 3 * 3600000) return Promise.resolve(NV.client);
    return call('nvToken').then(function (r) {
      if (!r.ok) throw new Error(r.error);
      return loadSdk().then(function () {
        if (NV.client) { try { NV.client.updateToken(r.token); NV.tokenAt = Date.now(); return NV.client; } catch (e) { try { NV.client.destroy(); } catch (x) {} } }
        var d = new window.Twilio.Device(r.token, { codecPreferences: ['opus', 'pcmu'], closeProtection: 'You\'re on a call.', logLevel: 'warn', edge: ['dublin', 'ashburn'] });
        d.on('error', function (e) { say('Calling error: ' + (e && (e.message || e.code) || e)); });
        d.on('incoming', incoming);
        d.on('tokenWillExpire', function () { call('nvToken').then(function (t) { if (t.ok) { d.updateToken(t.token); NV.tokenAt = Date.now(); } }); });
        try { d.register(); } catch (e) {}
        NV.client = d; NV.tokenAt = Date.now(); return d;
      });
    });
  }
  /** Wire a Twilio Call to the screen. With answerOnBridge, "accept" fires when the clinic picks up. */
  function watch(tx) {
    tx.on('ringing', function () { setState('Ringing…'); });
    tx.on('accept', function () { var c = NV.call; if (!c) return; if (!c.answeredAt) c.answeredAt = Date.now(); setState('Connected'); tick(); if (window.MSLive) MSLive.onCall(tx); });
    ['disconnect', 'cancel', 'reject'].forEach(function (ev) { tx.on(ev, function () { finish(); }); });
    tx.on('error', function (e) { say('Call error: ' + (e && (e.message || e.code) || e)); finish(); });
  }
  function setState(t) { if (!NV.call) return; NV.call.label = t; var e = NV.root && NV.root.querySelector('[data-nvstate]'); if (e) e.textContent = t; }
  function tick() { var c = NV.call; if (!c || c.ended || !c.answeredAt) return; var e = NV.root && NV.root.querySelector('[data-nvtimer]'); if (e) e.textContent = mmss((Date.now() - c.answeredAt) / 1000); clearTimeout(c.t); c.t = setTimeout(tick, 1000); }
  function dial(l) {
    if (!l || (NV.call && !NV.call.ended)) return;
    if (ukHour() >= (NV.me.ukCutoff || 22)) { say('Calls stop at ' + (NV.me.ukCutoff || 22) + ':00 UK.'); return; }
    if (!DEMO && !NV.me.telnyx && !l._rechecked) { l._rechecked = true; return refreshMe(3).then(function () { dial(l); }); }
    l._rechecked = false;
    var practice = DEMO || !NV.me.telnyx;
    NV.call = { id: l.id, label: 'Connecting…' }; draw();
    Promise.all([practice ? null : client(), call('nvStart', { id: l.id, practice: practice })]).then(function (both) {
      var c = both[0];
      return Promise.resolve(both[1]).then(function (r) {
        if (!r.ok) throw new Error(r.error);
        NV.call.callId = r.callId; NV.call.line = r.line || null; NV.reach = null; if (NV.call.line && NV.root) { var sy = NV.root.querySelector('[data-nvsay]'); if (sy) sy.outerHTML = sayHTML(NV.call); } if (!practice || DEMO) bump('dials');
        if (practice) { setState('Ringing… (practice)'); NV.call.sim = setTimeout(function () { if (NV.call && !NV.call.ended) { NV.call.answeredAt = Date.now(); setState('Connected (practice)'); tick(); if (window.MSLive) MSLive.onPractice(); } }, 2500); return; }
        setState('Calling…');
        return c.connect({ params: { To: r.to, CallId: r.callId } }).then(function (tx) { NV.call.tx = tx; watch(tx); });
      });
    }).catch(function (e) { NV.call = null; draw(); say(e.message); });
  }
  function audioEl() { var a = document.getElementById('nv-audio'); if (!a) { a = document.createElement('audio'); a.id = 'nv-audio'; a.autoplay = true; document.body.appendChild(a); } return a; }
  function hangup() { var c = NV.call; if (!c) return; if (c.tx) { try { c.tx.disconnect(); } catch (e) {} setTimeout(function () { if (NV.call === c && !c.ended) finish(); }, 2500); } else finish(); }
  /** A clinic ringing one of our numbers back: ring this rep's portal. */
  function incoming(tx) {
    if (NV.call && !NV.call.ended) { try { tx.reject(); } catch (e) {} return; }
    var p = tx.customParameters || new Map(), lid = p.get ? p.get('leadId') : '', clinic = p.get ? p.get('clinic') : '', from = tx.parameters && tx.parameters.From || '';
    var box = document.createElement('div'); box.className = 'nv-incoming';
    box.innerHTML = '<div><small>Calling back · Nuvora</small><b>' + esc(clinic || from) + '</b><span>' + esc(from) + '</span></div><button type="button" class="nv-btn" data-in="yes" aria-label="Answer">📞</button><button type="button" class="nv-btn hang" data-in="no" aria-label="Decline">✕</button>';
    document.body.appendChild(box);
    var gone = function () { if (box.parentNode) box.parentNode.removeChild(box); };
    ['cancel', 'disconnect', 'reject'].forEach(function (ev) { tx.on(ev, gone); });
    box.querySelector('[data-in="no"]').onclick = function () { try { tx.reject(); } catch (e) {} gone(); };
    box.querySelector('[data-in="yes"]').onclick = function () {
      gone(); tx.accept(); NV.call = { id: lid || 'IN', tx: tx, label: 'Connected', answeredAt: Date.now(), inbound: true }; watch(tx);
      if (lid && NV.root) { NV.open = lid; NV.tab = 'now'; draw(); } tick();
    };
  }
  function finish() {
    if (window.MSLive) MSLive.stop();
    var c = NV.call; if (!c || c.ended) return;
    c.ended = true; clearTimeout(c.t); clearTimeout(c.sim);
    var secs = c.answeredAt ? (Date.now() - c.answeredAt) / 1000 : 0;
    if (c.answeredAt && (DEMO || !c.sim)) { bump('talked'); bump('secs', secs); }
    c.label = c.answeredAt ? 'Call ended · ' + mmss(secs) : 'No answer';
    if (c.callId) call('nvEnd', { callId: c.callId, seconds: secs, answered: !!c.answeredAt, telnyxId: c.tx && c.tx.parameters ? c.tx.parameters.CallSid || '' : '' });
    draw(); say(c.label + '. Tap how it went, then Save.');
    // Live help heard the call: fill the Notes box for the rep (they can change it) unless they've typed their own
    try {
      var an = c.answeredAt && window.MSLive && MSLive.autoNote ? MSLive.autoNote() : '', nt = NV.root && NV.root.querySelector('[data-nvnotes]');
      if (an && nt && !(NV.draft && NV.draft.id === c.id && NV.draft.notes != null && NV.draft.notes !== (nt.defaultValue || ''))) {
        nt.value = (nt.value.trim() ? nt.value.trim() + '\n' : '') + an;
        NV.draft = Object.assign(NV.draft && NV.draft.id === c.id ? NV.draft : { id: c.id }, { notes: nt.value });
      }
    } catch (e) {}
  }
  window.addEventListener('beforeunload', function (e) { if (NV.call && !NV.call.ended) { e.preventDefault(); e.returnValue = 'You\'re on a call.'; } });

  /* ---------- one leaderboard across offers ---------- */
  /** Takes the portal's weekly board (previews) and adds Nuvora bookings, scaled so a "yes" is worth the same effort on any offer. */
  function board(list) {
    var b = NV.board; if (!b || !list) return null;
    var w = Number(b.weight) || 1, week = b.week || {}, used = {};
    var out = list.map(function (x) {
      var n = 0; Object.keys(week).forEach(function (k) { if (!used[k] && (k === x.name || first(k).toLowerCase() === first(x.name).toLowerCase())) { n += week[k]; used[k] = true; } });
      return Object.assign({}, x, { nuvora: n, points: Math.round(((Number(x.previews) || 0) + n * w) * 10) / 10 });
    });
    out.sort(function (a, c) { return c.points - a.points || (c.sales || 0) - (a.sales || 0); });
    out.forEach(function (x, i) { x.rank = i + 1; });
    return { list: out, weight: w, enough: b.enough, dials: b.dials, rate: b.rate, tradesRate: b.tradesRate };
  }
  function boardNote() {
    var b = NV.board; if (!b) return '';
    return b.enough ? 'Points: a booked preview = 1. A Nuvora call booked with Fred = ' + b.weight + ', because it\'s ' + b.weight + '× harder to get (trades ' + b.tradesRate + '% of dials say yes, Nuvora ' + b.rate + '%). It updates itself as we call.'
      : 'Points: a booked preview = 1 and a Nuvora call booked with Fred = 1 for now. Once Nuvora has ' + 200 + ' real dials, its points adjust to how hard a yes is to get, so every offer scores fairly.';
  }

  /* ---------- admin ---------- */
  function mountAdmin(root, m) {
    css(); root.classList.add('nv'); root.innerHTML = '<div class="ms-empty">Loading…</div>';
    init(m);
    Promise.all([call('nvAdmin'), call('nvAllBookings')]).then(function (rs) {
      var r = rs[0], bk = rs[1]; if (!r.ok) { root.innerHTML = '<div class="ms-empty">' + esc(r.error) + '</div>'; return; }
      var team = (((B().admin && B().admin()) || {}).users || []).filter(function (u) { return !/^Partner/.test(u.role || ''); }), dmap = {};  r.dialers.forEach(function (d) { dmap[String(d.email || '').toLowerCase()] = d; dmap['n:' + first(d.name).toLowerCase()] = d; });
      var cur = r.months[0] || { calls: 0, answered: 0, mins: 0, cost: 0, numbers: r.dialers.filter(function (d) { return d.number; }).length, total: 0, partner: 0, booked: 0, reps: {} };
      var withNum = r.dialers.filter(function (d) { return d.on && d.number; }).length, onCount = r.dialers.filter(function (d) { return d.on; }).length;
      var steps = [[!DEMO, 'Dialler backend deployed'], [r.keySet, 'Twilio connected'], [onCount && withNum === onCount, 'Every Nuvora rep has a US number (' + withNum + '/' + onCount + ')'], [r.dialers.filter(function (d) { return d.on && d.calendly; }).length === onCount && onCount, 'Calendly links added'], [r.live, 'Live (agreement signed)']];
      var bks = (bk && bk.bookings) || [], now = Date.now(), dayEnd = new Date(); dayEnd.setHours(23, 59, 59, 999);
      root.innerHTML = '<div class="ms-panel nv-adm"><h2 style="margin-top:0">Nuvora Scaling' + (DEMO ? ' · practice copy' : '') + '</h2>' +
        '<div class="nv-steps">' + steps.map(function (s, i) { return '<div class="' + (s[0] ? 'ok' : '') + '"><b>' + (s[0] ? '✓' : i + 1) + '</b>' + esc(s[1]) + '</div>'; }).join('') + '</div>' +
        (r.sheet ? '<p><a target="_blank" rel="noopener" href="' + esc(r.sheet) + '">Open the dialler sheet</a> (leads, calls, settings)</p>' : '') +
        '<h3>Live today</h3><div data-live><div class="ms-empty">Loading…</div></div>' +
        '<h3>Coach summary</h3><p style="color:var(--muted);margin:0 0 8px">What happened on the Nuvora phones, from the saved calls. For coaching only: no targets.</p><div class="nv-chips" style="margin-bottom:8px"><button type="button" class="nv-chip on" data-coach="">Yesterday</button><button type="button" class="nv-chip" data-coach="today">Today so far</button></div><div data-coachbox><div class="ms-empty">Loading…</div></div>' +
        '<h3>Reception lines</h3><p style="color:var(--muted);margin:0 0 8px">Each call tries one of the active lines. The one that gets past reception most stays; new ones go in the Lines tab of the dialler sheet once you\'ve OK\'d the wording.</p><div data-lines><div class="ms-empty">Loading…</div></div>' +
        '<div data-allmissed></div>' +
        '<h3>Google Calendar invites</h3><p style="color:var(--muted);margin:0 0 8px">Every booking goes into your Google Calendar with the rep\'s brief, and these people get the invite.</p>' +
        '<div class="row"><input id="nv-inv" autocomplete="off" placeholder="fred@…, taiwo@…" value="' + esc(r.invites || '') + '" style="flex:1;min-width:240px"><button class="btn acc" id="nv-inv-save" type="button">Save</button></div>' +
        '<p style="margin-top:8px"><label><input type="checkbox" id="nv-inv-clinic"' + (String(r.inviteClinic).toLowerCase() === 'yes' ? ' checked' : '') + '> Also send the clinic owner an invite + a reminder email the day before</label><br><small style="color:var(--muted)">It comes from harvey@maystone.uk, so the clinic can see the Maystone address. Leave it off if Fred sends his own invites.</small></p>' +
        '<h3>Who\'s on Nuvora</h3><p style="color:var(--muted);margin:0 0 8px">They keep their trades leads and get a Nuvora switch at the top of Leads.</p><div class="nv-team">' +
        (team.length ? team.filter(function (u) { return u.role !== 'Admin' && (u.status || 'Active') === 'Active'; }).map(function (u) { var d = dmap[String(u.email).toLowerCase()] || dmap['n:' + first(u.name).toLowerCase()], isOn = !!(d && d.on); return '<div class="nv-mate"><span class="nv-av">' + esc(initials(u.name)) + '</span><span><b>' + esc(u.name) + '</b><br><small style="color:var(--muted)">' + (d && d.number ? esc(d.number) : isOn ? 'needs a number' : esc(u.role)) + '</small></span><button type="button" class="nv-sw' + (isOn ? ' on' : '') + '" data-sw="' + esc(u.email) + '" data-swn="' + esc(u.name) + '" aria-pressed="' + isOn + '" aria-label="Nuvora for ' + esc(u.name) + '"></button></div>'; }).join('')
          : r.dialers.map(function (d) { return '<div class="nv-mate"><span class="nv-av">' + esc(initials(d.name)) + '</span><span><b>' + esc(d.name) + '</b></span><span class="nv-tag ' + (d.on ? 'go' : '') + '" style="margin-left:auto">' + (d.on ? 'On' : 'Off') + '</span></div>'; }).join('')) + '</div>' +
        '<h3>Calls booked with Fred</h3><div class="nv-tabs" data-bkf>' + [['up', 'Upcoming'], ['today', 'Today'], ['week', 'This week'], ['past', 'Past'], ['all', 'All']].map(function (x, i) { return '<button type="button" data-bkt="' + x[0] + '" class="' + (i === 0 ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div><div data-bklist></div>' +
        '<h3>Team calendar</h3><p style="color:var(--muted);margin:0 0 8px">Every taken slot for the next two weeks. Slot times and days are in the dialler sheet\'s Settings tab.</p><div data-admcal>' + teamCalHTML(null, true) + '</div>' +
        '<h3>Calls and costs · ' + esc(cur.month || 'this month') + '</h3><div class="nv-kpis"><div><b>' + cur.calls + '</b><small>dials</small></div><div><b>' + cur.answered + '</b><small>answered</small></div><div><b>' + cur.booked + '</b><small>booked</small></div><div><b>' + cur.mins + '</b><small>billable mins</small></div><div><b>$' + Number(cur.total).toFixed(2) + '</b><small>est. cost incl. numbers</small></div><div><b>$' + Number(cur.partner).toFixed(2) + '</b><small>Nuvora\'s half</small></div></div>' +
        (Object.keys(cur.reps).length ? '<table class="nv-tbl" style="margin-top:10px"><tr><th>Rep</th><th>Dials</th><th>Mins</th><th>Booked</th></tr>' + Object.keys(cur.reps).map(function (k) { var x = cur.reps[k]; return '<tr><td>' + esc(k) + '</td><td>' + x.calls + '</td><td>' + x.mins + '</td><td>' + x.booked + '</td></tr>'; }).join('') + '</table>' : '') +
        '<p style="color:var(--muted);font-size:13px">Estimate at $0.018/min (Twilio US calls + browser) + $1.15/number. Put the real Twilio bill on the statement.</p>' +
        '<h3>Twilio</h3>' + (r.keySet ? '<p>✓ Twilio connected.</p>' : '<p>From the Twilio Console home page, paste the <b>Account SID</b> and <b>Auth Token</b>. They\'re stored in the dialler script, never on this page.</p><div class="row"><input id="nv-sid" name="tw-sid" autocomplete="off" placeholder="Account SID (AC…)" style="flex:1;min-width:200px"><input id="nv-key" name="tw-token" type="password" autocomplete="new-password" placeholder="Auth Token" style="flex:1;min-width:200px"><button class="btn acc" id="nv-key-save" type="button">Connect</button></div>') +
        '<p style="margin-top:10px"><button class="btn out" id="nv-setup" type="button"' + (r.keySet ? '' : ' disabled') + '>Set up calling</button> <small style="color:var(--muted)">Safe to press again.</small></p>' +
        (r.keySet && r.need ? '<p><button class="btn acc" id="nv-buy" type="button" data-n="' + r.need + '">Buy ' + r.need + ' US number' + (r.need === 1 ? '' : 's') + '</button> <small style="color:var(--muted)">About £0.87 (US$1.15) a month each, from your Twilio credit. One per Nuvora rep without a number.</small></p>' : '') +
        '<h3>Calendly links</h3><table class="nv-tbl">' + r.dialers.filter(function (d) { return d.on; }).map(function (d) { return '<tr><td style="width:110px"><b>' + esc(d.name) + '</b></td><td><input data-dcal="' + d.row + '" value="' + esc(d.calendly || '') + '" placeholder="https://calendly.com/…"></td><td style="width:80px"><button class="btn out sm" type="button" data-dsave="' + d.row + '">Save</button></td></tr>'; }).join('') + '</table>' +
        '<h3>Test lead</h3><p style="color:var(--muted);margin:0 0 8px">Adds a fake clinic to <b>your</b> Nuvora list so you can try the whole thing: ring, details, booking, calendar. Use your UK mobile or a US number. Test bookings don\'t invite Nuvora or count on the board.</p><div class="row"><input id="nv-tl" autocomplete="off" placeholder="07… or +1…" style="flex:1;min-width:200px"><button class="btn acc" id="nv-tl-add" type="button">Add test lead</button></div>' +
        '<h3>Test call</h3><p style="color:var(--muted);margin:0 0 8px">Rings a US number or your own UK mobile from your dialler login. Real call, costs pennies.</p><div class="row"><input id="nv-test-to" autocomplete="off" placeholder="07… or +1…" style="flex:1;min-width:200px"><button class="btn acc" id="nv-test" type="button">Ring it</button><button class="btn out" id="nv-test-hang" type="button">Hang up</button></div><p id="nv-test-st" style="color:var(--muted)"></p></div>' +
        '<div class="ms-panel" style="margin-top:16px"><h2 style="margin-top:0">What a Nuvora rep sees</h2><div id="nv-admin-dialler"></div></div>';
      var $ = function (id) { return root.querySelector('#' + id); };
      var paintBk = function (f) {
        var sod = new Date(); sod.setHours(0, 0, 0, 0); var mon = new Date(sod); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
        var l = bks.filter(function (b) { return f === 'up' ? b.at >= now - 3600000 : f === 'today' ? b.at >= sod.getTime() && b.at <= dayEnd.getTime() : f === 'week' ? b.at >= mon.getTime() && b.at < mon.getTime() + 7 * 86400000 : f === 'past' ? b.at < now - 3600000 : true; });
        root.querySelector('[data-bklist]').innerHTML = bookingsHTML(l, true);
        root.querySelectorAll('[data-aftersave]').forEach(function (b) { b.onclick = function () { var id = b.dataset.aftersave, sel = root.querySelector('[data-mark="' + id + '"]'), a = root.querySelector('[data-after="' + id + '"]').value, n = root.querySelector('[data-next="' + id + '"]').value;
          call('nvMark', { id: id, result: sel ? sel.value : 'Booked', after: a, next: n }).then(function (x) { toast('<b>' + esc(x.ok ? 'Notes saved' : x.error) + '</b>', x.ok); bks.forEach(function (k) { if (k.id === id) { k.after = a; k.next = n; } }); }); }; });
        root.querySelectorAll('[data-mark]').forEach(function (s) { s.onchange = function () { call('nvMark', { id: s.dataset.mark, result: s.value }).then(function (x) { toast('<b>' + esc(x.ok ? 'Saved: ' + s.value : x.error) + '</b>', x.ok); bks.forEach(function (b) { if (b.id === s.dataset.mark) b.result = s.value; }); }); }; });
      };
      root.querySelectorAll('[data-bkt]').forEach(function (b) { b.onclick = function () { root.querySelectorAll('[data-bkt]').forEach(function (x) { x.classList.toggle('on', x === b); }); paintBk(b.dataset.bkt); }; });
      paintBk('up');
      var paintLive = function () {
        var el = root.querySelector('[data-live]'); if (!el) return;
        call('nvLive').then(function (x) {
          if (!x.ok) { el.innerHTML = '<div class="ms-empty">' + esc(x.error) + '</div>'; return; }
          el.innerHTML = x.reps.length ? '<div class="nv-livegrid">' + x.reps.map(function (v) { var cls = v.onCall ? 'on' : Date.now() - v.last < 30 * 60000 ? 'recent' : ''; return '<div class="nv-lv"><b><span class="nv-dot ' + cls + '"></span>' + esc(v.name) + '</b><small>' + (v.onCall ? 'On a call now' : 'Last call ' + new Date(v.last).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' })) + '</small><div style="margin-top:6px;font-size:14px">' + v.dials + ' dials · ' + v.answered + ' answered · ' + v.mins + ' mins · <b style="display:inline">' + v.booked + ' booked</b></div></div>'; }).join('') + '</div>' : '<div class="ms-empty">No Nuvora calls yet today.</div>';
        });
        call('nvAllMissed').then(function (x) { var el2 = root.querySelector('[data-allmissed]'); if (!el2 || !x.ok) return; el2.innerHTML = x.missed.length ? '<h3>Missed call-backs</h3>' + x.missed.map(function (mm) { return '<div class="nv-mrow"><span><b>' + esc(mm.clinic || mm.from) + '</b><small>' + esc(new Date(mm.at).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' })) + ' UK · ' + esc(mm.from) + ' · ' + esc(mm.rep || 'no rep') + '</small></span></div>'; }).join('') : ''; });
      };
      var loadCoach = function (today) {
        var el = root.querySelector('[data-coachbox]'); if (!el) return; el.innerHTML = '<div class="ms-empty">Loading…</div>';
        call('nvCoach', today ? { today: true } : {}).then(function (x) { el.innerHTML = x.ok ? coachHTML(x) : '<div class="ms-empty">' + esc(x.error || 'Nothing yet.') + '</div>'; });
      };
      root.querySelectorAll('[data-coach]').forEach(function (b) { b.onclick = function () { root.querySelectorAll('[data-coach]').forEach(function (z) { z.classList.toggle('on', z === b); }); loadCoach(b.getAttribute('data-coach') === 'today'); }; });
      loadCoach(false);
      call('nvLines').then(function (x) {
        var el = root.querySelector('[data-lines]'); if (!el) return;
        if (!x.ok) { el.innerHTML = '<div class="ms-empty">' + esc(x.error) + '</div>'; return; }
        el.innerHTML = '<table class="nv-tbl"><tr><th>Line</th><th>Calls</th><th>Got to owner</th><th>Stuck at reception</th><th>Past reception</th><th>Booked</th></tr>' + x.lines.map(function (v) {
          var t = v.stats, tried = t.owner + t.reception, pc = tried ? Math.round(t.owner / tried * 100) + '%' : '–';
          return '<tr' + (v.active ? '' : ' style="opacity:.55"') + '><td><b>' + esc(v.id) + '</b>' + (v.active ? '' : ' (off)') + '<br><small>' + esc(v.text) + '</small></td><td>' + t.calls + '</td><td>' + t.owner + '</td><td>' + t.reception + '</td><td><b>' + pc + '</b>' + (tried && tried < 20 ? '<br><small>too early to tell</small>' : '') + '</td><td>' + t.booked + '</td></tr>';
        }).join('') + '</table>' + answersHTML(x);
      });
      paintLive(); clearInterval(NV.liveT); NV.liveT = setInterval(function () { if (!document.body.contains(root) || !root.offsetParent) { return; } paintLive(); }, 30000);
      if ($('nv-inv-save')) $('nv-inv-save').onclick = function () { call('nvSetSetting', { key: 'Invite emails', value: $('nv-inv').value }).then(function (x) { toast('<b>' + esc(x.ok ? x.message : x.error) + '</b>', x.ok); }); };
      if ($('nv-inv-clinic')) $('nv-inv-clinic').onchange = function () { call('nvSetSetting', { key: 'Invite the clinic', value: this.checked ? 'Yes' : 'No' }).then(function (x) { toast('<b>' + esc(x.ok ? x.message : x.error) + '</b>', x.ok); }); };
      call('nvSlots', {}).then(function (x) { var c = root.querySelector('[data-admcal]'); if (c) c.innerHTML = x.ok ? teamCalHTML(x, true) : esc(x.error); });
      root.querySelectorAll('[data-sw]').forEach(function (b) { b.onclick = function () { var to = !b.classList.contains('on'); b.classList.toggle('on', to); call('nvSetDialer', { email: b.dataset.sw, name: b.dataset.swn, on: to }).then(function (x) { toast('<b>' + esc(x.ok ? x.message : x.error) + '</b>', x.ok); if (!x.ok) b.classList.toggle('on', !to); }); }; });
      if ($('nv-key-save')) $('nv-key-save').onclick = function () { call('nvSetKey', { sid: $('nv-sid').value, token: $('nv-key').value }).then(function (x) { toast('<b>' + esc(x.ok ? x.message : x.error) + '</b>', x.ok); if (x.ok) mountAdmin(root, m); }); };
      $('nv-setup').onclick = function () { this.disabled = true; this.textContent = 'Setting up…'; call('nvSetupCalls').then(function (x) { toast('<b>' + esc(x.ok ? x.message : x.error) + '</b>', x.ok); mountAdmin(root, m); }); };
      root.querySelectorAll('[data-dsave]').forEach(function (b) { b.onclick = function () { var row = b.dataset.dsave; call('nvSaveDialer', { row: row, calendly: root.querySelector('[data-dcal="' + row + '"]').value, on: true }).then(function (x) { toast('<b>' + esc(x.ok ? 'Saved' : x.error) + '</b>', x.ok); }); }; });
      if ($('nv-buy')) $('nv-buy').onclick = function () { var b = this, n = Number(b.dataset.n); b.disabled = true; b.textContent = 'Buying…'; call('nvBuyNumbers', { count: n }).then(function (x) { toast('<b>' + esc(x.ok ? x.message : x.error) + '</b>', x.ok); mountAdmin(root, m); }); };
      $('nv-tl-add').onclick = function () { call('nvAddTestLead', { phone: $('nv-tl').value }).then(function (x) { toast('<b>' + esc(x.ok ? x.message : x.error) + '</b><span>' + (x.ok ? 'Find it under What reps see → Leads → Nuvora, or scroll down here.' : '') + '</span>', x.ok); if (x.ok) mountAdmin(root, m); }); };
      $('nv-test').onclick = function () { testCall($('nv-test-to').value, $('nv-test-st')); };
      $('nv-test-hang').onclick = function () { hangup(); };
      mount($('nv-admin-dialler'), m);
    });
  }
  function testCall(to, st) {
    if (!DEMO && !(NV.me && NV.me.telnyx) && !st.dataset.rechecked) { st.dataset.rechecked = '1'; st.textContent = 'Checking…'; refreshMe(3).then(function () { testCall(to, st); delete st.dataset.rechecked; }); return; }
    if (DEMO || !(NV.me && NV.me.telnyx)) { st.textContent = 'Needs Twilio set up first (Connect, then Set up calling, with at least one US number).'; return; }
    if (NV.call && !NV.call.ended) return;
    NV.call = { id: 'TEST', label: 'Connecting…' }; st.textContent = 'Connecting…';
    client().then(function (c) {
      return call('nvTestStart', { to: to }).then(function (r) {
        if (!r.ok) throw new Error(r.error);
        NV.call.callId = r.callId; return c.connect({ params: { To: r.to, CallId: r.callId } }).then(function (tx) { NV.call.tx = tx; watch(tx); st.textContent = 'Ringing ' + r.to + '… press Hang up to end.'; });
      });
    }).catch(function (e) { NV.call = null; st.textContent = e.message; });
  }


  /* ---------- 2 Dec: answer from the "is calling you now" push ----------
     The push opens maystone.uk/login/#nvcall. Ask the dialler who's waiting, show one big Answer button, join the held call. */
  var PUSHCALL = { busy: false };
  function pushBox(html) {
    var b = document.getElementById('nv-pushcall');
    if (!b) { b = document.createElement('div'); b.id = 'nv-pushcall'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'Incoming call');
      b.style.cssText = 'position:fixed;inset:0;z-index:10000;background:#0B3B52;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;text-align:center;font-family:inherit';
      document.body.appendChild(b); }
    b.innerHTML = html; return b;
  }
  function pushGone() { var b = document.getElementById('nv-pushcall'); if (b && b.parentNode) b.parentNode.removeChild(b); }
  var BIG = 'min-width:220px;min-height:64px;border:0;border-radius:999px;font:700 22px/1 inherit;cursor:pointer;';
  function answerFromPush() {
    if (!/^#nvcall\b/.test(location.hash) || PUSHCALL.busy) return;
    if (!(B().session && B().session())) return;   // not logged in yet: the login screen comes first, then we try again
    PUSHCALL.busy = true; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    pushBox('<p style="font-size:18px;opacity:.85;margin:0">Checking who\'s calling…</p>');
    var warm = client().catch(function () { return null; });   // load the calling software while we ask
    call('nvIncoming').then(function (r) {
      if (!r || !r.ok || !r.waiting) {
        pushBox('<p style="font-size:20px;margin:0;max-width:360px">They\'ve hung up, or the call was already answered.</p><p style="opacity:.8;margin:0">If you missed it, it\'s in your Missed calls.</p><button type="button" data-pc="close" style="' + BIG + 'background:#fff;color:#0B3B52">OK</button>');
        document.querySelector('[data-pc="close"]').onclick = function () { pushGone(); PUSHCALL.busy = false; }; return;
      }
      var left = Math.max(5, (r.hold || 45) - (r.secs || 0));
      pushBox('<p style="font-size:15px;letter-spacing:.08em;text-transform:uppercase;opacity:.8;margin:0">Calling you now · Nuvora</p><h2 style="font-size:30px;margin:0;max-width:420px">' + esc(r.clinic || r.from) + '</h2><p style="margin:0;opacity:.85">' + esc(r.from || '') + ' · on hold, about ' + left + 's left</p>' +
        '<button type="button" data-pc="yes" style="' + BIG + 'background:#22C55E;color:#fff">📞 Answer</button><button type="button" data-pc="no" style="' + BIG + 'min-height:48px;font-size:17px;background:transparent;color:#fff;border:1px solid rgba(255,255,255,.5)">Not now</button>');
      document.querySelector('[data-pc="no"]').onclick = function () { pushGone(); PUSHCALL.busy = false; };
      document.querySelector('[data-pc="yes"]').onclick = function () {
        pushBox('<p style="font-size:20px;margin:0">Connecting…</p>');
        Promise.resolve(warm).then(function (d) { return d || client(); }).then(function (d) { return d.connect({ params: { q: r.q } }); }).then(function (tx) {
          NV.call = { id: r.leadId || 'IN', tx: tx, label: 'Connected', inbound: true }; watch(tx);
          tx.on('accept', function () { NV.call.answeredAt = NV.call.answeredAt || Date.now(); });
          pushBox('<p style="font-size:15px;opacity:.8;margin:0">On the call</p><h2 style="font-size:28px;margin:0">' + esc(r.clinic || r.from) + '</h2><button type="button" data-pc="hang" style="' + BIG + 'background:#DC2626;color:#fff">Hang up</button>');
          document.querySelector('[data-pc="hang"]').onclick = function () { try { tx.disconnect(); } catch (e) {} };
          ['disconnect', 'cancel', 'reject', 'error'].forEach(function (ev) { tx.on(ev, function () { pushGone(); PUSHCALL.busy = false; if (r.leadId && NV.root) { NV.open = r.leadId; NV.tab = 'now'; draw(); } }); });
        }).catch(function (e) { pushBox('<p style="font-size:18px;margin:0;max-width:360px">Couldn\'t connect: ' + esc(e && e.message || e) + '</p><button type="button" data-pc="close" style="' + BIG + 'background:#fff;color:#0B3B52">OK</button>'); document.querySelector('[data-pc="close"]').onclick = function () { pushGone(); PUSHCALL.busy = false; }; });
      };
    });
  }
  window.addEventListener('hashchange', answerFromPush);
  (function waitForLogin() { var n = 0, t = setInterval(function () { if (!/^#nvcall\b/.test(location.hash) || ++n > 240) { clearInterval(t); return; } if (B().session && B().session()) { clearInterval(t); answerFromPush(); } }, 500); })();

  window.MSNuvora = { init: init, on: on, offer: offer, offerBar: offerBar, mount: mount, mountAdmin: mountAdmin, board: board, boardNote: boardNote, demo: DEMO };
})();
