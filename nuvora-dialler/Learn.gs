/** Reception lines and objection answers that level up on real calls (3 Dec 2026).
 *  Each real call is handed one active line from the "Lines" tab (taking turns), shown on the rep's call screen.
 *  After the call the rep taps who they got to (reception only / owner or manager / voicemail). With Live help on,
 *  what the clinic said is saved on the call row too. nvLines shows, per line, how often it got past reception.
 *  Objection answers work the same way from the Answers tab: Live help picks a version by its Weight and saves which ones
 *  popped up (Pops) on the call row.
 *  Once a day (the first time anyone loads their leads) learnDaily_ scores every version on real results: more calls go to
 *  what gets past reception / to the owner / booked, a clear loser is switched off after enough calls (never the last one),
 *  and pushback the clinics keep saying that has no answer yet is listed in the Heard tab.
 *  New versions are only ever added by people (Harvey / Fin / Taiwo), straight into the Lines or Answers tab.
 *  Nothing here can stop a call: every hook is wrapped so a failure is ignored. */
var CALL_HEAD_LEARN = ['Line ID', 'Reached', 'Transcript', 'Pops'];
var LINE_HEAD = ['Line ID', 'Line', 'Active', 'Added', 'Notes', 'Weight'];
var ANSWER_HEAD = ['Answer ID', 'Objection', 'Answer', 'Tip', 'Active', 'Weight', 'Added', 'Notes'];
var HEARD_HEAD = ['Phrase', 'Calls', 'Example call', 'Seen'];
var MIN_TRIES = 40;   // tries before a version can be switched off
// Starting answers (3 Dec): two versions of every reception sidestep (R) and owner overturn (O). Names must match nvlive.js.
// Wording from Taiwo's setter guide plus researched versions; stats in the Tip column are sourced (see claude/systems/nuvora-objections.md).
var SEED_ANSWERS = [
  ["R1a", "What's it regarding?", "it's about new patient enquiries, the ones that come in after hours or when you're flat out. i've got one quick question for the owner on how they get followed up. is she in today?", "Give the real reason straight away. Reps who state their reason for calling get a 2.1x higher success rate (Gong). Never dodge it."],
  ["R1b", "What's it regarding?", "honestly, it's about the enquiries that never turn into bookings. you'd know better than anyone, how many end in 'i'll think about it'? that's what i want to run past the owner. who's best to ask for?", "Give the real reason straight away. Reps who state their reason for calling get a 2.1x higher success rate (Gong). Never dodge it."],
  ["R2a", "Is she expecting your call?", "no, she isn't, i'll be straight with you, this is my first call. it's about how new patient enquiries get followed up. could you put me through for two minutes, or when's she normally free?", "Never say they're expecting you. Being honest with reception keeps the door open for the next call."],
  ["R2b", "Is she expecting your call?", "not yet, no. that's actually why i'm asking you, you'd know her day better than me. when's she usually between patients?", "Never say they're expecting you. Being honest with reception keeps the door open for the next call."],
  ["R3a", "Who's calling?", "it's [your name] from maystone, we work with nuvora scaling. who am i speaking to?", "Answer straight, then get their name and use it. They're the one who puts you through next time."],
  ["R3b", "Who's calling?", "[your name] here, calling on behalf of nuvora scaling. what's your name, by the way?", "Answer straight, then get their name and use it. They're the one who puts you through next time."],
  ["R4a", "Can I take a message?", "you're a star, thank you. the message is: someone called about getting more of your enquiries booked in. what's the best time to catch her myself? i don't want to leave you chasing her.", "Take the help, then ask for a name and a time. Log them with Call back – decision-maker."],
  ["R4b", "Can I take a message?", "please do, and one thing so i'm not a pain: what's her name, and is there a time she's usually free for a quick call?", "Take the help, then ask for a name and a time. Log them with Call back – decision-maker."],
  ["R5a", "She's not in / with a patient", "no worries at all. when's she normally between patients: first thing, lunchtime or end of the day?", "Ask for help directly. People guess about half as many others will say yes to a direct ask as really do (Flynn & Lake, 2008). Log the time."],
  ["R5b", "She's not in / with a patient", "totally understand. could you help me out? what's the best day and time to catch her, and who should i ask for?", "Ask for help directly. People guess about half as many others will say yes to a direct ask as really do (Flynn & Lake, 2008). Log the time."],
  ["R6a", "We don't take sales calls", "completely get it, you must get loads. i'll be quick and honest: we help clinics book more of the enquiries they already get. is there an email or a set time the owner prefers for this kind of thing?", "Don't argue with a policy. Ask for the route the owner prefers. If they ask not to be called, mark it and move on."],
  ["R6b", "We don't take sales calls", "totally fair. is there a better way the owner likes to hear about this, an email or a time that works for her?", "Don't argue with a policy. Ask for the route the owner prefers. If they ask not to be called, mark it and move on."],
  ["R7a", "I handle that / I'm the manager", "perfect, then you're exactly who i should be talking to. quick one: when someone enquires after hours or while you're with patients, how fast do they usually get a call back?", "A manager who decides counts as getting through: tap Owner or manager. Pitch them properly."],
  ["R7b", "I handle that / I'm the manager", "brilliant, thank you. would you be the one on a 15 minute call with fred, or would the owner want to join too?", "A manager who decides counts as getting through: tap Owner or manager. Pitch them properly."],
  ["R8a", "She won't be interested", "that's fair, you know her better than me. who looks after getting new patients booked in? that's really who this is for.", "Don't fight it. Find who owns bookings, or ask the 'full?' question."],
  ["R8b", "She won't be interested", "no problem. out of interest, is the clinic fully booked right now, or is there room for more patients?", "Don't fight it. Find who owns bookings, or ask the 'full?' question."],
  ["O1a", "How much is it?", "depends on the clinic, fred goes through it properly. part of it's results-based, so it's worth the 15 mins.", "Never give prices or say 'you pay nothing'. Give the reason, then ask for the time."],
  ["O1b", "How much is it?", "honestly it depends on the clinic, so i won't guess. it's performance-based: 15 booked appointments in 30 days, or you don't pay their monthly fee. fred walks you through the numbers for yours. does [day] work?", "Never give prices or say 'you pay nothing'. Give the reason, then ask for the time."],
  ["O2a", "We've already got a marketing agency", "makes sense. are they calling enquiries back within 5 minutes? that's usually where bookings get lost. worth a look with fred.", "Stat: 50.1% of new patient enquiries to US aesthetic practices booked an appointment (Liine 2024 benchmark, 145,000+ leads). Industry figure, not Nuvora's results."],
  ["O2b", "We've already got a marketing agency", "makes sense, most clinics we speak to do. this isn't instead of them, it's the bit after the enquiry comes in. a study of over 145,000 aesthetics enquiries found only about half ended up booked. worth 15 mins with fred to see where yours land?", "Stat: 50.1% of new patient enquiries to US aesthetic practices booked an appointment (Liine 2024 benchmark, 145,000+ leads). Industry figure, not Nuvora's results."],
  ["O3a", "We already use software / Podium", "nice, so the tools are there. the question is whether every enquiry gets a person calling them back fast. how quick is that usually?", "Agree, then ask about speed. Replying within the hour made a lead about 7x more likely to qualify (Harvard Business Review, 2011)."],
  ["O3b", "We already use software / Podium", "good, that makes this easier. fred's team works alongside whatever you use. worth 15 mins to see how many enquiries are slipping through?", "Agree, then ask about speed. Replying within the hour made a lead about 7x more likely to qualify (Harvard Business Review, 2011)."],
  ["O4a", "Just send me an email", "can do, but it's easier to see it for your clinic. 15 mins with fred, then you decide. does [day] work?", "Get the email AND a time. Use Owner not in – email for the template."],
  ["O4b", "Just send me an email", "course. so i send the right thing: is it more new patients you're after, or getting the enquiries you already have booked? fred can show you either. does [day] or [day] work better?", "Get the email AND a time. Use Owner not in – email for the template."],
  ["O5a", "Can you text me?", "i can't text from this line, but i can email you. what's the best address? and is [day] good for 15 mins with fred?", "We can't text US numbers yet. Email instead."],
  ["O5b", "Can you text me?", "texts don't go out from this number, sorry. best email for you? i'll send it now.", "We can't text US numbers yet. Email instead."],
  ["O6a", "Not interested", "no worries. last thing: are you fully booked, or is there room for more?", "Two clear no's: thank them, log it, move on. In one study only 12% of aesthetics enquiries got a reply the same day (RealSelf 2015, via Modern Aesthetics)."],
  ["O6b", "Not interested", "fair enough. one thing before i go: if someone enquires at 8pm tonight, how quickly would they hear back? that's usually where clinics lose bookings. if that's sorted, i'll leave you be.", "Two clear no's: thank them, log it, move on. In one study only 12% of aesthetics enquiries got a reply the same day (RealSelf 2015, via Modern Aesthetics)."],
  ["O7a", "Too busy", "totally get it, when's a quieter time? I'll book it in for then.", "Respect it and get a time. Two set times beat 'whenever suits'."],
  ["O7b", "Too busy", "i'll be 20 seconds then: we help clinics turn more of their enquiries into booked appointments, and it's performance-based. is tomorrow morning or afternoon better for 15 mins with fred?", "Respect it and get a time. Two set times beat 'whenever suits'."],
  ["O8a", "They say they're full", "is that across everything, or are there treatments with a bit more space?", "Full often means full on cheaper treatments. Find the gap."],
  ["O8b", "They say they're full", "that's a great spot to be in. are you full on the higher-value treatments too, or mainly the quicker ones? that's usually where the room is.", "Full often means full on cheaper treatments. Find the gap."],
  ["O9a", "Tried it before / burned by agencies", "that's fair, and it's exactly why it's performance-based: 15 booked appointments in 30 days, or you don't pay their monthly fee. what went wrong last time?", "Agree they were right to be careful, then ask what went wrong and listen."],
  ["O9b", "Tried it before / burned by agencies", "you're right to be wary. what happened last time? fred can tell you straight in 15 mins whether this is any different for your clinic.", "Agree they were right to be careful, then ask what went wrong and listen."],
  ["O10a", "No budget / too expensive", "fair, and that's why it's performance-based: 15 booked appointments in 30 days, or you don't pay their monthly fee. worth seeing what that'd look like for you?", "Never discount or promise results. Lean on the performance basis."],
  ["O10b", "No budget / too expensive", "totally get it. most clinics feel that until they see how many enquiries they're already paying for that never book. 15 mins with fred and you decide.", "Never discount or promise results. Lean on the performance basis."],
  ["O11a", "Need to check with my partner", "makes sense. can they jump on the call with fred too? what day suits you both?", "Get both decision-makers on the call with Fred."],
  ["O11b", "Need to check with my partner", "of course. it's 15 mins, so it's easiest with both of you there. is [day] or [day] better?", "Get both decision-makers on the call with Fred."],
  ["O12a", "How did you get my number?", "it's on your google listing. if you'd rather we didn't call again, i'll take you off our list now.", "Straight answer. If they ask to be removed, mark Do not call."],
  ["O12b", "How did you get my number?", "it's the number on your google business listing. happy to take you off our list if you'd prefer.", "Straight answer. If they ask to be removed, mark Do not call."],
  ["O13a", "Is this a sales call?", "it is, i'll be honest. we help clinics book more of the enquiries they already get, performance-based. can i ask you one quick question and you tell me if it's relevant?", "Own it. Honesty buys you the next 30 seconds."],
  ["O13b", "Is this a sales call?", "yeah, fair question. it's 30 seconds, then you can tell me to go away: how fast does a new enquiry usually hear back from you?", "Own it. Honesty buys you the next 30 seconds."]
];
var KNOWN_PUSHBACK = ["agency", "are you a salesperson", "are you selling", "at capacity", "automated", "automation", "bad experience", "bad time", "been burned", "booked out", "booked up", "booking system", "boulevard", "business partner", "busy", "call back later", "call me back", "can you text", "can't afford", "can't spend", "chatbot", "clinic manager", "co-owner", "crm", "didn't work", "do not call", "do not call us", "do they know you", "does he know you", "does she know you", "doesn't deal with", "doesn't work", "don't call again", "don't do cold calls", "email it", "email me", "expecting you", "expecting your call", "fully booked", "general email", "give her a message", "give him a message", "got burned", "have you spoken before", "have you worked with us", "he wouldn't", "he's not in", "he's not interested", "he's off", "he's out", "heard it all before", "how did you get my number", "how did you get this number", "how expensive", "how much", "i am the manager", "i deal with", "i handle", "i look after", "i make those decisions", "i'll let her know", "i'll let him know", "i'll tell her you called", "i'm in charge", "i'm the manager", "in a meeting", "in a procedure", "in a treatment", "in house", "in regards to", "in the middle of", "in treatment", "in-house", "info email", "is he expecting", "is she expecting", "is this a sales call", "is this sales", "leave a message", "marketing company", "marketing guy", "marketing person", "marketing team", "may i ask who", "mindbody", "money is tight", "money's tight", "my husband", "my wife", "never works", "no availability", "no budget", "no room", "no sales", "no space", "no thank you", "no thanks", "no time", "not a good time", "not available", "not for us", "not here", "not in at the moment", "not in the budget", "not in today", "not interested", "not something he", "not something she", "not taking", "office manager", "on holiday", "other owner", "our own marketing", "pass it on", "pass on a message", "podium", "practice manager", "pretty full", "price", "pricing", "remove us", "run it by", "sales calls", "send a text", "send an email", "send it over", "send it to our email", "send me a text", "send me an email", "send me information", "send me some info", "send me something", "send me the info", "she wouldn't", "she's not in", "she's not interested", "she's off", "she's out", "slammed", "software", "solicitation", "soliciting", "solicitors", "someone does our marketing", "swamped", "take a message", "take us off", "talk to my partner", "telemarketing", "text back", "text me", "the cost", "tight right now", "too expensive", "tried it before", "tried that", "tried this before", "unavailable", "vagaro", "vendors", "waste of money", "we are full", "we are good", "we don't accept", "we have a system", "we're all set", "we're fine", "we're full", "we're good", "we're okay", "we're set", "what are you calling about", "what are you selling", "what company", "what do you charge", "what does it cost", "what is it regarding", "what is this about", "what is this in reference", "what's it about", "what's it cost", "what's it regarding", "what's the call about", "what's the nature of", "what's this about", "what's this in reference to", "what's this regarding", "where are you calling from", "where did you get my number", "where'd you get", "who are you with", "who do you work for", "who is calling", "who is this", "who's calling", "who's this", "with a client", "with a patient", "won't be interested", "wouldn't be interested", "you can talk to me", "your fee", "zenoti"];
var REACH = ['Reception only', 'Owner or manager', 'Voicemail / nobody'];
var SEED_LINE = 'Taiwo\'s script as it is: "hi, i was just wondering, are you taking on any new patients at the moment?" Reveal straight away, then "am i speaking to the owner?"';

function activeLines_() {
  var sh = tab_(ss_(), 'Lines', LINE_HEAD), t = rows_(sh);
  if (!t.rows.length) { sh.appendRow(['L1', SEED_LINE, 'Yes', new Date(), 'Starting point (the current script)']); t = rows_(sh); }
  return t.rows.filter(function (r) { return /^y/i.test(String(r.Active)) && String(r.Line).trim(); })
    .map(function (r) { return { id: String(r['Line ID']), text: String(r.Line), weight: Number(r.Weight) > 0 ? Number(r.Weight) : 1 }; });
}
/** Picks an active line, more often the ones winning (Weight). The list is cached 5 minutes so calls stay fast. */
function lineFor_() {
  var c = CacheService.getScriptCache(), raw = c.get('lines'), list = raw ? JSON.parse(raw) : null;
  if (!list) { list = activeLines_(); c.put('lines', JSON.stringify(list), 300); }
  if (!list.length) return null;
  var tot = list.reduce(function (s, l) { return s + (l.weight || 1); }, 0), r = Math.random() * tot;   // more calls to what's winning
  for (var i = 0; i < list.length; i++) { r -= list[i].weight || 1; if (r <= 0) return { id: list[i].id, text: list[i].text }; }
  return { id: list[list.length - 1].id, text: list[list.length - 1].text };
}
/** Called by start_ straight after the Calls row is added (inside the lock). Returns the line to show, or null. */
function learnStart_(id) {
  var ln = lineFor_(); if (!ln) return null;
  var sh = tab_(ss_(), 'Calls', CALL_HEAD.concat(CALL_HEAD_LEARN)), last = sh.getLastRow();
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  if (String(sh.getRange(last, head.indexOf('Call ID') + 1).getValue()) !== id) return ln;
  sh.getRange(last, head.indexOf('Line ID') + 1).setValue(ln.id);
  return ln;
}
/** Called by outcome_: saves who the rep got to and (if Live help was on) what the clinic said, on that call's row. */
function learnOutcome_(w, req) {
  if (!req.callId) return;
  var reached = REACH.indexOf(String(req.reached || '')) !== -1 ? String(req.reached) : '', tr = String(req.transcript || '').slice(0, 5000);
  var pops = String(req.pops || '').replace(/[^A-Za-z0-9 ,'?-]/g, '').slice(0, 200);
  if (!reached && !tr && !pops) return;
  var sh = tab_(ss_(), 'Calls', CALL_HEAD.concat(CALL_HEAD_LEARN)), t = rows_(sh);
  var c = t.rows.filter(function (r) { return r['Call ID'] === req.callId && String(r['Rep email']).toLowerCase() === w.email; })[0];
  if (!c) return;
  var set = {}; if (reached) set.Reached = reached; if (tr) set.Transcript = tr; if (pops) set.Pops = pops;
  setCells_(sh, t.head, c._row, set);
}
/** Staff only: every line with its numbers. Past reception = owner or manager ÷ (owner or manager + reception only). */
function linesStats_(w) {
  if (!w.staff) return { ok: false, error: 'Staff only.' };
  var lines = rows_(tab_(ss_(), 'Lines', LINE_HEAD)).rows;
  if (!lines.length) { activeLines_(); lines = rows_(ss_().getSheetByName('Lines')).rows; }
  var calls = rows_(tab_(ss_(), 'Calls', CALL_HEAD.concat(CALL_HEAD_LEARN))).rows, by = {};
  calls.forEach(function (c) {
    var id = String(c['Line ID'] || ''); if (!id || c.Practice === true || /^TEST/.test(String(c['Lead ID']))) return;
    var x = by[id] || (by[id] = { calls: 0, answered: 0, owner: 0, reception: 0, booked: 0, words: 0 });
    x.calls++; if (c.Answered === true) x.answered++;
    if (c.Reached === 'Owner or manager') x.owner++; if (c.Reached === 'Reception only') x.reception++;
    if (String(c.Result) === 'Booked') x.booked++; if (String(c.Transcript || '').trim()) x.words++;
  });
  var as = {}; calls.forEach(function (c) { if (!c.Reached || c.Practice === true) return; var win = c.Reached === 'Owner or manager' || String(c.Result) === 'Booked';
    String(c.Pops || '').split(',').map(function (p) { return p.trim(); }).filter(String).forEach(function (id) { var x = as[id] || (as[id] = { shown: 0, wins: 0 }); x.shown++; if (win) x.wins++; }); });
  answersFor_();
  var answers = rows_(ss_().getSheetByName('Answers')).rows.map(function (r) { var id = String(r['Answer ID']); return { id: id, obj: String(r.Objection), text: String(r.Answer), active: /^y/i.test(String(r.Active)), weight: Number(r.Weight) || 1, notes: String(r.Notes || ''), stats: as[id] || { shown: 0, wins: 0 } }; });
  var hs = ss_().getSheetByName('Heard'), heard = hs ? rows_(hs).rows.map(function (r) { return { phrase: String(r.Phrase), calls: Number(r.Calls) || 0 }; }).filter(function (h) { return h.phrase; }) : [];
  var last = ''; try { last = PropertiesService.getScriptProperties().getProperty('LEARN_LAST') || ''; } catch (e) {}
  return { ok: true, answers: answers, heard: heard, last: last, lines: lines.map(function (r) {
    var id = String(r['Line ID']);
    return { id: id, text: String(r.Line), active: /^y/i.test(String(r.Active)), weight: Number(r.Weight) || 1, notes: String(r.Notes || ''), stats: by[id] || { calls: 0, answered: 0, owner: 0, reception: 0, booked: 0, words: 0 } };
  }) };
}

/** Active answers for the rep's screen (sent with nvLeads). Cached 5 minutes. */
function answersFor_() {
  var c = CacheService.getScriptCache(), raw = c.get('answers'); if (raw) return JSON.parse(raw);
  var sh = tab_(ss_(), 'Answers', ANSWER_HEAD), t = rows_(sh);
  if (!t.rows.length) { SEED_ANSWERS.forEach(function (a) { sh.appendRow([a[0], a[1], a[2], a[3], 'Yes', 1, new Date(), 'Starting point (3 Dec set)']); }); t = rows_(sh); }
  var list = t.rows.filter(function (r) { return /^y/i.test(String(r.Active)) && String(r.Answer).trim() && String(r.Objection).trim(); })
    .map(function (r) { return { id: String(r['Answer ID']), obj: String(r.Objection), text: String(r.Answer), note: String(r.Tip || ''), weight: Number(r.Weight) > 0 ? Number(r.Weight) : 1 }; });
  c.put('answers', JSON.stringify(list), 300);
  return list;
}

// ---- once a day: score everything on real results ----
function wilson_(w, n, z) { if (!n) return [0, 1]; var p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - m) / d, (c + m) / d]; }
/** One group of versions (all lines, or all answers to one objection): set Weight, switch off a clear loser. */
function score_(sh, head, rows, idCol, stats, today) {
  var act = rows.filter(function (r) { return /^y/i.test(String(r.Active)); }); if (!act.length) return [];
  var rate = function (r) { var x = stats[String(r[idCol])] || { n: 0, w: 0 }; return (x.w + 1) / (x.n + 2); };
  var best = act.reduce(function (b, r) { return rate(r) > rate(b) ? r : b; }, act[0]), bx = stats[String(best[idCol])] || { n: 0, w: 0 }, out = [];
  act.forEach(function (r) {
    var x = stats[String(r[idCol])] || { n: 0, w: 0 }, wt = Math.max(0.1, Math.round(Math.pow(rate(r) / rate(best), 3) * 100) / 100), set = { Weight: wt };
    var live = act.filter(function (a) { return /^y/i.test(String(a.Active)); }).length;
    if (r !== best && live > 1 && x.n >= MIN_TRIES && bx.n >= MIN_TRIES && wilson_(x.w, x.n, 1.64)[1] < wilson_(bx.w, bx.n, 1.64)[0]) {
      set.Active = 'No'; r.Active = 'No';
      set.Notes = (String(r.Notes || '') + ' Switched off ' + today + ': ' + Math.round(x.w / x.n * 100) + '% of ' + x.n + ' vs ' + best[idCol] + ' ' + Math.round(bx.w / bx.n * 100) + '% of ' + bx.n + '.').trim();
      out.push(String(r[idCol]));
    }
    setCells_(sh, head, r._row, set);
  });
  return out;
}
var COMMON_ = /^(thank you for|thanks for calling|how can i|can i help|this is the|calling about|is this the|i don t|i m not|we don t|do you have|what is it|can you hold|one moment please|let me see|hold on one)/;
function learnDaily_() {
  var ss = ss_(), today = Utilities.formatDate(new Date(), UK, 'd MMM');
  var calls = rows_(tab_(ss, 'Calls', CALL_HEAD.concat(CALL_HEAD_LEARN))).rows.filter(function (c) { return c.Practice !== true && !/^TEST/.test(String(c['Lead ID'])); });
  // lines: a win = got to the owner or manager (out of calls where the rep said who they got to)
  var ls = {}; calls.forEach(function (c) { var id = String(c['Line ID'] || ''); if (!id || (c.Reached !== 'Owner or manager' && c.Reached !== 'Reception only')) return; var x = ls[id] || (ls[id] = { n: 0, w: 0 }); x.n++; if (c.Reached === 'Owner or manager') x.w++; });
  var lsh = tab_(ss, 'Lines', LINE_HEAD), lt = rows_(lsh), off = score_(lsh, lt.head, lt.rows, 'Line ID', ls, today);
  // answers: a win = that call got to the owner or booked
  var as = {}; calls.forEach(function (c) { if (!c.Reached) return; var win = c.Reached === 'Owner or manager' || String(c.Result) === 'Booked';
    String(c.Pops || '').split(',').map(function (p) { return p.trim(); }).filter(String).forEach(function (id) { var x = as[id] || (as[id] = { n: 0, w: 0 }); x.n++; if (win) x.w++; }); });
  var ash = tab_(ss, 'Answers', ANSWER_HEAD), at = rows_(ash), groups = {};
  at.rows.forEach(function (r) { var k = String(r.Objection); (groups[k] = groups[k] || []).push(r); });
  Object.keys(groups).forEach(function (k) { off = off.concat(score_(ash, at.head, groups[k], 'Answer ID', as, today)); });
  // pushback with no answer yet: 3-4 word phrases the clinic said on calls stuck at reception / not interested, in 3+ calls
  var since = Date.now() - 7 * 864e5, count = {}, ex = {};
  calls.forEach(function (c) {
    if (!(c.Started instanceof Date) || c.Started.getTime() < since || !String(c.Transcript || '').trim()) return;
    if (!(c.Reached === 'Reception only' || /not interested/i.test(String(c.Result)))) return;
    var words = String(c.Transcript).split('\n').filter(function (l) { return /^Clinic:/.test(l); }).join(' ').replace(/^Clinic:\s*/gm, ' ').toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/'/g, ' ').split(/\s+/).filter(String), seen = {};
    for (var n = 3; n <= 4; n++) for (var i = 0; i + n <= words.length; i++) { var g = words.slice(i, i + n).join(' '); if (seen[g] || COMMON_.test(g)) continue; seen[g] = 1; count[g] = (count[g] || 0) + 1; ex[g] = ex[g] || String(c['Call ID']); }
  });
  var known = function (g) { return KNOWN_PUSHBACK.some(function (k) { k = k.replace(/'/g, ' '); return g.indexOf(k) > -1 || k.indexOf(g) > -1; }); };   // already has an answer
  var top = Object.keys(count).filter(function (g) { return count[g] >= 3 && !known(g); }).sort(function (a, b) { return count[b] - count[a]; }).slice(0, 20);
  var hsh = tab_(ss, 'Heard', HEARD_HEAD); if (hsh.getLastRow() > 1) hsh.getRange(2, 1, hsh.getLastRow() - 1, HEARD_HEAD.length).clearContent();
  if (top.length) hsh.getRange(2, 1, top.length, 4).setValues(top.map(function (g) { return [g, count[g], ex[g], today]; }));
  CacheService.getScriptCache().removeAll(['lines', 'answers']);
  var coach = { ok: false }; try { coach = coachDaily_(new Date(Date.now() - 864e5)); PropertiesService.getScriptProperties().setProperty('COACH_LAST', JSON.stringify(coach).slice(0, 9000)); } catch (e) {}
  return { ok: true, switchedOff: off, heard: top.length, coach: !!coach.ok };
}
/** Runs learnDaily_ once per UK day; called from nvLeads. Never throws. */
function learnMaybe_() {
  try {
    var pr = PropertiesService.getScriptProperties(), day = Utilities.formatDate(new Date(), UK, 'yyyy-MM-dd');
    if (pr.getProperty('LEARN_DAY') === day) return;
    pr.setProperty('LEARN_DAY', day);   // mark first, so two reps loading at once don't both run it
    pr.setProperty('LEARN_LAST', JSON.stringify(learnDaily_()));
  } catch (e) { try { PropertiesService.getScriptProperties().setProperty('LEARN_LAST', JSON.stringify({ ok: false, error: String(e) })); } catch (x) {} }
}

/** Daily coach summary (3 Dec 2026): what happened on the Nuvora phones on one UK day, from the Calls tab only (free, no AI).
 *  Per rep: dials, picked up, got to the owner, stuck at reception, booked, how much of the talking the rep did.
 *  Where calls died: which pushback popped up on calls stuck at reception vs calls that got through.
 *  Calls worth a listen: the ones that booked or got to the owner, longest first, with how they opened.
 *  No targets, no ranking of people: numbers for coaching only. */
function coachDaily_(day) {
  var d0 = Utilities.formatDate(day, UK, 'yyyy-MM-dd'), label = Utilities.formatDate(day, UK, 'EEE d MMM');
  var calls = rows_(tab_(ss_(), 'Calls', CALL_HEAD.concat(CALL_HEAD_LEARN))).rows.filter(function (c) {
    return c.Started instanceof Date && Utilities.formatDate(c.Started, UK, 'yyyy-MM-dd') === d0 && c.Practice !== true && !/^TEST/.test(String(c['Lead ID']));
  });
  var names = {}; try { rows_(ss_().getSheetByName('Answers')).rows.forEach(function (a) { names[String(a['Answer ID'])] = String(a.Objection); }); } catch (e) {}
  var dn = {}; try { rows_(ss_().getSheetByName('Dialers')).rows.forEach(function (d) { dn[String(d.Email).toLowerCase()] = String(d.Name || ''); }); } catch (e) {}   // names, never emails
  var reps = {}, died = {}, through = {}, best = [];
  calls.forEach(function (c) {
    var who = String(c.Rep || dn[String(c['Rep email']).toLowerCase()] || 'Unknown rep').split(' ')[0], x = reps[who] || (reps[who] = { dials: 0, picked: 0, owner: 0, reception: 0, booked: 0, repWords: 0, allWords: 0 });
    x.dials++; var picked = c.Answered instanceof Date || Number(c.Seconds) > 0; if (picked) x.picked++;
    if (c.Reached === 'Owner or manager') x.owner++; if (c.Reached === 'Reception only') x.reception++; if (String(c.Result) === 'Booked') x.booked++;
    var tr = String(c.Transcript || '');
    tr.split('\n').forEach(function (l) { var n = l.replace(/^(Rep|Clinic):\s*/, '').split(/\s+/).filter(String).length; x.allWords += n; if (/^Rep:/.test(l)) x.repWords += n; });
    var objs = String(c.Pops || '').split(',').map(function (p) { p = p.trim(); return names[p] || p; }).filter(String);
    var bucket = c.Reached === 'Reception only' || /not interested/i.test(String(c.Result)) ? died : (c.Reached === 'Owner or manager' || String(c.Result) === 'Booked' ? through : null);
    if (bucket) objs.forEach(function (o) { bucket[o] = (bucket[o] || 0) + 1; });
    if ((c.Reached === 'Owner or manager' || String(c.Result) === 'Booked') && tr.trim()) {
      var opener = tr.split('\n').filter(function (l) { return /^Rep:/.test(l); }).slice(0, 2).join(' ').replace(/^Rep:\s*/, '').slice(0, 220);
      best.push({ lead: String(c['Lead ID']), clinic: String(c.Clinic || ''), rep: who, secs: Number(c.Seconds) || 0, booked: String(c.Result) === 'Booked', line: String(c['Line ID'] || ''), opener: opener });
    }
  });
  var top = function (o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 5).map(function (k) { return { obj: k, calls: o[k] }; }); };
  best.sort(function (a, b) { return (b.booked ? 1 : 0) - (a.booked ? 1 : 0) || b.secs - a.secs; });
  var heard = []; try { var hs = ss_().getSheetByName('Heard'); if (hs) heard = rows_(hs).rows.slice(0, 5).map(function (r) { return { phrase: String(r.Phrase), calls: Number(r.Calls) || 0 }; }).filter(function (h) { return h.phrase; }); } catch (e) {}
  return { ok: true, day: label, calls: calls.length,
    reps: Object.keys(reps).sort().map(function (k) { var x = reps[k]; return { rep: k, dials: x.dials, picked: x.picked, owner: x.owner, reception: x.reception, booked: x.booked, talk: x.allWords >= 80 ? Math.round(x.repWords / x.allWords * 100) : null }; }),
    died: top(died), through: top(through), best: best.slice(0, 3), heard: heard };
}
/** Staff: today so far, or the saved summary for yesterday. */
function coachNow_(w, req) {
  if (!w.staff) return { ok: false, error: 'Staff only.' };
  if (req && req.today) return coachDaily_(new Date());
  var raw = ''; try { raw = PropertiesService.getScriptProperties().getProperty('COACH_LAST') || ''; } catch (e) {}
  return raw ? JSON.parse(raw) : coachDaily_(new Date(Date.now() - 864e5));
}
