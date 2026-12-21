import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {playlistRailOrder,moveRailItem,playlistIsUnfinished} from '../public/playlist-rail.mjs';
import {validateExactOrder,playlistRanks} from '../src/playlist-reorder.mjs';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
const server=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');

test('reordering preserves exact IDs, rejects missing, duplicate and foreign refs',()=>{
  assert.equal(validateExactOrder(['a','b','c'],['c','a','b']),true);
  assert.equal(validateExactOrder(['a','b','c'],['a','b','b']),false);
  assert.equal(validateExactOrder(['a','b','c'],['a','b']),false);
  assert.equal(validateExactOrder(['a','b','c'],['a','b','other']),false);
  assert.equal(validateExactOrder(['a'],['a',1]),false);
  assert.equal(validateExactOrder([],[]),true);
  assert.equal(validateExactOrder(['a','b'],['a','b'],1),false);
});
test('saved playlist order persists and unfinished imports remain last',()=>{
  const original=[{id:'one',created_at:3},{id:'two',created_at:2},{id:'three',created_at:1}];
  const ranked=playlistRanks(original,['three','one','two']);
  assert.deepEqual(playlistRailOrder(ranked).map(p=>p.id),['three','one','two']);
  const imports=new Map([['three',{state:'draft',missing:3}]]);
  assert.equal(playlistIsUnfinished(ranked[2],imports),true);
  assert.deepEqual(playlistRailOrder(ranked,imports).map(p=>p.id),['one','two','three']);
  assert.equal(playlistRanks([{id:'new'},...original],['three','one','two'])[0].rail_order,-1);
});
test('moving entries up/down does not remove or duplicate records',()=>{
  assert.deepEqual(moveRailItem(['a','b','c','d'],'d','b'),['a','d','b','c']);
  assert.deepEqual(moveRailItem(['a','b','c','d'],'a','c',true),['b','c','a','d']);
  assert.deepEqual(moveRailItem(['a','b'],'x','b'),['a','b']);
});
test('owner-scoped API persists rail order and reorders songs without deleting rows',()=>{
  assert.match(server,/path === "\/api\/user\/playlists\/order" && m === "PUT"/);
  assert.match(server,/user_playlist_order_.*auth\.user_id/);
  assert.match(server,/validateExactOrder\(existing,b\.order/);
  const songRoute=server.match(/if \(\(x=path\.match\(\/\^.*?tracks.*?order\$\/\)\) && m === "PUT"\) \{([\s\S]*?)\n    \}/);
  assert.ok(songRoute,'missing PUT song reorder route');
  assert.match(songRoute[1],/user_id=\?/);
  assert.match(songRoute[1],/validateExactOrder\(current,b\.order/);
  assert.match(songRoute[1],/UPDATE user_playlist_tracks SET added_at/);
  assert.doesNotMatch(songRoute[1],/DELETE FROM|INSERT INTO/);
});
test('import link navigates to existing private recreation page without showing a popup',()=>{
  const block=app.match(/function playlistRailShowImport\(\)\{([\s\S]*?)\n\}/);
  assert.ok(block);
  assert.match(block[1],/location\.hash='#user\/private'/);
  assert.doesNotMatch(block[1],/showModal\(/);
});
test('play overlay stacks above artwork and panels animate in both directions',()=>{
  assert.match(css,/\.playlist-rail-cover>\.playlist-rail-play\{z-index:5\}/);
  assert.match(css,/\.my-playlist-rail\.rail-visible,\.my-playlist-tracks\.rail-visible/);
  assert.match(css,/transform:translateX\(-30px\)/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(app,/function playlistPanelVisibility\(panel,open\)/);
});
test('outside click closes song list first, and only then playlist rail',()=>{
  assert.match(app,/if\(playlistRailState\.tracksOpen\)closePlaylistRailTracks\(\);else closePlaylistRail\(\);/);
  assert.match(app,/playlistClickWasWithin\(e,playlistRailEl,playlistTracksEl\)/);
  assert.match(app,/e\.composedPath\(\)/);
});
test('drag-to-reorder supports keyboard movement and preserves track add-to-playlist drops',()=>{
  assert.match(app,/application\/x-wasp-rail-order/);
  assert.match(app,/application\/x-wasp-rail-track/);
  assert.match(app,/e\.dataTransfer\.dropEffect='move'/);
  assert.match(app,/e\.key==='ArrowUp'/);
  assert.match(app,/playlistRailMovePlaylist\(/);
  assert.match(app,/playlistRailMoveTrack\(/);
  assert.match(app,/application\/x-wasp-playlist/);
});
