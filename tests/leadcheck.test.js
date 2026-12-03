// Nuvora lead checks (portal-script/LeadCheck.gs) on made-up clinic pages. Run: node tests/leadcheck.test.js
const fs = require('fs'), path = require('path'), fails = [];
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const api = new Function(fs.readFileSync(path.join(__dirname, '..', 'portal-script', 'LeadCheck.gs'), 'utf8') + '\nreturn { lcAnalyse_, lcTag_, lcAbs_ };')();
const A = (html, url) => api.lcAnalyse_(html, url || 'https://glowexample.com');
let r = A(`<html><head><script>!function(f,b,e,v){}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','123');</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=AW-123456789"></script></head><body><h1>Glow Example Med Spa</h1>
<p>Dr. Sarah Lee, MD, founder of Glow Example, has 15 years of experience.</p><a href="/about-us">About</a>
<footer>© 2025 Glow Example | Website design by Bright Pixel Studio | Privacy</footer><script src="https://widget.podium.com/x.js"></script></body></html>`);
check(r.ads.join() === 'Meta Pixel,Google Ads', 'finds Meta Pixel + Google Ads (' + r.ads + ')');
check(r.agency === 'Bright Pixel Studio', 'finds the agency in the footer (' + r.agency + ')');
check(r.tools.indexOf('Podium') > -1, 'finds Podium');
check(r.owner === 'Dr. Sarah Lee' && r.role === 'founder', 'finds the founder (' + r.owner + ' / ' + r.role + ')');
check(r.about === 'https://glowexample.com/about-us', 'finds the about page link');
check(api.lcTag_(r) === 'Agency on it', 'agency -> Agency on it');
r = A(`<body><p>Our medical director, Jennifer Adams, NP-C, leads every treatment.</p><footer>Powered by WordPress</footer></body>`);
check(r.owner === 'Jennifer Adams' && r.role === 'medical director', 'role before the name (' + r.owner + ')');
check(r.agency === '', '"Powered by WordPress" is not an agency');
check(api.lcTag_(r) === 'Good target', 'no ads, no agency -> Good target');
r = A(`<body><script>fbq('init', '999')</script><p>Book with us today. Meet the team.</p><a href="https://glowexample.com/team">Team</a></body>`);
check(api.lcTag_(r) === 'Ads running' && !r.owner, 'ads only -> Ads running, no owner made up');
check(r.about === 'https://glowexample.com/team', 'full team link kept');
r = A(`<body><a href="https://www.etnainteractive.com">site by Etna</a></body>`);
check(r.agency === 'Etna Interactive', 'known med spa agency by its link');
r = A(`<body><h2>Meet Our Founder</h2><p>Skin Care is our passion.</p></body>`);
check(!r.owner, '"Meet Our Founder" heading alone gives no name');
r = A(`<body><p>Owner and lead injector: Maria Gonzalez, RN</p></body>`);
check(r.owner === 'Maria Gonzalez' && /owner/.test(r.role), 'owner with a job after it (' + r.owner + ')');
check(api.lcTag_({ error: 'site didn\'t load', ads: [], tools: [] }) === "Couldn't check", "site down -> Couldn't check");
check(api.lcAbs_('team.html', 'https://x.com/home') === 'https://x.com/team.html' && api.lcAbs_('//cdn.x.com/a', 'https://x.com') === 'https://cdn.x.com/a', 'relative links made full');
r = A(`<body><p>Built by a nurse injector and co-founder who cares.</p></body>`);
check(!r.owner, '"and co-founder" is not read as a name (' + r.owner + ')');
r = A(`<body><p>Kim Park is the founder and lead injector.</p></body>`);
check(r.owner === 'Kim Park' && r.role === 'founder', 'name "is the founder" (' + r.owner + ')');
process.exit(fails.length ? 1 : 0);
