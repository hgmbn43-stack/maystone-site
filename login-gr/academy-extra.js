/* Maystone Academy – extra tracks (TEST COPY, 29 Nov 2026).
 * 1. Role training: one track per offer, shown only to reps on that offer (Nuvora for now).
 * 2. Sales skills: for everyone. How to sell, not what we sell.
 * Content only uses our own guides, our own call data or named research. No made-up stats.
 * Progress is kept on this device for now; it moves into AcademyContent.gs when this goes live.
 */
(function () {
  var PASS = 5;
  var MODS = [
    /* ---------------- Nuvora role track (from Taiwo's Nuvora Dialer Academy pack, 30 Nov 2026, + sourced research) ---------------- */
    { id: 'X-NV1', track: 'nuvora', n: 1, mins: 7, title: 'Why Nuvora and the offer', tagline: 'The problem clinics really have, the guarantee, and what you can and can\'t say.',
      anim: { title: 'Nuvora in a minute', scenes: [
        { k: 'title', big: 'Calling for Nuvora Scaling', sub: 'US aesthetic clinics · Fred & Taiwo do the selling', cap: 'In the evening you call for our partner, Nuvora Scaling. Your one job: get the clinic owner booked onto a call with Fred.' },
        { k: 'steps', title: 'The problem', items: ['Enquiries come in', 'Nobody calls them for hours', 'They go cold', 'The ones who book often don\'t turn up'], cap: 'Most clinics don\'t have a marketing problem. They have a follow-up problem.' },
        { k: 'steps', title: 'What Nuvora does', items: ['Runs the campaigns', 'Calls every enquiry within 5 minutes', 'Every patient pays a deposit before booking', '15 booked in 30 days, or no monthly fee'], cap: 'Nuvora carries the risk: 15 booked appointments in 30 days, or the clinic doesn\'t pay the monthly fee.' }
      ] },
      lesson: [
        { t: 'h', id: 'nv-prob', x: 'The problem clinics actually have' },
        { t: 'p', x: 'Most clinics don\'t have a marketing problem. They have a follow-up problem. Enquiries come in, nobody calls them back for hours, and they go cold. The ones who do book often don\'t turn up. And most agencies get paid every month whether any of that gets fixed or not.' },
        { t: 'h', id: 'nv-offer', x: 'The offer' },
        { t: 'list', x: ['Nuvora runs the campaigns.', 'Their team calls every enquiry within 5 minutes. A real person, not a bot.', 'Every patient pays a deposit before they\'re booked, so they turn up.', 'The guarantee: 15 booked appointments in 30 days, or the clinic doesn\'t pay Nuvora\'s monthly fee.'] },
        { t: 'mem', x: '15 booked appointments in 30 days, or no monthly fee.' },
        { t: 'p', x: 'Why they\'re that confident: they work the numbers backwards before promising anything (ad spend → cost per lead → leads that book → patients who turn up), so they know 15 is realistic before they put their fee on the line.' },
        { t: 'h', id: 'nv-proof', x: 'The only proof you can use' },
        { t: 'list', x: ['Renew Medi Clinic, Brighton: patients Nuvora booked have spent about £21,800, with around £20,000 more expected from one patient.', 'Alula Aesthetics added Nuvora\'s social media two weeks after signing up for campaigns.', 'They interview clinic owners across the US on their show: talknuvorascaling.com.'] },
        { t: 'tip', x: 'Never round results up and never make one up. Nuvora has no US campaign results yet: if asked, say most results so far are from UK clinics.' },
        { t: 'h', id: 'nv-who', x: 'Who\'s behind it' },
        { t: 'p', x: 'Taiwo started as a setter, so he knows your seat. He built Nuvora with his co-founder Fred, who takes the calls you book. They\'re early, growing fast and moving into the US, starting with clinics in Georgia.' },
        { t: 'h', id: 'nv-never', x: 'Never say' },
        { t: 'list', x: ['Any price, fee, setup cost, deposit amount or ad budget.', '"You pay nothing at all." (The guarantee covers the monthly fee only.)', 'Any result that isn\'t above, or any US results.', 'Anything about a patient\'s body or what they "need". Talk bookings, not appearance.', 'Prescription medicine brand names. Say "treatments" or "injectables".'] }
      ],
      quiz: [
        { q: 'What is the guarantee?', opts: ['15 booked appointments in 30 days, or no monthly fee', '15 leads or a refund', '10 patients in 60 days', 'Double your bookings'], a: 0, why: 'Exactly that, word for word.', topic: 'The offer' },
        { q: 'What problem do most clinics really have?', opts: ['Bad websites', 'Too many patients', 'Follow-up: enquiries go cold and people don\'t show', 'Prices too high'], a: 2, why: 'It\'s a follow-up problem, not a marketing problem.', topic: 'The problem clinics actually have' },
        { q: 'Why do patients turn up?', opts: ['Text reminders only', 'They pay a deposit before they\'re booked', 'Fred calls them', 'They get a discount'], a: 1, why: 'The deposit means they\'ve committed.', topic: 'The offer' },
        { q: 'A clinic asks for US results. You say:', opts: ['Make up a US clinic', '"Loads, trust me"', 'Hang up', 'Most results so far are from UK clinics'], a: 3, why: 'No US results yet. Never invent one.', topic: 'The only proof you can use' },
        { q: 'Can you say "you pay nothing at all"?', opts: ['Yes', 'Only if they push', 'No: the guarantee covers the monthly fee only', 'Only to the owner'], a: 2, why: 'It\'s the monthly fee they don\'t pay, not everything.', topic: 'Never say' },
        { q: 'They ask how much it costs. You:', opts: ['Say it depends on their treatments and Fred runs the numbers', 'Give a rough price', 'Say $500', 'Say it\'s free'], a: 0, why: 'Never a price. Fred covers it.', topic: 'Never say' }
      ] },
    { id: 'X-NV2', track: 'nuvora', n: 2, mins: 8, title: 'The call, step by step', tagline: 'The "new patients" opener, the reveal, and booking the owner with Fred.',
      anim: { title: 'A Nuvora call', scenes: [
        { k: 'chat', lines: [['rep', 'hi, i was just wondering, are you taking on any new patients at the moment?'], ['own', 'yes! what were you looking for?'], ['rep', 'perfect, that\'s actually why i\'m calling. i\'m not booking in myself, sorry to get your hopes up. my name\'s kyle, i\'m calling from nuvora.']], cap: 'Get the yes first, the way a patient would ask. Then reveal who you are in the very next sentence.' },
        { k: 'chat', lines: [['rep', 'and if you could fill those spaces, roughly how many more a month could you take?'], ['own', 'maybe twenty.'], ['rep', 'nice, so twenty more a month. that\'s exactly what we do: 15 booked appointments in 30 days, and if we don\'t hit 15 you don\'t pay our monthly fee.']], cap: 'Make them own the yes with a number. That number is their pain point, and it goes in your notes for Fred.' },
        { k: 'steps', title: 'Lock it in', items: ['Two times from the calendar', 'Owner on the call', 'Time in THEIR time zone', 'Email + mobile, brief, Save'], cap: 'Offer two times, confirm the owner will be on it, say the time in their time zone, take their email and mobile, then log it.' }
      ] },
      lesson: [
        { t: 'h', id: 'nv-before', x: 'Before you dial' },
        { t: 'list', x: ['Clinic name, city and the owner\'s name (if listed) in front of you. The dialler shows all of it.', 'Glance at their Instagram or website for 20 seconds: which treatments do they push?', 'Say every time in THEIR time zone, never UK time. The dialler shows their time.'] },
        { t: 'h', id: 'nv-steps', x: 'The call on one page' },
        { t: 'table', rows: [['Step', 'You say'], ['1. Opener', '"Hi, I was just wondering, are you taking on any new patients at the moment?"'], ['2. Reveal', '"Perfect, that\'s actually why I\'m calling. I\'m not booking in myself, sorry to get your hopes up. My name\'s [name], I\'m calling from Nuvora."'], ['3. Who is it?', '"Am I speaking to the owner?" or "Is that [owner name]?"'], ['4. Own the yes', '"And if you could fill those spaces, roughly how many more a month could you take?"'], ['5. Pitch', '"Nice, so [number] more a month. That\'s exactly what we do. We get you 15 booked appointments in 30 days, and if we don\'t hit 15, you don\'t pay our monthly fee. Every patient pays a deposit before they\'re booked, so they turn up."'], ['6. Logic close', '"So you\'ve got room for about [number], and you only pay us if we fill it. Is there any reason you wouldn\'t want to see how it works?"'], ['7. Book', '"Next step is a quick call with Fred, our co-founder. He\'ll show you exactly how it\'d work for [clinic]. Are you free [day] at [time] or [day] at [time]?"']] },
        { t: 'mem', x: 'Get the yes, reveal straight away, make them own a number, then two times with Fred.' },
        { t: 'tip', x: 'If their number is under 15, don\'t repeat it in the close. Say "you\'ve got room, and you only pay us if we fill it."' },
        { t: 'h', id: 'nv-rules-op', x: 'The one rule with the opener' },
        { t: 'p', x: 'Reveal who you are in the very next sentence after their answer. Never give a fake name, never ask about a treatment for yourself, and never let them book you in. If they start booking you, stop them and reveal.' },
        { t: 'h', id: 'nv-full', x: 'If they say they\'re full' },
        { t: 'say', x: 'oh nice, is that across everything, or are there treatments with a bit more space?' },
        { t: 'p', x: 'They name one: that\'s your yes, reveal and carry on. Genuinely full everywhere: "no worries, thanks anyway." Log it and set a call-back for about 60 days.' },
        { t: 'h', id: 'nv-recep', x: 'Reception' },
        { t: 'list', x: ['Be warm. They decide if you get through. Don\'t pitch them the whole offer.', '"It\'s about filling those spaces you\'ve got. Is the owner around for two minutes? It\'s quick."', 'With a patient / not in: "When\'s the best time to catch them between patients? And what\'s their first name, so I ask for the right person?"', 'Always leave with something: the owner\'s name, a time to call back, or a direct email.'] },
        { t: 'h', id: 'nv-lock', x: 'Locking it in (before you hang up)' },
        { t: 'list', x: ['"And it\'ll be you on the call? It\'s your calendar we\'d be filling, so Fred will want to speak to you directly."', 'Confirm out loud: "So that\'s [day] at [time] Eastern."', '"What\'s the best email and mobile for the invite?"', 'In the dialler: tap Booked, pick the slot, fill the brief (their number of spare slots goes in "What got them interested"), Save.'] }
      ],
      quiz: [
        { q: 'What\'s the opener?', opts: ['"Hi, I was just wondering, are you taking on any new patients at the moment?"', '"Hi, is the owner there?"', '"Can I talk to you about marketing?"', '"Do you want more clients?"'], a: 0, why: 'Ask it the way a patient would. They answer it all day.', topic: 'The call on one page' },
        { q: 'When do you say who you are?', opts: ['At the end', 'Only if asked', 'The very next sentence after their answer', 'After they book you in'], a: 2, why: 'Reveal straight away. Never keep up the patient act.', topic: 'The one rule with the opener' },
        { q: 'Why ask "how many more a month could you take?"', opts: ['To fill time', 'Their number is their pain point and goes in your notes for Fred', 'To sell more', 'It\'s required by law'], a: 1, why: 'They own the problem in their own words.', topic: 'The call on one page' },
        { q: 'They say "we\'re fully booked". First move?', opts: ['Hang up', 'Argue', 'Offer a discount', 'Ask if there are treatments with a bit more space'], a: 3, why: 'Most clinics have some treatment with space. That\'s your yes.', topic: 'If they say they\'re full' },
        { q: 'What time zone do you say times in?', opts: ['UK time', 'Whatever', 'Their time zone', 'GMT'], a: 2, why: 'Always their time. The dialler shows it.', topic: 'Before you dial' },
        { q: 'Reception says the owner\'s busy. You leave with:', opts: ['Owner\'s name, a call-back time, or a direct email', 'Nothing', 'A full pitch to reception', 'An argument'], a: 0, why: 'Always leave with something.', topic: 'Reception' }
      ] },
    { id: 'X-NV3', track: 'nuvora', n: 3, mins: 7, title: 'Objections: Acknowledge, Anchor, Ask', tagline: 'Every answer goes back to their yes.',
      anim: { title: 'Three moves', scenes: [
        { k: 'steps', title: 'Every objection', items: ['Acknowledge: "fair enough"', 'Anchor: back to their yes and their number', 'Ask: two times with Fred'], cap: 'Acknowledge, anchor it back to their yes, then ask for the booking again.' },
        { k: 'chat', lines: [['own', 'we already have an agency.'], ['rep', 'fair enough. you said you\'ve still got room for about twenty though. are they guaranteeing you bookings, or getting paid either way?']], cap: 'They already told you they have room. Use it.' }
      ] },
      lesson: [
        { t: 'h', id: 'ob-frame', x: 'The framework' },
        { t: 'list', x: ['Acknowledge. "Fair enough." "Totally get that." Never argue.', 'Anchor. Bring it back to their yes: "You said you\'ve got room for about [number]…" Answer in one line if it\'s a real question. If it needs more, it belongs on Fred\'s call.', 'Ask. Straight back to two times.'] },
        { t: 'tip', x: 'Not sure what\'s behind it? Ask: "Is that because of X or Y?" Then answer the real one. One try, then let it go: two clear no\'s and you thank them and log it.' },
        { t: 'h', id: 'ob-money', x: 'Money' },
        { t: 'table', rows: [['They say', 'You say'], ['"How much is it?"', '"It\'s performance based, so it depends on your treatments. Fred runs the numbers on the call. Either way, you don\'t pay our monthly fee until we\'ve booked you 15."'], ['"We don\'t have the budget."', '"Totally get it. That\'s why it\'s performance based. You\'ve got the space, and you don\'t pay our monthly fee until we\'ve filled 15 of it."'], ['"Am I locked into a contract?"', '"No long lock-in. Fred goes through the terms with you."']] },
        { t: 'h', id: 'ob-trust', x: 'Trust' },
        { t: 'table', rows: [['They say', 'You say'], ['"What\'s the catch?"', '"No catch. You\'ve got room, and we only get paid when we fill it. That\'s why we\'re picky about who we work with."'], ['"How can you guarantee 15?"', '"Three things: we run the campaigns, our team calls every enquiry within 5 minutes, and every patient pays a deposit before they\'re booked."'], ['"Why is someone from England calling?"', '"Good question. We\'re a UK agency working with clinics in the UK and now the US. We\'re starting with a handful in Georgia."'], ['"How did you get my number?"', '"Your clinic\'s listed publicly online. We\'re calling clinics that look like a good fit."'], ['"Are you a robot?"', '"Ha, no, very much a real person. Bit of an English accent though."']] },
        { t: 'h', id: 'ob-mkt', x: 'Marketing and past experience' },
        { t: 'table', rows: [['They say', 'You say'], ['"We already have an agency."', '"Fair enough. You said you\'ve still got room for about [number] though. Are they guaranteeing you bookings, or getting paid either way?"'], ['"We\'ve been burned by agencies."', '"Most agencies get paid whether you get patients or not. We don\'t get our monthly fee until you\'ve had your 15."'], ['"We tried ads, people didn\'t turn up."', '"That\'s exactly why every patient pays a deposit before they\'re booked."'], ['"We get leads, we just don\'t convert them."', '"That\'s exactly what we fix. Our team calls every enquiry within 5 minutes and books them in with a deposit."'], ['"My front desk is too busy."', '"That\'s the good bit. Our team calls and books every enquiry, so your front desk doesn\'t chase anyone."']] },
        { t: 'h', id: 'ob-brush', x: 'Brush-offs' },
        { t: 'table', rows: [['They say', 'You say'], ['"Send me an email."', '"Happy to, but you said you\'ve got space now, and it\'s quicker to show you. Fred can do [day] at [time] or [day] at [time]."'], ['"Call me in the new year."', '"Makes sense. Getting set up takes a couple of weeks, so a chat now means patients from January rather than February."'], ['"I need to think about it."', '"Fair enough. What\'s the main thing you\'d want to think through? The call with Fred is free, and that\'s where you get the answers."'], ['"Don\'t call me again."', '"Understood, I\'ll take you off our list." Tap Do not call straight away.']] },
        { t: 'p', x: 'The full objection bank (reception lines, fit questions and more) is in Taiwo\'s pack: nuvora-dialer-test.lovable.app → Script Pack / Objection Bank. Heard a new one? Post it in the Nuvora X Maystone group with what you said.' }
      ],
      quiz: [
        { q: 'The three moves are:', opts: ['Acknowledge, Anchor, Ask', 'Argue, push, close', 'Apologise, Agree, Accept', 'Ask, Ask, Ask'], a: 0, why: 'Acknowledge, anchor to their yes, ask for two times.', topic: 'The framework' },
        { q: 'What do you anchor every answer to?', opts: ['The price', 'Fred\'s name', 'Their yes: they have room and gave you a number', 'The weather'], a: 2, why: 'They told you they have room. Everything hangs off that.', topic: 'The framework' },
        { q: '"We already have an agency." Best reply?', opts: ['"Ours is better."', '"Are they guaranteeing you bookings, or getting paid either way?"', '"Fire them."', '"OK bye."'], a: 1, why: 'Anchor to their spare room and the guarantee.', topic: 'Marketing and past experience' },
        { q: '"How can you guarantee 15?"', opts: ['"Trust me"', '"We always do"', '"We can\'t really"', 'Campaigns + enquiries called within 5 minutes + deposits'], a: 3, why: 'Three concrete reasons.', topic: 'Trust' },
        { q: 'After two clear no\'s you:', opts: ['Keep pushing', 'Call back in 5 minutes', 'Thank them, log it, move on', 'Offer a discount'], a: 2, why: 'Pushing past a real no burns the lead and the brand.', topic: 'The framework' },
        { q: '"Don\'t call me again." You:', opts: ['Say you\'ll take them off the list and tap Do not call', 'Call next week', 'Argue', 'Email them instead'], a: 0, why: 'Stop means stop. Log it straight away.', topic: 'Brush-offs' }
      ] },
    { id: 'X-NV4', track: 'nuvora', n: 4, mins: 7, title: 'Pain points and the numbers', tagline: 'Real stats on why clinics lose patients, and the questions that make owners feel it.',
      anim: { title: 'Where clinics lose patients', scenes: [
        { k: 'stat', num: '7×', label: 'Firms that replied to an online lead within an hour were about 7 times more likely to qualify it than firms that waited longer.', src: 'Harvard Business Review, 2011', cap: 'Speed matters. Reply within the hour and you\'re about seven times more likely to turn an enquiry into a real conversation.' },
        { k: 'stat', num: '12%', label: 'Only 12% of people enquiring with aesthetic practices got a reply the same day. 22% still had nothing after 28 days.', src: 'RealSelf survey of 2,000+ consumers, 2015', cap: 'In aesthetics, most enquiries wait. Some never get a reply at all.' },
        { k: 'stat', num: '$527', label: 'Average spend per med spa visit in the US.', src: 'AmSpa 2024 State of the Industry (2023 data)', cap: 'Every enquiry that goes cold is real money walking away.' }
      ] },
      lesson: [
        { t: 'h', id: 'pp-why', x: 'Why this matters on the phone' },
        { t: 'p', x: 'You never tell an owner they have a problem. You ask questions that let them say it, then one fact backs up what they\'ve just said. One stat, one line. Never read out a list.' },
        { t: 'h', id: 'pp-speed', x: 'Pain 1: enquiries go cold' },
        { t: 'stat', x: 'Companies that responded to online leads within an hour were nearly 7× more likely to qualify the lead than those who responded even an hour later, and about 60× more likely than those who waited a day or more.', src: 'Oldroyd, McElheran & Elkington, "The Short Life of Online Sales Leads", Harvard Business Review, 2011' },
        { t: 'stat', x: 'In a survey of 2,000+ people who enquired with aesthetic practices, just 12% got a response the same day; nearly 40% had nothing after 3 days and 22% still nothing after 28 days.', src: 'RealSelf survey, reported in Modern Aesthetics, Sept/Oct 2015' },
        { t: 'stat', x: 'In a study across nine industries, healthcare came last for response time, and 46% of healthcare leads got no response at all.', src: 'InsideSales.com Lead Response Report 2014, reported in Modern Aesthetics, 2015' },
        { t: 'say', x: 'when someone fills in a form at 9 at night, how quickly does someone actually call them back?' },
        { t: 'h', id: 'pp-social', x: 'Pain 2: paid social leads need chasing' },
        { t: 'stat', x: '53% of medical aesthetics and med spa practices say paid social is their number one channel for new business. 63% of healthcare organisations say lead follow-up and conversion delays are their top operational challenge.', src: 'CallRail 2026 Healthcare Marketing Outlook, reported by the American Med Spa Association' },
        { t: 'say', x: 'when you get enquiries from instagram or facebook, who calls them back, and how fast?' },
        { t: 'h', id: 'pp-noshow', x: 'Pain 3: no-shows' },
        { t: 'stat', x: 'One large US clinic study found an average no-show rate of 18.8%: roughly 1 appointment in 5 not turning up. Reminder letters and calls only reduced it a little.', src: 'Kheirkhah et al., BMC Health Services Research, 2016 (VA medical centre, Houston; not aesthetics)' },
        { t: 'say', x: 'in a normal week, how many people book and just don\'t turn up?' },
        { t: 'p', x: 'This is where the deposit lands: "that\'s exactly why every patient pays a deposit before they\'re booked."' },
        { t: 'h', id: 'pp-money', x: 'Pain 4: empty slots are money' },
        { t: 'stat', x: 'US med spas: 10,488 locations in 2023 (up from 8,899 in 2022), average revenue about $1.4 million a year, about $527 spent per visit, 245 visits a month, and 73% of patients are repeat patients.', src: 'American Med Spa Association, 2024 Medical Spa State of the Industry report (2023 data)' },
        { t: 'list', x: ['More clinics every year means more competition for the same patients: "there are more med spas every year, so the ones who reply first win."', 'Repeat patients: one new patient isn\'t one visit. Most come back.', 'Use THEIR numbers, not the average: "what\'s a typical first treatment worth for you?" Then let them do the maths on their spare slots.'] },
        { t: 'tip', x: 'These are industry figures, not Nuvora results. Say "industry research shows", never "our clinics get". Never use them to guess a price or promise an outcome.' },
        { t: 'h', id: 'pp-qs', x: 'Questions that find the pain' },
        { t: 'list', x: ['"Are you taking on any new patients at the moment?" (room)', '"Roughly how many more a month could you take?" (size of the gap)', '"How do most new patients find you right now?" (channel)', '"When an enquiry comes in, who calls them back, and how fast?" (speed)', '"How many no-shows in a normal week?" (no-shows)', '"Which treatments would you most like to fill?" (focus for Fred)'] },
        { t: 'mem', x: 'Ask, let them say it, back it with one fact, back to two times with Fred.' }
      ],
      quiz: [
        { q: 'Replying to an online lead within the hour made firms about how much more likely to qualify it?', opts: ['About 7×', 'No difference', '100×', 'Half as likely'], a: 0, why: 'Harvard Business Review, 2011: nearly 7× (and ~60× vs waiting a day).', topic: 'Pain 1: enquiries go cold' },
        { q: 'In the RealSelf survey, what share of aesthetic enquiries got a same-day reply?', opts: ['About 90%', 'About 50%', 'About 12%', 'Everyone'], a: 2, why: 'Just 12%; 22% had nothing after 28 days.', topic: 'Pain 1: enquiries go cold' },
        { q: 'What do most med spas say is their number one channel for new business?', opts: ['Radio', 'Paid social', 'Billboards', 'Newspapers'], a: 1, why: '53% say paid social (CallRail 2026 via AmSpa).', topic: 'Pain 2: paid social leads need chasing' },
        { q: 'Average spend per US med spa visit (AmSpa 2023 data)?', opts: ['About $50', 'About $5,000', 'Unknown', 'About $527'], a: 3, why: '$527 per visit, 245 visits a month on average.', topic: 'Pain 4: empty slots are money' },
        { q: 'How should you use a stat on a call?', opts: ['Read out a list of them', 'Promise the same result', 'One line, after they\'ve said the problem themselves', 'Use it to guess a price'], a: 2, why: 'Ask first, let them say it, then one fact.', topic: 'Why this matters on the phone' },
        { q: 'Can you say "our clinics get $527 a visit"?', opts: ['No: it\'s an industry average, not a Nuvora result', 'Yes', 'Only in Georgia', 'Only to reception'], a: 0, why: 'Industry research, never claimed as Nuvora results.', topic: 'Pain 4: empty slots are money' }
      ] },
    { id: 'X-NV5', track: 'nuvora', n: 5, mins: 5, title: 'Follow-ups, call-backs and logging', tagline: 'Most bookings come after the 5th or 6th touch. Nobody gets dropped after one missed call.',
      anim: { title: 'Six touches', scenes: [
        { k: 'steps', title: 'No answer? Two weeks', items: ['Day 1: call (no voicemail)', 'Day 2: call at a different time + voicemail', 'Day 5: call at lunchtime', 'Day 8: call + voicemail', 'Day 10: last call, then park 30 days'], cap: 'Nobody gets dropped after one missed call. Most bookings come after the fifth or sixth touch.' },
        { k: 'rules', items: [['ok', 'Call bang on the time you agreed'], ['ok', 'Clinic rings back? Answer the pop-up'], ['no', 'A lead with no next date'], ['ok', 'Log every touch straight away']], cap: 'A lead with no next date is a lost lead.' }
      ] },
      lesson: [
        { t: 'h', id: 'fu-seq', x: 'The no-answer sequence' },
        { t: 'table', rows: [['Touch', 'Day', 'What you do'], ['1', 'Day 1', 'Call. No answer: no voicemail.'], ['2', 'Day 2', 'Call at a different time of day. No answer: voicemail.'], ['3', 'Day 3', 'Email the owner (only once Harvey says emails are set up).'], ['4', 'Day 5', 'Call. Best shot at the owner: 12:30–1:30pm their time, or late in the window.'], ['5', 'Day 8', 'Call. No answer: voicemail.'], ['6', 'Day 10', 'Last call. Then park the lead for 30 days with a note.']] },
        { t: 'h', id: 'fu-vm', x: 'Voicemail (from the second call on)' },
        { t: 'say', x: 'hi [owner], it\'s [name] from nuvora. i tried you yesterday. quick one: if you\'re taking on new patients, we\'ve got a risk-free offer that gets [clinic] 15 booked appointments in 30 days, and you don\'t pay our monthly fee until we hit it. i\'ll try you again [day]. speak soon.' },
        { t: 'tip', x: 'Under 30 seconds. Slow down on the number. Texts are NOT set up on our US numbers yet (US texting needs a separate registration), so don\'t text from your phone either.' },
        { t: 'h', id: 'fu-cb', x: 'Call-backs in the dialler' },
        { t: 'list', x: ['"Call me back at X": tap Call back and pick the slot in the calendar while they\'re on the phone. Ring bang on time.', '"I\'ll call you back": they won\'t. Wait one working day, then call them.', 'If a clinic rings one of our numbers back, your portal pops up: answer it. Missed it? It\'s at the top of Call now under Missed call-backs.', 'Booked but they missed Fred\'s call: call the next day to rebook. Two missed calls and they go back into the 30-day list.'] },
        { t: 'h', id: 'fu-log', x: 'Logging' },
        { t: 'p', x: 'Log every touch the moment it happens: the outcome, names you got (owner, receptionist), and the next action and date. The dialler logs calls and times for you; your notes are what Fred and the next caller rely on.' },
        { t: 'mem', x: 'A lead with no next date is a lost lead.' }
      ],
      quiz: [
        { q: 'When do most bookings come?', opts: ['After the 5th or 6th touch', 'First call', 'Never', 'Only by email'], a: 0, why: 'That\'s why nobody gets dropped after one missed call.', topic: 'The no-answer sequence' },
        { q: 'Voicemail on the first call?', opts: ['Yes, always', 'Only on Fridays', 'No, from the second call on', 'Never'], a: 2, why: 'Day 1 no voicemail; from day 2 yes.', topic: 'The no-answer sequence' },
        { q: '"I\'ll call you back." What do you do?', opts: ['Wait forever', 'Wait one working day, then call them', 'Delete the lead', 'Text them'], a: 1, why: 'They won\'t. You call.', topic: 'Call-backs in the dialler' },
        { q: 'Can you text clinics from your own phone?', opts: ['Yes', 'Only owners', 'Only at night', 'No: texting isn\'t set up yet'], a: 3, why: 'US texting needs registration. Not set up yet.', topic: 'Voicemail (from the second call on)' },
        { q: 'A clinic rings back while you\'re online. What happens?', opts: ['Nothing', 'It goes to Harvey', 'Your portal pops up so you can answer', 'It hangs up'], a: 2, why: 'Answer it. If missed, it\'s in Missed call-backs.', topic: 'Call-backs in the dialler' },
        { q: 'A lead with no next date is:', opts: ['A lost lead', 'Fine', 'Booked', 'Closed'], a: 0, why: 'Always set the next action.', topic: 'Logging' }
      ] },
    /* ---------------- Sales skills (everyone) ---------------- */
    { id: 'X-SK1', track: 'skills', n: 1, mins: 6, title: 'Tone, pace and the 93% myth', tagline: 'What actually matters on the phone: your words or how you say them?',
      anim: { title: 'Words vs tone', scenes: [
        { k: 'stat', num: '93%?', label: 'You\'ve probably heard "93% of communication is tone and body language". It\'s a myth.', src: 'Mehrabian\'s own words', cap: 'Ever heard that only 7% of communication is words? It comes from a 1960s study, and the man who ran it says it\'s being misused.' },
        { k: 'steps', title: 'What the study really was', items: ['People heard single words, like "maybe"', 'Said in a liking, neutral or disliking tone', 'When word and tone clashed, they trusted the tone', 'It was never about sales calls or full conversations'], cap: 'When your words and your tone don\'t match, people believe the tone. That\'s the real lesson.' },
        { k: 'rules', items: [['ok', 'Words carry the offer'], ['ok', 'Tone decides if they believe you'], ['no', 'Flat, rushed or nervous delivery'], ['ok', 'Slow down on the important bit']], cap: 'You need both. Good words said flat sound fake. A great tone with nothing to say goes nowhere.' }
      ] },
      lesson: [
        { t: 'h', id: 'sk-myth', x: 'The 93% myth' },
        { t: 'p', x: 'The "7% words, 38% tone, 55% body language" figure comes from two small studies by psychologist Albert Mehrabian in 1967. People heard single words said in different tones and judged how the speaker felt. Mehrabian has said himself that the numbers only apply to feelings and attitudes when words and tone contradict each other, not to normal conversation.' },
        { t: 'stat', x: 'The 7-38-55 figures only apply when someone\'s words and tone clash about how they feel. They don\'t mean words are worth 7%.', src: 'Albert Mehrabian, Silent Messages (1971) and his own website' },
        { t: 'mem', x: 'If your words and your tone don\'t match, they believe your tone.' },
        { t: 'h', id: 'sk-tone', x: 'What that means on a call' },
        { t: 'list', x: ['If you say "it\'s free, no catch" in a nervous, rushed voice, it sounds like there\'s a catch.', 'On the phone they can\'t see you, so your voice does all the work. Smile when you talk: it changes how you sound.', 'Slow down on the part that matters (the offer, the time you\'re booking). Speed up on nothing.', 'Sound like you\'re talking to one person, not reading. Know the script well enough to sound normal.'] },
        { t: 'h', id: 'sk-practice', x: 'How to practise' },
        { t: 'p', x: 'Record yourself on a few calls and listen back. Most people talk faster than they think. Pick one thing to fix per session, like slowing down on the offer.' }
      ],
      quiz: [
        { q: 'Is "93% of communication is non-verbal" true for sales calls?', opts: ['Yes, words barely matter', 'No, it\'s a misuse of a small study about feelings', 'Yes, it was proven on sales calls', 'Only for men'], a: 1, why: 'Mehrabian\'s study used single words about feelings. He says it doesn\'t apply to normal conversation.', topic: 'The 93% myth' },
        { q: 'What did the study actually find?', opts: ['Words never matter', 'When words and tone clash, people believe the tone', 'Body language is 55% of every call', 'Phones kill trust'], a: 1, why: 'That\'s the useful lesson: mismatched tone undoes good words.', topic: 'The 93% myth' },
        { q: 'You say "it\'s totally free" in a rushed, nervous voice. What happens?', opts: ['They believe the words', 'It sounds like there\'s a catch', 'Nothing', 'They book faster'], a: 1, why: 'Tone and words clash, so they trust the tone.', topic: 'What that means on a call' },
        { q: 'Where should you slow down?', opts: ['Everywhere', 'On the offer and the booking', 'On your name only', 'Nowhere, speed wins'], a: 1, why: 'Slow down on the bit that matters.', topic: 'What that means on a call' },
        { q: 'Best way to improve your tone?', opts: ['Read a book', 'Record calls and listen back, fix one thing at a time', 'Talk louder', 'Use more words'], a: 1, why: 'Hearing yourself is the fastest fix.', topic: 'How to practise' },
        { q: 'So which matters more, words or tone?', opts: ['Only tone', 'Only words', 'Both: words carry the offer, tone decides if they believe it', 'Neither'], a: 2, why: 'You need both.', topic: 'What that means on a call' }
      ] },
    { id: 'X-SK2', track: 'skills', n: 2, mins: 5, title: 'Questions and listening', tagline: 'Ask, then shut up. The best callers talk less than you think.',
      anim: { title: 'Ask and listen', scenes: [
        { k: 'stat', num: '57% vs 62%', label: 'In won deals, reps talked less of the call than in lost ones.', src: 'Gong, 326,000 sales calls', cap: 'Big study of sales calls: in deals that were won, the rep talked about 57 percent of the time. In lost ones, 62.' },
        { k: 'steps', title: 'One good question', items: ['Ask one question', 'Stop talking', 'Let them finish', 'Use what they said in your next line'], cap: 'Ask one question, then stop. Let them talk, and use what they said.' }
      ] },
      lesson: [
        { t: 'h', id: 'sk-ratio', x: 'Talk less' },
        { t: 'stat', x: 'In won deals, reps talked for 57% of the call on average. In lost deals, 62%.', src: 'Gong, analysis of 326,000 sales calls' },
        { t: 'p', x: 'That\'s for longer sales calls, not 2-minute cold calls, but the point holds: the owner should do a good chunk of the talking. If you\'re doing all of it, you\'re pitching at them.' },
        { t: 'h', id: 'sk-open', x: 'Open vs closed questions' },
        { t: 'table', rows: [['Closed (yes/no)', 'Open (gets them talking)'], ['"Do you have a website?"', '"How do most of your customers find you at the moment?"'], ['"Are you busy?"', '"What\'s work been like this month?"'], ['"Would you like a preview?"', 'Use closed here: you want a yes.']] },
        { t: 'mem', x: 'Open questions to learn. Closed questions to book.' },
        { t: 'h', id: 'sk-listen', x: 'Use what they say' },
        { t: 'p', x: 'If they say "most of my work is word of mouth", your next line uses it: "makes sense. so when someone gets your name and googles you, what do they find?" It shows you listened and makes the offer about them.' }
      ],
      quiz: [
        { q: 'In the Gong study, who talked less: reps who won or reps who lost?', opts: ['Reps who won', 'Reps who lost', 'No difference', 'Nobody measured it'], a: 0, why: 'Won deals: 57% talk time. Lost: 62%.', topic: 'Talk less' },
        { q: 'Which is an open question?', opts: ['"Do you have a website?"', '"How do most of your customers find you?"', '"Are you the owner?"', '"Can I send it over?"'], a: 1, why: 'It can\'t be answered with yes or no.', topic: 'Open vs closed questions' },
        { q: 'When should you use a closed question?', opts: ['Never', 'When you want a clear yes, like booking', 'At the start of every call', 'Only with women'], a: 1, why: 'Open to learn, closed to book.', topic: 'Open vs closed questions' },
        { q: 'What do you do after asking a question?', opts: ['Answer it yourself', 'Stop talking and let them finish', 'Ask another straight away', 'Read the next script line'], a: 1, why: 'Silence gets you the answer.', topic: 'Talk less' },
        { q: 'They say "it\'s all word of mouth". Best next line?', opts: ['"Cool. Anyway, our websites…"', '"Makes sense. When someone gets your name and googles you, what do they find?"', '"Word of mouth is dying."', '"Okay, bye."'], a: 1, why: 'Use what they said.', topic: 'Use what they say' },
        { q: 'Why use their words back?', opts: ['To fill time', 'It shows you listened and makes it about them', 'It\'s in the contract', 'To confuse them'], a: 1, why: 'People say yes when it\'s about them.', topic: 'Use what they say' }
      ] },
    { id: 'X-SK3', track: 'skills', n: 3, mins: 6, title: 'Handling objections', tagline: 'Agree, ask, answer short, then ask again.',
      anim: { title: 'The objection loop', scenes: [
        { k: 'steps', title: 'Four steps', items: ['Agree: "fair enough"', 'Ask: find the real reason', 'Answer in one line', 'Ask for the yes again'], cap: 'Every objection, same four steps. Agree, ask, answer short, ask again.' },
        { k: 'chat', lines: [['own', 'I get calls like this all the time.'], ['rep', 'I bet you do, I\'ll be quick. this one\'s different because it costs nothing to look at: we\'ve already made you a free preview. want me to send it?']], cap: 'Don\'t argue. Agree, then give them one reason this call is different.' }
      ] },
      lesson: [
        { t: 'h', id: 'sk-loop', x: 'The objection loop' },
        { t: 'list', x: ['Agree. "Fair enough" or "I get that." Never argue.', 'Ask. "Is that because…?" The first objection often isn\'t the real one.', 'Answer in one line. Short answers sound confident.', 'Ask for the yes again, with a small, easy step.'] },
        { t: 'mem', x: 'Agree, ask, answer short, ask again.' },
        { t: 'h', id: 'sk-common', x: 'Common ones' },
        { t: 'table', rows: [['They say', 'Try'], ['"I get calls all the time"', '"I bet you do, I\'ll be quick. this one costs nothing to look at…"'], ['"Not interested"', '"no worries. is that because you\'ve got enough work, or you\'ve already got a site you\'re happy with?"'], ['"Send me an email"', '"can do. it\'s quicker if I send the preview to your phone now, takes 10 seconds to look at."'], ['"How much?"', 'Your offer\'s script line. Never guess a price that isn\'t in the script.']] },
        { t: 'h', id: 'sk-twice', x: 'When to stop' },
        { t: 'p', x: 'Try once or twice. If it\'s still a clear no, thank them, log it and move on. Pushing past a real no wastes your time and annoys people.' }
      ],
      quiz: [
        { q: 'First step when you hear an objection?', opts: ['Argue', 'Agree', 'Hang up', 'Talk faster'], a: 1, why: 'Agreeing lowers their guard.', topic: 'The objection loop' },
        { q: 'Why ask a question after an objection?', opts: ['To stall', 'The first objection often isn\'t the real one', 'It\'s polite', 'To get their email'], a: 1, why: 'Find the real reason, then answer that.', topic: 'The objection loop' },
        { q: 'How long should your answer be?', opts: ['A full minute', 'One line', 'As long as it takes', 'No answer'], a: 1, why: 'Short sounds confident.', topic: 'The objection loop' },
        { q: '"I get calls like this all the time." Best reply?', opts: ['"This isn\'t a sales call."', '"I bet you do, I\'ll be quick…" plus one reason it\'s different', '"Sorry, bye."', '"Everyone says that."'], a: 1, why: 'Agree, then one reason to keep listening. Never lie that it isn\'t a sales call.', topic: 'Common ones' },
        { q: 'After two clear no\'s you should:', opts: ['Keep pushing', 'Thank them, log it, move on', 'Call back in 5 minutes', 'Offer a discount'], a: 1, why: 'Pushing past a real no wastes time.', topic: 'When to stop' },
        { q: 'They ask the price and it\'s not in your script. You:', opts: ['Guess', 'Use the script line and never guess', 'Say "it\'s free"', 'Make one up'], a: 1, why: 'Never guess or make up a price.', topic: 'Common ones' }
      ] },
    { id: 'X-SK4', track: 'skills', n: 4, mins: 5, title: 'Getting the yes', tagline: 'Say why you\'re calling, give two options and confirm it.',
      anim: { title: 'Getting the yes', scenes: [
        { k: 'stat', num: '2.1×', label: 'Cold calls that said the reason for calling were 2.1× more successful.', src: 'Gong, 90,380 cold calls', cap: 'Saying why you\'re calling, early, made cold calls about twice as successful.' },
        { k: 'stat', num: '−40%', label: '"Did I catch you at a bad time?" made booking a meeting 40% less likely.', src: 'Gong, 90,380 cold calls', cap: 'And opening with "did I catch you at a bad time" made a booking 40 percent less likely. Don\'t give them the exit.' },
        { k: 'steps', title: 'Close like this', items: ['Say why you called', 'Offer two options', 'Confirm it out loud', 'Log it straight away'], cap: 'Give two options, confirm it out loud, log it.' }
      ] },
      lesson: [
        { t: 'h', id: 'sk-why', x: 'Say why you\'re calling' },
        { t: 'stat', x: 'Cold calls where the rep gave a reason for calling were 2.1× more successful.', src: 'Gong, 90,380 cold calls' },
        { t: 'stat', x: 'Opening with "did I catch you at a bad time?" made booking a meeting 40% less likely.', src: 'Gong, 90,380 cold calls' },
        { t: 'h', id: 'sk-two', x: 'Two options, not an open question' },
        { t: 'p', x: '"When are you free?" makes them think. "Does Tuesday or Wednesday suit?" just needs a pick. The same goes for previews: "shall I send it to this number?" is easier to say yes to than "would you like one?"' },
        { t: 'mem', x: 'Make the yes easy: one small step, two options.' },
        { t: 'h', id: 'sk-confirm', x: 'Confirm it' },
        { t: 'p', x: 'Repeat back what was agreed before you hang up, then log it in the portal straight away. A yes that isn\'t logged doesn\'t exist.' },
        { t: 'h', id: 'sk-numbers', x: 'Our own numbers' },
        { t: 'stat', x: 'Across the team, 66 previews were booked from 1,161 calls: about 1 in 18. Most calls are a no, and that\'s normal. The yeses come from the volume.', src: 'Maystone call logs, up to 25 Nov 2026' }
      ],
      quiz: [
        { q: 'Giving a reason for the call made cold calls how much more successful?', opts: ['No difference', 'About 2×', '10×', 'Less successful'], a: 1, why: '2.1× in Gong\'s study of 90,380 cold calls.', topic: 'Say why you\'re calling' },
        { q: 'Should you open with "did I catch you at a bad time?"', opts: ['Yes, it\'s polite', 'No, it made bookings 40% less likely', 'Only on Mondays', 'Yes, always'], a: 1, why: 'It hands them an easy exit.', topic: 'Say why you\'re calling' },
        { q: 'Which is easier to say yes to?', opts: ['"When are you free?"', '"Does Tuesday or Wednesday suit?"', '"Whenever works."', '"Let me know."'], a: 1, why: 'Two options just need a pick.', topic: 'Two options, not an open question' },
        { q: 'What do you do right after a yes?', opts: ['Hang up fast', 'Confirm it out loud, then log it', 'Ask for a referral', 'Nothing'], a: 1, why: 'A yes that isn\'t logged doesn\'t exist.', topic: 'Confirm it' },
        { q: 'Roughly how many of our calls end in a booked preview?', opts: ['1 in 2', '1 in 5', 'About 1 in 18', '1 in 500'], a: 2, why: '66 from 1,161 calls in our own logs.', topic: 'Our own numbers' },
        { q: 'So most calls are a no. That means:', opts: ['You\'re bad at it', 'It\'s normal: the yeses come from the volume', 'Stop calling', 'The leads are fake'], a: 1, why: 'A no is part of the job.', topic: 'Our own numbers' }
      ] }
  ];
  var KEY = 'maystone.acx';
  var load = function () { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  var save = function (p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} };
  var tokens = {};
  function overview(tracks) {
    var p = load();
    return MODS.filter(function (m) { return tracks.indexOf(m.track) !== -1; }).map(function (m, i, all) {
      var s = p[m.id] || {}, prev = all.filter(function (x) { return x.track === m.track && x.n === m.n - 1; })[0], prevPassed = !prev || (p[prev.id] || {}).passed;
      return { id: m.id, track: m.track, n: m.n, title: m.title, tagline: m.tagline, mins: m.mins, anim: !!s.anim, lesson: !!s.lesson, passed: !!s.passed, best: s.best || 0, attempts: s.attempts || 0, total: m.quiz.length, locked: !prevPassed };
    });
  }
  function handle(action, d) {
    var m = MODS.filter(function (x) { return x.id === (d.id || (tokens[d.token] || {}).id); })[0];
    if (!m) return null;
    if (action === 'academyModule') return { ok: true, module: { title: m.title, tagline: m.tagline, mins: m.mins, anim: m.anim, lesson: m.lesson } };
    if (action === 'academyMark') { var p = load(); p[m.id] = p[m.id] || {}; p[m.id][d.what] = true; save(p); return { ok: true }; }
    if (action === 'academyStart') { var t = 'T' + Date.now(); tokens[t] = { id: m.id }; return { ok: true, token: t, title: m.title, questions: m.quiz.map(function (q) { return { q: q.q, opts: q.opts }; }) }; }
    if (action === 'academySubmit') {
      var score = 0, review = m.quiz.map(function (q, k) { var ok = d.answers[k] === q.a; if (ok) score++; return { q: q.q, ok: ok, your: q.opts[d.answers[k]] || '', right: q.opts[q.a], why: q.why, topic: q.topic }; });
      var p2 = load(), s = p2[m.id] = p2[m.id] || {}; s.attempts = (s.attempts || 0) + 1; s.best = Math.max(s.best || 0, score); if (score >= PASS) s.passed = true; save(p2);
      var revise = review.filter(function (x) { return !x.ok; }).map(function (x) { return x.topic; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
      return { ok: true, score: score, total: m.quiz.length, passed: score >= PASS, passMark: PASS, review: review, revise: revise };
    }
    return null;
  }
  window.MSAcademyExtra = { overview: overview, handle: handle, isLocal: function (id) { return /^X-/.test(String(id || '')); } };
})();
