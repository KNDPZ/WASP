import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),css=read('public/style.css');

test('mobile-only arrow pair replaces the old two-line tray handle',()=>{
  assert.match(html,/id="mobilePlayerHandles"/);
  assert.match(html,/id="mobilePlayerToggle"[^>]*aria-label="Hide music player"/);
  assert.match(html,/id="mobileReactionHandle"[^>]*aria-label="Show song options"/);
  assert.match(html,/M12 3v16m-7-7 7 7 7-7/); // arrow down
  assert.match(html,/M12 21V5m-7 7 7-7 7 7/); // arrow up
  assert.doesNotMatch(html,/id="mobileReactionHandle"[^>]*<span><\/span><span><\/span>/);
});

test('idle state hides artist/art/volume; the reaction arrow appears only with a loaded track',()=>{
  assert.match(js,/function syncMobilePlayerTrackState\(\)/);
  assert.match(js,/const hasTrack=Boolean\(cur\(\) && !audio\.ended\)/);
  assert.match(js,/reactionHandle\.hidden=!hasTrack/);
  assert.match(css,/#player:not\(\.mobile-track-ready\) #mobileReactionHandle/);
  assert.match(css,/#player\.mobile-player-idle \.p-left,#player\.mobile-player-idle \.vol\{display:none!important\}/);
  assert.match(css,/#player\.mobile-player-idle:not\(\.mobile-player-collapsed\)\{grid-template-rows:54px auto\}/);
});

test('left toggle collapses player without pausing and remains available to restore it',()=>{
  assert.match(js,/function setMobilePlayerCollapsed\(collapsed\)/);
  assert.match(js,/mobilePlayer\.classList\.toggle\('mobile-player-collapsed',active\)/);
  assert.match(js,/active\?'Show music player':'Hide music player'/);
  assert.match(css,/#player\.player\.mobile-player-collapsed\{/);
  assert.match(css,/#player\.mobile-player-collapsed>\.p-mid/);
  assert.match(css,/#player\.mobile-player-collapsed \.mobile-player-handles/);
  assert.doesNotMatch(js.slice(js.indexOf('function setMobilePlayerCollapsed'),js.indexOf('mobilePlayerToggle.addEventListener')),/audio\.(?:pause|play)\(/);
});

test('reactions can open while collapsed but never without a selected track',()=>{
  assert.match(js,/Boolean\(open && mobileNavMedia\.matches && cur\(\) && !audio\.ended\)/);
  assert.match(css,/#player\.mobile-player-collapsed\.mobile-reactions-open #playerReactions\{display:flex;pointer-events:auto\}/);
  assert.match(js,/setMobileReactionsOpen\(false\)/);
  assert.match(js,/playerExtras\.append\(\$\('#rep'\),\$\('#playlistAdd'\)\)/);
});

test('desktop restores original controls and mobile-only rules are breakpoint scoped',()=>{
  assert.match(css,/\.mobile-player-handles,\.mobile-player-toggle\{display:none\}/);
  assert.match(css,/\/\* WASP v18\.8\.0c — Mobile-only dual-arrow player collapse \/ options controls/);
  assert.match(css,/@media\(max-width:760px\)\{/);
  assert.match(js,/if\(!mobileNavMedia\.matches\)setMobilePlayerCollapsed\(false\)/);
  assert.match(js,/desktopRepeatAnchor\.after\(\$\('#rep'\)\)/);
  assert.match(js,/desktopPlaylistAnchor\.after\(\$\('#playlistAdd'\)\)/);
});

test('WASP release metadata and existing Portainer identity are retained',()=>{
  assert.equal(JSON.parse(read('package.json')).version,'18.9.0');
  assert.match(read('src/index.js'),/const BUILD_VERSION = "18\.9\.0"/);
  assert.match(read('src/index.js'),/const BUILD_LABEL = "Progressive Startup & HIVE Loading Optimization"/);
  assert.match(html,/WASP v18\.9\.0 — Progressive Startup & HIVE Loading Optimization/);
  assert.match(read('docker-compose.yml'),/container_name: wasp-v16-staging/);
  assert.match(read('docker-compose.yml'),/  wasp-v16:/);
});
