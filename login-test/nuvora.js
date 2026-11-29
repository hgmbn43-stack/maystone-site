/* Maystone portal – Nuvora dialler (29 Nov 2026).
 * Only reps on the Nuvora trial (and staff) see it. Manual click-to-call in the browser via Telnyx, one call at a time.
 * Talks to its own backend ("Maystone Nuvora dialler" Apps Script), never the UK call lists.
 * Practice mode (no Telnyx yet, or ?demo in the address) walks through everything without ringing anyone.
 */
(function () {
  var API = window.NV_API || '';
  var DEMO = !API || /[?&]demo\b/.test(location.search);
  var SDK = 'https://cdn.jsdelivr.net/npm/@telnyx/webrtc@2.27.4/lib/bundle.js';
  var NV = { me: null, leads: null, free: 0, f: 'now', open: null, call: null, client: null, tokenAt: 0, asked: false, cbs: [] };
  var STATUS = ['No answer', 'Voicemail', 'Call back', 'Booked', 'Not interested', 'Wrong number', 'Do not call'];
  var CLOSED = ['Booked', 'Not interested', 'Wrong number', 'Do not call', 'Duplicate'];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var toast = function (h, ok) { if (window.MSBridge && MSBridge.toast) MSBridge.toast(h, ok); };
  var confetti = function () { if (window.MSBridge && MSBridge.confetti) MSBridge.confetti(); };
  var session = function () { return window.MSBridge && MSBridge.session ? MSBridge.session() : ''; };

  /* ---------- backend (or the practice copy) ---------- */
  function call(action, data) {
    if (DEMO) return Promise.resolve(demo(action, data || {}));
    var body = Object.assign({ action: action, session: session() }, data || {});
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: 'Couldn\'t reach the dialler. Check your connection.' }; });
  }
  var D = null;
  function demo(a, q) {
    var now = new Date(), uk = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', hour12: false }).format(now));
    if (!D) {
      var mk = function (i, clinic, owner, city, st, tz) { return { id: 'DEMO' + i, clinic: clinic, owner: owner, phone: '+1 555 01' + (10 + i), email: '', website: '', city: city, state: st, tz: tz, notes: 'Example clinic for practice (not real).', status: 'New', tries: 0, repNotes: '' }; };
      D = { leads: [mk(1, 'Glow Aesthetics (example)', 'Dr Sarah Example', 'Miami', 'FL', 'America/New_York'), mk(2, 'Radiance Med Spa (example)', 'Jen Example', 'Austin', 'TX', 'America/Chicago'),
        mk(3, 'Ageless Skin Studio (example)', 'Maria Example', 'Denver', 'CO', 'America/Denver'), mk(4, 'Pure Glow Clinic (example)', 'Amy Example', 'San Diego', 'CA', 'America/Los_Angeles'),
        mk(5, 'Contour Aesthetics (example)', 'Lisa Example', 'Atlanta', 'GA', 'America/New_York'), mk(6, 'Fresh Face MedSpa (example)', 'Kate Example', 'Chicago', 'IL', 'America/Chicago')], calls: 0 };
    }
    var block = function (l) {
      if (uk >= 22) return 'Calls stop at 22:00 UK time.';
      if (CLOSED.indexOf(l.status) !== -1) return 'This lead is closed (' + l.status + ').';
      var h = Number(new Intl.DateTimeFormat('en-US', { timeZone: l.tz, hour: 'numeric', hour12: false }).format(now)) % 24;
      if (h < 8 || h >= 20) return 'It\'s ' + new Intl.DateTimeFormat('en-US', { timeZone: l.tz, hour: 'numeric', minute: '2-digit' }).format(now) + ' for them. Call between 8am and 8pm their time.';
      return '';
    };
    if (a === 'nvMe') return { ok: true, on: true, staff: true, name: 'You', partner: 'Nuvora Scaling', live: false, number: '+1 (555) 010-0000', calendly: 'https://calendly.com/', telnyx: false, ukCutoff: 22, earliest: 8, latest: 20, ukNow: '' };
    if (a === 'nvLeads') return { ok: true, free: 18, leads: D.leads.map(function (l) { return Object.assign({}, l, { local: new Intl.DateTimeFormat('en-US', { timeZone: l.tz, hour: 'numeric', minute: '2-digit' }).format(now), block: block(l) }); }) };
    if (a === 'nvGet') return { ok: true, got: 0, message: 'Practice mode: these 6 example clinics are all you get.' };
    if (a === 'nvStart') { var l = D.leads.filter(function (x) { return x.id === q.id; })[0], b = block(l); if (b) return { ok: false, error: b }; l.tries++; return { ok: true, callId: 'P' + (++D.calls), to: l.phone, from: '' }; }
    if (a === 'nvEnd') return { ok: true };
    if (a === 'nvOutcome') { var o = D.leads.filter(function (x) { return x.id === q.id; })[0]; o.status = q.status; if (q.notes != null) o.repNotes = q.notes; return { ok: true }; }
    if (a === 'nvAdmin') return { ok: true, months: [{ month: 'practice', calls: 0, answered: 0, mins: 0, cost: 0, numbers: 3, total: 3, partner: 1.5, booked: 0, reps: {} }], dialers: [{ row: 2, name: 'Dylan', email: '', on: true, number: '', calendly: '', cred: false }, { row: 3, name: 'Anil', email: '', on: true, number: '', calendly: '', cred: false }, { row: 4, name: 'Gabriel', email: '', on: true, number: '', calendly: '', cred: false }], sheet: '', keySet: false, live: false };
    return { ok: false, error: 'Practice mode: that needs the real dialler.' };
  }

  /* ---------- who sees it ---------- */
  function init(m, rerender) {
    if (rerender) NV.cbs.push(rerender);
    if (NV.asked) return; NV.asked = true;
    try { var c = JSON.parse(localStorage.getItem('maystone.nv') || 'null'); if (c && c.email === (m && m.user && m.user.email)) NV.me = c.me; } catch (e) {}
    call('nvMe').then(function (r) {
      if (!r || !r.ok) return;
      var was = !!(NV.me && NV.me.on); NV.me = r;
      try { localStorage.setItem('maystone.nv', JSON.stringify({ email: m && m.user && m.user.email, me: r })); } catch (e) {}
      if (was !== !!r.on) NV.cbs.forEach(function (f) { try { f(); } catch (e) {} });
    });
  }
  var on = function () { return !!(NV.me && NV.me.on); };
  var NAVITEM = ['nuvora', 'Nuvora', '<path d="M3 5a2 2 0 012-2h2l2 5-2.5 1.5a11 11 0 005 5L13 12l5 2v2a2 2 0 01-2 2A15 15 0 013 5z"/><path d="M15 3h6v6M21 3l-6 6"/>', 'US calls'];

  /* ---------- time helpers ---------- */
  var ukHour = function () { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', hour12: false }).format(new Date())); };
  var ukNow = function () { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' }).format(new Date()); };
  var mmss = function (s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); };

  /* ---------- styles (once) ---------- */
  function css() {
    if (document.getElementById('nv-css')) return;
    var st = document.createElement('style'); st.id = 'nv-css';
    st.textContent = '.nv-ban{display:flex;align-items:center;gap:12px;flex-wrap:wrap;background:#0F3D2E;color:#fff;border-radius:16px;padding:14px 18px;margin-bottom:14px;position:sticky;top:8px;z-index:20;box-shadow:0 6px 18px rgba(0,0,0,.18)}' +
      '.nv-ban b{font-size:18px}.nv-ban small{opacity:.85}.nv-ban .nv-pill{margin-left:auto;background:rgba(255,255,255,.14);border-radius:999px;padding:5px 11px;font-size:13px}' +
      '.nv-ban.practice{background:#5B3FA8}.nv-ban.off{background:#7A2A1F}.nv-rules{font-size:13px;color:var(--ink2,#4A5A70);margin:-4px 0 14px}' +
      '.nv-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}.nv-f{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 12px}' +
      '.nv-list{display:grid;gap:10px}.nv-card{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:14px 16px;border:1px solid #E4DED3;border-radius:14px;background:#fff;color:#142D4C;cursor:pointer;text-align:left;width:100%;font:inherit;color:inherit}' +
      '.nv-card:hover{border-color:#0F3D2E}.nv-card b{display:block;font-size:16px;color:#142D4C}.nv-card small{color:#667385}.nv-st{font-size:12px;border-radius:999px;padding:4px 9px;background:#EEF2F6;white-space:nowrap}.nv-st.ok{background:#E8F5E9;color:#1B5E20}.nv-st.wait{background:#FFF4E0;color:#8A5A00}' +
      '.nv-lead{border:1px solid #E4DED3;border-radius:16px;padding:18px;background:#fff;color:#142D4C;margin-bottom:14px}.nv-lead a{color:#0F3D2E}.nv-lead .ms-chip{color:#142D4C;border-color:#E4DED3;background:#fff}.nv-lead .ms-btn.ghost{color:#142D4C;border-color:#C9D1DB}.nv-lead h3{margin:0 0 4px}.nv-meta{color:#4A5A70;font-size:14px;margin-bottom:10px}' +
      '.nv-call{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:14px 0}.nv-big{font-size:17px;padding:14px 22px;border-radius:14px;border:0;cursor:pointer;font-weight:700}.nv-go{background:#1f7a3a;color:#fff}.nv-go[disabled]{background:#9aa5b1;cursor:not-allowed}' +
      '.nv-hang{background:#B42318;color:#fff}.nv-mute{background:#EEF2F6;color:#142D4C}.nv-state{font-size:16px;font-weight:700}.nv-why{color:#8A5A00;font-size:14px}' +
      '.nv-out{margin-top:10px}.nv-out .ms-chip.on{background:#0F3D2E;color:#fff}.nv-out textarea,.nv-out input{width:100%;box-sizing:border-box;margin-top:8px;padding:10px;border-radius:10px;border:1px solid #E4DED3;font:inherit;background:#fff;color:#142D4C}' +
      '.nv-notes{background:#F6F8FA;border-radius:10px;padding:10px 12px;font-size:14px;margin-top:8px;color:#142D4C}.nv-tbl{width:100%;border-collapse:collapse;font-size:14px}.nv-tbl td,.nv-tbl th{padding:8px;border-bottom:1px solid var(--line,#E4DED3);text-align:left}';
    document.head.appendChild(st);
  }

  /* ---------- the dialler page ---------- */
  function mount(root, m) {
    css(); NV.root = root; NV.m = m;
    if (!NV.me) { root.innerHTML = '<div class="ms-empty">Loading the Nuvora dialler…</div>'; init(m); setTimeout(function () { if (NV.root === root) mount(root, m); }, 1500); return; }
    if (!on()) { root.innerHTML = '<div class="ms-empty">You\'re not on the Nuvora trial.</div>'; return; }
    draw();
    load();
  }
  function load() {
    return call('nvLeads').then(function (r) { if (!r.ok) { say(r.error); return; } NV.leads = r.leads; NV.free = r.free; draw(); });
  }
  function say(t) { var e = NV.root && NV.root.querySelector('.nv-msg'); if (e) { e.textContent = t || ''; e.hidden = !t; } }
  function banner() {
    var me = NV.me, practice = DEMO || !me.telnyx, late = ukHour() >= (me.ukCutoff || 22), notLive = !me.live && !me.staff;
    var cls = late || notLive ? 'off' : practice ? 'practice' : '';
    var pill = late ? 'Calls closed: it\'s past ' + (me.ukCutoff || 22) + ':00 UK' : notLive ? 'Trial not started yet' : practice ? 'Practice mode: nobody gets rung' : 'Live · your number ' + esc(me.number);
    return '<div class="nv-ban ' + cls + '"><span style="font-size:26px">📞</span><div><b>Calling for ' + esc(me.partner || 'Nuvora Scaling') + '</b><br><small>Say "' + esc(me.partner || 'Nuvora Scaling') + '", not Maystone. UK time ' + ukNow() + '</small></div><span class="nv-pill">' + pill + '</span></div>' +
      '<p class="nv-rules">Manual calls only, one at a time · clinic\'s time 8am–8pm · nothing after ' + (me.ukCutoff || 22) + ':00 UK · never name prescription meds, never promise results, no pricing · book owners into your Calendly for Fred.</p>';
  }
  function draw() {
    var root = NV.root; if (!root) return;
    var me = NV.me, leads = NV.leads || [];
    var groups = { now: leads.filter(function (l) { return !l.block && CLOSED.indexOf(l.status) === -1; }), later: leads.filter(function (l) { return l.block && CLOSED.indexOf(l.status) === -1; }), done: leads.filter(function (l) { return CLOSED.indexOf(l.status) !== -1; }) };
    var list = groups[NV.f] || [];
    var open = NV.open && leads.filter(function (l) { return l.id === NV.open; })[0];
    root.innerHTML = banner() +
      '<div class="nv-bar"><button type="button" class="ms-btn acc" data-nv="get">Get more leads' + (NV.free ? ' (' + NV.free + ' waiting)' : '') + '</button>' +
      (me.calendly ? '<a class="ms-btn ghost" target="_blank" rel="noopener" href="' + esc(me.calendly) + '">Open my Calendly</a>' : '<span class="ms-btn ghost" style="opacity:.6">No Calendly link yet (ask Harvey)</span>') +
      '<button type="button" class="ms-btn ghost" data-nv="reload">Refresh</button></div>' +
      '<div class="msg nv-msg" hidden></div>' +
      (open ? leadHTML(open) : '') +
      '<div class="nv-f">' + [['now', 'Call now', groups.now.length], ['later', 'Not now (their time)', groups.later.length], ['done', 'Done', groups.done.length]].map(function (x) { return '<button type="button" class="ms-chip' + (NV.f === x[0] ? ' on' : '') + '" data-nvf="' + x[0] + '">' + x[1] + ' (' + x[2] + ')</button>'; }).join('') + '</div>' +
      (NV.leads === null ? '<div class="ms-empty">Loading leads…</div>' : list.length ? '<div class="nv-list">' + list.map(cardHTML).join('') + '</div>' : '<div class="ms-empty">' + (NV.f === 'now' ? 'Nobody to call right now. Press "Get more leads", or check "Not now".' : 'Nothing here.') + '</div>');
    wire();
  }
  function cardHTML(l) {
    var st = CLOSED.indexOf(l.status) !== -1 ? '' : l.block ? 'wait' : 'ok';
    return '<button type="button" class="nv-card" data-nvo="' + esc(l.id) + '"><span><b>' + esc(l.clinic) + '</b><small>' + esc([l.owner, [l.city, l.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')) + (l.local ? ' · their time ' + esc(l.local) : '') + (l.tries ? ' · tried ' + l.tries + 'x' : '') + '</small></span><span class="nv-st ' + st + '">' + esc(l.status) + '</span></button>';
  }
  function leadHTML(l) {
    var c = NV.call, inCall = c && c.id === l.id && !c.ended, busy = c && !c.ended && c.id !== l.id;
    var why = l.block || (busy ? 'You\'re on another call.' : '');
    var callArea = inCall
      ? '<div class="nv-call"><span class="nv-state" data-nvstate>' + esc(c.label || 'Calling…') + '</span><button type="button" class="nv-big nv-mute" data-nv="mute">' + (c.muted ? 'Unmute' : 'Mute') + '</button><button type="button" class="nv-big nv-hang" data-nv="hang">Hang up</button></div>'
      : '<div class="nv-call"><button type="button" class="nv-big nv-go" data-nv="dial"' + (why ? ' disabled' : '') + '>📞 Call ' + esc(l.owner ? l.owner.split(' ')[0] : 'them') + '</button>' + (why ? '<span class="nv-why">' + esc(why) + '</span>' : '<span class="nv-why" style="color:inherit">' + esc(l.phone) + '</span>') + '</div>';
    var showOut = !inCall && (c && c.id === l.id && c.ended || CLOSED.indexOf(l.status) === -1);
    return '<div class="nv-lead"><div style="display:flex;justify-content:space-between;gap:10px"><div><h3>' + esc(l.clinic) + '</h3><div class="nv-meta">' + esc([l.owner, [l.city, l.state].filter(Boolean).join(', '), l.local ? 'their time ' + l.local : ''].filter(Boolean).join(' · ')) + '</div></div><button type="button" class="ms-btn ghost" data-nv="close">Close</button></div>' +
      (l.website ? '<a href="' + esc(/^https?:/.test(l.website) ? l.website : 'https://' + l.website) + '" target="_blank" rel="noopener">' + esc(l.website) + '</a>' : '') +
      (l.notes ? '<div class="nv-notes"><small>From Nuvora (screened by Nuvora)</small><br>' + esc(l.notes) + '</div>' : '') +
      callArea +
      (showOut ? '<div class="nv-out"><small>How did it go?</small><div class="ms-quick">' + STATUS.map(function (s) { return '<button type="button" class="ms-chip' + (l.status === s ? ' on' : '') + '" data-nvs="' + esc(s) + '">' + esc(s) + '</button>'; }).join('') + '</div>' +
        '<input data-nvwhen placeholder="Call back / booked for (their time), e.g. Tue 2pm" hidden>' +
        '<textarea data-nvnotes rows="2" placeholder="Notes (what they said, who to ask for)">' + esc(l.repNotes || '') + '</textarea>' +
        '<div class="nv-bar" style="margin-top:10px"><button type="button" class="ms-btn acc" data-nv="save">Save</button>' + (NV.me.calendly ? '<a class="ms-btn ghost" data-nvcal target="_blank" rel="noopener" href="' + esc(calLink(l)) + '">Book them in Calendly</a>' : '') + '</div></div>' : '') +
      '</div>';
  }
  function calLink(l) {
    var u = NV.me.calendly; if (!u) return '';
    var q = []; if (l.owner) q.push('name=' + encodeURIComponent(l.owner)); if (l.email) q.push('email=' + encodeURIComponent(l.email)); q.push('utm_source=maystone', 'utm_content=' + encodeURIComponent(l.id));
    return u + (u.indexOf('?') === -1 ? '?' : '&') + q.join('&');
  }
  function wire() {
    var root = NV.root, pick = null;
    root.querySelectorAll('[data-nvf]').forEach(function (b) { b.onclick = function () { NV.f = b.dataset.nvf; draw(); }; });
    root.querySelectorAll('[data-nvo]').forEach(function (b) { b.onclick = function () { NV.open = b.dataset.nvo; draw(); window.scrollTo({ top: 0, behavior: 'smooth' }); }; });
    root.querySelectorAll('[data-nvs]').forEach(function (b) { b.onclick = function () {
      pick = b.dataset.nvs; root.querySelectorAll('[data-nvs]').forEach(function (x) { x.classList.toggle('on', x === b); });
      var w = root.querySelector('[data-nvwhen]'); if (w) w.hidden = !(pick === 'Call back' || pick === 'Booked');
      if (pick === 'Booked' && NV.me.calendly) { var cl = root.querySelector('[data-nvcal]'); if (cl) cl.click(); }
    }; });
    var act = function (k, fn) { var b = root.querySelector('[data-nv="' + k + '"]'); if (b) b.onclick = fn; };
    act('reload', function () { load(); });
    act('close', function () { if (NV.call && !NV.call.ended) return; NV.open = null; draw(); });
    act('get', function () { call('nvGet').then(function (r) { toast('<b>' + esc(r.ok ? r.message : r.error) + '</b>', r.ok); load(); }); });
    act('dial', function () { dial(lead()); });
    act('hang', function () { hangup(); });
    act('mute', function () { var c = NV.call; if (!c) return; c.muted = !c.muted; try { if (c.tx) c.muted ? c.tx.muteAudio() : c.tx.unmuteAudio(); } catch (e) {} draw(); });
    act('save', function () {
      var l = lead(); if (!l) return;
      var st = pick || (l.status !== 'New' ? l.status : ''); if (!st) { say('Tap how the call went first.'); return; }
      var when = (root.querySelector('[data-nvwhen]') || {}).value || '', notes = (root.querySelector('[data-nvnotes]') || {}).value;
      call('nvOutcome', { id: l.id, status: st, when: when, notes: notes, callId: NV.call && NV.call.id === l.id ? NV.call.callId : '' }).then(function (r) {
        if (!r.ok) { say(r.error); return; }
        toast(st === 'Booked' ? '<b>Booked for Fred 🎉</b><span>Nice one.</span>' : '<b>Saved</b>', true);
        if (st === 'Booked') confetti();
        NV.call = null; NV.open = null; load();
      });
    });
  }
  var lead = function () { return (NV.leads || []).filter(function (l) { return l.id === NV.open; })[0]; };

  /* ---------- calling ---------- */
  function loadSdk() {
    if (window.TelnyxWebRTC) return Promise.resolve();
    return new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = SDK; s.onload = ok; s.onerror = function () { bad(new Error('Couldn\'t load the calling software.')); }; document.head.appendChild(s); });
  }
  function client() {
    if (NV.client && Date.now() - NV.tokenAt < 20 * 3600000) return Promise.resolve(NV.client);
    return call('nvToken').then(function (r) {
      if (!r.ok) throw new Error(r.error);
      return loadSdk().then(function () {
        return new Promise(function (ok, bad) {
          try { if (NV.client) NV.client.disconnect(); } catch (e) {}
          var c = new window.TelnyxWebRTC.TelnyxRTC({ login_token: r.token }), done = false;
          c.on('telnyx.ready', function () { if (!done) { done = true; NV.client = c; NV.tokenAt = Date.now(); ok(c); } });
          c.on('telnyx.error', function (e) { if (!done) { done = true; bad(new Error('Calling login failed: ' + (e && e.message || e))); } });
          c.on('telnyx.notification', onNote);
          c.connect();
          setTimeout(function () { if (!done) { done = true; bad(new Error('Calling login timed out. Try again.')); } }, 12000);
        });
      });
    });
  }
  function onNote(n) {
    var c = NV.call; if (!c || !n || n.type !== 'callUpdate' || !n.call || (c.tx && n.call.id !== c.tx.id)) return;
    var s = n.call.state;
    if (s === 'trying' || s === 'requesting' || s === 'new') setState('Calling…');
    else if (s === 'ringing' || s === 'early') setState('Ringing…');
    else if (s === 'active') { if (!c.answeredAt) c.answeredAt = Date.now(); tick(); }
    else if (s === 'hangup' || s === 'destroy' || s === 'purge') finish();
  }
  function setState(t) { if (!NV.call) return; NV.call.label = t; var e = NV.root && NV.root.querySelector('[data-nvstate]'); if (e) e.textContent = t; }
  function tick() { var c = NV.call; if (!c || c.ended || !c.answeredAt) return; setState('Connected ' + mmss((Date.now() - c.answeredAt) / 1000)); clearTimeout(c.t); c.t = setTimeout(tick, 1000); }
  function dial(l) {
    if (!l || (NV.call && !NV.call.ended)) return;
    if (ukHour() >= (NV.me.ukCutoff || 22)) { say('Calls stop at ' + (NV.me.ukCutoff || 22) + ':00 UK time.'); return; }
    var practice = DEMO || !NV.me.telnyx;
    NV.call = { id: l.id, label: 'Checking…', started: Date.now() }; draw();
    var ready = practice ? Promise.resolve(null) : client();
    ready.then(function (c) {
      return call('nvStart', { id: l.id, practice: practice }).then(function (r) {
        if (!r.ok) throw new Error(r.error);
        NV.call.callId = r.callId;
        if (practice) { setState('Ringing… (practice)'); NV.call.sim = setTimeout(function () { if (NV.call && !NV.call.ended) { NV.call.answeredAt = Date.now(); tick(); } }, 2500); return; }
        NV.call.tx = c.newCall({ destinationNumber: r.to, callerNumber: r.from, audio: true, remoteElement: audioEl() });
        setState('Calling…');
      });
    }).catch(function (e) { NV.call = null; draw(); say(e.message); });
  }
  function audioEl() { var a = document.getElementById('nv-audio'); if (!a) { a = document.createElement('audio'); a.id = 'nv-audio'; a.autoplay = true; document.body.appendChild(a); } return a; }
  function hangup() { var c = NV.call; if (!c) return; if (c.tx) { try { c.tx.hangup(); } catch (e) {} setTimeout(function () { if (NV.call === c && !c.ended) finish(); }, 2500); } else finish(); }
  function finish() {
    var c = NV.call; if (!c || c.ended) return;
    c.ended = true; clearTimeout(c.t); clearTimeout(c.sim);
    var secs = c.answeredAt ? (Date.now() - c.answeredAt) / 1000 : 0;
    c.label = c.answeredAt ? 'Call ended (' + mmss(secs) + ')' : 'No answer / ended';
    if (c.callId) call('nvEnd', { callId: c.callId, seconds: secs, answered: !!c.answeredAt, telnyxId: c.tx ? c.tx.id : '' });
    draw(); say(c.label + '. Tap how it went and press Save.');
  }
  window.addEventListener('beforeunload', function (e) { if (NV.call && !NV.call.ended) { e.preventDefault(); e.returnValue = 'You\'re on a call.'; } });

  /* ---------- admin pane (staff) ---------- */
  function mountAdmin(root, m) {
    css(); root.innerHTML = '<div class="ms-empty">Loading…</div>';
    init(m);
    call('nvAdmin').then(function (r) {
      if (!r.ok) { root.innerHTML = '<div class="ms-empty">' + esc(r.error) + '</div>'; return; }
      var cur = r.months[0] || { calls: 0, answered: 0, mins: 0, cost: 0, numbers: 0, total: 0, partner: 0, booked: 0, reps: {} };
      root.innerHTML = '<div class="panel" style="margin-bottom:14px"><h2>Nuvora dialler' + (DEMO ? ' (practice copy)' : '') + '</h2>' +
        '<p>Status: ' + (r.live ? '<b>Live for the trial dialers</b>' : '<b>Not live</b>: only staff can test until "Live (agreement signed)" is Yes in the dialler sheet.') + (r.sheet ? ' · <a target="_blank" rel="noopener" href="' + esc(r.sheet) + '">Open the dialler sheet</a>' : '') + '</p>' +
        '<h3 style="margin-top:14px">1. Telnyx</h3>' + (r.keySet ? '<p>✅ API key saved.</p>' : '<p>Paste your Telnyx API key (Telnyx > Account settings > Keys & credentials > API keys). It\'s stored in the dialler script, never on the page.</p><div class="row"><input id="nv-key" type="password" placeholder="KEY…" style="flex:1;min-width:220px"><button class="btn acc" id="nv-key-save" type="button">Save key</button></div>') +
        '<p style="margin-top:10px"><button class="btn out" id="nv-setup" type="button"' + (r.keySet ? '' : ' disabled') + '>Set up Telnyx</button> <small>Makes the calling profile (with a daily spend cap), the connection and a calling login per dialer, and links your US numbers to the dialers. Buy one US number per dialer in Telnyx first. Safe to press again.</small></p>' +
        '<h3 style="margin-top:14px">2. Dialers</h3><table class="nv-tbl"><tr><th>Name</th><th>On trial</th><th>US number</th><th>Calling login</th><th>Calendly link</th><th></th></tr>' +
        r.dialers.map(function (d) { return '<tr><td>' + esc(d.name) + '<br><small>' + esc(d.email || 'email fills in when they first open it') + '</small></td><td><input type="checkbox" data-don="' + d.row + '"' + (d.on ? ' checked' : '') + '></td><td>' + esc(d.number || '—') + '</td><td>' + (d.cred ? '✅' : '—') + '</td><td><input data-dcal="' + d.row + '" value="' + esc(d.calendly || '') + '" placeholder="https://calendly.com/…" style="width:100%"></td><td><button class="btn out sm" type="button" data-dsave="' + d.row + '">Save</button></td></tr>'; }).join('') + '</table>' +
        '<h3 style="margin-top:14px">3. Calls and costs (' + esc(cur.month || 'this month') + ')</h3><p>' + cur.calls + ' calls · ' + cur.answered + ' answered · ' + cur.mins + ' billable mins · ' + cur.booked + ' booked<br>Est. calls $' + cur.cost.toFixed(2) + ' + numbers $' + cur.numbers.toFixed(2) + ' = <b>$' + cur.total.toFixed(2) + '</b> · Nuvora\'s half <b>$' + cur.partner.toFixed(2) + '</b> (put the real Telnyx bill on the statement)</p>' +
        (Object.keys(cur.reps).length ? '<table class="nv-tbl"><tr><th>Rep</th><th>Calls</th><th>Mins</th><th>Booked</th></tr>' + Object.keys(cur.reps).map(function (k) { var x = cur.reps[k]; return '<tr><td>' + esc(k) + '</td><td>' + x.calls + '</td><td>' + x.mins + '</td><td>' + x.booked + '</td></tr>'; }).join('') + '</table>' : '') +
        '<h3 style="margin-top:14px">4. Test call (staff)</h3><p>Rings any US number or your own UK mobile from your dialler login. Real call, real cost (pennies).</p><div class="row"><input id="nv-test-to" placeholder="07… or +1…" style="flex:1;min-width:200px"><button class="btn acc" id="nv-test" type="button">Ring it</button><button class="btn out" id="nv-test-hang" type="button">Hang up</button></div><p id="nv-test-st"></p></div>' +
        '<div class="panel"><h2>What a rep sees</h2><div id="nv-admin-dialler"></div></div>';
      var $ = function (id) { return root.querySelector('#' + id); };
      if ($('nv-key-save')) $('nv-key-save').onclick = function () { call('nvSetKey', { key: $('nv-key').value }).then(function (x) { toast('<b>' + esc(x.ok ? x.message : x.error) + '</b>', x.ok); if (x.ok) mountAdmin(root, m); }); };
      $('nv-setup').onclick = function () { this.disabled = true; this.textContent = 'Setting up…'; call('nvSetupTelnyx').then(function (x) { alertBox(root, x.ok ? x.message : x.error); mountAdmin(root, m); }); };
      root.querySelectorAll('[data-dsave]').forEach(function (b) { b.onclick = function () { var row = b.dataset.dsave; call('nvSaveDialer', { row: row, calendly: root.querySelector('[data-dcal="' + row + '"]').value, on: root.querySelector('[data-don="' + row + '"]').checked }).then(function (x) { toast('<b>' + esc(x.ok ? 'Saved' : x.error) + '</b>', x.ok); }); }; });
      $('nv-test').onclick = function () { testCall($('nv-test-to').value, $('nv-test-st')); };
      $('nv-test-hang').onclick = function () { hangup(); };
      mount($('nv-admin-dialler'), m);
    });
  }
  function alertBox(root, t) { toast('<b>' + esc(t) + '</b>', true); try { localStorage.setItem('maystone.nvsetup', t); } catch (e) {} }
  function testCall(to, st) {
    if (DEMO || !(NV.me && NV.me.telnyx)) { st.textContent = 'Needs Telnyx set up first (and your own dialler login with a US number).'; return; }
    if (NV.call && !NV.call.ended) return;
    NV.call = { id: 'TEST', label: 'Checking…' }; st.textContent = 'Connecting…';
    client().then(function (c) {
      return call('nvTestStart', { to: to }).then(function (r) {
        if (!r.ok) throw new Error(r.error);
        NV.call.callId = r.callId; NV.call.tx = c.newCall({ destinationNumber: r.to, callerNumber: r.from, audio: true, remoteElement: audioEl() });
        st.textContent = 'Ringing ' + r.to + '… press Hang up to end.';
      });
    }).catch(function (e) { NV.call = null; st.textContent = e.message; });
  }

  window.MSNuvora = { init: init, on: on, NAV: NAVITEM, mount: mount, mountAdmin: mountAdmin, demo: DEMO };
})();
