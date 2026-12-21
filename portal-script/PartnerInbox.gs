/* ---------------- Partner finder inbox (20 Dec 2026) ----------------
   The 06:33 morning search can't reach the database through Claude's Supabase connector (wrong org),
   so it drops its cards as a JSON file in a Google Drive folder instead. Every 15 min this picks up
   any new file, writes the cards through partner_opps_upsert (never touches Harvey's status, dead
   reason, last contact or hand-set tier), logs the run in partner_runs, then MOVES the file into
   "Done" (never deletes). Nothing reps see.
   File shape: {"cards":[ ...same keys as the tier list... ], "run": {"date":"YYYY-MM-DD", ...}}
   Editor: pfInboxDry (reads only), installPfInbox, removePfInbox, pfInboxRun (runs it now), pfInboxSnapshotNow. */
var PF_INBOX = '13IPw2j0RvGIGFsUc6gZKLrd08VT1LQNs';
var PF_HARVEY_ONLY = ['status', 'deadReason', 'dead_reason', 'lastContact', 'last_contact', 'tierByHand', 'tier_by_hand'];

function pfInboxFiles_() {
  var folder = DriveApp.getFolderById(PF_INBOX), out = [], it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); if (/\.json$/i.test(f.getName()) || /json|text\/plain/.test(f.getMimeType())) out.push(f); }
  out.sort(function (a, b) { return a.getDateCreated() - b.getDateCreated(); });
  return { folder: folder, files: out };
}

function pfInboxRead_(f) {
  var d = JSON.parse(f.getBlob().getDataAsString());
  var cards = (Array.isArray(d) ? d : (d.cards || [])).filter(function (c) { return c && PF_ID.test(String(c.id || '')); });
  cards.forEach(function (c) { PF_HARVEY_ONLY.forEach(function (k) { delete c[k]; }); });
  return { cards: cards, run: Array.isArray(d) ? null : (d.run || null) };
}

function pfInboxRun(dry) {
  var busy = CacheService.getScriptCache(); if (busy.get('pf_inbox')) return 'busy'; busy.put('pf_inbox', '1', 300);   // not the script lock
  var log = [];
  try {
    var box = pfInboxFiles_(); if (!box.files.length) return 'nothing new';
    var done = null;
    box.files.forEach(function (f) {
      var d;
      try { d = pfInboxRead_(f); } catch (e) { log.push(f.getName() + ': not readable (' + e.message + ')'); return; }
      if (dry) { log.push(f.getName() + ': ' + d.cards.length + ' cards' + (d.run ? ', run ' + d.run.date : '')); return; }
      var res = { 'new': 0, updated: 0 };
      for (var i = 0; i < d.cards.length; i += 40) {
        var r = sbFetch_('POST', 'rpc/partner_opps_upsert', { rows: d.cards.slice(i, i + 40) });
        if (r.code >= 300) throw new Error('upsert ' + r.code + ' ' + String(r.text || '').slice(0, 160));
        res['new'] += (r.json && r.json['new']) || 0; res.updated += (r.json && r.json.updated) || 0;
      }
      if (d.run && /^\d{4}-\d\d-\d\d$/.test(String(d.run.date || ''))) {
        var w = sbFetch_('POST', 'partner_runs?on_conflict=day', [{ day: d.run.date, data: d.run, at: new Date().toISOString() }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
        if (w.code >= 300) throw new Error('run log ' + w.code + ' ' + String(w.text || '').slice(0, 160));
      }
      if (!done) { var it = box.folder.getFoldersByName('Done'); done = it.hasNext() ? it.next() : box.folder.createFolder('Done'); }
      f.moveTo(done);
      log.push(f.getName() + ': ' + res['new'] + ' new, ' + res.updated + ' updated');
    });
  } finally { busy.remove('pf_inbox'); }
  Logger.log(log.join(' · '));
  return log.join(' · ');
}

function pfInboxDry() { Logger.log(pfInboxRun(true)); }

function installPfInbox() {
  removePfInbox();
  ScriptApp.newTrigger('pfInboxTimer').timeBased().everyMinutes(15).create();
  Logger.log('partner finder inbox timer on (every 15 min)');
}
function removePfInbox() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'pfInboxTimer') ScriptApp.deleteTrigger(t); });
}
function pfInboxTimer() {
  var r = '';
  try { r = pfInboxRun(false); } catch (e) { Logger.log('pf inbox problem: ' + e.message); }
  try { pfInboxSnapshot_(/new|updated/.test(String(r))); } catch (e) { Logger.log('pf snapshot problem: ' + e.message); }
}

/* A copy of what's already in the finder, so the morning search can skip businesses it has seen
   (it can't read the database). Drive folder "Current list" › current-cards.json, refreshed after
   new cards land or every 6 hours. Harvey's own fields go in too, so the search knows not to touch them. */
function pfInboxSnapshot_(force) {
  var props = PropertiesService.getScriptProperties(), last = Number(props.getProperty('PF_SNAP_AT') || 0);
  if (!force && Date.now() - last < 6 * 3600 * 1000) return 'fresh';
  var r = sbFetch_('GET', 'partner_opps?select=id,name,tier,tier_by_hand,status,handle,email,contact_url,sources&order=id');
  if (r.code !== 200 || !Array.isArray(r.json)) throw new Error('read ' + r.code);
  var box = DriveApp.getFolderById(PF_INBOX), it = box.getFoldersByName('Current list');
  var dir = it.hasNext() ? it.next() : box.createFolder('Current list');
  var body = JSON.stringify({ at: new Date().toISOString(), count: r.json.length, cards: r.json });
  var fit = dir.getFilesByName('current-cards.json');
  if (fit.hasNext()) fit.next().setContent(body); else dir.createFile('current-cards.json', body, 'application/json');
  props.setProperty('PF_SNAP_AT', String(Date.now()));
  return r.json.length + ' cards';
}
function pfInboxSnapshotNow() { Logger.log(pfInboxSnapshot_(true)); }
