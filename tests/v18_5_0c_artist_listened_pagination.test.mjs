import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {buildArtistIndex} from '../public/artist-index.mjs';
import {artistIdentity,artistKeyForTrack} from '../public/artist-name.mjs';
import {artistDiscographyTracks,featuringArtistPlaylists} from '../public/artist-discography.mjs';
import {artistsOf} from '../public/art.js';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const song=(id,artist,title,album='')=>({id,artist,artists:[artist],title,album,created_at:10,plays:2});

test('18.5.0c artist identity unifies case and stylized Cyrillic without swallowing unrelated names',()=>{
 assert.equal(artistIdentity('KoЯn'),'korn');
 assert.equal(artistIdentity('Korn'),'korn');
 assert.equal(artistIdentity('JIN'),'jin');
 assert.notEqual(artistIdentity('Jinjer'),artistIdentity('Jin'));
 assert.notEqual(artistIdentity('Jinu'),artistIdentity('Jin'));
 assert.notEqual(artistIdentity('AC'),artistIdentity('AC/DC'));
});
test('18.5.0c repairs known AC/DC track labels only if the full band is in the catalogue',()=>{
 const classic=song('a','AC','Hells Bells','Bonfire');
 const unrelated=song('b','AC','Another Track','Unknown');
 assert.equal(artistKeyForTrack('AC',classic,false),'ac');
 assert.equal(artistKeyForTrack('AC',classic,true),'ac dc');
 assert.equal(artistKeyForTrack('AC',unrelated,true),'ac');
 assert.equal(artistKeyForTrack('AC/DC',unrelated,true),'ac dc');
});
test('18.5.0c artist grid consolidates names without doubling counts, losing peer icons, or rewriting tags',()=>{
 const catalogue=[song('one','JIN','The Astronaut'),song('two','Jin','Kagerou Days'),song('three','KoЯn','Freak on a Leash'),song('four','Korn','Blind'),song('five','AC/DC','Thunderstruck'),song('six','AC','Hells Bells','Bonfire'),song('seven','AC','Different Act','Rare'),song('eight','Jinjer','Pisces')];
 catalogue[3].origin='https://peer.example';
 const idx=buildArtistIndex(catalogue,[],artistsOf,artistIdentity);
 assert.deepEqual(idx.alphabetical.map(x=>x.name).sort(),['AC','AC/DC','Jin','Jinjer','Korn'].sort());
 assert.equal(idx.byName.get('Jin').songs,2);
 assert.equal(idx.byName.get('Korn').songs,2);
 assert.equal(idx.byName.get('AC/DC').songs,2);
 assert.equal(idx.byName.get('AC').songs,1);
 assert.equal(idx.sources.get('korn').peer,true);
 assert.equal(idx.sources.get('korn').local,true);
 assert.equal(catalogue[5].artists[0],'AC','raw metadata must remain unchanged');
 assert.deepEqual(idx.tracksByNormalized.get('korn').map(x=>x.id),['three','four']);
 const identity=(name,track)=>artistKeyForTrack(name,track,idx.hasAcDc);
 assert.deepEqual(artistDiscographyTracks('AC/DC',catalogue,artistsOf,identity).map(x=>x.id).sort(),['five','six']);
 const pls=[{id:'p',name:'Rock',tracks:['five','six','seven']}];
 const byId=Object.fromEntries(catalogue.map(x=>[x.id,x]));
 assert.equal(featuringArtistPlaylists('AC/DC',pls,byId,artistsOf,identity)[0].count,2);
});
test('18.5.0c listing refresh waits for no active-stream request and updates only the song region',async()=>{
 const start=source.indexOf('async function listeningFetch('),end=source.indexOf('function activeStreamSong(',start);
 const helpers=source.slice(start,end);
 const requested=[],events=[];
 const context={
   recentBusy:false,liveBusy:false,recentListens:[],recentSourceEvents:new Map(),activeListeningKeys:new Set(),activeStreamTracks:[],activeListenerCount:0,activeListenerCountPartial:false,
   recentSessionKey:'wasp-test',sessionStorage:{setItem:()=>{}},
   document:{hidden:false,querySelector:()=>({innerHTML:'',isConnected:true}),querySelectorAll:()=>[]},
   parse:()=>({a:'listened',arg:''}),
   fetch:async url=>{
     requested.push(url);
     if(url.includes('active-streams'))return new Promise(()=>{});
     return {ok:true,json:async()=>url.includes('recent-listens')?[{track_id:'one',title:'Song',played_at:100}]:[]};
   },
   AbortSignal,arr:x=>Array.isArray(x)?x:[],
   listeningSources:async()=>[{base:'',origin:'http://local.test'}],
   listenKey:x=>'local|'+x.track_id,
   markRows:()=>{},recentSongsGrid:()=>'<div>Song</div>',
   streamingView:()=>'<div>Live</div>',livePreview:()=>'<div>Live</div>',
   summarizeLiveStreams:()=>({keys:new Set(),tracks:[],listenerCount:0,partial:false}),
   location:{origin:'http://local.test'},console,
 };
 const fn=runInNewContext(helpers+'\n({refreshRecentListens,refreshActiveStreams})',context);
 await fn.refreshRecentListens();
 assert.deepEqual(requested,['/api/recent-listens']);
 assert.equal(context.recentListens.length,1);
});
test('18.5.0c live refresh and pagination include explicit themed controls and independent region mounts',()=>{
 assert.match(source,/data-refresh-live/);
 assert.match(source,/function refreshActiveStreams/);
 assert.match(source,/document\.querySelector\('#recentListeningMount'\)/);
 assert.match(source,/id="liveListeningMount"/);
 assert.match(source,/class="browse-page-numbers"/);
 const start=source.indexOf('function playlistPageWindow('),end=source.indexOf('function renderPlaylistPages(',start);
 const fn=runInNewContext(source.slice(start,end)+'\nplaylistPageWindow;');
 assert.deepEqual(Array.from(fn(0,4)),[0,1,2,3]);
 assert.equal(fn(0,100).at(-1),99);
 assert.ok(fn(0,100).includes('ellipsis'));
 assert.ok(fn(50,100).includes(50));
 assert.deepEqual(Array.from(fn(2,5)),[0,1,2,3,4]);
});
