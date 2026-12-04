import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL('../'+path, import.meta.url),'utf8');
const html=read('public/index.html');
const css=read('public/style.css');
const js=read('src/index.js');
const pkg=JSON.parse(read('package.json'));
const release='WASP v18.5.0c — Artist Identity, Listening & Playlist Navigation';

test('release marquee displays the current version and its release title',()=>{
  assert.equal(pkg.version,'18.5.0c');
  assert.match(js,/const BUILD_VERSION = "18\.5\.0c"/);
  assert.match(js,/const BUILD_LABEL = "Artist Identity, Listening & Playlist Navigation"/);
  assert.equal(html.split(release).length-1,4);
  assert.match(html,/id="sidebarRelease"[^>]*class="sidebar-release"/);
  assert.match(html,/role="note"\s+aria-label="Current WASP release: WASP v18\.5\.0c — Artist Identity, Listening & Playlist Navigation"/);
  assert.match(html,/<div class="sidebar-release-track" aria-hidden="true">/);
});

test('release appears above credits in the same bottom-anchored footer',()=>{
  const footer=html.indexOf('id="sidebarFooter"');
  const releasePos=html.indexOf('id="sidebarRelease"');
  const credits=html.indexOf('id="sidebarCredits"');
  assert.ok(footer>0 && footer<releasePos && releasePos<credits);
  assert.match(css,/\.sidebar-footer\{margin-top:auto;/);
  assert.match(css,/\.sidebar-footer \.sidebar-credits\{margin-top:0\}/);
  assert.match(css,/\.sidebar-release-item\{[^}]*white-space:nowrap/);
});

test('marquee is hidden in collapsed sidebar and respects reduced motion',()=>{
  assert.match(css,/body\.sidebar-collapsed #sidebarFooter\{display:none!important\}/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{[^}]*\.sidebar-release-track\{animation:none!important/s);
  assert.match(css,/\.sidebar-release:hover \.sidebar-release-track\{animation-play-state:paused\}/);
});

test('public cache-busting versions match the release',()=>{
  assert.match(html,/style\.css\?v=18\.5\.0c/);
  assert.match(html,/app\.js\?v=18\.5\.0c/);
  assert.match(read('public/app.js'),/search-index\.mjs\?v=18\.5\.0c/);
  assert.match(read('public/admin.html'),/admin\.js\?v=18\.5\.0c/);
  assert.match(read('public/telemetry.html'),/telemetry-view\.js\?v=18\.5\.0c/);
});
