import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {playlistRailOrder,playlistRailStatus,playlistDropTrackIds,playlistIsUnfinished} from '../public/playlist-rail.mjs';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const page=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const style=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
const server=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
test('all public/private playlists appear before unfinished imports without filtering them out',()=>{
  const imports=new Map([['draft',{state:'draft',matched:28,total:51,missing:23}]]);
  const playlists=[{id:'draft',name:'unfinished',created_at:300,is_public:0},{id:'public',name:'pub',created_at:200,is_public:1},{id:'private',name:'priv',created_at:100,is_public:0}];
  assert.deepEqual(playlistRailOrder(playlists,imports).map(p=>p.id),['public','private','draft']);
  assert.equal(playlistRailStatus(playlists[0],imports).kind,'unfinished');
  assert.equal(playlistRailStatus(playlists[1],imports).label,'Public');
  assert.equal(playlistRailStatus(playlists[2],imports).label,'Private');
  assert.equal(playlistIsUnfinished(playlists[0],imports),true);
});
test('an intentionally finalized incomplete import is not mistakenly placed below unfinished',()=>{
  assert.equal(playlistIsUnfinished({id:'p'},new Map([['p',{state:'complete',completed_partial:true}]])),false);
});
test('drop refs are distinct and preserve track order, regardless of local/peer reference shape',()=>{
  assert.deepEqual(playlistDropTrackIds(['abc',{ref:'peer:xxx'},{track_id:'b'},'abc',{id:'c'},null]),['abc','peer:xxx','b','c']);
});
test('playlist drawer and secondary track panel exist without reparenting the persistent audio element',()=>{
  for(const id of ['myPlaylistRail','myPlaylistTracks','playlistRailHubSettings','playlistRailAlbumDlg','playlistRailSettings'])assert.ok(page.includes(`id="${id}"`),id);
  assert.ok(page.includes('id="audio"'));
  assert.match(app,/const playlistRailEl=\$\('#myPlaylistRail'\)/);
  assert.match(app,/location\.hash='#userplaylist\/'/);
});
test('import, create, album confirm, track +, and direct drag/drop reuse existing authenticated playlist APIs',()=>{
  for(const fragment of ["/api/user/playlists'","/api/user/spotify-import'","/tracks/batch","'application/x-wasp-playlist'","data-add-track",'playlistRailAlbumDlg'])assert.ok(app.includes(fragment),fragment);
  assert.match(server,/path === "\/api\/user\/playlists" && m === "POST"/);
  assert.match(server,/spotify-import/);
});
test('visibility belongs to each playlist settings, never to the rail quick-create control',()=>{
  assert.match(app,/postJSON\('\/api\/user\/playlists',\{name,is_public:false\}\)/);
  assert.match(app,/id="editPlaylistPublic"/);
  assert.match(app,/playlistRailStatus\(p,playlistRailState\.imports\)/);
});
test('rail has fixed layout, drop feedback, accessible statuses and responsive mobile handling',()=>{
  for(const part of ['.playlist-rail-entry.rail-drop-over','.playlist-rail-status.public','.playlist-rail-status.unfinished','@media(max-width:760px)'])assert.ok(style.includes(part),part);
  assert.match(app,/entry\.classList\.add\('rail-drop-over'\)/);
  assert.match(app,/function playlistRailShowTracks\(/);
  assert.match(app,/function playlistRailPlay\(/);
});
