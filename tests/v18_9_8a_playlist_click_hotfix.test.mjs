import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {playlistClickWasWithin} from '../public/playlist-rail.mjs';

const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const page=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));

test('detached clicked playlist card still belongs to the original rail click path',()=>{
 const rail={contains:()=>false}, tracks={contains:()=>false};
 const removedCard={parentNode:null,closest:()=>null};
 const click={target:removedCard,composedPath:()=>[removedCard,rail,{nodeName:'#document'}]};
 assert.equal(removedCard.closest('#myPlaylistRail'),null,'old outside-click check incorrectly closes songs');
 assert.equal(playlistClickWasWithin(click,rail,tracks),true,'new outside-click check must preserve original ancestry');
});
test('genuine outside click is still dismissed while clicks within either panel are ignored',()=>{
 const rail={contains:()=>false},tracks={contains:()=>false},outside={};
 const event=path=>({target:outside,composedPath:()=>path});
 assert.equal(playlistClickWasWithin(event([outside,rail]),rail,tracks),true);
 assert.equal(playlistClickWasWithin(event([outside,tracks]),rail,tracks),true);
 assert.equal(playlistClickWasWithin(event([outside]),rail,tracks),false);
});
test('falls back to contains when composedPath is not available',()=>{
 const child={},rail={contains:node=>node===child};
 assert.equal(playlistClickWasWithin({target:child},rail),true);
 assert.equal(playlistClickWasWithin({target:{}},rail),false);
});
test('outside-click handler uses original composed path rather than detached event.target',()=>{
 assert.match(app,/playlistClickWasWithin\(e,playlistRailEl,playlistTracksEl\)/);
 assert.match(app,/const path=typeof e\.composedPath==='function'\?e\.composedPath\(\):\[\]/);
 assert.match(app,/if\(playlistRailState\.tracksOpen\)closePlaylistRailTracks\(\);else closePlaylistRail\(\);/);
 assert.match(app,/playlistRailEl\.addEventListener\('click',e=>/);
 assert.match(app,/if\(entry\)void playlistRailShowTracks\(entry\.dataset\.railPlaylist\)/);
});
test('correct hotfix version and cache-busted playlist module',()=>{
 assert.equal(pkg.waspVersion,'18.10.0c');
 assert.match(app,/playlist-rail\.mjs\?v=18\.10\.0c/);
 assert.match(page,/app\.js\?v=18\.10\.0c/);
});
