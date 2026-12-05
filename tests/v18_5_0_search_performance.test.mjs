import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCatalogueSearchIndex,selectMixedItems} from '../public/search-index.mjs';

const artistsOf=t=>t.artists||[t.artist].filter(Boolean);
const artistLine=t=>artistsOf(t).join(', ');
const albumName=t=>t.album||'';
const artistKey=t=>String(t||'').trim().replace(/\s+/g,' ').toLowerCase();
const makeIndex=(tracks)=>createCatalogueSearchIndex(tracks,{artistsOf,artistLine,albumName,artistKey});
const track=(id,opts={})=>({id,title:'Song '+id,artists:['Artist '+id],album:'Album '+id,created_at:id,...opts});

function legacyMatch(t,q){return !q||(!t.delist_hidden&&`${t.title} ${artistLine(t)} ${albumName(t)}`.toLowerCase().includes(q));}
function oldMix(items,newer,hotter,shuffle){
 const used=new Set();
 const take=(sorted,n)=>{const out=[];for(const x of sorted){if(used.has(x.id))continue;used.add(x.id);out.push(x);if(out.length===n)break;}return out;};
 const fresh=take([...items].sort((a,b)=>newer(b)-newer(a)),5);
 const hot=take([...items].sort((a,b)=>hotter(b)-hotter(a)),5);
 const rest=shuffle(items.filter(x=>!used.has(x.id)));
 return shuffle([...fresh,...hot,...take(rest,10)]);
}
// deterministic shuffle to verify membership and ordering without random flakes
const reverseShuffle=xs=>[...xs].reverse();

test('v18.5 index preserves case-insensitive title, multi-artist and album matching',()=>{
 const songs=[track(1,{title:'The Deep Blue',artists:['Alice','Béatrice'],album:'Night Drive'}),track(2,{title:'No Signal',artists:['Carlos'],album:'Live'})];
 const index=makeIndex(songs);
 for(const q of ['','blue','alice','béatrice','night drive','live','ZZZ','signal','sOnG']){
  assert.deepEqual(songs.map(t=>index.matchesTrack(t,q)),songs.map(t=>legacyMatch(t,q)),q);
 }
});

test('v18.5 retains delisting behavior and refreshes visible-artist cache per catalogue',()=>{
 const hidden=track(1,{title:'Removed',artists:['Hidden Artist'],delist_hidden:true});
 const available=track(2,{title:'Visible',artists:['Visible Artist']});
 const idx=makeIndex([hidden,available]);
 assert.equal(idx.matchesTrack(hidden,''),true,'unfiltered browser may still show a delisted card');
 assert.equal(idx.matchesTrack(hidden,'hidden'),false);
 assert.equal(idx.visibleArtistKeys.has('hidden artist'),false);
 assert.equal(idx.visibleArtistKeys.has('visible artist'),true);
 hidden.delist_hidden=false;
 const refreshed=makeIndex([hidden,available]);
 assert.equal(refreshed.visibleArtistKeys.has('hidden artist'),true);
});

test('v18.5 lazy-indexes off-catalogue peer reaction tracks',()=>{
 const idx=makeIndex([track(1)]);
 const external=track(9,{title:'From another WASP',artist:'Remote',artists:['Remote']});
 assert.equal(idx.matchesTrack(external,'another wasp'),true);
 assert.equal(idx.matchesTrack(external,'missing'),false);
});

test('v18.5 recent searches preserve the newest 100 ordering and filtering',()=>{
 const songs=Array.from({length:380},(_,i)=>track(i,{title:i%3===0?'Match Me':'Other'}));
 const idx=makeIndex(songs);
 for(const q of ['','match','other','artist 1']){
  const expected=songs.filter(t=>legacyMatch(t,q)).sort((a,b)=>b.created_at-a.created_at).slice(0,100).map(t=>t.id);
  assert.deepEqual(idx.recentMatches(q,100).map(t=>t.id),expected,q);
 }
 assert.equal(idx.recentMatches('',100).length,100);
});

test('v18.5 preserves identical recent-date tie order',()=>{
 const songs=[track('a',{created_at:44}),track('b',{created_at:44}),track('c',{created_at:42})];
 const idx=makeIndex(songs);
 assert.deepEqual(idx.recentMatches('',100).map(t=>t.id),['a','b','c']);
});

test('v18.5 top-K home mix matches the legacy full-sort selection with stable ties',()=>{
 for(const length of [0,1,2,4,5,8,12,21,60,300]){
  const items=Array.from({length},(_,id)=>({id,newer:id%17,hotter:(id*7)%11}));
  const newer=i=>i.newer,hotter=i=>i.hotter;
  assert.deepEqual(selectMixedItems(items,newer,hotter,reverseShuffle),oldMix(items,newer,hotter,reverseShuffle),'count='+length);
 }
});

test('v18.5 index builds metadata strings once rather than once per keystroke',()=>{
 let getArtists=0,getAlbums=0;
 const songs=Array.from({length:200},(_,i)=>track(i));
 const index=createCatalogueSearchIndex(songs,{
  artistsOf:t=>{getArtists++;return artistsOf(t);},
  artistLine:t=>artistLine(t),
  albumName:t=>{getAlbums++;return albumName(t);},
  artistKey
 });
 const before=getAlbums;
 for(const q of ['a','ar','art','arti','artist','song','album']){
  for(const t of songs)index.matchesTrack(t,q);
 }
 assert.equal(getAlbums,before,'cached catalogue search text must not be recomputed');
 assert.ok(before<=songs.length);
 assert.ok(getArtists<=songs.length);
});

test('v18.5 browser integrates debounced search, index invalidation and persistent player',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(app,/SEARCH_RENDER_DELAY_MS=240/);
 assert.match(app,/addEventListener\("compositionend"/);
 assert.match(app,/cancelScheduledSearch\(\);\s*if\(parse\(\)\.a === "settings"/);
 assert.match(app,/getSearchIndex\(\)\.recentMatches\(query,RECENT_MAX_ITEMS\)/);
 assert.match(app,/visibleArtistKeys/);
 assert.doesNotMatch(app,/tracks\.some\(t=>!t\.delist_hidden&&artistsOf/);
 assert.match(app,/searchIndexCache=null/);
 assert.match(app,/return selectMixedItems\(items,newer,hotter,shuffle\)/);
 assert.match(html,/id="audio"/);
 assert.match(html,/app\.js\?v=18\.6\.0/);
 assert.match(app,/search-index\.mjs\?v=18\.6\.0/);
});
