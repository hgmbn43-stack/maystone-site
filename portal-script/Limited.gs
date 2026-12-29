
/* ---------------- Limited managers (2 Dec 2026) ----------------
   A limited manager (Kameron, growth partner) SEES everything a manager sees but can only CHANGE the team's logins:
   create Rep / Top Rep / Coach / Team Lead logins, edit their name, phone, notes and status, send login links,
   move people on the team map, and approve previews (cz2Approve). Everything else is refused here, deny by default:
   an action that isn't on these lists is refused, so new features stay locked until they're added on purpose.
   Pay is already locked for every manager in adminSaveUser_ (commission kept, Admin/Manager logins Harvey-only).
   To add or remove a limited manager: change LIMITED and redeploy. The Nuvora dialler reads "limited" from the me payload.
   Harvey can test it without touching anything: send asLimited: true with any action (writes come back as a dry run). */
var LIMITED = ['kamronmirgajadhar@gmail.com'];
var LIMITED_READS = ['me', 'teamMap', 'module', 'slide', 'leads', 'leadSeen', 'callbacks', 'adminPreviews', 'adminOverview', 'closerList', 'closerLead',
  'academy', 'academyModule', 'academyAdmin', 'cz2Who', 'cz2List', 'cz2Lead', 'cz2Stats'];
var LIMITED_WRITES = ['adminSaveUser', 'adminSendLink', 'adminCopyLink', 'teamMapSetUnder', 'cz2Approve',
  'logout', 'setPassword', 'markDone', 'academyStart', 'academyMark', 'academySubmit', 'pushId', 'pushTest'];
function limited_(u) { return !!u && LIMITED.indexOf(cleanEmail_(u.Email)) !== -1; }
/** '' = allowed. Also trims what a limited manager may set on a login. */
function limitedGate_(me, a, req) {
  if (LIMITED_READS.indexOf(a) === -1 && LIMITED_WRITES.indexOf(a) === -1) {
    if (limited_(me)) { try { log_(me.Email, 'limited: refused', a); } catch (e) {} }
    return 'Your login can look at this but not change it. Ask Harvey.';
  }
  if (a === 'adminSaveUser') {
    var d = req.user || {}, ex = findUser_(cleanEmail_(d.email));
    if (ex) { d.role = ex.Role; d.partner = ex.Partner; d.callListTab = ex['Call list tab']; }   // existing login: role, partner and call list stay as they are
    else d.callListTab = '';                                                                       // new login: its own fresh tab is made, never pointed at someone's list
    req.user = d;
  }
  return '';
}
