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
// Starting answers = Taiwo's setter guide (same as objections.js). Names must match nvlive.js.
var SEED_ANSWERS = [
  ['A1', 'How much is it?', 'depends on the clinic, fred goes through it properly. part of it\'s results-based, so it\'s worth the 15 mins.', 'Never say prices or "you pay nothing".'],
  ['A2', 'We\'ve already got a marketing agency', 'makes sense. are they calling enquiries back within 5 minutes? that\'s usually where bookings get lost. worth a look with fred.', ''],
  ['A3', 'Just send me an email', 'can do, but it\'s easier to see it for your clinic. 15 mins with fred, then you decide. does [day] work?', ''],
  ['A4', 'Not interested', 'no worries. last thing: are you fully booked, or is there room for more?', 'If the answer\'s still no, thank them and log it.'],
  ['A5', 'Too busy', 'totally get it, when\'s a quieter time? I\'ll book it in for then.', ''],
  ['A6', 'They say they\'re full', 'is that across everything, or are there treatments with a bit more space?', '']
];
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
  if (!t.rows.length) { SEED_ANSWERS.forEach(function (a) { sh.appendRow([a[0], a[1], a[2], a[3], 'Yes', 1, new Date(), 'Starting point (setter guide)']); }); t = rows_(sh); }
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
  var known = SEED_ANSWERS.map(function (a) { return a[1].toLowerCase(); }).join(' ');
  var top = Object.keys(count).filter(function (g) { return count[g] >= 3 && known.indexOf(g) === -1; }).sort(function (a, b) { return count[b] - count[a]; }).slice(0, 20);
  var hsh = tab_(ss, 'Heard', HEARD_HEAD); if (hsh.getLastRow() > 1) hsh.getRange(2, 1, hsh.getLastRow() - 1, HEARD_HEAD.length).clearContent();
  if (top.length) hsh.getRange(2, 1, top.length, 4).setValues(top.map(function (g) { return [g, count[g], ex[g], today]; }));
  CacheService.getScriptCache().removeAll(['lines', 'answers']);
  return { ok: true, switchedOff: off, heard: top.length };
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
