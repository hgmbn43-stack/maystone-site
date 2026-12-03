/** Reception lines that level up (3 Dec 2026).
 *  Each real call is handed one active line from the "Lines" tab (taking turns), shown on the rep's call screen.
 *  After the call the rep taps who they got to (reception only / owner or manager / voicemail). With Live help on,
 *  what the clinic said is saved on the call row too. nvLines shows, per line, how often it got past reception.
 *  Losing lines are switched off (Active = No) and new ones added in the Lines tab, only after Harvey OKs the wording.
 *  Nothing here can stop a call: every hook is wrapped so a failure is ignored. */
var CALL_HEAD_LEARN = ['Line ID', 'Reached', 'Transcript'];
var LINE_HEAD = ['Line ID', 'Line', 'Active', 'Added', 'Notes'];
var REACH = ['Reception only', 'Owner or manager', 'Voicemail / nobody'];
var SEED_LINE = 'Taiwo\'s script as it is: "hi, i was just wondering, are you taking on any new patients at the moment?" Reveal straight away, then "am i speaking to the owner?"';

function activeLines_() {
  var sh = tab_(ss_(), 'Lines', LINE_HEAD), t = rows_(sh);
  if (!t.rows.length) { sh.appendRow(['L1', SEED_LINE, 'Yes', new Date(), 'Starting point (the current script)']); t = rows_(sh); }
  return t.rows.filter(function (r) { return /^y/i.test(String(r.Active)) && String(r.Line).trim(); })
    .map(function (r) { return { id: String(r['Line ID']), text: String(r.Line) }; });
}
/** Takes turns between the active lines. The list is cached 5 minutes so calls stay fast. */
function lineFor_() {
  var c = CacheService.getScriptCache(), raw = c.get('lines'), list = raw ? JSON.parse(raw) : null;
  if (!list) { list = activeLines_(); c.put('lines', JSON.stringify(list), 300); }
  if (!list.length) return null;
  var n = Number(c.get('lineN') || 0); c.put('lineN', String(n + 1), 21600);
  return list[n % list.length];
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
  if (!reached && !tr) return;
  var sh = tab_(ss_(), 'Calls', CALL_HEAD.concat(CALL_HEAD_LEARN)), t = rows_(sh);
  var c = t.rows.filter(function (r) { return r['Call ID'] === req.callId && String(r['Rep email']).toLowerCase() === w.email; })[0];
  if (!c) return;
  var set = {}; if (reached) set.Reached = reached; if (tr) set.Transcript = tr;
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
  return { ok: true, lines: lines.map(function (r) {
    var id = String(r['Line ID']);
    return { id: id, text: String(r.Line), active: /^y/i.test(String(r.Active)), notes: String(r.Notes || ''), stats: by[id] || { calls: 0, answered: 0, owner: 0, reception: 0, booked: 0, words: 0 } };
  }) };
}
