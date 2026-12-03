/* Live help for the Nuvora dialler (3 Dec 2026).
   While a call is connected it listens to the CLINIC'S side only (the Twilio call's remote audio), turns it into text with a
   free speech-to-text model that runs inside the rep's own browser (Whisper tiny, downloaded once, ~40 MB), and when it hears
   an objection it pops up the answer from the objection finder (objections.js). Practice calls listen to the rep's mic instead,
   so you can test it by saying an objection out loud.
   No audio is ever recorded or sent. The words it heard from the clinic are saved with the call when the rep taps Save,
   so we can see which reception lines get through (Learn.gs in the dialler). Reps say the monitoring line on the call themselves.
   Off by default; each rep switches it on on their own laptop. If anything fails, the call carries on as normal. */
(function () {
  var LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js';
  var MODEL = 'Xenova/whisper-tiny.en';
  var KEY = 'maystone.nvlive';
  // What the clinic might say -> which objection-finder answer to show. Names must match objections.js (NUVORA).
  var TRIG = [
    ['Just send me an email', ['send me an email', 'send an email', 'email me', 'send it over', 'send me some info', 'send me information', 'send me something', 'email it', 'send me the info']],
    ['We\'ve already got a marketing agency', ['agency', 'marketing team', 'marketing company', 'marketing person', 'marketing guy', 'in house', 'in-house', 'our own marketing', 'someone does our marketing']],
    ['They say they\'re full', ['fully booked', 'booked up', 'we\'re full', 'we are full', 'no availability', 'no space', 'no room', 'at capacity', 'pretty full']],
    ['Not interested', ['not interested', 'no thank you', 'no thanks', 'we\'re good', 'we are good', 'we\'re okay', 'we\'re fine']],
    ['Too busy', ['busy', 'with a patient', 'bad time', 'not a good time', 'call back later', 'call me back', 'in a meeting', 'in the middle of']],
    ['How much is it?', ['how much', 'what does it cost', 'what\'s it cost', 'the cost', 'price', 'pricing', 'what do you charge', 'your fee', 'how expensive']]
  ];
  var S = { full: [], on: false, worker: null, ready: false, loading: false, pct: 0, ctx: null, proc: null, src: null, mic: null, buf: null, n: 0, busy: false, timer: null, last: {}, heard: '', err: '' };
  try { S.on = localStorage.getItem(KEY) === 'on'; } catch (e) {}
  var canRun = function () { return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' && !(window.matchMedia && matchMedia('(pointer:coarse)').matches && innerWidth < 800); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---- matching (kept separate so it can be tested on its own) ----
  function norm(t) { return ' ' + String(t || '').toLowerCase().replace(/[’`]/g, '\'').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' '; }
  function match(text) {
    var t = norm(text), hits = [];
    TRIG.forEach(function (tr) { if (tr[1].some(function (p) { return t.indexOf(' ' + p + ' ') > -1 || (p.indexOf(' ') > -1 && t.indexOf(p) > -1); })) hits.push(tr[0]); });
    return hits;
  }

  // ---- UI ----
  var css = false;
  function addCss() {
    if (css) return; css = true;
    var s = document.createElement('style');
    s.textContent = '.nvl{margin:10px 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center}.nvl label{display:flex;gap:8px;align-items:center;font-weight:700;min-height:44px;cursor:pointer}.nvl input{width:20px;height:20px}.nvl small{color:var(--soft);flex:1 1 100%}' +
      '.nvl-pop{position:fixed;right:16px;bottom:16px;z-index:9999;max-width:min(420px,calc(100vw - 32px));background:var(--card,#fff);color:inherit;border:2px solid var(--accent,#e0531f);border-radius:14px;padding:12px 40px 12px 14px;box-shadow:0 12px 32px rgba(0,0,0,.25);animation:nvlIn .2s ease-out}' +
      '.nvl-pop b{display:block;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--accent,#e0531f)}.nvl-pop p{margin:4px 0 0;font-size:16px;line-height:1.45}.nvl-pop small{display:block;margin-top:6px;opacity:.75}.nvl-pop button{position:absolute;top:6px;right:6px;width:32px;height:32px;border:0;background:transparent;color:inherit;font-size:20px;cursor:pointer}' +
      '@keyframes nvlIn{from{transform:translateY(12px);opacity:0}to{transform:none;opacity:1}}@media (prefers-reduced-motion:reduce){.nvl-pop{animation:none}}';
    document.head.appendChild(s);
  }
  function status() {
    if (!canRun()) return 'Live help needs a laptop with up-to-date Chrome.';
    if (S.err) return 'Live help stopped: ' + S.err + '. Calls work as normal.';
    if (!S.on) return 'Listens to the clinic on this laptop and pops up the answer when they push back. No audio is recorded; what the clinic said is saved with the call so we learn which lines work.';
    if (S.loading) return 'Getting live help ready (one-off download)… ' + Math.round(S.pct) + '%';
    if (!S.ready) return 'Live help is on. It gets ready when you open a call.';
    if (S.ctx) return 'Listening… ' + (S.heard ? '“' + S.heard.slice(-90) + '”' : '');
    return 'Live help is ready. It listens while you\'re connected.';
  }
  function paint() { document.querySelectorAll('[data-nvl-status]').forEach(function (e) { e.textContent = status(); }); document.querySelectorAll('[data-nvl-on]').forEach(function (e) { e.checked = S.on; e.disabled = !canRun(); }); }
  function html() {
    addCss();
    return '<div class="nvl"><label><input type="checkbox" data-nvl-on' + (S.on ? ' checked' : '') + (canRun() ? '' : ' disabled') + '> Live help</label><small data-nvl-status>' + esc(status()) + '</small></div>';
  }
  document.addEventListener('change', function (e) {
    if (!e.target.matches || !e.target.matches('[data-nvl-on]')) return;
    S.on = e.target.checked; S.err = ''; try { localStorage.setItem(KEY, S.on ? 'on' : 'off'); } catch (x) {}
    if (S.on) load(); else stop();
    paint();
  });
  function pop(name) {
    var o = window.MSObj && MSObj.sets.nuvora.filter(function (x) { return x[0] === name; })[0]; if (!o) return;
    addCss();
    var slot = document.querySelector('[data-nvhint]');   // the dialling panel, under Ringing / the timer
    if (slot) {
      slot.innerHTML = '<b>' + esc(o[0]) + '</b><span class="nvh">' + esc('“' + o[2] + '”') + '</span>' + (o[3] ? '<small>' + esc(o[3]) + '</small>' : '');
      slot.hidden = false; slot.style.animation = 'none'; void slot.offsetWidth; slot.style.animation = ''; clearTimeout(S.hintT); S.hintT = setTimeout(function () { slot.hidden = true; }, 25000);
      return;
    }
    var old = document.querySelector('.nvl-pop'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'nvl-pop'; d.setAttribute('role', 'status');
    d.innerHTML = '<b>' + esc(o[0]) + '</b><p>' + esc('“' + o[2] + '”') + '</p>' + (o[3] ? '<small>' + esc(o[3]) + '</small>' : '') + '<button type="button" aria-label="Close">×</button>';
    d.querySelector('button').onclick = function () { d.remove(); };
    document.body.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.remove(); }, 25000);
  }

  // ---- the speech-to-text model, in a background worker so the call never stutters ----
  function load() {
    if (S.worker || !canRun()) return;
    S.loading = true; S.pct = 0; paint();
    var src = 'import { pipeline, env } from "' + LIB + '";\n' +
      'env.allowLocalModels = false;\nlet asr = null;\n' +
      'self.onmessage = async (e) => { const m = e.data;\n' +
      ' if (m.type === "load") { try { asr = await pipeline("automatic-speech-recognition", "' + MODEL + '", { dtype: "q8", device: "wasm", progress_callback: (p) => { if (p.status === "progress") self.postMessage({ type: "progress", p: p.progress }); } }); self.postMessage({ type: "ready" }); } catch (err) { self.postMessage({ type: "error", error: String(err && err.message || err) }); } }\n' +
      ' if (m.type === "asr") { try { const t0 = performance.now(); const r = await asr(m.audio); self.postMessage({ type: "text", text: r.text || "", ms: performance.now() - t0 }); } catch (err) { self.postMessage({ type: "text", text: "", error: String(err && err.message || err) }); } }\n};';
    try {
      S.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), { type: 'module' });
    } catch (e) { S.loading = false; S.err = 'this browser can\'t run it'; paint(); return; }
    S.worker.onmessage = function (e) {
      var m = e.data;
      if (m.type === 'progress') { S.pct = Math.max(S.pct, m.p || 0); paint(); }
      else if (m.type === 'ready') { S.ready = true; S.loading = false; paint(); }
      else if (m.type === 'error') { S.loading = false; S.err = 'couldn\'t load (' + m.error + ')'; kill(); paint(); }
      else if (m.type === 'text') { S.busy = false; S.lastMs = m.ms; heard(m.text); }
    };
    S.worker.onerror = function (e) { S.loading = false; S.err = 'couldn\'t load'; kill(); paint(); };
    S.worker.postMessage({ type: 'load' });
  }
  function kill() { try { S.worker && S.worker.terminate(); } catch (e) {} S.worker = null; S.ready = false; }
  function heard(text) {
    text = String(text || '').trim(); if (!text || !S.ctx) return;
    S.heard = (S.heard + ' ' + text).slice(-300); S.full.push(text); paint();
    var now = Date.now();
    match(text).forEach(function (name) { if (!S.last[name] || now - S.last[name] > 25000) { S.last[name] = now; pop(name); } });
  }

  // ---- audio: 16 kHz mono, a 4-second window every 2.5 seconds, quiet bits skipped ----
  var RATE = 16000, WIN = 4 * RATE, STEP = 2500;
  function listen(stream) {
    stop(true);
    if (!S.on || !stream || !canRun()) return;
    if (!S.worker) load();
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: RATE });
      var src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain();
      mute.gain.value = 0; src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
      S.buf = new Float32Array(WIN); S.n = 0;
      proc.onaudioprocess = function (e) {
        var d = e.inputBuffer.getChannelData(0), b = S.buf; if (!b) return;
        if (d.length >= b.length) { b.set(d.subarray(d.length - b.length)); } else { b.copyWithin(0, d.length); b.set(d, b.length - d.length); }
        S.n += d.length;
      };
      S.ctx = ctx; S.src = src; S.proc = proc; S.heard = ''; S.last = {}; S.full = [];
      if (ctx.state === 'suspended') ctx.resume();
      S.timer = setInterval(send, STEP);
      paint();
    } catch (e) { S.err = 'couldn\'t hear the call'; stop(true); paint(); }
  }
  function send() {
    if (!S.ready || S.busy || !S.buf || S.n < RATE) return;
    var a = S.buf.slice(Math.max(0, WIN - Math.min(S.n, WIN))), sum = 0;
    for (var i = 0; i < a.length; i += 4) sum += a[i] * a[i];
    if (Math.sqrt(sum / (a.length / 4)) < 0.008) return;   // silence: skip (stops the model inventing words)
    S.busy = true; S.worker.postMessage({ type: 'asr', audio: a }, [a.buffer]);
  }
  function stop(keepModel) {
    clearInterval(S.timer); S.timer = null;
    try { S.proc && (S.proc.onaudioprocess = null); S.src && S.src.disconnect(); S.proc && S.proc.disconnect(); } catch (e) {}
    try { S.ctx && S.ctx.close(); } catch (e) {}
    try { S.mic && S.mic.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    S.ctx = S.src = S.proc = S.mic = S.buf = null; S.n = 0; S.busy = false; S.heard = '';
    if (!keepModel && !S.on) kill();
    var p = document.querySelector('.nvl-pop'); if (p && !keepModel) p.remove();
    paint();
  }
  // Called by the dialler
  function onCall(tx) { if (!S.on) return; try { var st = tx && tx.getRemoteStream && tx.getRemoteStream(); if (st) listen(st); } catch (e) {} }
  function onPractice() {
    if (!S.on || !navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (st) { listen(st); S.mic = st; }).catch(function () {});
  }
  if (S.on && canRun()) setTimeout(load, 3000);   // warm up after the page has loaded
  window.MSLive = { transcript: function () { return S.full.join(' ').replace(/\s+/g, ' ').trim().slice(0, 5000); }, clear: function () { S.full = []; }, html: html, onCall: onCall, onPractice: onPractice, stop: function () { stop(true); }, match: match, state: S };
})();
