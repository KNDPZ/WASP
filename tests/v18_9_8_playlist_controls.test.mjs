import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const page=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
const server=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));

test('release is directly based on 18.9.7d but includes 7e reorder and animation functionality',()=>{
 assert.equal(pkg.waspVersion,'18.10.0a');
 assert.match(app,/function playlistRailMovePlaylist/);
 assert.match(app,/function playlistRailMoveTrack/);
 assert.match(app,/function playlistPanelVisibility/);
 assert.match(server,/\/api\/user\/playlists\/order/);
});
test('playlist rail replaces Import button with Settings, Delete and Close icons',()=>{
 for(const id of ['playlistRailHubSettings','playlistRailDelete','playlistRailClose','playlistRailCreate','playlistRailSettings','playlistTrackDelete','playlistTrackClose'])assert.ok(page.includes(`id="${id}"`),id);
 assert.ok(!page.includes('id="playlistRailImport"'));
 assert.ok(!page.includes('id="playlistRailImportDlg"'));
 assert.match(app,/\$\('#playlistRailHubSettings'\)\.onclick=playlistRailShowImport/);
 assert.match(app,/location\.hash='#user\/private'/);
});
test('main route shifts only for playlist rail, secondary song list floats independently',()=>{
 assert.match(css,/body\.playlist-rail-open \.app>\.main\{margin-left:248px\}/);
 assert.doesNotMatch(css,/body\.playlist-track-open \.app>\.main\{margin-left:/);
 assert.match(css,/\.my-playlist-tracks\{left:488px/);
 assert.match(css,/\.my-playlist-rail,\.my-playlist-tracks\{position:fixed/);
 assert.match(css,/@media\(max-width:760px\)\{\.playlist-rail-action/);
});
test('song-removal API takes JSON track IDs, checks ownership and only deletes membership',()=>{
 const match=server.match(/\/\/ Remove a single playlist membership[\s\S]*?if \(\(x = path\.match\([\s\S]*?&& m === "DELETE"\) \{([\s\S]*?)\n    \}/);
 assert.ok(match, 'song removal route missing');
 const b=match[1];
 for(const p of ['auth.user_id','track_id','DELETE FROM user_playlist_tracks','playlist_id=? AND track_id=?'])assert.ok(b.includes(p),p);
 assert.doesNotMatch(b,/DELETE FROM tracks|DELETE FROM peer_track_refs|env\.MUSIC\.delete/);
 assert.match(app,/method:'DELETE',headers:\{'content-type':'application\/json'\},body:JSON\.stringify\(\{track_id:id\}\)/);
});
test('playlist delete mode is a toggle and requires user confirmation',()=>{
 assert.match(app,/playlistRailState\.deletePlaylists=!playlistRailState\.deletePlaylists/);
 assert.match(app,/confirm\(`Delete playlist/);
 assert.match(app,/method:'DELETE'/);
 assert.match(app,/data-rail-delete-playlist/);
 assert.match(css,/\.playlist-delete-mode \.playlist-rail-entry:hover/); // alternative below replaces invalid selector
});
test('song delete mode toggles and overlays trash on hovered song art',()=>{
 assert.match(app,/playlistRailState\.deleteTracks=!playlistRailState\.deleteTracks/);
 assert.match(app,/if\(playlistRailState\.deleteTracks\)\{void playlistRailRemoveSong/);
 assert.match(app,/playlist-rail-song-action/);
 assert.match(css,/\.my-playlist-tracks\.playlist-delete-mode \.playlist-rail-song-action/);
 assert.match(css,/\.playlist-rail-track:hover \.playlist-rail-song-action/);
});
test('album and track drops do not automatically open song list',()=>{
 const block=app.slice(app.indexOf("playlistRailEl.addEventListener('drop',async e=>"), app.indexOf('// Keep the rail in sync after account changes'));
 assert.match(block,/await addToPlaylist\(p.id,ids\);await playlistRailRefresh\(\);popup/);
 assert.match(block,/await playlistRailRefresh\(\);popup\('Album added'/);
 assert.doesNotMatch(block,/await playlistRailShowTracks\(/);
});
test('playlist audio IDs remain unchanged by playlist reorder and delete actions',()=>{
 assert.match(server,/UPDATE user_playlist_tracks SET added_at/);
 assert.match(server,/DELETE FROM user_playlist_tracks WHERE playlist_id=\? AND track_id=\?/);
 assert.match(app,/startQueue\(ids/);
 assert.match(app,/closePlaylistRailTracks\(\)/);
});
