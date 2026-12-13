import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {artistIdentity,artistKeyForTrack,acDcAlbumEvidence} from '../public/artist-name.mjs';
import {buildArtistIndex} from '../public/artist-index.mjs';
import {artistDiscographyTracks} from '../public/artist-discography.mjs';
import {artistsOf} from '../public/art.js';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const song=(id,artist,title,album,props={})=>({id,artist,artists:[artist],title,album,created_at:10,plays:1,...props});

test('AC/DC, AC_DC, AC-DC and ACDC are grouped, not duplicated',()=>{
  assert.equal(artistIdentity('AC_DC'),artistIdentity('AC/DC'));
  assert.equal(artistIdentity('AC-DC'),artistIdentity('AC/DC'));
  assert.equal(artistKeyForTrack('ACDC'),artistIdentity('AC/DC'));
});

test('AC recordings with specific AC/DC evidence are repaired, while unrelated AC stays separate',()=>{
  const items=[
    song('one','AC/DC','Thunderstruck','The Razors Edge'),
    song('two','AC','The Last Three Albums','Overdriven and Uncut: The Interviews'),
    song('three','AC','Outselling Pop Music','Overdriven and Uncut: The Interviews'),
    song('four','AC','Back in Black','Back in Black'),
    song('five','AC','Another Act','Independent Album'),
    song('six','AC_DC','Whole Lotta Rosie','Let There Be Rock'),
    song('seven','AC','Some B-side','The Razors Edge'),
    song('eight','AC','Different Act','Independent Album',{album_artist:'A Different Performer'}),
    song('nine','AC','Niche Track','Unrelated Album',{album_artist:'AC/DC'}),
  ];
  const index=buildArtistIndex(items,[],artistsOf,artistIdentity);
  assert.equal(index.hasAcDc,true);
  assert.equal(index.byName.get('AC/DC').songs,7);
  assert.equal(index.byName.get('AC').songs,2);
  assert.equal(index.byName.get('AC/DC').tracks.every(t=>!!t.id),true);
  assert.equal(index.byName.get('AC').tracks.some(t=>t.id==='five'),true);
  assert.equal(index.byName.get('AC').tracks.some(t=>t.id==='eight'),true);
  assert.equal(index.sources.has('ac dc'),true);
  const identity=(name,track)=>artistKeyForTrack(name,track,index.hasAcDc,index.acdcAlbums);
  assert.equal(artistDiscographyTracks('AC/DC',items,artistsOf,identity).some(t=>t.id==='two'),true);
  assert.equal(items[1].artist,'AC','raw tags must not be overwritten');
  assert.equal(artistKeyForTrack('AC',items[1],false),'ac','do not invent AC/DC without an AC/DC catalogue');
});

test('AC standalone artist does not vanish without proven AC/DC recordings',()=>{
  const items=[song('one','AC','Unrelated Track','Unrelated Album')];
  const index=buildArtistIndex(items,[],artistsOf,artistIdentity);
  assert.deepEqual(index.alphabetical.map(e=>e.name),['AC']);
  assert.equal(acDcAlbumEvidence(items,artistsOf).size,0);
});

test('Recently Added refresh button is displayed after playlists tab and uses bundled refresh artwork',()=>{
  const start=app.indexOf('function renderSub(tab, sub) {');
  const end=app.indexOf('const match =',start);
  assert.ok(start>=0&&end>start);
  const bar={hidden:true,innerHTML:'',setAttribute:()=>{}};
  const ctx={ $:()=>bar,parse:()=>({a:'recent'}), TABS:{recent:'Recently added'}, SUBMAPS:{recent:{def:'songs',items:{songs:'Songs',artists:'Artists',albums:'Albums',playlists:'Playlists'}}},recentRefreshBusy:false};
  const renderSub=runInNewContext(app.slice(start,end)+'\nrenderSub;',ctx);
  renderSub('recent','songs');
  assert.match(bar.innerHTML,/Playlists<\/a>[\s\S]*data-refresh-recent/);
  assert.match(bar.innerHTML,/\/nav-icons\/refresh.png/);
  assert.match(bar.innerHTML,/Check for newly added songs/);
  bar.innerHTML='';renderSub('unrelated',null);
  assert.equal(bar.hidden,true);
});

test('Recent refresh is independent of player and supports spinner through background loads',()=>{
  assert.match(app,/async function refreshRecentlyAdded\(\)/);
  assert.match(app,/load\(\{background:true,force:true\}\)/);
  assert.match(app,/const showRecentSpinner=background&&parse\(\)\.a==='recent'/);
  assert.match(app,/if\(!background\)paintBoot/);
  assert.match(app,/if\(!background\)\{hideBoot\(\);schedulePostBootPeerRefresh\(\);\}/);
  assert.match(app,/if\(updated\)await load\(\{background:true\}\)/);
  assert.match(app,/restor(e|ePlaybackQueue)\(/);
  assert.match(app,/only the current browse content is replaced, never #audio/);
  assert.match(app, /#subbar[\s\S]*addEventListener\('click'/);
  assert.match(css,/\.recent-catalogue-refresh\[aria-busy="true"\] img\{animation:wasp-live-refresh-spin/);
  assert.match(html, /style\.css\?v=18\.9\.2/);
  assert.match(html, /app\.js\?v=18\.9\.2/);
});
