/* Maystone portal – Garrard Construction pipeline (5 Dec 2026, TEST COPY first).
 * Maystone finds work for Garrard Construction (Ryan, Sompting) from managing agents, block managers and fit-out firms, for 10% of jobs.
 * Reps on the "Garrard Construction" offer ring target firms with the call kit and log the 4 answers.
 * Harvey/Fin: Partners › Garrard Construction › Pipeline (stages, intro register, jobs, values, Maystone's 10%).
 * Ryan sees none of this. Backend: portal actions gr* (portal-script/Garrard.gs). Until that's deployed this runs as a
 * practice copy with made-up firms (01632 960xxx = Ofcom's numbers for drama, they never ring anyone). */
(function () {
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var B = function () { return window.MSBridge || {}; };
  var toast = function (h, ok) { if (B().toast) B().toast(h, ok); };
  var money = function (n) { n = Number(n || 0); return '£' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  var RX = /garrard/i;
  var STAGES = ['To call', 'Spoke', 'Send details', 'Details sent', 'On their list', 'Not interested'];
  var JOB_STAGES = ['New job', 'Passed to Ryan', 'Quoted', 'Won', 'Lost'];
  var FUNNEL = ['To call', 'Spoke', 'Send details', 'Details sent', 'On their list', 'New job', 'Passed to Ryan', 'Quoted', 'Won'];
  var WHY = ['Has their own builders', 'Doesn\'t use outside contractors', 'Needs CHAS / accreditation', 'Not the right area', 'Wrong person, no way through'];
  /* From claude/garrard/call-kit.md. Only say what's in the company pack. */
  var KIT = {
    times: 'Best times: Tue–Thu, 9:30–11:30 and 2–4. Avoid Monday mornings and Friday afternoons.',
    reception: '"hi, is that [firm]? i\'m after whoever deals with maintenance and contractors for the buildings you manage, who\'d that be?"\nIf asked what it\'s about: "it\'s [your name] from maystone, we look after a local building firm, garrard construction in sompting. just want to see if they\'d be any use to your property managers."',
    opener: '"hi [name], [your name] here from maystone. we look after new work for garrard construction, they\'re a building firm in sompting doing repairs, voids, plastering, doors, small refurbs, that kind of thing. i\'m not trying to push you off your usual builders, i\'m just ringing round to see who uses outside contractors and whether a backup would ever be handy. have you got 2 minutes?"',
    close: 'Interested: "best thing is we send over garrard\'s details and you keep them on file. next time something comes up, send it our way and see how they get on. what\'s the best email?"\nNot now: "no worries, can we send their details anyway so you\'ve got them if your usual lad lets you down?"',
    objections: [['"We\'ve got builders"', '"makes sense, most do. this is just for when they can\'t get to something. no harm having a backup on file."'], ['"Send an email"', '"will do, who should i address it to?" (always get a name)'], ['"Do you have CHAS?"', '"not yet, they\'ve got a signed h&s policy and procedures in place. what do you need as a minimum?"'], ['"What insurance?"', 'Only the real figures: £1m public liability, £10m employers\' liability.']],
    donts: 'Don\'t promise attendance times · don\'t name Garrard\'s clients · no prices: Garrard quotes every job · Harvey sends the details email, not you.'
  };
  var GR = { firms: null, free: 0, demo: false, admin: null, adminAt: 0, f: 'todo', q: '' };
  var D = null;

  function css() {
    if (document.getElementById('gr-css')) return;
    var st = document.createElement('style'); st.id = 'gr-css';
    st.textContent = [
      '.gr{--gr:#B45309;--grs:rgba(180,83,9,.10)}',
      '.gr-prac{margin:0 0 12px;padding:10px 14px;border-radius:14px;border:1px dashed var(--gr);font-size:14px}',
      '.gr-kit{margin:12px 0;border:1px solid var(--line);border-radius:14px;background:var(--stone)}.gr-kit>summary{cursor:pointer;padding:12px 14px;font-weight:700;list-style:none}.gr-kit>summary::-webkit-details-marker{display:none}.gr-kit>summary:after{content:"＋";float:right;color:var(--muted)}.gr-kit[open]>summary:after{content:"－"}',
      '.gr-kit .gr-in{padding:0 14px 14px}.gr-kit h4{margin:12px 0 4px;font-size:12px;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}.gr-kit pre{margin:0;white-space:pre-wrap;font:15px/1.5 var(--body);color:var(--ink)}.gr-kit dl{margin:0}.gr-kit dt{font-weight:700;margin-top:6px}.gr-kit dd{margin:2px 0 0}',
      '.gr-qs{display:grid;gap:10px;margin:12px 0;padding:14px;border-radius:14px;border:1.5px solid var(--gr);background:var(--grs)}.gr-qs>b{font-size:15px}.gr-qs label{display:grid;gap:4px;font-size:13px;font-weight:600;color:var(--soft)}.gr-qs input,.gr-qs textarea{font:15px var(--body);padding:10px 12px;border-radius:10px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink)}.gr-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
      '.gr-board{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px;margin:0 0 14px}.gr-board div{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--bg)}.gr-board small{display:block;color:var(--muted);font-size:12px}.gr-board b{font:700 22px/1.25 var(--head);font-variant-numeric:tabular-nums}.gr-board .job{border-color:var(--gr)}.gr-board .won{background:color-mix(in srgb,#22C55E 14%,var(--bg));border-color:color-mix(in srgb,#22C55E 55%,transparent)}',
      '.gr-adm h3{margin:20px 0 8px;font:700 18px var(--head)}.gr-adm td small{display:block;color:var(--muted)}.gr-adm select,.gr-adm input,.gr-adm textarea{font:14px var(--body);padding:7px 9px;border-radius:9px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink)}.gr-adm .gr-val{width:96px}',
      '.gr-needs{border:1.5px solid var(--gr);background:var(--grs);border-radius:16px;padding:14px 16px;margin:0 0 14px}.gr-needs b{display:block;margin-bottom:6px}.gr-needs .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--line)}.gr-needs .row:first-of-type{border-top:0}.gr-needs .row span{flex:1;min-width:200px}',
      '.gr-form{display:grid;gap:8px;max-width:640px}.gr-form textarea{width:100%;min-height:150px;box-sizing:border-box;font:13px/1.45 ui-monospace,Menlo,monospace}.gr-msg{color:#B91C1C;font-size:14px;margin:6px 0}',
      'body.mgr .gr-harvey{display:none!important}',
      '@media (max-width:560px){.gr-two{grid-template-columns:1fr}.gr-board b{font-size:19px}}'
    ].join('');
    document.head.appendChild(st);
  }
  function digits(v) { var d = String(v || '').replace(/[^\d+]/g, ''); if (/^\+?44/.test(d)) d = '0' + d.replace(/^\+?44/, ''); if (/^[1-9]\d{9}$/.test(d)) d = '0' + d; return d; }
  function pretty(n) { n = digits(n); return /^0[37]\d{9}$/.test(n) ? n.slice(0, 4) + ' ' + n.slice(4, 7) + ' ' + n.slice(7) : /^0\d{10}$/.test(n) ? n.slice(0, 5) + ' ' + n.slice(5) : n; }
  function on(m) { if (!m) return false; return (m.offers || []).some(function (x) { return RX.test(x); }); }
  function isPractice() { return GR.demo || /[?&]demo\b/.test(location.search); }
  function soon(min) { var d = new Date(Date.now() + min * 60000); d.setSeconds(0, 0); var z = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function when(ms) { return new Date(ms).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }

  /* ---------- practice copy (until Garrard.gs is deployed) ---------- */
  function demoData() {
    if (D) return D;
    var mk = function (i, f, ty, town, tier) { return { id: 'GX' + i, firm: f + ' (example)', type: ty, town: town, phone: '0163296' + (1000 + i), email: '', website: '', tier: tier, stage: 'To call', tries: 0, last: '', due: 0, contact: '', role: '', direct: '', cemail: '', jobsPm: '', work: '', needs: '', notes: '', why: '', intro: '', introBy: '', rep: 'you', repName: 'You (practice)' }; };
    D = { firms: [mk(1, 'Example Block Management', 'Block manager', 'Brighton', 'A'), mk(2, 'Example Property Agents', 'Managing agent', 'Hove', 'A'), mk(3, 'Example Fit-Out Co', 'Fit-out', 'Worthing', 'B'), mk(4, 'Example Lettings', 'Managing agent', 'Shoreham-by-Sea', 'B'), mk(5, 'Example Estates', 'Managing agent', 'Lancing', 'C')], jobs: [], reg: [] };
    return D;
  }
  function demo(a, q) {
    var d = demoData(), find = function (id) { return d.firms.filter(function (x) { return x.id === id; })[0]; }, now = 'just now';
    var intro = function (x, what) { if (x.intro) return; x.intro = now; x.introBy = 'You (practice)'; d.reg.unshift({ date: now, firmId: x.id, firm: x.firm, contact: x.contact, who: x.introBy, what: what }); };
    if (a === 'grFirms') return { ok: true, free: 0, firms: d.firms.map(function (x) { return Object.assign({}, x); }) };
    if (a === 'grLog') {
      var x = find(q.id); if (!x) return { ok: false, error: 'Not found.' };
      if (q.outcome === 'Call back' && !q.when) return { ok: false, error: 'Pick when to ring them back.' };
      if (q.outcome === 'Not interested' && !q.why) return { ok: false, error: 'Say why they weren\'t interested.' };
      ['contact', 'role', 'cemail', 'jobsPm', 'work', 'needs'].forEach(function (k) { if (q[k]) x[k] = q[k]; }); if (q.direct) x.direct = digits(q.direct); if (q.notes != null) x.notes = q.notes;
      if (q.outcome === 'Send details' && !x.contact) return { ok: false, error: 'Get a name: who should Harvey address it to?' };
      if (q.outcome === 'Send details' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.cemail)) return { ok: false, error: 'Add the email Harvey should send Garrard\'s details to.' };
      x.tries++; x.last = now; x.due = q.outcome === 'No answer' ? Date.now() + 86400000 : q.outcome === 'Call back' ? new Date(q.when).getTime() : 0;
      if (q.outcome === 'Spoke' && ['Send details', 'Details sent', 'On their list'].indexOf(x.stage) === -1) x.stage = 'Spoke';
      if (q.outcome === 'Not interested') { x.stage = 'Not interested'; x.why = q.why; }
      if (q.outcome === 'Send details') { if (['Details sent', 'On their list'].indexOf(x.stage) === -1) x.stage = 'Send details'; intro(x, 'Interested: send details'); }
      return { ok: true, firm: Object.assign({}, x) };
    }
    if (a === 'grAdmin') {
      var st = {}; STAGES.concat(JOB_STAGES).forEach(function (s) { st[s] = 0; }); d.firms.forEach(function (x) { st[x.stage]++; });
      var m = { won: 0, cut: 0, quoted: 0, open: 0 }; d.jobs.forEach(function (j) { st[j.stage]++; if (j.stage === 'Won') { m.won += j.value; m.cut += j.cut; } else if (j.stage === 'Quoted') m.quoted += j.value; if (['New job', 'Passed to Ryan', 'Quoted'].indexOf(j.stage) !== -1) m.open++; });
      return { ok: true, practice: true, stages: st, firms: d.firms.map(function (x) { return Object.assign({}, x); }), jobs: d.jobs.slice(), register: d.reg.slice(), money: m, cut: 0.1,
        reps: [{ name: 'You (practice)', firms: d.firms.length, today: d.firms.filter(function (x) { return x.tries; }).length, spoke: st['Spoke'], details: st['Send details'] + st['Details sent'] + st['On their list'], no: st['Not interested'] }] };
    }
    if (a === 'grSaveFirm') { var y = find(q.id); if (!y) return { ok: false, error: 'Not found.' }; var p = q.firm || {}; if (p.stage) y.stage = p.stage; if (['Send details', 'Details sent', 'On their list'].indexOf(y.stage) !== -1) intro(y, 'Stage set to ' + y.stage); return { ok: true, firm: Object.assign({}, y) }; }
    if (a === 'grAddFirms') { var n = 0; String(q.text || '').split('\n').forEach(function (l, i) { var c = l.split(/\t|,/); if (!c[0] || (i === 0 && /^firm/i.test(c[0]))) return; n++; d.firms.push(Object.assign({}, { id: 'GX' + (100 + d.firms.length), firm: c[0].trim(), type: (c[1] || '').trim(), town: (c[2] || '').trim(), phone: digits(c[3]), tier: (c[6] || '').trim(), stage: 'To call', tries: 0, due: 0, contact: '', intro: '', introBy: '', repName: '' })); }); return { ok: true, added: n, skipped: [] }; }
    if (a === 'grJob') { var z = find(q.firmId); if (!z) return { ok: false, error: 'Pick the firm the job came from.' }; if (!q.job) return { ok: false, error: 'Say what the job is.' }; intro(z, 'Job logged before an intro was on file'); z.stage = 'On their list'; var v = Number(String(q.value || 0).replace(/[£,]/g, '')) || 0; var j = { id: 'J' + (d.jobs.length + 1), firmId: z.id, firm: z.firm, job: q.job, site: q.site || '', contact: q.contact || '', stage: 'New job', value: v, cut: Math.round(v * 10) / 100, logged: now, passed: '', quoted: '', won: '', notes: '' }; d.jobs.unshift(j); return { ok: true, job: j }; }
    if (a === 'grJobSave') { var jb = d.jobs.filter(function (x) { return x.id === q.id; })[0]; if (!jb) return { ok: false, error: 'Not found.' }; if (q.stage) { jb.stage = q.stage; if (q.stage === 'Passed to Ryan' && !jb.passed) jb.passed = now; if (q.stage === 'Quoted') jb.quoted = jb.quoted || now; if (q.stage === 'Won') jb.won = jb.won || now; } if (q.value != null) { jb.value = Number(String(q.value).replace(/[£,]/g, '')) || 0; jb.cut = Math.round(jb.value * 10) / 100; } return { ok: true, job: Object.assign({}, jb) }; }
    return { ok: false, error: 'Unknown action.' };
  }
  function call(a, q) {
    if (isPractice() || !B().api) return Promise.resolve(demo(a, q || {}));
    return B().api(a, q || {}).then(function (r) { if (r && r.ok === false && /unknown action/i.test(r.error || '')) { GR.demo = true; return demo(a, q || {}); } return r; });
  }

  /* ---------- rep screen: same layout as the websites Leads page ---------- */
  var ST = { 'To call': ['todo', 'To call'], 'Spoke': ['callback', 'Spoke'], 'Send details': ['yes', 'Details to send'], 'Details sent': ['yes', 'Details sent'], 'On their list': ['yes', 'On their list'], 'Not interested': ['no', 'Not interested'] };
  var FIL = [['todo', 'To call'], ['callback', 'Spoke'], ['yes', 'Interested'], ['no', 'Not interested'], ['all', 'All']];
  function stOf(x) { return ST[x.stage] || ST['To call']; }
  function nextOf(x) { return x.due ? (x.due > Date.now() ? when(x.due) : 'Now') : (x.stage === 'To call' || x.stage === 'Spoke' ? 'Now' : '–'); }
  function kitBox(open) {
    return '<details class="gr-kit"' + (open ? ' open' : '') + '><summary>📋 Call kit: what to say</summary><div class="gr-in"><p class="note" style="margin:0">' + esc(KIT.times) + '</p>' +
      '<h4>Getting past reception</h4><pre>' + esc(KIT.reception) + '</pre><h4>Opener</h4><pre>' + esc(KIT.opener) + '</pre>' +
      '<h4>Close</h4><pre>' + esc(KIT.close) + '</pre><h4>If they say…</h4><dl>' + KIT.objections.map(function (o) { return '<dt>' + esc(o[0]) + '</dt><dd>' + esc(o[1]) + '</dd>'; }).join('') + '</dl>' +
      '<h4>Never</h4><p style="margin:0">' + esc(KIT.donts) + '</p></div></details>';
  }
  function mount(root, m, preview) {
    css(); GR.root = root; root.classList.add('gr'); if (preview) GR.demo = true;
    if (!GR.firms) root.innerHTML = '<div class="ms-empty">Loading the Garrard list…</div>'; else draw();
    call('grFirms').then(function (r) {
      if (!r.ok) { root.innerHTML = '<div class="ms-empty">' + esc(r.error || 'Couldn\'t load the list.') + '</div>'; return; }
      GR.firms = r.firms; GR.free = r.free; draw();
    });
  }
  function draw() {
    var root = GR.root; if (!root || !GR.firms) return;
    var all = GR.firms, cnt = {}; all.forEach(function (x) { var s = stOf(x)[0]; cnt[s] = (cnt[s] || 0) + 1; });
    var f = GR.f, q = String(GR.q || '').trim().toLowerCase();
    var list = all.filter(function (x) { return (f === 'all' || stOf(x)[0] === f) && (!q || [x.id, x.firm, x.type, x.town, x.phone, x.contact, x.notes].join(' ').toLowerCase().indexOf(q) !== -1); })
      .sort(function (a, b) { return (a.due || 0) - (b.due || 0) || String(a.tier || 'Z').localeCompare(String(b.tier || 'Z')) || a.tries - b.tries; });
    root.innerHTML = (isPractice() ? '<div class="gr-prac">🎯 <b>Practice copy.</b> Example firms, nobody gets rung, nothing is saved.</div>' : '') +
      '<div class="ms-phead"><div><p class="ms-kick dark">Leads · Garrard Construction</p><h2>Your call list.</h2><p class="ms-lead">Managing agents, block managers and fit-out firms in Sussex. Find who sorts their maintenance, ask the 4 questions, and get Garrard on their contractor list.</p></div>' +
      '<div class="ms-lstats">' + [['To call', cnt.todo || 0], ['Spoke', cnt.callback || 0], ['Interested', cnt.yes || 0], ['On list', all.length]].map(function (s) { return '<div><b>' + s[1] + '</b><small>' + s[0] + '</small></div>'; }).join('') + '</div></div>' +
      kitBox(false) +
      '<div class="ms-panel ms-lpanel"><div class="ms-ltools"><label class="ms-search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="gr-q" type="search" placeholder="Search firm, town, contact" value="' + esc(GR.q || '') + '"></label></div>' +
      '<div class="ms-lfil">' + FIL.map(function (x) { return '<button class="' + (f === x[0] ? 'on' : '') + '" data-grf="' + x[0] + '">' + x[1] + ' <span>' + (x[0] === 'all' ? all.length : (cnt[x[0]] || 0)) + '</span></button>'; }).join('') + '</div>' +
      '<div class="ms-lhead"><span>Tier</span><span>Firm</span><span>Phone</span><span>Status</span><span>Next call</span></div>' +
      (list.map(function (x) { var s = stOf(x); return '<button class="ms-lrow2" data-gropen="' + esc(x.id) + '"><span class="ms-pri">' + esc(x.tier || '–') + '</span><span class="ms-lbiz"><b>' + esc(x.firm) + '</b><small>' + esc([x.type, x.town].filter(Boolean).join(' · ')) + '</small></span><span class="ms-lph">' + esc(pretty(x.direct || x.phone)) + '</span><span><em class="ms-st ' + s[0] + '">' + s[1] + '</em></span><span class="ms-lnext">' + esc(nextOf(x)) + '</span></button>'; }).join('') ||
        '<div class="ms-empty">' + (f === 'todo' ? 'Nothing to call right now.' + (GR.free ? '' : ' Harvey adds more firms as they\'re found.') : 'Nothing here.') + '</div>') + '</div>';
    var qi = root.querySelector('#gr-q'), t;
    qi.oninput = function () { clearTimeout(t); t = setTimeout(function () { GR.q = qi.value; var pos = qi.selectionStart; draw(); var n = root.querySelector('#gr-q'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} }, 200); };
    root.querySelectorAll('[data-grf]').forEach(function (b) { b.onclick = function () { GR.f = b.getAttribute('data-grf'); draw(); }; });
    root.querySelectorAll('[data-gropen]').forEach(function (b) { b.onclick = function () { drawer(b.getAttribute('data-gropen'), GR.firms, function (nf) { GR.firms = GR.firms.map(function (x) { return x.id === nf.id ? nf : x; }); draw(); }); }; });
  }
  /* The firm card: call buttons, the call kit, the 4 questions, what happened. Used by reps and by Harvey/Fin from the pipeline. */
  function drawer(id, list, done, staff) {
    var x = (list || []).filter(function (y) { return y.id === id; })[0]; if (!x) return;
    var old = document.querySelector('.ms-drawer'); if (old) old.remove();
    var practice = isPractice(), s = stOf(x);
    var tel = function (n, label) { n = digits(n); return n ? (practice ? '<span class="ms-btn acc" style="opacity:.7">' + label + ' ' + esc(pretty(n)) + ' (practice)</span>' : '<a class="ms-btn ' + (label === 'Call' ? 'acc' : 'ghost') + '" href="tel:' + esc(n) + '">' + label + ' ' + esc(pretty(n)) + '</a>') : ''; };
    var info = function (k, v) { return v ? '<div><small>' + k + '</small><b>' + v + '</b></div>' : ''; };
    var inp = function (nm, label, val, extra) { return '<label>' + label + '<input name="' + nm + '" value="' + esc(val || '') + '" ' + (extra || '') + '></label>'; };
    var ov = document.createElement('div'); ov.className = 'ms-modal ms-drawer gr';
    ov.innerHTML = '<form class="ms-mbox ms-dbox" novalidate><div class="ms-phd"><div><small class="ms-lid">' + esc(x.id) + ' · Garrard' + (x.tier ? ' · tier ' + esc(x.tier) : '') + (x.tries ? ' · tried ' + x.tries + 'x' : '') + '</small><h3>' + esc(x.firm) + '</h3><p class="ms-dsub">' + esc([x.type, x.town].filter(Boolean).join(' · ')) + (x.website ? ' · ' + esc(x.website) : '') + '</p></div><button type="button" class="ms-x" aria-label="Close">×</button></div>' +
      '<div class="ms-dact">' + tel(x.phone, 'Call') + (x.direct && digits(x.direct) !== digits(x.phone) ? tel(x.direct, 'Direct') : '') + '<em class="ms-st ' + s[0] + '">' + s[1] + '</em></div>' +
      kitBox(!x.tries) +
      '<div class="gr-qs"><b>The 4 questions (log every answer)</b>' +
        '<div class="gr-two">' + inp('contact', '1. Who sorts maintenance? Name', x.contact, 'maxlength="80" autocomplete="off"') + inp('role', 'Their role', x.role, 'maxlength="80"') + '</div>' +
        '<div class="gr-two">' + inp('direct', 'Direct line', x.direct ? pretty(x.direct) : '', 'inputmode="tel" maxlength="20"') + inp('cemail', 'Their email', x.cemail, 'type="email" maxlength="120" autocomplete="off"') + '</div>' +
        inp('jobsPm', '2. Roughly how many repair jobs a month?', x.jobsPm, 'maxlength="40"') +
        inp('work', '3. What comes up most?', x.work, 'maxlength="300" placeholder="plastering, doors, voids, general repairs…"') +
        inp('needs', '4. What do they need to get on their list?', x.needs, 'maxlength="300" placeholder="insurance, CHAS, anything else"') + '</div>' +
      '<div class="ms-qa"><button type="button" class="ms-btn acc" data-grout="Send details">✓ Send them details</button><button type="button" class="ms-btn ghost" data-grout="Spoke">Spoke, not yet</button><button type="button" class="ms-btn ghost" data-grout="No answer">No answer</button><button type="button" class="ms-btn ghost" data-grout="Call back">Call back later</button><button type="button" class="ms-btn ghost" data-grout="Not interested">Not interested</button></div>' +
      '<div class="ms-bookbox" data-box="Send details" hidden><b>They want Garrard\'s details</b><p>Make sure you\'ve got their <strong>name</strong> and <strong>email</strong> above. Harvey gets an alert and sends the email from harvey@maystone.uk. This also dates the intro to you.</p><button type="button" class="ms-btn acc" data-grsave>Save: send details</button></div>' +
      '<div class="ms-bookbox ms-nibox" data-box="Not interested" hidden><b>Why not?</b><p>Tap the closest one. It saves straight away.</p><div class="ms-quick">' + WHY.map(function (w) { return '<button type="button" class="ms-chip" data-grwhy="' + esc(w) + '">' + esc(w) + '</button>'; }).join('') + '</div><label style="margin-top:8px">Or type what they said<input name="why" maxlength="300"></label><button type="button" class="ms-btn acc" data-grsave style="margin-top:8px">Save: not interested</button></div>' +
      '<div class="ms-bookbox" data-box="Call back" hidden><b>When should you ring back?</b><label style="margin-top:6px"><input type="datetime-local" name="when" value="' + soon(120) + '"></label><button type="button" class="ms-btn acc" data-grsave style="margin-top:8px">Save call back</button></div>' +
      '<div class="ms-dinfo">' + info('Last call', esc(x.last)) + info('Intro dated', x.intro ? esc(x.intro) + ' · ' + esc(x.introBy) : '') + info('Why not', esc(x.why)) + (staff ? info('Held by', esc(x.repName || 'Nobody')) : '') + '</div>' +
      '<label>Call notes<textarea name="notes" rows="3" maxlength="800" placeholder="Bonus: when their usual lads are busy, what happens to the small or urgent ones?">' + esc(x.notes || '') + '</textarea></label>' +
      '<p class="ms-err" hidden></p></form>';
    document.body.appendChild(ov); document.body.classList.add('ms-noscroll');
    var f = ov.querySelector('form'), err = ov.querySelector('.ms-err'), pick = null;
    var close = function () { ov.remove(); document.body.classList.remove('ms-noscroll'); };
    ov.querySelector('.ms-x').onclick = close; ov.addEventListener('click', function (e) { if (e.target === ov) close(); }); f.onsubmit = function (e) { e.preventDefault(); };
    var v = function (nm) { var e = f.querySelector('[name=' + nm + ']'); return e ? e.value.trim() : ''; };
    var save = function (btn, out, extra) {
      var q = Object.assign({ id: x.id, outcome: out, notes: v('notes'), contact: v('contact'), role: v('role'), direct: v('direct'), cemail: v('cemail'), jobsPm: v('jobsPm'), work: v('work'), needs: v('needs') }, extra || {});
      if (q.when && !practice) q.when = new Date(q.when).toISOString();
      if (btn) { btn.disabled = true; btn.dataset.t = btn.textContent; btn.textContent = 'Saving…'; }
      call('grLog', q).then(function (r) {
        if (!r.ok) { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } err.textContent = r.error || 'Couldn\'t save.'; err.hidden = false; return; }
        GR.admin = null; close(); done(r.firm);
        toast(out === 'Send details' ? '✅ Nice one. Harvey\'s been told to send the details.' : 'Saved: ' + out, true);
        if (out === 'Send details' && B().confetti) B().confetti();
      });
    };
    ov.querySelectorAll('[data-grout]').forEach(function (b) { b.onclick = function () {
      pick = b.getAttribute('data-grout'); err.hidden = true;
      ov.querySelectorAll('[data-box]').forEach(function (bx) { bx.hidden = bx.getAttribute('data-box') !== pick; });
      if (pick === 'No answer' || pick === 'Spoke') save(b, pick);
      var bx = ov.querySelector('[data-box="' + pick + '"]'); if (bx) bx.scrollIntoView({ block: 'nearest' });
    }; });
    ov.querySelectorAll('[data-grwhy]').forEach(function (b) { b.onclick = function () { save(b, 'Not interested', { why: b.getAttribute('data-grwhy') }); }; });
    ov.querySelectorAll('[data-grsave]').forEach(function (b) { b.onclick = function () {
      if (pick === 'Not interested') save(b, pick, { why: v('why') }); else if (pick === 'Call back') save(b, pick, { when: v('when') }); else if (pick === 'Send details') save(b, pick);
    }; });
  }

  /* ---------- Harvey/Fin: the pipeline (Partners › Garrard Construction) ---------- */
  function loadAdmin(force) { if (GR.admin && !force && Date.now() - GR.adminAt < 60000) return Promise.resolve(GR.admin); return call('grAdmin').then(function (r) { if (r.ok) { GR.admin = r; GR.adminAt = Date.now(); } return r; }); }
  function nums() { return GR.admin || null; }
  function mountAdmin(root) { css(); root.classList.add('gr', 'gr-adm'); root.innerHTML = '<p class="note">Loading the Garrard pipeline…</p>'; loadAdmin(true).then(function (r) { drawAdmin(root, r); }); }
  function drawAdmin(root, r) {
    if (!r.ok) { root.innerHTML = '<p class="note">' + esc(r.error || 'Couldn\'t load.') + '</p>'; return; }
    var st = r.stages || {}, m = r.money || {}, firms = r.firms || [], jobs = r.jobs || [], harvey = !document.body.classList.contains('mgr');
    var needs = firms.filter(function (x) { return x.stage === 'Send details'; });
    var opt = function (list, cur) { return list.map(function (s) { return '<option' + (s === cur ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join(''); };
    root.innerHTML = (r.practice || isPractice() ? '<div class="gr-prac">🎯 <b>Practice copy.</b> The backend isn\'t switched on yet, so this shows example firms and nothing saves.</div>' : '') +
      '<div class="gr-board">' + FUNNEL.map(function (s) { return '<div class="' + (JOB_STAGES.indexOf(s) !== -1 ? 'job' : '') + (s === 'Won' ? ' won' : '') + '"><small>' + esc(s) + '</small><b>' + (st[s] || 0) + '</b></div>'; }).join('') + '</div>' +
      '<div class="gr-board pn-money"><div class="won"><small>Won (job value)</small><b>' + money(m.won) + '</b></div><div class="won"><small>Maystone 10%</small><b>' + money(m.cut) + '</b></div><div><small>Out on quote</small><b>' + money(m.quoted) + '</b></div><div><small>Jobs open</small><b>' + (m.open || 0) + '</b></div><div><small>Not interested</small><b>' + (st['Not interested'] || 0) + '</b></div></div>' +
      (needs.length ? '<div class="gr-needs"><b>📧 Send Garrard\'s details (' + needs.length + ')</b>' + needs.map(function (x) { return '<div class="row"><span><b style="display:inline">' + esc(x.firm) + '</b> · ' + esc(x.contact) + (x.role ? ', ' + esc(x.role) : '') + '<br><small>' + esc(x.cemail) + ' · intro ' + esc(x.intro) + ' by ' + esc(x.introBy) + '</small></span><button type="button" class="btn acc sm" data-grsent="' + esc(x.id) + '">Mark details sent</button></div>'; }).join('') + '<p class="note" style="margin:8px 0 0">Email template: Garrard call kit (claude/garrard/call-kit.md). Check with Ryan before the portfolio goes to agents.</p></div>' : '') +
      '<h3>Firms (' + firms.length + ')</h3><div class="scroll"><table><thead><tr><th>Firm</th><th>Contact</th><th>Stage</th><th>Held by</th><th>Intro</th></tr></thead><tbody>' +
      (firms.map(function (x) { return '<tr><td><a href="#" data-gradmopen="' + esc(x.id) + '"><b>' + esc(x.firm) + '</b></a><small>' + esc([x.tier ? 'Tier ' + x.tier : '', x.type, x.town].filter(Boolean).join(' · ')) + '</small></td><td>' + esc(x.contact || '–') + '<small>' + esc([x.role, x.cemail].filter(Boolean).join(' · ')) + '</small></td><td><select data-grstage="' + esc(x.id) + '">' + opt(STAGES, x.stage) + '</select></td><td>' + esc(x.repName || '–') + '</td><td>' + (x.intro ? esc(x.intro) + '<small>' + esc(x.introBy) + '</small>' : '–') + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="empty">No firms yet.' + (harvey ? ' Add them below.' : '') + '</td></tr>') + '</tbody></table></div>' +
      '<h3>Jobs (' + jobs.length + ')</h3><div class="scroll"><table><thead><tr><th>Job</th><th>Stage</th><th class="num">Value £</th><th class="num">Maystone 10%</th><th>Dates</th></tr></thead><tbody>' +
      (jobs.map(function (j) { return '<tr><td><b>' + esc(j.firm) + '</b><small>' + esc(j.job) + (j.site ? ' · ' + esc(j.site) : '') + '</small></td><td>' + (harvey ? '<select data-grjst="' + esc(j.id) + '">' + opt(JOB_STAGES, j.stage) + '</select>' : esc(j.stage)) + '</td><td class="num">' + (harvey ? '<input class="gr-val" data-grjval="' + esc(j.id) + '" inputmode="decimal" value="' + (j.value || '') + '">' : money(j.value)) + '</td><td class="num"><b>' + money(j.cut) + '</b></td><td><small>Logged ' + esc(j.logged) + '</small>' + (j.passed ? '<small>To Ryan ' + esc(j.passed) + '</small>' : '') + (j.quoted ? '<small>Quoted ' + esc(j.quoted) + '</small>' : '') + (j.won ? '<small>Won ' + esc(j.won) + '</small>' : '') + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="empty">No jobs yet.</td></tr>') + '</tbody></table></div>' +
      '<h3>Intro register</h3><p class="note" style="margin:-4px 0 8px">Every firm that showed interest, dated, with who called. Written once and never changed: this is the proof the intro was Maystone\'s.</p><div class="scroll"><table><thead><tr><th>Date</th><th>Firm</th><th>Contact</th><th>Who called</th><th>What happened</th></tr></thead><tbody>' +
      ((r.register || []).map(function (g) { return '<tr><td>' + esc(g.date) + '</td><td><b>' + esc(g.firm) + '</b></td><td>' + esc(g.contact || '–') + '</td><td>' + esc(g.who) + '</td><td>' + esc(g.what) + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="empty">Nothing yet.</td></tr>') + '</tbody></table></div>' +
      '<div class="gr-harvey"><h3>Log a job (Harvey only)</h3><div class="gr-form panel"><label>Firm it came from<select data-grjf><option value="">Pick a firm…</option>' + firms.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.firm) + '</option>'; }).join('') + '</select></label><label>What\'s the job<input data-grjj maxlength="300"></label><div class="gr-two"><label>Site / address<input data-grjs maxlength="160"></label><label>Their contact<input data-grjc maxlength="120"></label></div><label>Value £ (if known)<input data-grjv inputmode="decimal" style="max-width:160px"></label><div><button type="button" class="btn acc" data-grjadd>Log job</button></div></div>' +
      '<h3>Add firms (Harvey only)</h3><div class="gr-form panel"><p class="note" style="margin:0">One firm per line: <code>Firm, Type, Town, Phone, Email, Website, Tier</code> (paste from a sheet works too). Firms already on the list are skipped.</p><textarea data-gradd placeholder="Example Block Management, Block manager, Brighton, 01632 960123, info@example.com, example.com, A"></textarea><div><button type="button" class="btn acc" data-graddgo>Add firms</button></div></div></div>' +
      '<p class="gr-msg" data-grmsg hidden></p>';
    var msg = root.querySelector('[data-grmsg]'), redo = function () { loadAdmin(true).then(function (rr) { drawAdmin(root, rr); }); };
    var res = function (x, done) { if (!x.ok) { msg.textContent = x.error || 'Couldn\'t save.'; msg.hidden = false; toast(x.error || 'Couldn\'t save'); return false; } msg.hidden = true; if (done) toast(done, true); return true; };
    root.querySelectorAll('[data-grstage]').forEach(function (sel) { sel.addEventListener('change', function () { call('grSaveFirm', { id: sel.getAttribute('data-grstage'), firm: { stage: sel.value } }).then(function (x) { if (res(x, 'Stage saved')) redo(); }); }); });
    root.querySelectorAll('[data-grsent]').forEach(function (b) { b.addEventListener('click', function () { b.disabled = true; call('grSaveFirm', { id: b.getAttribute('data-grsent'), firm: { stage: 'Details sent' } }).then(function (x) { if (res(x, 'Marked as sent')) redo(); else b.disabled = false; }); }); });
    root.querySelectorAll('[data-gradmopen]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); drawer(a.getAttribute('data-gradmopen'), firms, function () { redo(); }, true); }); });
    root.querySelectorAll('[data-grjst]').forEach(function (sel) { sel.addEventListener('change', function () { call('grJobSave', { id: sel.getAttribute('data-grjst'), stage: sel.value }).then(function (x) { if (res(x, 'Job: ' + sel.value)) redo(); }); }); });
    root.querySelectorAll('[data-grjval]').forEach(function (inp) { inp.addEventListener('change', function () { call('grJobSave', { id: inp.getAttribute('data-grjval'), value: inp.value }).then(function (x) { if (res(x, 'Value saved')) redo(); }); }); });
    if (!harvey) return;
    root.querySelector('[data-grjadd]').addEventListener('click', function (e) { var b = e.target; b.disabled = true;
      call('grJob', { firmId: root.querySelector('[data-grjf]').value, job: root.querySelector('[data-grjj]').value.trim(), site: root.querySelector('[data-grjs]').value.trim(), contact: root.querySelector('[data-grjc]').value.trim(), value: root.querySelector('[data-grjv]').value.trim() })
        .then(function (x) { b.disabled = false; if (res(x, 'Job logged')) redo(); }); });
    root.querySelector('[data-graddgo]').addEventListener('click', function (e) { var b = e.target; b.disabled = true;
      call('grAddFirms', { text: root.querySelector('[data-gradd]').value }).then(function (x) { b.disabled = false; if (res(x, x.ok ? x.added + ' firm' + (x.added === 1 ? '' : 's') + ' added' + (x.skipped && x.skipped.length ? ', ' + x.skipped.length + ' already on the list' : '') : '')) redo(); }); });
  }

  window.MSGarrard = { on: on, mount: mount, mountAdmin: mountAdmin, loadAdmin: loadAdmin, nums: nums, practice: isPractice, kit: KIT, _t: { digits: digits, demo: demo } };
})();
