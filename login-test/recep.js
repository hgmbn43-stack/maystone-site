/* Maystone portal – AI Receptionist offer (4 Dec 2026, TEST COPY first).
 * Reps on the "AI Receptionist" offer ring UK trades leads who didn't answer our website calls (the "AI receptionist list" tab).
 * Goal of the call: they ring the DEMO NUMBER and hear the receptionist answer as a sample business. No prices: Harvey or Fin quote.
 * Script + objection answers stay hidden from reps until Harvey OKs the wording (Demos booked › Set-up).
 * Backend: portal actions rc* (portal-script/Receptionist.gs). Until that's deployed, everything here runs as a practice copy
 * with made-up example leads (01632 960xxx = Ofcom's numbers for drama, they never ring anyone). */
(function () {
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var B = function () { return window.MSBridge || {}; };
  var toast = function (h, ok) { if (B().toast) B().toast(h, ok); };
  var RX = /receptionist/i, BLOCK = ['03330159114'];   // David Blundell's live line is never the demo number
  var OUT = [['No answer', '📵'], ['Call back', '🕑'], ['Not interested', '✋'], ['Demo booked', '📞']];
  var CLOSED = ['Not interested', 'Demo booked'];
  var WHY = ['Answers his own calls', 'Has someone / a service already', 'Doesn\'t want AI', 'Too busy to talk', 'Not a business any more'];
  /* DRAFTS for Harvey to check. Not shown to reps until he presses "OK this wording". No stats, no prices, no promises. */
  var DRAFT_SCRIPT = [
    'OPEN',
    '"Hi, is that [their name]? It\'s [your name] from Maystone. We rang you the other day and couldn\'t get through, which is actually why I\'m calling."',
    '',
    'THE QUESTION',
    '"Quick one: when you\'re on a job and a new customer rings, who picks up?"',
    '(Let them answer. Most say nobody, voicemail, or "I ring them back later".)',
    '',
    'WHAT IT IS',
    '"We\'ve got an AI receptionist that picks up when you can\'t, takes the caller\'s details and passes them on to you." [HARVEY: check this matches what the receptionist does today]',
    '',
    'THE ASK',
    '"Easiest way to see if it\'s any good is to hear it. I\'ll give you a number: ring it whenever you\'ve got two minutes and it\'ll answer like it\'s a trades business. If you like it, Harvey or Fin will give you a ring to go through it. Fair?"',
    '',
    'IF YES',
    'Give them the demo number. Get their name, best number and a good time for Harvey or Fin to call. Tap Demo booked.',
    '',
    'NEVER',
    'Prices (Harvey or Fin quote) · promises about jobs or money · pretending it\'s a person'
  ].join('\n');
  var DRAFT_ANSWERS = [
    ['Not interested', 'not interested no thanks not for me', 'Fair enough. Is that because you\'ve got calls covered already, or just bad timing?', 'If they\'ve got it covered, thank them and tap Not interested with the reason.'],
    ['I answer my own calls', 'answer myself pick up own phone always answer', 'Makes sense. What happens when you\'re up a ladder or driving?', 'If they say they ring back later: "that\'s exactly when it picks up for you."'],
    ['I\'ve got voicemail', 'voicemail answerphone leave a message', 'Do most people leave a message, or just hang up and ring the next one?', 'Don\'t argue. Let them think about it, then offer the demo number.'],
    ['People won\'t talk to a robot', 'robot ai computer customers hate', 'Fair worry. That\'s why I\'d rather you just ring it yourself and judge.', 'The demo number does the selling. Don\'t oversell it.'],
    ['How much is it?', 'price cost how much expensive', 'Depends what you need, so Harvey or Fin go through that. Hear it first: if it\'s no good, there\'s nothing to talk about.', 'Never give a number. Book the demo.'],
    ['I\'m busy / on a job', 'busy on a job driving now bad time', 'No worries. I\'ll text you the number to ring when you\'re free. What time suits for a quick call back?', 'Tap Call back with the time they gave.'],
    ['Send me something', 'send email info details', 'The best thing I can send is the number to ring. Takes two minutes. Can I take a time for Harvey or Fin to call after?', 'Get the demo booked rather than an email.'],
    ['Is this a scam?', 'scam who are you legit', 'Fair question. I\'m [your name] from Maystone, we\'re in Shoreham. Nothing to pay to hear the demo.', 'Stay calm and straight. If they want out, let them go.']
  ];
  var RC = { set: null, leads: null, free: 0, open: null, pick: null, demo: false, admin: null, adminAt: 0 };
  var D = null;   // practice copy

  function isPractice() { return RC.demo || /[?&]demo\b/.test(location.search); }
  function demoData() {
    if (D) return D;
    var mk = function (i, b, tr, town, ph) { return { id: 'EX' + i, business: b + ' (example)', trade: tr, town: town, phone: ph, status: 'New', tries: 0, last: '', due: 0, why: '', contact: '', mobile: '', notes: '' }; };
    D = { set: { demoNumber: '', script: '', scriptOk: false, answers: [], answersOk: false, draftScript: '', draftAnswers: [] },
      leads: [mk(1, 'Example Plumbing', 'Plumber', 'Brighton', '01632960001'), mk(2, 'Example Roofing', 'Roofer', 'Worthing', '01632960002'), mk(3, 'Example Electrical', 'Electrician', 'Hove', '01632960003'), mk(4, 'Example Building', 'Builder', 'Lancing', '01632960004'), mk(5, 'Example Decorating', 'Painter and decorator', 'Shoreham-by-Sea', '01632960005')] };
    return D;
  }
  function demo(a, q) {
    var d = demoData();
    if (a === 'rcMe') return { ok: true, settings: d.set, practice: true };
    if (a === 'rcLeads') return { ok: true, free: 0, leads: d.leads.map(function (l) { return Object.assign({}, l); }) };
    if (a === 'rcOutcome') {
      var l = d.leads.filter(function (x) { return x.id === q.id; })[0]; if (!l) return { ok: false, error: 'Not found.' };
      if (q.outcome === 'Call back' && !q.when) return { ok: false, error: 'Pick when to call them back.' };
      if (q.outcome === 'Not interested' && !q.why) return { ok: false, error: 'Say why they weren\'t interested.' };
      if (q.outcome === 'Demo booked' && (!q.contact || !/^0\d{9,10}$/.test(digits(q.mobile)))) return { ok: false, error: !q.contact ? 'Add their name.' : 'Add a UK number Harvey or Fin can ring them on.' };
      l.status = q.outcome; l.tries++; l.last = 'just now'; l.due = q.outcome === 'No answer' ? Date.now() + 3 * 3600000 : q.outcome === 'Call back' ? new Date(q.when).getTime() : 0;
      if (q.why) l.why = q.why; if (q.contact) l.contact = q.contact; if (q.mobile) l.mobile = digits(q.mobile); if (q.notes) l.notes = q.notes; if (q.when) l.callAt = q.when.replace('T', ' ');
      return { ok: true, lead: Object.assign({}, l) };
    }
    if (a === 'rcAdmin') {
      var dm = d.leads.filter(function (x) { return x.status === 'Demo booked'; }).map(function (x) { return Object.assign({ rep: 'You (practice)', result: x.result || '', booked: 'just now', callAt: x.callAt || '' }, x); });
      return { ok: true, practice: true, nums: { list: d.leads.length, claimed: d.leads.length, calledToday: d.leads.filter(function (x) { return x.tries; }).length, demos: dm.length, notInterested: d.leads.filter(function (x) { return x.status === 'Not interested'; }).length }, reps: [{ name: 'You (practice)', leads: d.leads.length, today: d.leads.filter(function (x) { return x.tries; }).length, demos: dm.length, no: d.leads.filter(function (x) { return x.status === 'Not interested'; }).length }], demos: dm, settings: d.set };
    }
    if (a === 'rcDemoResult') { var x = d.leads.filter(function (y) { return y.id === q.id; })[0]; if (x) x.result = q.result; return { ok: true }; }
    if (a === 'rcSaveSettings') {
      var s = q.settings || {};
      if (s.demoNumber != null) { var n = digits(s.demoNumber); if (BLOCK.indexOf(n) !== -1) return { ok: false, error: 'That\'s David Blundell\'s live line. Use the demo number.' }; if (n && !/^0\d{9,10}$/.test(n)) return { ok: false, error: 'That doesn\'t look like a UK number.' }; d.set.demoNumber = n; }
      if (s.script != null) { if (s.script !== d.set.draftScript) { d.set.scriptOk = false; d.set.script = ''; } d.set.draftScript = s.script; } if (s.scriptOk != null) { d.set.scriptOk = !!s.scriptOk && !!d.set.draftScript; d.set.script = d.set.scriptOk ? d.set.draftScript : ''; }
      if (s.answers) { if (JSON.stringify(s.answers) !== JSON.stringify(d.set.draftAnswers)) { d.set.answersOk = false; d.set.answers = []; } d.set.draftAnswers = s.answers; } if (s.answersOk != null) { d.set.answersOk = !!s.answersOk && d.set.draftAnswers.length > 0; d.set.answers = d.set.answersOk ? d.set.draftAnswers : []; }
      return { ok: true, settings: d.set };
    }
    return { ok: false, error: 'Unknown action.' };
  }
  /* backend, falling back to the practice copy until Receptionist.gs is deployed */
  function call(a, q) {
    if (isPractice() || !B().api) return Promise.resolve(demo(a, q || {}));
    return B().api(a, q || {}).then(function (r) { if (r && r.ok === false && /unknown action/i.test(r.error || '')) { RC.demo = true; return demo(a, q || {}); } return r; });
  }
  function digits(v) { var d = String(v || '').replace(/[^\d+]/g, ''); if (/^\+?44/.test(d)) d = '0' + d.replace(/^\+?44/, ''); if (/^[1-9]\d{9}$/.test(d)) d = '0' + d; return d; }
  function pretty(n) { n = digits(n); return /^0[37]\d{9}$/.test(n) ? n.slice(0, 4) + ' ' + n.slice(4, 7) + ' ' + n.slice(7) : /^0\d{10}$/.test(n) ? n.slice(0, 5) + ' ' + n.slice(5) : n; }
  function isMob(n) { return /^07\d{9}$/.test(digits(n)); }
  function on(m) { if (!m) return false; var o = m.offers || []; return o.some(function (x) { return RX.test(x); }); }

  function css() {
    if (document.getElementById('rc-css')) return;
    var st = document.createElement('style'); st.id = 'rc-css';
    st.textContent = [
      '.rc{--rc:#2563EB;--rcs:rgba(37,99,235,.12)}',
      '.rc-offers{display:grid;gap:10px}.rc-offer{display:flex;gap:12px;align-items:center;text-align:left;padding:14px 16px;border-radius:18px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer;font:inherit;width:100%}',
      '.rc-offer i{font-style:normal;font-size:26px;line-height:1}.rc-offer b{display:block;font-size:15px}.rc-offer small{color:var(--muted);font-size:13px}.rc-offer.on{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 22%,transparent)}',
      '.rc-hero{border-radius:22px;padding:20px 22px;color:#fff;background:linear-gradient(135deg,#1E3A8A,#2563EB 60%,#0E7C66);margin-bottom:14px}.rc-hero h2{margin:2px 0 6px;font:700 24px/1.2 var(--head);color:#fff}.rc-hero p{margin:0;opacity:.92}.rc-kick{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;opacity:.8}',
      '.rc-rules{margin-top:12px;font-size:13px;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.14)}.rc-prac{margin:0 0 12px;padding:10px 14px;border-radius:14px;border:1px dashed var(--rc);font-size:14px}',
      '.rc-demo{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:14px 16px;border-radius:18px;border:1.5px solid var(--rc);background:var(--rcs);margin:0 0 14px}.rc-demo b{font:700 22px/1.2 var(--head);font-variant-numeric:tabular-nums}.rc-demo small{display:block;color:var(--muted);font-size:13px}.rc-demo.none{border-style:dashed;background:none}',
      '.rc-sec{margin:18px 0 8px;font-size:13px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}',
      '.rc-row{display:flex;gap:12px;align-items:center;width:100%;text-align:left;padding:12px 14px;border:1px solid var(--line);border-radius:16px;background:var(--bg);color:var(--ink);font:inherit;cursor:pointer;margin-bottom:8px}.rc-row:hover{border-color:var(--rc)}.rc-row b{display:block}.rc-row small{color:var(--muted);font-size:13px}.rc-row .rc-chip{margin-left:auto}',
      '.rc-chip{flex:none;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:var(--chip);color:var(--soft);white-space:nowrap}.rc-chip.Demo{background:#DCFCE7;color:#14532D}.rc-chip.Not{background:#FEE2E2;color:#7F1D1D}.rc-chip.Call{background:#FEF3C7;color:#78350F}',
      '.rc-card{border:1px solid var(--line);border-radius:20px;padding:18px;background:var(--bg);margin-bottom:12px}.rc-card h3{margin:0;font:700 20px/1.25 var(--head)}.rc-card .rc-sub{color:var(--muted);font-size:14px;margin:2px 0 12px}',
      '.rc-acts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.rc-outs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}.rc-outs button{min-height:52px;border-radius:14px;border:1.5px solid var(--line-2);background:var(--bg);color:var(--ink);font:600 15px var(--body);cursor:pointer}.rc-outs button.on{border-color:var(--rc);box-shadow:0 0 0 3px var(--rcs)}',
      '.rc-say{margin:12px 0;padding:12px 14px;border-radius:14px;background:var(--stone);border:1px solid var(--line)}.rc-say h4{margin:0 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}.rc-say pre{margin:0;white-space:pre-wrap;font:15px/1.5 var(--body);color:var(--ink)}.rc-say .rc-wait{color:var(--muted);font-style:italic}',
      '.rc-form{display:grid;gap:10px;margin:10px 0;padding:14px;border-radius:14px;border:1px solid var(--line)}.rc-form label{display:grid;gap:4px;font-size:13px;font-weight:600;color:var(--soft)}.rc-form input,.rc-form textarea,.rc-form select{font:15px var(--body);padding:10px 12px;border-radius:10px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink)}',
      '.rc-whys{display:flex;flex-wrap:wrap;gap:6px}.rc-whys button{padding:6px 12px;border-radius:999px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink);font:500 13px var(--body);cursor:pointer}.rc-whys button.on{background:var(--rc);border-color:var(--rc);color:#fff}',
      '.rc-give{padding:14px;border-radius:14px;background:var(--rcs);border:1.5px solid var(--rc)}.rc-give b{font:700 24px/1.2 var(--head)}.rc-msg{color:#B91C1C;font-size:14px;margin:6px 0}',
      '.rc-adm h3{margin:18px 0 8px;font:700 18px var(--head)}.rc-draft{display:inline-block;font-size:12px;font-weight:700;padding:2px 9px;border-radius:999px;background:#FEF3C7;color:#78350F;margin-left:6px;vertical-align:2px}.rc-draft.ok{background:#DCFCE7;color:#14532D}',
      '.rc-adm textarea{width:100%;min-height:260px;font:14px/1.45 ui-monospace,Menlo,monospace;padding:12px;border-radius:12px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink);box-sizing:border-box}.rc-adm .rc-num input{font:600 18px var(--body);padding:10px 12px;border-radius:10px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink);max-width:240px}',
      'body.mgr .rc-harvey{display:none!important}',
      '@media (max-width:560px){.rc-hero{padding:16px}.rc-hero h2{font-size:20px}.rc-card{padding:14px}.rc-demo b{font-size:19px}}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------- offer picker / switch (used when a rep is on more than one offer) ---------- */
  function offerBar(list, cur) {
    css();
    var info = { trades: ['🇬🇧', 'Trades websites', 'UK tradespeople · free preview'], nuvora: ['🇺🇸', 'Nuvora Scaling', 'US clinics · afternoons &amp; evenings'], recep: ['🤖', 'AI Receptionist', 'UK trades who missed our call · book a demo'] };
    return '<div class="rc-offers" role="tablist" aria-label="Which offer">' + list.map(function (k) { var x = info[k]; return '<button type="button" class="rc-offer' + (k === cur ? ' on' : '') + '" data-offer="' + k + '" aria-selected="' + (k === cur) + '"><i>' + x[0] + '</i><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></button>'; }).join('') + '</div>';
  }

  /* ---------- rep screen ---------- */
  function mount(root, m, preview) {
    css(); RC.root = root; RC.preview = !!preview; root.classList.add('rc');
    if (preview) RC.demo = true;
    if (!RC.set) { root.innerHTML = '<div class="ms-empty">Loading the AI Receptionist list…</div>'; }
    else draw();
    call('rcMe').then(function (r) { if (r.ok) { RC.set = r.settings; setAnswers(); } return call('rcLeads'); }).then(function (r) {
      if (!r.ok) { root.innerHTML = '<div class="ms-empty">' + esc(r.error || 'Couldn\'t load the list.') + '</div>'; return; }
      RC.leads = r.leads; RC.free = r.free; draw();
    });
  }
  function setAnswers() { if (window.MSObj && MSObj.sets) MSObj.sets.recep = (RC.set && RC.set.answersOk ? RC.set.answers : []) || []; }
  function groups() {
    var L = RC.leads || [], now = Date.now(), open = function (l) { return CLOSED.indexOf(l.status) === -1; };
    return { now: L.filter(function (l) { return open(l) && !(l.due > now); }).sort(function (a, b) { return (b.status === 'Call back') - (a.status === 'Call back') || a.tries - b.tries; }),
      later: L.filter(function (l) { return open(l) && l.due > now; }).sort(function (a, b) { return a.due - b.due; }),
      done: L.filter(function (l) { return !open(l); }) };
  }
  function when(ms) { var d = new Date(ms); return d.toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }); }
  function chip(s) { return '<span class="rc-chip ' + esc(String(s).split(' ')[0]) + '">' + esc(s) + '</span>'; }
  function row(l) { return '<button type="button" class="rc-row" data-rcopen="' + esc(l.id) + '"><span><b>' + esc(l.business) + '</b><small>' + esc([l.trade, l.town].filter(Boolean).join(' · ')) + (l.tries ? ' · tried ' + l.tries + 'x' : '') + (l.due > Date.now() ? ' · next ' + esc(when(l.due)) : '') + '</small></span>' + chip(l.status) + '</button>'; }
  function demoBox() {
    var n = RC.set && RC.set.demoNumber;
    return n ? '<div class="rc-demo"><span><small>Demo number to give them</small><b>' + esc(pretty(n)) + '</b></span><small>They ring it and it answers like a sample trades business.</small></div>'
      : '<div class="rc-demo none"><span><small>Demo number</small><b style="font-size:16px">Not set yet</b></span><small>Harvey is adding it. Until then, book a call back instead of a demo.</small></div>';
  }
  function hero() {
    return (isPractice() ? '<div class="rc-prac">🎯 <b>Practice copy.</b> Example businesses, nobody gets rung, nothing is saved.</div>' : '') +
      '<div class="rc-hero"><div class="rc-kick">You\'re calling for</div><h2>AI Receptionist</h2><p>UK trades who didn\'t pick up when we rang about a website. Get them to ring the demo number.</p>' +
      '<div class="rc-rules">Say Maystone · no prices (Harvey or Fin quote) · be straight that it\'s AI · no promises</div></div>' + demoBox();
  }
  function draw() {
    var root = RC.root; if (!root || !RC.set) return; if (!RC.leads) { root.innerHTML = hero() + '<div class="ms-empty">Loading…</div>'; return; }
    if (RC.open) { var l = (RC.leads || []).filter(function (x) { return x.id === RC.open; })[0]; if (l) { root.innerHTML = hero() + card(l); wireCard(l); return; } RC.open = null; }
    var g = groups();
    root.innerHTML = hero() + '<div class="rc-sec">Call now (' + g.now.length + ')</div>' + (g.now.map(row).join('') || '<div class="ms-empty">Nothing to ring right now.' + (RC.free ? '' : ' The list will top up as more leads come in.') + '</div>') +
      (g.later.length ? '<div class="rc-sec">Later (' + g.later.length + ')</div>' + g.later.map(row).join('') : '') +
      (g.done.length ? '<details><summary class="rc-sec" style="cursor:pointer">Done (' + g.done.length + ')</summary>' + g.done.map(row).join('') + '</details>' : '');
    root.querySelectorAll('[data-rcopen]').forEach(function (b) { b.addEventListener('click', function () { RC.open = b.getAttribute('data-rcopen'); RC.pick = null; draw(); window.scrollTo(0, 0); }); });
  }
  function sayBox() {
    var s = RC.set || {};
    return '<div class="rc-say"><h4>What to say</h4>' + (s.scriptOk && s.script ? '<pre>' + esc(s.script) + '</pre>' : '<p class="rc-wait">Script coming soon: Harvey is checking the wording.</p>') + '</div>';
  }
  function objBox() {
    var s = RC.set || {};
    if (!(s.answersOk && s.answers && s.answers.length)) return '<div class="rc-say"><h4>They said something?</h4><p class="rc-wait">Objection answers coming soon: Harvey is checking the wording.</p></div>';
    return window.MSObj ? MSObj.html('recep') : '';
  }
  function card(l) {
    var tel = digits(l.phone), p = RC.pick, practice = isPractice();
    var h = '<div class="rc-card"><button type="button" class="pn-back" data-rcback style="background:none;border:0;padding:0;margin:0 0 8px;color:var(--accent);font:600 14px var(--body);cursor:pointer">← Back to the list</button>' +
      '<h3>' + esc(l.business) + '</h3><div class="rc-sub">' + esc([l.trade, l.town].filter(Boolean).join(' · ')) + (l.tries ? ' · tried ' + l.tries + 'x' + (l.last ? ', last ' + esc(l.last) : '') : '') + ' ' + chip(l.status) + '</div>' +
      '<div class="rc-acts">' + (tel ? (practice ? '<span class="ms-btn acc" style="opacity:.7">Call ' + esc(pretty(tel)) + ' (practice)</span>' : '<a class="ms-btn acc" href="tel:' + esc(tel) + '">Call ' + esc(pretty(tel)) + '</a>') : '<span class="note">No number on this one.</span>') + '</div>' +
      sayBox() + objBox() +
      '<div class="rc-outs">' + OUT.map(function (o) { return '<button type="button" data-rcout="' + esc(o[0]) + '" class="' + (p === o[0] ? 'on' : '') + '">' + o[1] + ' ' + esc(o[0]) + '</button>'; }).join('') + '</div><div data-rcform></div><p class="rc-msg" data-rcmsg hidden></p>' +
      (l.why ? '<p class="note">Why not: ' + esc(l.why) + '</p>' : '') + (l.contact ? '<p class="note">Demo: ' + esc(l.contact) + ' · ' + esc(pretty(l.mobile)) + '</p>' : '') + (l.notes ? '<p class="note">Notes: ' + esc(l.notes) + '</p>' : '') + '</div>';
    return h;
  }
  function soon(min) { var d = new Date(Date.now() + min * 60000); d.setSeconds(0, 0); var z = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function form(l, o) {
    var notes = '<label>Notes (optional)<textarea name="notes" rows="2" maxlength="500"></textarea></label>';
    if (o === 'No answer') return '<div class="rc-form"><p style="margin:0">Back on your list in about 3 hours (or tomorrow morning if it\'s late).</p><button type="button" class="ms-btn acc" data-rcsave>Save: no answer</button></div>';
    if (o === 'Call back') return '<div class="rc-form"><label>When should you ring back?<input type="datetime-local" name="when" value="' + soon(120) + '" required></label>' + notes + '<button type="button" class="ms-btn acc" data-rcsave>Save call back</button></div>';
    if (o === 'Not interested') return '<div class="rc-form"><span style="font-size:13px;font-weight:600;color:var(--soft)">Why? (tap one or type)</span><div class="rc-whys">' + WHY.map(function (w) { return '<button type="button" data-rcwhy="' + esc(w) + '">' + esc(w) + '</button>'; }).join('') + '</div><label>Their reason<input name="why" maxlength="300" placeholder="What they actually said"></label><button type="button" class="ms-btn acc" data-rcsave>Save: not interested</button></div>';
    if (o === 'Demo booked') {
      var n = RC.set && RC.set.demoNumber;
      if (!n) return '<div class="rc-form"><p style="margin:0"><b>No demo number yet.</b> Harvey is adding it. Book a call back for now and say you\'ll send the number.</p></div>';
      return '<div class="rc-form"><div class="rc-give"><small>Give them this number to ring</small><br><b>' + esc(pretty(n)) + '</b><p style="margin:6px 0 0;font-size:14px">It answers like a sample trades business. Read it out twice and get them to write it down.</p></div>' +
        '<label>Their name<input name="contact" maxlength="80" autocomplete="off" required></label>' +
        '<label>Best number for Harvey or Fin to ring<input name="mobile" inputmode="tel" maxlength="20" value="' + esc(isMob(l.phone) ? digits(l.phone) : '') + '" required></label>' +
        '<label>Good time for Harvey or Fin to call (optional)<input type="datetime-local" name="when"></label>' + notes +
        '<button type="button" class="ms-btn acc" data-rcsave>Save demo booked</button></div>';
    }
    return '';
  }
  function wireCard(l) {
    var root = RC.root, f = root.querySelector('[data-rcform]'), msg = root.querySelector('[data-rcmsg]');
    if (window.MSObj) MSObj.wire(root);
    root.querySelector('[data-rcback]').addEventListener('click', function () { RC.open = null; RC.pick = null; draw(); });
    root.querySelectorAll('[data-rcout]').forEach(function (b) { b.addEventListener('click', function () { RC.pick = b.getAttribute('data-rcout'); root.querySelectorAll('[data-rcout]').forEach(function (x) { x.classList.toggle('on', x === b); }); f.innerHTML = form(l, RC.pick); msg.hidden = true; wireForm(l); }); });
    if (RC.pick) { f.innerHTML = form(l, RC.pick); wireForm(l); }
    function wireForm(l) {
      f.querySelectorAll('[data-rcwhy]').forEach(function (b) { b.addEventListener('click', function () { f.querySelectorAll('[data-rcwhy]').forEach(function (x) { x.classList.toggle('on', x === b); }); f.querySelector('[name=why]').value = b.getAttribute('data-rcwhy'); }); });
      var sv = f.querySelector('[data-rcsave]'); if (!sv) return;
      sv.addEventListener('click', function () {
        var v = function (n) { var e = f.querySelector('[name=' + n + ']'); return e ? e.value.trim() : ''; };
        var q = { id: l.id, outcome: RC.pick, notes: v('notes') };
        if (v('when')) q.when = v('when'); if (v('why')) q.why = v('why'); if (v('contact')) q.contact = v('contact'); if (v('mobile')) q.mobile = v('mobile');
        if (q.when && !isPractice()) q.when = new Date(q.when).toISOString();
        sv.disabled = true; sv.textContent = 'Saving…';
        call('rcOutcome', q).then(function (r) {
          if (!r.ok) { sv.disabled = false; sv.textContent = 'Try again'; msg.textContent = r.error || 'Couldn\'t save.'; msg.hidden = false; return; }
          RC.leads = RC.leads.map(function (x) { return x.id === l.id ? r.lead : x; }); RC.open = null; RC.pick = null; RC.admin = null;
          toast(q.outcome === 'Demo booked' ? '📞 Demo booked. Harvey or Fin will take it from here.' : 'Saved: ' + q.outcome, true);
          if (q.outcome === 'Demo booked' && B().confetti) B().confetti();
          draw(); window.scrollTo(0, 0);
        });
      });
    }
  }

  /* ---------- admin: Demos booked + set-up (inside the partner card) ---------- */
  function ansToText(a) { return (a || []).map(function (x) { return '## ' + x[0] + '\nkeys: ' + (x[1] || '') + '\nsay: ' + (x[2] || '') + '\ntip: ' + (x[3] || ''); }).join('\n\n'); }
  function textToAns(t) {
    return String(t || '').split(/^##\s*/m).map(function (b) { b = b.trim(); if (!b) return null; var lines = b.split('\n'), o = [lines[0].trim(), '', '', ''];
      lines.slice(1).forEach(function (ln) { var m = ln.match(/^\s*(keys|say|tip)\s*:\s*(.*)$/i); if (m) o[{ keys: 1, say: 2, tip: 3 }[m[1].toLowerCase()]] = m[2].trim(); });
      return o[0] && o[2] ? o : null; }).filter(Boolean);
  }
  function loadAdmin(force) { if (RC.admin && !force && Date.now() - RC.adminAt < 60000) return Promise.resolve(RC.admin); return call('rcAdmin').then(function (r) { if (r.ok) { RC.admin = r; RC.adminAt = Date.now(); } return r; }); }
  function nums() { return RC.admin ? RC.admin.nums : null; }
  function mountAdmin(root) {
    css(); root.classList.add('rc', 'rc-adm'); root.innerHTML = '<p class="note">Loading the AI Receptionist…</p>';
    loadAdmin(true).then(function (r) { drawAdmin(root, r); });
  }
  function drawAdmin(root, r) {
    if (!r.ok) { root.innerHTML = '<p class="note">' + esc(r.error || 'Couldn\'t load.') + '</p>'; return; }
    var s = r.settings || {}, harvey = !document.body.classList.contains('mgr');
    var scr = s.draftScript || s.script || DRAFT_SCRIPT, ans = (s.draftAnswers && s.draftAnswers.length ? s.draftAnswers : s.answers && s.answers.length ? s.answers : DRAFT_ANSWERS);
    var RES = ['', 'Rang the demo', 'Quoted', 'Sold', 'Not for them'];
    root.innerHTML = (r.practice || isPractice() ? '<div class="rc-prac">🎯 <b>Practice copy.</b> The backend isn\'t switched on yet, so this shows example data and nothing saves. Leads, demos and set-up go live at the switch.</div>' : '') +
      '<h3>Demos booked (' + (r.demos || []).length + ')</h3>' +
      '<div class="scroll"><table><thead><tr><th>Business</th><th>Who to ring</th><th>Good time</th><th>Booked by</th><th>Result</th></tr></thead><tbody>' +
      ((r.demos || []).map(function (d) { return '<tr><td><b>' + esc(d.business) + '</b><small>' + esc([d.trade, d.town].filter(Boolean).join(' · ')) + ' · ' + esc(pretty(d.phone)) + '</small>' + (d.notes ? '<small>' + esc(d.notes) + '</small>' : '') + '</td><td><b>' + esc(d.contact) + '</b><small><a href="tel:' + esc(digits(d.mobile)) + '">' + esc(pretty(d.mobile)) + '</a></small></td><td>' + esc(d.callAt || '–') + '</td><td>' + esc(d.rep) + '<small>' + esc(d.booked || '') + '</small></td><td><select data-rcres="' + esc(d.id) + '">' + RES.map(function (x) { return '<option' + (x === (d.result || '') ? ' selected' : '') + ' value="' + esc(x) + '">' + esc(x || '–') + '</option>'; }).join('') + '</select></td></tr>'; }).join('') || '<tr><td colspan="5" class="empty">No demos booked yet.</td></tr>') +
      '</tbody></table></div>' +
      '<h3>Reps on the list</h3><div class="scroll"><table><thead><tr><th>Rep</th><th class="num">Leads held</th><th class="num">Called today</th><th class="num">Demos</th><th class="num">Not interested</th></tr></thead><tbody>' +
      ((r.reps || []).map(function (x) { return '<tr><td><b>' + esc(x.name) + '</b></td><td class="num">' + x.leads + '</td><td class="num">' + x.today + '</td><td class="num">' + x.demos + '</td><td class="num">' + x.no + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="empty">Nobody has called yet.</td></tr>') + '</tbody></table></div>' +
      '<div class="rc-harvey"><h3>Set-up (Harvey only)</h3>' +
      '<div class="panel" style="margin-bottom:12px"><b>Demo number</b><p class="note" style="margin:4px 0 8px">The number reps give out. Not David Blundell\'s line.</p><div class="rc-num" style="display:flex;gap:8px;flex-wrap:wrap"><input data-rcnum inputmode="tel" value="' + esc(s.demoNumber || '') + '" placeholder="e.g. 0333 …"><button type="button" class="btn acc" data-rcsavenum>Save number</button></div></div>' +
      '<div class="panel" style="margin-bottom:12px"><b>What to say</b>' + (s.scriptOk ? '<span class="rc-draft ok">OK\'d · reps see it</span>' : '<span class="rc-draft">DRAFT · reps see nothing</span>') + '<p class="note" style="margin:4px 0 8px">Edit, save, then press OK when you\'re happy with the wording.</p><textarea data-rcscript>' + esc(scr) + '</textarea>' +
      '<div class="rc-acts"><button type="button" class="btn out" data-rcsavescript>Save draft</button><button type="button" class="btn acc" data-rcokscript="1">OK this wording: show reps</button>' + (s.scriptOk ? '<button type="button" class="btn out" data-rcokscript="0">Hide from reps</button>' : '') + '</div></div>' +
      '<div class="panel"><b>Objection answers</b>' + (s.answersOk ? '<span class="rc-draft ok">OK\'d · reps see them</span>' : '<span class="rc-draft">DRAFT · reps see nothing</span>') + '<p class="note" style="margin:4px 0 8px">One block per objection: <code>## name</code>, then <code>keys:</code> (words reps might type), <code>say:</code>, <code>tip:</code>.</p><textarea data-rcans>' + esc(ansToText(ans)) + '</textarea>' +
      '<div class="rc-acts"><button type="button" class="btn out" data-rcsaveans>Save draft</button><button type="button" class="btn acc" data-rcokans="1">OK these answers: show reps</button>' + (s.answersOk ? '<button type="button" class="btn out" data-rcokans="0">Hide from reps</button>' : '') + '</div></div>' +
      '<p class="rc-msg" data-rcamsg hidden></p></div>';
    var msg = root.querySelector('[data-rcamsg]');
    var save = function (b, settings, done) { b.disabled = true; call('rcSaveSettings', { settings: settings }).then(function (x) { b.disabled = false; if (!x.ok) { msg.textContent = x.error || 'Couldn\'t save.'; msg.hidden = false; return; } msg.hidden = true; toast(done, true); RC.set = null; loadAdmin(true).then(function (rr) { drawAdmin(root, rr); }); }); };
    root.querySelectorAll('[data-rcres]').forEach(function (sel) { sel.addEventListener('change', function () { call('rcDemoResult', { id: sel.getAttribute('data-rcres'), result: sel.value }).then(function (x) { toast(x.ok ? 'Saved' : (x.error || 'Couldn\'t save'), x.ok); }); }); });
    if (!harvey) return;
    root.querySelector('[data-rcsavenum]').addEventListener('click', function (e) { var n = digits(root.querySelector('[data-rcnum]').value); if (BLOCK.indexOf(n) !== -1) { msg.textContent = 'That\'s David Blundell\'s live line. Use the demo number.'; msg.hidden = false; return; } save(e.target, { demoNumber: n }, 'Demo number saved'); });
    root.querySelector('[data-rcsavescript]').addEventListener('click', function (e) { save(e.target, { script: root.querySelector('[data-rcscript]').value }, 'Script draft saved'); });
    root.querySelectorAll('[data-rcokscript]').forEach(function (b) { b.addEventListener('click', function () { var y = b.getAttribute('data-rcokscript') === '1'; save(b, y ? { script: root.querySelector('[data-rcscript]').value, scriptOk: true } : { scriptOk: false }, y ? 'Reps now see the script' : 'Script hidden from reps'); }); });
    root.querySelector('[data-rcsaveans]').addEventListener('click', function (e) { save(e.target, { answers: textToAns(root.querySelector('[data-rcans]').value) }, 'Answers draft saved'); });
    root.querySelectorAll('[data-rcokans]').forEach(function (b) { b.addEventListener('click', function () { var y = b.getAttribute('data-rcokans') === '1'; save(b, y ? { answers: textToAns(root.querySelector('[data-rcans]').value), answersOk: true } : { answersOk: false }, y ? 'Reps now see the answers' : 'Answers hidden from reps'); }); });
  }

  window.MSRecep = { on: on, offerBar: offerBar, mount: mount, mountAdmin: mountAdmin, loadAdmin: loadAdmin, nums: nums, practice: isPractice, draft: { script: DRAFT_SCRIPT, answers: DRAFT_ANSWERS }, _t: { textToAns: textToAns, ansToText: ansToText, digits: digits, demo: demo } };
})();
