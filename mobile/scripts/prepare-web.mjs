// Copies the built Pawsitive page into the Capacitor web root and adds the
// native-only bootstrap: absolute API origin, external-link handling and the
// Android back button. Run `python3 ../pupper/build.py` first when editing index.html.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mobile = path.resolve(here, '..');
const pupper = path.resolve(mobile, '..', 'pupper');
const www = path.join(mobile, 'www');
const API = process.env.PAWS_API_ORIGIN || 'https://pawsitive.christiand0797.workers.dev';

const src = path.join(pupper, 'app.html');
let html = fs.readFileSync(src, 'utf8');

if (html.length < 150000) throw new Error(`app.html looks wrong (${html.length} bytes). Run build.py.`);
if (!html.includes('<title>Pawsitive</title>')) throw new Error('app.html is not the Pawsitive page.');
if (!/https:\/\/[a-z0-9.-]+/i.test(API)) throw new Error(`PAWS_API_ORIGIN is not an https origin: ${API}`);

// The web build can use Web Push; the native shells cannot. Rewrite the copy
// that would otherwise promise phone notifications and remove controls that
// need a service worker. Keep this list explicit so a source edit cannot
// silently reintroduce a dead control.
const nativeCopy = [
  [
    'Repeating bills come back on their own. With reminders on, your phone tells you the day before.',
    'Repeating bills come back on their own, and upcoming ones appear here before they are due.',
  ],
  [
    'With notifications on (in Me), reminders and alarms pop up on your phone even when Pawsitive is closed. Tap 📲 to also copy one into your iPhone Calendar.',
    'Reminders and alarms appear inside Pawsitive. Tap 📲 to also copy one into your iPhone Calendar.',
  ],
  [
    'With notifications on, your phone reminds you at each dose time, even when Pawsitive is closed.',
    'Dose times and refill counts stay here; tap 📲 to add a daily alarm to your iPhone Calendar.',
  ],
  [
    'A last-call reminder goes out at 23:15 if anyone is still waiting.',
    'Anyone still waiting is highlighted here after 23:15.',
  ],
  [
    'Import contacts, or add a birthday by hand, and it shows up here with a reminder on the day.',
    'Import contacts, or add a birthday by hand, and it shows up here with a countdown.',
  ],
];
for (const [from, to] of nativeCopy) {
  if (!html.includes(from)) throw new Error(`Native copy source missing: ${from.slice(0, 60)}`);
  html = html.split(from).join(to);
}
const nativeRemove = [
  /<label class="mute" style="display:flex;gap:6px;align-items:center;margin-left:auto"><input type="checkbox" id="affPush"> morning push<\/label>/,
  /<label class="row" style="margin-top:12px"><span class="grow mute">Streak reminder at<\/span><select id="stkAt"[\s\S]*?<\/select><\/label>/,
];
for (const re of nativeRemove) {
  if (!re.test(html)) throw new Error('Native reminder control missing');
  html = html.replace(re, '');
}

// The Work tab's reminder switch feeds the web push scheduler, which the shells
// never start. Keep the input (renderWork reads it) but take the promise away.
// The Work tab's reminder switch feeds the web push scheduler, which the shells
// never start. Keep the input (renderWork reads it) but take the promise away.
const workRemind = /(<label class="row" style=")gap:8px;margin-top:10px("><input type="checkbox" id="wRemind")/;
if (!workRemind.test(html)) throw new Error('Work reminder control missing');
html = html.replace(workRemind, '$1display:none$2');

const boot = `<script>
(function () {
  var API = ${JSON.stringify(API)};
  window.__PAWS_API__ = API;
  window.__PAWS_NATIVE__ = true;
  window.__pawsExternal = function (url) {
    try {
      var P = (window.Capacitor && window.Capacitor.Plugins) || {};
      var m = /^([a-z][a-z0-9+.-]*):/i.exec(url || '');
      var scheme = m ? m[1].toLowerCase() : '';
      if (P.Browser && (scheme === 'http' || scheme === 'https')) { Promise.resolve(P.Browser.open({ url: url })).catch(function () {}); return; }
      if (P.AppLauncher && P.AppLauncher.openUrl) { Promise.resolve(P.AppLauncher.openUrl({ url: url })).catch(function () {}); return; }
    } catch (e) {}
    window.location.href = url;
  };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var m = /^([a-z][a-z0-9+.-]*):/i.exec(href);
    if (!m) return;
    var scheme = m[1].toLowerCase();
    if (scheme === 'http' || scheme === 'https') {
      try { if (new URL(href, location.href).origin === location.origin) return; } catch (err) { return; }
    } else if (scheme === 'javascript' || scheme === 'data' || scheme === 'blob') return;
    e.preventDefault();
    window.__pawsExternal(a.href);
  }, true);
  document.addEventListener('DOMContentLoaded', function () {
    var P = (window.Capacitor && window.Capacitor.Plugins) || {};
    if (P.StatusBar) {
      try {
        P.StatusBar.setBackgroundColor({ color: '#c9d8c5' });
        P.StatusBar.setStyle({ style: 'DARK' });
      } catch (e) {}
    }
    if (P.App) {
      P.App.addListener('backButton', function () {
        var view = document.querySelector('.view.on');
        if (view && view.id !== 'v-home' && typeof go === 'function') { go('home'); return; }
        if (P.App.minimizeApp) P.App.minimizeApp();
      });
    }
  });
})();
</script>`;

const marker = '<meta charset="utf-8">';
if (!html.includes(marker)) throw new Error('No charset marker to inject the native bootstrap after.');
const out = html.replace(marker, marker + '\n' + boot);

// Windows can hold the generated folder open (indexers, editors), so a failed
// clean is not fatal: every output below is a fixed name and is overwritten.
try {
  fs.rmSync(www, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
} catch {}
fs.mkdirSync(www, { recursive: true });
fs.writeFileSync(path.join(www, 'index.html'), out, 'utf8');

for (const [from, to] of [
  ['icon-180.png', 'apple-touch-icon.png'],
  ['icon-192.png', 'icon-192.png'],
  ['icon-512.png', 'icon-512.png'],
]) {
  fs.copyFileSync(path.join(pupper, from), path.join(www, to));
}

const manifest = {
  name: 'Pawsitive',
  short_name: 'Pawsitive',
  description: 'A puppy that helps you take care of you.',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#fff8f1',
  theme_color: '#8fd3f4',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
fs.writeFileSync(path.join(www, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2), 'utf8');

console.log(`prepared www/index.html (${out.length} bytes) for ${API}`);
