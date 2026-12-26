/* Maystone portal – team board + first-week progress (24 Dec 2026). Backend: onbBoard (portal-script/Onboard.gs).
 * New starters see only their own progress (pass / one to beat / fast track). Everyone else sees this week's board with the
 * new starters on it. If the backend doesn't know onbBoard yet, nothing shows and the page is as it was. */
(function () {
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var last = null, at = 0, busy = null;
  function css() {
    if (document.getElementById('bd-css')) return;
    var st = document.createElement('style'); st.id = 'bd-css';
    st.textContent = '.bd{border:1px solid rgba(255,255,255,.1);border-radius:22px;padding:20px;margin:0 0 16px;color:#F5F0E7;background:radial-gradient(70% 90% at 95% 0,rgba(255,106,43,.22),transparent 60%),#0B1A2E}' +
      '.bd h3{margin:0;font:700 20px/1.2 var(--head,sans-serif);color:#fff}.bd p{margin:4px 0 0;color:#B4C0D0;font-size:14px}.bd-b{margin-top:18px}.bd-l{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:#DCE3EC}.bd-l b{color:#fff;font-size:20px}' +
      '.bd-t{position:relative;height:14px;border-radius:99px;background:rgba(255,255,255,.12);margin:8px 0 0}.bd-t i{position:absolute;inset:0 auto 0 0;border-radius:99px;background:linear-gradient(90deg,#E2551C,#FF8A4C)}.bd-t u{position:absolute;top:-3px;bottom:-3px;width:2px;background:#fff;opacity:.8}' +
      '.bd-k{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:10px;font-size:13px;color:#B4C0D0}.bd-k b{color:#fff}.bd-k .hit{color:#5FE0A4}' +
      '.bd-r{display:grid;grid-template-columns:28px minmax(0,1fr) repeat(3,minmax(48px,auto));gap:10px;align-items:center;padding:11px 0;border-top:1px solid rgba(255,255,255,.09)}.bd-r.h{border:0;padding:12px 0 4px;font-size:12px;color:#B4C0D0}.bd-r span{text-align:right;font-variant-numeric:tabular-nums}.bd-r span:nth-child(1),.bd-r span:nth-child(2){text-align:left}.bd-r.me{background:rgba(255,106,43,.14);border-radius:12px;padding-left:8px;padding-right:8px}.bd-r b{color:#fff}' +
      '.bd-new{display:inline-block;margin:0 0 2px;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:#FF6A2B;color:#14100C}.bd-r small{display:block;color:#B4C0D0;font-size:12px}';
    document.head.appendChild(st);
  }
  function mine(d) {
    var x = d.me, b = d.bars, max = b.fast[0];
    if (x.waiting) return '<section class="bd"><h3>Your first week hasn\'t started yet</h3><p>It starts once your agreement is signed and your leads unlock. Get through the training while you wait, so you hit the ground running.</p></section>';
    var bar = function (label, n, pass, beat, fast) { return '<div class="bd-b"><div class="bd-l"><span>' + label + '</span><b>' + n + '</b></div><div class="bd-t" role="img" aria-label="' + n + ' of ' + pass + ' ' + label.toLowerCase() + '"><i style="width:' + Math.min(100, n / fast * 100) + '%"></i>' + [pass, beat].map(function (m) { return m && m < fast ? '<u style="left:' + m / fast * 100 + '%"></u>' : ''; }).join('') + '</div></div>'; };
    var key = function (t, c, v) { var hit = x.calls >= c && (!v || x.convos >= v); return '<span class="' + (hit ? 'hit' : '') + '">' + (hit ? '✓ ' : '') + '<b>' + c + '</b> ' + t + '</span>'; };
    var late = x.day > 7, need = [Math.max(0, b.pass[0] - x.calls), Math.max(0, b.pass[1] - x.convos)];
    var gap = [need[0] ? need[0] + ' more call' + (need[0] === 1 ? '' : 's') : '', need[1] ? need[1] + ' more conversation' + (need[1] === 1 ? '' : 's') : ''].filter(String).join(' and ');
    return '<section class="bd"><h3>' + (late ? 'You\'re in the trial zone' : 'Your first week · day ' + x.day + ' of 7') + '</h3><p>' +
      (late ? 'Your first week is up and you didn\'t reach the pass. If there\'s a good reason, email harvey@maystone.uk and we\'ll look at it.' : gap ? gap + ' to pass. You move up as soon as you hit it.' : 'You\'ve hit the pass. It updates within about 10 minutes.') + '</p>' +
      bar('Calls', x.calls, b.pass[0], b.beat, Math.max(max, b.beat)) + bar('People you\'ve spoken to', x.convos, b.pass[1], 0, b.fast[1]) +
      '<div class="bd-k">' + key('calls + ' + b.pass[1] + ' conversations: pass', b.pass[0], b.pass[1]) + key('calls: the one to beat', b.beat) + key('calls + ' + b.fast[1] + ' conversations: fast track', b.fast[0], b.fast[1]) + '</div></section>';
  }
  function team(d, short) {
    var rows = short ? d.rows.slice(0, 5) : d.rows;
    return '<section class="bd"><h3>Calls this week</h3><p>Resets every Monday. New starters are in their first week, going for ' + d.bars.pass[0] + ' calls and ' + d.bars.pass[1] + ' conversations.</p>' +
      (rows.length ? '<div class="bd-r h"><span></span><span>Rep</span><span>Calls</span><span>Spoke to</span><span>Booked</span></div>' + rows.map(function (r, i) {
        return '<div class="bd-r' + (r.me ? ' me' : '') + '"><span>' + (i + 1) + '</span><span><b>' + esc(r.name) + (r.me ? ' (you)' : '') + '</b>' + (r.isNew ? ' <em class="bd-new" style="font-style:normal">New</em><small>First week: ' + r.first.calls + ' of ' + d.bars.pass[0] + ' calls</small>' : '') + '</span><span><b>' + r.calls + '</b></span><span>' + r.convos + '</span><span>' + r.demos + '</span></div>'; }).join('')
        : '<p style="margin-top:14px">No calls logged yet this week.</p>') + '</section>';
  }
  function load(force) {
    var B = window.MSBridge || {}; if (!B.api) return Promise.resolve(null);
    if (!force && last && Date.now() - at < 60000) return Promise.resolve(last);
    return busy || (busy = B.api('onbBoard', {}).then(function (r) { busy = null; if (r && r.ok && (r.mode === 'new' ? r.me : r.rows) && r.bars) { last = r; at = Date.now(); return r; } return null; }).catch(function () { busy = null; return null; }));
  }
  function draw(el, tab, d) {
    var main = el.querySelector('#ms-main'); if (!main || !d) return;
    var old = main.querySelector('#bd-box'); if (old) old.remove();
    var box = document.createElement('div'); box.id = 'bd-box';
    if (d.mode === 'new') {
      // their own week only: hide the team's numbers, feed and board until they've passed
      ['.dx-ticker', '.dx-podium', '.dx-chase', '.ms-podium', '.ms-list', '.cz-days'].forEach(function (q) { main.querySelectorAll(q).forEach(function (n) { n.hidden = true; n.style.display = 'none'; }); });
      main.querySelectorAll('.dx-panel').forEach(function (n) { var h = n.querySelector('h3'); if (h && /^(the race|team feed)$/i.test(h.textContent.trim())) n.style.display = 'none'; });
      main.querySelectorAll('.dx-stat').forEach(function (n) { if (/on the board|book a preview to get on it/.test(n.textContent)) n.style.display = 'none'; });
      box.innerHTML = mine(d) + (tab === 'board' ? '<p class="note">The team board opens up once you\'ve passed your first week.</p>' : '');
    } else box.innerHTML = team(d, tab === 'home');
    var hero = tab === 'home' && main.querySelector('.dx-hero'), head = tab === 'board' && main.querySelector('.ms-phead');
    if (hero || head) (hero || head).insertAdjacentElement('afterend', box); else main.insertAdjacentElement('afterbegin', box);
  }
  /** Called after every rep page draw. */
  function after(el, tab, preview) {
    if (preview || (tab !== 'home' && tab !== 'board')) return;
    css(); if (last) draw(el, tab, last);
    load().then(function (d) { if (d && el.querySelector('.ms-nav.on[data-go="' + tab + '"]')) draw(el, tab, d); });
  }
  /** Admin Overview: the same board, full list. */
  function admin(box) {
    if (!box) return; css(); if (last && last.mode === 'team') box.innerHTML = team(last);
    load().then(function (d) { if (d && d.mode === 'team') box.innerHTML = team(d); });
  }
  window.MSBoard = { after: after, admin: admin, _t: { mine: mine, team: team } };
})();
