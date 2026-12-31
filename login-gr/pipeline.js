/* Maystone portal – Pipeline tab (18 Dec 2026). Admin view only (Harvey + managers).
 * Every person who applies is a dot that moves through the stages. Data: backend action pipeList (Pipeline.gs), which reads
 * pipeline_people / pipeline_events / pipeline_stats from the database. Nothing here sends a message: "WhatsApp" opens
 * Harvey's own WhatsApp with a drafted check-in, and "Mark as nudged" just stamps it. Mounted by partners-nav.js (top tab "Pipeline"). */
(function () {
  var B = function () { return window.MSBridge || {}; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var KEYS = ['applied', 'booked', 'attended', 'onboarded', 'trial', 'first_sale', 'pro', 'coach', 'team_leader', 'partner'];
  var ST = ['Applied', 'Call booked', 'Showed up', 'Onboarded', 'On the starter offer', 'First sale', 'Pro', 'Coach', 'Team Leader', 'Partner'];
  var LIM = [2, 3, 3, 3, 5, 14, 30, 30, 45, 60];   // days in a stage before it turns orange (same as pipeline_flag in the database)
  var WHY = ['Hasn\'t booked a call', 'Call coming up / missed', 'Not onboarded yet', 'Onboarded, no calls yet', 'No sale yet', 'No sale this month', 'No rank move', 'No rank move', 'No rank move', 'No rank move'];
  var C = { g: '#3fd08f', a: '#f5b94a', r: '#ff6a2b' };
  var PLAT = [['tt', 'TikTok post'], ['ig', 'Instagram post / bio'], ['sc', 'Snapchat'], ['meta', 'Meta ad'], ['ttad', 'TikTok ad'], ['yt', 'YouTube'], ['li', 'LinkedIn'], ['fb', 'Facebook'], ['wa', 'WhatsApp'], ['em', 'Email'], ['web', 'Webinar'], ['qr', 'QR code / flyer'], ['r', 'Rep or friend (referral)']];
  /* ⭐ = a strong application on paper (a first guess only; what they do next is the real answer) */
  function score(p) { var A = p.answers || {}, n = 0, after = [].concat(A.after || []);
    if (/20\+|10 to 20/.test(A.hours || '')) n++;
    if (after.some(function (x) { return /team|agency/i.test(x); })) n++;
    if (String(A.why || '').length >= 60) n++;
    if (A.experience && !/none/i.test(A.experience)) n++;
    if (/yes/i.test(A.kit || '')) n++;
    return n; }
  var star = function (p) { return score(p) >= 3; };
  var slug = function (t) { return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30); };
  var S = { el: null, data: null, F: { q: '', src: '', push: false, star: false, stage: -1 }, open: null, timer: null, loading: false, err: '' };

  var CSS = '.pl{--pbg:#08111f;--p1:rgba(255,255,255,.05);--p2:rgba(255,255,255,.09);--ln:rgba(255,255,255,.1);--pink:#e8eef7;--mu:#8fa0b7;background:radial-gradient(60% 40% at 85% -5%,rgba(255,106,43,.18),transparent 60%),radial-gradient(50% 50% at 0 100%,rgba(63,208,143,.08),transparent 60%),var(--pbg);color:var(--pink);border-radius:22px;padding:18px;font:15px/1.5 var(--body,Inter,system-ui,sans-serif)}' +
    '.pl *{box-sizing:border-box;min-width:0}.pl h2{font:800 16px var(--head,Montserrat,sans-serif);margin:0;color:#fff}.pl .mu{color:var(--mu)}' +
    '.pl button{font:600 13px var(--body,Inter,sans-serif);color:var(--pink);background:var(--p2);border:1px solid var(--ln);border-radius:10px;padding:8px 12px;cursor:pointer;min-height:38px}.pl button:hover{background:rgba(255,255,255,.15)}' +
    '.pl .pn{background:linear-gradient(180deg,rgba(255,255,255,.06),rgba(255,255,255,.02));border:1px solid var(--ln);border-radius:18px;padding:16px}' +
    '.pl .hd{display:flex;gap:12px;align-items:flex-end;justify-content:space-between;flex-wrap:wrap}.pl h1{font:800 28px/1.05 var(--head,Montserrat,sans-serif);margin:0;color:#fff}' +
    '.pl .ctl{display:flex;gap:8px;flex-wrap:wrap}.pl .ctl input,.pl .ctl select{height:38px;border-radius:10px;border:1px solid var(--ln);background:var(--p1);color:var(--pink);font:15px var(--body,Inter);padding:0 12px}.pl .ctl input{width:200px}.pl .ctl select{width:auto;max-width:200px}.pl .ctl input,.pl .ctl select,.pl .ctl button{margin:0}.pl .ctl select option{color:#000}' +
    '.pl .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:16px 0}.pl .kp small{font:600 12px var(--body);color:var(--mu)}.pl .kp b{display:block;font:800 30px/1.1 var(--head,Montserrat);margin:4px 0 2px;color:#fff}.pl .kp span{font-size:12px;font-weight:600}' +
    '.pl .row{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:12px}@media(max-width:1150px){.pl .row{grid-template-columns:minmax(0,1fr)}}' +
    '.pl .pt{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap}.pl .lgd{display:flex;gap:12px;font-size:12px;color:#aab6c8}.pl .lgd i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}' +
    '.pl .flow{display:grid;grid-template-columns:repeat(10,minmax(92px,1fr));gap:7px;overflow-x:auto;padding-bottom:4px}' +
    '.pl .st{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:14px;padding:10px 9px;min-height:230px;cursor:pointer}.pl .st:hover,.pl .st.sel{border-color:rgba(255,106,43,.6)}' +
    '.pl .st small{display:block;font:600 12px/1.25 var(--body);color:#aab6c8;min-height:30px}.pl .st b{display:block;font:800 24px var(--head,Montserrat);color:#fff}.pl .st .cv{display:inline-block;font:600 11px var(--body);background:var(--p2);border-radius:999px;padding:2px 8px;margin-top:4px;color:#cdd6e3}' +
    '.pl .dots{display:flex;flex-wrap:wrap;gap:4px;margin-top:10px}.pl .dots i{width:11px;height:11px;border-radius:50%;display:block;cursor:pointer;transition:transform .15s}.pl .dots i:hover{transform:scale(1.7)}.pl .dots i.r{box-shadow:0 0 7px #ff6a2b}' +
    '.pl .pq{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 0;border-top:1px solid rgba(255,255,255,.07)}.pl .av{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;font:800 12px var(--head,Montserrat);color:#fff}' +
    '.pl .pq b{font-size:14px;cursor:pointer;color:#fff}.pl .pq small{display:block;font-size:12px;color:var(--mu)}.pl .pq .d{font:800 13px var(--head,Montserrat);color:#ff6a2b;text-align:right}.pl .pq .w{color:var(--mu);font:600 11px var(--body)}#pl-q{max-height:430px;overflow-y:auto}' +
    '.pl .row3{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;margin-top:12px}' +
    '.pl .hm{display:grid;grid-template-columns:120px repeat(4,minmax(0,1fr));gap:4px;font-size:12px}.pl .hm div{border-radius:6px;padding:6px 4px;text-align:center}.pl .hm .h{color:var(--mu);font-weight:600}.pl .hm .l{text-align:left;color:#cdd6e3}' +
    '.pl .sr{display:grid;grid-template-columns:130px minmax(0,1fr) 34px 44px;gap:10px;align-items:center;font-size:13px;padding:6px 0;color:#aab6c8}.pl .sr span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.pl .bt{position:relative;height:10px;border-radius:999px;background:var(--p1)}.pl .bf,.pl .bs{position:absolute;inset:0 auto 0 0;border-radius:999px}.pl .bf{background:rgba(255,255,255,.24)}.pl .bs{background:#3fd08f}.pl .sr b{text-align:right;color:#fff}.pl .sr em{font-style:normal;text-align:right;color:#3fd08f;font-weight:600}' +
    '.pl .feed{max-height:260px;overflow-y:auto;font-size:13px}.pl .feed>div{display:grid;grid-template-columns:70px minmax(0,1fr);gap:8px;padding:7px 0;border-top:1px solid rgba(255,255,255,.07)}.pl .feed span{color:var(--mu);font-size:12px}' +
    '.pl .tag{font:600 10px var(--body);border-radius:999px;padding:2px 7px;margin-left:4px;background:var(--p2);color:#cdd6e3}.pl .empty{padding:26px 6px;text-align:center;color:var(--mu)}' +
    '.pl .lk{margin-top:12px}.pl .lkf{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}.pl .lkf select,.pl .lkf input{height:40px;border-radius:10px;border:1px solid var(--ln);background:var(--p1);color:var(--pink);font:15px var(--body);padding:0 12px;width:auto;margin:0}.pl .lkf input{flex:1;min-width:160px}.pl .lkf select option{color:#000}.pl .lkf .mk{background:#ff6a2b;border-color:#ff6a2b;color:#170700}' +
    '.pl .lkn{background:rgba(63,208,143,.1);border:1px solid rgba(63,208,143,.35);border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.pl .lkn code{font:600 15px ui-monospace,Menlo,monospace;color:#fff;word-break:break-all}' +
    '.pl table.lt{width:100%;border-collapse:collapse;font-size:13.5px}.pl .lt th{text-align:left;color:var(--mu);font:600 12px var(--body);padding:6px 8px;border-bottom:1px solid var(--ln)}.pl .lt td{padding:8px;border-bottom:1px solid rgba(255,255,255,.06);color:#dfe6ef}.pl .lt td.n{text-align:right;font-variant-numeric:tabular-nums}.pl .lt th.n{text-align:right}.pl .lt code{color:#fff;font:600 13px ui-monospace,Menlo,monospace}.pl .lt button{min-height:30px;padding:4px 10px;font-size:12px}.pl .ltw{overflow-x:auto}' +
    '#pl-dr{position:fixed;top:0;right:0;width:min(440px,100vw);height:100vh;background:#0c1729;color:#e8eef7;border-left:1px solid rgba(255,255,255,.1);transform:translateX(105%);transition:transform .25s;z-index:9000;overflow-y:auto;padding:22px;font:15px/1.5 var(--body,Inter,sans-serif)}#pl-dr.open{transform:none}' +
    '#pl-dr h3{font:800 24px var(--head,Montserrat);margin:0;color:#fff}#pl-dr .x{float:right}#pl-dr button,#pl-dr select{width:auto;margin:0;font:600 13px var(--body);color:#e8eef7;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:8px 12px;min-height:38px;cursor:pointer}#pl-dr select option{color:#000}' +
    '#pl-dr .bd{display:inline-block;font:600 12px var(--body);border-radius:999px;padding:3px 10px;margin:8px 6px 0 0;background:rgba(255,255,255,.09)}' +
    '#pl-dr .dg{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:14px 0}#pl-dr .dg div{background:rgba(255,255,255,.05);border-radius:12px;padding:9px 11px}#pl-dr .dg small{color:#8fa0b7;font-size:12px}#pl-dr .dg b{display:block;font:700 15px var(--head,Montserrat);word-break:break-word}' +
    '#pl-dr .tl{margin:12px 0;border-left:2px solid rgba(255,255,255,.12);padding-left:14px}#pl-dr .tl div{position:relative;padding:3px 0;font-size:13px}#pl-dr .tl div::before{content:"";position:absolute;left:-20px;top:9px;width:10px;height:10px;border-radius:50%;background:#3fd08f}' +
    '#pl-dr .msg,#pl-dr textarea{width:100%;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:11px;font:14px/1.45 var(--body);color:#e8eef7;white-space:pre-wrap}#pl-dr textarea{min-height:80px;resize:vertical}' +
    '#pl-dr .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#pl-dr .wa{display:inline-flex;align-items:center;font:600 13px var(--body);background:#25d366;color:#03210f;border-radius:10px;padding:9px 13px;text-decoration:none;min-height:38px}#pl-dr .call{background:#ff6a2b;color:#170700}#pl-dr .mu{color:#8fa0b7}#pl-dr h4{font:800 15px var(--head,Montserrat);margin:16px 0 8px;color:#fff}';

  function days(t) { return t ? Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 864e5)) : 0; }
  function ago(t) { var d = days(t); if (!t) return ''; if (d === 0) { var h = Math.floor((Date.now() - new Date(t).getTime()) / 36e5); return h < 1 ? 'just now' : h + 'h ago'; } return d === 1 ? 'yesterday' : d + ' days ago'; }
  function people() { var D = S.data || {}; return (D.people || []).map(function (p) { var st = Math.max(0, KEYS.indexOf(p.stage)); return Object.assign({}, p, { st: st, d: days(p.stage_at), nm: p.name || 'No name' }); }); }
  var FLAG = { passed_week1: '✅ Passed week one: ready for the next step', fast_track: '🚀 Fast track: 500 calls in week one, first pick of offers', missed_week1: 'Didn\'t pass week one: in the trial zone', due_to_go: '2 weeks without passing: due to go (unless they appeal)' };
  function missed(p) { return p.st === 1 && p.booking_at && Date.now() > new Date(p.booking_at).getTime() + 2 * 36e5; }   // booked a session, never joined
  function why(p) { return FLAG[p.flag] || (missed(p) ? 'Booked a session but didn\'t join' : WHY[p.st]); }
  function col(p) { if (p.flag === 'missed_week1' || p.flag === 'due_to_go' || missed(p)) return 'r'; if (p.flag === 'passed_week1' || p.flag === 'fast_track') return 'g'; if (p.status === 'dormant') return 'a'; return p.d >= LIM[p.st] ? 'r' : p.d >= LIM[p.st] * 0.6 ? 'a' : 'g'; }
  function srcOf(p) { return String(p.source || 'unknown').replace(/^form: /, ''); }
  function vis(p) { var F = S.F; return (!F.q || (p.nm + ' ' + (p.phone || '') + ' ' + (p.email || '') + ' ' + (p.town || '')).toLowerCase().indexOf(F.q) !== -1) && (!F.src || srcOf(p) === F.src) && (!F.push || col(p) === 'r') && (!F.star || star(p)); }
  function nudgedRecently(p) { return p.last_nudged_at && days(p.last_nudged_at) < 2; }

  function draft(p) {
    var f = String(p.nm).split(' ')[0].toLowerCase();
    return [
      'hey ' + f + ', saw you applied to maystone, good stuff. easiest next step is a quick call so we can explain how it works. when suits you?',
      'hey ' + f + ', just checking you\'re still good for our call. if the time doesn\'t work anymore just say and we\'ll move it',
      'hey ' + f + ', good to speak earlier. want me to get your login sorted so you can get going?',
      'hey ' + f + ', how\'s it going getting set up? want to jump on a call and do your first few dials together?',
      'hey ' + f + ', how are the calls going? been a little while so thought i\'d check in. anything you\'re stuck on?',
      'hey ' + f + ', how\'s things since your first sale? anything i can help with this month?',
      'hey ' + f + ', how\'s it all going? anything you need from me?',
      'hey ' + f + ', how\'s the team getting on? anyone you want a hand with?',
      'hey ' + f + ', quick check in on the team, need anything from me?',
      'hey ' + f + ', catch up this week?'][p.st];
  }
  function waNum(ph) { var d = String(ph || '').replace(/\D/g, ''); if (/^0[1-9]/.test(d)) d = '44' + d.slice(1); return d.length >= 10 ? d : ''; }

  function load(quiet) {
    if (S.loading) return; S.loading = true; if (!quiet) render();
    var call = B().api ? B().api('pipeList', {}) : Promise.resolve({ ok: false, error: 'Not ready.' });
    call.then(function (r) {
      S.loading = false;
      if (r && r.ok) { S.data = r; S.err = ''; }
      else S.err = r && /unknown action/i.test(r.error || '') ? 'The pipeline backend isn\'t switched on yet.' : (r && r.error) || 'Couldn\'t load the pipeline.';
      render(); if (S.open) openP(S.open, true);
    });
  }

  function render() {
    var el = S.el; if (!el) return;
    if (!S.data) { el.innerHTML = '<div class="pl"><div class="empty">' + (S.err ? esc(S.err) + ' <button data-pl="reload">Try again</button>' : 'Loading the pipeline…') + '</div></div>'; return; }
    var all = people(), v = all.filter(vis), F = S.F;
    var srcs = all.map(srcOf).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();
    var at = function (i) { return v.filter(function (p) { return p.st >= i; }).length; };
    var red = v.filter(function (p) { return col(p) === 'r'; }).length;
    var fs = (S.data.stats || []).filter(function (s) { return s.first_sale_at; }).map(function (s) { return s.days_to_first_sale_or_now; }).sort(function (a, b) { return a - b; });
    var week = all.filter(function (p) { return days(p.created_at) < 7; }).length;
    var k = [['In the pipeline', v.length, week + ' applied this week', '#8fa0b7'], ['Show-up rate', at(1) ? Math.round(at(2) / at(1) * 100) + '%' : '–', 'booked → showed up', '#3fd08f'], ['Onboarded', at(3), 'onboarded and above', '#3fd08f'], ['Days to first sale', fs.length ? fs[fs.length >> 1] : '–', 'middle of the pack · the number that matters', '#3fd08f'], ['Need a push', red, v.length ? Math.round(red / v.length * 100) + '% of everyone' : 'nobody yet', '#ff6a2b']];
    var h = '<div class="pl"><div class="hd"><div><h1>Pipeline</h1><div class="mu">' + (all.length ? v.length + ' people shown · every dot is a person · tap one' : 'Nobody in yet. Everyone who applies from now lands here automatically.') + '</div></div>' +
      '<div class="ctl"><input id="pl-s" placeholder="Search name, phone, town…" value="' + esc(F.q) + '" aria-label="Search"><select id="pl-src" aria-label="Source"><option value="">All sources</option>' + srcs.map(function (x) { return '<option' + (x === F.src ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
      '<button data-pl="star" aria-pressed="' + F.star + '" style="' + (F.star ? 'border-color:#f5b94a' : '') + '">⭐ Strong only</button><button data-pl="push" aria-pressed="' + F.push + '" style="' + (F.push ? 'border-color:#ff6a2b' : '') + '">Needs a push only</button><button data-pl="reload">↻ Refresh</button></div></div>';
    h += '<div class="kpis">' + k.map(function (x) { return '<div class="pn kp"><small>' + x[0] + '</small><b>' + x[1] + '</b><span style="color:' + x[3] + '">' + x[2] + '</span></div>'; }).join('') + '</div>';
    h += '<div class="row"><section class="pn"><div class="pt"><h2>The flow</h2><div class="lgd"><span><i style="background:#3fd08f"></i>On track</span><span><i style="background:#f5b94a"></i>Slowing / dormant</span><span><i style="background:#ff6a2b"></i>Needs a push</span></div></div><div class="flow">' +
      ST.map(function (n, i) { var g = v.filter(function (p) { return p.st === i; }), reached = at(i), prev = at(i - 1);
        return '<div class="st' + (F.stage === i ? ' sel' : '') + '" data-s="' + i + '"><small>' + n + '</small><b>' + g.length + '</b><span class="cv">' + (i ? (prev ? Math.round(reached / prev * 100) : 0) + '% reach' : 'start') + '</span><div class="dots">' +
          g.map(function (p) { var c = col(p); return '<i data-id="' + p.id + '" title="' + esc((star(p) ? '⭐ ' : '') + p.nm + ' · ' + p.d + 'd · ' + srcOf(p)) + '" class="' + (c === 'r' ? 'r' : '') + '" style="background:' + C[c] + '"></i>'; }).join('') + '</div></div>'; }).join('') + '</div></section>';
    var q = v.filter(function (p) { return col(p) === 'r' && (F.stage < 0 || p.st === F.stage); }).sort(function (a, b) { return b.st - a.st || b.d - a.d; });
    h += '<section class="pn"><div class="pt"><h2>Needs a push <span class="mu">' + q.length + '</span></h2><span class="mu" style="font-size:12px">closest to a sale first</span></div><div id="pl-q">' +
      (q.slice(0, 80).map(function (p) { return '<div class="pq"><div class="av" style="background:hsl(' + (parseInt(String(p.id).slice(0, 6), 16) % 360) + ' 40% 32%)">' + esc(p.nm.split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2)) + '</div><div><b data-id="' + p.id + '">' + (star(p) ? '⭐ ' : '') + esc(p.nm) + '</b><small>' + ST[p.st] + ' · ' + esc(why(p)) + '</small></div><div>' +
        (nudgedRecently(p) ? '<div class="w">Nudged · waiting</div>' : '<div class="d">' + p.d + 'd</div><button data-id="' + p.id + '">Nudge</button>') + '</div></div>'; }).join('') || '<p class="empty">Nobody stuck right now.</p>') + '</div></section></div>';
    var B4 = [[0, 2], [3, 7], [8, 14], [15, 99999]], hm = '<div class="h"></div>' + ['0–2d', '3–7d', '8–14d', '15d+'].map(function (x) { return '<div class="h">' + x + '</div>'; }).join('');
    ST.slice(0, 8).forEach(function (n, i) { hm += '<div class="l">' + n + '</div>'; B4.forEach(function (b, j) { var c = v.filter(function (p) { return p.st === i && p.d >= b[0] && p.d <= b[1]; }).length; hm += '<div style="background:' + (j > 1 ? 'rgba(255,106,43,' : 'rgba(63,208,143,') + Math.min(.85, c / 12 + .05) + ')">' + (c || '') + '</div>'; }); });
    var stats = S.data.stats || [], ss = {};
    stats.forEach(function (s) { var key = s.ad ? String(s.source || 'unknown').replace(/^form: /, '') + ' · ' + s.ad : String(s.source || 'unknown').replace(/^form: /, ''); ss[key] = ss[key] || { n: 0, sold: 0 }; ss[key].n++; if ((s.furthest_step || 0) >= 6) ss[key].sold++; });
    var sk = Object.keys(ss).sort(function (a, b) { return ss[b].n - ss[a].n; }).slice(0, 10), mx = Math.max.apply(null, sk.map(function (x) { return ss[x].n; }).concat([1]));
    var byId = {}; all.forEach(function (p) { byId[p.id] = p; });
    var ev = (S.data.events || []).filter(function (e) { return byId[e.pipeline_id] && e.type !== 'moved'; }).slice(0, 50);
    var W1 = (S.data.week1 || {}), wk = all.filter(function (p) { return p.login_at && (p.st === 3 || p.st === 4) && p.status !== 'left'; }).sort(function (a, b) { return new Date(b.login_at) - new Date(a.login_at); });
    var w1 = function (p) { var x = W1[String(p.email || '').toLowerCase()]; return typeof x === 'number' ? { calls: x, convos: 0, demos: 0, check: [] } : (x || { calls: 0, convos: 0, demos: 0, check: [] }); };
    var bar = function (n, of, late) { var pc = Math.min(100, Math.round(n / of * 100)); return '<div class="bt" title="' + n + '/' + of + '"><div class="bs" style="width:' + pc + '%;background:' + (pc >= 100 ? '#3fd08f' : late ? '#ff6a2b' : '#f5b94a') + '"></div></div>'; };
    h += '<section class="pn" style="margin-top:12px"><div class="pt"><h2>First week <span class="mu">' + wk.length + '</span></h2><span class="mu" style="font-size:12px">pass = 250 calls + 50 conversations in 7 days · fast track = 500 + 100 · clock starts when the contract is signed</span></div>' +
      (wk.length ? '<table class="lt"><tr><th>Rep</th><th>Day</th><th>Calls</th><th></th><th>Spoke to</th><th></th><th>Demos</th><th>Where they are</th></tr>' + wk.map(function (p) {
        var x = w1(p), dd = x.start ? Math.floor((Date.now() - x.start) / 864e5) + 1 : 0, late = dd > 7;
        var tag = x.waiting ? '<span style="color:#f5b94a">Waiting on contract</span>' : p.flag === 'fast_track' ? '<span style="color:#3fd08f">Fast track 🚀</span>' : p.flag === 'passed_week1' ? '<span style="color:#3fd08f">Passed ✅</span>' : p.flag === 'due_to_go' ? '<span style="color:#ff6a2b">Due to go</span>' : p.flag === 'missed_week1' ? '<span style="color:#f5b94a">Trial zone</span>' : late ? '<span class="mu">Checking…</span>' : '<span class="mu">In week one</span>';
        var chk = x.check && x.check.length ? ' <span title="' + esc(x.check.join(' · ')) + '" style="color:#ff6a2b;cursor:help">⚠ check</span>' : '';
        return '<tr><td><b data-id="' + p.id + '" style="cursor:pointer">' + esc(p.nm) + '</b>' + chk + '</td><td>' + (x.waiting ? '–' : dd > 14 ? '14+' : dd) + '</td><td><b>' + x.calls + '</b>/250</td><td style="width:16%">' + bar(x.calls, 250, late) + '</td><td><b>' + x.convos + '</b>/50</td><td style="width:16%">' + bar(x.convos, 50, late) + '</td><td>' + (x.demos || 0) + '</td><td>' + tag + '</td></tr>'; }).join('') + '</table>'
      : '<p class="empty">Nobody in their first weeks yet. Lads who enter the code at the end of a session get a login and show up here.</p>') + '</section>';
    var CK = (S.data.checks || []), sus = CK.filter(function (c) { return c.check && c.check.length; });
    h += '<section class="pn" style="margin-top:12px"><div class="pt"><h2>Checks <span class="mu">' + sus.length + '</span></h2><span class="mu" style="font-size:12px">every active rep, last 7 days · only you and managers see this</span></div>' +
      (CK.length ? '<table class="lt"><tr><th>Rep</th><th>Calls</th><th>Spoke to</th><th>Reach rate</th><th>Demos</th><th>Looks off?</th></tr>' + CK.map(function (c) {
        var rr = c.calls ? Math.round(c.convos / c.calls * 100) : 0;
        return '<tr><td>' + esc(c.name) + '</td><td>' + c.calls + '</td><td>' + c.convos + '</td><td>' + (c.calls ? rr + '%' : '–') + '</td><td>' + (c.demos || 0) + '</td><td>' + (c.check.length ? '<span style="color:#ff6a2b">⚠ ' + esc(c.check.join(' · ')) + '</span>' : '<span class="mu">Fine</span>') + '</td></tr>'; }).join('') + '</table>'
      : '<p class="empty">No calls logged by reps in the last 7 days.</p>') + '</section>';
    h += '<div class="row3"><section class="pn"><div class="pt"><h2>Where people get stuck</h2><span class="mu" style="font-size:12px">days in stage</span></div><div class="hm">' + hm + '</div></section>' +
      '<section class="pn"><div class="pt"><h2>Which ads bring people who sell</h2><span class="mu" style="font-size:12px">people · first-sale rate · kept forever, no names</span></div>' +
      (sk.length ? sk.map(function (x) { var o = ss[x]; return '<div class="sr"><span title="' + esc(x) + '">' + esc(x) + '</span><div class="bt"><div class="bf" style="width:' + (o.n / mx * 100) + '%"></div><div class="bs" style="width:' + (o.sold / mx * 100) + '%"></div></div><b>' + o.n + '</b><em>' + Math.round(o.sold / o.n * 100) + '%</em></div>'; }).join('') : '<p class="empty">Fills in as people apply. Ads tagged with utm_content show up by name.</p>') + '</section>' +
      '<section class="pn"><div class="pt"><h2>Live activity</h2><span class="mu" style="font-size:12px">what happened automatically</span></div><div class="feed">' +
      (ev.map(function (e) { var p = byId[e.pipeline_id]; return '<div><span>' + esc(ago(e.at)) + '</span><div><b data-id="' + p.id + '" style="cursor:pointer">' + esc(p.nm) + '</b> ' + esc(evText(e)) + ' <span class="tag">' + esc(e.source || '') + '</span></div></div>'; }).join('') || '<p class="empty">Nothing yet.</p>') + '</div></section></div>' + webinar() + drop() + links() + '</div>';
    el.innerHTML = h;
    var s = document.getElementById('pl-s'); if (s) { s.oninput = function (e) { S.F.q = e.target.value.toLowerCase().trim(); var pos = e.target.selectionStart; render(); var n = document.getElementById('pl-s'); n.focus(); n.setSelectionRange(pos, pos); }; }
    var sr = document.getElementById('pl-src'); if (sr) sr.onchange = function (e) { S.F.src = e.target.value; render(); };
  }
  function drop() {
    var F = S.data.funnel || [], by = {}; F.forEach(function (r) { by[r.step] = r; });
    // "reached" counts: anyone who got to a later step also passed the earlier ones (a resumed visit can skip a beacon), so never over 100%
    var R = [0, 0, 0, 0, 0, 0], mx = 0; for (var k = 5; k >= 0; k--) { mx = Math.max(mx, (by[k] && by[k].visits) || 0); R[k] = mx; }
    var N = ['Opened the page', 'Step 1 · You', 'Step 2 · Where you\'re at', 'Step 3 · What you want', 'Step 4 · Last bit', 'Sent it'], top = R[0];
    var rows = N.map(function (n, i) { var v = R[i], prev = i ? R[i - 1] : v;
      return '<div class="sr"><span>' + n + '</span><div class="bt"><div class="bs" style="width:' + (top ? v / top * 100 : 0) + '%;background:' + (i === 5 ? '#3fd08f' : '#ff6a2b') + '"></div></div><b>' + v + '</b><em style="color:' + (i && prev && v / prev < 0.6 ? '#ff6a2b' : '#3fd08f') + '">' + (i ? (prev ? Math.round(v / prev * 100) : 0) + '%' : '') + '</em></div>'; }).join('');
    return '<section class="pn lk"><div class="pt"><h2>Application drop-off</h2><span class="mu" style="font-size:12px">how far visitors get · % = of the step before · orange = big drop</span></div>' + (top ? rows : '<p class="empty">Fills in as people open maystone.uk/apply.</p>') + '</section>';
  }
  /* Webinar connection (20 Dec): our side is live; the webinar page (Kameron's Base44 app) gets wired once Harvey has edit access. */
  function wPrompt(w) {
    return 'Please make these changes to the webinar registration page. Do not change any wording, design or anything else.\n\n' +
      '1. Pre-fill the registration form from the page link: if the URL has ?first= , ?email= or ?phone= , put those values into First Name, Email and Phone Number.\n\n' +
      '2. Add a backend function called maystoneSignal. It sends a POST request to ' + w.hook + ' with the header x-maystone-key set to the app secret MAYSTONE_KEY and a JSON body: {"event": "<registered | joined | no_show>", "email": "...", "phone": "...", "name": "...", "session_at": "<session start time, ISO format>"}. If the request fails, just log it; never show an error to the visitor or stop them registering.\n\n' +
      '3. When someone registers, call maystoneSignal with event "registered" and their name, email and phone.\n\n' +
      '4. On the page after registering, the button that opens the Google Meet: call maystoneSignal with event "joined" and their email first, then open the Meet link as it does now.\n\n' +
      'Keep the secret in the backend function only, never in the page code.';
  }
  function webinar() {
    var w = S.data.webinar; if (!w) return '';
    var n = w.counts || {}, chip = w.connected ? '<span class="tag" style="color:#3fd08f;border-color:#3fd08f">Connected · last signal ' + esc(ago(w.last_at)) + '</span>' : (w.session_at && w.meet ? '<span class="tag">Next: ' + esc(new Date(w.session_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) + '</span>' : '<span class="tag" style="color:#f5b94a;border-color:#f5b94a">Set the next session</span>');
    var dl = ''; if (w.session_at) { var dd = new Date(w.session_at); if (!isNaN(dd)) dl = new Date(dd.getTime() - dd.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); }
    var sess = w.canEdit ? '<div class="lkf"><input id="pl-wt" type="datetime-local" value="' + esc(dl) + '" aria-label="Next session date and time"><input id="pl-wm" value="' + esc(w.meet) + '" placeholder="https://meet.google.com/..." aria-label="Google Meet link" style="flex:1"><button class="mk" data-pl="wsess">Save session</button></div>'
      : '<p class="mu" style="font-size:13px">Next session: ' + (w.session_at ? esc(new Date(w.session_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })) : 'not set') + '</p>';
    var admin = w.canEdit ? sess + '<div class="lkf"><input id="pl-wu" value="' + esc(w.url) + '" aria-label="Webinar page link" style="flex:1"><button class="mk" data-pl="wsave">Save link</button><button data-pl="won" aria-pressed="' + !!w.on + '" style="' + (w.on ? 'border-color:#3fd08f' : '') + '">' + (w.on ? '✓ Showing on apply page' : 'Hidden on apply page') + '</button></div>' +
      '<div class="lkf"><code style="flex:1;overflow:auto">' + esc(w.hook) + '</code><button data-pl="wcopy" data-v="hook">Copy address</button><button data-pl="wcopy" data-v="key">Copy key</button><button class="mk" data-pl="wcopy" data-v="prompt">Copy Base44 prompt</button></div>' +
      '<p class="mu" style="font-size:12px;margin-top:6px">Our page is maystone.uk/webinar: set the date and Meet link above, then turn on the apply-page button. People who save a seat land on Call booked; hitting Join from 15 minutes before the start marks them Showed up. The address, key and Base44 prompt are only for wiring up another webinar page later.</p>'
      : '<p class="mu" style="font-size:12px">Harvey looks after this connection.</p>';
    return '<section class="pn lk"><div class="pt"><h2>Webinar</h2>' + chip + '</div>' +
      '<p class="mu" style="font-size:13px;margin:4px 0 10px">Signed up → Call booked · clicked Join → Showed up · no-shows land in needs a push. So far: ' + (n.booked || 0) + ' signed up, ' + (n.attended || 0) + ' joined, ' + (n.no_show || 0) + ' no-shows.</p>' + admin + '</section>';
  }
  function links() {
    var L = S.data.links || [], CL = S.data.clicks || [], by = {}, rows = [];
    CL.forEach(function (c) { by[c.code] = c; });
    L.forEach(function (l) { rows.push({ code: l.code, label: l.label, platform: l.platform, c: by[l.code] || {} }); delete by[l.code]; });
    Object.keys(by).forEach(function (k) { rows.push({ code: k, label: '', platform: '', c: by[k] }); });
    rows.sort(function (a, b) { return (b.c.clicks || 0) - (a.c.clicks || 0); });
    var made = S.made ? '<div class="lkn">New link: <code>maystone.uk/go/' + esc(S.made) + '</code><button data-pl="copylink" data-code="' + esc(S.made) + '">Copy link</button></div>' : '';
    return '<section class="pn lk"><div class="pt"><h2>Tracked links</h2><span class="mu" style="font-size:12px">one link per post, ad, bio or rep · clicks → applied → sold</span></div>' +
      '<div class="lkf"><select id="pl-lp" aria-label="Where it goes">' + PLAT.map(function (p) { return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('') + '</select><input id="pl-ln" placeholder="Name it, e.g. gym video, bio, kyle" aria-label="Name"><button class="mk" data-pl="mklink">Make link</button></div>' + made +
      (rows.length ? '<div class="ltw"><table class="lt"><thead><tr><th>Link</th><th>What it is</th><th class="n">Clicks</th><th class="n">7 days</th><th class="n">Applied</th><th class="n">Sold</th><th class="n">Click → apply</th><th></th></tr></thead><tbody>' +
        rows.map(function (r) { var c = r.c; return '<tr><td><code>/go/' + esc(r.code) + '</code></td><td>' + esc(r.label || r.platform || '–') + '</td><td class="n">' + (c.clicks || 0) + '</td><td class="n">' + (c.clicks_7d || 0) + '</td><td class="n">' + (c.applied || 0) + '</td><td class="n">' + (c.sold || 0) + '</td><td class="n">' + (c.clicks ? Math.round((c.applied || 0) / c.clicks * 100) + '%' : '–') + '</td><td><button data-pl="copylink" data-code="' + esc(r.code) + '">Copy</button></td></tr>'; }).join('') + '</tbody></table></div>'
        : '<p class="empty">No links yet. Make one for each post, ad, bio and rep, and you\'ll see exactly which ones bring people who sell.</p>') + '</section>';
  }
  function evText(e) {
    var L = function (k) { var i = KEYS.indexOf(k); return i < 0 ? k : ST[i].toLowerCase(); };
    if (e.type === 'applied') return 'applied' + (e.details && e.details.ad ? ' from ad ' + e.details.ad : e.details && e.details.source ? ' via ' + String(e.details.source).replace(/^form: /, '') : '');
    if (e.type === 'reapplied') return 'applied again';
    if (e.type === 'stage') return 'moved to ' + L(e.to_stage);
    if (e.type === 'booked') return 'booked a call';
    if (e.type === 'rescheduled') return 'moved their call';
    if (e.type === 'cancelled') return 'cancelled their call';
    if (e.type === 'no_show') return 'didn\'t show up';
    if (e.type === 'attended') return 'showed up';
    if (e.type === 'payment') return 'payment came in' + (e.details && e.details.amount ? ' (£' + e.details.amount + ')' : '');
    if (e.type === 'nudge') return 'nudged' + (e.details && e.details.by ? ' by ' + e.details.by : '');
    if (e.type === 'dormant') return 'went dormant (14 days, no move)';
    if (e.type === 'left') return 'marked as left';
    if (e.type === 'task_done') return 'did their onboarding task';
    if (e.type === 'task_undone') return 'task unticked';
    if (e.type === 'stayed') return 'stayed to the end of the session (entered the code)';
    if (e.type === 'login') return 'login made' + (e.details && e.details.offer ? ' · ' + e.details.offer : '');
    if (e.type === 'passed_week1') return 'passed week one' + (e.details && e.details.calls ? ' (' + e.details.calls + ')' : '');
    if (e.type === 'missed_week1') return 'didn\'t pass week one' + (e.details && e.details.calls != null ? ' (' + e.details.calls + ' calls)' : '') + ': trial zone';
    if (e.type === 'due_to_go') return '2 weeks without passing: due to go';
    if (e.type === 'fast_track') return 'hit the fast track in week one' + (e.details && e.details.calls ? ' (' + e.details.calls + ' calls)' : '');
    return e.type;
  }

  function drawer() { var d = document.getElementById('pl-dr'); if (!d) { d = document.createElement('aside'); d.id = 'pl-dr'; d.setAttribute('aria-label', 'Person'); document.body.appendChild(d); d.addEventListener('click', onClick); } return d; }
  function openP(id, keep) {
    var p = people().filter(function (x) { return x.id === id; })[0], d = drawer(); if (!p) { d.classList.remove('open'); S.open = null; return; }
    S.open = id; var c = col(p), msg = draft(p), wa = waNum(p.phone);
    var hist = (S.data.events || []).filter(function (e) { return e.pipeline_id === id && e.type !== 'moved'; });
    var notesNow = keep && document.getElementById('pl-notes') ? document.getElementById('pl-notes').value : (p.notes || '');
    d.innerHTML = '<button class="x" data-pl="close">Close</button><h3>' + esc(p.nm) + '</h3>' +
      (star(p) ? '<span class="bd" style="color:#f5b94a">⭐ Strong application</span>' : '') + '<span class="bd" style="color:' + C[c] + '">● ' + (p.status === 'dormant' ? 'Dormant' : c === 'r' ? 'Needs a push' : c === 'a' ? 'Slowing' : 'On track') + '</span><span class="bd">' + ST[p.st] + '</span><span class="bd">' + p.d + ' days in stage</span>' +
      '<div class="dg"><div><small>Phone</small><b>' + esc(p.phone || '–') + '</b></div><div><small>Email</small><b>' + esc(p.email || '–') + '</b></div><div><small>Came from</small><b>' + esc(srcOf(p)) + (p.ad ? ' · ' + esc(p.ad) : '') + '</b></div><div><small>Town</small><b>' + esc(p.town || '–') + '</b></div>' +
      '<div><small>Applied</small><b>' + esc(ago(p.created_at)) + '</b></div><div><small>WhatsApp OK?</small><b>' + (p.whatsapp_optin ? 'Yes' : 'No') + '</b></div>' + (p.booking_at ? '<div><small>Call booked for</small><b>' + esc(new Date(p.booking_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</b></div>' : '') + (p.last_nudged_at ? '<div><small>Last nudged</small><b>' + esc(ago(p.last_nudged_at)) + '</b></div>' : '') + '</div>' +
      answersHtml(p) +
      '<h4>Drafted check-in</h4><div class="msg">' + esc(msg) + '</div><div class="acts">' +
      (p.phone ? '<a class="wa call" href="tel:' + esc(String(p.phone).replace(/\s/g, '')) + '">Call</a>' : '') +
      (wa ? '<a class="wa" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
      '<button data-pl="copy">Copy</button><button data-pl="nudge">Mark as nudged</button></div>' +
      '<p class="mu" style="font-size:12px;margin-top:8px">' + (p.whatsapp_optin ? '' : 'They didn\'t tick the WhatsApp box, so a call or text is safer. ') + 'Check-ins are optional for reps: nothing here changes their pay or leads.</p>' +
      '<h4>Before their login</h4><div class="acts">' + (p.task_done_at ? '<span class="bd" style="color:#3fd08f;margin:0">✓ Task done ' + esc(ago(p.task_done_at)) + '</span><button data-pl="task" data-done="0">Untick</button>' : '<button data-pl="task" data-done="1">Mark onboarding task done ✓</button>') + '</div><p class="mu" style="font-size:12px;margin-top:6px">The small task that shows they mean it (first Academy module or a 30-second voice note).</p>' +
      '<h4>Move them</h4><div class="acts"><select id="pl-mv">' + ST.map(function (n, i) { return '<option value="' + KEYS[i] + '"' + (i === p.st ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select><button data-pl="move">Save stage</button><button data-pl="left">Mark as left</button></div>' +
      '<h4>Notes</h4><textarea id="pl-notes" placeholder="Anything worth remembering">' + esc(notesNow) + '</textarea><div class="acts"><button data-pl="note">Save notes</button></div>' +
      '<h4>History</h4><div class="tl">' + (hist.map(function (e) { return '<div>' + esc(evText(e)) + ' <span class="mu">· ' + esc(ago(e.at)) + '</span></div>'; }).join('') || '<div class="mu">Nothing logged yet.</div>') + '</div>';
    d.classList.add('open');
  }
  function answersHtml(p) {
    var A = p.answers || {}, rows = [['Right now', A.status], ['Experience', A.experience], ['Time a week', A.hours], ['Laptop + quiet spot', A.kit], ['After', Array.isArray(A.after) ? A.after.join(', ') : A.after], ['Best time to call', A.best_time], ['Link', p.link_code ? '/go/' + p.link_code : '']].filter(function (r) { return r[1]; });
    if (!rows.length && !A.why) return '';
    return '<h4>Their application</h4><div class="dg">' + rows.map(function (r) { return '<div><small>' + r[0] + '</small><b>' + esc(r[1]) + '</b></div>'; }).join('') + '</div>' + (A.why ? '<div class="msg" style="margin-bottom:6px"><small class="mu">Why them</small><br>' + esc(A.why) + '</div>' : '');
  }
  function act(a, q, ok) {
    if (!B().api) return; B().api(a, q).then(function (r) { toast(r && r.ok ? ok : (r && r.error) || 'Couldn\'t save.'); if (r && r.ok) load(true); });
  }
  function toast(t) { if (B().toast) B().toast(t); }

  function onClick(e) {
    var t = e.target, pl = t.closest && t.closest('[data-pl]'), a = pl && pl.getAttribute('data-pl');
    if (a === 'reload') { load(); return; }
    if (a === 'push') { S.F.push = !S.F.push; render(); return; }
    if (a === 'star') { S.F.star = !S.F.star; render(); return; }
    if (a === 'task') { act('pipeTask', { id: S.open, done: pl.getAttribute('data-done') === '1' }, pl.getAttribute('data-done') === '1' ? 'Task marked done' : 'Task unticked'); return; }
    if (a === 'close') { drawer().classList.remove('open'); S.open = null; return; }
    if (a === 'copy') { var p = people().filter(function (x) { return x.id === S.open; })[0]; if (p && navigator.clipboard) navigator.clipboard.writeText(draft(p)).then(function () { toast('Copied'); }, function () { toast('Copy blocked here'); }); return; }
    if (a === 'nudge') { act('pipeNudge', { id: S.open }, 'Marked as nudged'); return; }
    if (a === 'move') { act('pipeMove', { id: S.open, stage: document.getElementById('pl-mv').value }, 'Stage saved'); return; }
    if (a === 'left') { if (t.getAttribute('data-sure')) act('pipeMove', { id: S.open, stage: 'left' }, 'Marked as left'); else { t.setAttribute('data-sure', '1'); t.textContent = 'Tap again to confirm'; } return; }
    if (a === 'copylink') { var u = 'https://maystone.uk/go/' + pl.getAttribute('data-code'); if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { toast('Link copied'); }, function () { toast(u); }); else toast(u); return; }
    if (a === 'mklink') { var pf = document.getElementById('pl-lp').value, nm = slug(document.getElementById('pl-ln').value); if (!nm) { toast('Give it a name first'); return; }
      var cd = (pf + '-' + nm).slice(0, 40), lab = (PLAT.filter(function (x) { return x[0] === pf; })[0] || [0, pf])[1] + ': ' + document.getElementById('pl-ln').value.trim();
      B().api('pipeLinkSave', { code: cd, platform: pf, label: lab }).then(function (r) { if (r && r.ok) { S.made = r.code; toast('Link made'); load(true); } else toast((r && r.error) || 'Couldn\'t save.'); }); return; }
    if (a === 'wsave') { var wu = document.getElementById('pl-wu').value.trim(); B().api('pipeWebinarSave', { url: wu }).then(function (r) { toast(r && r.ok ? 'Webinar link saved' : (r && r.error) || 'Couldn\'t save.'); if (r && r.ok) load(true); }); return; }
    if (a === 'wsess') { var wt = document.getElementById('pl-wt').value, wm = document.getElementById('pl-wm').value.trim(); act('pipeWebinarSave', { session_at: wt ? new Date(wt).toISOString() : '', meet: wm }, 'Session saved: it shows on maystone.uk/webinar now'); return; }
    if (a === 'won') { var on = !(S.data.webinar && S.data.webinar.on); act('pipeWebinarSave', { on: on }, on ? 'Webinar button now showing after people apply' : 'Webinar button hidden'); return; }
    if (a === 'wcopy') { var w = S.data.webinar || {}, k = pl.getAttribute('data-v'), v = k === 'key' ? w.key : k === 'hook' ? w.hook : wPrompt(w);
      if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { toast(k === 'key' ? 'Key copied' : k === 'hook' ? 'Address copied' : 'Prompt copied'); }, function () { toast('Copy blocked here'); }); return; }
    if (a === 'note') { act('pipeNote', { id: S.open, notes: document.getElementById('pl-notes').value }, 'Notes saved'); return; }
    var idEl = t.closest && t.closest('[data-id]'); if (idEl) { openP(idEl.getAttribute('data-id')); return; }
    var st = t.closest && t.closest('.st'); if (st && S.el && S.el.contains(st)) { var s = +st.getAttribute('data-s'); S.F.stage = S.F.stage === s ? -1 : s; render(); }
  }

  function mount(el) {
    if (!document.getElementById('pl-css')) { var c = document.createElement('style'); c.id = 'pl-css'; c.textContent = CSS; document.head.appendChild(c); }
    if (S.el !== el) { S.el = el; el.addEventListener('click', onClick); }
    render(); load(!!S.data);
    if (!S.timer) S.timer = setInterval(function () { if (S.el && S.el.offsetParent && !document.hidden) load(true); }, 60000);
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.getElementById('pl-dr')) { drawer().classList.remove('open'); S.open = null; } });
  window.MSPipeline = { mount: mount };
})();
