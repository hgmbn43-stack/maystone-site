/** Nuvora lead checks (3 Dec 2026). Runs in the PORTAL script (it already has timers + outside web access),
 *  reads the dialler sheet's Leads tab and checks each clinic's OWN website only (free; no Facebook, no LinkedIn, no Apify):
 *   - Ad tracking: Meta Pixel / Google Ads / TikTok tags on the site = someone is running paid ads (agency or in-house).
 *   - Agency: "website by / marketing by X" in the page, or a known med-spa marketing agency's link.
 *   - Tools: follow-up / booking tools already on the site (Podium, Weave, Birdeye, Boulevard…).
 *   - Owner (website): founder / owner / medical director named on the homepage or the about/team page.
 *   - Lead tag: "Agency on it" / "Ads running" / "Good target" / "Couldn't check". The dialler deals Good target first.
 *  Writes ONLY its own columns (Checked at, Ad tracking, Agency, Tools, Owner (website), Owner source, Lead tag), finding the
 *  row by Lead ID right before writing. Never touches Owner, Status, Assigned to or anything a rep types.
 *  Timer: installLeadCheck() (every 15 min, ~25 leads a run, unchecked leads first). removeLeadCheck() stops it.
 *  leadCheckDry() = check 8 leads and write nothing (result in the log + Script property LEADCHECK_DRY). */
var LC_COLS = ['Checked at', 'Ad tracking', 'Agency', 'Tools', 'Owner (website)', 'Owner source', 'Lead tag'];
var LC_UA = 'Mozilla/5.0 (compatible; MaystoneLeadCheck/1.0; +https://maystone.uk)';
var LC_ADS = [
  ['Meta Pixel', /connect\.facebook\.net\/[^"']*fbevents\.js|fbq\(\s*['"]init['"]/i],
  ['Google Ads', /googleadservices\.com\/pagead\/conversion|\bAW-\d{6,}/i],
  ['TikTok', /analytics\.tiktok\.com\/i18n\/pixel|ttq\.load\(/i],
  ['Snapchat', /sc-static\.net\/scevent|snaptr\(\s*['"]init/i]
];
var LC_TOOLS = [
  ['Podium', /podium\.com|podium-widget/i], ['Birdeye', /birdeye\.com/i], ['Weave', /getweave\.com|weave-widget/i], ['NexHealth', /nexhealth\.com/i],
  ['Boulevard', /joinblvd\.com|blvd\.co/i], ['Vagaro', /vagaro\.com/i], ['Mindbody', /mindbodyonline\.com|healcode/i], ['Zenoti', /zenoti\.com/i],
  ['PatientNow', /patientnow\.com/i], ['Aesthetic Record', /aestheticrecord\.com/i], ['Mangomint', /mangomint\.com/i], ['GlossGenius', /glossgenius\.com/i],
  ['Jane', /\.janeapp\.com/i], ['Square bookings', /squareup\.com\/appointments|square\.site\/book/i], ['Calendly', /calendly\.com/i],
  ['Chat widget', /intercom\.io|widget\.drift\.com|tidio\.co|livechatinc\.com|tawk\.to|hubspot\.com\/conversations/i], ['Klara', /klara\.com/i], ['Solutionreach', /solutionreach\.com/i]
];
// Agencies that build/market med spa & aesthetic sites (named only if their link or credit is on the page).
var LC_AGENCIES = [['Etna Interactive', /etnainteractive/i], ['Rosemont Media', /rosemontmedia/i], ['MyAdvice', /myadvice\.com/i], ['Ceatus', /ceatus\.com/i],
  ['Incredible Marketing', /incrediblemarketing/i], ['Plastic Surgery Studios', /plasticsurgerystudios/i], ['Spark Medical', /sparkmedical/i],
  ['Cosmetic Social', /cosmeticsocial/i], ['Pathway', /pathwayps\.com/i], ['Scorpion', /scorpion\.co\b/i], ['Thryv', /thryv\.com/i],
  ['Ekwa', /ekwa\.com/i], ['Aesthetic Marketing (Repuso)', /repuso\.com/i], ['Growth99', /growth99/i], ['Liine', /liine\.com/i], ['Moxie', /joinmoxie\.com/i]];
var LC_BUILDERS = /^(wordpress|squarespace|wix|godaddy|shopify|weebly|webflow|duda|hostgator|bluehost|elementor|divi|astra|genesis|the|our|us|you|google|jquery|bootstrap|cloudflare)\b/i;

function lcText_(html) { return String(html || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, '\'').replace(/\s+/g, ' ').trim(); }
/** Pure: what one page shows. Kept separate so it can be tested without the internet. */
function lcAnalyse_(html, url) {
  html = String(html || ''); var text = lcText_(html), out = { ads: [], agency: '', tools: [], owner: '', role: '', about: '' };
  LC_ADS.forEach(function (a) { if (a[1].test(html)) out.ads.push(a[0]); });
  LC_TOOLS.forEach(function (a) { if (a[1].test(html)) out.tools.push(a[0]); });
  LC_AGENCIES.forEach(function (a) { if (!out.agency && a[1].test(html)) out.agency = a[0]; });
  if (!out.agency) {
    var m = text.match(/(?:website|site|web design|designed|developed|built|marketing|digital marketing|seo)\s+(?:design\s+)?(?:and\s+\w+\s+)?by\s*:?\s*([A-Z0-9][\w&.' -]{2,40}?)(?=\s*(?:[|©·•,.]|\s{2}|$|all rights|privacy|terms|\d{4}))/);
    if (m && !LC_BUILDERS.test(m[1].trim())) out.agency = m[1].trim();
  }
  var NAME = "((?:Dr\\.?|Doctor)\\s+[A-Z][a-zA-Z'-]+(?:\\s+[A-Z][a-zA-Z'-]+)?|[A-Z][a-z'-]+\\s+(?:[A-Z]\\.\\s+)?[A-Z][a-zA-Z'-]+)";
  var CRED = "(?:,?\\s*(?:MD|M\\.D\\.|DO|D\\.O\\.|NP|NP-C|FNP-C|PA-C|RN|BSN|DNP|MSN|APRN|DDS|FACS)\\b\\.?)*";
  var ROLE = '(founder|co-founder|owner|co-owner|medical director|founding physician)';
  var ROLE2 = '([Ff]ounder|[Cc]o-[Ff]ounder|[Oo]wner|[Cc]o-[Oo]wner|[Mm]edical [Dd]irector|[Ff]ounding [Pp]hysician)';
  var r1 = new RegExp(NAME + CRED + '\\s*(?:[,–—-]|\\bis\\b|\\bis the\\b|\\bthe\\b|\\(|\\s)\\s*(?:the\\s+|our\\s+|clinic\\s+|spa\\s+)?' + ROLE2, '');
  var r2 = new RegExp(ROLE2 + '(?:\\s+and\\s+[a-z ]{2,30}?)?\\s*(?:[,:–—-]|\\bis\\b|\\bof\\b[^.]{0,40}?,)?\\s*' + NAME, '');
  var m1 = text.match(r1), m2 = text.match(r2), bad = /^(Our|The|Meet|About|Contact|Book|Call|Home|Skin|Med|Spa|Medical|Aesthetic|Beauty|Laser|Wellness|Learn|Read|View|Welcome|And|Co|Its|Their|With|From)\b/i;
  if (m1 && !bad.test(m1[1])) { out.owner = m1[1].trim(); out.role = m1[2].toLowerCase(); }
  else if (m2 && !bad.test(m2[2])) { out.owner = m2[2].trim(); out.role = m2[1].toLowerCase(); }
  var links = html.match(/href=["'][^"'#]*(?:about|team|meet|our-story|providers?|staff|founder|who-we-are)[^"'#]*["']/gi) || [];
  if (links.length) { var hrf = links[0].replace(/^href=["']|["']$/g, ''); out.about = lcAbs_(hrf, url); }
  return out;
}
function lcAbs_(href, base) {
  if (/^https?:/i.test(href)) return href; if (/^\/\//.test(href)) return 'https:' + href;
  var m = String(base).match(/^(https?:\/\/[^\/]+)/i); if (!m) return '';
  return m[1] + (href.charAt(0) === '/' ? href : '/' + href);
}
function lcTag_(c) {
  if (c.error) return 'Couldn\'t check';
  if (c.agency) return 'Agency on it';
  if (c.ads.length) return 'Ads running';
  return 'Good target';
}
/** Fetches the homepage (and the about/team page if no owner yet) and returns what was found. */
function lcCheck_(website) {
  var url = String(website || '').trim(); if (!url) return { error: 'no website', ads: [], tools: [] };
  if (!/^https?:/i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
  var get = function (u) { try { var r = UrlFetchApp.fetch(u, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': LC_UA }, validateHttpsCertificates: false }); return r.getResponseCode() < 400 ? r.getContentText().slice(0, 600000) : ''; } catch (e) { return ''; } };
  var home = get(url) || (Utilities.sleep(1500), get(url)); if (!home) return { error: 'site didn\'t load', ads: [], tools: [] };   // one retry
  var a = lcAnalyse_(home, url), src = a.owner ? 'homepage' : '';
  if (!a.owner && a.about && a.about.indexOf(url.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0]) !== -1) {
    var b = lcAnalyse_(get(a.about), a.about);
    if (b.owner) { a.owner = b.owner; a.role = b.role; src = a.about; }
    b.ads.forEach(function (x) { if (a.ads.indexOf(x) === -1) a.ads.push(x); }); b.tools.forEach(function (x) { if (a.tools.indexOf(x) === -1) a.tools.push(x); }); if (!a.agency) a.agency = b.agency;
  }
  a.src = src; return a;
}
function lcSheet_() { var sh = SpreadsheetApp.openById(DIALLER_SHEET_ID).getSheetByName('Leads'); var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var miss = LC_COLS.filter(function (c) { return head.indexOf(c) === -1; });
  return { sh: sh, head: head, miss: miss }; }
/** One run: up to `max` leads (open + never checked first, in sheet order), stops after ~4.5 min. dry = write nothing. */
function leadCheckRun_(max, dry) {
  var t0 = Date.now(), s = lcSheet_(), sh = s.sh, head = s.head;
  if (!dry && s.miss.length) { sh.getRange(1, head.length + 1, 1, s.miss.length).setValues([s.miss]); head = head.concat(s.miss); }
  var vals = sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), head.length).getValues(), col = function (n) { return head.indexOf(n); };
  var closed = /^(booked|not interested|do not call|wrong number|bad number|closed|held|no-show)/i, todo = [];
  vals.forEach(function (r) { var id = String(r[col('Lead ID')] || '').trim(); if (!id || /^TEST/.test(id)) return; var ck = col('Checked at') > -1 ? r[col('Checked at')] : ''; if (ck && !(String(r[col('Lead tag')] || '') === 'Couldn\'t check' && ck instanceof Date && Date.now() - ck.getTime() > 3 * 864e5)) return; /* sites that didn't load: try again after 3 days */ if (closed.test(String(r[col('Status')] || ''))) return; todo.push({ id: id, site: r[col('Website')], clinic: r[col('Clinic')] }); });
  var done = [], out = [];
  for (var i = 0; i < todo.length && done.length < max && Date.now() - t0 < 270000; i++) {
    var c = lcCheck_(todo[i].site), tag = lcTag_(c);
    var row = { 'Checked at': new Date(), 'Ad tracking': (c.ads || []).join(', '), Agency: c.agency || '', Tools: (c.tools || []).join(', '), 'Owner (website)': c.owner ? c.owner + (c.role ? ' (' + c.role + ')' : '') : '', 'Owner source': c.owner ? c.src : (c.error || ''), 'Lead tag': tag };
    out.push({ id: todo[i].id, clinic: todo[i].clinic, tag: tag, ads: row['Ad tracking'], agency: row.Agency, tools: row.Tools, owner: row['Owner (website)'] });
    if (!dry) {   // find the row again right before writing (reps may have moved things)
      var ids = sh.getRange(2, col('Lead ID') + 1, sh.getLastRow() - 1, 1).getValues(), at = -1;
      for (var j = 0; j < ids.length; j++) if (String(ids[j][0]).trim() === todo[i].id) { at = j + 2; break; }
      if (at > 1) LC_COLS.forEach(function (k) { sh.getRange(at, col(k) + 1).setValue(row[k]); });
    }
    done.push(todo[i].id);
  }
  return { ok: true, checked: done.length, left: todo.length - done.length, results: out };
}
function leadCheck() { var lk = LockService.getScriptLock(); if (!lk.tryLock(1000)) return; try { var r = leadCheckRun_(25, false); PropertiesService.getScriptProperties().setProperty('LEADCHECK_LAST', JSON.stringify({ at: new Date(), checked: r.checked, left: r.left })); } finally { lk.releaseLock(); } }
function leadCheckDry() { var r = leadCheckRun_(8, true); var txt = JSON.stringify(r, null, 1); Logger.log(txt); PropertiesService.getScriptProperties().setProperty('LEADCHECK_DRY', txt.slice(0, 8000)); return r; }
function installLeadCheck() { removeLeadCheck(); ScriptApp.newTrigger('leadCheck').timeBased().everyMinutes(15).create(); Logger.log('lead check timer on (every 15 min)'); }
function removeLeadCheck() { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'leadCheck') ScriptApp.deleteTrigger(t); }); }
