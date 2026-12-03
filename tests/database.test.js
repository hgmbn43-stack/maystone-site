/* Runs portal-script/Database.gs against a pretend sheet + pretend database (no Google, no Supabase, no real data).
   node tests/database.test.js */
const fs = require('fs'), path = require('path');
const fails = []; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails.push(what); };

function setup(opts) {
  opts = opts || {};
  const H = ['Email', 'Name', 'Role', 'Partner', 'Status', 'Call list tab', 'Commission per sale', 'Phone', 'Joined', 'Last login', 'Notes', 'Offers', 'Push ID'];
  const sheet = [H,
    ['boss@example.com', 'Boss Example', 'Admin', 'HGM Leads', 'Active', 'Boss', '', '07700900001', '', '', '', '', ''],
    ['rep.a@example.com', 'Rep A', 'Rep', 'HGM Leads', 'Active', 'Rep A', 25, '07700900002', '', '', 'note a', '', ''],
    ['rep.b@example.com', 'Rep B', 'Rep', 'HGM Leads', 'Active', 'Rep B', 25, '', '', '', '', 'HGM Leads, Nuvora Scaling', ''],
    ['gone@example.com', 'Gone Rep', 'Rep', 'HGM Leads', 'Left', 'Gone', 25, '', '', '', '', 'None', ''],
    ['off@example.com', 'Off Rep', 'Rep', 'HGM Leads', 'Active', 'Off', 25, '', '', '', '', 'None', ''],
    ['partner@example.com', 'Partner X', 'Partner – Nuvora', 'Nuvora Scaling', 'Active', '', '', '', '', '', '', '', '']];
  let nid = 0; const people = [], po = [], audit = [], calls = [], leads = {};
  const add = (e, n, r, s, tab, ph, notes, offs) => { const id = ++nid; people.push({ id, email: e, name: n, role: r, status: s, call_list_tab: tab, phone: ph, notes, left_at: null }); offs.forEach(o => po.push({ person_id: id, offer_id: o })); };
  add('boss@example.com', 'Boss Example', 'Admin', 'Active', 'Boss', '07700900001', null, ['hgm']);
  add('rep.a@example.com', 'Rep A', 'Rep', 'Active', 'Rep A', '07700900002', 'note a', ['hgm', 'nuvora']);   // Nuvora from the dialler switch
  add('rep.b@example.com', 'Rep B', 'Rep', 'Active', 'Rep B', null, null, ['hgm', 'nuvora']);
  add('gone@example.com', 'Gone Rep', 'Rep', 'Left', 'Gone', null, null, []);
  add('off@example.com', 'Off Rep', 'Rep', 'Active', 'Off', null, null, []);
  add('partner@example.com', 'Partner X', 'Partner – Nuvora', 'Active', null, null, null, ['nuvora']);
  const q = s => { const o = {}; String(s || '').split('&').forEach(p => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1)); }); return o; };
  const sbFetch_ = (method, p, body, extra) => {
    calls.push({ method, p, body });
    if (opts.down) return { code: 503, text: 'down', json: null };
    const [table, qs] = p.split('?'), Q = q(qs);
    if (table === 'people' && method === 'GET') {
      let rows = people.slice(); if (Q.email) rows = rows.filter(r => 'eq.' + r.email === Q.email);
      if (/person_offers/.test(Q.select)) return { code: 200, json: rows.map(r => Object.assign({}, r, { person_offers: po.filter(x => x.person_id === r.id).map(x => ({ offer_id: x.offer_id })) })) };
      return { code: 200, json: rows.map(r => Object.assign({}, r)) };
    }
    if (table === 'people' && method === 'PATCH') { const r = people.find(x => 'eq.' + x.email === Q.email); if (!r) return { code: 200, json: [] };
      for (const k in body) { if (!(k in r)) return { code: 400, text: 'no column ' + k }; r[k] = body[k]; } return { code: 204, json: null }; }
    if (table === 'people' && method === 'POST') { body.forEach(b => { const r = people.find(x => x.email === b.email); if (r) Object.assign(r, b); else people.push(Object.assign({ id: ++nid }, b)); }); return { code: 201 }; }
    if (table === 'person_offers' && method === 'DELETE') { const id = +Q.person_id.slice(3); for (let i = po.length - 1; i >= 0; i--) if (po[i].person_id === id) po.splice(i, 1); return { code: 204 }; }
    if (table === 'person_offers' && method === 'POST') { body.forEach(b => po.push(b)); return { code: 201 }; }
    if (table === 'leads' && method === 'POST') { body.forEach(b => { leads[b.lead_id] = b; }); return { code: 201 }; }
    if (table === 'audit_log') { body.forEach(b => audit.push(b)); return { code: 201 }; }
    return { code: 404, text: 'unknown ' + p };
  };
  const cache = {}, props = { DB_PEOPLE: opts.on ? 'on' : '' }, log = [];
  const tabs = opts.tabs || {};
  const fakeSheet = d => ({ getLastRow: () => d.length, getLastColumn: () => d[0].length, getRange: (r, c, nr, nc) => ({ getValues: () => d.slice(r - 1, r - 1 + (nr || 1)).map(x => x.slice(c - 1, c - 1 + (nc || 1))) }) });
  const G = {
    SpreadsheetApp: { openById: () => ({ getSheetByName: n => tabs[n] ? fakeSheet(tabs[n]) : null }) }, CALL_LISTS_ID: 'x', POOL_TAB: 'Lead pool', SB_SKIP_TABS: ['callbacks', 'summary'], sbIso_: v => (v instanceof Date && !isNaN(v.getTime())) ? v.toISOString() : v,
    sbFetch_, USER_STATUS: ['Active', 'Paused', 'Left'], ADMIN_EMAIL: 'boss@example.com',
    cleanEmail_: e => { e = String(e || '').trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : ''; },
    tableRaw_: () => sheet.slice(1).map(r => { const o = {}; H.forEach((h, i) => { o[h] = r[i]; }); return o; }),
    appendRow_: (n, r) => log.push(r), fastBump_: () => {}, sbMirror: () => {}, removeSbMirror: () => { props.mirror = 'removed'; }, installSbMirror: () => { props.mirror = 'on'; }, removeDbLeadsMirror: () => { props.leadsMirror = 'off'; },
    log_: (w, a, d) => log.push([w, a, d]),
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    ScriptApp: { getProjectTriggers: () => [] }, Logger: { log: () => {} }, console: { error: () => {} }
  };
  const src = fs.readFileSync(path.join(__dirname, '..', 'portal-script', 'Database.gs'), 'utf8');
  const api = new Function(...Object.keys(G), src + `
    function table_(name) { if (name === 'Users' && dbMode_()) return dbUsers_(tableRaw_(name)); return tableRaw_(name); }
    function findUser_(email) { email = cleanEmail_(email); var t = table_('Users'); for (var i = 0; i < t.length; i++) if (cleanEmail_(t[i].Email) === email) return t[i]; return null; }
    return { dbTeamTree_, dbLogToEvents_, dbLeadRow_, dbDriftCount_, dbAfterAction_, dbSyncLeads_, setLast: function (q, me) { DB_LASTREQ = q; DB_ME = me; }, table_, findUser_, dbAfterUserSet_, dbAfterUserAdd_, dbAudit_, dbCompare, dbSwitchOn, dbSwitchOff, setReq: function (v) { DB_REQ = v; DB_MEMO = null; }, reset: function () { DB_MEMO = null; } };`)(...Object.values(G));
  return { api, sheet, people, po, audit, calls, props, log, cache, leads };
}
const offersOf = u => { const raw = String(u.Offers || '').trim(); if (!raw) return ['HGM Leads']; if (/^none$/i.test(raw)) return []; return raw.split(',').map(x => x.trim()); };

// 1. switch off, no test flag: the sheet, untouched, and no database calls
let t = setup();
let u = t.api.table_('Users');
check(u.length === 6 && t.calls.length === 0, 'switch off: reads the sheet, never calls the database');

// 2. test copy (db: 1): the database's values, offers rules
t = setup(); t.api.setReq(true);
t.people.find(p => p.email === 'rep.a@example.com').status = 'Paused';
t.people.find(p => p.email === 'rep.a@example.com').call_list_tab = 'Rep A 2';
u = t.api.table_('Users');
const a = u.find(x => x.Email === 'rep.a@example.com');
check(a.Status === 'Paused' && a['Call list tab'] === 'Rep A 2', 'database mode: Status and Call list tab come from the database');
check(a.Offers === '' && offersOf(a).join() === 'HGM Leads', 'database mode: a blank Offers cell stays blank (Nuvora still from the dialler switch)');
check(offersOf(u.find(x => x.Email === 'rep.b@example.com')).join() === 'HGM Leads,Nuvora Scaling', 'database mode: an explicit offers list comes from the database');
check(offersOf(u.find(x => x.Email === 'gone@example.com')).length === 0, 'database mode: a leaver is on no offers');
check(offersOf(u.find(x => x.Email === 'off@example.com')).length === 0, 'database mode: an active rep set to None stays on no offers');
check(a['Commission per sale'] === 25 && a.Partner === 'HGM Leads', 'database mode: sheet-only columns (commission, partner) kept');
const before = t.calls.length; t.api.table_('Users'); t.api.findUser_('rep.a@example.com');
check(t.calls.length === before, 'database mode: one database read per minute, not one per table_ call');

// 3. database down: falls back to the sheet + one warning
t = setup({ down: true }); t.api.setReq(true);
u = t.api.table_('Users');
check(u.length === 6 && u.find(x => x.Email === 'rep.a@example.com').Status === 'Active', 'database down: portal carries on with the sheet');
check(t.log.filter(r => r[2] === 'db problem').length === 1, 'database down: one "db problem" line in the Log');

// 4. switch on (script property): everyone reads the database
t = setup({ on: true });
t.people.find(p => p.email === 'rep.b@example.com').name = 'Rep B Renamed';
check(t.api.findUser_('rep.b@example.com').Name === 'Rep B Renamed', 'switch on: every request reads the database');

// 5. writes go to the database too
t = setup();
t.api.dbAfterUserSet_('Rep.A@example.com', 'Status', 'Left');
let pa = t.people.find(p => p.email === 'rep.a@example.com');
check(pa.status === 'Left' && !!pa.left_at, 'write: Status Left reaches the database with a left date');
t.api.dbAfterUserSet_('rep.a@example.com', 'Status', 'Active');
check(pa.status === 'Active' && pa.left_at === null, 'write: back to Active clears the left date');
t.api.dbAfterUserSet_('rep.a@example.com', 'Status', 'Sacked');
check(pa.status === 'Active', 'write: a status that isn\'t Active/Paused/Left is ignored');
t.api.dbAfterUserSet_('rep.a@example.com', 'Phone', '');
check(pa.phone === null, 'write: clearing a phone clears it in the database');
t.api.dbAfterUserSet_('rep.a@example.com', 'Last login', new Date());
check(!t.calls.some(c => c.body && 'last_login' in c.body), 'write: sheet-only fields (Last login) don\'t touch the database');
t.api.dbAfterUserSet_('rep.a@example.com', 'Offers', 'None');
check(t.po.filter(x => x.person_id === pa.id).length === 0, 'write: Offers None clears every offer');
t.api.dbAfterUserSet_('rep.a@example.com', 'Offers', 'Nuvora Scaling, HGM Leads, Made Up');
check(t.po.filter(x => x.person_id === pa.id).map(x => x.offer_id).sort().join() === 'hgm,nuvora', 'write: an offers list is saved as its known offers');
t.api.dbAfterUserSet_('rep.a@example.com', 'Offers', '');
check(t.po.filter(x => x.person_id === pa.id).length === 2, 'write: a blank offers save leaves the database alone');

// 6. new login
t = setup();
t.api.dbAfterUserAdd_({ Email: 'New.Rep@Example.com', Name: 'New Rep', Role: 'Rep', Status: 'Active', 'Call list tab': 'New Rep', Phone: '07700900009' });
const nr = t.people.find(p => p.email === 'new.rep@example.com');
check(nr && nr.status === 'Active' && nr.call_list_tab === 'New Rep', 'new login: added to the database');
check(t.po.filter(x => x.person_id === nr.id).map(x => x.offer_id).join() === 'hgm', 'new login: on HGM Leads by default');
t.api.dbAfterUserAdd_({ Email: 'p2@example.com', Name: 'P2', Role: 'Partner – Nuvora', Status: 'Active' });
check(t.po.filter(x => x.person_id === t.people.find(p => p.email === 'p2@example.com').id).length === 0, 'new login: a partner login gets no HGM offer');

// 7. mark as left, the whole chain as leaver_ does it (sheet first, then hooks), then read back in database mode
t = setup(); t.api.setReq(true);
t.api.dbAfterUserSet_('rep.b@example.com', 'Status', 'Left'); t.api.dbAfterUserSet_('rep.b@example.com', 'Offers', 'None'); t.api.dbAudit_('boss@example.com', 'marked left', 'rep.b@example.com · trades leads back 3');
t.api.reset(); const b = t.api.findUser_('rep.b@example.com');
check(b.Status === 'Left' && offersOf(b).length === 0, 'mark as left: Left and on no offers when read from the database');
check(t.audit.length === 1 && t.audit[0].action === 'marked left', 'mark as left: one audit_log line');
t.api.dbAudit_('boss@example.com', 'updated lead', 'x');
check(t.audit.length === 1, 'audit: everyday actions stay in the sheet Log only');

// 8. compare + switch
t = setup();
let c = t.api.dbCompare();
check(c.ok, 'compare: pretend sheet and database match (blank offers ignored, dialler Nuvora allowed)' + (c.diffs.length ? ' ' + c.diffs.join(' | ') : ''));
t.people.find(p => p.email === 'rep.a@example.com').call_list_tab = 'Wrong';
c = t.api.dbCompare();
check(!c.ok && c.diffs.length === 1 && /Call list tab/.test(c.diffs[0]), 'compare: a difference is reported');
t.api.dbSwitchOn();
check(t.props.DB_PEOPLE !== 'on' && t.props.mirror !== 'removed', 'switch: refuses while sheet and database differ');
t.people.find(p => p.email === 'rep.a@example.com').call_list_tab = 'Rep A';
t.api.dbSwitchOn();
check(t.props.DB_PEOPLE === 'on' && t.props.mirror === 'removed', 'switch: on + mirror removed when they match');
t.api.dbSwitchOff();
check(t.props.DB_PEOPLE === 'off' && t.props.mirror === 'on', 'switch off: back to the sheet, mirror back on');

// 9. Log -> lead_events
t = setup();
const now = Date.now(), D = 86400000, ids = { L12: 1, L130: 1, GA007: 1 }, pid = { 'rep.a@example.com': 'p-a' };
const logRows = [
  [new Date(now - 3 * D), 'rep.a@example.com', 'call logged', 'L12 · No answer'],
  [new Date(now - 2 * D), 'rep.a@example.com', 'updated lead', 'Rep A L130: Outcome, Called (tick)'],
  [new Date(now - 2 * D), 'boss@example.com', 'logged in (link)', ''],
  [new Date(now - 1 * D), 'boss@example.com', 'marked left', 'gone@example.com · trades leads back 3'],
  [new Date(now - 1 * D), 'rep.a@example.com', 'outcome', 'L999 · Not interested'],
  [new Date(now - 1 * D), 'rep.a@example.com', 'updated lead', 'L12 and L12 again, also GA007'],
  ['', 'x', 'call logged', 'L12']];
let ev = t.api.dbLogToEvents_(logRows, ids, pid, 0);
check(ev.length === 4, 'history: only Log lines naming a lead that is in the database (got ' + ev.length + ')');
check(ev[0].lead_id === 'L12' && ev[0].type === 'call logged' && ev[0].person_id === 'p-a' && ev[0].details.src === 'log', 'history: lead, type, person and source filled in');
check(ev.filter(e => e.lead_id === 'L12').length === 2 && ev.some(e => e.lead_id === 'GA007'), 'history: one event per lead per line (Nuvora ids too)');
check(t.api.dbLogToEvents_(logRows, ids, pid, now - 1.5 * D).length === 2, 'history: later runs only copy newer lines');
check(ev.find(e => e.lead_id === 'L130').person_id === 'p-a' && t.api.dbLogToEvents_([[new Date(), 'nobody@example.com', 'outcome', 'L12']], ids, pid, 0)[0].person_id === null, 'history: unknown person left blank, not guessed');

// 10. step 3a: instant lead copy
const LH = ['Lead ID', 'Business', 'Trade', 'Town', 'Phone', 'Outcome', 'Called (tick)', 'Notes'];
const tabsFake = () => ({ 'Rep A': [LH, ['L1', 'Biz One', 'Plumber', 'Hove', '07700900111', 'Yes', true, ''], ['L2', 'Biz Two', 'Roofer', 'Worthing', '', '', '', 'call after 2'], ['', '', '', '', '', '', '', '']],
  'Lead pool': [LH, ['L3', 'Pool Biz', 'Tiler', 'Lancing', '', '', '', '']] });
t = setup({ tabs: tabsFake() });
const lr = t.api.dbLeadRow_(LH, ['L9', 'B', 'T', 'X', '', 'No answer', false, ''], 'Rep A', 'p1');
check(lr.lead_id === 'L9' && lr.outcome === 'No answer' && lr.phone === null && lr.data['Called (tick)'] === false && !('Notes' in lr.data) && lr.offer_id === 'hgm', 'lead row: same shape as the 10-minute copy (blanks left out, false kept)');
t.api.setLast({ action: 'saveLead', tab: 'Rep A', id: 'L2', session: 's' }, null); t.api.dbAfterAction_({ ok: true });
check(Object.keys(t.leads).join() === 'L2' && t.leads.L2.tab === 'Rep A' && t.leads.L2.owner_id === t.people.find(p => p.email === 'rep.a@example.com').id, 'after saveLead: only that lead copied, with its tab and owner');
t = setup({ tabs: tabsFake() });
t.api.setLast({ action: 'saveLead', tab: 'Rep A', id: 'L2' }, null); t.api.dbAfterAction_({ ok: false, error: 'x' });
check(Object.keys(t.leads).length === 0, 'after a failed save: nothing copied');
t.api.setLast({ action: 'leads', tab: 'Rep A' }, null); t.api.dbAfterAction_({ ok: true });
check(Object.keys(t.leads).length === 0, 'reading leads: nothing copied');
t.api.setLast({ action: 'cz2Wa', tab: 'Rep A', id: 'L1' }, null); t.api.dbAfterAction_({ ok: true });
check(!!t.leads.L1 && t.leads.L1.outcome === 'Yes', 'closer action (WhatsApp sent): that lead copied');
t = setup({ tabs: tabsFake() });
t.api.setLast({ action: 'getLeads', count: 50 }, { Email: 'rep.a@example.com' }); t.api.dbAfterAction_({ ok: true });
check(Object.keys(t.leads).sort().join() === 'L1,L2,L3' && t.leads.L3.owner_id === null && t.leads.L3.tab === 'Lead pool', 'after Get my leads: the rep\'s tab and the pool copied (pool has no owner)');
t = setup({ tabs: tabsFake(), down: true });
t.api.setLast({ action: 'saveLead', tab: 'Rep A', id: 'L2' }, null);
let threw = false; try { t.api.dbAfterAction_({ ok: true }); } catch (e) { threw = true; }
check(!threw && t.log.some(r => r[2] === 'db problem'), 'database down: the rep\'s save still answers, one "db problem" line');
// drift
const sheetRows = [{ lead_id: 'L1', tab: 'Rep A', owner_id: 'p1', data: { 'Lead ID': 'L1', Outcome: 'Yes', Views: 3 } }, { lead_id: 'L2', tab: 'Rep A', owner_id: 'p1', data: { 'Lead ID': 'L2' } }, { lead_id: 'L4', tab: 'Lead pool', owner_id: null, data: {} }];
const dbRows = [{ lead_id: 'L1', tab: 'Rep A', owner_id: 'p1', data: { Views: 2, Outcome: 'Yes', 'Lead ID': 'L1' } }, { lead_id: 'L2', tab: 'Lead pool', owner_id: null, data: { 'Lead ID': 'L2', _also_in: 'x' } }];
const dr = t.api.dbDriftCount_(sheetRows, dbRows);
check(dr.leads === 2 && dr.fresh === 1 && dr.cols.Views === 1 && dr.cols['(tab)'] === 1 && dr.cols['(owner)'] === 1 && !dr.cols.Outcome && !dr.cols._also_in, 'drift: counts leads and columns the instant copy missed (key order and _also_in ignored)');

// 11. team tree
t = setup();
const ppl = [{ id: 'h', name: 'Harvey Matthews' }, { id: 'f', name: 'Fin Johnson' }, { id: 'k', name: 'Kyle Jones' }, { id: 'a1', name: 'Alex One' }, { id: 'a2', name: 'Alex Two' }];
const tt = t.api.dbTeamTree_([{ Name: 'Harvey Matthews', 'Sits under': '' }, { Name: 'Fin Johnson', 'Sits under': 'Harvey Matthews' }, { Name: 'Kyle', 'Sits under': 'Fin' }, { Name: 'Alex', 'Sits under': 'Harvey Matthews' }, { Name: '', 'Sits under': 'x' }], ppl);
check(tt.rows.length === 4 && tt.parents.f === 'h' && tt.parents.k === 'f' && tt.parents.h === null, 'team tree: names and first names matched, top of tree has no parent');
check(tt.rows.find(r => r.name === 'Alex').person_id === null && !('a1' in tt.parents) && !('a2' in tt.parents), 'team tree: an ambiguous first name is left alone, not guessed');

console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL PASSED');
process.exit(fails.length ? 1 : 0);
