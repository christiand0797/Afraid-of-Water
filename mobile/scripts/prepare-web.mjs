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
const html = fs.readFileSync(src, 'utf8');

if (html.length < 150000) throw new Error(`app.html looks wrong (${html.length} bytes). Run build.py.`);
if (!html.includes('<title>Pawsitive</title>')) throw new Error('app.html is not the Pawsitive page.');
if (html.includes('__paws=')) throw new Error('app.html still contains the local test hook; rebuild without it.');
if (!/https:\/\/[a-z0-9.-]+/i.test(API)) throw new Error(`PAWS_API_ORIGIN is not an https origin: ${API}`);

const boot = `<script>
(function () {
  var API = ${JSON.stringify(API)};
  window.__PAWS_API__ = API;
  window.__PAWS_NATIVE__ = true;
  window.__pawsExternal = function (url) {
    try {
      var P = (window.Capacitor && window.Capacitor.Plugins) || {};
      if (P.Browser && /^https?:/i.test(url)) { P.Browser.open({ url: url }); return; }
    } catch (e) {}
    window.location.href = url;
  };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (!/^https?:/i.test(href)) return;
    try {
      if (new URL(href).origin !== location.origin) {
        e.preventDefault();
        window.__pawsExternal(a.href);
      }
    } catch (err) {}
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

fs.rmSync(www, { recursive: true, force: true });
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
