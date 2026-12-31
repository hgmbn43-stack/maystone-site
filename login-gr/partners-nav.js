/* Maystone portal – admin view organised around PARTNERS (2 Dec 2026, test copy first).
 * Top level: Overview · Partners · Team · Academy. Partners = a card per partner; inside a partner, everything for that offer.
 * Nothing is rebuilt: every existing admin pane stays as it is and this file only decides which one is on screen
 * (it presses the old tab buttons, which are kept in the page but hidden). New partner = new card, no new code. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var money = function (n) { n = Number(n || 0); return '£' + n.toLocaleString('en-GB', { maximumFractionDigits: 0 }); };
  var B = function () { return window.MSBridge || {}; };
  var TOP = [['overview', 'Overview'], ['pipeline', 'Pipeline'], ['partners', 'Partners'], ['team', 'Team'], ['academy', 'Academy']];
  var TEAM = [['team', 'Logins'], ['teammap', 'Team map'], ['events', 'Group calls']];
  /* What sits inside each kind of partner. key = an existing pane (data-pane) or one of the new p-* panes below. */
  var KINDS = {
    hgm: { match: /hgm/i, offer: 'Trades websites', subs: [['closer', 'Closer'], ['previews', 'Previews'], ['sales', 'Sales'], ['p-reps', 'Reps'], ['training', 'Training'], ['myview', 'What reps see'], ['p-tree', 'Team tree']] },
    nuvora: { match: /nuvora/i, offer: 'Nuvora', subs: [['nuvora', 'Dialler & bookings'], ['p-reps', 'Reps'], ['training', 'Training'], ['myview', 'What reps see'], ['p-tree', 'Team tree']] },
    recep: { match: /receptionist/i, offer: 'AI Receptionist', subs: [['p-recep', 'Demos booked'], ['p-reps', 'Reps'], ['training', 'Training'], ['myview', 'What reps see'], ['p-tree', 'Team tree']] },   // 4 Dec, test copy
    garrard: { match: /garrard/i, offer: 'Garrard Construction', subs: [['p-garrard', 'Pipeline'], ['p-grleads', 'Leads'], ['p-grtenders', 'Tenders'], ['p-reps', 'Reps'], ['training', 'Training'], ['myview', 'What reps see'], ['p-tree', 'Team tree']] },   // 5 Dec, test copy
    soon: { match: /$^/, offer: '', subs: [['p-soon', 'Coming soon']] },
    finder: { match: /$^/, offer: '', subs: [['p-finder', 'Partner finder']] }   // 18 Dec: Harvey only, not a partner (partner-finder.js)
  };
  var FINDER = { name: 'Partner finder', what: 'Businesses that could pay our setters, ranked every morning', finder: true };
  var canFind = function () { return !document.body.classList.contains('mgr') && !document.body.classList.contains('lim') && !!window.MSPartnerFinder; };   // Harvey only: Fin, Kameron and managers never see it
  var SOON = [{ name: 'Garrard Construction', what: 'Construction', status: 'Coming soon', soon: true }];   // placeholder cards: nothing is built inside them
  var TEST_GARRARD = { name: 'Garrard Construction', what: 'Building firm, Sompting · we find their work for 10% (test card: no Partners row yet)', status: 'Test' };
  var TEST_RECEP = { name: 'AI Receptionist', what: 'AI receptionist for UK trades (test card: no Partners row yet)', status: 'Test' };
  var S = { top: 'overview', partner: null, sub: null, nv: null, nvAt: 0, busy: false };
  var kindOf = function (p) { if (p && p.finder) return KINDS.finder; if (!p || p.soon) return KINDS.soon; return KINDS.hgm.match.test(p.name) ? KINDS.hgm : KINDS.nuvora.match.test(p.name) ? KINDS.nuvora : KINDS.recep.match.test(p.name) ? KINDS.recep : KINDS.garrard.match.test(p.name) ? KINDS.garrard : KINDS.soon; };
  var isHarvey = function () { return !document.body.classList.contains('mgr'); };
  function partners() { var o = (B().admin && B().admin()) || {}, list = (o.partners || []).slice(), test = /login-test/.test(location.pathname);
    if (test && !list.some(function (p) { return KINDS.garrard.match.test(p.name); })) list.push(TEST_GARRARD);   // test copy: the real pipeline card instead of "coming soon", until the Partners row is added at the switch
    SOON.forEach(function (x) { if (!list.some(function (p) { return p.name.toLowerCase() === x.name.toLowerCase(); })) list.push(x); });
    if (/login-test/.test(location.pathname) && !list.some(function (p) { return KINDS.recep.match.test(p.name); })) list.push(TEST_RECEP);   // test copy only, until the real Partners row is added at the switch
    return list; }
  function users() { var o = (B().admin && B().admin()) || {}; return (o.users || []).filter(function (u) { return u.role !== 'Admin' && !/^Partner/.test(u.role); }); }
  function onOffer(u, p) { var nv = /nuvora/i.test(p.name), o = u.offers || [u.partner]; if (nv && !u.offersSet && S.nvOn) return !!S.nvOn[String(u.email).toLowerCase()]; return o.indexOf(p.name) !== -1; }   // until a rep's list is saved once, Nuvora = the dialler's own switch
  function nvCall(action, extra) { return fetch(window.NV_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action: action, session: B().session ? B().session() : '' }, extra || {})) }).then(function (r) { return r.json(); }).catch(function () { return { ok: false }; }); }

  var CSS = '#tabs{display:none!important}.pn-top{display:flex;gap:8px;overflow-x:auto;margin:6px 0 14px;padding-bottom:4px}.pn-top button,.pn-sub button{flex:0 0 auto;min-height:44px;padding:10px 18px;border-radius:999px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink);font:600 15px/1 var(--body);cursor:pointer}.pn-top button.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}' +
    '.pn-sub{display:flex;gap:6px;overflow-x:auto;margin:0 0 16px;padding-bottom:4px}.pn-sub button{min-height:40px;padding:8px 14px;font-size:14px}.pn-sub button.on{background:var(--accent);border-color:var(--accent);color:#fff}' +
    '.pn-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}.pn-card{text-align:left;border:1px solid var(--line);border-radius:18px;background:var(--bg);color:var(--ink);padding:20px;cursor:pointer;font:inherit;display:flex;flex-direction:column;gap:8px;min-height:150px}.pn-card:hover{border-color:var(--accent)}.pn-card h3{margin:0;font:700 19px/1.25 var(--head)}.pn-card small{color:var(--muted);font-size:14px}.pn-card .pn-go{margin-top:auto;color:var(--accent);font-weight:600;font-size:14px}.pn-card.soon{border-style:dashed;opacity:.85}' +
    '.pn-head{border:1px solid var(--line);border-radius:18px;padding:18px 20px;margin-bottom:14px;background:var(--bg)}.pn-head h2{margin:0;font:700 22px/1.2 var(--head)}.pn-back{background:none;border:0;padding:0;margin:0 0 8px;color:var(--accent);font:600 14px var(--body);cursor:pointer}' +
    '.pn-nums{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-top:14px}.pn-num{border:1px solid var(--line);border-radius:12px;padding:10px 12px}.pn-num small{display:block;color:var(--muted);font-size:12px}.pn-num b{font:700 20px/1.3 var(--head);font-variant-numeric:tabular-nums}' +
    '.pn-terms{margin-top:14px;padding-top:12px;border-top:1px solid var(--line);display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px 18px;font-size:14px}.pn-terms b{display:block;color:var(--muted);font-weight:600;font-size:12px}body.mgr .pn-terms,body.mgr .pn-money{display:none!important}' +
    '.pn-card.pn-find{border-color:var(--accent);background:var(--bg);box-shadow:inset 0 0 0 1px var(--accent)}' +
    '.pn-st{display:inline-block;font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:var(--chip);color:var(--soft);vertical-align:middle;margin-left:8px}.pn-st.Active{background:#E8F5EE;color:#14532D}.pn-empty{color:var(--muted);padding:40px 0;text-align:center}';

  function build() {
    var v = $('v-admin'), tabs = $('tabs'); if (!v || !tabs || $('pn-top')) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    ['p-home', 'p-reps', 'p-train', 'p-tree', 'p-soon', 'p-recep', 'p-garrard', 'p-grleads', 'p-grtenders', 'p-pipe', 'p-finder'].forEach(function (k) {   // new panes + matching (hidden) old-style tab buttons, so the page's own tab code shows and hides them
      var b = document.createElement('button'); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', 'false'); b.setAttribute('data-tab', k); tabs.appendChild(b);
      var p = document.createElement('div'); p.setAttribute('data-pane', k); p.hidden = true; p.innerHTML = '<div id="pn-' + k + '"></div>'; v.appendChild(p);
    });
    var bar = document.createElement('div'); bar.innerHTML = '<div class="pn-top" id="pn-top" role="tablist"></div><div id="pn-head"></div><div class="pn-sub" id="pn-sub"></div>';
    tabs.parentNode.insertBefore(bar, tabs.nextSibling);
    bar.addEventListener('click', onClick); $('pn-p-home').parentNode.addEventListener('click', onClick);
    tabs.addEventListener('click', function (e) { if (S.busy) return; var b = e.target.closest('button[data-tab]'); if (b) adopt(b.getAttribute('data-tab')); });   // the page pressed an old tab itself (e.g. opens on Closer)
    var cur = tabs.querySelector('[aria-selected="true"]'); adopt(cur ? cur.getAttribute('data-tab') : 'overview');
    setInterval(function () { if (!$('v-admin').hidden && S.top === 'partners') { if (!S.partner) cards(); else head(); } }, 30000);
  }
  function press(tab) { var b = document.querySelector('#tabs [data-tab="' + tab + '"]'); if (!b) return; S.busy = true; try { b.click(); } finally { S.busy = false; } }
  /* work out where an old tab lives now, and show the bars to match */
  function adopt(tab) {
    var ps = partners(), hit = null;
    if (tab === 'overview' || tab === 'academy') { S.top = tab; S.partner = null; }
    else if (tab === 'p-pipe' || tab === 'pipeline') { S.top = 'pipeline'; S.partner = null; tab = 'p-pipe'; }
    else if (TEAM.some(function (t) { return t[0] === tab; })) { S.top = 'team'; S.partner = null; }
    else if (tab === 'partners' || tab === 'p-home') { S.top = 'partners'; S.partner = null; }
    else if (tab === 'p-finder') { S.top = 'partners'; S.partner = FINDER; }
    else { S.top = 'partners'; if (!S.partner || !kindOf(S.partner).subs.some(function (s) { return s[0] === tab; })) { ps.forEach(function (p) { if (!hit && kindOf(p).subs.some(function (s) { return s[0] === tab; })) hit = p; }); S.partner = hit || S.partner; } }
    S.sub = tab; bars();
  }
  function bars() {
    $('pn-top').innerHTML = TOP.map(function (t) { return '<button type="button" role="tab" data-pntop="' + t[0] + '" class="' + (S.top === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('');
    var subs = S.top === 'team' ? TEAM : (S.top === 'partners' && S.partner ? kindOf(S.partner).subs : []);
    if (S.top === 'partners' && S.partner && (S.partner.soon || S.partner.finder)) subs = [];
    $('pn-sub').innerHTML = subs.map(function (t) { return '<button type="button" data-pnsub="' + t[0] + '" class="' + (S.sub === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('');
    $('pn-sub').hidden = !subs.length; head();
  }
  function go(top, partner, sub) {
    S.top = top; S.partner = partner || null;
    if (top === 'overview' || top === 'academy') sub = top;
    else if (top === 'pipeline') sub = 'p-pipe';
    else if (top === 'team') sub = sub || 'team';
    else if (!S.partner) sub = 'p-home';
    else sub = sub || kindOf(S.partner).subs[0][0];
    S.sub = sub; if (sub === 'myview' && B().previewOffer) B().previewOffer(S.partner && kindOf(S.partner) === KINDS.nuvora ? 'nuvora' : S.partner && kindOf(S.partner) === KINDS.recep ? 'recep' : S.partner && kindOf(S.partner) === KINDS.garrard ? 'garrard' : 'trades');   // show the rep view for THIS partner's offer
    press(sub); bars(); fill();
    if (sub === 'training') { if (B().rerender) B().rerender(); var nt = $('pn-train-note'); if (!nt) { nt = document.createElement('p'); nt.id = 'pn-train-note'; nt.className = 'note'; nt.style.margin = '0 0 12px'; var tp = document.querySelector('[data-pane="training"]'); if (tp) tp.insertBefore(nt, tp.firstChild); } if (nt) { nt.hidden = !(S.partner && kindOf(S.partner) === KINDS.nuvora); nt.innerHTML = 'Reps on Nuvora also get the <b>Nuvora track in the Academy</b> (5 modules, unlocked in order). Add decks, docs or videos for this offer below.'; } }
  }
  function fill() {
    if (S.sub !== 'p-finder' && window.MSPartnerFinder && MSPartnerFinder.close) MSPartnerFinder.close();
    if (S.sub === 'p-finder') { if (canFind()) MSPartnerFinder.mount($('pn-p-finder')); else $('pn-p-finder').innerHTML = '<p class="pn-empty">Only Harvey can see this.</p>'; }
    if (S.sub === 'p-home') cards();
    if (S.sub === 'p-pipe') { if (window.MSPipeline) MSPipeline.mount($('pn-p-pipe')); else $('pn-p-pipe').innerHTML = '<p class="note">The pipeline didn\'t load. Refresh the page.</p>'; }
    if (S.sub === 'p-reps') reps();
    if (S.sub === 'p-recep') { if (window.MSRecep) MSRecep.mountAdmin($('pn-p-recep')); else $('pn-p-recep').innerHTML = '<p class="note">The AI Receptionist screen didn\'t load. Refresh the page.</p>'; }
    if (S.sub === 'p-grleads') { if (window.MSGarrardLeads) MSGarrardLeads.mountAdmin($('pn-p-grleads')); else $('pn-p-grleads').innerHTML = '<p class="note">The leads board didn\'t load. Refresh the page.</p>'; }
    if (S.sub === 'p-grtenders') { if (window.MSGarrard) MSGarrard.mountTenders($('pn-p-grtenders')); }
    if (S.sub === 'p-garrard') { if (window.MSGarrard) MSGarrard.mountAdmin($('pn-p-garrard')); else $('pn-p-garrard').innerHTML = '<p class="note">The Garrard screen didn\'t load. Refresh the page.</p>'; }
    if (S.sub === 'p-soon') $('pn-p-soon').innerHTML = '<p class="pn-empty"><b>' + esc(S.partner.name) + '</b><br>Coming soon. Nothing is set up here yet.</p>';
    if (S.sub === 'p-train') $('pn-p-train').innerHTML = '<div class="panel"><h2>Nuvora training</h2><p class="note" style="margin-top:8px">Reps on Nuvora get the Nuvora track in their Academy: 5 modules (the offer, the call, objections, pain points and the numbers, follow-ups), unlocked in order. Progress per rep is under <b>Academy</b>.</p></div>';
    if (S.sub === 'p-tree') { var on = users().filter(function (u) { return u.status !== 'Left' && onOffer(u, S.partner); });
      try { sessionStorage.setItem('maystone.treeOnly', JSON.stringify({ emails: on.map(function (u) { return String(u.email).toLowerCase(); }), names: on.map(function (u) { return String(u.name).toLowerCase(); }) })); } catch (e) {}
      $('pn-p-tree').innerHTML = '<p class="note" style="margin-bottom:10px">Team tree for <b>' + esc(S.partner.name) + '</b>: only people on this offer (' + on.length + '). The whole team is under Team › Team map.</p><iframe src="/team-map/?embed=1&only=1&t=' + Date.now() + '" title="Team tree" style="width:100%;height:calc(100vh - 230px);min-height:520px;border:1px solid #E1E5EC;border-radius:16px;background:#fff"></iframe>'; }
  }
  function cards() {
    if (!S.nvOn && !S.nvAsked && window.NV_API) { S.nvAsked = true; loadNv(); }   // so the Nuvora card can count who's switched on
    var us = users();
    $('pn-p-home').innerHTML = (canFind() ? '<div class="pn-cards" style="margin-bottom:14px"><button type="button" class="pn-card pn-find" data-pnfinder="1"><h3>Partner finder <span class="pn-st">Only you</span></h3><small>' + esc(FINDER.what) + '. Ranking + pipeline.</small><span class="pn-go">Open →</span></button></div>' : '') +
      '<div class="pn-cards">' + partners().map(function (p, i) {
      var n = us.filter(function (u) { return u.status === 'Active' && onOffer(u, p); }).length;
      return '<button type="button" class="pn-card' + (p.soon ? ' soon' : '') + '" data-pncard="' + i + '"><h3>' + esc(p.name) + '</h3><small>' + esc(p.what || '') + '</small><small>' + (p.soon ? 'Coming soon' : n + ' active rep' + (n === 1 ? '' : 's') + ' · ' + esc(p.status || '')) + '</small><span class="pn-go">' + (p.soon ? 'Not set up yet' : 'Open →') + '</span></button>'; }).join('') + '</div>' +
      '<p class="note pn-money" style="margin-top:16px"><button type="button" class="btn out sm" data-pnedit="1">Add or edit partner details</button></p>';
  }
  function reps() {
    var p = S.partner, list = users().filter(function (u) { return u.status !== 'Left' && onOffer(u, p); }), nv = kindOf(p) === KINDS.nuvora;
    if (kindOf(p) === KINDS.recep && window.MSRecep) { $('pn-p-reps').innerHTML = '<p class="note">Loading…</p>'; return MSRecep.loadAdmin().then(function (r) { if (S.sub !== 'p-reps' || S.partner !== p) return;
      var st = {}; ((r && r.reps) || []).forEach(function (x) { st[String(x.name).toLowerCase()] = x; });
      $('pn-p-reps').innerHTML = '<div class="scroll"><table><thead><tr><th>Name</th><th>Status</th><th class="num">Leads held</th><th class="num">Called today</th><th class="num">Demos booked</th><th class="num">Not interested</th></tr></thead><tbody>' +
        (list.map(function (u) { var x = st[String(u.name).toLowerCase()] || {}; return '<tr><td><b>' + esc(u.name) + '</b></td><td><span class="st ' + esc(u.status) + '">' + esc(u.status) + '</span></td><td class="num">' + (x.leads || 0) + '</td><td class="num"><b>' + (x.today || 0) + '</b></td><td class="num">' + (x.demos || 0) + '</td><td class="num">' + (x.no || 0) + '</td></tr>'; }).join('') || '<tr><td colspan="6" class="empty">No reps on this offer yet. Tick <b>AI Receptionist</b> under Offers on their login (Team).</td></tr>') +
        '</tbody></table></div><p class="note" style="margin-top:10px">Add or change logins under <b>Team</b>.</p>'; }); }
    if (kindOf(p) === KINDS.garrard && window.MSGarrard) { $('pn-p-reps').innerHTML = '<p class="note">Loading…</p>'; return MSGarrard.loadAdmin().then(function (r) { if (S.sub !== 'p-reps' || S.partner !== p) return;
      var st = {}; ((r && r.reps) || []).forEach(function (x) { st[String(x.email || '').toLowerCase()] = x; st[String(x.name).toLowerCase()] = st[String(x.name).toLowerCase()] || x; });
      $('pn-p-reps').innerHTML = '<div class="scroll"><table><thead><tr><th>Name</th><th>Status</th><th class="num">Firms held</th><th class="num">Called today</th><th class="num">Spoke</th><th class="num">Interested</th><th class="num">Not interested</th></tr></thead><tbody>' +
        (list.map(function (u) { var x = st[String(u.email).toLowerCase()] || st[String(u.name).toLowerCase()] || {}; return '<tr><td><b>' + esc(u.name) + '</b></td><td><span class="st ' + esc(u.status) + '">' + esc(u.status) + '</span></td><td class="num">' + (x.firms || 0) + '</td><td class="num"><b>' + (x.today || 0) + '</b></td><td class="num">' + (x.spoke || 0) + '</td><td class="num">' + (x.details || 0) + '</td><td class="num">' + (x.no || 0) + '</td></tr>'; }).join('') || '<tr><td colspan="7" class="empty">No reps on this offer yet. Tick <b>Garrard Construction</b> under Offers on their login (Team).</td></tr>') +
        '</tbody></table></div><p class="note" style="margin-top:10px">Add or change logins under <b>Team</b>.</p>'; }); }
    if (nv) { $('pn-p-reps').innerHTML = '<p class="note">Loading who\'s on Nuvora…</p>'; return nvCall('nvAdmin').then(function (r) { if (S.sub !== 'p-reps' || S.partner !== p) return;
      var on = r.ok ? (r.dialers || []).filter(function (d) { return d.on && !users().some(function (u) { return u.status === 'Left' && (d.email ? String(u.email).toLowerCase() === String(d.email).toLowerCase() : String(u.name).split(' ')[0].toLowerCase() === String(d.name || '').split(' ')[0].toLowerCase()); }); }) : [];
      $('pn-p-reps').innerHTML = r.ok ? '<div class="scroll"><table><thead><tr><th>Rep</th><th>Own US number</th></tr></thead><tbody>' + (on.map(function (d) { return '<tr><td><b>' + esc(d.name) + '</b></td><td>' + (d.number ? 'Yes' : 'Not yet') + '</td></tr>'; }).join('') || '<tr><td colspan="2" class="empty">Nobody is switched on.</td></tr>') + '</tbody></table></div><p class="note" style="margin-top:10px">Switch reps on or off under <b>Dialler &amp; bookings</b>.</p>' : '<p class="note">Couldn\'t load the Nuvora list.</p>'; }); }
    $('pn-p-reps').innerHTML = '<div class="scroll"><table><thead><tr><th>Name</th><th>Role</th><th>Status</th><th class="num">Calls today</th><th class="num">Calls this week</th><th class="num">Previews</th><th class="num">Sales</th></tr></thead><tbody>' +
      (list.map(function (u) { return '<tr><td><b>' + esc(u.name) + '</b></td><td>' + esc(u.role) + '</td><td><span class="st ' + esc(u.status) + '">' + esc(u.status) + '</span></td><td class="num"><b>' + (u.callsToday || 0) + '</b></td><td class="num">' + (u.callsWeek || 0) + '</td><td class="num">' + (u.previews || 0) + '</td><td class="num">' + (u.sales || 0) + '</td></tr>'; }).join('') || '<tr><td colspan="7" class="empty">No reps on this offer yet.</td></tr>') +
      '</tbody></table></div><p class="note" style="margin-top:10px">Add or change logins under <b>Team</b>.</p>';
  }
  function num(label, val, cls) { return '<div class="pn-num' + (cls ? ' ' + cls : '') + '"><small>' + label + '</small><b>' + val + '</b></div>'; }
  function head() {
    var h = $('pn-head'), p = S.partner; if (S.top !== 'partners' || !p) { h.innerHTML = ''; return; }
    if (p.finder) { h.innerHTML = '<p style="margin:0 0 10px"><button type="button" class="pn-back" data-pnback="1">← All partners</button></p>'; return; }
    var o = (B().admin && B().admin()) || {}, k = kindOf(p), us = users().filter(function (u) { return onOffer(u, p); }), nums = '';
    if (k === KINDS.hgm) {
      var sales = (o.sales || []).filter(function (s) { return s.partner === p.name && s.status !== 'Refunded'; });
      var owed = sales.filter(function (s) { return s.status === 'Cleared'; }).reduce(function (n, s) { return n + Number(s.commission || 0); }, 0);
      nums = num('Active reps', us.filter(function (u) { return u.status === 'Active'; }).length) + num('Calls today', us.reduce(function (n, u) { return n + (u.callsToday || 0); }, 0)) + num('Calls this week', us.reduce(function (n, u) { return n + (u.callsWeek || 0); }, 0)) +
        num('Previews booked', us.reduce(function (n, u) { return n + (u.previews || 0); }, 0)) + num('Sales', sales.length) + num('Owed to reps', money(owed), 'pn-money');
    } else if (k === KINDS.nuvora) {
      var v = S.nv; nums = v ? num('Reps switched on', v.on) + num('Dials today', v.dials) + num('Calls booked', v.booked) + num('Held', v.held) + num('Closed', v.closed) + (v.owed == null ? '' : num('Nuvora owes (to date)', money(v.owed), 'pn-money')) : '<p class="note">Loading Nuvora numbers…</p>';
      if (!v || Date.now() - S.nvAt > 60000) loadNv();
    } else if (k === KINDS.recep && window.MSRecep) {
      var rn = MSRecep.nums(); nums = rn ? num('Reps on it', us.filter(function (u) { return u.status === 'Active'; }).length) + num('On the list', rn.list) + num('Called today', rn.calledToday) + num('Demos booked', rn.demos) + num('Not interested', rn.notInterested) : '<p class="note">Loading numbers…</p>';
      if (!rn && !S.rcAsked) { S.rcAsked = true; MSRecep.loadAdmin().then(function () { S.rcAsked = false; if (S.partner && kindOf(S.partner) === KINDS.recep && MSRecep.nums()) head(); }); }
    }
    else if (k === KINDS.garrard && window.MSGarrard) {
      var g = MSGarrard.nums(); nums = g ? num('Reps on it', us.filter(function (u) { return u.status === 'Active'; }).length) + num('Firms', (g.firms || []).length) + num('Interested', (g.stages['Send details'] || 0) + (g.stages['Details sent'] || 0) + (g.stages['On their list'] || 0)) + num('Jobs open', g.money.open) + num('Won', g.stages['Won'] || 0) + num('Maystone 10%', money(g.money.cut), 'pn-money') : '<p class="note">Loading numbers…</p>';
      if (!g && !S.grAsked) { S.grAsked = true; MSGarrard.loadAdmin().then(function () { S.grAsked = false; if (S.partner && kindOf(S.partner) === KINDS.garrard && MSGarrard.nums()) head(); }); }
    }
    var terms = p.soon ? '' : '<div class="pn-terms"><div><b>Rep pay</b>' + esc(p.repPay || (k === KINDS.hgm && p.commission ? money(p.commission) + ' per sale' : 'Not recorded yet')) + '</div><div><b>Maystone gets</b>' + esc(p.maystone || 'Not recorded yet') + '</div><div><b>Status</b>' + esc(p.status || '–') + (p.started ? ' · since ' + esc(p.started) : '') + '</div><div><b>Agreement signed</b>' + esc(p.signed || 'Not recorded yet') + '</div></div>';
    h.innerHTML = '<div class="pn-head"><button type="button" class="pn-back" data-pnback="1">← All partners</button><h2>' + esc(p.name) + (p.status ? '<span class="pn-st ' + esc(p.status) + '">' + esc(p.status) + '</span>' : '') + '</h2>' + (p.what ? '<small style="color:var(--muted)">' + esc(p.what) + '</small>' : '') + (nums ? '<div class="pn-nums">' + nums + '</div>' : '') + terms + '</div>';
  }
  function loadNv() {
    S.nvAt = Date.now();
    Promise.all([nvCall('nvAdmin'), nvCall('nvLive'), nvCall('nvAllBookings'), isHarvey() ? nvCall('nvpStatement', { asPartner: true }) : Promise.resolve({ ok: false })]).then(function (r) {
      var bk = r[2].ok ? (r[2].bookings || []).filter(function (b) { return !/^TEST/.test(b.id) && b.result !== 'Cancelled' && b.result !== 'Rescheduled'; }) : [];
      if (r[0].ok) { S.nvOn = {}; var leftE = {}; users().forEach(function (u) { if (u.status === 'Left') leftE[String(u.email).toLowerCase()] = 1; }); (r[0].dialers || []).forEach(function (d) { if (d.on && d.email && !leftE[String(d.email).toLowerCase()]) S.nvOn[String(d.email).toLowerCase()] = true; }); }
      var leftOf = function (dd) { return users().some(function (u) { return u.status === 'Left' && (dd.email ? String(u.email).toLowerCase() === String(dd.email).toLowerCase() : String(u.name).split(' ')[0].toLowerCase() === String(dd.name || '').split(' ')[0].toLowerCase()); }); };
      S.nv = { on: r[0].ok ? (r[0].dialers || []).filter(function (dd) { return dd.on && !leftOf(dd); }).length : '–', dials: r[1].ok ? (r[1].reps || []).reduce(function (n, x) { return n + (x.dials || 0); }, 0) : '–', booked: bk.length,
        held: bk.filter(function (b) { return b.result === 'Held' || b.result === 'Closed'; }).length, closed: bk.filter(function (b) { return b.result === 'Closed'; }).length,
        owed: r[3].ok ? (r[3].weeks || []).reduce(function (n, w) { return n + (w.fee || 0); }, 0) + (r[3].months || []).reduce(function (n, m) { return n + (m.cut || 0); }, 0) : null };
      if (S.partner && kindOf(S.partner) === KINDS.nuvora) head();
      if (S.top === 'partners' && !S.partner) cards();
    });
  }
  function onClick(e) {
    var t = e.target.closest('[data-pntop]'); if (t) return go(t.getAttribute('data-pntop'));
    var s = e.target.closest('[data-pnsub]'); if (s) return go(S.top, S.partner, s.getAttribute('data-pnsub'));
    var c = e.target.closest('[data-pncard]'); if (c) return go('partners', partners()[Number(c.getAttribute('data-pncard'))]);
    if (e.target.closest('[data-pnfinder]')) return canFind() ? go('partners', FINDER, 'p-finder') : null;
    if (e.target.closest('[data-pnback]')) return go('partners');
    if (e.target.closest('[data-pnedit]')) { S.sub = 'partners'; press('partners'); bars(); }
  }
  function start() { var v = $('v-admin'); if (!v) return; var t = setInterval(function () { if (!v.hidden && B().admin && B().admin()) { clearInterval(t); build(); } }, 300); }
  window.MSPartnersNav = { go: go, state: function () { return S; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
