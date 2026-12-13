import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('public/index.html'),js=read('public/app.js'),css=read('public/style.css');

test('v18.8.0c: mobile primary player has six control slots; art/title/artist and volume share top row',()=>{
  assert.match(css,/\/\* WASP v18\.8\.0c — mobile music-player controls only/);
  assert.match(css,/@media\(max-width:760px\)\{[\s\S]*?#player\.player\{[\s\S]*?grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
  for(const [selector,column] of [['#prev',2],['#pp',3],['#next',4],['#lybtn',5],['#qbtn',6]]){
    assert.ok(css.includes(`${selector}{grid-column:${column};grid-row:2`),selector);
  }
  assert.match(css,/#player \.p-mid \.ctl \.shufwrap\{grid-column:1;grid-row:2/);
  assert.match(css,/#player \.p-right \.vol\{grid-column:6;grid-row:1/);
  assert.match(css,/#player \.p-left\{grid-area:auto;grid-row:1;grid-column:1\/6/);
  assert.match(css,/#player \.p-left #pt\{font-size:[^;]+;font-weight:850/);
  assert.match(html,/id="pa" href="#artists" title="Open contributing artists"/);
  assert.match(js,/text\.classList\.add\('player-title-moving'\)/);
});

test('v18.8.0c: repeat and playlist action use original nodes, mobile reparent, desktop restoration',()=>{
  assert.match(js,/function arrangePlayerExtras\(\)/);
  assert.match(js,/if\(mobileNavMedia\.matches\)\{\s*\$\('#player'\)\.append\(playerExtras\);\s*playerExtras\.append\(\$\('#rep'\),\$\('#playlistAdd'\)\)/);
  for(const position of ['desktopReactionAnchor','desktopRepeatAnchor','desktopPlaylistAnchor'])assert.match(js,new RegExp(`${position}\\.after\\(`));
  assert.match(js,/mobileNavMedia\.addEventListener\?\.\('change',arrangePlayerExtras\)/);
  assert.match(js,/\$\("#rep"\)\.addEventListener\("click"/);
  assert.match(js,/\$\("#playlistAdd"\)\.addEventListener\("click"/);
});

test('v18.8.0c: mobile right-arrow tray only opens reaction/rating/repeat/add controls',()=>{
  assert.match(html,/id="mobileReactionHandle"[^>]*aria-expanded="false"/);
  assert.match(css,/#player\.mobile-reactions-open #playerReactions\{display:flex;position:absolute/);
  assert.match(css,/#player #playerReactions #bl,#player #playerReactions #bd\{display:none\}/);
  assert.match(css,/#player #playerReactions #rep,#player #playerReactions #playlistAdd/);
  assert.match(js,/reactionHandle\.addEventListener\('touchend'/);
});

test('v18.8.0c: lyrics and Up Next have no mobile close header, remain one-tap toggles',()=>{
  assert.match(css,/#upnext \.uph,#lyrics \.uph\{display:none!important\}/);
  assert.match(js,/lyMode = mobileNavMedia\.matches \? \(was === 'closed' \? 'full' : 'closed'\)/);
  assert.match(js,/upOpen = !upOpen/);
  assert.match(js,/if\(mobileNavMedia\.matches&&\(upOpen\|\|lyMode!=='closed'\)\)/);
  // Desktop still has its accessible close controls and three-step lyric mode.
  assert.match(html,/id="lyx" type="button" aria-label="Close lyrics"/);
  assert.match(js,/was === "closed" \? "side" : was === "side" \? "full" : "closed"/);
});

test('v18.8.0c: vertical volume popup and mute glyph keep their previous behavior',()=>{
  assert.match(css,/#player\.mobile-volume-open \.vol \.volume-slider-wrap/);
  assert.match(js,/if\(mobileNavMedia\.matches\)\{setMobileVolumeOpen/);
  assert.match(js,/"mute" : "vol"/);
  assert.match(js,/audio\.muted=!audio\.muted;paintVol\(\)/);
});

test('v18.8.0c release identity is consistent with unchanged Docker service and ports',()=>{
  assert.equal(JSON.parse(read('package.json')).version,'18.9.0');
  assert.match(read('src/index.js'),/const BUILD_VERSION = "18\.9\.0"/);
  assert.match(read('src/index.js'),/const BUILD_LABEL = "Progressive Startup & HIVE Loading Optimization"/);
  assert.match(html,/WASP v18\.9\.0 — Progressive Startup & HIVE Loading Optimization/);
  assert.match(read('docker-compose.yml'),/container_name: wasp-v16-staging/);
  assert.match(read('docker-compose.yml'),/  wasp-v16:/);
});
