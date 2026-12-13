import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createBootStageTracker, BOOT_STAGE_ICONS } from '../public/boot-stages.mjs';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('public/app.js');
const html=read('public/index.html');
const css=read('public/style.css');

test('18.5.0d provides exactly six stage icons and a refresh.png in the icon pack',()=>{
 const expected={
   'Songs, artists and playlists':'singer.gif',Songs:'songs.gif',Playlists:'playlist.gif',Site:'internet.gif',Reactions:'reactions.gif','Network peers':'global-connection.gif'
 };
 assert.equal(Object.keys(BOOT_STAGE_ICONS).length,6);
 for(const [label,file] of Object.entries(expected)){
  assert.equal(BOOT_STAGE_ICONS[label].split('?')[0],'/nav-icons/'+file);
  const bytes=readFileSync(new URL('../public/nav-icons/'+file,import.meta.url));
  assert.equal(bytes.subarray(0,3).toString(),'GIF');
  assert.ok(bytes.length>100);
 }
 const png=readFileSync(new URL('../public/nav-icons/refresh.png',import.meta.url));
 assert.equal(png.subarray(1,4).toString(),'PNG');
});

test('18.5.0d async stages use first unfinished request rather than completion order',()=>{
 const transitions=[];
 const tracker=createBootStageTracker(['Songs','Playlists','Site','Reactions'],(label,done,total)=>transitions.push([label,done,total]));
 assert.equal(tracker.current,'Songs');
 tracker.complete('Reactions'); // early finish must not falsely display Reactions
 assert.equal(tracker.current,'Songs');
 tracker.complete('Site');
 assert.equal(tracker.current,'Songs');
 tracker.complete('Songs');
 assert.equal(tracker.current,'Playlists');
 tracker.complete('Playlists');
 assert.equal(tracker.current,null);
 tracker.complete('Playlists'); // duplicate event must not transition twice
 assert.deepEqual(transitions,[
  ['Songs',1,4],['Songs',2,4],['Playlists',3,4],['Songs, artists and playlists',4,4]
 ]);
});

test('18.5.0d boot has one bar, stage GIF, and no redundant ring or percentage ticks',()=>{
 assert.match(html,/id="bootIcon"[^>]*src="\/nav-icons\/singer\.gif"/);
 assert.match(html,/id="bootFill"/);
 assert.match(html,/id="bootWhat"/);
 assert.doesNotMatch(html,/boot-ring|bootTicks|bootPct/);
 assert.doesNotMatch(app,/BOOT_N|bootTicks|bootPct/);
 assert.match(app,/createBootStageTracker\(/);
 assert.match(app,/bootStages\.complete\(label\)/);
 assert.match(css,/\.boot-icon-wrap\{/);
 assert.doesNotMatch(css,/wasp-boot-network-spin|\.boot-icon\.is-network/);
 assert.doesNotMatch(app,/classList\.toggle\('is-network'/);
 assert.match(BOOT_STAGE_ICONS['Network peers'],/global-connection\.gif\?rev=/);
});

test('18.5.0d refresh image preserves live-only manual refresh behavior',()=>{
 assert.match(app,/data-refresh-live[^>]*><img class="live-refresh-icon" src="\/nav-icons\/refresh\.png"/);
 assert.match(css,/\.live-refresh\[aria-busy="true"\] \.live-refresh-icon\{animation:wasp-live-refresh-spin/);
 // The refresh.png artwork itself is the whole 28px control: no surrounding circle.
 assert.match(css,/\.live-refresh\{[^}]*width:28px;height:28px;[^}]*border:0;border-radius:0;background:none/);
 assert.match(css,/\.live-refresh-icon\{width:28px;height:28px;/);
 assert.doesNotMatch(css,/\.live-refresh:hover:not\(:disabled\)\{border-color:/);
 assert.match(app,/button class="live-refresh"[^>]*data-refresh-live[^>]*aria-label="Refresh currently streaming"/);

 assert.match(app,/async function refreshActiveStreams/);
 assert.match(app,/async function refreshRecentListens/);
});

test('18.5.0d version and Portainer stack identity stay consistent',()=>{
 assert.equal(JSON.parse(read('package.json')).version,'18.9.0');
 assert.match(read('src/index.js'),/const BUILD_VERSION = "18\.9\.0"/);
 assert.match(read('public/index.html'),/WASP v18\.9\.0 — Progressive Startup & HIVE Loading Optimization/);
 const compose=read('docker-compose.yml');
 assert.match(compose,/container_name: wasp-v16-staging/);
 assert.match(compose,/  wasp-v16:/);
 assert.match(compose,/MUSIC2_FOLDER/);
 assert.match(compose,/wasp-v16-local-state/);
});
