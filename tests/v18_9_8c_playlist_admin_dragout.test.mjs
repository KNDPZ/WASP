import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {playlistDragOutside} from '../public/playlist-rail.mjs';
const f=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const js=f('public/app.js'),css=f('public/style.css'),server=f('src/index.js'),html=f('public/index.html');
const pkg=JSON.parse(f('package.json'));
test('release is cumulatively based on 18.9.8b and has synced asset versions',()=>{
 assert.equal(pkg.waspVersion,'18.10.0b');assert.match(js,/playlist-rail\.mjs\?v=18\.10\.0b/);assert.match(html,/WASP v18\.10\.0b/);
});
test('authenticated administrator uses isolated playlist namespace; unauthenticated session still blocked',()=>{
 assert.match(js,/function canManagePlaylists\(\) \{ return Boolean\(currentAccount\?\.authenticated && \(currentAccount\.role === "user" \|\| currentAccount\.role === "admin"\)\); \}/);
 assert.match(js,/function requireUserForPlaylist\(\) \{\s+if \(canManagePlaylists\(\)\) return false/);
 assert.match(server,/originalAuth\?\.role==='admin' && adminPlaylistPath/);
 assert.match(server,/user_id:'__wasp_admin__',wasp_admin:true/);
 assert.match(js,/playlistRailState\.serverPlaylists/);
 assert.match(js,/data-rail-server=/);
 assert.match(js,/fetch\('\/api\/playlists'/);
});
test('private and public playlist song rows share aligned responsive layout',()=>{
 assert.match(js,/class="playlist-track-list playlist-consistent-table"/);
 assert.match(js,/class="playlist-consistent-table playlist-public-tracks"/);
 assert.match(css,/\.playlist-consistent-table \.owned-track-line\{display:grid;grid-template-columns:40px minmax\(0,1fr\)/);
 assert.match(css,/\.playlist-consistent-table \.track-row-wrap\{min-width:0;flex:1 1 auto;width:100%/);
 assert.match(css,/@media\(max-width:1000px\)\{\.playlist-consistent-table/);
});
test('drag outside helper enforces deliberate distance threshold in every direction',()=>{
 const r={left:100,right:350,top:50,bottom:400};
 for(const [x,y] of [[110,100],[35,100],[420,100],[110,-10],[110,450]])assert.equal(playlistDragOutside(r,x,y),false);
 for(const [x,y] of [[20,100],[440,100],[110,480]])assert.equal(playlistDragOutside(r,x,y),true);
 assert.equal(playlistDragOutside(r,0,0),false);
});
test('track drag-out removes only membership and does not require confirmation',()=>{
 assert.match(js,/drag\.kind==='playlist'\?\x27playlistRailItems\x27:\x27playlistRailSongs\x27/);
 assert.match(js,/if\(drag\.kind==='playlist'\)void playlistRailRemovePlaylist\(drag\.id\);/);
 assert.match(js,/else void playlistRailRemoveSong\(drag\.id\);/);
 assert.match(js,/playlistRailEl\.addEventListener\('dragend'/);
 assert.match(js,/playlistTracksEl\.addEventListener\('dragend'/);
 assert.match(server,/DELETE FROM user_playlist_tracks WHERE playlist_id=\? AND track_id=\?/);
});
test('drag-out playlist deletion is confirm-first and delete mode has heartbeat',()=>{
 assert.match(js,/if\(!confirm\(`Delete playlist/);
 assert.match(css,/@keyframes playlist-delete-heartbeat/);
 assert.match(css,/\.playlist-rail-action\.is-delete\[aria-pressed="true"\]\{animation:/);
 assert.match(css,/\.rail-remove-ready/);
});
test('dropping track or album onto Create Playlist saves atomically with songs',()=>{
 assert.match(js,/playlistRailCreateBtn\.addEventListener\('drop'/);
 assert.match(js,/void playlistRailCreate\(payload\)/);
 assert.match(js,/await postJSON\('\/api\/user\/playlists\/copy',\{name,tracks:refs\}\)/);
 assert.match(server,/DB\.batch\(\[\s*DB\.prepare\("INSERT INTO user_playlists/);
});
test('gallery arrows use symmetric centered SVG chevrons',()=>{
 assert.match(js,/data-bioscrapper-prev aria-label="Previous image"><span aria-hidden="true"><svg viewBox="0 0 24 24"/);
 assert.match(js,/data-bioscrapper-next aria-label="Next image"><span aria-hidden="true"><svg viewBox="0 0 24 24"/);
 assert.match(css,/\.bioscrapper-gallery-arrow span svg\{display:block;width:21px;height:21px/);
});
