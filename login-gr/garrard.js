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
  /* Where each stage sits and what happens next: shown on the board and on every firm card (7 Dec). */
  var GUIDE = {
    'To call': ['Reps', 'Ring them. Find who sorts maintenance and ask the 4 questions.'],
    'Spoke': ['Reps', 'Ring back. Get a name and email so Harvey can send the details.'],
    'Send details': ['Harvey', 'Send Garrard\'s details email today, then tap Mark details sent.'],
    'Details sent': ['Reps', 'Ring in 3–5 days. Did they get it? What do they need to put Garrard on their list?'],
    'On their list': ['Harvey', 'Check in every 2 weeks: anything coming up?'],
    'New job': ['Harvey', 'Get the details and pass it to Ryan.'],
    'Passed to Ryan': ['Ryan', 'Site visit and quote. Chase Ryan if it\'s been 3 days.'],
    'Quoted': ['Harvey', 'Chase the client for a yes.'],
    'Won': ['Done', 'Job on. Track it to paid: Maystone\'s 10%.'],
    'Not interested': ['', 'Parked. Try again in a few months.'],
    'Lost': ['', 'Note why, keep the firm warm.']
  };
  var FIRM_PATH = ['To call', 'Spoke', 'Send details', 'Details sent', 'On their list'];
  function ago(ms) { if (!ms) return ''; var d = Math.floor((Date.now() - ms) / 86400000); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? d + ' days ago' : d < 60 ? Math.round(d / 7) + ' weeks ago' : Math.round(d / 30) + ' months ago'; }
  function lastLine(x) { return x.spoken ? '🗣 ' + ago(x.spoken) + (x.by ? ' · ' + esc(x.by) : '') + (x.said ? ': “' + esc(String(x.said).slice(0, 90)) + (String(x.said).length > 90 ? '…' : '') + '”' : '') : (x.tries ? 'Not spoken to yet · tried ' + x.tries + 'x' : 'Not called yet'); }
  function pathStrip(stage) {
    var i = FIRM_PATH.indexOf(stage), g = GUIDE[stage] || ['', ''];
    return '<div class="gr-path">' + FIRM_PATH.map(function (s, k) { return '<span class="' + (k < i ? 'done' : k === i ? 'now' : '') + '">' + esc(s) + '</span>'; }).join('') + '</div>' +
      (g[1] ? '<p class="gr-next"><b>Next:</b> ' + esc(g[1]) + (g[0] ? ' <small>(' + esc(g[0]) + ')</small>' : '') + '</p>' : '');
  }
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
      '.grt-tip{margin:0 0 12px;padding:10px 14px;border-radius:12px;background:var(--grs);font-size:14px}.grt-meta{color:var(--muted);font-size:13px;margin:0 0 10px}',
      '.grt-list{display:grid;gap:10px}.grt{border:1px solid var(--line);border-radius:14px;background:var(--bg);padding:12px 14px}.grt.new{border-color:var(--gr)}.grt-top{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap}.grt-top h4{margin:2px 0 4px;font:700 16px/1.3 var(--head)}.grt small{color:var(--muted)}',
      '.grt-k{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:99px;background:var(--stone);margin-right:6px}.grt-k.up{background:#DBEAFE;color:#1E3A8A}.grt-k.open{background:#DCFCE7;color:#14532D}.grt-k.ends{background:#FEF3C7;color:#78350F}',
      '.grt-facts{display:flex;flex-wrap:wrap;gap:6px 16px;margin:6px 0;font-size:14px}.grt-facts b{font-weight:700}.grt-act{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}.grt-more{margin-top:10px;display:grid;gap:8px;border-top:1px solid var(--line);padding-top:10px}.grt-more textarea{width:100%;box-sizing:border-box;min-height:70px}.grt-hide{display:inline-flex;gap:6px;align-items:center;font-size:14px;white-space:nowrap}.grt-hide input{width:16px;height:16px;margin:0;padding:0;accent-color:var(--gr)}',
      '.gr-tiles button{font:inherit;color:inherit;text-align:left;cursor:pointer;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--bg)}.gr-tiles button.job{border-color:var(--gr)}.gr-tiles button:hover{border-color:var(--ink)}.gr-tiles button.on{outline:2px solid var(--gr);outline-offset:1px;background:var(--grs)}.gr-tiles button small{display:block;color:var(--muted);font-size:12px}.gr-tiles button b{font:700 22px/1.25 var(--head)}.gr-showing{margin:-4px 0 12px;font-size:14px;color:var(--muted)}.gr-showing b{color:var(--ink)}.gr-tel{font-weight:600;white-space:nowrap}',
      '.gr-view{display:flex;gap:6px;margin:0 0 10px}.gr-view button{font:600 14px var(--body);padding:7px 14px;border-radius:99px;border:1px solid var(--line-2);background:transparent;color:var(--ink);cursor:pointer}.gr-view button.on{background:var(--gr);border-color:var(--gr);color:#fff}',
      '.gr-kan{display:flex;gap:10px;overflow-x:auto;padding:2px 2px 12px;margin:0 0 14px;scroll-snap-type:x proximity}.gr-col{flex:0 0 228px;scroll-snap-align:start;display:flex;flex-direction:column;background:var(--stone);border:1px solid var(--line);border-radius:14px;min-height:180px;max-height:620px}',
      '.gr-colh{position:relative;padding:10px 12px 10px 14px;background:var(--bg);border-radius:13px 13px 0 0;border-bottom:1px solid var(--line)}.gr-colh:after{content:"›";position:absolute;right:-9px;top:10px;font:700 22px/1 var(--head);color:var(--gr);z-index:1}.gr-col:last-child .gr-colh:after{display:none}',
      '.gr-colh b{font:700 15px var(--head)}.gr-colh .n{float:right;font:700 15px var(--head);background:var(--grs);color:var(--gr);border-radius:99px;padding:0 9px}.gr-colh p{margin:6px 0 0;font-size:12.5px;line-height:1.35;color:var(--soft)}.gr-colh p i{font-style:normal;font-weight:700;color:var(--gr)}.gr-col.job .gr-colh{border-top:3px solid var(--gr)}.gr-col.won .gr-colh{border-top:3px solid #22C55E}',
      '.gr-cards{padding:8px;display:grid;gap:8px;overflow-y:auto;align-content:start}.gr-card{text-align:left;font:inherit;color:inherit;cursor:pointer;background:var(--bg);border:1px solid var(--line);border-radius:11px;padding:9px 10px;display:grid;gap:3px}.gr-card:hover{border-color:var(--gr)}.gr-card b{font-size:14px}.gr-card small{color:var(--muted);font-size:12.5px;line-height:1.35}.gr-card .said{color:var(--soft);font-size:12.5px;line-height:1.35}',
      '.gr-badge{justify-self:start;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:var(--stone)}.gr-badge.due{background:#FEE2E2;color:#991B1B}.gr-badge.soon{background:#FEF3C7;color:#78350F}.gr-empty{font-size:13px;color:var(--muted);padding:6px 4px}',
      '.gr-jump{margin:0 0 6px}.gr-jump button{font:600 13px var(--body);border:0;cursor:pointer;padding:7px 16px 7px 14px;background:var(--stone);color:var(--soft);clip-path:polygon(0 0,calc(100% - 8px) 0,100% 50%,calc(100% - 8px) 100%,0 100%,8px 50%)}.gr-jump button:first-child{clip-path:polygon(0 0,calc(100% - 8px) 0,100% 50%,calc(100% - 8px) 100%,0 100%)}.gr-jump button.done{background:var(--grs);color:var(--gr)}.gr-jump button b{margin-left:4px}.gr-col.flash{outline:2px solid var(--gr)}',
      '.gr-path{display:flex;flex-wrap:wrap;gap:4px;margin:10px 0 4px}.gr-path span{font-size:12px;font-weight:600;padding:5px 12px 5px 10px;background:var(--stone);color:var(--muted);clip-path:polygon(0 0,calc(100% - 7px) 0,100% 50%,calc(100% - 7px) 100%,0 100%,7px 50%)}.gr-path span:first-child{clip-path:polygon(0 0,calc(100% - 7px) 0,100% 50%,calc(100% - 7px) 100%,0 100%)}.gr-path span.done{background:var(--grs);color:var(--gr)}.gr-path span.now{background:var(--gr);color:#fff}',
      '.gr-next{margin:4px 0 10px;font-size:14px}.gr-next small{color:var(--muted)}.gr-said{display:grid;gap:4px;margin:12px 0 8px;font-size:13px;font-weight:600;color:var(--soft)}.gr-said textarea{font:15px var(--body);padding:10px 12px;border-radius:10px;border:1.5px solid var(--gr);background:var(--bg);color:var(--ink);min-height:64px}',
      '.gr-hist{margin:14px 0 4px;border-top:1px solid var(--line);padding-top:10px}.gr-hist h4{margin:0 0 8px;font-size:12px;letter-spacing:.05em;text-transform:uppercase;color:var(--muted)}.gr-hist ol{list-style:none;margin:0;padding:0;display:grid;gap:8px}.gr-hist li{border-left:3px solid var(--line-2);padding:2px 0 2px 10px;font-size:14px}.gr-hist li.talk{border-color:var(--gr)}.gr-hist li small{display:block;color:var(--muted);font-size:12px}.gr-hist li q{display:block;margin-top:2px}',
      '.gr-chk{display:grid;gap:8px;margin:10px 0;padding:12px;border-radius:12px;background:var(--stone)}.gr-chk select,.gr-chk input,.gr-chk textarea{font:14px var(--body);padding:8px 10px;border-radius:9px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink)}',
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
      if ((q.outcome === 'Spoke' || q.outcome === 'Send details') && !q.said) return { ok: false, error: 'Write a line on what they said, so whoever rings next knows.' };
      if (q.outcome === 'Send details' && !x.contact) return { ok: false, error: 'Get a name: who should Harvey address it to?' };
      if (q.outcome === 'Send details' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.cemail)) return { ok: false, error: 'Add the email Harvey should send Garrard\'s details to.' };
      x.tries++; x.last = now; x.lastCall = Date.now();
      var talked = q.outcome === 'Spoke' || q.outcome === 'Send details' || q.outcome === 'Not interested';
      (d.log = d.log || []).unshift({ id: x.id, at: Date.now(), who: 'You (practice)', what: q.outcome, said: q.said || (q.outcome === 'Not interested' ? q.why : ''), spoke: talked ? (x.contact || 'someone') : '' });
      if (talked) { x.spoken = Date.now(); x.by = 'You (practice)'; x.said = q.said || q.why || x.said; } x.due = q.outcome === 'No answer' ? Date.now() + 86400000 : q.outcome === 'Call back' ? new Date(q.when).getTime() : 0;
      if (q.outcome === 'Spoke' && ['Send details', 'Details sent', 'On their list'].indexOf(x.stage) === -1) x.stage = 'Spoke';
      if (q.outcome === 'Not interested') { x.stage = 'Not interested'; x.why = q.why; }
      if (q.outcome === 'Send details') { if (['Details sent', 'On their list'].indexOf(x.stage) === -1) x.stage = 'Send details'; intro(x, 'Interested: send details'); }
      return { ok: true, firm: Object.assign({}, x) };
    }
    if (a === 'grHistory') return { ok: true, id: q.id, history: (d.log || []).filter(function (h) { return h.id === q.id; }) };
    if (a === 'grNote') { var xn = find(q.id); if (!xn) return { ok: false, error: 'Not found.' }; if (!q.said) return { ok: false, error: 'Write what was said.' }; (d.log = d.log || []).unshift({ id: xn.id, at: Date.now(), who: 'You (practice)', what: q.how === 'Note' ? 'Note' : q.how + ' (check-in)', said: q.said, spoke: q.how === 'Note' ? '' : (xn.contact || '-') }); if (q.how !== 'Note') { xn.spoken = Date.now(); xn.by = 'You (practice)'; xn.said = q.said; } if (q.next) xn.due = new Date(q.next).getTime(); return { ok: true, firm: Object.assign({}, xn) }; }
    if (a === 'grAdmin') {
      var st = {}; STAGES.concat(JOB_STAGES).forEach(function (s) { st[s] = 0; }); d.firms.forEach(function (x) { st[x.stage]++; });
      var m = { won: 0, cut: 0, quoted: 0, open: 0 }; d.jobs.forEach(function (j) { st[j.stage]++; if (j.stage === 'Won') { m.won += j.value; m.cut += j.cut; } else if (j.stage === 'Quoted') m.quoted += j.value; if (['New job', 'Passed to Ryan', 'Quoted'].indexOf(j.stage) !== -1) m.open++; });
      return { ok: true, practice: true, stages: st, firms: d.firms.map(function (x) { return Object.assign({}, x); }), jobs: d.jobs.slice(), register: d.reg.slice(), money: m, cut: 0.1,
        reps: [{ name: 'You (practice)', firms: d.firms.length, today: d.firms.filter(function (x) { return x.tries; }).length, spoke: st['Spoke'], details: st['Send details'] + st['Details sent'] + st['On their list'], no: st['Not interested'] }] };
    }
    if (a === 'grSaveFirm') { var y = find(q.id); if (!y) return { ok: false, error: 'Not found.' }; var p = q.firm || {}; if (p.stage && p.stage !== y.stage) (d.log = d.log || []).unshift({ id: y.id, at: Date.now(), who: 'You (practice)', what: 'Moved to ' + p.stage, said: '', spoke: '' }); if (p.stage) y.stage = p.stage; if (['Send details', 'Details sent', 'On their list'].indexOf(y.stage) !== -1) intro(y, 'Stage set to ' + y.stage); return { ok: true, firm: Object.assign({}, y) }; }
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
    css(); root.classList.add('gr'); if (preview) GR.demo = true;
    if (window.MSGarrardLeads) {   // 13 Dec: two lists for reps: the firms to sign up + the job leads from the daily scanner
      root.innerHTML = '<div class="gr-view gr-switch"><button type="button" data-grv="firms" class="' + (GR.view !== 'jobs' ? 'on' : '') + '">Firms</button><button type="button" data-grv="jobs" class="' + (GR.view === 'jobs' ? 'on' : '') + '">Job leads</button></div><div class="gr-firms"' + (GR.view === 'jobs' ? ' hidden' : '') + '></div><div class="gr-jobs"' + (GR.view === 'jobs' ? '' : ' hidden') + '></div>';
      var outer = root; root.querySelectorAll('[data-grv]').forEach(function (b) { b.onclick = function () { GR.view = b.getAttribute('data-grv'); mount(outer, m, preview); }; });
      if (GR.view === 'jobs') { MSGarrardLeads.mountRep(root.querySelector('.gr-jobs'), !!preview); return; }
      root = root.querySelector('.gr-firms'); root.classList.add('gr');
    }
    GR.root = root;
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
      (list.map(function (x) { var s = stOf(x); return '<button class="ms-lrow2" data-gropen="' + esc(x.id) + '"><span class="ms-pri">' + esc(x.tier || '–') + '</span><span class="ms-lbiz"><b>' + esc(x.firm) + '</b><small>' + esc([x.type, x.town].filter(Boolean).join(' · ')) + '</small><small>' + lastLine(x) + '</small></span><span class="ms-lph">' + esc(pretty(x.direct || x.phone)) + '</span><span><em class="ms-st ' + s[0] + '">' + s[1] + '</em></span><span class="ms-lnext">' + esc(nextOf(x)) + '</span></button>'; }).join('') ||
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
      pathStrip(x.stage || 'To call') +
      (x.spoken ? '<p class="gr-next"><b>Last time:</b> ' + lastLine(x).replace(/^🗣 /, '') + '</p>' : '') +
      kitBox(!x.tries) +
      '<div class="gr-qs"><b>The 4 questions (log every answer)</b>' +
        '<div class="gr-two">' + inp('contact', '1. Who sorts maintenance? Name', x.contact, 'maxlength="80" autocomplete="off"') + inp('role', 'Their role', x.role, 'maxlength="80"') + '</div>' +
        '<div class="gr-two">' + inp('direct', 'Direct line', x.direct ? pretty(x.direct) : '', 'inputmode="tel" maxlength="20"') + inp('cemail', 'Their email', x.cemail, 'type="email" maxlength="120" autocomplete="off"') + '</div>' +
        inp('jobsPm', '2. Roughly how many repair jobs a month?', x.jobsPm, 'maxlength="40"') +
        inp('work', '3. What comes up most?', x.work, 'maxlength="300" placeholder="plastering, doors, voids, general repairs…"') +
        inp('needs', '4. What do they need to get on their list?', x.needs, 'maxlength="300" placeholder="insurance, CHAS, anything else"') + '</div>' +
      '<label class="gr-said">What did they say on this call?<textarea name="said" maxlength="500" placeholder="e.g. uses 2 builders, small jobs sit for weeks, wants our insurance certs. Ring Sam back Thursday"></textarea></label>' +
      '<div class="ms-qa"><button type="button" class="ms-btn acc" data-grout="Send details">✓ Send them details</button><button type="button" class="ms-btn ghost" data-grout="Spoke">Spoke, not yet</button><button type="button" class="ms-btn ghost" data-grout="No answer">No answer</button><button type="button" class="ms-btn ghost" data-grout="Call back">Call back later</button><button type="button" class="ms-btn ghost" data-grout="Not interested">Not interested</button></div>' +
      '<div class="ms-bookbox" data-box="Send details" hidden><b>They want Garrard\'s details</b><p>Make sure you\'ve got their <strong>name</strong> and <strong>email</strong> above. Harvey gets an alert and sends the email from harvey@maystone.uk. This also dates the intro to you.</p><button type="button" class="ms-btn acc" data-grsave>Save: send details</button></div>' +
      '<div class="ms-bookbox ms-nibox" data-box="Not interested" hidden><b>Why not?</b><p>Tap the closest one. It saves straight away.</p><div class="ms-quick">' + WHY.map(function (w) { return '<button type="button" class="ms-chip" data-grwhy="' + esc(w) + '">' + esc(w) + '</button>'; }).join('') + '</div><label style="margin-top:8px">Or type what they said<input name="why" maxlength="300"></label><button type="button" class="ms-btn acc" data-grsave style="margin-top:8px">Save: not interested</button></div>' +
      '<div class="ms-bookbox" data-box="Call back" hidden><b>When should you ring back?</b><label style="margin-top:6px"><input type="datetime-local" name="when" value="' + soon(120) + '"></label><button type="button" class="ms-btn acc" data-grsave style="margin-top:8px">Save call back</button></div>' +
      '<div class="ms-dinfo">' + info('Last call', esc(x.last)) + info('Intro dated', x.intro ? esc(x.intro) + ' · ' + esc(x.introBy) : '') + info('Why not', esc(x.why)) + (staff ? info('Held by', esc(x.repName || 'Nobody')) : '') + '</div>' +
      '<label>Notes about this firm (kept on file)<textarea name="notes" rows="3" maxlength="800" placeholder="Bonus: when their usual lads are busy, what happens to the small or urgent ones?">' + esc(x.notes || '') + '</textarea></label>' +
      (staff ? '<details class="gr-chk"><summary><b>Log a check-in</b> (email, visit, text, or a call that didn\'t move the stage)</summary><div class="gr-two"><label>How<select name="how"><option>Call</option><option>Email</option><option>Visit</option><option>Text</option><option>Note</option></select></label><label>Next check-in<input type="date" name="cnext"></label></div><textarea name="csaid" maxlength="500" placeholder="What was said"></textarea><div><button type="button" class="ms-btn acc" data-grnote>Save check-in</button></div></details>' : '') +
      '<p class="ms-err" hidden></p><div class="gr-hist"><h4>History</h4><ol data-grhist><li><small>Loading…</small></li></ol></div></form>';
    document.body.appendChild(ov); document.body.classList.add('ms-noscroll');
    var f = ov.querySelector('form'), err = ov.querySelector('.ms-err'), pick = null;
    var close = function () { ov.remove(); document.body.classList.remove('ms-noscroll'); };
    ov.querySelector('.ms-x').onclick = close; ov.addEventListener('click', function (e) { if (e.target === ov) close(); }); f.onsubmit = function (e) { e.preventDefault(); };
    var v = function (nm) { var e = f.querySelector('[name=' + nm + ']'); return e ? e.value.trim() : ''; };
    var save = function (btn, out, extra) {
      var q = Object.assign({ id: x.id, outcome: out, said: v('said'), notes: v('notes'), contact: v('contact'), role: v('role'), direct: v('direct'), cemail: v('cemail'), jobsPm: v('jobsPm'), work: v('work'), needs: v('needs') }, extra || {});
      if (q.when && !practice) q.when = new Date(q.when).toISOString();
      if (btn) { btn.disabled = true; btn.dataset.t = btn.textContent; btn.textContent = 'Saving…'; }
      call('grLog', q).then(function (r) {
        if (!r.ok) { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } err.textContent = r.error || 'Couldn\'t save.'; err.hidden = false; if (/what they said/.test(r.error || '')) { var sa = f.querySelector('[name=said]'); sa.focus(); sa.scrollIntoView({ block: 'center' }); } else err.scrollIntoView({ block: 'nearest' }); return; }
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
    var hist = ov.querySelector('[data-grhist]');
    call('grHistory', { id: x.id }).then(function (r) {
      if (!r || !r.ok) { hist.innerHTML = '<li><small>' + esc((r && r.error) || 'Couldn\'t load the history.') + '</small></li>'; return; }
      hist.innerHTML = (r.history || []).map(function (h) { return '<li class="' + (h.spoke ? 'talk' : '') + '"><small>' + esc(h.at ? when(h.at) : '') + (h.who ? ' · ' + esc(h.who) : '') + '</small><b>' + esc(h.what) + '</b>' + (h.spoke && h.spoke !== '-' ? ' <small style="display:inline">with ' + esc(h.spoke) + '</small>' : '') + (h.said ? '<q>' + esc(h.said) + '</q>' : '') + '</li>'; }).join('') || '<li><small>Nothing yet. Every call, check-in and stage move shows here.</small></li>';
    });
    var nb = ov.querySelector('[data-grnote]');
    if (nb) nb.onclick = function () { nb.disabled = true; var nx = v('cnext');
      call('grNote', { id: x.id, how: f.querySelector('[name=how]').value, said: v('csaid'), next: nx ? (practice ? nx : new Date(nx + 'T10:00').toISOString()) : '' }).then(function (r) {
        nb.disabled = false; if (!r.ok) { err.textContent = r.error || 'Couldn\'t save.'; err.hidden = false; return; }
        GR.admin = null; close(); done(r.firm); toast('Check-in saved', true); }); };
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
    var pick = GR.pick || '', isJob = JOB_STAGES.indexOf(pick) !== -1;
    var firmsShown = pick && !isJob ? firms.filter(function (x) { return (x.stage || 'To call') === pick; }) : firms;
    var jobsShown = isJob ? jobs.filter(function (j) { return j.stage === pick; }) : jobs;
    var tel = function (n, label) { n = digits(n); return n ? '<a class="gr-tel" href="tel:' + esc(n) + '">' + esc(pretty(n)) + '</a>' + (label ? '<small>' + label + '</small>' : '') : '–'; };
    var opt = function (list, cur) { return list.map(function (s) { return '<option' + (s === cur ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join(''); };
    var view = GR.view || 'board';
    var card = function (x) {
      var due = x.due && x.due <= Date.now() + 3600000, stale = x.stage === 'On their list' && (!x.spoken || Date.now() - x.spoken > 14 * 864e5);
      var badge = due ? '<span class="gr-badge due">Ring now</span>' : x.due ? '<span class="gr-badge">Next ' + esc(when(x.due)) + '</span>' : stale ? '<span class="gr-badge soon">Check-in due</span>' : '';
      return '<button type="button" class="gr-card" data-gradmopen="' + esc(x.id) + '"><b>' + esc(x.firm) + '</b><small>' + esc([x.contact, x.town].filter(Boolean).join(' · ') || x.type || '') + (x.repName ? ' · ' + esc(x.repName) : '') + '</small><span class="said">' + lastLine(x) + '</span>' + badge + '</button>';
    };
    var jcard = function (j) { return '<button type="button" class="gr-card" data-gradmopen="' + esc(j.firmId) + '"><b>' + esc(j.firm) + '</b><small>' + esc(j.job) + (j.site ? ' · ' + esc(j.site) : '') + '</small>' + (j.value ? '<span class="said pn-money">' + money(j.value) + ' · Maystone ' + money(j.cut) + '</span>' : '') + '<small>' + esc(j.won ? 'Won ' + j.won : j.quoted ? 'Quoted ' + j.quoted : j.passed ? 'To Ryan ' + j.passed : 'In ' + j.logged) + '</small></button>'; };
    var cnt = function (stg) { return JOB_STAGES.indexOf(stg) !== -1 ? jobs.filter(function (j) { return j.stage === stg; }).length : firms.filter(function (x) { return (x.stage || 'To call') === stg; }).length; };
    var jump = '<div class="gr-path gr-jump">' + FUNNEL.map(function (stg, k) { var n = cnt(stg); return '<button type="button" data-grjump="' + k + '" class="' + (n ? 'done' : '') + '">' + esc(stg) + ' <b>' + n + '</b></button>'; }).join('') + '</div><p class="gr-showing">Tap a stage to jump to it · scroll sideways for the rest →</p>';
    var board = jump + '<div class="gr-kan">' + FUNNEL.map(function (stg) {
      var isJ = JOB_STAGES.indexOf(stg) !== -1, items = isJ ? jobs.filter(function (j) { return j.stage === stg; }) : firms.filter(function (x) { return (x.stage || 'To call') === stg; });
      if (!isJ) items.sort(function (a, b) { return (a.due || 9e15) - (b.due || 9e15) || (a.spoken || 0) - (b.spoken || 0); });
      var g = GUIDE[stg] || ['', ''];
      return '<section class="gr-col' + (isJ ? ' job' : '') + (stg === 'Won' ? ' won' : '') + '"><div class="gr-colh"><b>' + esc(stg) + '</b><span class="n">' + items.length + '</span><p>' + (g[0] ? '<i>' + esc(g[0]) + ':</i> ' : '') + esc(g[1]) + '</p></div><div class="gr-cards">' +
        (items.map(isJ ? jcard : card).join('') || '<div class="gr-empty">Nobody here yet.</div>') + '</div></section>';
    }).join('') + '</div>';
    var parked = firms.filter(function (x) { return x.stage === 'Not interested'; });
    root.innerHTML = (r.practice || isPractice() ? '<div class="gr-prac">🎯 <b>Practice copy.</b> The backend isn\'t switched on yet, so this shows example firms and nothing saves.</div>' : '') +
      '<div class="gr-view"><button type="button" data-grview="board" class="' + (view === 'board' ? 'on' : '') + '">Pipeline board</button><button type="button" data-grview="list" class="' + (view === 'list' ? 'on' : '') + '">List</button></div>' +
      (view === 'board' ? board + (parked.length ? '<p class="gr-showing">Not interested: ' + parked.length + ' · <a href="#" data-grview="list" data-grpick="Not interested">see them</a></p>' : '') +
        '<div class="gr-board pn-money"><div class="won"><small>Won (job value)</small><b>' + money(m.won) + '</b></div><div class="won"><small>Maystone 10%</small><b>' + money(m.cut) + '</b></div><div><small>Out on quote</small><b>' + money(m.quoted) + '</b></div><div><small>Jobs open</small><b>' + (m.open || 0) + '</b></div></div>' : '') +
      (view === 'list' ? '<div class="gr-board gr-tiles">' + FUNNEL.concat(['Not interested', 'Lost']).map(function (s) { return '<button type="button" data-grpick="' + esc(s) + '" class="' + (JOB_STAGES.indexOf(s) !== -1 ? 'job' : '') + (s === 'Won' ? ' won' : '') + (pick === s ? ' on' : '') + '"><small>' + esc(s) + '</small><b>' + (st[s] || 0) + '</b></button>'; }).join('') + '</div>' +
      (pick ? '<p class="gr-showing">Showing <b>' + esc(pick) + '</b> (' + (isJob ? jobsShown.length : firmsShown.length) + ') · <a href="#" data-grpick="">Show everything</a></p>' : '<p class="gr-showing">Tap a stage to see who\'s in it.</p>') : '') +
      (needs.length ? '<div class="gr-needs"><b>📧 Send Garrard\'s details (' + needs.length + ')</b>' + needs.map(function (x) { return '<div class="row"><span><b style="display:inline">' + esc(x.firm) + '</b> · ' + esc(x.contact) + (x.role ? ', ' + esc(x.role) : '') + '<br><small>' + esc(x.cemail) + ' · intro ' + esc(x.intro) + ' by ' + esc(x.introBy) + '</small></span><button type="button" class="btn acc sm" data-grsent="' + esc(x.id) + '">Mark details sent</button></div>'; }).join('') + '<p class="note" style="margin:8px 0 0">Email template: Garrard call kit (claude/garrard/call-kit.md). Check with Ryan before the portfolio goes to agents.</p></div>' : '') +
      (view !== 'list' || isJob ? '' : '<h3>' + (pick ? esc(pick) : 'Firms') + ' (' + firmsShown.length + ')</h3><div class="scroll"><table><thead><tr><th>Firm</th><th>Phone</th><th>Contact</th><th>Last spoken</th><th>Stage</th><th>Held by</th><th>Intro</th></tr></thead><tbody>' +
      (firmsShown.map(function (x) { return '<tr><td><a href="#" data-gradmopen="' + esc(x.id) + '"><b>' + esc(x.firm) + '</b></a><small>' + esc([x.tier ? 'Tier ' + x.tier : '', x.type, x.town].filter(Boolean).join(' · ')) + '</small></td><td>' + (x.direct ? tel(x.direct, 'direct') + '<br>' : '') + tel(x.phone, x.direct ? 'office' : '') + '</td><td>' + esc(x.contact || '–') + '<small>' + esc([x.role, x.cemail].filter(Boolean).join(' · ')) + '</small></td><td><small>' + lastLine(x) + '</small></td><td><select data-grstage="' + esc(x.id) + '">' + opt(STAGES, x.stage) + '</select></td><td>' + esc(x.repName || '–') + '</td><td>' + (x.intro ? esc(x.intro) + '<small>' + esc(x.introBy) + '</small>' : '–') + '</td></tr>'; }).join('') || '<tr><td colspan="7" class="empty">' + (pick ? 'Nobody at this stage.' : 'No firms yet.' + (harvey ? ' Add them below.' : '')) + '</td></tr>') + '</tbody></table></div>') +
      (view !== 'list' || (pick && !isJob) ? '' : '<h3>' + (isJob ? esc(pick) : 'Jobs') + ' (' + jobsShown.length + ')</h3><div class="scroll"><table><thead><tr><th>Job</th><th>Stage</th><th class="num">Value £</th><th class="num">Maystone 10%</th><th>Dates</th></tr></thead><tbody>' +
      (jobsShown.map(function (j) { return '<tr><td><b>' + esc(j.firm) + '</b><small>' + esc(j.job) + (j.site ? ' · ' + esc(j.site) : '') + '</small></td><td>' + (harvey ? '<select data-grjst="' + esc(j.id) + '">' + opt(JOB_STAGES, j.stage) + '</select>' : esc(j.stage)) + '</td><td class="num">' + (harvey ? '<input class="gr-val" data-grjval="' + esc(j.id) + '" inputmode="decimal" value="' + (j.value || '') + '">' : money(j.value)) + '</td><td class="num"><b>' + money(j.cut) + '</b></td><td><small>Logged ' + esc(j.logged) + '</small>' + (j.passed ? '<small>To Ryan ' + esc(j.passed) + '</small>' : '') + (j.quoted ? '<small>Quoted ' + esc(j.quoted) + '</small>' : '') + (j.won ? '<small>Won ' + esc(j.won) + '</small>' : '') + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="empty">' + (isJob ? 'No jobs at this stage.' : 'No jobs yet.') + '</td></tr>') + '</tbody></table></div>') +
      '<h3>Intro register</h3><p class="note" style="margin:-4px 0 8px">Every firm that showed interest, dated, with who called. Written once and never changed: this is the proof the intro was Maystone\'s.</p><div class="scroll"><table><thead><tr><th>Date</th><th>Firm</th><th>Contact</th><th>Who called</th><th>What happened</th></tr></thead><tbody>' +
      ((r.register || []).map(function (g) { return '<tr><td>' + esc(g.date) + '</td><td><b>' + esc(g.firm) + '</b></td><td>' + esc(g.contact || '–') + '</td><td>' + esc(g.who) + '</td><td>' + esc(g.what) + '</td></tr>'; }).join('') || '<tr><td colspan="5" class="empty">Nothing yet.</td></tr>') + '</tbody></table></div>' +
      '<div class="gr-harvey"><h3>Log a job (Harvey only)</h3><div class="gr-form panel"><label>Firm it came from<select data-grjf><option value="">Pick a firm…</option>' + firms.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.firm) + '</option>'; }).join('') + '</select></label><label>What\'s the job<input data-grjj maxlength="300"></label><div class="gr-two"><label>Site / address<input data-grjs maxlength="160"></label><label>Their contact<input data-grjc maxlength="120"></label></div><label>Value £ (if known)<input data-grjv inputmode="decimal" style="max-width:160px"></label><div><button type="button" class="btn acc" data-grjadd>Log job</button></div></div>' +
      '<h3>Add firms (Harvey only)</h3><div class="gr-form panel"><p class="note" style="margin:0">One firm per line: <code>Firm, Type, Town, Phone, Email, Website, Tier</code> (paste from a sheet works too). Firms already on the list are skipped.</p><textarea data-gradd placeholder="Example Block Management, Block manager, Brighton, 01632 960123, info@example.com, example.com, A"></textarea><div><button type="button" class="btn acc" data-graddgo>Add firms</button></div></div></div>' +
      '<p class="gr-msg" data-grmsg hidden></p>';
    root.querySelectorAll('[data-grjump]').forEach(function (b) { b.addEventListener('click', function () { var col = root.querySelectorAll('.gr-col')[Number(b.getAttribute('data-grjump'))]; if (!col) return; var kan = root.querySelector('.gr-kan'); kan.scrollTo({ left: col.offsetLeft - kan.offsetLeft - 4, behavior: 'smooth' }); col.classList.add('flash'); setTimeout(function () { col.classList.remove('flash'); }, 1200); }); });
    root.querySelectorAll('[data-grview]').forEach(function (t) { t.addEventListener('click', function (e) { e.preventDefault(); GR.view = t.getAttribute('data-grview'); if (t.hasAttribute('data-grpick')) GR.pick = t.getAttribute('data-grpick'); drawAdmin(root, r); }); });
    root.querySelectorAll('[data-grpick]:not([data-grview])').forEach(function (t) { t.addEventListener('click', function (e) { e.preventDefault(); var v = t.getAttribute('data-grpick'); GR.pick = GR.pick === v ? '' : v; drawAdmin(root, r); var h = root.querySelector('.gr-showing'); if (h && GR.pick) h.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }); });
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


  /* ---------- Tender radar (Partners › Garrard › Tenders): Sussex building work on Find a Tender + Contracts Finder ---------- */
  var TK = { 'Coming up': ['up', 'Coming up'], 'Open now': ['open', 'Open now'], 'Ends soon': ['ends', 'Contract ends soon'], 'Awarded': ['', 'Awarded'], 'Cancelled': ['', 'Cancelled'] };
  var TF = [['Coming up', 'Coming up'], ['Open now', 'Open now'], ['Ends soon', 'Ending soon'], ['Awarded', 'Awarded'], ['all', 'All']];
  var TS = { f: 'Coming up', q: '', hide: true, open: {} };
  var TD = null;
  function tDemo(a, q) {
    if (!TD) { var d = 86400000, now = Date.now();
      TD = [{ id: 'ocds-example-1', source: 'FTS', kind: 'Coming up', type: 'UK2', title: 'Responsive repairs and voids (example)', buyer: 'Example District Council', contact: 'Procurement team', email: 'procurement@example.com', phone: '', where: 'BN11', value: 450000, why: 'Sussex: BN11 · CPV 45453000', published: now - d, expected: now + 50 * d, engage: now + 9 * d, close: 0, start: 0, end: 0, winner: '', link: '', status: 'New', owner: '', next: 0, notes: '' },
        { id: 'ocds-example-2', source: 'CF', kind: 'Open now', type: 'CF tender', title: 'Community hall refurbishment (example)', buyer: 'Example Town Council', contact: '', email: 'clerk@example.com', phone: '', where: 'BN43', value: 60000, why: 'Sussex: BN43 · "refurb"', published: now - 3 * d, expected: 0, engage: 0, close: now + 12 * d, start: 0, end: 0, winner: '', link: '', status: 'New', owner: '', next: 0, notes: '' },
        { id: 'ocds-example-3', source: 'CF', kind: 'Ends soon', type: 'CF award', title: 'Planned maintenance programme (example)', buyer: 'Example Housing Association', contact: '', email: '', phone: '', where: 'RH12', value: 900000, why: 'Sussex: RH12 · CPV 50700000', published: now - 900 * d, expected: 0, engage: 0, close: 0, start: now - 900 * d, end: now + 200 * d, winner: 'Example Builders Ltd', link: '', status: 'New', owner: '', next: 0, notes: '' }]; }
    if (a === 'grtList') return { ok: true, practice: true, tenders: TD.map(function (x) { return Object.assign({}, x); }), statuses: ['New', 'Looking at it', 'Called them', 'On their list', 'Bidding', 'Bid sent', 'Won', 'Lost', 'Not for us'], lastRun: '', history: '' };
    if (a === 'grtSave') { var x = TD.filter(function (y) { return y.id === q.id; })[0]; if (!x) return { ok: false, error: 'Not found.' }; if (q.status) x.status = q.status; if (q.notes != null) x.notes = q.notes; if (q.next != null) x.next = q.next ? new Date(q.next).getTime() : 0; return { ok: true }; }
    if (a === 'grtWinner') return { ok: true, added: 1, name: 'Example Builders Ltd' };
    return { ok: false, error: 'Unknown action.' };
  }
  function tCall(a, q) { if (isPractice() || !B().api) return Promise.resolve(tDemo(a, q || {})); return B().api(a, q || {}).then(function (r) { return r && r.ok === false && /unknown action/i.test(r.error || '') ? tDemo(a, q || {}) : r; }); }
  function day(ms) { return ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
  function inDays(ms) { if (!ms) return ''; var n = Math.round((ms - Date.now()) / 86400000); return n === 0 ? 'today' : n > 0 ? 'in ' + (n > 60 ? Math.round(n / 30.5) + ' months' : n + ' days') : Math.abs(n) + ' days ago'; }
  function mountTenders(root) { css(); root.classList.add('gr', 'gr-adm'); root.innerHTML = '<p class="note">Loading tenders…</p>'; tCall('grtList').then(function (r) { TS.data = r; drawTenders(root); }); }
  function drawTenders(root) {
    var r = TS.data || {}; if (!r.ok) { root.innerHTML = '<p class="note">' + esc(r.error || 'Couldn\'t load.') + '</p>'; return; }
    var all = r.tenders || [], cnt = {}, q = TS.q.trim().toLowerCase();
    var live = all.filter(function (x) { return !(TS.hide && x.status === 'Not for us') && x.kind !== 'Cancelled'; });
    live.forEach(function (x) { cnt[x.kind] = (cnt[x.kind] || 0) + 1; });
    var key = function (x) { return x.kind === 'Coming up' ? (x.engage || x.expected || x.published) : x.kind === 'Open now' ? (x.close || x.published) : x.kind === 'Ends soon' || x.kind === 'Awarded' ? (x.end || 9e15) : x.published; };
    var list = live.filter(function (x) { return (TS.f === 'all' || x.kind === TS.f) && (!q || [x.title, x.buyer, x.where, x.winner, x.notes].join(' ').toLowerCase().indexOf(q) !== -1); })
      .sort(function (a, b) { return TS.f === 'all' ? b.published - a.published : key(a) - key(b); });
    var tips = { 'Coming up': 'Before it\'s advertised. Ring the buyer: get Garrard registered on their supplier portal and ask to hear about engagement events. They can\'t give anyone a head start, so the aim is to be known and ready.',
      'Open now': 'Advertised now. Garrard can bid until the closing date: pass it to Ryan with the link.',
      'Ends soon': 'Someone holds this contract and it ends soon, so it\'ll likely go back out to tender. Get in early with the buyer, and ring the current holder: they may want a subcontractor now.',
      'Awarded': 'Who won what. The winner is a firm to call for subcontract work.' };
    var opt = function (cur) { return (r.statuses || []).map(function (s) { return '<option' + (s === cur ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join(''); };
    root.innerHTML = (r.practice || isPractice() ? '<div class="gr-prac">🎯 <b>Practice copy.</b> The tender radar isn\'t switched on yet, so these are made-up examples.</div>' : '') +
      '<p class="grt-meta">Sussex building work from Find a Tender and Contracts Finder, checked every hour.' + (r.lastRun ? ' Last check: ' + esc(r.lastRun.slice(0, 16).replace('T', ' ')) + '.' : '') + '</p>' +
      '<div class="ms-lfil">' + TF.map(function (f) { return '<button class="' + (TS.f === f[0] ? 'on' : '') + '" data-grtf="' + f[0] + '">' + f[1] + ' <span>' + (f[0] === 'all' ? live.length : (cnt[f[0]] || 0)) + '</span></button>'; }).join('') + '</div>' +
      '<div class="grt-act" style="margin:0 0 10px"><input type="search" data-grtq placeholder="Search title, council, winner" value="' + esc(TS.q) + '" style="flex:1;min-width:200px"><label style="font-size:14px"><input type="checkbox" data-grthide' + (TS.hide ? ' checked' : '') + '> Hide "Not for us"</label></div>' +
      (tips[TS.f] ? '<p class="grt-tip">' + esc(tips[TS.f]) + '</p>' : '') +
      '<div class="grt-list">' + (list.map(function (x) {
        var k = TK[x.kind] || ['', x.kind], facts = [];
        if (x.value) facts.push('<span><b>' + money(x.value) + '</b> <small>est. value</small></span>');
        if (x.where) facts.push('<span>📍 ' + esc(x.where) + '</span>');
        if (x.kind === 'Coming up') { if (x.engage) facts.push('<span>Talk to them by <b>' + day(x.engage) + '</b> <small>(' + inDays(x.engage) + ')</small></span>'); if (x.expected) facts.push('<span>Tender expected <b>' + day(x.expected) + '</b> <small>(' + inDays(x.expected) + ')</small></span>'); }
        if (x.kind === 'Open now' && x.close) facts.push('<span>Bids close <b>' + day(x.close) + '</b> <small>(' + inDays(x.close) + ')</small></span>');
        if (x.end && (x.kind === 'Ends soon' || x.kind === 'Awarded')) facts.push('<span>Contract ends <b>' + day(x.end) + '</b> <small>(' + inDays(x.end) + ')</small></span>');
        if (x.winner) facts.push('<span>Held by <b>' + esc(x.winner) + '</b></span>');
        var o = TS.open[x.id];
        return '<div class="grt' + (x.status === 'New' ? ' new' : '') + '"><div class="grt-top"><div style="flex:1;min-width:220px"><span class="grt-k ' + k[0] + '">' + esc(k[1]) + '</span><small>' + esc(x.type || x.source) + ' · ' + esc(day(x.published)) + '</small><h4>' + esc(x.title) + '</h4><small>' + esc(x.buyer) + '</small></div>' +
          '<select data-grtst="' + esc(x.id) + '">' + opt(x.status) + '</select></div><div class="grt-facts">' + facts.join('') + '</div>' +
          '<div class="grt-act">' + (x.link ? '<a class="btn ghost sm" href="' + esc(x.link) + '" target="_blank" rel="noopener">Open notice ↗</a>' : '') + (x.winner ? '<button type="button" class="btn ghost sm" data-grtwin="' + esc(x.id) + '">Add winner to call list</button>' : '') + '<button type="button" class="btn ghost sm" data-grtmore="' + esc(x.id) + '">' + (o ? 'Less' : 'Contact + notes') + '</button>' + (x.next ? '<small>Next step ' + esc(day(x.next)) + '</small>' : '') + '</div>' +
          (o ? '<div class="grt-more"><div class="grt-facts">' + (x.contact ? '<span>👤 ' + esc(x.contact) + '</span>' : '') + (x.email ? '<span>✉️ <a href="mailto:' + esc(x.email) + '">' + esc(x.email) + '</a></span>' : '') + (x.phone ? '<span>📞 <a href="tel:' + esc(x.phone.replace(/[^\d+]/g, '')) + '">' + esc(x.phone) + '</a></span>' : '') + (!x.contact && !x.email && !x.phone ? '<span>No contact on the notice: use the link.</span>' : '') + '</div><small>Why it showed up: ' + esc(x.why) + '</small>' +
            '<label>Notes<textarea data-grtnotes="' + esc(x.id) + '" maxlength="800">' + esc(x.notes) + '</textarea></label><div class="grt-act"><label style="font-size:14px">Next step <input type="date" data-grtnext="' + esc(x.id) + '" value="' + (x.next ? new Date(x.next).toISOString().slice(0, 10) : '') + '"></label><button type="button" class="btn acc sm" data-grtsave="' + esc(x.id) + '">Save notes</button></div></div>' : '') + '</div>';
      }).join('') || '<p class="grt-tip" style="text-align:center;background:transparent;border:1px dashed var(--line-2)">' + (all.length ? 'Nothing here right now.' : 'Nothing found yet. The radar fills in once it\'s switched on.') + '</p>') + '</div>';
    var msg = function (x, ok) { if (!x.ok) { toast(x.error || 'Couldn\'t save'); return false; } if (ok) toast(ok, true); return true; };
    var find = function (id) { return all.filter(function (y) { return y.id === id; })[0]; };
    root.querySelectorAll('[data-grtf]').forEach(function (b) { b.onclick = function () { TS.f = b.getAttribute('data-grtf'); drawTenders(root); }; });
    var qi = root.querySelector('[data-grtq]'), tt; qi.oninput = function () { clearTimeout(tt); tt = setTimeout(function () { TS.q = qi.value; drawTenders(root); var n = root.querySelector('[data-grtq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    root.querySelector('[data-grthide]').onchange = function (e) { TS.hide = e.target.checked; drawTenders(root); };
    root.querySelectorAll('[data-grtmore]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-grtmore'); TS.open[id] = !TS.open[id]; drawTenders(root); }; });
    root.querySelectorAll('[data-grtst]').forEach(function (sel) { sel.onchange = function () { var id = sel.getAttribute('data-grtst'); tCall('grtSave', { id: id, status: sel.value }).then(function (x) { if (msg(x, 'Saved: ' + sel.value)) { find(id).status = sel.value; drawTenders(root); } }); }; });
    root.querySelectorAll('[data-grtsave]').forEach(function (b) { b.onclick = function () { var id = b.getAttribute('data-grtsave'), notes = root.querySelector('[data-grtnotes="' + id + '"]').value, next = root.querySelector('[data-grtnext="' + id + '"]').value;
      tCall('grtSave', { id: id, notes: notes, next: next }).then(function (x) { if (msg(x, 'Notes saved')) { var y = find(id); y.notes = notes; y.next = next ? new Date(next).getTime() : 0; drawTenders(root); } }); }; });
    root.querySelectorAll('[data-grtwin]').forEach(function (b) { b.onclick = function () { b.disabled = true; tCall('grtWinner', { id: b.getAttribute('data-grtwin') }).then(function (x) { if (msg(x, x.added ? x.name + ' added to the Garrard call list. Find their number.' : x.name + ' is already on the call list.')) { GR.admin = null; } b.disabled = false; }); }; });
  }

  window.MSGarrard = { css: css, on: on, mount: mount, mountAdmin: mountAdmin, mountTenders: mountTenders, loadAdmin: loadAdmin, nums: nums, practice: isPractice, kit: KIT, _t: { digits: digits, demo: demo } };
})();
