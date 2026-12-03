/* Objection finder (3 Dec 2026). Type a few words or tap one; the comeback shows. No microphone, nothing stored, nothing sent.
   Every line below comes from Maystone's own scripts: Academy Call 1 / Call 2 objections, Sales Sessions 07 + 08 (trades),
   and the 3 Dec Nuvora set (reception sidesteps + owner overturns, claude/systems/nuvora-objections.md). Add new ones to the lists, nothing else changes. */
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
    ["What's it regarding?", "reception what's it regarding what is it regarding what's this regarding what's this about what is this about what's it about in regards to what's this in reference to what is this in reference what's the nature of what are you calling about what's the call about", "it's about new patient enquiries, the ones that come in after hours or when you're flat out. i've got one quick question for the owner on how they get followed up. is she in today?", "Give the real reason straight away. Reps who state their reason for calling get a 2.1x higher success rate (Gong). Never dodge it."],
    ["Is she expecting your call?", "reception expecting your call expecting you is she expecting is he expecting do they know you does she know you does he know you have you spoken before have you worked with us", "no, she isn't, i'll be straight with you, this is my first call. it's about how new patient enquiries get followed up. could you put me through for two minutes, or when's she normally free?", "Never say they're expecting you. Being honest with reception keeps the door open for the next call."],
    ["Who's calling?", "reception who's calling who is calling who is this who's this where are you calling from what company who are you with who do you work for may i ask who", "it's [your name] from maystone, we work with nuvora scaling. who am i speaking to?", "Answer straight, then get their name and use it. They're the one who puts you through next time."],
    ["Can I take a message?", "reception take a message leave a message pass it on pass on a message i'll let her know i'll let him know give her a message give him a message i'll tell her you called", "you're a star, thank you. the message is: someone called about getting more of your enquiries booked in. what's the best time to catch her myself? i don't want to leave you chasing her.", "Take the help, then ask for a name and a time. Log them with Call back – decision-maker."],
    ["She's not in / with a patient", "reception she's not in he's not in not in today not in at the moment she's out he's out with a patient with a client in treatment in a treatment in a procedure not available unavailable she's off he's off on holiday not here", "no worries at all. when's she normally between patients: first thing, lunchtime or end of the day?", "Ask for help directly. People guess about half as many others will say yes to a direct ask as really do (Flynn & Lake, 2008). Log the time."],
    ["We don't take sales calls", "reception sales calls solicitation soliciting solicitors vendors we don't accept no sales not taking don't do cold calls do not call take us off remove us don't call again do not call us", "completely get it, you must get loads. i'll be quick and honest: we help clinics book more of the enquiries they already get. is there an email or a set time the owner prefers for this kind of thing?", "Don't argue with a policy. Ask for the route the owner prefers. If they ask not to be called, mark it and move on."],
    ["I handle that / I'm the manager", "reception i handle i'm the manager i am the manager office manager practice manager clinic manager you can talk to me i deal with i make those decisions i look after i'm in charge", "perfect, then you're exactly who i should be talking to. quick one: when someone enquires after hours or while you're with patients, how fast do they usually get a call back?", "A manager who decides counts as getting through: tap Owner or manager. Pitch them properly."],
    ["She won't be interested", "reception won't be interested wouldn't be interested she's not interested he's not interested doesn't deal with not something she not something he she wouldn't he wouldn't", "that's fair, you know her better than me. who looks after getting new patients booked in? that's really who this is for.", "Don't fight it. Find who owns bookings, or ask the 'full?' question."],
    ["How much is it?", "owner how much what does it cost what's it cost the cost price pricing what do you charge your fee how expensive", "depends on the clinic, fred goes through it properly. part of it's results-based, so it's worth the 15 mins.", "Never give prices or say 'you pay nothing'. Give the reason, then ask for the time."],
    ["We've already got a marketing agency", "owner agency marketing team marketing company marketing person marketing guy in house in-house our own marketing someone does our marketing", "makes sense. are they calling enquiries back within 5 minutes? that's usually where bookings get lost. worth a look with fred.", "Stat: 50.1% of new patient enquiries to US aesthetic practices booked an appointment (Liine 2024 benchmark, 145,000+ leads). Industry figure, not Nuvora's results."],
    ["We already use software / Podium", "owner podium crm software automated automation we have a system booking system text back chatbot boulevard mindbody vagaro zenoti", "nice, so the tools are there. the question is whether every enquiry gets a person calling them back fast. how quick is that usually?", "Agree, then ask about speed. Replying within the hour made a lead about 7x more likely to qualify (Harvard Business Review, 2011)."],
    ["Just send me an email", "owner send me an email send an email email me send it over send me some info send me information send me something email it send me the info send it to our email info email general email", "can do, but it's easier to see it for your clinic. 15 mins with fred, then you decide. does [day] work?", "Get the email AND a time. Use Owner not in – email for the template."],
    ["Can you text me?", "owner text me send me a text send a text can you text", "i can't text from this line, but i can email you. what's the best address? and is [day] good for 15 mins with fred?", "We can't text US numbers yet. Email instead."],
    ["Not interested", "owner not interested no thank you no thanks we're good we are good we're okay we're fine not for us we're all set we're set", "no worries. last thing: are you fully booked, or is there room for more?", "Two clear no's: thank them, log it, move on. In one study only 12% of aesthetics enquiries got a reply the same day (RealSelf 2015, via Modern Aesthetics)."],
    ["Too busy", "owner busy bad time not a good time call back later call me back in a meeting in the middle of no time swamped slammed", "totally get it, when's a quieter time? I'll book it in for then.", "Respect it and get a time. Two set times beat 'whenever suits'."],
    ["They say they're full", "owner fully booked booked up we're full we are full no availability no space no room at capacity pretty full booked out", "is that across everything, or are there treatments with a bit more space?", "Full often means full on cheaper treatments. Find the gap."],
    ["Tried it before / burned by agencies", "owner tried that tried this before tried it before didn't work doesn't work been burned got burned waste of money bad experience never works heard it all before", "that's fair, and it's exactly why it's performance-based: 15 booked appointments in 30 days, or you don't pay their monthly fee. what went wrong last time?", "Agree they were right to be careful, then ask what went wrong and listen."],
    ["No budget / too expensive", "owner no budget can't afford too expensive money's tight money is tight tight right now not in the budget can't spend", "fair, and that's why it's performance-based: 15 booked appointments in 30 days, or you don't pay their monthly fee. worth seeing what that'd look like for you?", "Never discount or promise results. Lean on the performance basis."],
    ["Need to check with my partner", "owner talk to my partner business partner run it by my husband my wife co-owner other owner", "makes sense. can they jump on the call with fred too? what day suits you both?", "Get both decision-makers on the call with Fred."],
    ["How did you get my number?", "owner how did you get my number where did you get my number how did you get this number where'd you get", "it's on your google listing. if you'd rather we didn't call again, i'll take you off our list now.", "Straight answer. If they ask to be removed, mark Do not call."],
    ["Is this a sales call?", "owner is this a sales call are you selling what are you selling is this sales telemarketing are you a salesperson", "it is, i'll be honest. we help clinics book more of the enquiries they already get, performance-based. can i ask you one quick question and you tell me if it's relevant?", "Own it. Honesty buys you the next 30 seconds."]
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
