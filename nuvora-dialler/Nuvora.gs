/**
 * Maystone – Nuvora dialler backend (29 Nov 2026).
 *
 * A separate Apps Script web app, so the live portal script is not touched. The portal page (maystone.uk/login)
 * sends the rep's normal portal session; this script checks it with the portal ("me") and then:
 *   - says whether the rep is on the Nuvora trial (Dialers tab), their US number and Calendly link
 *   - deals Nuvora leads to them (Leads tab, filled from Nuvora's weekly upload)
 *   - gives the browser a short-lived Twilio calling token for click-to-call (only when calling is allowed)
 *   - logs every call (who, when, how long, estimated cost) and every outcome
 * Calling rules: manual click-to-call only, one call at a time, nothing after 22:00 UK, only 8am-8pm in the
 * clinic's own time zone, max 3 tries per lead per day, and nobody but staff can dial until
 * Settings > "Live (agreement signed)" is Yes.
 *
 * Setup (Harvey):
 *   1. Run setup() once: creates the "Maystone – Nuvora dialler" sheet (Leads, Dialers, Calls, Settings).
 *   2. Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone. Approve the permissions.
 *   3. In the portal (Admin > Nuvora): paste the Twilio Account SID + Auth Token, then press "Set up calling" (creates the
 *      calling profile, the connection and one login per dialer, and links your US numbers to the dialers).
 */

var PORTAL_API = 'https://script.google.com/macros/s/AKfycbyTMyA_Ut2nhNpUGAPh0Yt-DcIBOSwLOyFFeKCAOWDEAsJX8HpJdHxuADivs71IWXY/exec';
var STAFF_EMAILS = ['harvey@maystone.uk'];
// Limited managers (portal me.limited, e.g. Kameron): can look at everything and switch a rep on or off Nuvora. Nothing else: no settings, keys, numbers, test leads or dialling.
var NV_LIMITED_OK = ['nvMe', 'nvBoard', 'nvLeads', 'nvBookings', 'nvSlots', 'nvMissed', 'nvAdmin', 'nvLive', 'nvAllMissed', 'nvAllBookings', 'nvSetDialer'];
var UK = 'Europe/London';
var SELF_URL = 'https://script.google.com/macros/s/AKfycbxH9utj2bLpS5FyX1Ji8nh_JA1py97--XyiJyHhnM7W7RpikakkfJui-9y-tIt7Hz69Sg/exec';   // this script's web app (Twilio asks it what to do with each call)
var TW = 'https://api.twilio.com/2010-04-01/Accounts/';   // switched from Telnyx 30 Nov 2026 (Telnyx wouldn't verify a UK account for US numbers)

var LEAD_HEAD = ['Lead ID', 'Clinic', 'Owner', 'Phone', 'Email', 'Website', 'City', 'State', 'Timezone', 'Nuvora notes', 'Week',
  'Assigned to', 'Assigned at', 'Status', 'Tries', 'Tries today', 'Last called', 'Call back at', 'Booked for', 'Rep notes',
  'Booked by', 'Booked on', 'Call with Fred (UK)', 'Fred call result',
  // 29 Nov v3: shared calendar + the rep's brief for the second call + what happened on it
  'Call with', 'Spoke to', 'Decision maker joining', 'Clinic size', 'Gets patients from', 'Current agency', 'Room for more',
  'Quiet days', 'Treatments to grow', 'What interested them', 'Worries raised', 'Best contact', 'Temperature', 'Brief for the call',
  'Second call notes', 'Next step', 'Calendar event', 'Clinic invite', 'Reminder sent'];
var BRIEF = { spoke: 'Spoke to', dm: 'Decision maker joining', size: 'Clinic size', source: 'Gets patients from', agency: 'Current agency',
  room: 'Room for more', quiet: 'Quiet days', grow: 'Treatments to grow', why: 'What interested them', worries: 'Worries raised',
  contact: 'Best contact', temp: 'Temperature', brief: 'Brief for the call' };
var CALL_HEAD = ['Call ID', 'Rep email', 'Rep', 'Lead ID', 'Clinic', 'To', 'From', 'Started', 'Answered', 'Ended', 'Seconds',
  'Billable mins', 'Est cost $', 'Twilio call ID', 'Result', 'Practice'];
var NUM_HEAD = ['Number', 'State', 'Use', 'Bought', 'Notes'];   // Use: Rep (a rep's own line) or Local (shared pool, picked to match the clinic's state)
var DIALER_HEAD = ['Name', 'Email', 'On trial', 'US number', 'Calendly link', 'Telnyx credential ID', 'Notes'];   // 'Telnyx credential ID' no longer used (Twilio)
var SETTINGS = [
  ['Live (agreement signed)', 'No', 'Yes = trial dialers can call. Until then only staff can test.'],
  ['Partner name', 'Nuvora Scaling', 'Shown on the screen: "Calling for ..."'],
  ['UK cut-off hour', 22, 'No calls at or after this hour, UK time.'],
  ['Earliest hour (their time)', 8, 'No calls before this hour in the clinic\'s time zone.'],
  ['Latest hour (their time)', 20, 'No calls at or after this hour in the clinic\'s time zone.'],
  ['Max tries per lead per day', 3, ''],
  ['Leads per batch', 25, '"Get leads" gives a rep this many at a time.'],
  ['Cost per minute $', 0.018, 'Twilio US outbound $0.014 + browser $0.004 (twilio.com/voice/pricing/us, checked 30 Nov 2026).'],
  ['Number cost per month $', 1.15, 'Per US number.'],
  ['Partner share of costs', 0.5, '50/50 agreed 28 Nov 2026.'],
  ['Daily spend limit $', 10, 'Safety cap: no new calls once the day\'s estimated cost passes this.'],
  ['Trades yes rate', 0.057, 'Previews booked per trade call dialled: 66 of 1,161 (our own data, 25 Nov 2026). Used to make the leaderboard fair across offers.'],
  ['Min dials before weighting', 200, 'Until Nuvora has this many real dials, a Nuvora booking scores the same as a preview.'],
  ['Second call with', 'Fred & Taiwo', 'Who takes the booked call. One name = one shared calendar. Comma-separated (e.g. Fred, Taiwo) = a calendar each.'],
  ['Slot minutes', 30, 'Length of each bookable slot. A slot can only be booked once per calendar.'],
  ['Slot days', 'Mon,Tue,Wed,Thu,Fri', 'Days the second call can be booked.'],
  ['First slot (UK)', '08:00', 'Harvey 29 Nov: 8am–10pm UK for now.'],
  ['Last slot (UK)', '21:30', 'Last slot START time, UK (21:30 so the call ends by 22:00).'],
  ['Days ahead to book', 14, 'How far ahead reps can book.'],
  ['Late slots until (UK)', '23:30', 'Exceptions only: reps can tick "later time" to book after the normal last slot, up to this start time (UK).'],
  ['Intro email from name', '{rep} at Maystone Sales Group', '"Owner not in – email": the sender name the clinic sees. {rep} = the rep\'s first name.'],
  ['Intro email reply-to', '', 'Where replies go. Blank = the sending address.'],
  ['Postal address (emails)', 'Maystone Sales Group, 14 New Timber Gardens, Shoreham-by-Sea, BN43 5GQ, United Kingdom', 'US law (CAN-SPAM): every sales email shows a real postal address.'],
  ['Invite emails', '', 'Fred & Taiwo\'s emails, comma-separated: each booking goes in their Google Calendar with the rep\'s brief.'],
  ['Invite the clinic', 'No', 'Yes = the clinic owner also gets a calendar invite + a reminder email the day before (only if we have their email). It comes from harvey@maystone.uk.'],
  ['Call length mins', 15, 'Length of the calendar event for the second call.']
];
var FRED_RESULTS = ['Booked', 'Held', 'No-show', 'Cancelled', 'Rescheduled', 'Closed'];
var FREE_RESULTS = ['Cancelled', 'Rescheduled'];   // these give the slot back
var STATUSES = ['New', 'No answer', 'Voicemail', 'Call back', 'Owner not in – email', 'Call back – decision-maker', 'Booked', 'Not interested', 'Wrong number', 'Do not call'];
/** 1 Dec: outcomes that put the lead in the call-back calendar. Only 'Booked' counts as a booking. */
var CB_STATUSES = ['Call back', 'Owner not in – email', 'Call back – decision-maker'];
var LEAD_HEAD_V4 = ['Ask for', 'Spoke to (front desk)', 'Best time for owner', 'Direct number', 'Owner email', 'Email type', 'Intro email sent', 'Intro emails', 'Do not email'];
var CLOSED = ['Booked', 'Not interested', 'Wrong number', 'Do not call', 'Duplicate'];
/* 2 Dec: sections. A lead only sits in "Call now" when it's due. No answer / Voicemail follow Taiwo's 6 touches
   (Day 1, 2, 3, 5, 8, 10), then park for 30 days. Call-backs are due at their time. */
var FOLLOW_STATUSES = ['No answer', 'Voicemail'];
var TOUCH_GAP_DAYS = [1, 1, 2, 3, 2];   // after touch 1 → next day, 2 → +1, 3 → +2, 4 → +3, 5 → +2. After touch 6 → park.
var PARK_DAYS = 30;
var LEAD_HEAD_V5 = ['Touches', 'Last touch day', 'Next due'];
function ukDayStart_(d) { var k = Utilities.formatDate(d, UK, 'yyyy-MM-dd'); return ukToDate_(k, 0); }
function addDays_(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
/** When a lead next belongs in Call now (ms). 0 = due now. parked = finished the 6 touches. */
function dueOf_(r) {
  var st = String(r.Status || 'New');
  if (CLOSED.indexOf(st) !== -1) return { due: 0, parked: false };
  if (CB_STATUSES.indexOf(st) !== -1) {
    if (r['Call back at'] instanceof Date) return { due: r['Call back at'].getTime() - 15 * 60000, parked: false };
    var lc = r['Last called'] instanceof Date ? r['Last called'] : null;
    return { due: lc ? ukDayStart_(addDays_(lc, 1)).getTime() : 0, parked: false };
  }
  if (FOLLOW_STATUSES.indexOf(st) !== -1) {
    var touches = Number(r.Touches) || 0;
    if (r['Next due'] instanceof Date) return { due: r['Next due'].getTime(), parked: touches >= 6 };
    var last = r['Last called'] instanceof Date ? r['Last called'] : null;   // leads logged before 2 Dec: due the day after their last call
    return { due: last ? ukDayStart_(addDays_(last, 1)).getTime() : 0, parked: false };
  }
  return { due: 0, parked: false };
}
/** No answer / Voicemail: count one touch per UK day, set when it's next due. */
function touch_(lead, now) {
  var today = Utilities.formatDate(now, UK, 'yyyy-MM-dd'), n = Number(lead.Touches) || 0;
  if (String(lead['Last touch day'] || '') !== today) n++;
  var set = { Touches: n, 'Last touch day': today };
  if (n >= 6) set['Next due'] = ukDayStart_(addDays_(now, PARK_DAYS));
  else set['Next due'] = ukDayStart_(addDays_(now, TOUCH_GAP_DAYS[n - 1] || 1));
  return set;
}

/* US state -> time zone (main zone for states that span two). */
var STATE_TZ = {
  AL: 'America/Chicago', AK: 'America/Anchorage', AZ: 'America/Phoenix', AR: 'America/Chicago', CA: 'America/Los_Angeles',
  CO: 'America/Denver', CT: 'America/New_York', DE: 'America/New_York', DC: 'America/New_York', FL: 'America/New_York',
  GA: 'America/New_York', HI: 'Pacific/Honolulu', ID: 'America/Boise', IL: 'America/Chicago', IN: 'America/Indiana/Indianapolis',
  IA: 'America/Chicago', KS: 'America/Chicago', KY: 'America/New_York', LA: 'America/Chicago', ME: 'America/New_York',
  MD: 'America/New_York', MA: 'America/New_York', MI: 'America/Detroit', MN: 'America/Chicago', MS: 'America/Chicago',
  MO: 'America/Chicago', MT: 'America/Denver', NE: 'America/Chicago', NV: 'America/Los_Angeles', NH: 'America/New_York',
  NJ: 'America/New_York', NM: 'America/Denver', NY: 'America/New_York', NC: 'America/New_York', ND: 'America/Chicago',
  OH: 'America/New_York', OK: 'America/Chicago', OR: 'America/Los_Angeles', PA: 'America/New_York', RI: 'America/New_York',
  SC: 'America/New_York', SD: 'America/Chicago', TN: 'America/Chicago', TX: 'America/Chicago', UT: 'America/Denver',
  VT: 'America/New_York', VA: 'America/New_York', WA: 'America/Los_Angeles', WV: 'America/New_York', WI: 'America/Chicago',
  WY: 'America/Denver', PR: 'America/Puerto_Rico'
};
var STATE_NAMES = { alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
  'district of columbia': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS',
  kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS',
  missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI',
  'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA',
  'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY', 'puerto rico': 'PR' };

/* ---------------- setup ---------------- */
function setup() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('SHEET_ID'), ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) { ss = SpreadsheetApp.create('Maystone – Nuvora dialler'); p.setProperty('SHEET_ID', ss.getId()); }
  tab_(ss, 'Leads', LEAD_HEAD);
  var d = tab_(ss, 'Dialers', DIALER_HEAD);
  if (d.getLastRow() < 2) d.getRange(2, 1, 3, 3).setValues([['Anil', '', true], ['Gabriel', '', true], ['Kyle', '', true]]);   // 29 Nov: Dylan off Nuvora, Kyle on
  tab_(ss, 'Calls', CALL_HEAD);
  tab_(ss, 'Numbers', NUM_HEAD);
  tab_(ss, 'Missed calls', ['When', 'From', 'To (our number)', 'Clinic (if known)', 'Lead ID', 'Done']);
  var s = tab_(ss, 'Settings', ['Setting', 'Value', 'What it does']);
  var have = s.getLastRow() > 1 ? s.getRange(2, 1, s.getLastRow() - 1, 1).getValues().map(function (r) { return r[0]; }) : [];
  SETTINGS.forEach(function (row) { if (have.indexOf(row[0]) === -1) s.appendRow(row); });
  return 'Ready: ' + ss.getUrl();
}
function tab_(ss, name, head) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var cur = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  head.forEach(function (h) { if (cur.indexOf(h) === -1) { cur.push(h); sh.getRange(1, cur.length).setValue(h); } });
  sh.getRange(1, 1, 1, cur.length).setFontWeight('bold'); sh.setFrozenRows(1);
  return sh;
}
function ss_() { return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID')); }
function settings_() {
  var c = CacheService.getScriptCache(), hit = c.get('settings'); if (hit) return JSON.parse(hit);
  var o = {}; SETTINGS.forEach(function (r) { o[r[0]] = r[1]; });
  var s = ss_().getSheetByName('Settings'); if (s && s.getLastRow() > 1) s.getRange(2, 1, s.getLastRow() - 1, 2).getValues().forEach(function (r) { if (r[0]) o[r[0]] = r[1]; });
  c.put('settings', JSON.stringify(o), 120); return o;
}
function rows_(sh) {
  var lr = sh.getLastRow(), lc = sh.getLastColumn(); if (lr < 2) return { head: sh.getRange(1, 1, 1, lc).getValues()[0].map(String), rows: [] };
  var v = sh.getRange(1, 1, lr, lc).getValues(), head = v[0].map(String);
  return { head: head, rows: v.slice(1).map(function (r, i) { var o = { _row: i + 2 }; head.forEach(function (h, c) { if (h) o[h] = r[c]; }); return o; }) };
}
function setCells_(sh, head, row, obj) { Object.keys(obj).forEach(function (k) { var c = head.indexOf(k); if (c !== -1) sh.getRange(row, c + 1).setValue(obj[k]); });  if (typeof nvxNote_ === 'function') nvxNote_(sh, head, row); }

/* ---------------- who is calling ---------------- */
function who_(session) {
  if (!session) return null;
  var key = 'who5:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(session))).slice(0, 40);
  var c = CacheService.getScriptCache(), hit = c.get(key); if (hit) return JSON.parse(hit);
  var res = UrlFetchApp.fetch(PORTAL_API, { method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true, followRedirects: true,
    payload: JSON.stringify({ action: 'me', session: session }) });
  var m = null; try { m = JSON.parse(res.getContentText()); } catch (e) {}
  if (!m || !m.ok || !m.user || !m.user.email) return null;
  var w = { email: String(m.user.email).toLowerCase(), name: String(m.user.name || ''), staff: !!m.admin || STAFF_EMAILS.indexOf(String(m.user.email).toLowerCase()) !== -1, limited: !!m.limited, partner: String(m.user.role || '') === PARTNER_ROLE,
    offersOff: !!m.offersSet && (m.offers || []).indexOf(String(settings_()['Partner name'] || 'Nuvora Scaling')) === -1,
    rc: (m.offers || []).some(function (o) { return /receptionist/i.test(o); }) };   // 5 Dec: on the AI Receptionist offer (Recep.gs)   // 2 Dec: the rep's Offers list in the portal says they're not on this offer
  if (w.partner) w.staff = false;
  c.put(key, JSON.stringify(w), 900); return w;
}
/** The rep's row on the Dialers tab. Fills in their email the first time, matched on first name. */
function dialer_(w) {
  var sh = ss_().getSheetByName('Dialers'), t = rows_(sh), first = w.name.split(' ')[0].toLowerCase();
  var d = t.rows.filter(function (r) { return String(r.Email).toLowerCase() === w.email; })[0];
  if (!d) {
    var cand = t.rows.filter(function (r) { return !String(r.Email).trim() && String(r.Name).split(' ')[0].toLowerCase() === first; });
    if (cand.length === 1) { d = cand[0]; d.Email = w.email; setCells_(sh, t.head, d._row, { Email: w.email }); }
  }
  return d || null;
}

/* ---------------- calling rules ---------------- */
function stateCode_(s) { s = String(s || '').trim(); if (/^[A-Za-z]{2}$/.test(s)) return s.toUpperCase(); return STATE_NAMES[s.toLowerCase()] || ''; }
function tzOf_(lead) { var tz = String(lead.Timezone || '').trim(); if (/\//.test(tz)) return tz; return STATE_TZ[stateCode_(lead.State)] || ''; }
function e164_(p) {
  var d = String(p || '').replace(/[^\d+]/g, '');
  if (/^\+1\d{10}$/.test(d)) return d;
  d = d.replace(/\D/g, '');
  if (d.length === 10) return '+1' + d;
  if (d.length === 11 && d.charAt(0) === '1') return '+' + d;
  return '';
}
function hourIn_(tz, now) { return Number(Utilities.formatDate(now, tz, 'H')) + Number(Utilities.formatDate(now, tz, 'm')) / 60; }
/** Why this lead can't be called right now, or '' if it can. */
function blocked_(lead, s, now, w) {
  if (String(s['Live (agreement signed)']).toLowerCase() !== 'yes' && !w.staff) return 'The Nuvora trial hasn\'t started yet (waiting for the signed agreement).';
  var uk = hourIn_(UK, now);
  if (uk >= Number(s['UK cut-off hour'])) return 'Calls stop at ' + s['UK cut-off hour'] + ':00 UK time.';
  if (CLOSED.indexOf(String(lead.Status)) !== -1) return 'This lead is closed (' + lead.Status + ').';
  if (!dialNum_(lead, w)) return 'This number isn\'t a valid US number.';
  var tz = tzOf_(lead); if (!tz) return 'No state or time zone for this clinic, so we can\'t check their local time.';
  var h = hourIn_(tz, now);
  if (h < Number(s['Earliest hour (their time)']) || h >= Number(s['Latest hour (their time)'])) return 'It\'s ' + Utilities.formatDate(now, tz, 'h:mm a') + ' for them. Call between ' + s['Earliest hour (their time)'] + 'am and ' + (Number(s['Latest hour (their time)']) - 12) + 'pm their time.';
  var today = Utilities.formatDate(now, UK, 'yyyy-MM-dd'), tt = String(lead['Tries today'] || '').split(':');
  if (tt[0] === today && Number(tt[1]) >= Number(s['Max tries per lead per day'])) return 'Already tried ' + tt[1] + ' times today.';
  return '';
}

/* ---------------- web app ---------------- */
function doGet(e) {
  var p = e && e.parameter || {};
  if (p.unsub) return HtmlService.createHtmlOutput(unsub_(String(p.unsub), String(p.k || ''))).setTitle('Unsubscribe');
  return ContentService.createTextOutput('Maystone Nuvora dialler is running.');
}
function doPost(e) {
  if (e && e.parameter && e.parameter.CallSid) return twiml_(e.parameter);   // Twilio asking what to do with a browser call
  var req = {}; try { req = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'Bad request.' }); }
  try {
    var w = who_(req.session); if (!w) return out_({ ok: false, auth: false, error: 'Please log in again.' });
    var a = String(req.action || '');
    if (req.asPartner === true && !w.partner && !w.limited && STAFF_EMAILS.indexOf(w.email) !== -1) w = { email: w.email, name: w.name, staff: false, partner: true, test: true };   // Harvey previewing the partner view: nothing is written
    if (w.partner) return out_(partner_(w, a, req));   // partner login: its own short list of actions, nothing else (see partner_)
    if (w.limited && NV_LIMITED_OK.indexOf(a) === -1) return out_({ ok: false, error: 'Your login can look at this but not change it. Ask Harvey.' });   // limited manager: deny by default
    if (a === 'nvMe') { try { reminders_(); } catch (x) {} return out_(me_(w)); }
    if (a === 'nvBoard') return out_(board_());
    if (/^rc/.test(a)) return out_(rcRoute_(w, a, req));   // 5 Dec: AI Receptionist UK calls (Recep.gs), separate from Nuvora
    var d = dialer_(w), s = settings_();
    var on = w.staff || (d && d['On trial'] === true && !w.offersOff);
    if (!on) return out_({ ok: false, error: 'You\'re not on the Nuvora trial.' });
    if (a === 'nvLeads') return out_(leads_(w));
    if (a === 'nvGet') return out_(withLock_(function () { return deal_(w, s); }));
    if (a === 'nvStart') return out_(withLock_(function () { return start_(w, d, s, req); }));
    if (a === 'nvToken') return out_(token_(w, d, s));
    if (a === 'nvEnd') return out_(withLock_(function () { return end_(w, s, req); }));
    if (a === 'nvOutcome') return out_(withLock_(function () { return outcome_(w, req); }));
    if (a === 'nvEmailPreview') return out_(emailPreview_(w, req));
    if (a === 'nvBookings') return out_(bookings_(w, false));
    if (a === 'nvSlots') return out_(slots_(w, s, req));
    if (a === 'nvMissed') return out_(missed_(w, false));
    if (a === 'nvIncoming') return out_(incomingFor_(w));
    if (a === 'nvMissedDone') return out_(missedDone_(w, req));
    if (!w.staff) return out_({ ok: false, error: 'Staff only.' });
    if (a === 'nvAdmin') return out_(admin_(s));
    if (a === 'nvLive') return out_(live_());
    if (a === 'nvLines') return out_(linesStats_(w));
    if (a === 'nvCoach') return out_(coachNow_(w, req));
    if (a === 'nvAllMissed') return out_(missed_(w, true));
    if (a === 'nvSetSetting') return out_(setSetting_(req));
    if (a === 'nvAddTestLead') return out_(withLock_(function () { return addTestLead_(w, req); }));
    if (a === 'nvTestStart') return out_(testStart_(w, d, s, req));
    if (a === 'nvSetKey') return out_(setKey_(req));
    if (a === 'nvSetupTelnyx' || a === 'nvSetupCalls') return out_(withLock_(function () { return setupCalls_(s); }));
    if (a === 'nvDebug') return out_(debug_());
    if (a === 'nvBuyLocal') return out_(withLock_(function () { return buyLocal_(req); }));
    if (a === 'nvBuyNumbers') return out_(withLock_(function () { var b = buyNumbers_(req); if (!b.ok) return b; var r = setupCalls_(settings_()); return { ok: r.ok, message: b.message + ' ' + (r.message || r.error || '') }; }));
    if (a === 'nvSaveDialer') return out_(saveDialer_(req));
    if (a === 'nvSetDialer') return out_(withLock_(function () { return setDialer_(req); }));
    if (a === 'nvAllBookings') return out_(bookings_(w, true));
    if (a === 'nvMark') return out_(withLock_(function () { return mark_(req); }));
    return out_({ ok: false, error: 'Unknown action.' });
  } catch (err) { console.error(err); return out_({ ok: false, error: 'Something went wrong: ' + err.message }); }
}
function out_(o) { if (typeof nvxFlush_ === 'function') nvxFlush_(); return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function withLock_(fn) { var l = LockService.getScriptLock(); if (!l.tryLock(20000)) return { ok: false, error: 'Busy, try again.' }; try { return fn(); } finally { l.releaseLock(); } }

function me_(w) {
  var s = settings_(), d = dialer_(w), on = w.staff || (d && d['On trial'] === true && !w.offersOff);
  if (!on) return { ok: true, on: false };
  var key = !!PropertiesService.getScriptProperties().getProperty('TW_APP');
  var now = new Date();
  return { ok: true, on: true, staff: w.staff, name: w.name, partner: s['Partner name'], live: String(s['Live (agreement signed)']).toLowerCase() === 'yes',
    number: d ? String(d['US number'] || '') : '', calendly: d ? String(d['Calendly link'] || '') : '',
    telnyx: key && !!fromOf_(d, w), provider: 'twilio',
    ukCutoff: Number(s['UK cut-off hour']), earliest: Number(s['Earliest hour (their time)']), latest: Number(s['Latest hour (their time)']),
    ukNow: Utilities.formatDate(now, UK, 'HH:mm') };
}
function leads_(w) {
  var t = rows_(ss_().getSheetByName('Leads')), s = settings_(), now = new Date();
  var mine = t.rows.filter(function (r) { return String(r['Assigned to']).toLowerCase() === w.email && String(r['Lead ID']).trim(); });
  var free = t.rows.filter(function (r) { return String(r['Lead ID']).trim() && !String(r['Assigned to']).trim() && CLOSED.indexOf(String(r.Status)) === -1; }).length;
  if (typeof learnMaybe_ === 'function') learnMaybe_();   // Learn.gs: once a day, score lines + answers on real results
  var answers = []; try { answers = answersFor_(); } catch (e) {}
  return { ok: true, free: free, today: myDay_(w), answers: answers, leads: mine.map(function (r) {
    var tz = tzOf_(r);
    return { id: String(r['Lead ID']), clinic: r.Clinic, owner: r.Owner, phone: String(r.Phone), email: r.Email, website: r.Website, city: r.City, state: r.State,
      tz: tz, local: tz ? Utilities.formatDate(now, tz, 'h:mm a') : '', notes: r['Nuvora notes'], status: r.Status || 'New', tries: Number(r.Tries) || 0,
      last: r['Last called'] instanceof Date ? r['Last called'].getTime() : 0, cb: r['Call back at'] instanceof Date ? r['Call back at'].getTime() : String(r['Call back at'] || ''),
      booked: String(r['Booked for'] || ''), repNotes: r['Rep notes'], block: blocked_(r, s, now, w),
      ask: String(r['Ask for'] || ''), gate: String(r['Spoke to (front desk)'] || ''), bestTime: String(r['Best time for owner'] || ''), direct: String(r['Direct number'] || ''),
      site: { tag: String(r['Lead tag'] || ''), ads: String(r['Ad tracking'] || ''), agency: String(r.Agency || ''), tools: String(r.Tools || ''), owner: String(r['Owner (website)'] || '') },   // LeadCheck (portal)
      ownerEmail: String(r['Owner email'] || ''), emailed: r['Intro email sent'] instanceof Date ? r['Intro email sent'].getTime() : 0, noEmail: /^y/i.test(String(r['Do not email'] || '')),
      due: dueOf_(r).due, parked: dueOf_(r).parked, touches: Number(r.Touches) || 0 };
  }) };
}
/** "Get leads": up to the batch size of unassigned leads, oldest upload first. */
function deal_(w, s) {
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), n = Number(s['Leads per batch']) || 25, now = new Date();
  var open = t.rows.filter(function (r) { return String(r['Assigned to']).toLowerCase() === w.email && CLOSED.indexOf(String(r.Status)) === -1 && String(r['Lead ID']).trim() && dueOf_(r).due <= now.getTime(); }).length;   // 2 Dec: emailed / follow-up / call-back leads that aren't due yet don't block new leads
  var want = Math.max(0, n - open), got = 0;
  // LeadCheck (portal): clinics whose website shows a marketing agency are dealt last; otherwise sheet (rank) order.
  var last = function (r) { return String(r['Lead tag'] || '') === 'Agency on it' ? 1 : 0; };
  t.rows.map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return last(a.r) - last(b.r) || a.i - b.i; }).forEach(function (x) {
    var r = x.r;
    if (got >= want || !String(r['Lead ID']).trim() || String(r['Assigned to']).trim() || CLOSED.indexOf(String(r.Status)) !== -1) return;
    setCells_(sh, t.head, r._row, { 'Assigned to': w.email, 'Assigned at': now, Status: r.Status || 'New' }); got++;
  });
  return { ok: true, got: got, message: got ? 'You\'ve got ' + got + ' more Nuvora leads.' : (open >= n ? 'Work through the ones you have first.' : 'No Nuvora leads left. New ones come in every Sunday.') };
}
/** Checks the rules and opens a call log row. The browser only dials after this says ok. */
function start_(w, d, s, req) {
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), lead = t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0];
  if (!lead) return { ok: false, error: 'Lead not found.' };
  if (String(lead['Assigned to']).toLowerCase() !== w.email && !w.staff) return { ok: false, error: 'That lead isn\'t on your list.' };
  var now = new Date(), why = blocked_(lead, s, now, w); if (why) return { ok: false, error: why };
  var practice = !!req.practice, today = Utilities.formatDate(now, UK, 'yyyy-MM-dd'), tt = String(lead['Tries today'] || '').split(':');
  if (!practice) setCells_(sh, t.head, lead._row, { Tries: (Number(lead.Tries) || 0) + 1, 'Tries today': today + ':' + ((tt[0] === today ? Number(tt[1]) || 0 : 0) + 1), 'Last called': now });
  var calls = ss_().getSheetByName('Calls'), id = 'C' + now.getTime().toString(36).toUpperCase();
  if (!practice && overCap_(s)) return { ok: false, error: 'Today\'s call budget is used up. Tell Harvey.' };
  var from = localFrom_(lead) || fromOf_(d, w);
  CacheService.getScriptCache().put('call:' + id, JSON.stringify({ email: w.email, from: from, staff: !!w.staff }), 3600);   // so Twilio's request is answered without reading the sheets
  calls.appendRow([id, w.email, w.name, lead['Lead ID'], lead.Clinic, dialNum_(lead, w), from, now, '', '', '', '', '', '', '', practice]);
  var line = null; if (!practice) { try { line = learnStart_(id); } catch (e) {} }   // Learn.gs: reception line to try
  return { ok: true, callId: id, to: dialNum_(lead, w), from: from, line: line };
}
/** Staff only: a real test call to any US or UK number (e.g. Harvey's own mobile). Logged, costs real money. */
function testStart_(w, d, s, req) {
  var to = String(req.to || '').replace(/[^\d+]/g, '');
  if (/^07\d{9}$/.test(to)) to = '+44' + to.slice(1);
  if (!/^\+44\d{10}$/.test(to) && !e164_(to)) return { ok: false, error: 'Use a US number or a UK mobile.' };
  if (!/^\+44/.test(to)) to = e164_(to);
  if (hourIn_(UK, new Date()) >= Number(s['UK cut-off hour'])) return { ok: false, error: 'Calls stop at ' + s['UK cut-off hour'] + ':00 UK time.' };
  var now = new Date(), id = 'T' + now.getTime().toString(36).toUpperCase();
  ss_().getSheetByName('Calls').appendRow([id, w.email, w.name, 'TEST', 'Staff test call', to, fromOf_(d, w), now, '', '', '', '', '', '', 'Staff test', false]);
  CacheService.getScriptCache().put('call:' + id, JSON.stringify({ email: w.email, from: fromOf_(d, w), staff: true }), 3600);
  return { ok: true, callId: id, to: to, from: fromOf_(d, w) };
}
function token_(w, d, s) {
  var p = PropertiesService.getScriptProperties(), app = p.getProperty('TW_APP'), ksid = p.getProperty('TW_KEY_SID'), ksec = p.getProperty('TW_KEY_SECRET'), acc = p.getProperty('TW_SID');
  if (!app || !ksid || !ksec) return { ok: false, error: 'Calling isn\'t set up yet. Ask Harvey.' };
  if (!fromOf_(d, w)) return { ok: false, error: 'You don\'t have a US number yet. Ask Harvey.' };
  if (hourIn_(UK, new Date()) >= Number(s['UK cut-off hour'])) return { ok: false, error: 'Calls stop at ' + s['UK cut-off hour'] + ':00 UK time.' };
  if (String(s['Live (agreement signed)']).toLowerCase() !== 'yes' && !w.staff) return { ok: false, error: 'The Nuvora trial hasn\'t started yet.' };
  var now = Math.floor(Date.now() / 1000), b64 = function (o) { return Utilities.base64EncodeWebSafe(typeof o === 'string' ? o : JSON.stringify(o)).replace(/=+$/, ''); };
  var head = b64({ typ: 'JWT', alg: 'HS256', cty: 'twilio-fpa;v=1' });
  var body = b64({ jti: ksid + '-' + now, iss: ksid, sub: acc, iat: now, nbf: now - 5, exp: now + 4 * 3600,
    grants: { identity: idOf_(w.email), voice: { incoming: { allow: true }, outgoing: { application_sid: app } } } });
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(head + '.' + body, ksec)).replace(/=+$/, '');
  return { ok: true, token: head + '.' + body + '.' + sig, number: fromOf_(d, w), provider: 'twilio' };
}
/** The US number a person calls from: their own, or (staff without one) the first number on the account. */
function fromOf_(d, w) {
  var n = d ? String(d['US number'] || '').trim() : '';
  if (!n && w && w.staff) n = PropertiesService.getScriptProperties().getProperty('TW_FROM') || '';
  return n;
}
function idOf_(email) { return 'u' + Utilities.newBlob(String(email).toLowerCase()).getBytes().map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function emailOf_(id) { var h = String(id || '').replace(/^client:/, '').replace(/^u/, ''), bytes = []; for (var i = 0; i < h.length; i += 2) bytes.push(parseInt(h.substr(i, 2), 16)); return Utilities.newBlob(bytes).getDataAsString(); }
/** Rough daily cap from our own call log (Twilio has no hard spend cap per day). */
function overCap_(s) {
  var cap = Number(s['Daily spend limit $']) || 0; if (!cap) return false;
  var today = Utilities.formatDate(new Date(), UK, 'yyyy-MM-dd'), spent = 0;
  rows_(ss_().getSheetByName('Calls')).rows.forEach(function (c) { if (c.Started instanceof Date && Utilities.formatDate(c.Started, UK, 'yyyy-MM-dd') === today) spent += Number(c['Est cost $']) || 0; });
  return spent >= cap;
}
/** Twilio's request when a rep presses Call: re-checks everything server-side, then dials from the rep's own number. */
function twiml_(q) {
  var xml = function (inner) { return ContentService.createTextOutput('<?xml version="1.0" encoding="UTF-8"?><Response>' + inner + '</Response>').setMimeType(ContentService.MimeType.XML); };
  var no = function (why) { return xml('<Say voice="alice" language="en-GB">' + why + '</Say><Hangup/>'); };
  var p = PropertiesService.getScriptProperties();
  if (q.AccountSid !== p.getProperty('TW_SID')) return no('Not allowed.');
  if (q.hold || q.qdone || q.bridge) return instantCb_(q, xml);   // 2 Dec: instant call push (hold music / after the queue / browser leg)
  if (!q.ApplicationSid && q.Direction === 'inbound') return inbound_(q, xml);
  if (q.ApplicationSid !== p.getProperty('TW_APP')) return no('Not allowed.');
  var s = settings_(), email = emailOf_(q.From || q.Caller), staff = STAFF_EMAILS.indexOf(email) !== -1;
  if (q.q) { var owner = CacheService.getScriptCache().get('incq:' + q.q); if (!owner || owner !== email) return no('That call has already ended or been answered.'); var qq = String(q.q).replace(/[^\w-]/g, ''); CacheService.getScriptCache().remove('incq:' + qq); CacheService.getScriptCache().remove('inc:' + email); instantAnsweredBy_(qq, 'the push (Answer button)'); return xml('<Dial><Queue>' + qq + '</Queue></Dial>'); }
  var hit = q.CallId ? CacheService.getScriptCache().get('call:' + q.CallId) : null;
  if (hit) {   // fast path: start_ already checked the rep, the lead and the rules seconds ago
    var h = JSON.parse(hit), toF = String(q.To || '').replace(/[^\d+]/g, '');
    if (h.email === email && h.from && (!h.uk || h.to === toF) && (/^\+1\d{10}$/.test(toF) || ((h.staff || h.uk) && /^\+44\d{10}$/.test(toF))) && hourIn_(UK, new Date()) < Number(s['UK cut-off hour']))
      return xml('<Dial callerId="' + h.from + '" answerOnBridge="true" timeLimit="1800" timeout="30"><Number>' + toF + '</Number></Dial>');
  }
  var ukc = rcTwiml_(q, email, xml, no); if (ukc) return ukc;   // 5 Dec: AI Receptionist UK call whose cache entry is gone
  var dl = rows_(ss_().getSheetByName('Dialers')).rows.filter(function (r) { return String(r.Email).toLowerCase() === email; })[0];
  if (!staff && !(dl && dl['On trial'] === true)) return no('You are not on this offer.');
  if (hourIn_(UK, new Date()) >= Number(s['UK cut-off hour'])) return no('Calls are closed for today.');
  if (!staff && String(s['Live (agreement signed)']).toLowerCase() !== 'yes') return no('The trial has not started yet.');
  var to = String(q.To || '').replace(/[^\d+]/g, '');
  var okTo = /^\+1\d{10}$/.test(to) || (staff && /^\+44\d{10}$/.test(to));
  if (!okTo) return no('That number is not allowed.');
  var from = fromOf_(dl, { staff: staff });
  if (q.CallId) {   // the number start_ picked for this call (local presence), if it's one of ours
    var c = rows_(ss_().getSheetByName('Calls')).rows.filter(function (r) { return r['Call ID'] === q.CallId && String(r['Rep email']).toLowerCase() === email; })[0];
    if (c && ourNumbers_().indexOf(String(c.From)) !== -1) from = String(c.From);
  }
  if (!from) return no('No calling number set up.');
  return xml('<Dial callerId="' + from + '" answerOnBridge="true" timeLimit="1800" timeout="30"><Number>' + to + '</Number></Dial>');
}
function end_(w, s, req) {
  var sh = ss_().getSheetByName('Calls'), t = rows_(sh), c = t.rows.filter(function (r) { return r['Call ID'] === req.callId && String(r['Rep email']).toLowerCase() === w.email; })[0];
  if (!c) return { ok: false, error: 'Call not found.' };
  var sec = Math.max(0, Math.min(4 * 3600, Math.round(Number(req.seconds) || 0))), mins = sec ? Math.ceil(sec / 60) : 0;
  setCells_(sh, t.head, c._row, { Answered: !!req.answered, Ended: new Date(), Seconds: sec, 'Billable mins': mins,
    'Est cost $': c.Practice === true ? 0 : Math.round(mins * Number(s['Cost per minute $']) * 10000) / 10000, 'Twilio call ID': String(req.telnyxId || '') });
  return { ok: true };
}
function outcome_(w, req) {
  var st = String(req.status || ''); if (STATUSES.indexOf(st) === -1) return { ok: false, error: 'Pick an outcome.' };
  try { learnOutcome_(w, req); } catch (e) {}   // Learn.gs: who they got to + what the clinic said
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), lead = t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0];
  if (!lead || (String(lead['Assigned to']).toLowerCase() !== w.email && !w.staff)) return { ok: false, error: 'Lead not found.' };
  var set = { Status: st };
  if (req.notes != null) set['Rep notes'] = String(req.notes).slice(0, 1000);
  if (FOLLOW_STATUSES.indexOf(st) !== -1) {
    sh = tab_(ss_(), 'Leads', LEAD_HEAD.concat(LEAD_HEAD_V4, LEAD_HEAD_V5)); t = rows_(sh); lead = t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0];
    Object.assign(set, touch_(lead, new Date()));
  }
  if (CB_STATUSES.indexOf(st) !== -1) {
    var cb = req.at ? new Date(Number(req.at)) : null;
    if (st !== 'Call back' && (!cb || isNaN(cb.getTime()))) return { ok: false, error: 'Pick a time to call back.' };
    if (cb && !isNaN(cb.getTime())) {
      var mineCb = t.rows.filter(function (r) { return String(r['Lead ID']) !== String(lead['Lead ID']) && String(r['Assigned to']).toLowerCase() === w.email && CB_STATUSES.indexOf(String(r.Status)) !== -1 && r['Call back at'] instanceof Date && r['Call back at'].getTime() === cb.getTime(); })[0];
      if (mineCb) return { ok: false, taken: true, error: 'You\'ve already got a call-back then (' + mineCb.Clinic + '). Pick another time.' };
      set['Call back at'] = cb;
    } else set['Call back at'] = String(req.when || '').slice(0, 60);
  }
  if (st === 'Call back – decision-maker') {
    var dm = req.dm || {};
    if (!String(dm.owner || '').trim() || !String(dm.spoke || '').trim()) return { ok: false, error: 'Fill in who you spoke to and the owner\'s name.' };
    sh = tab_(ss_(), 'Leads', LEAD_HEAD.concat(LEAD_HEAD_V4)); t = rows_(sh); lead = t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0];
    set['Ask for'] = String(dm.owner).slice(0, 80); set['Spoke to (front desk)'] = String(dm.spoke).slice(0, 120);
    set['Best time for owner'] = String(dm.best || '').slice(0, 120); set['Direct number'] = String(dm.direct || '').slice(0, 40);
  }
  if (st === 'Owner not in – email') {
    var em = req.em || {}, to = String(em.to || '').trim().toLowerCase();
    if (!String(em.name || '').trim()) return { ok: false, error: 'Type the owner\'s name.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { ok: false, error: 'That email doesn\'t look right.' };
    sh = tab_(ss_(), 'Leads', LEAD_HEAD.concat(LEAD_HEAD_V4)); t = rows_(sh); lead = t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0];
    if (/^y/i.test(String(lead['Do not email'] || ''))) return { ok: false, error: 'This clinic asked not to be emailed. Call only.' };
    var last = lead['Intro email sent'] instanceof Date ? lead['Intro email sent'].getTime() : 0;
    if (last && Date.now() - last < 7 * 864e5) return { ok: false, error: 'They were emailed on ' + Utilities.formatDate(lead['Intro email sent'], UK, 'EEE d MMM') + '. One intro email a week max.' };
    var mail = intro_(w, lead, em);
    try {
      var opt = { name: mail.fromName, htmlBody: mail.html };
      if (mail.replyTo) opt.replyTo = mail.replyTo;
      MailApp.sendEmail(to, mail.subject, mail.text, opt);   // MailApp only: no new Google permissions needed (sends from harvey@maystone.uk)
    } catch (x) { return { ok: false, error: 'The email didn\'t send: ' + String(x.message || x).slice(0, 120) }; }
    set['Ask for'] = String(em.name).slice(0, 80); set['Owner email'] = to; set['Email type'] = em.kind === 'clinic' ? 'Clinic email' : 'Owner\'s own';
    set['Intro email sent'] = new Date(); set['Intro emails'] = (Number(lead['Intro emails']) || 0) + 1;
    set['Rep notes'] = (String(req.notes || lead['Rep notes'] || '') + '\n[' + Utilities.formatDate(new Date(), UK, 'd MMM HH:mm') + '] Intro email sent to ' + to + ' by ' + w.name).trim().slice(-1000);
  }
  if (st === 'Booked') {
    var at = req.at ? new Date(Number(req.at)) : null, cfg = slotCfg_(settings_()), host = String(req.host || cfg.hosts[0]);
    if (!at || isNaN(at.getTime())) return { ok: false, error: 'Pick a slot for the call.' };
    if (cfg.hosts.indexOf(host) === -1) return { ok: false, error: 'Pick who the call is with.' };
    if (!slotOk_(cfg, at, !!req.late)) return { ok: false, error: 'That time isn\'t a bookable slot.' };
    var clash = taken_(t.rows, cfg).filter(function (b) { return b.host === host && b.at === at.getTime() && b.id !== String(lead['Lead ID']); })[0];
    if (clash) return { ok: false, taken: true, error: 'Someone just booked that slot (' + clash.by + '). Pick another.' };
    var b = req.brief || {};
    if (!String(b.spoke || '').trim() || !String(b.room || '').trim() || !String(b.why || '').trim()) return { ok: false, error: 'Fill in who you spoke to, room for more and what interested them.' };
    set['Booked for'] = Utilities.formatDate(at, UK, 'EEE d MMM HH:mm') + ' UK';
    set['Call with Fred (UK)'] = at; set['Call with'] = host; set['Booked by'] = w.name; set['Booked on'] = new Date();
    set['Fred call result'] = 'Booked';
    Object.keys(BRIEF).forEach(function (k) { if (b[k] != null) set[BRIEF[k]] = String(b[k]).slice(0, 600); });
  }
  setCells_(sh, t.head, lead._row, set);
  if (st === 'Booked') { try { calendar_(Object.assign({}, lead, set)); } catch (x) { console.warn('calendar: ' + x); } }
  if (req.callId) {
    var cs = ss_().getSheetByName('Calls'), ct = rows_(cs), c = ct.rows.filter(function (r) { return r['Call ID'] === req.callId; })[0];
    if (c) setCells_(cs, ct.head, c._row, { Result: st });
  }
  return { ok: true };
}

/* ---------------- admin: costs, dialers, Telnyx setup ---------------- */
/* ---------------- bookings with Fred ---------------- */
function bookings_(w, all) {
  var t = rows_(ss_().getSheetByName('Leads')), now = Date.now();
  var list = t.rows.filter(function (r) { return r['Call with Fred (UK)'] instanceof Date && (all || String(r['Assigned to']).toLowerCase() === w.email); })
    .map(function (r) { var tz = tzOf_(r), at = r['Call with Fred (UK)'];
      return { id: String(r['Lead ID']), clinic: r.Clinic, owner: r.Owner, city: r.City, state: r.State, phone: all ? String(r.Phone) : '', by: r['Booked by'],
        on: r['Booked on'] instanceof Date ? r['Booked on'].getTime() : 0, at: at.getTime(), uk: Utilities.formatDate(at, UK, 'EEE d MMM, HH:mm'),
        theirs: tz ? Utilities.formatDate(at, tz, 'EEE h:mm a') : '', result: r['Fred call result'] || 'Booked', notes: r['Rep notes'],
        host: r['Call with'] || '', brief: brief_(r), after: r['Second call notes'] || '', next: r['Next step'] || '' }; })
    .sort(function (a, b) { return (a.at < now) - (b.at < now) || (a.at >= now ? a.at - b.at : b.at - a.at); });
  return { ok: true, bookings: list, results: FRED_RESULTS };
}
function mark_(req) {
  var r = String(req.result || ''); if (FRED_RESULTS.indexOf(r) === -1) return { ok: false, error: 'Pick a result.' };
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), lead = t.rows.filter(function (x) { return String(x['Lead ID']) === String(req.id); })[0];
  if (!lead) return { ok: false, error: 'Lead not found.' };
  var set = { 'Fred call result': r };
  if (req.after != null) set['Second call notes'] = String(req.after).slice(0, 2000);
  if (req.next != null) set['Next step'] = String(req.next).slice(0, 300);
  setCells_(sh, t.head, lead._row, set);
  if (r === 'Cancelled') { try { calCancel_(lead); } catch (x) {} }
  return { ok: true };
}
function brief_(r) { var o = {}; Object.keys(BRIEF).forEach(function (k) { if (r[BRIEF[k]] !== '' && r[BRIEF[k]] != null) o[k] = String(r[BRIEF[k]]); }); return o; }

/* ---------------- shared calendar for the second call ---------------- */
function slotCfg_(s) {
  var hosts = String(s['Second call with'] || 'Fred & Taiwo').split(',').map(function (x) { return x.trim(); }).filter(String);
  var hm = function (v) { if (v instanceof Date) return v.getHours() * 60 + v.getMinutes(); var m = String(v || '').match(/(\d{1,2})[:.](\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
  return { hosts: hosts.length ? hosts : ['Fred & Taiwo'], mins: Number(s['Slot minutes']) || 30, days: String(s['Slot days'] || 'Mon,Tue,Wed,Thu,Fri').split(',').map(function (x) { return x.trim().slice(0, 3); }),
    first: hm(s['First slot (UK)'] || '08:00'), last: hm(s['Last slot (UK)'] || '21:30'), late: hm(s['Late slots until (UK)'] || '23:30'), ahead: Number(s['Days ahead to book']) || 14 };
}
function slotOk_(cfg, at, late) {
  if (at.getTime() < Date.now()) return false;
  var day = Utilities.formatDate(at, UK, 'EEE'), mins = Number(Utilities.formatDate(at, UK, 'H')) * 60 + Number(Utilities.formatDate(at, UK, 'm'));
  return cfg.days.indexOf(day) !== -1 && mins >= cfg.first && mins <= (late ? Math.max(cfg.last, cfg.late) : cfg.last) && (mins - cfg.first) % cfg.mins === 0 && at.getTime() < Date.now() + (cfg.ahead + 1) * 864e5;
}
function taken_(rows, cfg) {
  return rows.filter(function (r) { return r['Call with Fred (UK)'] instanceof Date && FREE_RESULTS.indexOf(String(r['Fred call result'])) === -1; })
    .map(function (r) { return { id: String(r['Lead ID']), at: r['Call with Fred (UK)'].getTime(), host: String(r['Call with'] || cfg.hosts[0]), by: String(r['Booked by'] || '').split(' ')[0], email: String(r['Assigned to']).toLowerCase(), clinic: r.Clinic }; });
}
/** Every slot for the next N days, per calendar, with who has taken it. Reps see who booked it, not which clinic (unless it's theirs). */
function slots_(w, s, req) {
  if (req.kind === 'cb') return cbSlots_(w, s, req);
  var cfg = slotCfg_(s), t = rows_(ss_().getSheetByName('Leads')), tk = taken_(t.rows, cfg), map = {};
  tk.forEach(function (b) { map[b.host + '|' + b.at] = b; });
  var lead = req.id ? t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0] : null, tz = lead ? tzOf_(lead) : '';
  var days = [], now = Date.now(), start = new Date(Utilities.formatDate(new Date(), UK, "yyyy-MM-dd'T'00:00:00") + 'Z');
  for (var i = 0; i <= cfg.ahead; i++) {
    var d0 = new Date(start.getTime() + i * 864e5), key = Utilities.formatDate(d0, 'UTC', 'yyyy-MM-dd'), dow = Utilities.formatDate(d0, 'UTC', 'EEE');
    if (cfg.days.indexOf(dow) === -1) continue;
    var list = [];
    for (var m = cfg.first; m <= (req.late ? Math.max(cfg.last, cfg.late) : cfg.last); m += cfg.mins) {
      var at = ukToDate_(key, m); if (at.getTime() < now + 30 * 60000) continue;
      list.push({ at: at.getTime(), late: m > cfg.last, uk: Utilities.formatDate(at, UK, 'HH:mm'), theirs: tz ? Utilities.formatDate(at, tz, 'h:mm a') : '',
        hosts: cfg.hosts.map(function (h) { var b = map[h + '|' + at.getTime()]; return b ? { host: h, by: b.by, mine: b.email === w.email, clinic: (w.staff || b.email === w.email) ? b.clinic : '' } : { host: h }; }) });
    }
    if (list.length) days.push({ date: key, label: Utilities.formatDate(d0, 'UTC', 'EEE d MMM'), slots: list });
  }
  return { ok: true, hosts: cfg.hosts, mins: cfg.mins, days: days };
}
/** Call-back calendar: every day, 30-min slots, 08:00–21:30 UK. Shows the rep's own call-backs + Fred/Taiwo calls (can't double up),
 *  the other lads' call-backs (just so everyone sees the team's day), and greys out times the clinic is shut. */
function cbSlots_(w, s, req) {
  var cfg = slotCfg_(s), t = rows_(ss_().getSheetByName('Leads')), now = Date.now(), map = {}, names = {};
  rows_(ss_().getSheetByName('Dialers')).rows.forEach(function (d) { if (d.Email) names[String(d.Email).toLowerCase()] = String(d.Name); });
  t.rows.forEach(function (r) {
    var mine = String(r['Assigned to']).toLowerCase() === w.email;
    if (CB_STATUSES.indexOf(String(r.Status)) !== -1 && r['Call back at'] instanceof Date) (map[r['Call back at'].getTime()] = map[r['Call back at'].getTime()] || []).push({ kind: 'Call back', ask: mine ? String(r['Ask for'] || '') : '', mine: mine, by: mine ? 'You' : (names[String(r['Assigned to']).toLowerCase()] || String(r['Assigned to']).split('@')[0]), clinic: mine ? r.Clinic : '' });
    if (mine && r['Call with Fred (UK)'] instanceof Date && FREE_RESULTS.indexOf(String(r['Fred call result'])) === -1) (map[r['Call with Fred (UK)'].getTime()] = map[r['Call with Fred (UK)'].getTime()] || []).push({ kind: 'Second call', mine: true, by: 'You', clinic: r.Clinic });
  });
  var lead = req.id ? t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0] : null, tz = lead ? tzOf_(lead) : '';
  var early = Number(s['Earliest hour (their time)']) || 8, late = Number(s['Latest hour (their time)']) || 20, cut = Number(s['UK cut-off hour']) || 22;
  var days = [], start = new Date(Utilities.formatDate(new Date(), UK, "yyyy-MM-dd'T'00:00:00") + 'Z');
  for (var i = 0; i <= cfg.ahead; i++) {
    var d0 = new Date(start.getTime() + i * 864e5), key = Utilities.formatDate(d0, 'UTC', 'yyyy-MM-dd'), list = [];
    for (var m = cfg.first; m <= cfg.last; m += 30) {
      var at = ukToDate_(key, m); if (at.getTime() < now + 10 * 60000) continue;
      var h = tz ? hourIn_(tz, at) : 12, open = h >= early && h < late && m < cut * 60;
      list.push({ at: at.getTime(), uk: Utilities.formatDate(at, UK, 'HH:mm'), theirs: tz ? Utilities.formatDate(at, tz, 'h:mm a') : '', open: open, items: map[at.getTime()] || [] });
    }
    if (list.length) days.push({ date: key, label: Utilities.formatDate(d0, 'UTC', 'EEE d MMM'), slots: list });
  }
  return { ok: true, kind: 'cb', days: days };
}
/** yyyy-MM-dd + minutes after midnight, UK clock time -> Date (handles BST). */
function ukToDate_(key, mins) {
  var guess = new Date(key + 'T00:00:00Z').getTime() + mins * 60000;
  var shown = Number(Utilities.formatDate(new Date(guess), UK, 'H')) * 60 + Number(Utilities.formatDate(new Date(guess), UK, 'm'));
  var off = ((shown - mins) % 1440 + 1440) % 1440; if (off > 720) off -= 1440;
  return new Date(guess - off * 60000);
}

/* ---------------- one leaderboard across offers ----------------
 * Points for a "yes" are scaled by how hard that yes is to get. Trades: previews booked per dial (Settings, from our own data).
 * Nuvora: Fred calls booked per real dial, once there are enough dials. Until then a Nuvora booking = 1 point, same as a preview. */
function board_() {
  var c = CacheService.getScriptCache(), hit = c.get('board'); if (hit) return JSON.parse(hit);
  var s = settings_(), calls = rows_(ss_().getSheetByName('Calls')).rows.filter(function (r) { return r.Practice !== true && !/^TEST/.test(String(r['Lead ID'])); });
  var dials = calls.length, booked = calls.filter(function (r) { return r.Result === 'Booked'; }).length;
  var rate = dials ? booked / dials : 0, trades = Number(s['Trades yes rate']) || 0, enough = dials >= (Number(s['Min dials before weighting']) || 200);
  var weight = 1;
  if (enough && rate > 0 && trades > 0) weight = Math.max(1, Math.min(5, Math.round((trades / rate) * 2) / 2));
  var mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  var week = {};
  rows_(ss_().getSheetByName('Leads')).rows.forEach(function (r) {
    if (!(r['Booked on'] instanceof Date) || r['Booked on'] < mon || !r['Booked by'] || /^TEST/.test(String(r['Lead ID']))) return;
    var k = String(r['Booked by']); week[k] = (week[k] || 0) + 1;
  });
  var out = { ok: true, weight: weight, enough: enough, dials: dials, rate: Math.round(rate * 1000) / 10, tradesRate: Math.round(trades * 1000) / 10, week: week };
  c.put('board', JSON.stringify(out), 120); return out;
}

/** Admin "who's on Nuvora" switch: adds the rep to Dialers if new, or turns them on/off. */
function setDialer_(req) {
  var name = String(req.name || '').trim(), email = String(req.email || '').trim().toLowerCase(); if (!name || !email) return { ok: false, error: 'Missing rep.' };
  var sh = ss_().getSheetByName('Dialers'), t = rows_(sh), d = t.rows.filter(function (r) { return String(r.Email).toLowerCase() === email; })[0]
    || t.rows.filter(function (r) { return !String(r.Email).trim() && String(r.Name).split(' ')[0].toLowerCase() === name.split(' ')[0].toLowerCase(); })[0];
  if (d) setCells_(sh, t.head, d._row, { Email: email, 'On trial': req.on === true });
  else { var row = t.head.map(function (h) { return h === 'Name' ? name : h === 'Email' ? email : h === 'On trial' ? req.on === true : ''; }); sh.appendRow(row); }
  CacheService.getScriptCache().remove('board');
  return { ok: true, message: name + (req.on ? ' is on Nuvora.' : ' is off Nuvora.') + (req.on ? ' Press "Set up Telnyx" to give them a number and calling login.' : '') };
}

function admin_(s) {
  var calls = rows_(ss_().getSheetByName('Calls')).rows, dialers = rows_(ss_().getSheetByName('Dialers')).rows, months = {};
  calls.forEach(function (c) {
    if (c.Practice === true || !(c.Started instanceof Date)) return;
    var k = Utilities.formatDate(c.Started, UK, 'yyyy-MM'), m = months[k] = months[k] || { month: k, calls: 0, answered: 0, mins: 0, cost: 0, booked: 0, reps: {} };
    m.calls++; if (c.Answered === true) m.answered++; m.mins += Number(c['Billable mins']) || 0; m.cost += Number(c['Est cost $']) || 0; if (c.Result === 'Booked') m.booked++;
    var r = m.reps[c.Rep] = m.reps[c.Rep] || { calls: 0, mins: 0, booked: 0 }; r.calls++; r.mins += Number(c['Billable mins']) || 0; if (c.Result === 'Booked') r.booked++;
  });
  var nums = dialers.filter(function (d) { return String(d['US number']).trim(); }).length, share = Number(s['Partner share of costs']);
  var list = Object.keys(months).sort().reverse().map(function (k) { var m = months[k]; m.numbers = nums * Number(s['Number cost per month $']); m.total = Math.round((m.cost + m.numbers) * 100) / 100; m.partner = Math.round(m.total * share * 100) / 100; m.cost = Math.round(m.cost * 100) / 100; return m; });
  return { ok: true, months: list, dialers: dialers.map(function (d) { return { row: d._row, name: d.Name, email: d.Email, on: d['On trial'] === true, number: d['US number'], calendly: d['Calendly link'], cred: !!d['Telnyx credential ID'] }; }),
    need: (function () { try { if (!PropertiesService.getScriptProperties().getProperty('TW_TOKEN')) return 0; var used = dialers.map(function (d) { return String(d['US number']); }), h = tw_('get', '/IncomingPhoneNumbers.json?PageSize=50'), free = h.code === 200 ? (h.json.incoming_phone_numbers || []).filter(function (n) { return /^\+1\d{10}$/.test(n.phone_number) && used.indexOf(n.phone_number) === -1; }).length : 0; return Math.max(0, dialers.filter(function (d) { return d['On trial'] === true && !String(d['US number']).trim(); }).length - free); } catch (e) { return 0; } })(),
    invites: String(s['Invite emails'] || ''), inviteClinic: String(s['Invite the clinic'] || 'No'),
    sheet: ss_().getUrl(), keySet: !!PropertiesService.getScriptProperties().getProperty('TW_TOKEN'), live: String(s['Live (agreement signed)']).toLowerCase() === 'yes' };
}
function saveDialer_(req) {
  var sh = ss_().getSheetByName('Dialers'), t = rows_(sh), d = t.rows.filter(function (r) { return r._row === Number(req.row); })[0];
  if (!d) return { ok: false, error: 'Dialer not found.' };
  var cal = String(req.calendly || '').trim();
  if (cal && !/^https:\/\/calendly\.com\//.test(cal)) return { ok: false, error: 'Calendly links start with https://calendly.com/' };
  setCells_(sh, t.head, d._row, { 'Calendly link': cal, 'On trial': req.on === true });
  return { ok: true };
}
function setKey_(req) {
  var sid = String(req.sid || '').trim(), tok = String(req.token || '').trim();
  if (!/^AC[0-9a-f]{32}$/.test(sid)) return { ok: false, error: 'The Account SID starts with AC (Twilio Console home page).' };
  if (!/^[0-9a-f]{32}$/.test(tok)) return { ok: false, error: 'The Auth Token is 32 letters/numbers (Console home page, press show).' };
  var p = PropertiesService.getScriptProperties(); p.setProperties({ TW_SID: sid, TW_TOKEN: tok });
  var test = tw_('get', '.json');
  if (test.code !== 200) { p.deleteProperty('TW_TOKEN'); return { ok: false, error: 'Twilio didn\'t accept those (' + test.code + ').' }; }
  return { ok: true, message: 'Twilio connected (' + (test.json && test.json.type === 'Trial' ? 'TRIAL account: upgrade it to ring clinics' : 'full account') + '). Now press "Set up calling".' };
}
function tw_(method, path, form, base) {
  var p = PropertiesService.getScriptProperties(), sid = p.getProperty('TW_SID'), tok = p.getProperty('TW_TOKEN');
  var o = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Basic ' + Utilities.base64Encode(sid + ':' + tok) } };
  if (form) o.payload = form;
  var r = UrlFetchApp.fetch((base || TW + sid) + path, o), text = r.getContentText(), json = null;
  try { json = JSON.parse(text); } catch (e) {}
  return { code: r.getResponseCode(), json: json, text: text };
}
/**
 * One click: an API key for calling tokens, one "TwiML app" pointing at this script (so every call is re-checked here),
 * and the account's US numbers given to the Nuvora dialers in order. Safe to run again.
 */
function setupCalls_(s) {
  var p = PropertiesService.getScriptProperties(); if (!p.getProperty('TW_TOKEN')) return { ok: false, error: 'Paste the Twilio Account SID and Auth Token first.' };
  var log = [];
  migrateToTwilio_(log);
  if (!p.getProperty('TW_KEY_SECRET')) {
    var k = tw_('post', '/Keys.json', { FriendlyName: 'Maystone Nuvora dialler' });
    if (k.code >= 300) return { ok: false, error: 'API key: ' + k.text.slice(0, 200) };
    p.setProperties({ TW_KEY_SID: k.json.sid, TW_KEY_SECRET: k.json.secret }); log.push('Calling key made.');
  }
  var voiceUrl = String(s['Voice URL (leave blank)'] || '').trim() || SELF_URL;
  if (!voiceUrl) return { ok: false, error: 'Deploy the dialler script as a web app first.' };
  var app = p.getProperty('TW_APP');
  if (app) { var u = tw_('post', '/Applications/' + app + '.json', { VoiceUrl: voiceUrl, VoiceMethod: 'POST' }); if (u.code >= 300) app = null; }
  if (!app) {
    var a = tw_('post', '/Applications.json', { FriendlyName: 'Maystone Nuvora dialler', VoiceUrl: voiceUrl, VoiceMethod: 'POST' });
    if (a.code >= 300) return { ok: false, error: 'Calling app: ' + a.text.slice(0, 200) };
    app = a.json.sid; p.setProperty('TW_APP', app); log.push('Calling app made.');
  }
  var nums = tw_('get', '/IncomingPhoneNumbers.json?PageSize=50');
  if (nums.code !== 200) return { ok: false, error: 'Numbers: ' + nums.text.slice(0, 200) };
  var list = (nums.json.incoming_phone_numbers || []).map(function (n) { return n.phone_number; }).filter(function (n) { return /^\+1\d{10}$/.test(n); });
  if (list.length) p.setProperty('TW_FROM', list[0]);
  (nums.json.incoming_phone_numbers || []).forEach(function (n) { if (/^\+1/.test(n.phone_number) && n.voice_url !== voiceUrl) tw_('post', '/IncomingPhoneNumbers/' + n.sid + '.json', { VoiceUrl: voiceUrl, VoiceMethod: 'POST' }); });
  var sh = ss_().getSheetByName('Dialers'), t = rows_(sh), used = t.rows.map(function (d) { return String(d['US number']); }), free = list.filter(function (n) { return used.indexOf(n) === -1; });
  t.rows.forEach(function (d) {
    if (d['On trial'] !== true || String(d['US number']).trim() || !free.length) return;
    var n = free.shift(); setCells_(sh, t.head, d._row, { 'US number': n }); log.push(d.Name + ' gets ' + n + '.');
  });
  var missing = t.rows.filter(function (d) { return d['On trial'] === true && !String(d['US number']).trim(); }).length - free.length;
  t = rows_(sh); missing = t.rows.filter(function (d) { return d['On trial'] === true && !String(d['US number']).trim(); }).length;
  if (missing > 0) log.push('Buy ' + missing + ' more US number' + (missing === 1 ? '' : 's') + ' in Twilio, then press Set up calling again.');
  return { ok: true, message: log.join(' ') || 'Everything was already set up.' };
}

/** Staff: last few Twilio calls + alerts, to see why a call didn't connect. */
function debug_() {
  var c = tw_('get', '/Calls.json?PageSize=4'), al = tw_('get', '', null, 'https://monitor.twilio.com/v1/Alerts?PageSize=4');
  return { ok: true, calls: c.code === 200 ? (c.json.calls || []).map(function (x) { return { start: x.start_time, from: x.from, to: x.to, status: x.status, dir: x.direction, dur: x.duration }; }) : c.text.slice(0, 200),
    alerts: al.code === 200 ? (al.json.alerts || []).map(function (x) { return { when: x.date_created, code: x.error_code, text: String(x.alert_text || '').slice(0, 300), url: x.request_url }; }) : al.text.slice(0, 200) };
}
/** US number, or (staff test leads only) a UK mobile so Harvey can ring himself. */
function dialNum_(lead, w) {
  var us = e164_(lead.Phone); if (us) return us;
  var uk = String(lead.Phone || '').replace(/[^\d+]/g, ''); if (/^07\d{9}$/.test(uk)) uk = '+44' + uk.slice(1);
  return w && w.staff && /^TEST/.test(String(lead['Lead ID'])) && /^\+447\d{9}$/.test(uk) ? uk : '';
}
/** Staff: a fake clinic on your own list to try the whole flow. UK time zone so it's callable in UK hours. Never counted or invited. */
function addTestLead_(w, req) {
  var ph = String(req.phone || '').trim(); if (!ph) return { ok: false, error: 'Give a phone number.' };
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), n = t.rows.filter(function (r) { return /^TEST/.test(String(r['Lead ID'])); }).length + 1;
  var v = { 'Lead ID': 'TEST' + n, Clinic: 'TEST clinic ' + n + ' (not real)', Owner: String(req.name || 'Harvey (test)'), Phone: ph, City: 'Shoreham-by-Sea', State: '', Timezone: 'Europe/London',
    'Nuvora notes': 'Test lead for trying the dialler. Not a real clinic.', Week: Utilities.formatDate(new Date(), UK, 'yyyy-MM-dd'), 'Assigned to': w.email, 'Assigned at': new Date(), Status: 'New', Tries: 0 };
  sh.appendRow(t.head.map(function (h) { return v[h] === undefined ? '' : v[h]; }));
  return { ok: true, message: 'TEST' + n + ' added to your Nuvora list.' };
}
/** All our US numbers (reps' own + local pool). */
function ourNumbers_() {
  var n = rows_(ss_().getSheetByName('Dialers')).rows.map(function (d) { return String(d['US number']).trim(); });
  var sh = ss_().getSheetByName('Numbers'); if (sh) n = n.concat(rows_(sh).rows.map(function (r) { return String(r.Number).trim(); }));
  return n.filter(String);
}
/** Local presence: a pool number in the clinic's state, else one in the same time zone, else none (rep's own number is used). */
function localFrom_(lead) {
  var sh = ss_().getSheetByName('Numbers'); if (!sh) return '';
  var pool = rows_(sh).rows.filter(function (r) { return String(r.Number).trim(); }), st = stateCode_(lead.State), tz = tzOf_(lead);
  var same = pool.filter(function (r) { return String(r.State) === st; });
  if (!same.length && tz) same = pool.filter(function (r) { return String(r.Use) === 'Local' && STATE_TZ[String(r.State)] === tz; });
  return same.length ? String(same[Math.floor(Math.random() * same.length)].Number) : '';
}
/** A clinic rings one of our numbers back: polite message, logged in "Missed calls" for the rep to ring back. */
function inbound_(q, xml) {
  var from = String(q.From || ''), to = String(q.To || ''), ss = ss_();
  var lead = rows_(ss.getSheetByName('Leads')).rows.filter(function (r) { return e164_(r.Phone) === from; })[0];
  var rep = lead ? String(lead['Assigned to'] || '').toLowerCase() : '';
  if (!rep) { var d = rows_(ss.getSheetByName('Dialers')).rows.filter(function (r) { return String(r['US number']) === to; })[0]; if (d) rep = String(d.Email || '').toLowerCase(); }
  if (q.missed) {   // the rep didn't pick up in the portal
    if (q.DialCallStatus === 'completed') return xml('<Hangup/>');
    logMissed_(from, to, lead, rep);
    return xml('<Say voice="Polly.Joanna">Sorry we missed you. Thanks for calling Nuvora Scaling, we will call you straight back.</Say><Hangup/>');
  }
  var inst = instantFor_(from, lead, rep); if (inst) return instantIn_(q, xml, from, to, lead, inst);
  if (rep) return xml('<Dial timeout="20" answerOnBridge="true" action="' + SELF_URL + '?missed=1" method="POST"><Client><Identity>' + idOf_(rep) + '</Identity>' +
    '<Parameter name="clinic" value="' + String(lead ? lead.Clinic : '').replace(/[<>&"]/g, '') + '"/><Parameter name="leadId" value="' + String(lead ? lead['Lead ID'] : '') + '"/></Client></Dial>');
  logMissed_(from, to, lead, rep);
  return xml('<Say voice="Polly.Joanna">Hi, thanks for calling Nuvora Scaling. Sorry we missed you. We will call you straight back.</Say><Hangup/>');
}
function missedTab_() { return ss_().getSheetByName('Missed calls') || tab_(ss_(), 'Missed calls', ['When', 'From', 'To (our number)', 'Clinic (if known)', 'Lead ID', 'Done', 'Rep email']); }
function logMissed_(from, to, lead, rep, alsoTo, now) { var sh = missedTab_(); tab_(ss_(), 'Missed calls', ['When', 'From', 'To (our number)', 'Clinic (if known)', 'Lead ID', 'Done', 'Rep email']); var t = rows_(sh); var row = t.head.map(function (h) { return { 'When': new Date(), 'From': from, 'To (our number)': to, 'Clinic (if known)': lead ? lead.Clinic : '', 'Lead ID': lead ? lead['Lead ID'] : '', 'Done': false, 'Rep email': rep }[h]; }); sh.appendRow(row);
  try {   // 2 Dec: phone notification. The portal script's 1-minute pump sends rows from its 'Push queue' tab (any hour: US clinics ring back in the evening).
    var q = rep ? SpreadsheetApp.openById('1esPtKO9587jdQgfgpwWhYJo1_Ua92UI3IZjPAnmt2yQ').getSheetByName('Push queue') : null;
    if (q) q.appendRow([new Date(), rep + (alsoTo ? ',' + alsoTo : ''), '\uD83D\uDCDE Missed call-back', String(lead ? lead.Clinic : from).slice(0, 60) + ' rang you back. Tap to call them.', 'https://maystone.uk/login/#leads', true, '']);
    if (q && now) pushNow_();
  } catch (e) {}
}
function missed_(w, all) {
  var t = rows_(missedTab_());
  return { ok: true, missed: t.rows.filter(function (r) { return r.Done !== true && (all || String(r['Rep email']).toLowerCase() === w.email); }).map(function (r) {
    return { row: r._row, at: r.When instanceof Date ? r.When.getTime() : 0, from: String(r.From), clinic: r['Clinic (if known)'], id: String(r['Lead ID'] || ''), rep: r['Rep email'] }; }).reverse().slice(0, 30) };
}
function missedDone_(w, req) {
  var sh = missedTab_(), t = rows_(sh), r = t.rows.filter(function (x) { return x._row === Number(req.row); })[0];
  if (!r || (!w.staff && String(r['Rep email']).toLowerCase() !== w.email)) return { ok: false, error: 'Not found.' };
  setCells_(sh, t.head, r._row, { Done: true }); return { ok: true };
}
/** Live board: today per rep from the call log (UK day). "On a call" = started in the last 20 min and not ended. */
function live_() {
  var today = Utilities.formatDate(new Date(), UK, 'yyyy-MM-dd'), now = Date.now(), reps = {};
  rows_(ss_().getSheetByName('Calls')).rows.forEach(function (c) {
    if (!(c.Started instanceof Date) || Utilities.formatDate(c.Started, UK, 'yyyy-MM-dd') !== today || c.Practice === true || /^TEST/.test(String(c['Lead ID']))) return;
    var k = String(c.Rep || c['Rep email']), r = reps[k] = reps[k] || { name: k, dials: 0, answered: 0, secs: 0, booked: 0, last: 0, onCall: false };
    r.dials++; if (c.Answered instanceof Date || Number(c.Seconds) > 0) r.answered++; r.secs += Number(c.Seconds) || 0;
    if (c.Result === 'Booked') r.booked++;
    var st = c.Started.getTime(); if (st > r.last) { r.last = st; r.onCall = !c.Ended && now - st < 20 * 60000; }
  });
  return { ok: true, reps: Object.keys(reps).map(function (k) { var r = reps[k]; r.mins = Math.round(r.secs / 60); return r; }).sort(function (a, b) { return b.dials - a.dials; }) };
}
function setSetting_(req) {
  var allowed = ['Invite emails', 'Invite the clinic', 'Live (agreement signed)'], k = String(req.key || '');
  if (allowed.indexOf(k) === -1) return { ok: false, error: 'Not allowed.' };
  var v = String(req.value == null ? '' : req.value).trim();
  if (k === 'Invite emails' && v && !v.split(',').every(function (e) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim()); })) return { ok: false, error: 'Those don\'t look like emails.' };
  if (k !== 'Invite emails' && ['Yes', 'No'].indexOf(v) === -1) return { ok: false, error: 'Yes or No.' };
  var sh = ss_().getSheetByName('Settings'), t = rows_(sh), r = t.rows.filter(function (x) { return x.Setting === k; })[0];
  if (r) setCells_(sh, t.head, r._row, { Value: v }); else { var def = SETTINGS.filter(function (x) { return x[0] === k; })[0]; sh.appendRow([k, v, def ? def[2] : '']); }
  CacheService.getScriptCache().remove('settings'); return { ok: true, message: k + ' saved.' };
}
/** Google Calendar: an internal event for Fred & Taiwo (with the rep's brief) and, if switched on, a clean invite for the clinic. Re-booking moves the events. */
function calendar_(lead) {
  var s = settings_(), cal = CalendarApp.getDefaultCalendar(), at = lead['Call with Fred (UK)'], mins = Number(s['Call length mins']) || 15;
  if (!(at instanceof Date)) return;
  var end = new Date(at.getTime() + mins * 60000), sh = ss_().getSheetByName('Leads'), t = rows_(sh), row = t.rows.filter(function (r) { return String(r['Lead ID']) === String(lead['Lead ID']); })[0];
  var guests = /^TEST/.test(String(lead['Lead ID'])) ? [] : String(s['Invite emails'] || '').split(',').map(function (e) { return e.trim(); }).filter(String);
  var tz = tzOf_(lead), theirs = tz ? Utilities.formatDate(at, tz, 'EEE h:mm a') + ' their time' : '';
  var desc = ['Booked by ' + lead['Booked by'] + ' (Maystone) for Nuvora Scaling.', 'Clinic: ' + lead.Clinic + ' · ' + [lead.City, lead.State].filter(String).join(', ') + (theirs ? ' · ' + theirs : ''),
    'Owner: ' + (lead.Owner || '') + ' · Phone: ' + (lead.Phone || '') + (lead.Email ? ' · ' + lead.Email : '') + (lead.Website ? ' · ' + lead.Website : ''), '', 'BRIEF'].concat(Object.keys(BRIEF).filter(function (k) { return String(lead[BRIEF[k]] || '').trim(); }).map(function (k) { return BRIEF[k] + ': ' + lead[BRIEF[k]]; })).join('\n');
  var title = 'Nuvora call: ' + lead.Clinic + ' (' + (lead['Call with'] || 'Fred & Taiwo') + ')', set = {};
  var ev = row && row['Calendar event'] ? safeEvent_(cal, row['Calendar event']) : null;
  if (ev) { ev.setTime(at, end); ev.setTitle(title); ev.setDescription(desc); guests.forEach(function (g) { try { ev.addGuest(g); } catch (x) {} }); }
  else { ev = cal.createEvent(title, at, end, { description: desc, guests: guests.join(','), sendInvites: true }); set['Calendar event'] = ev.getId(); }
  var email = /@/.test(String(lead.Email || '')) ? String(lead.Email).trim() : (/@/.test(String(lead['Best contact'] || '')) ? (String(lead['Best contact']).match(/[^\s,;]+@[^\s,;]+/) || [''])[0] : '');
  if (String(s['Invite the clinic']).toLowerCase() === 'yes' && email && !/^TEST/.test(String(lead['Lead ID']))) {
    var cdesc = 'A ' + mins + '-minute call with Fred from Nuvora Scaling about filling your clinic\'s schedule. Fred will call you on ' + (lead.Phone || 'your clinic number') + '.' + (theirs ? '\nThat\'s ' + theirs + '.' : '');
    var cev = row && row['Clinic invite'] ? safeEvent_(cal, row['Clinic invite']) : null;
    if (cev) cev.setTime(at, end); else { cev = cal.createEvent('Call with Fred – Nuvora Scaling', at, end, { description: cdesc, guests: email, sendInvites: true }); set['Clinic invite'] = cev.getId(); }
  }
  set['Reminder sent'] = '';
  if (row) setCells_(sh, t.head, row._row, set);
}
function safeEvent_(cal, id) { try { return cal.getEventById(String(id)); } catch (x) { return null; } }
function calCancel_(lead) {
  var cal = CalendarApp.getDefaultCalendar();
  [lead['Calendar event'], lead['Clinic invite']].forEach(function (id) { var ev = id ? safeEvent_(cal, id) : null; if (ev && !/^CANCELLED/.test(ev.getTitle())) ev.setTitle('CANCELLED – ' + ev.getTitle()); });
}
/** Day-before reminder email to clinics that got an invite (only if "Invite the clinic" = Yes). Runs at most every 15 min, piggybacking on portal use. */
function reminders_() {
  var c = CacheService.getScriptCache(); if (c.get('remind')) return; c.put('remind', '1', 900);
  var s = settings_(); if (String(s['Invite the clinic']).toLowerCase() !== 'yes') return;
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), now = Date.now();
  t.rows.forEach(function (r) {
    var at = r['Call with Fred (UK)']; if (!(at instanceof Date) || !r['Clinic invite'] || r['Reminder sent'] || ['Booked', 'Rescheduled'].indexOf(String(r['Fred call result'])) === -1) return;
    var left = at.getTime() - now; if (left < 2 * 3600000 || left > 26 * 3600000) return;
    var email = /@/.test(String(r.Email || '')) ? String(r.Email).trim() : (String(r['Best contact'] || '').match(/[^\s,;]+@[^\s,;]+/) || [''])[0]; if (!email) return;
    var tz = tzOf_(r), when = tz ? Utilities.formatDate(at, tz, "EEEE 'at' h:mm a") : Utilities.formatDate(at, UK, "EEEE 'at' HH:mm 'UK'");
    MailApp.sendEmail({ to: email, name: 'Nuvora Scaling', subject: 'Reminder: your call with Fred tomorrow',
      body: 'Hi ' + (String(r.Owner || '').split(' ')[0] || 'there') + ',\n\nJust a reminder of your call with Fred from Nuvora Scaling on ' + when + '. He\'ll call you on ' + (r.Phone || 'your clinic number') + '.\n\nIf the time no longer works, just reply to this email.\n\nThanks,\nNuvora Scaling' });
    setCells_(sh, t.head, r._row, { 'Reminder sent': new Date() });
  });
}
/** Run once from the editor after this update so Google asks for the new permissions (Calendar + email). */
function authorise() { CalendarApp.getDefaultCalendar().getName(); MailApp.getRemainingDailyQuota(); return 'ok'; }
/** Buys one local number per state given (e.g. ['FL','TX','CA','NY']) for the shared pool; Harvey okays the list. Max 8 per press. */
function buyLocal_(req) {
  if (!PropertiesService.getScriptProperties().getProperty('TW_TOKEN')) return { ok: false, error: 'Connect Twilio first.' };
  var states = (req.states || []).map(function (x) { return String(x).toUpperCase(); }).filter(function (x) { return STATE_TZ[x]; });
  if (!states.length || states.length > 8) return { ok: false, error: 'Give 1–8 US states.' };
  var sh = ss_().getSheetByName('Numbers') || tab_(ss_(), 'Numbers', NUM_HEAD), have = rows_(sh).rows.map(function (r) { return String(r.State); }), out = [], skip = [];
  states.forEach(function (st) {
    if (have.indexOf(st) !== -1) { skip.push(st); return; }
    var r = tw_('get', '/AvailablePhoneNumbers/US/Local.json?VoiceEnabled=true&ExcludeAllAddressRequired=true&PageSize=5&InRegion=' + st);
    var list = r.code === 200 ? (r.json.available_phone_numbers || []) : [];
    for (var i = 0; i < list.length; i++) {
      var b = tw_('post', '/IncomingPhoneNumbers.json', { PhoneNumber: list[i].phone_number, FriendlyName: 'Maystone Nuvora local ' + st, VoiceUrl: SELF_URL, VoiceMethod: 'POST' });
      if (b.code < 300) { sh.appendRow([list[i].phone_number, st, 'Local', new Date(), list[i].locality || '']); out.push(st + ' ' + list[i].phone_number + (list[i].locality ? ' (' + list[i].locality + ')' : '')); return; }
    }
    skip.push(st + ' (none available)');
  });
  return { ok: true, message: (out.length ? 'Bought: ' + out.join(', ') + '.' : 'Nothing bought.') + (skip.length ? ' Skipped: ' + skip.join(', ') + '.' : '') };
}
/** Buys US local numbers for every Nuvora dialer who hasn't got one (Harvey presses the button and confirms the count). Max 5 per press. */
function buyNumbers_(req) {
  if (!PropertiesService.getScriptProperties().getProperty('TW_TOKEN')) return { ok: false, error: 'Connect Twilio first.' };
  var t = rows_(ss_().getSheetByName('Dialers')), need = t.rows.filter(function (d) { return d['On trial'] === true && !String(d['US number']).trim(); }).length;
  var have = tw_('get', '/IncomingPhoneNumbers.json?PageSize=50'), free = 0;
  if (have.code === 200) { var used = t.rows.map(function (d) { return String(d['US number']); }); free = (have.json.incoming_phone_numbers || []).filter(function (n) { return /^\+1\d{10}$/.test(n.phone_number) && used.indexOf(n.phone_number) === -1; }).length; }
  need = Math.max(0, need - free);
  if (Number(req.count) !== need) return { ok: false, error: 'The count changed (' + need + ' needed now). Refresh and try again.' };
  if (!need) return { ok: true, message: 'No numbers needed.' };
  if (need > 5) return { ok: false, error: 'More than 5 at once: buy them in Twilio instead.' };
  // Optional area codes (e.g. ['305','214','310']): one number per area code in turn, falling back to any US local number.
  var areas = (req.areas || []).map(function (x) { return String(x).replace(/\D/g, ''); }).filter(function (x) { return /^\d{3}$/.test(x); }), bought = [], errs = [];
  var search = function (area) { var q = '/AvailablePhoneNumbers/US/Local.json?VoiceEnabled=true&ExcludeAllAddressRequired=true&PageSize=5' + (area ? '&AreaCode=' + area : ''); var r = tw_('get', q); return r.code === 200 ? (r.json.available_phone_numbers || []).map(function (n) { return n.phone_number; }) : []; };
  for (var k = 0; k < need; k++) {
    var area = areas.length ? areas[k % areas.length] : '', list = search(area); if (!list.length && area) list = search('');
    for (var i = 0; i < list.length; i++) {
      if (bought.indexOf(list[i]) !== -1) continue;
      var r = tw_('post', '/IncomingPhoneNumbers.json', { PhoneNumber: list[i], FriendlyName: 'Maystone Nuvora dialler' });
      if (r.code < 300) { bought.push(list[i]); break; } else errs.push(r.text.slice(0, 120));
    }
  }
  if (!bought.length) return { ok: false, error: 'Twilio wouldn\'t sell a number: ' + (errs[0] || 'none available') };
  return { ok: true, message: 'Bought ' + bought.length + ' US number' + (bought.length === 1 ? '' : 's') + ': ' + bought.join(', ') + '.' };
}
/** 30 Nov: the sheet was made with Telnyx prices and headings. Bring them in line with Twilio (only touches our own settings/headings). */
function migrateToTwilio_(log) {
  var ss = ss_(), st = ss.getSheetByName('Settings'), vals = st.getRange(2, 1, st.getLastRow() - 1, 3).getValues(), changed = 0;
  SETTINGS.forEach(function (def) {
    vals.forEach(function (r, i) {
      if (r[0] !== def[0]) return;
      var old = { 'Cost per minute $': 0.009, 'Number cost per month $': 1 }[def[0]];
      if (old !== undefined && Number(r[1]) === old) { st.getRange(i + 2, 2, 1, 2).setValues([[def[1], def[2]]]); changed++; }
      else if (/Telnyx/.test(String(r[2]))) { st.getRange(i + 2, 3).setValue(def[2]); changed++; }
    });
  });
  var calls = ss.getSheetByName('Calls'), head = calls.getRange(1, 1, 1, calls.getLastColumn()).getValues()[0], k = head.indexOf('Telnyx call ID');
  if (k !== -1) { calls.getRange(1, k + 1).setValue('Twilio call ID'); changed++; }
  if (changed) { CacheService.getScriptCache().remove('settings'); log.push('Prices and headings switched to Twilio.'); }
}
/** Sunday import helper: paste Nuvora's rows into Leads (any order of their columns with matching headings),
 *  then run this to give them IDs and the week, and mark duplicate phone numbers so they're never dealt. */
function tidyLeads() {
  var sh = ss_().getSheetByName('Leads'), t = rows_(sh), seen = {}, week = Utilities.formatDate(new Date(), UK, 'yyyy-MM-dd'), n = 0, dup = [];
  t.rows.forEach(function (r) {
    var ph = e164_(r.Phone); if (!ph) return;
    if (seen[ph]) { dup.push(r._row); return; } seen[ph] = true;
    var set = {};
    if (!String(r['Lead ID']).trim()) set['Lead ID'] = 'N' + ('0000' + (r._row - 1)).slice(-4);
    if (!String(r.Week).trim()) set.Week = week;
    if (!String(r.Status).trim()) set.Status = 'New';
    if (Object.keys(set).length) { setCells_(sh, t.head, r._row, set); n++; }
  });
  dup.forEach(function (row) { setCells_(sh, t.head, row, { Status: 'Duplicate' }); });
  return n + ' leads tidied, ' + dup.length + ' duplicate numbers marked Duplicate (never dealt).';
}


/* ---------------- 1 Dec: "Owner not in – email" (intro email from a fixed template) ---------------- */
function unsubKey_(id) {
  var P = PropertiesService.getScriptProperties(), sec = P.getProperty('UNSUB_SECRET');
  if (!sec) { sec = Utilities.getUuid() + Utilities.getUuid(); P.setProperty('UNSUB_SECRET', sec); }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(String(id), sec)).slice(0, 22);
}
/** The one template. No prices, no results, no medicine names. Same text in the preview and the sent email. */
function intro_(w, lead, em) {
  var s = settings_(), d = dialer_(w), rep = String(w.name || '').split(' ')[0] || 'The Nuvora team', clinic = String(lead.Clinic || 'your clinic');
  var who = String(em.name || '').trim().split(/\s+/).filter(String), hi = !who.length ? 'there' : /^(dr|mr|mrs|ms|miss)\.?$/i.test(who[0]) && who.length > 1 ? who[0].replace(/\.$/, '') + ' ' + who[who.length - 1] : who[0];
  var num = d && d['US number'] ? String(d['US number']) : '', addr = String(s['Postal address (emails)'] || ''), id = String(lead['Lead ID']);
  var link = SELF_URL + '?unsub=' + encodeURIComponent(id) + '&k=' + unsubKey_(id);
  var subject = 'Following up on my call to ' + clinic;
  var lines = ['Hi ' + hi + ',', '',
    'I called ' + clinic + ' today and missed you, so I thought I\'d drop you a quick note instead.', '',
    'I\'m ' + rep + ' from Maystone Sales Group. We work with Nuvora Scaling, who help aesthetic clinics fill their diaries: their team calls every new enquiry within 5 minutes and books patients in with a deposit, so they turn up. It\'s performance-based: 15 booked appointments in 30 days, or you don\'t pay their monthly fee.', '',
    'Would you be open to a quick call with Fred, Nuvora\'s co-founder, to see if it\'s a fit for ' + clinic + '? Just reply with a time that suits you and I\'ll set it up.', '',
    'Thanks,', rep, 'Maystone Sales Group, for Nuvora Scaling' + (num ? ' · ' + num : '')];
  var foot = ['', '—', 'You\'re getting this because ' + clinic + '\'s contact details are listed publicly. Don\'t want emails from us? Unsubscribe here: ' + link,
    'Sent by Maystone Sales Group on behalf of Nuvora Scaling. ' + addr];
  var text = lines.concat(foot).join('\n');
  var esc = function (x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">' + lines.map(function (l) { return l ? '<div>' + esc(l) + '</div>' : '<br>'; }).join('') +
    '<p style="margin-top:24px;font-size:12px;color:#666">You\'re getting this because ' + esc(clinic) + '\'s contact details are listed publicly. Don\'t want emails from us? <a href="' + esc(link) + '">Unsubscribe</a>.<br>Sent by Maystone Sales Group on behalf of Nuvora Scaling. ' + esc(addr) + '</p></div>';
  var fromName = String(s['Intro email from name'] || '{rep} at Maystone Sales Group').replace('{rep}', rep);
  return { subject: subject, text: text, html: html, fromName: fromName, fromAddr: 'harvey@maystone.uk', replyTo: String(s['Intro email reply-to'] || '').trim() };
}
function emailPreview_(w, req) {
  var t = rows_(ss_().getSheetByName('Leads')), lead = t.rows.filter(function (r) { return String(r['Lead ID']) === String(req.id); })[0];
  if (!lead || (String(lead['Assigned to']).toLowerCase() !== w.email && !w.staff)) return { ok: false, error: 'Lead not found.' };
  if (/^y/i.test(String(lead['Do not email'] || ''))) return { ok: false, error: 'This clinic asked not to be emailed. Call only.' };
  var m = intro_(w, lead, { name: req.name });
  return { ok: true, to: String(req.to || ''), from: m.fromName + ' <' + m.fromAddr + '>', replyTo: m.replyTo, subject: m.subject, text: m.text };
}
function unsub_(id, k) {
  var page = function (msg) { return '<div style="font-family:Arial,sans-serif;max-width:480px;margin:60px auto;font-size:17px;line-height:1.5">' + msg + '</div>'; };
  if (!id || k !== unsubKey_(id)) return page('That link didn\'t work. Reply to the email with "unsubscribe" and we\'ll take you off.');
  var sh = tab_(ss_(), 'Leads', LEAD_HEAD.concat(LEAD_HEAD_V4)), t = rows_(sh), lead = t.rows.filter(function (r) { return String(r['Lead ID']) === id; })[0];
  if (lead) setCells_(sh, t.head, lead._row, { 'Do not email': 'Yes (unsubscribed ' + Utilities.formatDate(new Date(), UK, 'd MMM yyyy') + ')' });
  return page('Done. You won\'t get any more emails from us.');
}

/** 2 Dec: the rep's real numbers for today (UK day) from the Calls tab, so the "today" strip is right on every phone/laptop. */
function myDay_(w) {
  var today = Utilities.formatDate(new Date(), UK, 'yyyy-MM-dd'), o = { day: today, dials: 0, talked: 0, booked: 0, secs: 0 };
  rows_(ss_().getSheetByName('Calls')).rows.forEach(function (c) {
    if (String(c['Rep email']).toLowerCase() !== w.email || c.Practice === true || /^TEST/.test(String(c['Lead ID'])) || !(c.Started instanceof Date) || Utilities.formatDate(c.Started, UK, 'yyyy-MM-dd') !== today) return;
    var secs = Number(c.Seconds) || 0; o.dials++; o.secs += secs;
    if (secs >= 20 && c.Result !== 'No answer' && c.Result !== 'Voicemail') o.talked++;
    if (c.Result === 'Booked') o.booked++;
  });
  return o;
}


/* ---------------- 2 Dec: partner login (Nuvora's own view of the Nuvora side) ----------------
   A portal login with the role "Partner – Nuvora" (Tawio / Fred) gets ONLY the nvp* actions below. partner_() is the
   single way in: anything not on NV_PARTNER_OK is refused, so nothing new is open to a partner until it's added on purpose.
   What never leaves here for a partner: rep emails, rep phone numbers, rep surnames, what Maystone pays reps, Twilio keys,
   numbers, settings, the Live switch, who is on/off Nuvora, and anything from the trades side (that lives in the portal script).
   Every change a partner makes is written to the "Partner log" tab (when / who / what / before / after).
   Harvey can preview it: send asPartner: true (STAFF_EMAILS only). In that mode nothing is ever written (dry run). */
var PARTNER_ROLE = 'Partner – Nuvora';
var NV_PARTNER_OK = ['nvMe', 'nvpHome', 'nvpBookings', 'nvpMark', 'nvpLeads', 'nvpLead', 'nvpUpload', 'nvpStatement'];
var PARTNER_RESULTS = ['Booked', 'Held', 'No-show', 'Closed'];   // not Cancelled / Rescheduled: those give the slot back (Harvey to decide)
var PARTNER_COLS = ['Cash collected £', 'Marked by', 'Marked at'];
var PARTNER_LOG = ['When', 'Who', 'Action', 'Lead ID', 'Clinic', 'Before', 'After', 'Details'];
var UPLOAD_COLS = ['Clinic', 'Owner', 'Phone', 'Email', 'Website', 'City', 'State', 'Timezone', 'Nuvora notes'];
function pFirst_(s) { return String(s || '').replace(/@.*$/, '').trim().split(/\s+/)[0] || '–'; }
function pTest_(id) { return /^TEST/.test(String(id)); }
function pLog_(w, action, lead, before, after, details) {
  if (w.test) return;
  try { var sh = tab_(ss_(), 'Partner log', PARTNER_LOG); sh.appendRow([new Date(), w.email, action, lead ? String(lead['Lead ID']) : '', lead ? String(lead.Clinic) : '', before || '', after || '', details || '']); } catch (x) { console.error(x); }
}
function pNum_(v, dflt) { var n = Number(v); return isFinite(n) && String(v) !== '' ? n : dflt; }
function pTerms_(s) {
  var basis = String(s['Per-call fee counts'] || 'Booked'); if (basis !== 'Held') basis = 'Booked';
  return { perCall: pNum_(s['Partner pays per call £'], 50), pct: pNum_(s['Partner pays % of first-month cash'], 17.5), basis: basis, share: pNum_(s['Partner share of costs'], 0.5) };
}
function pMonday_(d) { var m = new Date(d); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; }

function partner_(w, a, req) {
  if (NV_PARTNER_OK.indexOf(a) === -1) { pLog_(w, 'refused', null, '', '', a); return { ok: false, partner: true, error: 'This login covers the Nuvora bookings, stats, leads and statements only.' }; }
  var s = settings_();
  if (a === 'nvMe') return { ok: true, on: true, partnerLogin: true, staff: false, name: pFirst_(w.name), partner: s['Partner name'], preview: !!w.test };
  if (a === 'nvpHome') return pHome_();
  if (a === 'nvpBookings') return pBookings_();
  if (a === 'nvpMark') return withLock_(function () { return pMark_(w, req); });
  if (a === 'nvpLeads') return pLeads_();
  if (a === 'nvpLead') return pLead_(req);
  if (a === 'nvpUpload') return withLock_(function () { return pUpload_(w, req); });
  if (a === 'nvpStatement') return pStatement_(s);
  return { ok: false, error: 'Unknown action.' };
}

/** Live today + this week / last week per rep (first names only). */
function pHome_() {
  var now = new Date(), today = Utilities.formatDate(now, UK, 'yyyy-MM-dd'), mon = pMonday_(now), last = new Date(mon.getTime() - 7 * 86400000);
  var calls = rows_(ss_().getSheetByName('Calls')).rows.filter(function (c) { return c.Started instanceof Date && c.Practice !== true && !pTest_(c['Lead ID']); });
  var leads = rows_(ss_().getSheetByName('Leads')).rows.filter(function (r) { return !pTest_(r['Lead ID']); });
  var blank = function (n) { return { name: n, dials: 0, talked: 0, mins: 0, booked: 0, held: 0, closed: 0, onCall: false, last: 0 }; };
  var span = function (from, to, live) {
    var reps = {}, get = function (n) { n = pFirst_(n); return reps[n] = reps[n] || blank(n); };
    calls.forEach(function (c) {
      if (c.Started < from || c.Started >= to) return;
      var r = get(c.Rep || c['Rep email']); r.dials++; r.mins += (Number(c.Seconds) || 0) / 60;
      if (c.Answered instanceof Date || Number(c.Seconds) > 0) r.talked++;
      if (live) { var st = c.Started.getTime(); if (st > r.last) { r.last = st; r.onCall = !c.Ended && now.getTime() - st < 20 * 60000; } }
    });
    leads.forEach(function (l) {
      if (l['Booked on'] instanceof Date && l['Booked on'] >= from && l['Booked on'] < to && l['Booked by']) get(l['Booked by']).booked++;
      var at = l['Call with Fred (UK)'], res = String(l['Fred call result'] || '');
      if (at instanceof Date && at >= from && at < to && l['Booked by']) { if (res === 'Held' || res === 'Closed') get(l['Booked by']).held++; if (res === 'Closed') get(l['Booked by']).closed++; }
    });
    return Object.keys(reps).map(function (k) { var r = reps[k]; r.mins = Math.round(r.mins); return r; }).sort(function (x, y) { return y.dials - x.dials || y.booked - x.booked; });
  };
  var day0 = new Date(now); day0.setHours(0, 0, 0, 0);
  var left = leads.filter(function (l) { return String(l.Status) === 'New'; }).length;
  return { ok: true, today: span(day0, new Date(day0.getTime() + 86400000), true), week: span(mon, new Date(mon.getTime() + 7 * 86400000)), lastWeek: span(last, mon),
    weekOf: Utilities.formatDate(mon, UK, 'd MMM'), lastWeekOf: Utilities.formatDate(last, UK, 'd MMM'), date: today, leadsLeft: left, leadsTotal: leads.length };
}

/** Every booked call, for the bookings list and the calendar. Rep = first name only; no rep email or number. */
function pBookings_() {
  var t = rows_(ss_().getSheetByName('Leads')), now = Date.now();
  var list = t.rows.filter(function (r) { return r['Call with Fred (UK)'] instanceof Date && !pTest_(r['Lead ID']); }).map(function (r) {
    var tz = tzOf_(r), at = r['Call with Fred (UK)'];
    return { id: String(r['Lead ID']), clinic: r.Clinic, owner: r.Owner, city: r.City, state: r.State, phone: String(r.Phone || ''), email: String(r['Owner email'] || r.Email || ''), website: String(r.Website || ''),
      by: pFirst_(r['Booked by']), on: r['Booked on'] instanceof Date ? r['Booked on'].getTime() : 0, at: at.getTime(), uk: Utilities.formatDate(at, UK, 'EEE d MMM, HH:mm'),
      day: Utilities.formatDate(at, UK, 'yyyy-MM-dd'), time: Utilities.formatDate(at, UK, 'HH:mm'), theirs: tz ? Utilities.formatDate(at, tz, 'EEE h:mm a') : '',
      result: r['Fred call result'] || 'Booked', host: r['Call with'] || '', brief: brief_(r), notes: String(r['Rep notes'] || ''), after: r['Second call notes'] || '', next: r['Next step'] || '',
      cash: r['Cash collected £'] === '' || r['Cash collected £'] == null ? '' : Number(r['Cash collected £']) || 0,
      markedBy: String(r['Marked by'] || ''), markedAt: r['Marked at'] instanceof Date ? Utilities.formatDate(r['Marked at'], UK, 'd MMM HH:mm') : '' }; })
    .sort(function (a, b) { return (a.at < now) - (b.at < now) || (a.at >= now ? a.at - b.at : b.at - a.at); });
  return { ok: true, bookings: list, results: PARTNER_RESULTS, now: now };
}

/** Mark what happened on a booked call: Held / No-show / Closed (+ first-month cash) or back to Booked. Logged every time. */
function pMark_(w, req) {
  var res = String(req.result || ''); if (PARTNER_RESULTS.indexOf(res) === -1) return { ok: false, error: 'Pick Held, No-show or Closed.' };
  var ss = ss_(), sh = w.test ? ss.getSheetByName('Leads') : tab_(ss, 'Leads', PARTNER_COLS), t = rows_(sh);
  var lead = t.rows.filter(function (x) { return String(x['Lead ID']) === String(req.id); })[0];
  if (!lead || !(lead['Call with Fred (UK)'] instanceof Date) || pTest_(lead['Lead ID'])) return { ok: false, error: 'That booking wasn\'t found.' };
  var was = String(lead['Fred call result'] || 'Booked');
  if (was === 'Cancelled' || was === 'Rescheduled') return { ok: false, error: 'That call was ' + was.toLowerCase() + '. Ask Harvey to reopen it.' };
  if (res !== 'Booked' && lead['Call with Fred (UK)'].getTime() > Date.now()) return { ok: false, error: 'That call hasn\'t happened yet.' };
  var cash = '';
  if (res === 'Closed') {
    cash = Number(String(req.cash == null ? '' : req.cash).replace(/[£,\s]/g, ''));
    if (!isFinite(cash) || cash <= 0 || cash > 100000) return { ok: false, error: 'Add the first-month cash collected (in £).' };
    cash = Math.round(cash * 100) / 100;
  }
  var set = { 'Fred call result': res, 'Cash collected £': cash, 'Marked by': w.email, 'Marked at': new Date() };
  if (req.after != null) set['Second call notes'] = String(req.after).slice(0, 2000);
  if (req.next != null) set['Next step'] = String(req.next).slice(0, 300);
  var before = was + (lead['Cash collected £'] !== '' && lead['Cash collected £'] != null ? ' £' + lead['Cash collected £'] : ''), after = res + (cash !== '' ? ' £' + cash : '');
  if (w.test) return { ok: true, dry: true, would: before + ' → ' + after };
  setCells_(sh, t.head, lead._row, set);
  pLog_(w, 'marked', lead, before, after, (req.after != null ? 'notes: ' + String(req.after).slice(0, 300) : '') + (req.next != null ? ' | next: ' + String(req.next).slice(0, 150) : ''));
  return { ok: true, message: 'Saved: ' + after + '.' };
}

/** Leads that have been worked, for reading call notes. Rep = first name. */
function pLeads_() {
  var t = rows_(ss_().getSheetByName('Leads')), dialers = {}; rows_(ss_().getSheetByName('Dialers')).rows.forEach(function (d) { if (d.Email) dialers[String(d.Email).toLowerCase()] = pFirst_(d.Name); });
  var list = t.rows.filter(function (r) { return !pTest_(r['Lead ID']) && (Number(r.Tries) > 0 || String(r['Rep notes'] || '').trim() || (r.Status && String(r.Status) !== 'New')); }).map(function (r) {
    return { id: String(r['Lead ID']), clinic: r.Clinic, city: r.City, state: r.State, status: String(r.Status || ''), tries: Number(r.Tries) || 0,
      last: r['Last called'] instanceof Date ? r['Last called'].getTime() : 0, rep: dialers[String(r['Assigned to'] || '').toLowerCase()] || '', hasNotes: !!String(r['Rep notes'] || '').trim() }; })
    .sort(function (a, b) { return b.last - a.last; });
  return { ok: true, leads: list };
}
function pLead_(req) {
  var t = rows_(ss_().getSheetByName('Leads')), r = t.rows.filter(function (x) { return String(x['Lead ID']) === String(req.id); })[0];
  if (!r || pTest_(r['Lead ID'])) return { ok: false, error: 'Lead not found.' };
  var calls = rows_(ss_().getSheetByName('Calls')).rows.filter(function (c) { return String(c['Lead ID']) === String(r['Lead ID']) && c.Practice !== true && c.Started instanceof Date; })
    .map(function (c) { return { when: Utilities.formatDate(c.Started, UK, 'EEE d MMM, HH:mm'), at: c.Started.getTime(), rep: pFirst_(c.Rep || c['Rep email']), secs: Number(c.Seconds) || 0, result: String(c.Result || '') }; })
    .sort(function (a, b) { return b.at - a.at; });
  return { ok: true, lead: { id: String(r['Lead ID']), clinic: r.Clinic, owner: r.Owner, phone: String(r.Phone || ''), email: String(r['Owner email'] || r.Email || ''), website: String(r.Website || ''), city: r.City, state: r.State,
    status: String(r.Status || ''), tries: Number(r.Tries) || 0, nuvoraNotes: String(r['Nuvora notes'] || ''), notes: String(r['Rep notes'] || ''), askFor: String(r['Ask for'] || ''), spokeTo: String(r['Spoke to (front desk)'] || ''),
    bestTime: String(r['Best time for owner'] || ''), callBack: r['Call back at'] instanceof Date ? Utilities.formatDate(r['Call back at'], UK, 'EEE d MMM, HH:mm') : '', brief: brief_(r),
    booked: r['Call with Fred (UK)'] instanceof Date ? Utilities.formatDate(r['Call with Fred (UK)'], UK, 'EEE d MMM, HH:mm') : '', result: String(r['Fred call result'] || '') }, calls: calls,
    recordings: false };   // calls aren't recorded, so there is nothing to listen to (Harvey to decide: US recording needs consent in some states)
}

/** Weekly lead list. req.head = column names, req.rows = rows of cells. commit false = just count. Only US numbers, no repeats. */
function pUpload_(w, req) {
  var head = (req.head || []).map(function (h) { return String(h || '').trim(); }), rows = req.rows || [];
  if (!head.length || !rows.length) return { ok: false, error: 'That file looks empty.' };
  if (rows.length > 2000) return { ok: false, error: 'Up to 2,000 leads at a time. Split the file.' };
  var norm = function (h) { return h.toLowerCase().replace(/[^a-z]/g, ''); }, alias = { clinicname: 'Clinic', business: 'Clinic', businessname: 'Clinic', name: 'Clinic', practice: 'Clinic', ownername: 'Owner', contact: 'Owner',
    phonenumber: 'Phone', tel: 'Phone', telephone: 'Phone', mobile: 'Phone', url: 'Website', site: 'Website', town: 'City', notes: 'Nuvora notes', note: 'Nuvora notes', tz: 'Timezone', timezone: 'Timezone', emailaddress: 'Email' };
  var map = {}; head.forEach(function (h, i) { var n = norm(h), hit = UPLOAD_COLS.filter(function (c) { return norm(c) === n; })[0] || alias[n]; if (hit && map[hit] == null) map[hit] = i; });
  if (map.Clinic == null || map.Phone == null) return { ok: false, error: 'The file needs a "Clinic" column and a "Phone" column. Found: ' + head.slice(0, 12).join(', ') };
  var ss = ss_(), sh = ss.getSheetByName('Leads'), t = rows_(sh), have = {}, maxN = 0;
  t.rows.forEach(function (r) { var p = e164_(r.Phone); if (p) have[p] = true; });
  rows_(ss.getSheetByName('Leads on hold') || sh).rows.forEach(function (r) { var p = e164_(r.Phone); if (p) have[p] = true; });
  var good = [], dupes = 0, bad = [], seen = {};
  rows.forEach(function (r, i) {
    var o = {}; UPLOAD_COLS.forEach(function (c) { o[c] = map[c] == null ? '' : String(r[map[c]] == null ? '' : r[map[c]]).trim().slice(0, c === 'Nuvora notes' ? 1500 : 200); });
    if (!o.Clinic && !o.Phone) return;
    var p = e164_(o.Phone);
    if (!o.Clinic || !p) { if (bad.length < 20) bad.push({ row: i + 2, clinic: o.Clinic, phone: o.Phone, why: !o.Clinic ? 'no clinic name' : 'not a US number' }); else bad.push(null); return; }
    if (have[p] || seen[p]) { dupes++; return; }
    seen[p] = true; o.Phone = p; good.push(o);
  });
  var badN = bad.length, sum = { ok: true, add: good.length, dupes: dupes, bad: badN, badRows: bad.filter(function (x) { return x; }), columns: Object.keys(map), ignored: head.filter(function (h, i) { return Object.keys(map).every(function (k) { return map[k] !== i; }) && h; }).slice(0, 20) };
  if (req.commit !== true) return sum;
  if (w.test) { sum.dry = true; sum.message = 'Preview only: nothing was added.'; return sum; }
  if (!good.length) return { ok: false, error: 'Nothing new to add in that file.' };
  var week = Utilities.formatDate(new Date(), UK, 'yyyy-MM-dd'), tag = 'W' + Utilities.formatDate(new Date(), UK, 'yyMMdd') + '-';
  t.rows.forEach(function (r) { var m = String(r['Lead ID']).indexOf(tag) === 0 ? Number(String(r['Lead ID']).slice(tag.length)) : 0; if (m > maxN) maxN = m; });
  var out = good.map(function (o, i) { o['Lead ID'] = tag + ('000' + (maxN + i + 1)).slice(-4); o.Week = week; o.Status = 'New'; return t.head.map(function (h) { return o[h] === undefined ? '' : o[h]; }); });
  var start = sh.getLastRow() + 1;
  sh.getRange(start, t.head.indexOf('Phone') + 1, out.length, 1).setNumberFormat('@');
  sh.getRange(start, 1, out.length, t.head.length).setValues(out);
  pLog_(w, 'uploaded leads', null, '', out.length + ' added', 'IDs ' + tag + ('000' + (maxN + 1)).slice(-4) + ' to ' + tag + ('000' + (maxN + out.length)).slice(-4) + '; ' + dupes + ' repeats skipped; ' + badN + ' rejected');
  sum.message = out.length + ' leads added. ' + dupes + ' already on the list, ' + badN + ' left out.'; sum.done = true; return sum;
}

/** What Nuvora owes Maystone: per-call fees by week, % of first-month cash and half the calling costs by month. Totals only, never per-rep pay. */
function pStatement_(s) {
  var T = pTerms_(s), leads = rows_(ss_().getSheetByName('Leads')).rows.filter(function (r) { return !pTest_(r['Lead ID']) && r['Call with Fred (UK)'] instanceof Date; });
  var weeks = {}, months = {}, wk = function (d) { var m = pMonday_(d), k = Utilities.formatDate(m, UK, 'yyyy-MM-dd'); return weeks[k] = weeks[k] || { week: k, label: Utilities.formatDate(m, UK, 'd MMM'), booked: 0, held: 0, noShow: 0, closed: 0, calls: 0, fee: 0, items: [] }; };
  var mo = function (d) { var k = Utilities.formatDate(d, UK, 'yyyy-MM'); return months[k] = months[k] || { month: k, label: Utilities.formatDate(d, UK, 'MMMM yyyy'), closes: 0, cash: 0, cut: 0, mins: 0, callCost: 0, numbers: 0, costTotal: 0, costShare: 0, items: [] }; };
  leads.forEach(function (r) {
    var res = String(r['Fred call result'] || 'Booked'), at = r['Call with Fred (UK)'], on = r['Booked on'] instanceof Date ? r['Booked on'] : at, gone = res === 'Cancelled' || res === 'Rescheduled';
    var held = res === 'Held' || res === 'Closed';
    if (!gone) wk(on).booked++;
    if (held) wk(at).held++; if (res === 'No-show') wk(at).noShow++; if (res === 'Closed') wk(at).closed++;
    var counts = T.basis === 'Held' ? held : !gone, w = wk(T.basis === 'Held' ? at : on);
    if (counts) { w.calls++; w.items.push({ id: String(r['Lead ID']), clinic: r.Clinic, uk: Utilities.formatDate(at, UK, 'EEE d MMM, HH:mm'), result: res, by: pFirst_(r['Booked by']) }); }
    if (res === 'Closed') { var cash = Number(r['Cash collected £']) || 0, m = mo(r['Marked at'] instanceof Date ? r['Marked at'] : at); m.closes++; m.cash += cash; m.items.push({ id: String(r['Lead ID']), clinic: r.Clinic, cash: cash }); }
  });
  var nums = rows_(ss_().getSheetByName('Dialers')).rows.filter(function (d) { return String(d['US number']).trim(); }).length;
  rows_(ss_().getSheetByName('Calls')).rows.forEach(function (c) { if (c.Practice === true || !(c.Started instanceof Date)) return; var m = mo(c.Started); m.mins += Number(c['Billable mins']) || 0; m.callCost += Number(c['Est cost $']) || 0; });
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var wl = Object.keys(weeks).sort().reverse().map(function (k) { var w = weeks[k]; w.fee = w.calls * T.perCall; return w; });
  var ml = Object.keys(months).sort().reverse().map(function (k) { var m = months[k]; m.cash = r2(m.cash); m.cut = r2(m.cash * T.pct / 100); m.numbers = r2(nums * (Number(s['Number cost per month $']) || 0)); m.callCost = r2(m.callCost); m.mins = Math.round(m.mins);
    m.costTotal = r2(m.callCost + m.numbers); m.costShare = r2(m.costTotal * T.share); return m; });
  return { ok: true, terms: T, weeks: wl, months: ml, note: 'Calling costs are estimates in US dollars from call minutes; the real Twilio bill is attached to the monthly statement.' };
}


/* ---------------- 2 Dec: instant "someone's calling you" push ----------------
   A clinic rings one of our numbers -> straight away: a push to the rep's phone ("📞 X is calling you now"), the call is held in a Twilio
   queue ("thanks for calling Nuvora Scaling, connecting you now" + hold music, up to HOLD_SECS), the rep's open portal rings too (a
   browser leg that joins the queue), and tapping the push opens maystone.uk/login/#nvcall with a big Answer button (nvIncoming + a
   browser call with param q). Nobody answers -> the old behaviour: message, Missed calls tab, missed-call push (rep + Harvey).
   Settings "Instant call push": Off | Test | Live. Missing = Test = only Harvey's own test calls (a non-US number that isn't a lead,
   or a TEST lead) use it; real reps keep the old 20-second ring. Every instant call is logged in "Call push log" for timings. */
var HOLD_SECS = 45, PUSH_SHEET = '1esPtKO9587jdQgfgpwWhYJo1_Ua92UI3IZjPAnmt2yQ', HOLD_MP3 = 'https://maystone.uk/push/hold.mp3';
var PUSHLOG_HEAD = ['Rang (UK)', 'Call SID', 'From', 'Our number', 'Clinic', 'Lead ID', 'Rep', 'Push queued after (s)', 'Push sent after (s)', 'Push result', 'Answered after (s)', 'Answered by', 'Result'];
function instantMode_() { var m = String(settings_()['Instant call push'] || 'Test').trim().toLowerCase(); return m === 'live' ? 'live' : m === 'off' ? 'off' : 'test'; }
/** Who to ring the instant way, or '' for the old way. */
function instantFor_(from, lead, rep) {
  var mode = instantMode_(); if (mode === 'off') return '';
  var test = (lead && /^TEST/.test(String(lead['Lead ID']))) || (!lead && !/^\+1\d{10}$/.test(from));
  if (mode === 'test' && !test) return '';
  if (!lead && test) return rep || STAFF_EMAILS[0];   // Harvey ringing from his own phone
  return rep || '';
}
function pushLog_(sid, set) {
  try {
    var sh = ss_().getSheetByName('Call push log') || tab_(ss_(), 'Call push log', PUSHLOG_HEAD), t = rows_(sh), r = t.rows.filter(function (x) { return x['Call SID'] === sid; })[0];
    if (!r) { sh.appendRow(PUSHLOG_HEAD.map(function (h) { return set[h] === undefined ? '' : set[h]; })); return; }
    setCells_(sh, t.head, r._row, set);
  } catch (e) { console.error(e); }
}
/** Ask the portal script to send its waiting pushes now (it only sends rows already in its own Push queue tab). */
function pushNow_() {
  try { var r = UrlFetchApp.fetch(PORTAL_API, { method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true, followRedirects: true, payload: JSON.stringify({ action: 'pushFlush' }) }); var j = JSON.parse(r.getContentText()); return j && j.ok ? (j.sent ? 'sent' : (j.note || 'nothing sent')) : 'portal said no'; }
  catch (e) { return 'error: ' + String(e.message || e).slice(0, 80); }
}
function instantIn_(q, xml, from, to, lead, rep) {
  var t0 = Date.now(), sid = String(q.CallSid), qn = 'nv' + sid.replace(/[^\w]/g, '').slice(-24), cache = CacheService.getScriptCache();
  var clinic = lead ? String(lead.Clinic) : (/^\+1/.test(from) ? from : 'Test call from your phone');
  var info = { q: qn, clinic: clinic, leadId: lead ? String(lead['Lead ID']) : '', from: from, to: to, at: t0, sid: sid };
  cache.put('inc:' + rep, JSON.stringify(info), 120); cache.put('incq:' + qn, rep, 120); cache.put('incsid:' + qn, sid, 600); cache.put('incs:' + sid, JSON.stringify({ rep: rep, at: t0, lead: info.leadId, clinic: clinic, from: from, to: to }), 600);
  var queued = '', sent = '';
  try {
    SpreadsheetApp.openById(PUSH_SHEET).getSheetByName('Push queue').appendRow([new Date(), rep, '📞 ' + clinic.slice(0, 40) + ' is calling you now', 'Tap to answer', 'https://maystone.uk/login/#nvcall', true, '']);
    queued = ((Date.now() - t0) / 1000).toFixed(1);
    var res = pushNow_(); sent = ((Date.now() - t0) / 1000).toFixed(1);
    pushLog_(sid, { 'Rang (UK)': new Date(t0), 'Call SID': sid, From: from, 'Our number': to, Clinic: clinic, 'Lead ID': info.leadId, Rep: rep, 'Push queued after (s)': queued, 'Push sent after (s)': sent, 'Push result': res });
  } catch (e) { pushLog_(sid, { 'Rang (UK)': new Date(t0), 'Call SID': sid, From: from, Rep: rep, 'Push result': 'error: ' + String(e.message || e).slice(0, 80) }); }
  try {   // ring the rep's portal if it's open: a browser leg that joins the queue when answered (fails at once if no portal is open)
    tw_('post', '/Calls.json', { To: 'client:' + idOf_(rep) + '?clinic=' + encodeURIComponent(clinic.slice(0, 60)) + '&leadId=' + encodeURIComponent(info.leadId), From: to, Url: SELF_URL + '?bridge=' + qn, Method: 'POST', Timeout: String(HOLD_SECS) });
  } catch (e) {}
  return xml('<Say voice="Polly.Joanna">Thanks for calling Nuvora Scaling, connecting you now.</Say><Enqueue waitUrl="' + SELF_URL + '?hold=1" waitUrlMethod="POST" action="' + SELF_URL + '?qdone=1" method="POST">' + qn + '</Enqueue>');
}
function instantCb_(q, xml) {
  var cache = CacheService.getScriptCache();
  if (q.hold) return xml(Number(q.QueueTime || 0) >= HOLD_SECS ? '<Leave/>' : '<Play>' + HOLD_MP3 + '</Play>');
  if (q.bridge) {   // the rep answered in an open portal
    var qn = String(q.bridge).replace(/[^\w-]/g, ''), owner = cache.get('incq:' + qn);
    if (!owner) return xml('<Say voice="Polly.Joanna">This call has already been answered.</Say><Hangup/>');
    cache.remove('incq:' + qn); cache.remove('inc:' + owner); instantAnsweredBy_(qn, 'the open portal (rang in the browser)');
    return xml('<Dial><Queue>' + qn + '</Queue></Dial>');
  }
  // q.qdone: the caller left the queue
  var sid = String(q.CallSid), inf = cache.get('incs:' + sid), i = inf ? JSON.parse(inf) : null, res = String(q.QueueResult || '');
  if (i) { cache.remove('inc:' + i.rep); }
  if (res === 'bridged') { if (i) pushLog_(sid, { Result: 'answered, ' + Number(q.QueueTime || 0) + 's on hold' }); return xml('<Hangup/>'); }
  if (i) {
    var lead = i.lead ? rows_(ss_().getSheetByName('Leads')).rows.filter(function (r) { return String(r['Lead ID']) === i.lead; })[0] : null;
    logMissed_(i.from, i.to, lead || (i.clinic ? { Clinic: i.clinic, 'Lead ID': i.lead } : null), i.rep, i.rep === STAFF_EMAILS[0] ? '' : STAFF_EMAILS[0], true);
    pushLog_(sid, { Result: res === 'hangup' ? 'caller hung up while holding' : 'not answered (' + (res || '?') + ')' });
  }
  if (res === 'hangup') return xml('<Hangup/>');
  return xml('<Say voice="Polly.Joanna">Sorry we missed you. Thanks for calling Nuvora Scaling, we will call you straight back.</Say><Hangup/>');
}
function instantAnsweredBy_(qn, how) {
  var cache = CacheService.getScriptCache(), sid = cache.get('incsid:' + qn), inf = sid ? cache.get('incs:' + sid) : null; if (!inf) return;
  var i = JSON.parse(inf); pushLog_(sid, { 'Answered after (s)': ((Date.now() - i.at) / 1000).toFixed(1), 'Answered by': how });
}
/** The portal asks, after the rep taps the push: is someone waiting for me? */
function incomingFor_(w) {
  var c = CacheService.getScriptCache().get('inc:' + w.email); if (!c) return { ok: true, waiting: false };
  var i = JSON.parse(c); if (!CacheService.getScriptCache().get('incq:' + i.q)) return { ok: true, waiting: false };
  pushLog_(i.sid, { 'Answered by': 'portal opened from the push ' + ((Date.now() - i.at) / 1000).toFixed(1) + 's after it rang' });
  return { ok: true, waiting: true, q: i.q, clinic: i.clinic, leadId: i.leadId, from: i.from, secs: Math.round((Date.now() - i.at) / 1000), hold: HOLD_SECS };
}
