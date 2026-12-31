/* Maystone portal – partner view (2 Dec 2026). What a "Partner – Nuvora" login sees: ONLY the Nuvora side.
 * Bookings (mark held / no-show / closed + cash), today + weekly stats, calendar of booked calls, lead upload, call notes, statement.
 * The dialler script decides what a partner may see and do (partner_ in Nuvora.gs); this file only draws it. */
(function () {
  var API = window.NV_API || '';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var B = function () { return window.MSBridge || {}; };
  var toast = function (h, ok) { if (B().toast) B().toast(h, ok); };
  var cap = function (s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); };
  var gbp = function (n) { n = Number(n || 0); return '£' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  var usd = function (n) { return '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var P = { root: null, tab: 'bookings', preview: false, me: null, bookings: null, home: null, leads: null, st: null, filter: 'todo', open: null, up: null, q: '', timer: null };
  function call(action, data) {
    var body = Object.assign({ action: action, session: B().session ? B().session() : '' }, data || {}); if (P.preview) body.asPartner = true;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: 'Couldn\'t reach Maystone. Check your connection.' }; });
  }
  var CSS = '.pt{max-width:1040px;margin:0 auto;padding:8px 0 60px}.pt h1{font:700 26px/1.2 var(--head);margin:0}.pt-sub{color:var(--muted);margin:6px 0 0;font-size:15px}' +
    '.pt-prev{margin:0 0 14px;padding:10px 14px;border-radius:10px;background:#FFF6E0;border:1px solid #F0D48A;color:#5A4300;font-size:14px}' +
    '.pt-tabs{display:flex;gap:8px;overflow-x:auto;margin:18px 0 16px;padding-bottom:4px;-webkit-overflow-scrolling:touch}.pt-tabs button{flex:0 0 auto;min-height:44px;padding:10px 16px;border-radius:999px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink);font:600 15px/1 var(--body);cursor:pointer}.pt-tabs button.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}' +
    '.pt-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:16px}.pt-tile{border:1px solid var(--line);border-radius:14px;padding:14px;background:var(--bg)}.pt-tile small{display:block;color:var(--muted);font-size:13px}.pt-tile b{font:700 24px/1.2 var(--head);font-variant-numeric:tabular-nums}' +
    '.pt-chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}.pt-chips button{min-height:38px;padding:6px 14px;border-radius:999px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink);font:600 14px/1 var(--body);cursor:pointer}.pt-chips button.on{background:var(--accent);border-color:var(--accent);color:#fff}' +
    '.pt-card{border:1px solid var(--line);border-radius:16px;background:var(--bg);padding:16px;margin-bottom:10px}.pt-card h3{margin:0;font:700 17px/1.3 var(--head)}.pt-row{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.pt-row>div{min-width:0;flex:1 1 60%}.pt-row>.pt-st{flex:0 1 auto;max-width:42%;white-space:normal;text-align:center}.pt-meta{color:var(--muted);font-size:14px;margin-top:4px}' +
    '.pt-st{display:inline-block;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;white-space:nowrap;background:#E6EEF8;color:#1D3F6E}.pt-st.Held{background:#E8F5EE;color:#14532D}.pt-st.Closed{background:#14532D;color:#fff}.pt-st.No-show{background:#FDECEA;color:#7A1A12}.pt-st.due{background:#FFF4DB;color:#7A4B00}.pt-st.Cancelled,.pt-st.Rescheduled{background:var(--chip);color:var(--soft)}' +
    '.pt-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.pt-acts button{min-height:44px;padding:8px 16px;border-radius:12px;border:1px solid var(--line-2);background:var(--bg);color:var(--ink);font:600 15px/1 var(--body);cursor:pointer}.pt-acts button.go{background:var(--good);border-color:var(--good);color:#fff}.pt-acts button:disabled{opacity:.5}' +
    '.pt-brief{margin-top:12px;border-top:1px solid var(--line);padding-top:12px;font-size:14px;display:grid;gap:6px}.pt-brief b{color:var(--soft);font-weight:600}.pt-in{width:100%;min-height:44px;padding:10px 12px;border:1px solid var(--line-2);border-radius:10px;font:16px var(--body);background:var(--bg);color:var(--ink);box-sizing:border-box}textarea.pt-in{min-height:80px}' +
    '.pt-table{width:100%;border-collapse:collapse;font-size:15px}.pt-table th{text-align:left;color:var(--muted);font-weight:600;font-size:13px;padding:8px 10px;border-bottom:1px solid var(--line)}.pt-table td{padding:10px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}.pt-table .n{text-align:right}.pt-scroll{overflow-x:auto}' +
    '.pt-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--good);margin-right:6px}.pt-day{font:700 15px var(--head);margin:18px 0 8px}.pt-slot{display:flex;gap:12px;padding:10px 12px;border:1px solid var(--line);border-radius:12px;margin-bottom:6px;background:var(--bg)}.pt-slot time{font-weight:700;min-width:52px;font-variant-numeric:tabular-nums}' +
    '.pt-empty{color:var(--muted);padding:24px 0;text-align:center}.pt-h2{font:700 18px var(--head);margin:22px 0 10px}.pt-note{color:var(--muted);font-size:13px;margin-top:8px}.pt-total{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-top:2px solid var(--ink);font-weight:700;margin-top:6px}.pt-link{background:none;border:0;padding:0;color:var(--accent);font:600 14px var(--body);cursor:pointer;text-decoration:underline}';
  var TABS = [['bookings', 'Bookings'], ['stats', 'Today & this week'], ['calendar', 'Calendar'], ['leads', 'Leads & notes'], ['statement', 'Statement']];
  function shell() {
    var n = (P.bookings || []).filter(todo).length;
    P.root.innerHTML = '<style>' + CSS + '</style><div class="pt">' + (P.preview ? '<p class="pt-prev"><b>Preview.</b> This is what the partner login sees. Nothing you press here is saved.</p>' : '') +
      '<h1>' + esc((P.me && P.me.partner) || 'Nuvora Scaling') + ' × Maystone</h1><p class="pt-sub">Booked calls, results and what\'s owed. Updated live.</p>' +
      '<div class="pt-tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" data-ptab="' + t[0] + '" class="' + (P.tab === t[0] ? 'on' : '') + '">' + t[1] + (t[0] === 'bookings' && n ? ' (' + n + ')' : '') + '</button>'; }).join('') + '</div><div id="pt-body"></div></div>';
    draw();
  }
  function body() { return P.root.querySelector('#pt-body'); }
  function todo(b) { return b.result === 'Booked' && b.at < Date.now(); }
  function draw() { ({ bookings: drawBookings, stats: drawStats, calendar: drawCal, leads: drawLeads, statement: drawSt })[P.tab](); }
  function loading(what) { body().innerHTML = '<p class="pt-empty">Loading ' + what + '…</p>'; }
  function fail(r) { body().innerHTML = '<p class="pt-empty">' + esc(r.error || 'Something went wrong.') + '</p>'; }

  /* ----- bookings ----- */
  function loadBookings(then) { call('nvpBookings').then(function (r) { if (r.ok) { P.bookings = r.bookings; } then && then(r); }); }
  var BRIEF = { spoke: 'Spoke to', dm: 'Decision maker joining', size: 'Clinic size', source: 'Gets patients from', agency: 'Current agency', room: 'Room for more', quiet: 'Quiet days', grow: 'Treatments to grow', why: 'What interested them', worries: 'Worries raised', contact: 'Best contact', temp: 'Temperature', brief: 'Brief for the call' };
  function drawBookings() {
    if (!P.bookings) { loading('bookings'); return loadBookings(function (r) { if (!r.ok) return fail(r); shell(); }); }
    var all = P.bookings, now = Date.now(), f = { todo: all.filter(todo), next: all.filter(function (b) { return b.at >= now && b.result === 'Booked'; }), held: all.filter(function (b) { return b.result === 'Held'; }),
      closed: all.filter(function (b) { return b.result === 'Closed'; }), noshow: all.filter(function (b) { return b.result === 'No-show'; }), all: all };
    var names = [['todo', 'Needs a result'], ['next', 'Coming up'], ['held', 'Held'], ['closed', 'Closed'], ['noshow', 'No-show'], ['all', 'All']];
    if (!f[P.filter]) P.filter = 'todo';
    var cash = f.closed.reduce(function (n, b) { return n + (Number(b.cash) || 0); }, 0);
    var h = '<div class="pt-tiles"><div class="pt-tile"><small>Booked so far</small><b>' + all.filter(function (b) { return b.result !== 'Cancelled' && b.result !== 'Rescheduled'; }).length + '</b></div><div class="pt-tile"><small>Held</small><b>' + (f.held.length + f.closed.length) + '</b></div><div class="pt-tile"><small>Closed</small><b>' + f.closed.length + '</b></div><div class="pt-tile"><small>First-month cash</small><b>' + gbp(cash) + '</b></div></div>' +
      '<div class="pt-chips">' + names.map(function (n) { return '<button type="button" data-pf="' + n[0] + '" class="' + (P.filter === n[0] ? 'on' : '') + '">' + n[1] + ' ' + f[n[0]].length + '</button>'; }).join('') + '</div>';
    h += f[P.filter].map(card).join('') || '<p class="pt-empty">' + (P.filter === 'todo' ? 'Nothing waiting for a result. Nice.' : 'Nothing here yet.') + '</p>';
    body().innerHTML = h;
  }
  function card(b) {
    var open = P.open === b.id, due = todo(b), past = b.at < Date.now();
    var h = '<div class="pt-card" data-bid="' + esc(b.id) + '"><div class="pt-row"><div><h3>' + esc(b.clinic) + '</h3><div class="pt-meta">' + esc(b.uk) + ' UK' + (b.theirs ? ' · ' + esc(b.theirs) + ' their time' : '') + '</div><div class="pt-meta">' + esc([b.owner, [b.city, b.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')) + ' · booked by ' + esc(cap(b.by)) + '</div></div>' +
      '<span class="pt-st ' + (due ? 'due' : esc(b.result)) + '">' + (due ? 'Needs a result' : esc(b.result) + (b.result === 'Closed' && b.cash !== '' ? ' ' + gbp(b.cash) : '')) + '</span></div>';
    if (past && b.result !== 'Cancelled' && b.result !== 'Rescheduled') {
      h += '<div class="pt-acts">' + (b.result !== 'Held' ? '<button type="button" data-res="Held" class="go">✓ Held</button>' : '') + (b.result !== 'No-show' ? '<button type="button" data-res="No-show">No-show</button>' : '') +
        '<button type="button" data-close="1">' + (b.result === 'Closed' ? 'Change cash' : '£ Closed') + '</button>' + (b.result !== 'Booked' ? '<button type="button" data-res="Booked">Undo</button>' : '') + '</div>' +
        '<div data-cash hidden style="margin-top:12px"><label style="font-size:14px;font-weight:600">First-month cash collected (£)<input class="pt-in" data-cashin inputmode="decimal" placeholder="e.g. 1200" value="' + (b.cash !== '' ? esc(b.cash) : '') + '" style="margin-top:6px"></label><div class="pt-acts"><button type="button" class="go" data-res="Closed">Save as Closed</button><button type="button" data-close="0">Cancel</button></div></div>';
    }
    h += '<div style="margin-top:10px"><button type="button" class="pt-link" data-more="1">' + (open ? 'Hide details' : 'Details & notes') + '</button></div>';
    if (open) {
      var br = Object.keys(BRIEF).filter(function (k) { return b.brief && b.brief[k]; }).map(function (k) { return '<div><b>' + BRIEF[k] + ':</b> ' + esc(b.brief[k]) + '</div>'; }).join('');
      h += '<div class="pt-brief">' + (b.phone ? '<div><b>Clinic phone:</b> <a href="tel:' + esc(b.phone) + '">' + esc(b.phone) + '</a></div>' : '') + (b.email ? '<div><b>Email:</b> ' + esc(b.email) + '</div>' : '') + (b.website ? '<div><b>Website:</b> ' + esc(b.website) + '</div>' : '') +
        (br || '') + (b.notes ? '<div><b>Rep\'s call notes:</b> ' + esc(b.notes) + '</div>' : '') +
        '<label style="font-weight:600;margin-top:6px">What happened on the call<textarea class="pt-in" data-after style="margin-top:6px">' + esc(b.after) + '</textarea></label><label style="font-weight:600">Next step<input class="pt-in" data-next value="' + esc(b.next) + '" style="margin-top:6px"></label>' +
        '<div class="pt-acts"><button type="button" data-savenotes="1">Save notes</button></div>' + (b.markedAt ? '<div class="pt-note">Last marked ' + esc(b.markedAt) + '</div>' : '') + '</div>';
    }
    return h + '</div>';
  }
  function mark(b, data, btn) {
    if (btn) { btn.disabled = true; }
    call('nvpMark', Object.assign({ id: b.id }, data)).then(function (r) {
      if (!r.ok) { if (btn) btn.disabled = false; return toast('<b>' + esc(r.error || 'Not saved') + '</b>', false); }
      toast('<b>' + esc(r.dry ? 'Preview: would save ' + r.would : (r.message || 'Saved')) + '</b>', true);
      if (r.dry) { b.result = data.result; if (data.result === 'Closed') b.cash = Number(String(data.cash).replace(/[£,\s]/g, '')) || 0; else b.cash = ''; if (data.after != null) b.after = data.after; if (data.next != null) b.next = data.next; return shell(); }
      P.st = null; P.home = null; loadBookings(function () { shell(); });
    });
  }

  /* ----- today + weeks ----- */
  function statTable(rows, live) {
    if (!rows.length) return '<p class="pt-empty">No calls yet.</p>';
    var tot = { dials: 0, talked: 0, booked: 0, held: 0, closed: 0, mins: 0 }; rows.forEach(function (r) { Object.keys(tot).forEach(function (k) { tot[k] += r[k] || 0; }); });
    var row = function (r, b) { var t = b ? 'th' : 'td'; return '<tr><' + t + '>' + (live && r.onCall ? '<span class="pt-dot" title="On a call"></span>' : '') + esc(cap(r.name)) + '</' + t + '><td class="n">' + r.dials + '</td><td class="n">' + r.talked + '</td><td class="n">' + r.booked + '</td><td class="n">' + r.held + '</td><td class="n">' + r.closed + '</td><td class="n">' + r.mins + '</td></tr>'; };
    return '<div class="pt-scroll"><table class="pt-table"><thead><tr><th>Rep</th><th class="n">Dials</th><th class="n">Talked</th><th class="n">Booked</th><th class="n">Held</th><th class="n">Closed</th><th class="n">Talk mins</th></tr></thead><tbody>' + rows.map(function (r) { return row(r); }).join('') + row(Object.assign({ name: 'Total' }, tot), true) + '</tbody></table></div>';
  }
  function drawStats() {
    if (!P.home) { loading('stats'); return call('nvpHome').then(function (r) { if (!r.ok) return fail(r); P.home = r; if (P.tab === 'stats') drawStats(); }); }
    var h = P.home;
    body().innerHTML = '<div class="pt-tiles"><div class="pt-tile"><small>Leads not yet called</small><b>' + h.leadsLeft + '</b></div><div class="pt-tile"><small>Leads on the list</small><b>' + h.leadsTotal + '</b></div></div>' +
      '<h2 class="pt-h2">Live today</h2>' + statTable(h.today, true) + '<h2 class="pt-h2">This week (from Mon ' + esc(h.weekOf) + ')</h2>' + statTable(h.week) + '<h2 class="pt-h2">Last week (from Mon ' + esc(h.lastWeekOf) + ')</h2>' + statTable(h.lastWeek) +
      '<p class="pt-note">Booked = calls booked that week. Held and Closed = calls that took place that week, from the results you mark. Refreshes every minute.</p>';
  }

  /* ----- calendar ----- */
  function drawCal() {
    if (!P.bookings) { loading('the calendar'); return loadBookings(function (r) { if (!r.ok) return fail(r); if (P.tab === 'calendar') drawCal(); }); }
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var up = P.bookings.filter(function (b) { return b.at >= today.getTime() && b.result !== 'Cancelled' && b.result !== 'Rescheduled'; }).sort(function (a, b) { return a.at - b.at; }), days = {}, order = [];
    up.forEach(function (b) { if (!days[b.day]) { days[b.day] = []; order.push(b.day); } days[b.day].push(b); });
    body().innerHTML = order.map(function (d) { var dt = new Date(days[d][0].at); return '<div class="pt-day">' + dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/London' }) + '</div>' +
      days[d].map(function (b) { return '<div class="pt-slot"><time>' + esc(b.time) + '</time><div><b>' + esc(b.clinic) + '</b><div class="pt-meta">' + esc([b.owner, b.theirs ? b.theirs + ' their time' : '', b.host, 'booked by ' + cap(b.by)].filter(Boolean).join(' · ')) + '</div></div></div>'; }).join(''); }).join('') ||
      '<p class="pt-empty">No calls booked from today onwards.</p>';
    body().insertAdjacentHTML('beforeend', '<p class="pt-note">Times are UK. Each booking is also in your Google Calendar with the rep\'s brief.</p>');
  }

  /* ----- leads: upload + notes ----- */
  function csv(text) {
    var rows = [], row = [], cur = '', q = false, i, c; text = String(text || '').replace(/^﻿/, '');
    for (i = 0; i < text.length; i++) { c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',' || c === '\t') { row.push(cur); cur = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(function (x) { return x.trim(); })) rows.push(row); row = []; } else cur += c; }
    row.push(cur); if (row.some(function (x) { return x.trim(); })) rows.push(row); return rows;
  }
  function drawLeads() {
    if (!P.leads) { loading('leads'); return call('nvpLeads').then(function (r) { if (!r.ok) return fail(r); P.leads = r.leads; if (P.tab === 'leads') drawLeads(); }); }
    var u = P.up, h = '<div class="pt-card"><h3>Upload this week\'s leads</h3><p class="pt-meta">A .csv file with a <b>Clinic</b> column and a <b>Phone</b> column (US numbers). Owner, Email, Website, City, State and Notes are used if they\'re there. Clinics already on the list are skipped.</p>' +
      '<div class="pt-acts"><label class="btn out" style="cursor:pointer">Choose a .csv file<input type="file" accept=".csv,text/csv,.tsv,.txt" data-file hidden></label></div>';
    if (u && u.error) h += '<p class="pt-note" style="color:var(--bad)">' + esc(u.error) + '</p>';
    if (u && u.sum) h += '<div class="pt-brief"><div><b>' + esc(u.name) + ':</b> ' + u.sum.add + ' new lead' + (u.sum.add === 1 ? '' : 's') + ' to add · ' + u.sum.dupes + ' already on the list · ' + u.sum.bad + ' left out</div>' +
      (u.sum.badRows && u.sum.badRows.length ? '<div>' + u.sum.badRows.slice(0, 5).map(function (x) { return 'Row ' + x.row + ': ' + esc(x.clinic || x.phone || '') + ' (' + esc(x.why) + ')'; }).join('<br>') + '</div>' : '') +
      (u.sum.ignored && u.sum.ignored.length ? '<div class="pt-note">Columns not used: ' + esc(u.sum.ignored.join(', ')) + '</div>' : '') +
      (u.sum.done || u.sum.dry ? '<div><b>' + esc(u.sum.message) + '</b></div>' : '<div class="pt-acts"><button type="button" class="go" data-upgo="1"' + (u.sum.add ? '' : ' disabled') + '>Add ' + u.sum.add + ' leads</button><button type="button" data-upno="1">Cancel</button></div>') + '</div>';
    h += '</div><h2 class="pt-h2">Call notes</h2><input class="pt-in" data-q placeholder="Search a clinic…" value="' + esc(P.q) + '" style="margin-bottom:10px">';
    var q = P.q.toLowerCase(), list = P.leads.filter(function (l) { return !q || String(l.clinic).toLowerCase().indexOf(q) !== -1; }).slice(0, 60);
    h += '<div id="pt-leadlist">' + (list.map(function (l) { return '<div class="pt-card" data-lid="' + esc(l.id) + '" style="cursor:pointer"><div class="pt-row"><div><h3>' + esc(l.clinic) + '</h3><div class="pt-meta">' + esc([[l.city, l.state].filter(Boolean).join(', '), l.tries + ' call' + (l.tries === 1 ? '' : 's'), l.rep ? 'rep: ' + cap(l.rep) : ''].filter(Boolean).join(' · ')) + '</div></div><span class="pt-st">' + esc(l.status) + '</span></div><div data-lbody></div></div>'; }).join('') || '<p class="pt-empty">No called leads match.</p>') + '</div>';
    body().innerHTML = h;
  }
  function openLead(cardEl) {
    var box = cardEl.querySelector('[data-lbody]'); if (box.innerHTML) { box.innerHTML = ''; return; }
    box.innerHTML = '<p class="pt-note">Loading notes…</p>';
    call('nvpLead', { id: cardEl.getAttribute('data-lid') }).then(function (r) {
      if (!r.ok) { box.innerHTML = '<p class="pt-note">' + esc(r.error) + '</p>'; return; }
      var l = r.lead, br = Object.keys(BRIEF).filter(function (k) { return l.brief && l.brief[k]; }).map(function (k) { return '<div><b>' + BRIEF[k] + ':</b> ' + esc(l.brief[k]) + '</div>'; }).join('');
      box.innerHTML = '<div class="pt-brief">' + (l.notes ? '<div><b>Rep\'s notes:</b> ' + esc(l.notes) + '</div>' : '<div class="pt-note">No notes written yet.</div>') + (l.spokeTo ? '<div><b>Spoke to:</b> ' + esc(l.spokeTo) + '</div>' : '') + (l.askFor ? '<div><b>Ask for:</b> ' + esc(l.askFor) + '</div>' : '') + (l.bestTime ? '<div><b>Best time for the owner:</b> ' + esc(l.bestTime) + '</div>' : '') +
        (l.callBack ? '<div><b>Call back:</b> ' + esc(l.callBack) + ' UK</div>' : '') + (l.booked ? '<div><b>Booked call:</b> ' + esc(l.booked) + ' UK' + (l.result ? ' (' + esc(l.result) + ')' : '') + '</div>' : '') + br + (l.nuvoraNotes ? '<div><b>Your notes on the lead:</b> ' + esc(l.nuvoraNotes) + '</div>' : '') +
        '<div><b>Calls:</b></div>' + (r.calls.map(function (c) { return '<div>' + esc(c.when) + ' · ' + esc(cap(c.rep)) + ' · ' + (c.secs ? Math.floor(c.secs / 60) + 'm ' + (c.secs % 60) + 's' : 'no answer') + (c.result ? ' · ' + esc(c.result) : '') + '</div>'; }).join('') || '<div class="pt-note">None logged.</div>') +
        '<div class="pt-note">Calls aren\'t recorded, so there\'s nothing to listen to: these are the reps\' written notes.</div></div>';
    });
  }

  /* ----- statement ----- */
  function drawSt() {
    if (!P.st) { loading('the statement'); return call('nvpStatement').then(function (r) { if (!r.ok) return fail(r); P.st = r; if (P.tab === 'statement') drawSt(); }); }
    var s = P.st, T = s.terms, fees = s.weeks.reduce(function (n, w) { return n + w.fee; }, 0), cut = s.months.reduce(function (n, m) { return n + m.cut; }, 0), cost = s.months.reduce(function (n, m) { return n + m.costShare; }, 0);
    var basis = T.basis === 'Held' ? 'held call' : 'booked call';
    body().innerHTML = '<div class="pt-tiles"><div class="pt-tile"><small>Call fees to date</small><b>' + gbp(fees) + '</b></div><div class="pt-tile"><small>' + T.pct + '% of first-month cash</small><b>' + gbp(cut) + '</b></div><div class="pt-tile"><small>Your half of calling costs</small><b>' + usd(cost) + '</b></div></div>' +
      '<h2 class="pt-h2">Weekly: ' + gbp(T.perCall) + ' per ' + basis + '</h2><div class="pt-scroll"><table class="pt-table"><thead><tr><th>Week from</th><th class="n">Booked</th><th class="n">Held</th><th class="n">No-show</th><th class="n">Closed</th><th class="n">Calls charged</th><th class="n">Owed</th></tr></thead><tbody>' +
      (s.weeks.map(function (w) { return '<tr><td>Mon ' + esc(w.label) + '</td><td class="n">' + w.booked + '</td><td class="n">' + w.held + '</td><td class="n">' + w.noShow + '</td><td class="n">' + w.closed + '</td><td class="n">' + w.calls + '</td><td class="n"><b>' + gbp(w.fee) + '</b></td></tr>'; }).join('') || '<tr><td colspan="7" class="pt-empty">Nothing yet.</td></tr>') + '</tbody></table></div>' +
      '<h2 class="pt-h2">Monthly: ' + T.pct + '% of first-month cash + calling costs</h2><div class="pt-scroll"><table class="pt-table"><thead><tr><th>Month</th><th class="n">Closes</th><th class="n">Cash collected</th><th class="n">' + T.pct + '% owed</th><th class="n">Call minutes</th><th class="n">Calling costs</th><th class="n">Your half</th></tr></thead><tbody>' +
      (s.months.map(function (m) { return '<tr><td>' + esc(m.label) + '</td><td class="n">' + m.closes + '</td><td class="n">' + gbp(m.cash) + '</td><td class="n"><b>' + gbp(m.cut) + '</b></td><td class="n">' + m.mins + '</td><td class="n">' + usd(m.costTotal) + '</td><td class="n"><b>' + usd(m.costShare) + '</b></td></tr>'; }).join('') || '<tr><td colspan="7" class="pt-empty">Nothing yet.</td></tr>') + '</tbody></table></div>' +
      '<p class="pt-note">' + esc(s.note) + ' Cash figures are the ones you mark on each closed call, checked against Stripe. This page is a running total, not an invoice.</p>';
  }

  /* ----- events ----- */
  function onClick(e) {
    var t = e.target, tb = t.closest('[data-ptab]'); if (tb) { P.tab = tb.getAttribute('data-ptab'); P.open = null; return shell(); }
    var pf = t.closest('[data-pf]'); if (pf) { P.filter = pf.getAttribute('data-pf'); return drawBookings(); }
    var c = t.closest('[data-bid]');
    if (c) { var b = (P.bookings || []).filter(function (x) { return x.id === c.getAttribute('data-bid'); })[0]; if (!b) return;
      if (t.closest('[data-more]')) { P.open = P.open === b.id ? null : b.id; return drawBookings(); }
      var cl = t.closest('[data-close]'); if (cl) { c.querySelector('[data-cash]').hidden = cl.getAttribute('data-close') !== '1'; if (cl.getAttribute('data-close') === '1') c.querySelector('[data-cashin]').focus(); return; }
      var rs = t.closest('[data-res]'); if (rs) { var d = { result: rs.getAttribute('data-res') }; if (d.result === 'Closed') { d.cash = c.querySelector('[data-cashin]').value; if (!(Number(String(d.cash).replace(/[£,\s]/g, '')) > 0)) return toast('<b>Add the first-month cash collected.</b>', false); } return mark(b, d, rs); }
      if (t.closest('[data-savenotes]')) return mark(b, { result: b.result, cash: b.cash, after: c.querySelector('[data-after]').value, next: c.querySelector('[data-next]').value }, t.closest('[data-savenotes]'));
      return; }
    if (t.closest('[data-upno]')) { P.up = null; return drawLeads(); }
    var go = t.closest('[data-upgo]'); if (go && P.up) { go.disabled = true; go.textContent = 'Adding…'; return call('nvpUpload', { head: P.up.head, rows: P.up.rows, commit: true }).then(function (r) { if (!r.ok) { P.up.error = r.error; P.up.sum = null; } else { P.up.sum = r; P.up.error = ''; P.leads = P.leads; P.home = null; } drawLeads(); }); }
    var ld = t.closest('[data-lid]'); if (ld && !t.closest('a')) return openLead(ld);
  }
  function onChange(e) {
    var f = e.target.closest('[data-file]'); if (!f || !f.files || !f.files[0]) return;
    var file = f.files[0]; if (file.size > 3e6) { P.up = { error: 'That file is too big (3 MB max).' }; return drawLeads(); }
    var rd = new FileReader(); rd.onload = function () { var rows = csv(rd.result); if (rows.length < 2) { P.up = { error: 'Couldn\'t read any rows from that file. Save it as .csv and try again.' }; return drawLeads(); }
      P.up = { name: file.name, head: rows[0], rows: rows.slice(1) }; drawLeads();
      call('nvpUpload', { head: P.up.head, rows: P.up.rows }).then(function (r) { if (!P.up) return; if (!r.ok) P.up.error = r.error; else P.up.sum = r; drawLeads(); }); };
    rd.readAsText(file);
  }
  function onInput(e) { if (!e.target.closest('[data-q]')) return; P.q = e.target.value; var pos = e.target.selectionStart; drawLeads(); var q = P.root.querySelector('[data-q]'); q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} }

  window.MSPartner = { ROLE: 'Partner – Nuvora', csv: csv,
    render: function (root, opt) {
      P.root = root; P.preview = !!(opt && opt.preview); root.innerHTML = '<p class="empty">Loading…</p>';
      if (!root._pt) { root._pt = true; root.addEventListener('click', onClick); root.addEventListener('change', onChange); root.addEventListener('input', onInput); }
      call('nvMe').then(function (m) {
        if (!m.ok || !m.partnerLogin) { root.innerHTML = '<p class="empty">' + esc(m.error || 'This login isn\'t set up for the partner view yet. Ask Harvey.') + '</p>'; return; }
        P.me = m; loadBookings(function () { shell(); });
        clearInterval(P.timer); P.timer = setInterval(function () { if (document.hidden || !P.root.isConnected) return; if (P.tab === 'stats') call('nvpHome').then(function (r) { if (r.ok) { P.home = r; if (P.tab === 'stats') drawStats(); } }); }, 60000);
      });
    } };
})();
