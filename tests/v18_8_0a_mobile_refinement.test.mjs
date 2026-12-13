import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const js=read('public/app.js'), css=read('public/style.css'), html=read('public/index.html');
const telCss=read('public/telemetry.css');

test('v18.8.0c renders Home only before Recently added on mobile, not desktop',()=>{
  assert.match(js,/mobileNavMedia\.matches\?\[\['home','Home'\],\.\.\.Object\.entries\(TABS\)\]:Object\.entries\(TABS\)/);
  assert.match(js,/home:'\/nav-icons\/home\.webp'/);
  assert.ok(statSync(new URL('../public/nav-icons/home.webp',import.meta.url)).size>1000);
});
test('guest navigation hides owned playlists and account settings on mobile and desktop',()=>{
  assert.match(js,/entries\.filter\(\(\[k\]\) => !\["user","settings"\]\.includes\(k\) \|\| currentAccount\?\.authenticated\)/);
  assert.doesNotMatch(js,/currentAccount\?\.authenticated \|\| mobileNavMedia\.matches/);
  assert.match(js,/if\(beforeAuth!==Boolean\(currentAccount\?\.authenticated\)\)/);
});
test('recent, listened, streaming and all ranking tiles use three mobile columns',()=>{
  assert.match(css,/#list \.grid\.s,#list \.grid:not\(\.artist-hero-lineup\)/);
  assert.match(css,/#list #recentListeningMount>\.grid/);
  assert.match(css,/#list \.live-preview-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)!important/);
  assert.match(telCss,/@media\(max-width:760px\)\{\s*\.browse-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
});
test('listened mobile preview shows three songs, not two songs plus overflow tile',()=>{
  assert.match(js,/const cols=mobile\?3:/);
  assert.match(js,/const display=mobile\?songs\.slice\(0,3\)/);
  assert.match(js,/mobile\?'':overflow/);
  assert.match(js,/View all currently streaming/);
});
test('mobile lyrics and queue are full-height exclusive and toggle in one tap',()=>{
  assert.match(html,/id="uqx"[^>]*aria-label="Close up next"/);
  assert.match(js,/lyMode = mobileNavMedia\.matches \? \(was === 'closed' \? 'full' : 'closed'\)/);
  assert.match(js,/if\(upOpen && \(mobileNavMedia\.matches \|\| lyMode === 'side'\)\)lyMode='closed'/);
  assert.match(css,/#upnext,#lyrics,#lyrics\.full,body\.up-open #lyrics\.full/);
  assert.match(css,/bottom:var\(--ph,155px\)/);
});
test('mobile vertical volume opens on speaker icon; desktop still toggles mute',()=>{
  assert.match(html,/id="mobileVolumePopover"/);
  assert.match(js,/if\(mobileNavMedia\.matches\)\{setMobileVolumeOpen/);
  assert.match(js,/audio\.muted=!audio\.muted;paintVol\(\)/);
  assert.match(css,/\.player\.mobile-volume-open \.vol input#vol/);
  assert.match(css,/writing-mode:vertical-lr;direction:rtl/);
});
test('mobile title is unobstructed and reactions open using the right-side arrow handle',()=>{
  assert.match(html,/id="mobileReactionHandle"[^>]+aria-controls="playerReactions"/);
  assert.match(html,/id="playerReactions"/);
  assert.match(css,/\.player \.p-left \.reacts\{display:none\}/);
  assert.match(css,/#player\.mobile-reactions-open #playerReactions/);
  assert.match(css,/#player \.mobile-player-toggle svg,#player \.mobile-reaction-handle svg/);
  assert.match(js,/reactionHandle\.addEventListener\('touchstart'/);
  assert.match(js,/reactionHandle\.addEventListener\('touchend'/);
  assert.match(js,/requestAnimationFrame\(updatePlayingTitleScroll\)/);
  assert.match(js,/text\.classList\.add\('player-title-moving'\)/);
});
test('release and deployment identity changed only in version',()=>{
  assert.equal(JSON.parse(read('package.json')).version,'18.9.0');
  assert.match(read('src/index.js'),/const BUILD_VERSION = "18\.9\.0"/);
  assert.match(read('src/index.js'),/const BUILD_LABEL = "Progressive Startup & HIVE Loading Optimization"/);
  assert.match(html,/WASP v18\.9\.0 — Progressive Startup & HIVE Loading Optimization/);
  assert.match(read('docker-compose.yml'),/container_name: wasp-v16-staging/);
  assert.match(read('docker-compose.yml'),/  wasp-v16:/);
});
