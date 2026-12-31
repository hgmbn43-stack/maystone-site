/* Maystone portal – Garrard job leads board (13 Dec 2026, TEST COPY first).
 * The daily lead scanner (portal-script/GarrardScan.gs) finds Sussex work Garrard can do: approved/submitted planning
 * (call the ARCHITECT, not the homeowner), tenders, new shop occupiers, new property companies. This is the board.
 *   Harvey/Fin: Partners › Garrard Construction › Leads (funnel board, capacity switch, overflow by trade, scan health).
 *   Reps on the Garrard offer (Kyle): Leads › "Job leads" (ranked list, call card: Called / Interested / Not for us).
 * Interested = the intro register is stamped first, then a New job for Harvey, or Overflow when Ryan is full.
 * Nothing here contacts anyone. Until the backend is deployed this runs as a practice copy with made-up leads. */
(function () {
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var B = function () { return window.MSBridge || {}; };
  var toast = function (h, ok) { if (B().toast) B().toast(h, ok); };
  var money = function (n) { n = Number(n || 0); return '£' + n.toLocaleString('en-GB', { maximumFractionDigits: 0 }); };
  var COLS = ['New', 'Called', 'Interested', 'Quoting', 'Won'];
  var NEXT = {
    'New': ['Rep', 'Ring the architect / contact. Is the build out to price yet? Offer Garrard to quote it.'],
    'Called': ['Rep', 'Ring back at the time you agreed. Get a name for the intro.'],
    'Interested': ['Harvey', 'Intro is dated. Pass the job to Ryan for a site visit.'],
    'Quoting': ['Harvey', 'Chase the quote, then chase the yes.'],
    'Won': ['Done', 'Job on. Track it to paid: Maystone\'s 10%.'],
    'Lost': ['', 'Parked. Note why.'],
    'Overflow': ['Harvey', 'Ryan\'s full. Hold it, or pass it to builder no.2 when signed.']
  };
  var SIZE = { L: 'Large', M: 'Medium', S: 'Small' };
  var SRC = [['all', 'All'], ['Planning', 'Planning'], ['Tender', 'Tenders'], ['New occupier', 'New shops'], ['Companies House', 'New companies']];
  var GL = { data: null, f: 'all', q: '', size: '', demo: false, rep: false };

  function isPractice() { return GL.demo || /[?&]demo\b/.test(location.search); }
  function ago(ms) { if (!ms) return ''; var d = Math.floor((Date.now() - ms) / 86400000); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; }
  function day(ms) { return ms ? new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''; }
  function rag(x) {   // red = deadline in 7 days or overdue call-back · green = hot (high score) · amber = the rest
    var soon = (x.deadline && x.deadline - Date.now() < 7 * 86400000) || (x.next && x.next < Date.now());
    return soon ? ['r', soon && x.deadline && x.deadline - Date.now() < 7 * 86400000 ? 'Deadline ' + day(x.deadline) : 'Ring back now'] : x.score >= 70 ? ['g', 'Hot'] : x.score >= 45 ? ['a', 'Warm'] : ['c', 'Cold'];
  }
  function css() {
    if (window.MSGarrard && MSGarrard.css) MSGarrard.css();
    if (document.getElementById('gl-css')) return;
    var st = document.createElement('style'); st.id = 'gl-css';
    st.textContent = [
      '.gl-cap{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:0 0 12px}.gl-cap div{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--bg)}.gl-cap small{display:block;color:var(--muted);font-size:12px}.gl-cap b{font:700 20px/1.3 var(--head)}',
      '.gl-cap .full{border-color:#DC2626;background:color-mix(in srgb,#DC2626 8%,var(--bg))}.gl-cap .ok{border-color:color-mix(in srgb,#22C55E 55%,transparent)}',
      '.gl-set{margin:0 0 12px;border:1px solid var(--line);border-radius:14px;background:var(--stone)}.gl-set>summary{cursor:pointer;padding:10px 14px;font-weight:700}.gl-set .in{padding:0 14px 14px;display:grid;gap:10px}.gl-set .row{display:flex;flex-wrap:wrap;gap:10px;align-items:end}.gl-set label{display:grid;gap:4px;font-size:13px;font-weight:600;color:var(--soft)}.gl-set input[type=number],.gl-set input[type=text]{width:120px;font:14px var(--body);padding:7px 9px;border-radius:9px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink)}',
      '.gl-health{font-size:13px;color:var(--muted);margin:0 0 12px}.gl-health summary{cursor:pointer}.gl-health ul{margin:6px 0 0;padding-left:18px}',
      '.gl-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;vertical-align:middle}.gl-dot.r{background:#DC2626}.gl-dot.a{background:#F59E0B}.gl-dot.g{background:#16A34A}.gl-dot.c{background:var(--line-2)}',
      '.gl-card{border-left:4px solid var(--line-2)!important}.gl-card.r{border-left-color:#DC2626!important}.gl-card.a{border-left-color:#F59E0B!important}.gl-card.g{border-left-color:#16A34A!important}',
      '.gl-tags{display:flex;flex-wrap:wrap;gap:4px}.gl-tag{font-size:11px;font-weight:700;padding:2px 7px;border-radius:99px;background:var(--stone);color:var(--soft)}.gl-tag.k{background:#DBEAFE;color:#1E3A8A}.gl-tag.e{background:#FEF3C7;color:#78350F}.gl-tag.o{background:#DCFCE7;color:#14532D}',
      '.gl-col.over .gr-colh{border-top:3px solid #DC2626}.gl-col.lost .gr-colh{border-top:3px solid var(--line-2)}',
      '.gl-trades{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0;font-size:12.5px}.gl-trades span{background:var(--grs);color:var(--gr);border-radius:99px;padding:2px 8px;font-weight:700}',
      '.gl-row{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer;background:var(--bg);border:1px solid var(--line);border-left:4px solid var(--line-2);border-radius:12px;padding:10px 12px;margin:0 0 8px}',
      '.gl-row.r{border-left-color:#DC2626}.gl-row.a{border-left-color:#F59E0B}.gl-row.g{border-left-color:#16A34A}.gl-row b{display:block;font-size:15px}.gl-row small{display:block;color:var(--muted);font-size:12.5px;line-height:1.4}.gl-row .sc{font:700 18px var(--head);color:var(--gr);text-align:right}.gl-row .sc small{font:600 11px var(--body)}',
      '.gl-sz{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:9px;font:700 14px var(--head);background:var(--grs);color:var(--gr)}',
      '.gl-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin:10px 0}.gl-facts div{background:var(--stone);border-radius:10px;padding:8px 10px}.gl-facts small{display:block;color:var(--muted);font-size:11.5px}.gl-facts b{font-size:14px}',
      '.gl-how{margin:10px 0;padding:12px 14px;border-radius:12px;border:1.5px solid var(--gr);background:var(--grs);font-size:14px;line-height:1.5}.gl-how b{display:block;margin-bottom:4px}',
      '.gl-form{display:grid;gap:8px;margin:10px 0}.gl-form label{display:grid;gap:4px;font-size:13px;font-weight:600;color:var(--soft)}.gl-form input,.gl-form textarea,.gl-form select{font:15px var(--body);padding:9px 11px;border-radius:10px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink)}.gl-form textarea{min-height:64px}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------- practice copy: made-up leads, made-up places, no real people ---------- */
  var PD = null;
  function demoData() {
    if (PD) return PD;
    var now = Date.now(), D = 86400000, mk = function (i, o) { return Object.assign({ id: 'GLX' + i, found: now - (o.age || 1) * D, source: 'Planning', kind: 'Approved', ref: 'Example Council EX/' + i, title: '', job: 'Extension', trades: 'building, plastering, carpentry, decorating', size: 'M', value: 0, place: i + ' Example Road, Exampleton', pc: '', km: 5, deadline: 0, council: 'Example Council', contact: 'A. Example', company: 'Example Architects ' + String.fromCharCode(64 + (i % 4) + 1) + ' (example)', caddr: '1 Example St', phone: '', email: '', link: '', score: 50, why: '', status: 'New', lastCall: 0, by: '', spoke: '', said: '', next: 0, notes: '', intro: '', introBy: '', firmId: '', jobId: '', rep: '' }, o); };
    PD = { capacity: { live: 2, month: 0, maxLive: 4, maxMonth: '', manual: false, full: false, radiusM: 25, radiusS: 10, why: '' }, overflowTrades: {}, statuses: ['New', 'Called', 'Interested', 'Quoting', 'Won', 'Lost', 'Overflow'],
      last: { at: new Date(now - 3 * 3600000).toISOString(), added: 6, health: { 'Adur and Worthing': '41 read, newest yesterday', 'Horsham': '38 read', 'Brighton': 'PlanIt copy stops Feb 2026 (direct read not built yet)', 'Rother': 'PlanIt copy stops Jul 2026 (direct read not built yet)' }, companies: 'no Companies House key yet', tenders: 1 },
      leads: [
        mk(1, { title: 'Erection of two storey side extension (example)', job: 'Two-storey extension', size: 'L', km: 2.1, score: 92, trades: 'building, carpentry, plastering, plumbing, decorating', why: 'Approved yesterday · Two-storey extension' }),
        mk(2, { title: 'Single storey rear extension (example)', km: 3.4, score: 74, company: 'Example Architects A (example)', why: 'Approved 3 days ago · Extension' }),
        mk(3, { title: 'Loft conversion with rear dormer (example)', job: 'Loft conversion', kind: 'Submitted (early)', km: 6.8, score: 58, trades: 'carpentry, building, plastering', company: 'Example Architects A (example)', why: 'Submitted · not decided yet' }),
        mk(4, { title: 'Display of illuminated fascia sign to shop (example)', job: 'New occupier (new sign)', kind: 'New occupier', km: 4.0, score: 61, trades: 'carpentry, plastering, decorating', contact: '', company: 'Example Retail Ltd (example)', why: 'New sign on a shop = likely new tenant fitting out' }),
        mk(5, { source: 'Tender', kind: 'Open tender', title: 'Community hall refurbishment (example)', job: 'Refurbishment', size: 'L', value: 85000, km: null, deadline: now + 5 * D, score: 70, company: 'Example Town Council (example)', contact: 'Procurement', email: 'tenders@example.org', why: 'Open now · bids close soon' }),
        mk(6, { title: 'Change of use of barn to dwelling (example)', job: 'Change of use / conversion', size: 'L', km: 31, score: 44, contact: '', company: '', why: 'Approved · no agent on the application' }),
        mk(7, { title: 'Garage conversion (example)', job: 'Garage conversion', size: 'S', km: 1.2, score: 48, status: 'Called', by: 'You (practice)', lastCall: now - D, next: now - 3600000, notes: 'rang, call back after 2', rep: 'you' }),
        mk(8, { title: 'Single storey side extension (example)', km: 8, score: 66, status: 'Interested', spoke: 'Sam (example)', said: 'happy for garrard to price it', intro: 'yesterday', introBy: 'You (practice)', jobId: 'JX1' }),
        mk(9, { title: 'Shop fit-out, internal alterations (example)', job: 'Shop / office fit-out', km: 12, score: 55, status: 'Overflow', spoke: 'Jo (example)', said: 'keen', intro: '2 days ago', introBy: 'You (practice)', trades: 'carpentry, plastering, decorating, building' })
      ] };
    return PD;
  }
  function demo(a, q) {
    var d = demoData(), find = function (id) { return d.leads.filter(function (x) { return x.id === id; })[0]; };
    var recount = function () { var t = {}; d.leads.filter(function (x) { return x.status === 'Overflow'; }).forEach(function (x) { x.trades.split(/,\s*/).forEach(function (k) { t[k] = (t[k] || 0) + 1; }); }); d.overflowTrades = t;
      var c = d.capacity; c.live = 2 + d.leads.filter(function (x) { return x.jobId && ['Interested', 'Quoting', 'Won'].indexOf(x.status) !== -1 && x.id !== 'GLX8'; }).length; c.full = c.manual || (c.maxLive !== '' && c.live >= Number(c.maxLive)); c.why = c.manual ? 'switched to full' : c.full ? c.live + ' live jobs (max ' + c.maxLive + ')' : ''; };
    recount();
    if (a === 'grsList') { var out = { ok: true, practice: true, statuses: d.statuses, leads: d.leads.map(function (x) { var y = Object.assign({}, x); if (GL.rep) { delete y.value; delete y.jobId; } return y; }) };
      if (GL.rep) out.leads = out.leads.filter(function (x) { return x.status === 'New' || x.rep === 'you'; }); else { out.capacity = Object.assign({}, d.capacity); out.overflowTrades = d.overflowTrades; out.last = d.last; } return out; }
    if (a === 'grsSetup') { ['maxLive', 'maxMonth', 'radiusM', 'radiusS'].forEach(function (k) { if (q[k] !== undefined) d.capacity[k] = q[k] === '' ? '' : Number(q[k]); }); if (q.full !== undefined) d.capacity.manual = !!q.full; recount(); return { ok: true, capacity: Object.assign({}, d.capacity) }; }
    if (a === 'grsSave') {
      var x = find(q.id); if (!x) return { ok: false, error: 'Not found.' };
      var to = q.status || '', res = { ok: true };
      if (GL.rep && to && ['Called', 'Interested', 'Lost'].indexOf(to) === -1) return { ok: false, error: 'Harvey moves leads past Interested.' };
      if (to === 'Interested' && !(q.spoke || x.spoke)) return { ok: false, error: 'Who did you speak to? It goes in the intro register.' };
      if (to === 'Interested' && !(q.said || x.said)) return { ok: false, error: 'Write what they said.' };
      ['notes', 'contact', 'company', 'email'].forEach(function (k) { if (q[k] != null) x[k] = q[k]; }); if (q.phone != null) x.phone = String(q.phone).replace(/[^\d]/g, '');
      if (q.spoke) x.spoke = q.spoke; if (q.said) x.said = q.said; if (q.next != null) x.next = q.next ? new Date(q.next).getTime() : 0;
      if (to === 'Called' || to === 'Interested' || to === 'Lost') { x.lastCall = Date.now(); x.by = 'You (practice)'; x.rep = 'you'; }
      if ((to === 'Interested' || to === 'Quoting' || to === 'Won') && !x.intro) { x.intro = 'just now'; x.introBy = 'You (practice)'; }
      if (to === 'Interested' && !x.jobId) { if (d.capacity.full && !q.force) { to = 'Overflow'; res.overflow = d.capacity.why; } else x.jobId = 'JX' + x.id; }
      if (q.value != null && !GL.rep) x.value = Number(String(q.value).replace(/[£,]/g, '')) || 0;
      if (to) x.status = to; recount(); res.lead = Object.assign({}, x); return res;
    }
    if (a === 'grsScanNow') return { ok: true, sum: { added: 0, dry: true } };
    return { ok: false, error: 'Unknown action.' };
  }
  function call(a, q) {
    if (isPractice() || !B().api) return Promise.resolve(demo(a, q || {}));
    return B().api(a, q || {}).then(function (r) { if (r && r.ok === false && /unknown action/i.test(r.error || '')) { GL.demo = true; return demo(a, q || {}); } return r; });
  }
  function load(root) { return call('grsList').then(function (r) { if (!r.ok) { root.innerHTML = '<div class="ms-empty">' + esc(r.error || 'Couldn\'t load the leads.') + '</div>'; return null; } GL.data = r; return r; }); }

  function tags(x) {
    return '<span class="gl-tags"><span class="gl-tag k">' + esc(x.kind) + '</span><span class="gl-tag">' + esc(SIZE[x.size] || x.size) + '</span>' + (x.km != null ? '<span class="gl-tag">' + esc(x.km) + ' km</span>' : '') +
      (x.deadline ? '<span class="gl-tag e">Closes ' + esc(day(x.deadline)) + '</span>' : '') + (/^Already ours/.test(x.why) ? '<span class="gl-tag o">Already ours</span>' : '') + '</span>';
  }
  function who(x) { return x.company || x.contact || (x.source === 'Planning' ? 'No architect named' : ''); }
  function filtered() {
    var q = String(GL.q || '').toLowerCase().trim();
    return (GL.data.leads || []).filter(function (x) { return (GL.f === 'all' || x.source === GL.f || x.kind === GL.f) && (!GL.size || x.size === GL.size) && (!q || [x.title, x.place, x.company, x.contact, x.job, x.trades, x.council].join(' ').toLowerCase().indexOf(q) !== -1); });
  }
  function filterBar(list) {
    var all = GL.data.leads || [], n = function (k) { return k === 'all' ? all.length : all.filter(function (x) { return x.source === k || x.kind === k; }).length; };
    return '<div class="ms-lfil">' + SRC.map(function (s) { return '<button class="' + (GL.f === s[0] ? 'on' : '') + '" data-glf="' + s[0] + '">' + s[1] + ' <span>' + n(s[0]) + '</span></button>'; }).join('') + '</div>' +
      '<div class="grt-act" style="margin:0 0 10px"><input type="search" data-glq placeholder="Search job, place, architect, trade" value="' + esc(GL.q) + '" style="flex:1;min-width:200px">' +
      '<select data-glsz><option value="">All sizes</option>' + ['L', 'M', 'S'].map(function (k) { return '<option value="' + k + '"' + (GL.size === k ? ' selected' : '') + '>' + SIZE[k] + '</option>'; }).join('') + '</select></div>';
  }
  function wire(root, redraw) {
    root.querySelectorAll('[data-glf]').forEach(function (b) { b.onclick = function () { GL.f = b.getAttribute('data-glf'); redraw(); }; });
    var qi = root.querySelector('[data-glq]'), tt; if (qi) qi.oninput = function () { clearTimeout(tt); tt = setTimeout(function () { GL.q = qi.value; redraw(); var n = root.querySelector('[data-glq]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
    var sz = root.querySelector('[data-glsz]'); if (sz) sz.onchange = function () { GL.size = sz.value; redraw(); };
    root.querySelectorAll('[data-glopen]').forEach(function (b) { b.onclick = function () { drawer(b.getAttribute('data-glopen'), redraw); }; });
  }

  /* ---------- Harvey / Fin: the board ---------- */
  function mountAdmin(root) { GL.rep = false; css(); root.classList.add('gr', 'gr-adm'); root.innerHTML = '<p class="note">Loading job leads…</p>'; load(root).then(function (r) { if (r) drawAdmin(root); }); }
  function drawAdmin(root) {
    var r = GL.data, cap = r.capacity || {}, list = filtered(), harvey = !document.body.classList.contains('mgr');
    var by = function (st) { return list.filter(function (x) { return x.status === st; }); };
    var card = function (x) { var g = rag(x); return '<button type="button" class="gr-card gl-card ' + g[0] + '" data-glopen="' + esc(x.id) + '"><b>' + esc(x.job) + '</b><small>' + esc(x.place || '–') + '</small><small>' + esc(who(x)) + '</small>' + tags(x) +
      '<small><span class="gl-dot ' + g[0] + '"></span>' + esc(g[1]) + ' · score ' + esc(x.score) + (x.value ? ' · ' + money(x.value) : '') + (x.by ? ' · ' + esc(x.by) + ' ' + esc(ago(x.lastCall)) : '') + '</small></button>'; };
    var col = function (st, cls) { var items = by(st).sort(function (a, b) { return b.score - a.score; }), g = NEXT[st];
      return '<div class="gr-col gl-col ' + (cls || '') + '" data-glcol="' + esc(st) + '"><div class="gr-colh"><b>' + esc(st) + '</b><span class="n">' + items.length + '</span><p><i>' + esc(g[0]) + '</i> ' + esc(g[1]) + '</p>' +
        (st === 'Overflow' && Object.keys(r.overflowTrades || {}).length ? '<div class="gl-trades">' + Object.keys(r.overflowTrades).map(function (k) { return '<span>' + esc(k) + ' ' + r.overflowTrades[k] + '</span>'; }).join('') + '</div>' : '') +
        '</div><div class="gr-cards">' + (items.slice(0, 60).map(card).join('') || '<div class="gr-empty">Nothing here.</div>') + (items.length > 60 ? '<div class="gr-empty">+ ' + (items.length - 60) + ' more: search or filter</div>' : '') + '</div></div>'; };
    var cnt = function (st) { return list.filter(function (x) { return x.status === st; }).length; };
    var last = r.last || {}, health = last.health || {};
    root.innerHTML = (isPractice() ? '<div class="gr-prac">🎯 <b>Practice copy.</b> Made-up leads, nobody gets rung, nothing is saved.</div>' : '') +
      '<div class="gl-cap">' +
        '<div class="' + (cap.full ? 'full' : 'ok') + '"><small>Ryan\'s capacity</small><b>' + (cap.full ? '🔴 Full' : '🟢 Taking work') + '</b>' + (cap.why ? '<small>' + esc(cap.why) + '</small>' : '') + '</div>' +
        '<div><small>Live jobs</small><b>' + esc(cap.live || 0) + (cap.maxLive !== '' && cap.maxLive != null ? ' / ' + esc(cap.maxLive) : '') + '</b></div>' +
        '<div><small>Won this month</small><b class="pn-money">' + money(cap.month || 0) + (cap.maxMonth !== '' && cap.maxMonth != null ? ' / ' + money(cap.maxMonth) : '') + '</b></div>' +
        '<div><small>Overflow (for builder no.2)</small><b>' + cnt('Overflow') + '</b></div></div>' +
      (harvey ? '<details class="gl-set gr-harvey"><summary>Capacity + distance settings</summary><div class="in"><div class="row">' +
        '<label>Max live jobs<input type="number" min="0" data-gls="maxLive" value="' + esc(cap.maxLive) + '" placeholder="no limit"></label>' +
        '<label>Max £ won a month<input type="number" min="0" step="500" data-gls="maxMonth" value="' + esc(cap.maxMonth) + '" placeholder="no limit"></label>' +
        '<label>Medium jobs within (km)<input type="number" min="1" data-gls="radiusM" value="' + esc(cap.radiusM || 25) + '"></label>' +
        '<label>Small jobs within (km)<input type="number" min="1" data-gls="radiusS" value="' + esc(cap.radiusS || 10) + '"></label>' +
        '<label style="display:flex;gap:6px;align-items:center;font-size:14px"><input type="checkbox" data-glfull' + (cap.manual ? ' checked' : '') + '> Ryan is full (switch)</label>' +
        '<button type="button" class="btn acc sm" data-glsetsave>Save</button></div>' +
        '<p class="note" style="margin:0">Live jobs = New job + Passed to Ryan + Quoted + Won in the last 30 days. When he\'s full, leads marked Interested go to Overflow instead of to Ryan. Large jobs show from anywhere in Sussex.</p></div></details>' : '') +
      '<details class="gl-health"><summary>Last scan: ' + esc(last.at ? new Date(last.at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' · ' + (last.added || 0) + ' new' : 'not run yet') + ' · tap for each council</summary><ul>' +
        Object.keys(health).map(function (k) { return '<li>' + esc(k) + ': ' + esc(health[k]) + '</li>'; }).join('') + '<li>Tenders: ' + esc(last.tenders != null ? last.tenders + ' from the tender radar' : '–') + '</li><li>Companies House: ' + esc(last.companies != null ? last.companies : '–') + '</li></ul></details>' +
      filterBar(list) +
      '<div class="gr-path gr-jump">' + COLS.concat(['Overflow']).map(function (st, k) { return '<button type="button" data-gljump="' + esc(st) + '" class="' + (cnt(st) ? 'done' : '') + '">' + esc(st) + ' <b>' + cnt(st) + '</b></button>'; }).join('') + '</div><p class="gr-showing">Best leads at the top of each column · <span class="gl-dot g"></span>hot <span class="gl-dot a"></span>warm <span class="gl-dot r"></span>deadline / ring back now · scroll sideways →</p>' +
      '<div class="gr-kan">' + COLS.map(function (st) { return col(st, st === 'Won' ? 'won' : st === 'Interested' || st === 'Quoting' ? 'job' : ''); }).join('') + col('Overflow', 'over') + col('Lost', 'lost') + '</div>';
    wire(root, function () { drawAdmin(root); });
    root.querySelectorAll('[data-gljump]').forEach(function (b) { b.onclick = function () { var c = root.querySelector('[data-glcol="' + b.getAttribute('data-gljump') + '"]'); if (c) { c.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }); c.classList.add('flash'); setTimeout(function () { c.classList.remove('flash'); }, 1200); } }; });
    var sv = root.querySelector('[data-glsetsave]');
    if (sv) sv.onclick = function () {
      var q = {}; root.querySelectorAll('[data-gls]').forEach(function (i) { q[i.getAttribute('data-gls')] = i.value; }); q.full = root.querySelector('[data-glfull]').checked; sv.disabled = true;
      call('grsSetup', q).then(function (x) { sv.disabled = false; if (!x.ok) return toast(x.error || 'Couldn\'t save'); toast('Capacity saved', true); GL.data.capacity = x.capacity; drawAdmin(root); });
    };
  }

  /* ---------- reps (Kyle): ranked list ---------- */
  function mountRep(root, practice) { GL.rep = true; if (practice) GL.demo = true; css(); root.classList.add('gr'); root.innerHTML = '<div class="ms-empty">Loading job leads…</div>'; load(root).then(function (r) { if (r) drawRep(root); }); }
  function drawRep(root) {
    var list = filtered().filter(function (x) { return ['New', 'Called'].indexOf(x.status) !== -1; }), done = (GL.data.leads || []).filter(function (x) { return ['New', 'Called'].indexOf(x.status) === -1; });
    var due = list.filter(function (x) { return x.next && x.next < Date.now(); });
    list.sort(function (a, b) { return ((b.next && b.next < Date.now()) ? 1 : 0) - ((a.next && a.next < Date.now()) ? 1 : 0) || b.score - a.score; });
    var row = function (x) { var g = rag(x); return '<button type="button" class="gl-row ' + g[0] + '" data-glopen="' + esc(x.id) + '"><span class="gl-sz">' + esc(x.size) + '</span><span><b>' + esc(x.job) + ' · ' + esc(x.place || '') + '</b><small>' + esc(who(x)) + (x.council ? ' · ' + esc(x.council) : '') + '</small>' + tags(x) +
      (x.status === 'Called' ? '<small>Called ' + esc(ago(x.lastCall)) + (x.next ? ' · ring back ' + esc(new Date(x.next).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })) : '') + '</small>' : '') + '</span><span class="sc">' + esc(x.score) + '<small>score</small></span></button>'; };
    root.innerHTML = (isPractice() ? '<div class="gr-prac">🎯 <b>Practice copy.</b> Made-up leads, nobody gets rung, nothing is saved.</div>' : '') +
      '<div class="ms-phead"><div><p class="ms-kick dark">Job leads · Garrard Construction</p><h2>Jobs to ring about.</h2><p class="ms-lead">New building jobs across Sussex, best first. For planning jobs you ring the <b>architect or agent</b>, not the homeowner. Ask if it\'s out to price yet and offer Garrard to quote it.</p></div>' +
      '<div class="ms-lstats">' + [['To ring', list.filter(function (x) { return x.status === 'New'; }).length], ['Ring back', due.length], ['Called', list.filter(function (x) { return x.status === 'Called'; }).length], ['Passed on', done.filter(function (x) { return x.status !== 'Lost'; }).length]].map(function (s) { return '<div><b>' + s[1] + '</b><small>' + s[0] + '</small></div>'; }).join('') + '</div></div>' +
      filterBar(list) + (list.map(row).join('') || '<div class="ms-empty">Nothing to ring right now. New leads land every morning.</div>');
    wire(root, function () { drawRep(root); });
  }

  /* ---------- the lead card ---------- */
  function drawer(id, redraw) {
    var x = (GL.data.leads || []).filter(function (y) { return y.id === id; })[0]; if (!x) return;
    var old = document.querySelector('.ms-drawer'); if (old) old.remove();
    var staff = !GL.rep, practice = isPractice(), g = rag(x), nx = NEXT[x.status] || ['', ''];
    var fact = function (k, v) { return v ? '<div><small>' + k + '</small><b>' + v + '</b></div>' : ''; };
    var find = 'https://www.google.com/search?q=' + encodeURIComponent([x.company || x.contact, x.caddr ? x.caddr.split(',').slice(-2).join(' ') : ''].filter(Boolean).join(' ') + ' phone');
    var canRep = ['New', 'Called'].indexOf(x.status) !== -1;
    var ov = document.createElement('div'); ov.className = 'ms-modal ms-drawer gr';
    ov.innerHTML = '<form class="ms-mbox ms-dbox" novalidate><div class="ms-phd"><div><small class="ms-lid">' + esc(x.id) + ' · ' + esc(x.source) + ' · found ' + esc(ago(x.found)) + '</small><h3>' + esc(x.job) + '</h3><p class="ms-dsub">' + esc(x.place) + '</p></div><button type="button" class="ms-x" aria-label="Close">×</button></div>' +
      '<p style="margin:0 0 8px">' + tags(x) + ' <span class="gl-dot ' + g[0] + '" style="margin-left:6px"></span><small>' + esc(g[1]) + ' · score ' + esc(x.score) + '</small></p>' +
      '<div class="gr-path">' + COLS.map(function (s, k) { var i = COLS.indexOf(x.status); return '<span class="' + (k < i ? 'done' : k === i ? 'now' : '') + '">' + esc(s) + '</span>'; }).join('') + '</div>' +
      (nx[1] ? '<p class="gr-next"><b>Next:</b> ' + esc(nx[1]) + (nx[0] ? ' <small>(' + esc(nx[0]) + ')</small>' : '') + '</p>' : '') +
      '<p style="font-size:14px;line-height:1.45;margin:6px 0">' + esc(x.title) + '</p>' +
      '<div class="gl-facts">' + fact('Who to ring', esc(who(x)) + (x.contact && x.company ? '<small>' + esc(x.contact) + '</small>' : '')) + fact('Their address', esc(x.caddr)) + fact('Council / buyer', esc(x.council || '')) +
        fact('Trades', esc(x.trades)) + (staff && x.value ? fact('Value', money(x.value)) : '') + fact('Deadline', x.deadline ? esc(day(x.deadline)) : '') + fact('Why it\'s here', esc(x.why)) + '</div>' +
      '<div class="ms-dact">' + (x.phone ? (practice ? '<span class="ms-btn acc" style="opacity:.7">Call ' + esc(x.phone) + ' (practice)</span>' : '<a class="ms-btn acc" href="tel:' + esc(x.phone) + '">Call ' + esc(x.phone) + '</a>') : '<a class="ms-btn ' + (practice ? 'ghost' : 'acc') + '" href="' + esc(find) + '" target="_blank" rel="noopener">🔎 Find their number</a>') +
        (x.email ? '<a class="ms-btn ghost" href="mailto:' + esc(x.email) + '">Email</a>' : '') + (x.link ? '<a class="ms-btn ghost" href="' + esc(x.link) + '" target="_blank" rel="noopener">Open the application ↗</a>' : '') + '</div>' +
      (x.source === 'Planning' && canRep ? '<div class="gl-how"><b>On the call</b>"hi, is that ' + esc(x.company || '[practice]') + '? it\'s [your name] from maystone. i saw you\'ve got the ' + esc(String(x.job).toLowerCase()) + ' at ' + esc(String(x.place).split(',')[0]) + (x.kind === 'Approved' ? ' through planning' : ' in with the council') + '. we look after garrard construction in sompting, they do extensions, lofts and refurbs. is it out to price yet? would you be happy for them to quote it?"<br><small>No prices, no promises on dates. Garrard quotes every job. Get a name and an email.</small></div>' : '') +
      '<div class="gl-form">' +
        '<div class="gr-two"><label>Phone (once you find it)<input name="phone" inputmode="tel" maxlength="20" value="' + esc(x.phone) + '"></label><label>Email<input name="email" type="email" maxlength="120" value="' + esc(x.email) + '"></label></div>' +
        '<div class="gr-two"><label>Who did you speak to?<input name="spoke" maxlength="100" value="' + esc(x.spoke) + '" placeholder="name + role"></label><label>Ring back<input name="next" type="datetime-local"></label></div>' +
        '<label>What did they say?<textarea name="said" maxlength="500" placeholder="e.g. going out to 3 builders in jan, send garrard\'s details">' + esc(x.said) + '</textarea></label>' +
        '<label>Notes<textarea name="notes" maxlength="800">' + esc(x.notes) + '</textarea></label></div>' +
      (canRep || staff ? '<div class="ms-qa">' +
        (canRep ? '<button type="button" class="ms-btn acc" data-glto="Interested">✓ Interested: pass it on</button><button type="button" class="ms-btn ghost" data-glto="Called">Called, not yet</button><button type="button" class="ms-btn ghost" data-glto="Lost">Not for us</button>' : '') +
        (staff ? '<label style="display:flex;gap:6px;align-items:center;font-size:14px">Move to <select name="st">' + (GL.data.statuses || []).map(function (s) { return '<option' + (s === x.status ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></label><input name="value" inputmode="decimal" placeholder="£ value" style="width:110px" value="' + esc(x.value || '') + '"><button type="button" class="ms-btn ghost" data-glstaff>Save</button>' : '') +
        '<button type="button" class="ms-btn ghost" data-glto="">Save notes</button></div>' : '') +
      '<div class="ms-dinfo">' + fact('Last call', x.lastCall ? esc(ago(x.lastCall)) + ' · ' + esc(x.by) : '') + fact('Intro dated', x.intro ? esc(x.intro) + ' · ' + esc(x.introBy) : '') + '</div>' +
      '<p class="note" style="font-size:13px">Interested puts this in the intro register with today\'s date and your name, before anything goes to Ryan.</p><p class="ms-err" hidden></p></form>';
    document.body.appendChild(ov); document.body.classList.add('ms-noscroll');
    var f = ov.querySelector('form'), err = ov.querySelector('.ms-err');
    var close = function () { ov.remove(); document.body.classList.remove('ms-noscroll'); };
    ov.querySelector('.ms-x').onclick = close; ov.addEventListener('click', function (e) { if (e.target === ov) close(); }); f.onsubmit = function (e) { e.preventDefault(); };
    var v = function (n) { var e = f.querySelector('[name=' + n + ']'); return e ? e.value.trim() : ''; };
    var go = function (btn, to, extra) {
      err.hidden = true; btn.disabled = true;
      var q = Object.assign({ id: x.id, phone: v('phone'), email: v('email'), spoke: v('spoke'), said: v('said'), notes: v('notes') }, extra || {});
      if (to) q.status = to; if (v('next')) q.next = practice ? v('next') : new Date(v('next')).toISOString();
      call('grsSave', q).then(function (r) {
        btn.disabled = false;
        if (!r.ok) { err.textContent = r.error || 'Couldn\'t save.'; err.hidden = false; return; }
        GL.data.leads = GL.data.leads.map(function (y) { return y.id === x.id ? Object.assign(y, r.lead) : y; });
        toast(r.overflow ? 'Ryan\'s full (' + r.overflow + '): it\'s in Overflow, intro dated' : to === 'Interested' ? 'Passed on. Intro dated to you.' : to ? 'Saved: ' + to : 'Saved', true);
        if (!staff && GL.data.capacity) delete GL.data.capacity;
        close(); redraw();
      });
    };
    ov.querySelectorAll('[data-glto]').forEach(function (b) { b.onclick = function () { go(b, b.getAttribute('data-glto')); }; });
    var sb = ov.querySelector('[data-glstaff]'); if (sb) sb.onclick = function () { var st = v('st'); go(sb, st !== x.status ? st : '', v('value') !== '' ? { value: v('value') } : {}); };
  }

  window.MSGarrardLeads = { mountAdmin: mountAdmin, mountRep: mountRep, practice: isPractice, _t: { demo: demo, rag: rag } };
})();
