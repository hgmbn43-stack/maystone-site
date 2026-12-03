/* Live help for the Nuvora dialler (3 Dec 2026).
   While a call is connected it listens to BOTH sides (the clinic = the Twilio call's remote audio, the rep = their mic on the
   call), turns them into text with a free speech-to-text model that runs inside the rep's own browser (Whisper tiny, downloaded
   once, ~40 MB), and when the clinic pushes back it shows the answer in the dialling panel. Practice calls listen to the mic
   (counted as the clinic) so you can test it by saying an objection out loud.
   After hang-up it pre-fills the Notes box (objections heard, times mentioned, names) and keeps a "Clinic: / Rep:" transcript
   that is saved with the call when the rep taps Save. No audio is ever recorded or sent. Reps say the monitoring line themselves.
   Answers can come in versions from the dialler sheet (Answers tab, picked by results: Learn.gs); otherwise objections.js.
   Off by default; each rep switches it on on their own laptop. If anything fails, the call carries on as normal. */
(function () {
  var LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/transformers.min.js';
  var MODEL = 'Xenova/whisper-tiny.en';
  var KEY = 'maystone.nvlive';
  // What the clinic might say -> which answer to show. Names must match objections.js (NUVORA) and the Answers tab.
  var TRIG = [
    ['Just send me an email', ['send me an email', 'send an email', 'email me', 'send it over', 'send me some info', 'send me information', 'send me something', 'email it', 'send me the info']],
    ['We\'ve already got a marketing agency', ['agency', 'marketing team', 'marketing company', 'marketing person', 'marketing guy', 'in house', 'in-house', 'our own marketing', 'someone does our marketing']],
    ['They say they\'re full', ['fully booked', 'booked up', 'we\'re full', 'we are full', 'no availability', 'no space', 'no room', 'at capacity', 'pretty full']],
    ['Not interested', ['not interested', 'no thank you', 'no thanks', 'we\'re good', 'we are good', 'we\'re okay', 'we\'re fine']],
    ['Too busy', ['busy', 'with a patient', 'bad time', 'not a good time', 'call back later', 'call me back', 'in a meeting', 'in the middle of']],
    ['How much is it?', ['how much', 'what does it cost', 'what\'s it cost', 'the cost', 'price', 'pricing', 'what do you charge', 'your fee', 'how expensive']]
  ];
  var S = { lines: [], pops: [], answers: null, on: false, worker: null, ready: false, loading: false, pct: 0, ctx: null, src: {}, mic: null, timer: null, last: {}, heard: '', err: '', busy: false, queue: [], prev: '' };
  try { S.on = localStorage.getItem(KEY) === 'on'; } catch (e) {}
  var canRun = function () { return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' && !(window.matchMedia && matchMedia('(pointer:coarse)').matches && innerWidth < 800); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---- matching + note writing (kept separate so they can be tested on their own) ----
  function norm(t) { return ' ' + String(t || '').toLowerCase().replace(/[’`]/g, '\'').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' '; }
  function match(text) {
    var t = norm(text), hits = [];
    TRIG.forEach(function (tr) { if (tr[1].some(function (p) { return t.indexOf(' ' + p + ' ') > -1 || (p.indexOf(' ') > -1 && t.indexOf(p) > -1); })) hits.push(tr[0]); });
    return hits;
  }
  var DAY = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|tonight|this afternoon|this morning|next week|later today)';
  var TIME_RE = new RegExp('\\b(?:' + DAY + '(?:\\s+(?:morning|afternoon|evening))?(?:\\s+(?:after|before|at|around|about|from)\\s+\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a\\.m\\.|p\\.m\\.|o\'clock)?)?|(?:after|before|at|around|about)\\s+\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a\\.m\\.|p\\.m\\.|o\'clock))', 'gi');
  var NAME_RE = /\b(?:my name is|this is|it's|speak to|speak with|ask for|talk to|the owner is|owner's name is)\s+(?:dr\.?\s+|doctor\s+)?([A-Z][a-z]{1,15})/g;
  var NOT_NAMES = /^(Glow|The|This|That|It|We|You|Our|Just|Not|Yes|No|Okay|Sorry|Hi|Hello|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Nuvora|Maystone|Fred)$/;
  function note(lines) {
    var objs = [], times = [], names = [];
    lines.forEach(function (l) {
      if (l.who === 'clinic') match(l.text).forEach(function (o) { if (objs.indexOf(o) === -1) objs.push(o); });
      (l.text.match(TIME_RE) || []).forEach(function (t) { t = t.trim().toLowerCase(); if (times.indexOf(t) === -1) times.push(t); });
      var m; NAME_RE.lastIndex = 0; while ((m = NAME_RE.exec(l.text))) { if (!NOT_NAMES.test(m[1]) && names.indexOf(m[1]) === -1) names.push(m[1]); }
    });
    if (!lines.length) return '';
    var parts = ['[auto]'];
    parts.push(objs.length ? 'Pushback: ' + objs.join('; ') + '.' : 'No pushback heard.');
    if (times.length) parts.push('Times mentioned: ' + times.slice(0, 3).join(', ') + '.');
    if (names.length) parts.push('Names heard: ' + names.slice(0, 3).join(', ') + '.');
    return parts.join(' ').slice(0, 300);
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
    if (!S.on) return 'Listens to the call on this laptop, pops up the answer when they push back and writes your notes. No audio is recorded; the words are saved with the call so we learn what works.';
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
  // Which version of an answer to show: from the Answers tab (weights set each night by results), else objections.js.
  function answerFor(name) {
    var vs = (S.answers || []).filter(function (a) { return a.obj === name && a.text; });
    if (vs.length) {
      var tot = vs.reduce(function (s, a) { return s + (a.weight > 0 ? a.weight : 1); }, 0), r = Math.random() * tot;
      for (var i = 0; i < vs.length; i++) { r -= vs[i].weight > 0 ? vs[i].weight : 1; if (r <= 0) return { id: vs[i].id, name: name, text: vs[i].text, tip: vs[i].note || '' }; }
      var z = vs[vs.length - 1]; return { id: z.id, name: name, text: z.text, tip: z.note || '' };
    }
    var o = window.MSObj && MSObj.sets.nuvora.filter(function (x) { return x[0] === name; })[0];
    return o ? { id: '', name: o[0], text: o[2], tip: o[3] } : null;
  }
  function pop(name) {
    var o = answerFor(name); if (!o) return;
    S.pops.push(o.id || name);
    addCss();
    var slot = document.querySelector('[data-nvhint]');   // the dialling panel, under Ringing / the timer
    if (slot) {
      slot.innerHTML = '<b>' + esc(o.name) + '</b><span class="nvh">' + esc('“' + o.text + '”') + '</span>' + (o.tip ? '<small>' + esc(o.tip) + '</small>' : '');
      slot.hidden = false; slot.style.animation = 'none'; void slot.offsetWidth; slot.style.animation = ''; clearTimeout(S.hintT); S.hintT = setTimeout(function () { slot.hidden = true; }, 25000);
      return;
    }
    var old = document.querySelector('.nvl-pop'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'nvl-pop'; d.setAttribute('role', 'status');
    d.innerHTML = '<b>' + esc(o.name) + '</b><p>' + esc('“' + o.text + '”') + '</p>' + (o.tip ? '<small>' + esc(o.tip) + '</small>' : '') + '<button type="button" aria-label="Close">×</button>';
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
      ' if (m.type === "asr") { try { const t0 = performance.now(); const r = await asr(m.audio); self.postMessage({ type: "text", who: m.who, text: r.text || "", ms: performance.now() - t0 }); } catch (err) { self.postMessage({ type: "text", who: m.who, text: "", error: String(err && err.message || err) }); } }\n};';
    try {
      S.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), { type: 'module' });
    } catch (e) { S.loading = false; S.err = 'this browser can\'t run it'; paint(); return; }
    S.worker.onmessage = function (e) {
      var m = e.data;
      if (m.type === 'progress') { S.pct = Math.max(S.pct, m.p || 0); paint(); }
      else if (m.type === 'ready') { S.ready = true; S.loading = false; paint(); pump(); }
      else if (m.type === 'error') { S.loading = false; S.err = 'couldn\'t load (' + m.error + ')'; kill(); paint(); }
      else if (m.type === 'text') { S.busy = false; S.lastMs = m.ms; heard(m.who, m.text); pump(); }
    };
    S.worker.onerror = function () { S.loading = false; S.err = 'couldn\'t load'; kill(); paint(); };
    S.worker.postMessage({ type: 'load' });
  }
  function kill() { try { S.worker && S.worker.terminate(); } catch (e) {} S.worker = null; S.ready = false; S.busy = false; S.queue = []; }
  var JUNK = /^(\[.*\]|\(.*\)|you\.?|thank you\.?|thanks\.?|bye\.?|\.+)$/i;   // what the model invents on noise
  function heard(who, text) {
    text = String(text || '').trim(); if (!text || JUNK.test(text) || !S.ctx) return;
    S.lines.push({ who: who, text: text });
    if (who !== 'clinic') return;
    S.heard = (S.heard + ' ' + text).slice(-300); paint();
    var now = Date.now(), both = S.prev + ' ' + text;   // the end of the last bit too, so a phrase cut in half still counts
    S.prev = text.split(/\s+/).slice(-6).join(' ');
    match(both).forEach(function (name) { if (!S.last[name] || now - S.last[name] > 25000) { S.last[name] = now; pop(name); } });
  }

  // ---- audio: 16 kHz mono per side, sent in pieces of up to 6 s every 2.5 s, quiet bits skipped, clinic first ----
  var RATE = 16000, MAXS = 6 * RATE, STEP = 2500;
  function tap(ctx, stream, who) {
    var src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain();
    mute.gain.value = 0; src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
    var side = { who: who, src: src, proc: proc, chunks: [], n: 0 };
    proc.onaudioprocess = function (e) {
      var d = e.inputBuffer.getChannelData(0); side.chunks.push(new Float32Array(d)); side.n += d.length;
      while (side.n > MAXS) side.n -= side.chunks.shift().length;   // keep at most 6 s waiting
    };
    S.src[who] = side;
  }
  function listen(clinic, rep) {
    stop(true);
    if (!S.on || !clinic || !canRun()) return;
    if (!S.worker) load();
    try {
      var ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: RATE });
      S.ctx = ctx; S.src = {}; S.heard = ''; S.last = {}; S.lines = []; S.pops = []; S.queue = []; S.prev = '';
      tap(ctx, clinic, 'clinic'); if (rep) tap(ctx, rep, 'rep');
      if (ctx.state === 'suspended') ctx.resume();
      S.timer = setInterval(collect, STEP);
      paint();
    } catch (e) { S.err = 'couldn\'t hear the call'; stop(true); paint(); }
  }
  function collect() {
    ['clinic', 'rep'].forEach(function (who) {
      var side = S.src[who]; if (!side || side.n < RATE) return;
      var a = new Float32Array(side.n), o = 0; side.chunks.forEach(function (c) { a.set(c, o); o += c.length; }); side.chunks = []; side.n = 0;
      var sum = 0; for (var i = 0; i < a.length; i += 4) sum += a[i] * a[i];
      if (Math.sqrt(sum / (a.length / 4)) < 0.008) return;   // silence: skip (stops the model inventing words)
      S.queue.push({ who: who, audio: a });
    });
    while (S.queue.length > 4) { var r = S.queue.findIndex(function (q) { return q.who === 'rep'; }); S.queue.splice(r > -1 ? r : 0, 1); }   // falling behind: drop the rep's side first
    pump();
  }
  function pump() {
    if (!S.ready || S.busy || !S.worker || !S.queue.length) return;
    S.queue.sort(function (x, y) { return (x.who === 'clinic' ? 0 : 1) - (y.who === 'clinic' ? 0 : 1); });
    var j = S.queue.shift(); S.busy = true; S.worker.postMessage({ type: 'asr', who: j.who, audio: j.audio }, [j.audio.buffer]);
  }
  function stop(keepModel) {
    clearInterval(S.timer); S.timer = null;
    Object.keys(S.src || {}).forEach(function (k) { var s = S.src[k]; try { s.proc.onaudioprocess = null; s.src.disconnect(); s.proc.disconnect(); } catch (e) {} });
    try { S.ctx && S.ctx.close(); } catch (e) {}
    try { S.mic && S.mic.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    S.ctx = S.mic = null; S.src = {}; S.queue = []; S.heard = '';
    if (!keepModel && !S.on) kill();
    var p = document.querySelector('.nvl-pop'); if (p && !keepModel) p.remove();
    paint();
  }
  // Called by the dialler
  function onCall(tx) {
    if (!S.on) return;
    try { var cl = tx && tx.getRemoteStream && tx.getRemoteStream(), me = tx && tx.getLocalStream && tx.getLocalStream(); if (cl) listen(cl, me || null); } catch (e) {}
  }
  function onPractice() {
    if (!S.on || !navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (st) { listen(st, null); S.mic = st; }).catch(function () {});
  }
  if (S.on && canRun()) setTimeout(load, 3000);   // warm up after the page has loaded
  window.MSLive = {
    transcript: function () { return S.lines.map(function (l) { return (l.who === 'rep' ? 'Rep: ' : 'Clinic: ') + l.text; }).join('\n').slice(0, 5000); },
    autoNote: function () { return note(S.lines); },
    pops: function () { return S.pops.slice(0, 20).join(','); },
    clear: function () { S.lines = []; S.pops = []; },
    setAnswers: function (list) { S.answers = Array.isArray(list) ? list : null; },
    html: html, onCall: onCall, onPractice: onPractice, stop: function () { stop(true); }, match: match, note: note, state: S
  };
})();
