/* ---------------- Signing the rep agreement in the portal (27 Dec 2026) ----------------
   A NEW FILE. RepPortal.gs sends it: rpSignGet (read it), rpSign (sign it), rpSignRead (Harvey reads what somebody signed).
   Only somebody whose Contract cell says Waiting can sign. Signing does NOT open their list: Harvey does that ("Open their list", rpStaff signed),
   which writes Signed in the Contract cell the way it always has.
   What's kept, one row each on the tab "Signed agreements": who, when, the name they typed, their address, both ticks, the version, a fingerprint
   of the wording, and the exact wording itself. Rows are never changed after, apart from Harvey's OK going in the last two columns.
   IT'S OFF until both of these are true, so nobody can sign a half-finished one:
     1. RS_PAY is filled in (what a sale pays the rep)    2. RS_OPEN is true (Harvey's happy with the wording) */
var RS_OPEN = true;
var RS_VERSION = 'Trial agreement, 27 December 2026';
var RS_PRICE = '£199 a month, with a minimum of 3 months';
var RS_PAY = {   // Harvey, 27 Dec 2026: £100 for the sale, then £100 every month the customer pays. Stops when they leave, or stop ringing
  earn: '£100 when a booking turns into a sale, then £100 every month the customer keeps paying',
  how: ['The first £100 is for the sale. It covers the customer’s first payment.',
    'After that, you earn another £100 for each monthly payment the customer makes, for as long as they stay.',
    'If the customer cancels or stops paying, the monthly £100 for that customer stops.',
    'The monthly £100 is for reps who are still working with Maystone. It stops when this agreement ends.',
    'It also stops if you log no calls in the portal for 4 weeks in a row. Anything you’d already earned by then is still paid.'] };
var RS_TAB = 'Signed agreements', RS_HEAD = ['Id', 'Signed', 'Email', 'Login name', 'Signed as', 'Address', '18 or over', 'Agreed', 'Version', 'Fingerprint', 'Wording', 'Approved', 'Approved by'];

function rsReady_() { return !!(RS_OPEN && RS_PAY.earn && RS_PAY.how.length); }

/** The agreement, in pieces: h a heading, p a line, l a bullet, r a two-column row. This is the only place the wording lives. */
function rsDoc_(u) {
  return [
    ['h', 'Who this is between'],
    ['p', 'This agreement is between Harvey-George Matthews, trading as Maystone Sales Group (“Maystone”, harvey@maystone.uk), and the rep named below (“you”). It sets out how you book calls for Maystone and how you get paid.'],
    ['r', 'Your name', String(u.Name || '').trim()], ['r', 'Your email', cleanEmail_(u.Email)], ['r', 'Your mobile', String(u.Phone || '').trim() || 'Not given yet'],
    ['r', 'Your role', 'Setter: you ring businesses and book the call back. Maystone does the call back and the sale'],
    ['r', 'Your points of contact', 'Harvey Matthews and Kamron Mir-Gajadhar'],
    ['h', 'You’re self-employed'],
    ['l', 'You’re a self-employed contractor, not an employee or worker of Maystone.'],
    ['l', 'You choose when, where and how much you work. There are no set hours or shifts. Group calls and live sessions are optional.'],
    ['l', 'You use your own phone, laptop and internet.'],
    ['l', 'You can do other work too, as long as you don’t use Maystone’s leads, materials or contacts for it.'],
    ['l', 'You’re responsible for your own tax and National Insurance. Maystone doesn’t deduct anything.'],
    ['l', 'There’s no holiday pay, sick pay or pension.'],
    ['l', 'You never pay Maystone anything: no joining fee, no training fee and nothing to buy.'],
    ['h', 'Your trial'],
    ['l', 'This agreement is for your trial. It covers you for the time being, and a new agreement replaces it once you’ve passed.'],
    ['l', 'Your trial is seven days. It starts the day your call list opens, not the day you sign.'],
    ['l', 'To pass, you need to have made ' + ONB_STANDARD + ' calls and had ' + ONB_CONVOS + ' proper conversations. When you make them is up to you.'],
    ['l', 'If you reach 500 calls and 100 proper conversations in those seven days, you get first pick of the offers that are open at the time.'],
    ['l', 'If you haven’t passed after seven days, you’ve got another seven to finish it.'],
    ['l', 'If you still haven’t passed after 14 days, Maystone can end this agreement. If something got in the way, tell Harvey and he’ll look at it.'],
    ['l', 'Anything you’ve booked by then is still paid if it sells, as set out under “Ending the agreement”.'],
    ['h', 'After your trial'],
    ['l', 'When you pass, your trial’s finished and Maystone sends you a new agreement to read and sign.'],
    ['l', 'That’s when other opportunities open up, like other offers and roles. What’s open depends on what Maystone has at the time, and what each one pays is written in the new agreement.'],
    ['l', 'Nothing changes until you’ve signed the new agreement. Until then, this one carries on, including what you’re paid.'],
    ['l', 'You don’t have to sign it. If you’d rather not, either of us can end this agreement in the normal way.'],
    ['l', 'Bookings you made under this agreement are still paid at the rates in this agreement.'],
    ['h', 'What you do'],
    ['l', 'Ring businesses using the leads Maystone gives you.'],
    ['l', 'Use the Maystone script, in your own words.'],
    ['l', 'Give the owner the number to ring so they can hear the receptionist for themselves. If they’re interested, get their name and number, agree a day and time for Maystone to ring them back, and mark it Booked in in the Maystone portal.'],
    ['l', 'Log the outcome of every call in the portal the same day.'],
    ['l', 'Harvey or Kamron does the call back and the sale. You don’t quote prices, close sales, set anything up or take payments. They all go through Maystone.'],
    ['l', 'Do the free training before you start ringing on your own.'],
    ['h', 'What you ring about, and what you earn'],
    ['p', 'You ring small businesses, mostly tradespeople, about an AI receptionist that answers their phone when they can’t, takes down the caller’s details and texts them over.'],
    ['r', 'The customer pays', RS_PRICE],
    ['r', 'You earn', RS_PAY.earn || 'To be confirmed']].concat(RS_PAY.how.map(function (x) { return ['l', x]; }), [
    ['l', 'Nothing is paid for bookings that don’t turn into a sale.'],
    ['l', 'If an owner asks about price, say: “Hearing it is free. If you like it, Harvey or Kamron will go through the price when they ring you back.”'],
    ['h', 'How you get paid'],
    ['p', 'You earn commission only. There’s no basic pay.'],
    ['l', 'When a booking counts: the owner said yes to a call back, you got their name and a working number, and a time was agreed, all logged in the portal.'],
    ['l', 'When a sale counts: a business you booked buys, pays through Maystone’s payment link, and the money reaches Maystone. A verbal yes doesn’t count.'],
    ['l', 'When it clears: 14 days after each payment, if the customer hasn’t cancelled and been refunded.'],
    ['l', 'Payday: Maystone pays you by bank transfer every Friday for every sale that cleared on or before the Wednesday of that week. If a Friday payment is ever missed, it’s paid by 12 noon the following Monday.'],
    ['l', 'Statements: each payment comes with a statement listing the sales it covers.'],
    ['l', 'If a customer cancels and is refunded within 14 days, there’s no commission on that sale. If you’ve already been paid for it, it comes off your next payment.'],
    ['l', 'Commission is only paid on genuine bookings and sales to real customers. Fake, duplicated or mis-sold bookings earn nothing.'],
    ['l', 'Maystone can change commission rates with 14 days’ written notice. A change never applies to bookings that have already turned into sales.'],
    ['h', 'Rules on every call'],
    ['p', 'Breaking these rules can end this agreement straight away.'],
    ['l', 'Say who you are, that you’re calling from Maystone, and that it’s a sales call.'],
    ['l', 'Never withhold your number.'],
    ['l', 'Only call between 8am and 7pm, Monday to Saturday.'],
    ['l', 'Only call numbers screened against the TPS and CTPS. Never call anyone on the Do Not Call list.'],
    ['l', 'If someone asks not to be contacted again, mark them Do Not Call straight away.'],
    ['l', 'Don’t send cold texts, WhatsApps or emails. Only send something once the owner has said yes to it.'],
    ['l', 'If calls are recorded, tell the person at the start.'],
    ['l', 'Be honest: no promises about more jobs or Google rankings, no fake urgency and no made-up reviews. If someone asks whether the receptionist is AI, say yes.'],
    ['h', 'Leads, data and confidentiality'],
    ['l', 'Leads, customer details, scripts, prices and the lead lists belong to Maystone and are confidential. Use them only for Maystone work. Don’t copy, export or share them, and don’t keep them after you leave.'],
    ['l', 'Follow UK data protection law: keep details secure and only share them in Maystone’s own portal, sheets and groups.'],
    ['l', 'For 6 months after you leave, don’t contact Maystone’s customers or the leads you were given to sell them a competing product, and don’t try to take Maystone reps with you.'],
    ['h', 'Bonuses and moving up'],
    ['p', 'Bonuses are only ever paid on real sales, never for recruiting alone, and always from Maystone’s share, never from another rep’s pay.'],
    ['l', 'Referral bonus: if somebody you bring in makes their first sale, you get £100.'],
    ['l', 'Moving up: as Maystone grows, proven setters may be offered other roles. Any new role and its pay are agreed with you in writing first.'],
    ['l', 'Who sees your numbers: your first name, the first letter of your surname, your calls and your bookings can be seen by Maystone and by reps who’ve passed their trial. You can ask to go by a nickname.'],
    ['h', 'Ending the agreement'],
    ['l', 'Either of us can end this agreement at any time with 7 days’ notice in writing. Email or WhatsApp is fine.'],
    ['l', 'Maystone can end it straight away if you break the call rules, misuse data, mis-sell or behave abusively.'],
    ['l', 'Maystone can end it with 7 days’ notice if you book nothing for 4 weeks in a row.'],
    ['l', 'When it ends, Maystone pays commission on bookings you made before the end date that turn into sales within 30 days of the end date, once they clear. That’s the first £100 for each one. The monthly £100 stops on the end date.'],
    ['l', 'You delete or return all leads and materials. The confidentiality and 6-month rules still apply.'],
    ['l', 'This agreement is governed by the law of England and Wales.'],
    ['h', 'Signing this agreement'],
    ['p', 'You sign this in the Maystone portal. Typing your name counts as your signature. The portal keeps the date, the time and the wording you signed, and you’re emailed a copy. Your call list opens once Harvey has approved it.']
  ]);
}
function rsText_(doc) { return RS_VERSION + '\n' + doc.map(function (b) { return b[0] === 'h' ? '\n' + b[1].toUpperCase() : b[0] === 'l' ? '- ' + b[1] : b[0] === 'r' ? b[1] + ': ' + b[2] : b[1]; }).join('\n'); }

function rsRows_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(RS_TAB); if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, RS_HEAD.length).getValues().map(function (r, i) { return { row: i + 2, id: String(r[0]), at: rpMs_(r[1]), email: cleanEmail_(r[2]), as: String(r[4]), address: String(r[5]), version: String(r[8]), print: String(r[9]), text: String(r[10]), ok: rpMs_(r[11]), by: String(r[12]) }; });
}
function rsLast_(email) { var l = rsRows_().filter(function (r) { return r.email === email; }); return l.length ? l[l.length - 1] : null; }
/** What the page needs on every visit. Only looked up while they're waiting, so nobody else pays for it. */
function rsState_(me) { if (!onbLeadsLocked_(me)) return null; var s = rsLast_(cleanEmail_(me.Email)); return { ready: rsReady_(), at: s && !s.ok ? s.at : 0, as: s && !s.ok ? s.as : '' }; }
/** Harvey's side: who's signed and is waiting on him, by email. */
function rsWaiting_() { var o = {}; rsRows_().forEach(function (r) { if (r.ok) delete o[r.email]; else o[r.email] = { at: r.at, as: r.as }; }); return o; }

function rpSignGet_(me) {
  var email = cleanEmail_(me.Email), u = findUser_(email) || me; if (!onbLeadsLocked_(me)) return { ok: true, open: true };
  var s = rsState_(me); if (s.at) return { ok: true, at: s.at, as: s.as, email: email };
  if (!rsReady_()) return { ok: true, ready: false };
  var d = rsDoc_(u); return { ok: true, ready: true, version: RS_VERSION, doc: d, print: sha_(rsText_(d)), name: String(u.Name || '').trim(), email: email };
}
function rpSign_(me, req, lock) {
  var email = cleanEmail_(me.Email), as = String(req.as || '').replace(/\s+/g, ' ').trim(), addr = String(req.address || '').replace(/[ \t]+/g, ' ').trim();
  if (!onbLeadsLocked_(me)) return { ok: false, error: 'There\'s nothing for you to sign.' };
  if (!rsReady_()) return { ok: false, error: 'The agreement isn\'t ready to sign yet. Harvey will let you know.' };
  if (req.adult !== true) return { ok: false, error: 'You need to be 18 or over to sign.' };
  if (req.agree !== true) return { ok: false, error: 'Tick to say you agree to it first.' };
  if (addr.length < 10 || addr.length > 250) return { ok: false, error: 'Put your full home address in, with the postcode.' };
  if (!/^\S+( \S+)+$/.test(as) || as.length > 80) return { ok: false, error: 'Type your full name, first and last.' };
  lock.waitLock(20000);
  var u = findUser_(email) || me, had = rsLast_(email); if (had && !had.ok) return { ok: true, at: had.at, as: had.as, email: email };   // pressed twice: signed once
  var doc = rsDoc_(u), text = rsText_(doc), print = sha_(text); if (String(req.print || '') !== print) return { ok: false, changed: true, error: 'The agreement\'s been updated since you opened it. Have another read, then sign it.' };
  var now = new Date(), sh = rpTab_(RS_TAB, RS_HEAD);
  sh.appendRow([Utilities.getUuid().replace(/-/g, '').slice(0, 16), now, email, rpText_(String(u.Name || '').trim()), rpText_(as), rpText_(addr), 'Yes', 'Yes', RS_VERSION, print, rpText_(text), '', '']);
  SpreadsheetApp.flush(); log_(me.Email, 'agreement signed in the portal', RS_VERSION + ', as ' + as);
  var sent = rsMail_(email, as, addr, now, text);
  try { if (typeof pushQueue_ === 'function') pushQueue_().appendRow([now, ADMIN_EMAIL, rpText_(as + ' has signed'), 'Have a look, then open their list.', SITE_LOGIN + '#logins', false, '']); } catch (e) {}
  return { ok: true, at: now.getTime(), as: as, email: email, sent: sent };
}
/** Their copy, and Harvey's. If the email won't go the signature still stands, and it's in the Log. */
function rsMail_(email, as, addr, at, text) {
  var when = Utilities.formatDate(at, 'Europe/London', 'EEEE d MMMM yyyy, HH:mm'), foot = '\n\nSIGNED\nName: ' + as + '\nAddress: ' + addr + '\nSigned in the Maystone portal: ' + when + ' (UK time)\nThey confirmed they are 18 or over, and that they agree to it.', ok = true;
  [[email, 'Your copy of your Maystone agreement', 'Hi ' + as.split(' ')[0] + ',\n\nHere\'s a copy of what you signed. Keep it safe. Your call list opens once Harvey\'s approved it, and your trial starts from then.\n\nAny questions, just reply.\n\nHarvey\n\n----------\n\n'],
   [ADMIN_EMAIL, as + ' has signed the Maystone agreement', 'Their list is still locked. To open it: Team, Logins, their name.\n\n----------\n\n']].forEach(function (m) {
    try { GmailApp.sendEmail(m[0], m[1], m[2] + text + foot, { name: 'Harvey at Maystone', replyTo: ADMIN_EMAIL }); } catch (e) { ok = false; log_('system', 'agreement copy not sent', m[0] + ': ' + String(e && e.message || e).slice(0, 120)); }
  });
  return ok;
}
/** Harvey only: exactly what somebody signed. */
function rpSignRead_(me, req) {
  if (!isAdmin_(me)) return { ok: false, error: 'Only Harvey can read these.' };
  var s = rsLast_(cleanEmail_(req.email)); if (!s) return { ok: false, error: 'Nothing signed in the portal yet.' };
  return { ok: true, at: s.at, as: s.as, address: s.address, version: s.version, text: s.text, approved: s.ok, same: sha_(s.text) === s.print };
}
/** Called when Harvey opens their list. Puts his OK next to the signature and tells them. */
function rsApprove_(email, by) {
  var s = rsLast_(email); if (s && !s.ok) SpreadsheetApp.getActive().getSheetByName(RS_TAB).getRange(s.row, 12, 1, 2).setValues([[new Date(), by]]);
  try { if (typeof pushQueue_ === 'function') pushQueue_().appendRow([new Date(), email, 'Your call list\'s open', 'Harvey\'s approved your agreement. Your trial starts now.', SITE_LOGIN + '#calls', false, '']); } catch (e) {}
}
