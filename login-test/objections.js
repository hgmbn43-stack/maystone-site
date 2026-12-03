/* Objection finder (3 Dec 2026). Type a few words or tap one; the comeback shows. No microphone, nothing stored, nothing sent.
   Every line below comes from Maystone's own scripts: Academy Call 1 / Call 2 objections, Sales Sessions 07 + 08 (trades),
   and Taiwo's setter guide + the dialler "What to say" panel (Nuvora). Add new ones to the lists, nothing else changes. */
(function () {
  var TRADES = [
    ['Not interested', 'not interested no thanks not for me not looking', 'Fair – is that websites in general, or just not right now?', 'Then one question that matters to them, or accept a real no. Two clear no\'s: thank them and move on.'],
    ['Busy / on a job / driving', 'busy on a job driving working tools no time', 'Then I\'ll be quick – can I just text you the free preview?', 'After a clear yes, ask when they\'ll look. Always leave with an email AND a time.'],
    ['I get plenty of work', 'plenty of work busy enough enough work full', 'Brilliant, that\'s the best position to be in. Honestly, the busy lads like it most, because they can pick the better jobs and charge properly. It\'s already built, so no harm having a look. Shall I send it over?', 'Don\'t argue, agree then switch from more work to better work. Angles: "Do you pick your jobs, or take whatever comes in?" / "Does it stay busy all year, or drop off after Christmas?"'],
    ['Word of mouth is enough', 'word of mouth recommendations referrals mates', 'You\'re right, and it clearly works. People recommended to you still look you up – would fewer pointless quotes help?', ''],
    ['I get calls like this all the time', 'calls like this all the time always get calls cold calls spam', 'I bet you do, and most want money upfront before you\'ve seen anything, right? Ours is already built from your own reviews. You see it first, no card details, nothing to sign.', ''],
    ['Send me an email', 'send me an email email me just email', 'Course, I\'ll send the preview link. What\'s the best email? And when are you free for 10 minutes to look at it with Harvey?', 'Get the time, not just the email.'],
    ['What do you want?', 'what do you want who is this what is this about', 'Fair question. I\'ve built a website for your business from your Google reviews. It\'s free to look at. Can I send it over?', 'If you hear this a lot, your reason is coming too late. Say what you\'ve built within 10 seconds.'],
    ['Who gave you my number?', 'who gave you my number how did you get my number gdpr', 'It\'s on your Google listing. If you\'d rather we didn\'t ring again, I\'ll take you off our list now.', ''],
    ['How much is it?', 'how much price cost what does it cost pricing', '£500 one-off with the first year\'s hosting, then £10 a month. Or £49 a month with nothing upfront – 12-month minimum, then 30 days\' notice.', 'Both prices in full, in one breath. Leaving out the £10 is a compliance fail. Only if they ask, then back to the preview: "look first, there\'s nothing to pay to see it."'],
    ['Is it a contract?', 'contract sign tied in minimum catch', 'There\'s nothing to sign today. The £500 one-off has no contract. The monthly is a 12-month minimum, then cancel any time with 30 days\' notice.', ''],
    ['Someone does it cheaper', 'cheaper cheap seen it cheaper less expensive price match', 'You might find cheaper – that\'s fine. What\'s one job worth to you?', 'No discounts. Never knock the other option.'],
    ['Doing it with AI / Wix / my mate', 'wix ai my mate making one already looking squarespace doing it myself', 'Fair play – how far have you got?', 'Then: "Put ours side by side, and keep yours if it\'s better." If a mate is making one: "If his is better, go with his. At least you\'ve got one to compare."'],
    ['I use Checkatrade', 'checkatrade trustatrader mybuilder bark rated people', 'Keep Checkatrade – this is the bit you own. Your Google reviews and your own site come with you if you ever leave.', 'Never knock Checkatrade.'],
    ['Will it get me leads / top of Google?', 'leads google top of google ranking seo more work', 'No – anyone who guarantees that isn\'t being straight. It makes the people who already look you up more likely to ring you direct.', 'Never promise jobs, leads or Google rankings.'],
    ['What if I say no?', 'what if i say no say no cancel take it down', 'Nothing. If you don\'t want it, just say and we\'ll take it down. We won\'t chase you.', ''],
    ['Who\'ll see it?', 'who will see it private public online live', 'It\'s not on Google and we don\'t share the link with anyone.', ''],
    ['No time to write a website', 'no time write content words photos', 'We write it all. You just check it and send your logo, photos and any badges through a quick form.', ''],
    ['Can it take bookings?', 'bookings booking calendar diary appointments', 'No booking calendar, no. It\'s built to get you calls, quote requests and WhatsApp photos straight to your phone.', ''],
    ['My wife / partner does all that', 'wife partner husband missus girlfriend boss', 'Is she about? I\'m happy to talk to her – or I\'ll send it to you and you can show her tonight.', 'Never message her number unless she says yes herself.'],
    ['Is this a scam?', 'scam fake legit real genuine trust', 'Fair question – I\'m not Google, there\'s nothing to pay and no card. This number\'s ours – ring it back any time.', ''],
    ['What\'s your company number?', 'company number limited ltd registered', 'Honest answer – we\'re not a limited company, so there\'s no company number. Maystone is the trading name of Harvey Matthews, based near Shoreham. You can ring this number back any time.', '']
  ];
  var NUVORA = [
    ['How much is it?', 'how much price cost pricing fee', 'depends on the clinic, fred goes through it properly. part of it\'s results-based, so it\'s worth the 15 mins.', 'Never say prices or "you pay nothing". Performance based: you don\'t pay the monthly fee until 15 are booked.'],
    ['We\'ve already got a marketing agency', 'agency marketing team already have in house', 'makes sense. are they calling enquiries back within 5 minutes? that\'s usually where bookings get lost. worth a look with fred.', ''],
    ['Just send me an email', 'send email just email', 'can do, but it\'s easier to see it for your clinic. 15 mins with fred, then you decide. does [day] work?', ''],
    ['Not interested', 'not interested no thanks', 'no worries. last thing: are you fully booked, or is there room for more?', 'If the answer\'s still no, thank them and log it.'],
    ['Too busy', 'busy no time', 'totally get it, when\'s a quieter time? I\'ll book it in for then.', ''],
    ['They say they\'re full', 'full fully booked no space no room', 'is that across everything, or are there treatments with a bit more space?', '']
  ];
  var SETS = { trades: TRADES, nuvora: NUVORA }, css = false;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function addCss() {
    if (css) return; css = true;
    var s = document.createElement('style');
    s.textContent = '.ob{margin:6px 0}.ob>summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center}.ob input{width:100%;box-sizing:border-box;min-height:44px;padding:8px 12px;font:inherit;border-radius:10px;border:1.5px solid rgba(128,128,128,.4);background:transparent;color:inherit;margin:4px 0 8px}' +
      '.ob-chips{display:flex;flex-wrap:wrap;gap:6px}.ob-chips button{font:inherit;font-size:13px;min-height:40px;padding:6px 12px;border-radius:999px;border:1.5px solid rgba(128,128,128,.4);background:transparent;color:inherit;cursor:pointer}.ob-chips button.on{border-color:var(--accent);background:rgba(224,83,31,.12)}' +
      '.ob-say{margin:8px 0 0;padding:10px 14px;border-radius:12px;border:1.5px solid var(--accent);background:rgba(224,83,31,.08)}.ob-say b{display:block;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--soft)}.ob-say p{margin:4px 0 0;font-size:15px;line-height:1.45}.ob-say small{display:block;margin-top:6px;color:var(--soft)}.ob-none{margin:6px 0 0;color:var(--soft);font-size:14px}';
    document.head.appendChild(s);
  }
  // score = how many typed words appear in the objection's name or keywords
  function find(set, q) {
    var list = SETS[set] || [], words = String(q || '').toLowerCase().split(/[^a-z0-9£]+/).filter(function (w) { return w.length > 1; });
    if (!words.length) return list.slice();
    var scored = list.map(function (o) {
      var hay = (o[0] + ' ' + o[1]).toLowerCase(), n = 0;
      words.forEach(function (w) { if (hay.indexOf(w) > -1) n++; });
      return { o: o, n: n };
    }).filter(function (x) { return x.n > 0; });
    scored.sort(function (a, b) { return b.n - a.n; });
    return scored.map(function (x) { return x.o; });
  }
  function html(set) {
    addCss();
    return '<details class="ob" data-ob="' + esc(set) + '"><summary>They said something? Find the answer</summary><input type="search" placeholder="Type a few words, e.g. cheaper, wix, busy" aria-label="Find an objection" autocomplete="off"><div class="ob-chips"></div><div class="ob-out" aria-live="polite"></div></details>';
  }
  function wire(root) {
    (root || document).querySelectorAll('details.ob:not([data-wired])').forEach(function (d) {
      d.setAttribute('data-wired', '1');
      var set = d.getAttribute('data-ob'), inp = d.querySelector('input'), chips = d.querySelector('.ob-chips'), out = d.querySelector('.ob-out'), cur = null;
      function show(o) {
        cur = o; chips.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-n') === o[0]); });
        out.innerHTML = '<div class="ob-say"><b>' + esc(o[0]) + '</b><p>' + esc('“' + o[2] + '”') + '</p>' + (o[3] ? '<small>' + esc(o[3]) + '</small>' : '') + '</div>';
      }
      function draw() {
        var r = find(set, inp.value);
        chips.innerHTML = r.map(function (o) { return '<button type="button" data-n="' + esc(o[0]) + '">' + esc(o[0]) + '</button>'; }).join('');
        out.innerHTML = r.length ? '' : '<p class="ob-none">Nothing matches. Try one word, e.g. "price" or "busy". If it\'s a new one, tell Harvey so it gets added.</p>';
        if (r.length && inp.value.trim()) show(r[0]);
      }
      chips.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var o = (SETS[set] || []).filter(function (x) { return x[0] === b.getAttribute('data-n'); })[0]; if (o) show(o); });
      inp.addEventListener('input', draw);
      d._draw = function () { if (d.open && !chips.children.length) draw(); };
      d.addEventListener('toggle', d._draw);
    });
  }
  // screens that build their HTML later (Nuvora call screen): wire the first time one is opened
  document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.matches && d.matches('details.ob:not([data-wired])')) { wire(d.parentNode); if (d._draw) d._draw(); } }, true);
  window.MSObj = { html: html, wire: wire, find: find, sets: SETS };
})();
