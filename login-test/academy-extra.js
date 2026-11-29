/* Maystone Academy – extra tracks (TEST COPY, 29 Nov 2026).
 * 1. Role training: one track per offer, shown only to reps on that offer (Nuvora for now).
 * 2. Sales skills: for everyone. How to sell, not what we sell.
 * Content only uses our own guides, our own call data or named research. No made-up stats.
 * Progress is kept on this device for now; it moves into AcademyContent.gs when this goes live.
 */
(function () {
  var PASS = 5;
  var MODS = [
    /* ---------------- Nuvora role track ---------------- */
    { id: 'X-NV1', track: 'nuvora', n: 1, mins: 6, title: 'The Nuvora offer', tagline: 'Who you\'re calling, what you\'re booking and the six rules.',
      anim: { title: 'Nuvora in a minute', scenes: [
        { k: 'title', big: 'Calling for Nuvora Scaling', sub: 'US aesthetic clinics · evenings UK time', cap: 'In the evening you call for a partner, Nuvora Scaling. Different offer, same skills.' },
        { k: 'steps', title: 'The job', items: ['Call owner-led aesthetic clinics in the US', 'Ask if they could take on more appointments', 'Book a 15-minute call with Fred', 'Fred does all the selling'], cap: 'Your only job is booking the owner onto a short call with Fred. You never sell and you never talk prices.' },
        { k: 'rules', items: [['ok', 'Say you\'re calling for Nuvora Scaling'], ['no', 'No calls after 10pm UK'], ['no', 'Never name prescription medicines'], ['no', 'Never promise results'], ['no', 'No pricing'], ['ok', 'Only client results Nuvora has OK\'d']], cap: 'Six rules, no exceptions. Break one and you come off the offer.' }
      ] },
      lesson: [
        { t: 'h', id: 'nv-what', x: 'What Nuvora does' },
        { t: 'p', x: 'Nuvora runs Meta ads for aesthetic clinics, then calls every new enquiry back within 5 minutes. Patients pay a deposit to book, so fewer fail to turn up. Part of the clinic\'s fee is paid on results.' },
        { t: 'mem', x: 'You book. Fred sells. You never quote a price.' },
        { t: 'h', id: 'nv-who', x: 'Who you call' },
        { t: 'p', x: 'Owner-led aesthetic clinics in the US, from Nuvora\'s list. Nuvora screens every lead before it lands in your Leads tab on Sunday. Only call leads from the portal.' },
        { t: 'h', id: 'nv-when', x: 'When you call' },
        { t: 'p', x: 'The US is 5 to 8 hours behind the UK. A clinic in New York opens around 1pm UK time; one in Los Angeles around 4pm. The dialler only lets you ring a clinic between 8am and 8pm their time, and it shuts at 10pm UK whatever happens.' },
        { t: 'table', rows: [['Clinic in', 'Their 9am is', 'Their 5pm is'], ['New York / Miami', '2pm UK', '10pm UK'], ['Chicago / Austin', '3pm UK', '11pm UK (too late)'], ['Denver', '4pm UK', '12am UK (too late)'], ['Los Angeles', '5pm UK', '1am UK (too late)']] },
        { t: 'tip', x: 'West coast clinics are best rung between 4pm and 9:30pm UK. East coast from 1pm.' },
        { t: 'h', id: 'nv-rules', x: 'The six rules' },
        { t: 'list', x: ['Always say you\'re calling for Nuvora Scaling (not Maystone).', 'No calls after 10pm UK time.', 'Never name prescription medicines. Say "treatments" or "injectables".', 'Never promise results.', 'No pricing: "fred goes through that, it depends on the clinic."', 'Only mention a client result if Nuvora has OK\'d it.'] },
        { t: 'h', id: 'nv-pay', x: 'How it scores' },
        { t: 'p', x: 'Every call you book with Fred goes on the same leaderboard as previews. Until Nuvora has 200 real dials, a booking with Fred counts the same as a preview. After that the points adjust to how hard each yes really is to get, so nobody is punished for being on a harder offer.' }
      ],
      quiz: [
        { q: 'Who does the selling on a Nuvora call?', opts: ['You', 'Fred', 'Harvey', 'The clinic\'s receptionist'], a: 1, why: 'You book the owner onto a 15-minute call. Fred sells.', topic: 'What Nuvora does' },
        { q: 'The owner asks "how much is it?" What do you say?', opts: ['Give a rough price', '"Fred goes through that, it depends on the clinic."', '"It\'s cheap, don\'t worry."', 'Hang up'], a: 1, why: 'No pricing, ever. Fred goes through it.', topic: 'The six rules' },
        { q: 'Who do you say you\'re calling from?', opts: ['Maystone', 'Nuvora Scaling', 'Meta', 'Just your first name'], a: 1, why: 'Rule one: always say Nuvora Scaling.', topic: 'The six rules' },
        { q: 'It\'s 9:50pm UK and a Chicago clinic is open. Can you call?', opts: ['Yes, until 10pm UK', 'No, never after 9pm', 'Yes, they\'re open', 'Only if they asked'], a: 0, why: 'The hard stop is 10pm UK. Before that, if it\'s 8am–8pm their time, you can call.', topic: 'When you call' },
        { q: 'The owner asks which injectables Nuvora\'s clients use. What\'s right?', opts: ['Name the main brands', 'Say "treatments" or "injectables", never brand names', 'Guess', 'Read from their website'], a: 1, why: 'Never name prescription medicines.', topic: 'The six rules' },
        { q: 'Can you tell an owner "this will double your bookings"?', opts: ['Yes if they seem keen', 'Only to busy clinics', 'No, never promise results', 'Yes, Fred will back it up'], a: 2, why: 'Never promise results.', topic: 'The six rules' }
      ] },
    { id: 'X-NV2', track: 'nuvora', n: 2, mins: 7, title: 'The Nuvora call', tagline: 'The opener, the one question that matters, and how to lock the booking in.',
      anim: { title: 'A Nuvora call, start to finish', scenes: [
        { k: 'chat', lines: [['rep', 'hi, is that sarah? it\'s kyle calling from nuvora scaling. we help aesthetic clinics fill their schedules. got 30 seconds?'], ['own', 'go on then.'], ['rep', 'honest question: could you take on more appointments right now?'], ['own', 'yeah, thursdays are dead.']], cap: 'Open, say who you\'re with, then ask the one question that matters.' },
        { k: 'chat', lines: [['rep', 'nice. we run the ads and call every enquiry back within 5 minutes. fred runs it, he\'ll show you how it\'d work for your clinic. 15 minutes, does tuesday or wednesday suit?'], ['own', 'wednesday.'], ['rep', 'sending the link now while you\'re on.']], cap: 'Give two options, not "when are you free". Send your Calendly while they\'re still on the line.' },
        { k: 'steps', title: 'After you hang up', items: ['Tap Booked', 'Put in the day and time of the Fred call (UK time)', 'Add a note: what they said', 'Save. It hits the leaderboard'], cap: 'Log it straight away. The time you put in is how Harvey sees when every call with Fred is.' }
      ] },
      lesson: [
        { t: 'h', id: 'nv-open', x: 'The opener' },
        { t: 'say', x: 'hi, is that [name]? it\'s [you] calling from nuvora scaling. we help aesthetic clinics fill their schedules. got 30 seconds?' },
        { t: 'h', id: 'nv-key', x: 'The key question' },
        { t: 'say', x: 'honest question: could you take on more appointments right now?' },
        { t: 'p', x: 'If yes: explain in one breath (ads, enquiries called back within 5 minutes, deposits so patients show up) and offer two times with Fred. If they say they\'re full: "fair enough, good problem to have. is that every month, or are there quieter patches?" Quiet patches = book the call.' },
        { t: 'h', id: 'nv-book', x: 'Locking it in' },
        { t: 'list', x: ['Send your Calendly link while they\'re still on the phone (the dialler has a button for it).', 'Confirm out loud: "fred\'s got you at [time] on [day]. it\'s worth keeping, he\'ll have looked at your clinic beforehand."', 'In the portal: tap Booked, add the Fred call time in UK time, save.'] },
        { t: 'mem', x: 'A booking only pays if they turn up. Confirm properly.' },
        { t: 'h', id: 'nv-obj', x: 'Objections' },
        { t: 'table', rows: [['They say', 'You say'], ['"how much is it?"', '"depends on the clinic, fred goes through it properly. part of it\'s results-based, so it\'s worth the 15 mins."'], ['"we\'ve got a marketing agency"', '"makes sense. are they calling enquiries back within 5 minutes? that\'s usually where bookings get lost."'], ['"just send me an email"', '"can do, but it\'s easier to see it for your clinic. 15 mins with fred, then you decide. does [day] work?"'], ['"not interested"', '"no worries. last thing: are you fully booked, or is there room for more?"'], ['"too busy"', '"totally get it, when\'s a quieter time? I\'ll book it in for then."']] }
      ],
      quiz: [
        { q: 'What\'s the key question on a Nuvora call?', opts: ['"Do you want more clients?"', '"Could you take on more appointments right now?"', '"How much do you spend on ads?"', '"Are you the owner?"'], a: 1, why: 'It\'s honest, easy to answer and tells you straight away if there\'s room.', topic: 'The key question' },
        { q: 'The owner says "we\'re fully booked". Best reply?', opts: ['Thank them and hang up', 'Ask if every month is full or there are quieter patches', 'Push for a booking anyway', 'Offer a discount'], a: 1, why: 'Most clinics have quiet patches. If they do, book the call.', topic: 'The key question' },
        { q: 'When do you send your Calendly link?', opts: ['By email the next day', 'While they\'re still on the phone', 'Only if they ask', 'Never, Fred sends it'], a: 1, why: 'Sending it live means the booking actually happens.', topic: 'Locking it in' },
        { q: 'After booking, what must you put in the portal?', opts: ['Nothing', 'Just "Booked"', 'Booked plus the day and time of the Fred call', 'The clinic\'s revenue'], a: 2, why: 'The time is how everyone sees when the call with Fred is.', topic: 'Locking it in' },
        { q: '"We\'ve already got a marketing agency." You say:', opts: ['"Ours is better."', '"Are they calling enquiries back within 5 minutes?"', '"How much do you pay them?"', '"Fair enough, bye."'], a: 1, why: 'Speed of call-back is usually where bookings get lost.', topic: 'Objections' },
        { q: 'Why confirm the time out loud before hanging up?', opts: ['It\'s polite', 'A booking only counts if they turn up', 'Fred asks you to', 'To fill time'], a: 1, why: 'No-shows pay nothing. Confirming makes them more likely to show.', topic: 'Locking it in' }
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
