/* Maystone portal – phone notifications (OneSignal web push). 2 Dec 2026.
 * One box (#push-box) does everything: the nudge, turning on/off, a test, and the iPhone "add to Home Screen" steps.
 * Each person gets a private random Push ID from the portal (action pushId); notifications are addressed to that ID.
 * Nothing here runs until someone is logged in. If the browser can't do push, the box just explains why. */
(function () {
  var APP = '2fad0e35-0a41-43c1-adbf-bc714abd54da';
  var OS = null, S = { started: false, ready: false, err: '', busy: false, full: false, msg: '' }, api = null, toast = null;
  function el() { return document.getElementById('push-box'); }
  function ios() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function standalone() { try { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } }
  function supported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function isOn() { try { return S.ready && OS.Notifications.permission && OS.User.PushSubscription.optedIn; } catch (e) { return false; } }
  function blocked() { try { return Notification.permission === 'denied'; } catch (e) { return false; } }
  function skipped() { try { return localStorage.getItem('maystone.pushskip') === '1'; } catch (e) { return false; } }
  function draw() {
    var b = el(); if (!b) return;
    var on = isOn(), h = '';
    if (!S.full && (on || skipped() || !S.started)) { b.hidden = true; return; }
    if (!supported()) {
      if (ios() && !standalone()) h = '<div><b>🔔 Phone notifications on iPhone</b><p>1. Tap the <b>Share</b> button in Safari. 2. Tap <b>Add to Home Screen</b>. 3. Open Maystone from your home screen and come back here to turn them on.</p></div>';
      else if (S.full) h = '<div><b>🔔 Phone notifications</b><p>This browser can\'t do notifications. Try Chrome on Android, or Safari on iPhone (added to your Home Screen).</p></div>';
      else { b.hidden = true; return; }
    } else if (S.err && S.full) h = '<div><b>🔔 Phone notifications</b><p>Couldn\'t set them up just now (' + String(S.err).replace(/[<>&]/g, '').slice(0, 80) + '). Refresh and try again.</p></div>';
    else if (!S.ready) { if (!S.full) { b.hidden = true; return; } h = '<div><b>🔔 Phone notifications</b><p>Getting ready…</p></div>'; }
    else if (on) h = '<div><b>🔔 Notifications are on for this device</b><p>You\'ll get a ping when a customer opens their preview, and for missed call-backs.</p></div><div class="push-acts"><button class="btn out sm" type="button" data-push="test">Send me a test</button><button class="btn out sm" type="button" data-push="off">Turn off</button></div>';
    else if (blocked()) h = '<div><b>🔔 Notifications are blocked</b><p>Your browser has them blocked for maystone.uk. Allow notifications for this site in your browser settings, then refresh.</p></div>';
    else h = '<div><b>🔔 Get a ping on your phone</b><p>Know the second a customer opens their preview, so you can ring while it\'s on their screen. You can turn it off any time.</p></div><div class="push-acts"><button class="btn acc sm" type="button" data-push="on">Turn on</button>' + (S.full ? '' : '<button class="btn out sm" type="button" data-push="skip">Not now</button>') + '</div>';
    if (S.msg) h += '<p class="push-msg">' + S.msg + '</p>';
    if (S.full) h += '<button class="btn out sm" type="button" data-push="close" aria-label="Close">Close</button>';
    b.innerHTML = h; b.hidden = false;
  }
  function act(what) {
    if (S.busy) return;
    if (what === 'skip') { try { localStorage.setItem('maystone.pushskip', '1'); } catch (e) {} S.full = false; draw(); return; }
    if (what === 'close') { S.full = false; S.msg = ''; draw(); return; }
    if (!S.ready) return;
    S.busy = true; S.msg = '';
    var done = function (m) { S.busy = false; S.msg = m || ''; draw(); };
    if (what === 'on') Promise.resolve(OS.Notifications.requestPermission()).then(function () { return OS.User.PushSubscription.optIn(); }).then(function () { S.full = true; done(isOn() ? 'All set. Tap "Send me a test" to check it.' : ''); }, function (e) { done('That didn\'t work: ' + String(e && e.message || e).slice(0, 80)); });
    else if (what === 'off') Promise.resolve(OS.User.PushSubscription.optOut()).then(function () { done('Turned off on this device.'); }, function () { done(''); });
    else if (what === 'test') api('pushTest', {}).then(function (r) { done(r && r.ok ? 'Sent. It should land in a few seconds.' : (r && r.error) || 'Couldn\'t send the test.'); });
    else S.busy = false;
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-push]'); if (b && el() && el().contains(b)) act(b.dataset.push); });
  window.MSPush = {
    /** Call once someone is logged in. apiFn(action, data) -> Promise. */
    start: function (apiFn) {
      api = apiFn; if (S.started) { draw(); return; } S.started = true;
      if (!supported()) { draw(); return; }
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(function (OneSignal) {
        return OneSignal.init({ appId: APP, serviceWorkerPath: 'push/onesignal/OneSignalSDKWorker.js', serviceWorkerParam: { scope: '/push/onesignal/' }, autoResubscribe: true })
          .then(function () { OS = OneSignal; return api('pushId', {}); })
          .then(function (r) { return r && r.ok ? r : new Promise(function (go) { setTimeout(function () { go(api('pushId', {})); }, 4000); }); })
          .then(function (r) { if (!r || !r.ok || !r.id) throw new Error((r && r.error) || 'no id'); return OS.login(r.id); })
          .then(function () { S.ready = true; try { OS.User.PushSubscription.addEventListener('change', draw); } catch (e) {} draw(); })
          .catch(function (e) { S.err = String(e && e.message || e); draw(); });
      });
      var s = document.createElement('script'); s.src = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js'; s.defer = true; s.onerror = function () { S.err = 'could not load'; draw(); }; document.head.appendChild(s);
      draw();
    },
    /** Settings button: show the full box whatever the state. */
    open: function () { S.full = true; S.msg = ''; draw(); var b = el(); if (b) try { b.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} },
    state: function () { return { on: isOn(), ready: S.ready, supported: supported() }; }
  };
})();
