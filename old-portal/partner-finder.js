/* Maystone portal – Partner finder (18 Dec 2026). Admin › Partners, HARVEY ONLY (hidden from Fin, Kameron, managers, reps;
 * the backend refuses everyone else too). Harvey's partner tier list moved in from the Claude page.
 * Ranking: S / A / B / C / Binned cards on the left, businesses as small tiles on the right; hover = summary, click = side panel
 * with the score breakdown, first message, contact button (Instagram DM / email / listing, also copies the message) and
 * "Mark as messaged". Pipeline: To message → Messaged → Replied → Call booked → Trial → Partner → Dead, drag to move, with a
 * "Chase today" strip for anyone messaged 3+ days ago with no reply. Data: backend pfList / pfSave (PartnerFinder.gs),
 * table partner_opps. Nothing here sends anything: the contact button only opens the page on Harvey's own device.
 * Mounted by partners-nav.js. */
(function () {
  var B = function () { return window.MSBridge || {}; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var TIERS = [['S', 'Message now', '75+'], ['A', 'This week', '60–74'], ['B', 'Maybe', '45–59'], ['C', 'Weak', 'under 45'], ['Binned', 'Binned', 'failed the check']];
  var ST = ['New', 'Sent', 'Replied', 'Call booked', 'Trial', 'Partner', 'Dead'];
  var LAB = { New: 'To message', Sent: 'Messaged', Replied: 'Replied', 'Call booked': 'Call booked', Trial: 'Trial', Partner: 'Partner', Dead: 'Dead' };
  var DEAD = ['No reply', 'Not interested', 'Bad fit', 'Too small', 'Wants in-house', 'Pricing', 'Other'];
  var FACT = [['warm', 'Lead warmth', 30], ['money', 'Money per call', 20], ['proof', 'Proof it sells', 15], ['hiring', 'Hiring now', 10], ['reach', 'Reach the owner', 10], ['pays', 'Pays reliably', 10], ['uk', 'UK fit', 5]];
  var DOT = { Sent: 'b', Replied: 'g', 'Call booked': 'g', Trial: 'g', Partner: 'o', Dead: 'd' };
  var S = { el: null, rows: null, err: '', loading: false, page: 'rank', view: 'S', open: null, F: { q: '', niche: '', st: '' }, drag: null, bound: false };

  var st = function (r) { return r.status || 'New'; };
  var short = function (s) { return String(s || '').replace(/\s*\(.*?\)\s*/g, ' ').trim(); };
  var safe = function (u) { return /^https:\/\//.test(u || '') ? u : ''; };
  var today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  var days = function (r) { var t = Date.parse(r.lastContact || r.found || ''); return isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 864e5)); };
  var chase = function (r) { return st(r) === 'Sent' && days(r) >= 3; };   // messaged 3+ days ago, no reply yet
  var byScore = function (a, b) { return (b.score || 0) - (a.score || 0); };
  var vis = function (r) { var F = S.F; return (!F.q || [r.name, r.niche, r.what, r.handle].join(' ').toLowerCase().indexOf(F.q) !== -1) && (!F.niche || r.niche === F.niche) && (!F.st || st(r) === F.st); };
  var tcls = function (t) { return 't' + String(t || '').toLowerCase(); };
  function contactOf(r) {
    var h = String(r.handle || '').trim();
    if (/^@[\w.]+$/.test(h)) return { url: 'https://ig.me/m/' + h.slice(1), label: 'Message ' + h + ' on Instagram' };
    if (r.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)) return { url: 'mailto:' + r.email + '?body=' + encodeURIComponent(r.first || ''), label: 'Email ' + r.email };
    var u = safe(r.contactUrl) || safe(((r.sources || []).filter(function (x) { return safe(x && x.url); })[0] || {}).url);
    if (u) { var host = ''; try { host = new URL(u).hostname.replace(/^www\./, ''); } catch (e) {} return { url: u, label: 'Contact them on ' + (host || 'their page') }; }
    return null;
  }

  var CSS = '.pf{--pbg:#08111f;--p1:rgba(255,255,255,.05);--p2:rgba(255,255,255,.09);--ln:rgba(255,255,255,.1);--ink:#e8eef7;--mu:#8fa0b7;--or:#ff6a2b;position:relative;background:radial-gradient(60% 40% at 85% -5%,rgba(255,106,43,.16),transparent 60%),var(--pbg);color:var(--ink);border-radius:22px;padding:18px;font:14px/1.5 var(--body,Inter,system-ui,sans-serif)}' +
    '.pf *{box-sizing:border-box;min-width:0}.pf h1{font:700 28px/1.05 var(--head,"Space Grotesk",sans-serif);margin:0;color:#fff}.pf h2{font:700 17px var(--head,"Space Grotesk",sans-serif);margin:0;color:#fff}.pf .mu{color:var(--mu)}' +
    '.pf button{font:600 13px var(--body,Inter,sans-serif);color:var(--ink);background:var(--p2);border:1px solid var(--ln);border-radius:999px;padding:7px 14px;cursor:pointer;min-height:36px}.pf button:hover{border-color:rgba(255,255,255,.28)}.pf :focus-visible{outline:2px solid var(--or);outline-offset:2px}' +
    '.pf .eb{font:600 11px var(--body);letter-spacing:1.6px;color:var(--or);text-transform:uppercase;margin-bottom:4px}' +
    '.pf .hd{display:flex;gap:16px;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;margin-bottom:14px}' +
    '.pf .stats{display:flex;flex-wrap:wrap;background:var(--p1);border:1px solid var(--ln);border-radius:16px;overflow:hidden}.pf .stats div{padding:7px 15px;border-left:1px solid var(--ln);font-size:11.5px;color:var(--mu)}.pf .stats div:first-child{border-left:0}.pf .stats b{display:block;font:700 18px/1.25 var(--head,"Space Grotesk");color:#fff}.pf .stats .hot b{color:var(--or)}' +
    '.pf .bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.pf .bar .pg.on{background:var(--or);border-color:var(--or);color:#fff}.pf .bar input,.pf .bar select{height:36px;border-radius:999px;border:1px solid var(--ln);background:var(--p1);color:var(--ink);font:14px var(--body);padding:0 14px;margin:0}.pf .bar input{width:210px;flex:none}.pf .bar select{width:auto;max-width:220px;flex:none}.pf .bar select option{color:#000}.pf .bar .key{font-size:12px;color:var(--mu);margin-left:auto}' +
    '.pf .rk{display:grid;grid-template-columns:210px minmax(0,1fr);gap:14px;align-items:start}' +
    '.pf .tcs{display:grid;gap:6px;position:sticky;top:12px}.pf .tc{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:14px;text-align:left;background:var(--p1);min-height:52px}' +
    '.pf .tc .L{flex:none;width:32px;height:32px;border-radius:9px;display:grid;place-items:center;font:700 17px var(--head,"Space Grotesk");background:var(--p2);color:#c9d5e3}' +
    '.pf .ks .L{color:var(--or);background:rgba(255,106,43,.15)}.pf .ka .L{color:#f5b94a;background:rgba(245,185,74,.13)}.pf .kb .L{color:#7fb0ff;background:rgba(127,176,255,.13)}' +
    '.pf .tc .tx b{display:block;font:600 13px var(--body);white-space:nowrap}.pf .tc .tx small{display:block;font-size:11px;color:var(--mu);font-weight:500}.pf .tc .nb{margin-left:auto;text-align:right}.pf .tc .nb b{display:block;font:700 16px var(--head,"Space Grotesk")}.pf .tc .nb small{display:block;font-size:10.5px;color:var(--mu);font-weight:500;white-space:nowrap}' +
    '.pf .tc.on{background:var(--or);border-color:var(--or);color:#fff}.pf .tc.on .L{background:rgba(255,255,255,.2);color:#fff}.pf .tc.on small{color:rgba(255,255,255,.85)}' +
    '.pf .tp{background:var(--p1);border:1px solid var(--ln);border-radius:20px;padding:16px}.pf .tph{display:flex;align-items:baseline;gap:10px;margin:0 2px 12px;flex-wrap:wrap}.pf .tph small{color:var(--mu);font-size:12px}' +
    '.pf .tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:6px}' +
    '.pf .tl{display:flex;align-items:center;gap:8px;height:36px;padding:0 6px 0 12px;background:rgba(255,255,255,.06);border-radius:999px;text-align:left;min-height:36px}.pf .tl:hover{border-color:var(--or)}' +
    '.pf .tl .mn{flex:1;font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pf .tl .ms{font:700 11.5px var(--head,"Space Grotesk");border-radius:999px;padding:2px 8px;background:rgba(255,255,255,.08);color:#c9d5e3}' +
    '.pf .vS .ms{background:rgba(255,106,43,.2);color:#ffa27a}.pf .vA .ms{background:rgba(245,185,74,.16);color:#f5c977}.pf .vB .ms{background:rgba(127,176,255,.15);color:#a6c8ff}.pf .vC .tl,.pf .vBinned .tl{color:var(--mu)}.pf .tl.dd{opacity:.45}' +
    '.pf .sd{width:8px;height:8px;border-radius:50%;flex:none;background:#5f7390}.pf .sd.b{background:#5aa9ff}.pf .sd.g{background:#3fd08f}.pf .sd.o{background:var(--or)}' +
    '.pf .empty{color:var(--mu);padding:14px 2px}' +
    '.pf .chase{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--p1);border:1px solid rgba(255,106,43,.35);border-radius:16px;padding:10px 14px;margin-bottom:10px}.pf .chase h2{font-size:15px}.pf .chase .cq{display:flex;flex-wrap:wrap;gap:6px}.pf .chase .cq button{border-color:rgba(255,106,43,.5);padding:4px 5px 4px 12px;min-height:32px;display:flex;gap:8px;align-items:center}.pf .chase em{font:700 12px var(--head,"Space Grotesk");font-style:normal;color:#fff;background:var(--or);border-radius:999px;padding:2px 8px}' +
    '.pf .pipe{display:grid;grid-template-columns:repeat(7,minmax(130px,1fr));gap:8px;overflow-x:auto;padding-bottom:4px}' +
    '.pf .col{background:rgba(255,255,255,.025);border:1px solid var(--ln);border-radius:16px;padding:8px;min-height:380px;display:flex;flex-direction:column;gap:6px}.pf .col.over{border-color:var(--or);background:rgba(255,106,43,.06)}.pf .col.dead{opacity:.6}' +
    '.pf .ch{display:flex;justify-content:space-between;align-items:baseline;padding:2px 4px 6px;font:600 12px var(--body);color:#c9d5e3}.pf .ch b{font:700 18px var(--head,"Space Grotesk");color:#fff}' +
    '.pf .pc{border:1px solid var(--ln);color:var(--ink);user-select:none;display:grid;grid-template-columns:auto minmax(0,1fr);gap:1px 8px;align-items:center;text-align:left;background:rgba(255,255,255,.07);border-radius:12px;padding:8px 9px;cursor:grab;min-height:0}' +
    '.pf .pc b{font-weight:600;font-size:12.5px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.pf .pc small{grid-column:2;color:var(--mu);font-size:11px;font-weight:500}.pf .pc.late{border-color:rgba(255,106,43,.65)}.pf .pc.late small{color:#ffa27a}' +
    '.pf .tg{grid-row:span 2;font:700 11px var(--head,"Space Grotesk");width:24px;height:24px;border-radius:7px;display:grid;place-items:center;background:var(--p2);color:#c9d5e3}.pf .tg.ts{background:var(--or);color:#fff}.pf .tg.ta{background:#f5b94a;color:#2a1a04}.pf .tg.tb{background:rgba(127,176,255,.22);color:#a6c8ff}.pf .tg.tbinned{font-size:9px}' +
    '.pf .more{font-size:11px;color:#5f7390;text-align:center;padding:4px}' +
    '#pf-tip{position:fixed;pointer-events:none;display:none;z-index:9000;width:290px;background:#132540;color:#e8eef7;border:1px solid #2c4766;border-radius:14px;padding:12px 14px;box-shadow:0 14px 34px rgba(0,0,0,.45);font:13px/1.45 var(--body,Inter,sans-serif)}#pf-tip b{font:700 15px var(--head,"Space Grotesk")}#pf-tip .m{color:#8fa0b7;font-size:12px}#pf-tip p{margin:6px 0 0;color:#c9d5e3}#pf-tip .k{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}#pf-tip .k span{font-size:11px;background:#0f1d30;border:1px solid #1f334b;border-radius:999px;padding:2px 9px;color:#c9d5e3}' +
    '#pf-dr{position:fixed;top:0;right:0;width:min(460px,100vw);height:100vh;overflow:auto;background:#0a1626;color:#e8eef7;border-left:1px solid #1f334b;box-shadow:-20px 0 50px rgba(0,0,0,.4);transform:translateX(104%);transition:transform .22s;z-index:9001;font:14px/1.5 var(--body,Inter,sans-serif)}#pf-dr.open{transform:none}@media (prefers-reduced-motion:reduce){#pf-dr{transition:none}}' +
    '#pf-dr *{box-sizing:border-box}#pf-dr button{font:600 13px var(--body,Inter,sans-serif);color:#c9d5e3;background:#0f1d30;border:1px solid #1f334b;border-radius:999px;padding:6px 14px;cursor:pointer;min-height:36px}#pf-dr button:hover{border-color:#2c4766}#pf-dr button[aria-pressed=true]{background:#ff6a2b;border-color:#ff6a2b;color:#fff}' +
    '#pf-dr .dh{padding:20px 22px;border-bottom:1px solid #1f334b}#pf-dr .x{float:right}#pf-dr h3{font:700 22px/1.2 var(--head,"Space Grotesk");margin:0;color:#fff}#pf-dr .ln{color:#8fa0b7;font-size:13px}' +
    '#pf-dr .big{display:flex;align-items:baseline;gap:8px;margin-top:10px}#pf-dr .big b{font:700 36px/1 var(--head,"Space Grotesk")}#pf-dr .big span{color:#8fa0b7}#pf-dr .big .t{font:700 12px var(--head,"Space Grotesk");border-radius:999px;padding:4px 10px;background:#142740;color:#e8eef7}#pf-dr.dr-s .big b{color:#ff6a2b}#pf-dr.dr-s .big .t{background:#ff6a2b;color:#fff}' +
    '#pf-dr .db{padding:16px 22px;border-bottom:1px solid #1f334b}#pf-dr h4{margin:0 0 10px;font:600 11px var(--body);color:#ff6a2b;text-transform:uppercase;letter-spacing:1.5px}' +
    '#pf-dr .facts{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px}#pf-dr .facts small{display:block;color:#8fa0b7;font-size:12px}#pf-dr .facts div{font-weight:600;overflow-wrap:anywhere}' +
    '#pf-dr .fx{display:grid;grid-template-columns:120px minmax(0,1fr) 40px;gap:10px;align-items:center;margin:7px 0}#pf-dr .fx span{color:#c9d5e3}#pf-dr .fx em{font-style:normal;text-align:right;color:#8fa0b7;font-size:12px}#pf-dr .fb{height:7px;background:#142740;border-radius:999px;overflow:hidden}#pf-dr .fb i{display:block;height:100%;background:#ff6a2b;border-radius:999px}' +
    '#pf-dr .why{margin:8px 0 0;padding-left:18px;color:#c9d5e3}#pf-dr .why li{padding:2px 0}#pf-dr .msg{background:#0f1d30;border:1px solid #1f334b;border-radius:14px;padding:13px 15px;white-space:pre-wrap}' +
    '#pf-dr .btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}#pf-dr .pri{background:#ff6a2b!important;border-color:#ff6a2b!important;color:#fff!important}' +
    '#pf-dr .cta{display:grid;gap:8px}#pf-dr .go{display:flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:8px 16px;border-radius:999px;background:#ff6a2b;color:#fff;font:700 15px var(--body);text-decoration:none;text-align:center;overflow-wrap:anywhere}#pf-dr .go:hover{filter:brightness(1.08)}#pf-dr .mk:hover{border-color:#3fd08f;color:#3fd08f}#pf-dr .cta small{color:#8fa0b7;font-size:12px;text-align:center}' +
    '#pf-dr .src a{color:#e8eef7;font-weight:600}#pf-dr .src div{padding:3px 0;color:#c9d5e3;overflow-wrap:anywhere}#pf-dr .src span{color:#8fa0b7}' +
    '#pf-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#ff6a2b;color:#fff;border-radius:999px;padding:9px 18px;font:600 14px var(--body,Inter,sans-serif);display:none;z-index:9002}' +
    '@media(max-width:900px){.pf{padding:14px}.pf .rk{grid-template-columns:1fr}.pf .tcs{position:static;grid-template-columns:repeat(2,1fr)}.pf .bar input{width:100%;flex:1 1 100%}.pf .bar select{flex:1 1 40%;max-width:none}.pf .bar .key{margin-left:0}}';

  function toast(t) { var e = document.getElementById('pf-toast'); if (!e) return; e.textContent = t; e.style.display = 'block'; clearTimeout(e._t); e._t = setTimeout(function () { e.style.display = 'none'; }, 1800); }

  function mount(el) {
    S.el = el;
    if (!document.getElementById('pf-css')) { var c = document.createElement('style'); c.id = 'pf-css'; c.textContent = CSS; document.head.appendChild(c); }
    ['pf-tip', 'pf-dr', 'pf-toast'].forEach(function (id) { if (!document.getElementById(id)) { var d = document.createElement(id === 'pf-dr' ? 'aside' : 'div'); d.id = id; if (id === 'pf-dr') d.setAttribute('aria-label', 'Business details'); if (id === 'pf-tip') d.setAttribute('role', 'tooltip'); if (id === 'pf-toast') d.setAttribute('role', 'status'); document.body.appendChild(d); } });
    bind(); render(); load();
  }

  function load() {
    if (S.loading) return; S.loading = true;
    var call = B().api ? B().api('pfList', {}) : Promise.resolve({ ok: false, error: 'Not ready.' });
    call.then(function (r) {
      S.loading = false;
      if (r && r.ok) { S.rows = r.opps || []; S.runs = r.runs || []; S.err = ''; }
      else S.err = r && /unknown action/i.test(r.error || '') ? 'The partner finder backend isn\'t switched on yet.' : (r && r.error) || 'Couldn\'t load the partner finder.';
      render(); if (S.open) openP(S.open);
    });
  }

  function stats() {
    var live = S.rows.filter(function (r) { return r.tier !== 'Binned'; }), wk = Date.now() - 7 * 864e5;
    var sent = live.filter(function (r) { return st(r) !== 'New'; }).length, rep = live.filter(function (r) { return ['Replied', 'Call booked', 'Trial', 'Partner'].indexOf(st(r)) !== -1; }).length;
    var k = [['S to message', live.filter(function (r) { return r.tier === 'S' && st(r) === 'New'; }).length, 'hot'], ['Found this week', live.filter(function (r) { return Date.parse(r.found || 0) >= wk; }).length],
      ['Messaged', sent], ['Reply rate', sent ? Math.round(rep / sent * 100) + '%' : '–'], ['Calls booked', live.filter(function (r) { return ['Call booked', 'Trial', 'Partner'].indexOf(st(r)) !== -1; }).length], ['Partners', live.filter(function (r) { return st(r) === 'Partner'; }).length]];
    return '<div class="stats">' + k.map(function (x) { return '<div class="' + (x[2] || '') + '"><b>' + esc(x[1]) + '</b>' + x[0] + '</div>'; }).join('') + '</div>';
  }

  function render() {
    var el = S.el; if (!el) return;
    if (!S.rows) { el.innerHTML = '<div class="pf"><div class="empty">' + (S.err ? esc(S.err) + ' <button data-pf="reload">Try again</button>' : 'Loading the partner finder…') + '</div></div>'; return; }
    var niches = S.rows.map(function (r) { return r.niche; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort();
    var F = S.F, last = (S.runs || [])[0];
    el.innerHTML = '<div class="pf"><div class="hd"><div><div class="eb">Partners · only you can see this</div><h1>' + (S.page === 'pipe' ? 'Partner pipeline' : 'Partner finder') + '</h1></div>' + stats() + '</div>' +
      '<div class="bar"><button class="pg' + (S.page === 'rank' ? ' on' : '') + '" data-pf="page" data-v="rank" aria-pressed="' + (S.page === 'rank') + '">Ranking</button><button class="pg' + (S.page === 'pipe' ? ' on' : '') + '" data-pf="page" data-v="pipe" aria-pressed="' + (S.page === 'pipe') + '">Pipeline</button>' +
      '<input type="search" id="pf-q" placeholder="Search" aria-label="Search" value="' + esc(F.q) + '"><select id="pf-niche" aria-label="Niche"><option value="">All niches</option>' + niches.map(function (n) { return '<option' + (F.niche === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>' +
      '<select id="pf-st" aria-label="Status"><option value="">Any status</option>' + ST.map(function (s) { return '<option value="' + s + '"' + (F.st === s ? ' selected' : '') + '>' + LAB[s] + '</option>'; }).join('') + '</select>' +
      '<span class="key">S 75+ · A 60–74 · B 45–59 · C under 45 · ' + (last ? 'last search ' + esc(String(last.day)) : 'searched every morning 06:33') + '</span></div>' +
      '<div id="pf-main">' + (S.page === 'pipe' ? pipeHtml() : rankHtml()) + '</div></div>';
  }

  function rankHtml() {
    var base = S.rows.filter(vis);
    var cards = TIERS.map(function (t) { var n = base.filter(function (x) { return x.tier === t[0]; }).length, nn = base.filter(function (x) { return x.tier === t[0] && st(x) === 'New'; }).length;
      return '<button class="tc k' + t[0].toLowerCase() + (S.view === t[0] ? ' on' : '') + '" data-pf="tier" data-v="' + t[0] + '" aria-pressed="' + (S.view === t[0]) + '"><span class="L">' + (t[0] === 'Binned' ? '✕' : t[0]) + '</span><span class="tx"><b>' + t[1] + '</b><small>' + t[2] + '</small></span><span class="nb"><b>' + n + '</b><small>' + (t[0] === 'Binned' || !nn ? '' : nn + ' new') + '</small></span></button>'; }).join('');
    var v = base.filter(function (r) { return r.tier === S.view; }).sort(byScore), lab = {}; TIERS.forEach(function (t) { lab[t[0]] = t[1]; });
    var tile = function (r) { return '<button class="tl' + (st(r) === 'Dead' ? ' dd' : '') + '" data-id="' + esc(r.id) + '">' + (st(r) !== 'New' ? '<span class="sd ' + (DOT[st(r)] || '') + '" title="' + esc(LAB[st(r)]) + '"></span>' : '') + '<span class="mn">' + esc(short(r.name)) + '</span><span class="ms">' + esc(r.score == null ? '' : r.score) + '</span></button>'; };
    return '<div class="rk"><div class="tcs">' + cards + '</div><div class="tp v' + S.view + '"><div class="tph"><h2>' + (S.view === 'Binned' ? 'Binned' : S.view + ' tier · ' + lab[S.view]) + '</h2><small>' + v.length + (v.length === 1 ? ' business' : ' businesses') + ' · hover for details, click to open</small></div>' +
      (v.length ? '<div class="tiles">' + v.map(tile).join('') + '</div>' : '<div class="empty">Nothing in this tier yet. The morning search adds new ones every day.</div>') + '</div></div>';
  }

  function pipeHtml() {
    var v = S.rows.filter(function (r) { return vis(r) && r.tier !== 'Binned'; });
    var q = v.filter(chase).sort(function (a, b) { return days(b) - days(a); });
    var strip = '<div class="chase"><h2>Chase today <span class="mu" style="font-weight:500">' + (q.length || '') + '</span></h2><span class="mu" style="font-size:12px">Messaged 3+ days ago, no reply · oldest first</span><div class="cq">' +
      (q.map(function (r) { return '<button data-id="' + esc(r.id) + '"><span>' + esc(short(r.name)) + '</span><em>' + days(r) + 'd</em></button>'; }).join('') || '<span class="mu">Nobody to chase. Nice.</span>') + '</div></div>';
    var card = function (r) { var late = chase(r); return '<div class="pc' + (late ? ' late' : '') + '" draggable="true" role="button" tabindex="0" aria-label="' + esc(r.name) + ', ' + esc(LAB[st(r)]) + '" data-id="' + esc(r.id) + '"><span class="tg ' + tcls(r.tier) + '">' + esc(r.tier || '') + '</span><b>' + esc(short(r.name)) + '</b><small>' + (st(r) === 'New' ? esc(r.niche || '') : days(r) + 'd' + (late ? ' · chase' : '')) + '</small></div>'; };
    return strip + '<div class="pipe">' + ST.map(function (s) {
      var all = v.filter(function (r) { return st(r) === s; }).sort(byScore), g = all, more = '';
      if (s === 'New') { g = all.filter(function (r) { return r.tier === 'S' || r.tier === 'A'; }); if (all.length > g.length) more = '<div class="more">+' + (all.length - g.length) + ' in B and C (Ranking)</div>'; }
      return '<div class="col' + (s === 'Dead' ? ' dead' : '') + '" data-st="' + s + '"><div class="ch"><span>' + LAB[s] + '</span><b>' + all.length + '</b></div>' + g.map(card).join('') + more + '</div>'; }).join('') + '</div>';
  }

  function tip(r, x, y) {
    var t = document.getElementById('pf-tip');
    t.innerHTML = '<b>' + esc(r.name) + '</b><div class="m">' + esc(r.tier) + ' tier · ' + esc(r.score == null ? '?' : r.score) + '/100' + (r.role ? ' · ' + esc(r.role) + ' role' : '') + (st(r) !== 'New' ? ' · ' + esc(LAB[st(r)]) : '') + '</div><p>' + esc(r.what || '') + '</p><div class="k">' + [r.commission, r.ticket, r.country].filter(Boolean).map(function (v) { return '<span>' + esc(v) + '</span>'; }).join('') + '</div>';
    t.style.display = 'block'; var w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(8, Math.min(x + 16, innerWidth - w - 8)) + 'px'; t.style.top = Math.max(8, Math.min(y + 16, innerHeight - h - 8)) + 'px';
  }

  function openP(id) {
    var r = (S.rows || []).filter(function (x) { return x.id === id; })[0], dr = document.getElementById('pf-dr'); if (!r || !dr) return; S.open = id;
    var pts = r.pts || {}, c = contactOf(r);
    var facts = [['Pay', r.commission], ['Ticket', r.ticket], ['Role', r.role], ['Hours', r.country], ['Niche', r.niche], ['Contact', r.handle || r.email], ['Est. for us', r.estMonth], ['Found', r.found], ['Last contact', r.lastContact]].filter(function (x) { return x[1]; });
    var src = (r.sources || []).map(function (s) { var u = safe(s && s.url); return '<div>' + (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(s.site || u) + '</a>' : esc(s && s.site)) + (s && s.date ? ' <span>· ' + esc(s.date) + '</span>' : '') + '</div>'; }).join('');
    var list = function (h, a) { return (a || []).length ? '<div class="db"><h4>' + h + '</h4><ul class="why">' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : ''; };
    dr.className = r.tier === 'S' ? 'open dr-s' : 'open';
    dr.innerHTML = '<div class="dh"><button class="x" data-pfd="close">Close</button><h3>' + esc(r.name) + '</h3><div class="ln">' + esc(r.niche || '') + '</div><div class="big"><b>' + esc(r.score == null ? '–' : r.score) + '</b><span>/ 100</span><span class="t">' + esc(r.tier) + ' tier' + (r.tierByHand ? ' · set by you' : '') + '</span></div></div>' +
      '<div class="db"><div>' + esc(r.what || '') + '</div>' + (facts.length ? '<div class="facts" style="margin-top:14px">' + facts.map(function (f) { return '<div><small>' + f[0] + '</small>' + esc(f[1]) + '</div>'; }).join('') + '</div>' : '') + '</div>' +
      (r.pts ? '<div class="db"><h4>Score breakdown</h4>' + FACT.map(function (f) { var v = pts[f[0]] || 0; return '<div class="fx"><span>' + f[1] + '</span><div class="fb"><i style="width:' + Math.min(100, v / f[2] * 100) + '%"></i></div><em>' + v + '/' + f[2] + '</em></div>'; }).join('') + ((r.reasons || []).length ? '<ul class="why">' + r.reasons.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '</div>' : list('Why', r.reasons)) +
      (c ? '<div class="db cta"><a class="go" data-pfd="go" href="' + esc(c.url) + '" target="_blank" rel="noopener">' + esc(c.label) + ' ↗</a>' + (st(r) === 'New' ? '<button class="mk" data-pfd="sent">Mark as messaged</button>' : '') + '<small>' + (r.first ? 'Opens it and copies your first message, so you can paste and send.' : 'Opens the right page in a new tab.') + '</small></div>' : (st(r) === 'New' ? '<div class="db cta"><button class="mk" data-pfd="sent">Mark as messaged</button><small>No contact found yet. The morning search fills it in when it finds one.</small></div>' : '')) +
      (r.first ? '<div class="db"><h4>First message</h4><div class="msg">' + esc(r.first) + '</div><div class="btns"><button class="pri" data-pfd="copy">Copy message</button></div></div>' : '') +
      '<div class="db"><h4>Status</h4><div class="btns">' + ST.map(function (s) { return '<button data-pfd="st" data-v="' + s + '" aria-pressed="' + (st(r) === s) + '">' + LAB[s] + '</button>'; }).join('') + '</div>' +
      (st(r) === 'Dead' ? '<h4 style="margin-top:14px">Why it died</h4><div class="btns">' + DEAD.map(function (s) { return '<button data-pfd="dead" data-v="' + s + '" aria-pressed="' + (r.deadReason === s) + '">' + s + '</button>'; }).join('') + '</div>' : '') +
      '<h4 style="margin-top:14px">Tier</h4><div class="btns">' + TIERS.map(function (t) { return '<button data-pfd="tier" data-v="' + t[0] + '" aria-pressed="' + (r.tier === t[0]) + '">' + t[0] + '</button>'; }).join('') + '</div></div>' +
      list('To check before signing', r.check) + (r.binReason ? '<div class="db"><h4>Binned because</h4><div>' + esc(r.binReason) + '</div></div>' : '') + list('Signals', r.signals) +
      (src ? '<div class="db src"><h4>Where we found them</h4>' + src + '</div>' : '');
  }
  function closeP() { var d = document.getElementById('pf-dr'); if (d) d.className = ''; S.open = null; }

  function copy(t, ok) { try { navigator.clipboard.writeText(t).then(function () { toast(ok); }, function () { toast('Copy blocked: select the text'); }); } catch (e) { toast('Copy blocked: select the text'); } }

  function save(id, patch) {
    var r = (S.rows || []).filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var before = JSON.parse(JSON.stringify(r));
    Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
    if (patch.status && patch.status !== 'New' && patch.status !== 'Dead') r.lastContact = today();
    if (patch.status && patch.status !== 'Dead') r.deadReason = null;
    if (patch.tier) r.tierByHand = true;
    render(); if (S.open === id) openP(id);
    if (!B().api) { toast('Not saved: not connected'); return; }
    B().api('pfSave', { id: id, patch: patch }).then(function (res) {
      if (res && res.ok) { if (res.opp) Object.keys(res.opp).forEach(function (k) { r[k] = res.opp[k]; }); toast('Saved'); }
      else { Object.keys(r).forEach(function (k) { delete r[k]; }); Object.keys(before).forEach(function (k) { r[k] = before[k]; }); toast((res && res.error) || 'Couldn\'t save'); }
      render(); if (S.open === id) openP(id);
    });
  }

  function bind() {
    if (S.bound) return; S.bound = true;
    document.addEventListener('click', function (e) {
      var dr = e.target.closest && e.target.closest('#pf-dr');
      if (dr) { var b = e.target.closest('[data-pfd]'); if (!b) return; var a = b.getAttribute('data-pfd'), r = (S.rows || []).filter(function (x) { return x.id === S.open; })[0];
        if (a === 'close') return closeP(); if (!r) return;
        if (a === 'go') { if (r.first) copy(r.first, 'Message copied. Paste it in'); return; }
        if (a === 'copy') return copy(r.first, 'Copied');
        if (a === 'sent') return save(r.id, { status: 'Sent' });
        if (a === 'st') return save(r.id, { status: b.getAttribute('data-v') });
        if (a === 'dead') return save(r.id, { deadReason: b.getAttribute('data-v') });
        if (a === 'tier') return save(r.id, { tier: b.getAttribute('data-v') });
        return; }
      if (!S.el || !S.el.contains(e.target)) return;
      var c = e.target.closest('[data-pf]');
      if (c) { var k = c.getAttribute('data-pf');
        if (k === 'reload') { S.err = ''; render(); return load(); }
        if (k === 'page') { S.page = c.getAttribute('data-v'); return render(); }
        if (k === 'tier') { S.view = c.getAttribute('data-v'); return render(); } }
      var t = e.target.closest('[data-id]'); if (t) { document.getElementById('pf-tip').style.display = 'none'; openP(t.getAttribute('data-id')); }
    });
    document.addEventListener('input', function (e) { if (e.target.id === 'pf-q') { S.F.q = e.target.value.toLowerCase().trim(); var p = e.target.selectionStart; render(); var q = document.getElementById('pf-q'); if (q) { q.focus(); try { q.setSelectionRange(p, p); } catch (x) {} } } });
    document.addEventListener('change', function (e) { if (e.target.id === 'pf-niche') { S.F.niche = e.target.value; render(); } if (e.target.id === 'pf-st') { S.F.st = e.target.value; render(); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.open) closeP(); var c = e.target.closest && e.target.closest('.pf .pc'); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openP(c.getAttribute('data-id')); } });
    document.addEventListener('mousemove', function (e) { var t = document.getElementById('pf-tip'); if (!t) return; var c = e.target.closest && e.target.closest('.pf .tl'); if (c) { var r = (S.rows || []).filter(function (x) { return x.id === c.getAttribute('data-id'); })[0]; if (r) return tip(r, e.clientX, e.clientY); } t.style.display = 'none'; });
    document.addEventListener('dragstart', function (e) { var c = e.target.closest && e.target.closest('.pf .pc'); if (c) { S.drag = c.getAttribute('data-id'); try { e.dataTransfer.setData('text/plain', S.drag); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} } });
    document.addEventListener('dragover', function (e) { var z = e.target.closest && e.target.closest('.pf .col'); if (z && S.drag) { e.preventDefault(); z.classList.add('over'); } });
    document.addEventListener('dragleave', function (e) { var z = e.target.closest && e.target.closest('.pf .col'); if (z && !z.contains(e.relatedTarget)) z.classList.remove('over'); });
    document.addEventListener('drop', function (e) { var z = e.target.closest && e.target.closest('.pf .col'); if (z && S.drag) { e.preventDefault(); z.classList.remove('over'); var id = S.drag; S.drag = null; var r = (S.rows || []).filter(function (x) { return x.id === id; })[0]; if (r && st(r) !== z.getAttribute('data-st')) save(id, { status: z.getAttribute('data-st') }); } });
    document.addEventListener('dragend', function () { S.drag = null; });
  }

  window.MSPartnerFinder = { mount: mount, reload: load, close: function () { closeP(); var t = document.getElementById('pf-tip'); if (t) t.style.display = 'none'; } };
})();
