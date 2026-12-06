import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createListeningTrackIndex,findListeningTrack} from '../public/listening-index.mjs';

const browser=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const segment=(first,last)=>{
  const i=browser.indexOf(first);
  assert.ok(i>=0,`missing ${first}`);
  const j=browser.indexOf(last,i+first.length);
  assert.ok(j>i,`missing ${last}`);
  return browser.slice(i,j);
};

test('recent and live track matches are source-aware and indexed, including peer aliases',()=>{
  const home='https://local.example',remote='https://peer.example',alias='https://canonical.example';
  const local={id:'song-1',title:'Local'},peer={id:remote+'|song-1',origin:remote,remote_id:'song-1',title:'Remote'};
  const virtual={id:remote+'|song-1|album-copy',origin:remote,remote_id:'song-1',title:'Recreated'};
  const tracks=[local,peer,virtual];
  const aliases=origin=>origin===alias?remote:origin;
  const index=createListeningTrackIndex(tracks,home,aliases);
  assert.strictEqual(findListeningTrack(index,home,'song-1'),local);
  assert.strictEqual(findListeningTrack(index,remote,'song-1'),peer,'first catalogue match wins');
  assert.strictEqual(findListeningTrack(index,alias,'song-1'),null,'aliases must be resolved by the caller');
  assert.strictEqual(findListeningTrack(index,home,'unknown'),null);
  assert.strictEqual(findListeningTrack(index,remote,'unknown'),null);
  const canonicalTrack={id:alias+'|song-2',origin:alias,remote_id:'song-2'};
  const indexWithAlias=createListeningTrackIndex([canonicalTrack],home,aliases);
  assert.strictEqual(findListeningTrack(indexWithAlias,remote,'song-2'),canonicalTrack);
});

test('a large HIVE index only walks the catalogue once, then resolves cards without rescanning',()=>{
  let walks=0;
  const size=20000;
  const tracks=Array.from({length:size},(_,i)=>({id:'id'+i,title:'Song '+i}));
  const catalogue={
    [Symbol.iterator](){walks++;return tracks[Symbol.iterator]();},
    find(){throw new Error('Full catalogue scan is not permitted per card');}
  };
  const index=createListeningTrackIndex(catalogue,'https://local.example',x=>x);
  for(let n=0;n<1000;n++)assert.equal(findListeningTrack(index,'https://local.example','id'+(n*19)%size)?.title,'Song '+(n*19)%size);
  assert.equal(walks,1);
  const grid=segment('function recentSongsGrid(){','function recentListView(');
  const live=segment('function activeStreamSong(row){','function liveSongCard(');
  assert.doesNotMatch(grid,/tracks\.find\(/);
  assert.doesNotMatch(live,/tracks\.find\(/);
  assert.match(grid,/resolveListeningTrack\(/);
  assert.match(live,/resolveListeningTrack\(/);
});

test('unchanged five-second results do not repaint history or re-save session snapshots',()=>{
  const src=new Map([['https://local.example',[{track_id:'track-1',played_at:1000,title:'Song',plays:2,source_server:'https://local.example'}]]]);
  let paints=0,saves=0;
  const context={
    recentSourceEvents:src,recentListens:[],Date:{now:()=>123456},Number,Math,Set,JSON,
    listenKey:()=> 'https://local.example|track-1',
    sessionStorage:{setItem:()=>saves++},recentSessionKey:'key',
    paintRecentListening:()=>paints++
  };
  const fn=vm.runInNewContext(segment('function rebuildRecentListens(){','async function refreshRecentListens(){')+'; rebuildRecentListens',{...context});
  // Lexical binding is private to the VM. Only side-effect counts matter.
  fn();fn();
  assert.equal(paints,1);
  assert.equal(saves,1);
  src.set('https://local.example',[{...src.get('https://local.example')[0],plays:3}]);
  fn();
  assert.equal(paints,2);
  assert.equal(saves,2);
});

test('local listening updates paint early and peer responses are batched once',async()=>{
  let peerResolve,paintCount=0;
  const sources=[{base:'',origin:'https://local.example'},{base:'/_peer',origin:'https://peer.example'}];
  const ctx={
    recentBusy:false,document:{hidden:false},parse:()=>({a:'listened',arg:''}),
    listeningSources:async()=>sources,
    listeningFetch:async(source)=>source.base?new Promise(resolve=>{peerResolve=resolve;}):[{track_id:'local'}],
    recentSourceEvents:new Map(),Set,Map,Promise,Array,
    rebuildRecentListens:()=>{paintCount++;}
  };
  const act=vm.runInNewContext(segment('async function refreshRecentListens(){','function applyLiveSnapshots(){')+'; refreshRecentListens',{...ctx});
  const task=act();
  for(let i=0;i<50 && (!peerResolve || !paintCount);i++)await Promise.resolve();
  assert.equal(typeof peerResolve,'function');
  assert.equal(paintCount,1,'the local server renders before a slow peer');
  peerResolve([{track_id:'peer-1'}]);
  await task;
  assert.equal(paintCount,2,'all peer responses use one final render');
});

test('bursty SSE events schedule only one live refresh',()=>{
  let instance=null;
  class MockEventSource{
    constructor(){this.handlers={};instance=this;}
    addEventListener(type,callback){this.handlers[type]=callback;}
    close(){}
  }
  const timers=[];
  let fetches=0;
  const ctx={
    parse:()=>({a:'listened'}),document:{hidden:false},window:{EventSource:MockEventSource},
    liveEventStream:null,liveEventStreamFailed:false,liveRefreshTimer:null,
    EventSource:MockEventSource,
    setTimeout:(fn,delay)=>{timers.push({fn,delay});return timers.length;},
    refreshActiveStreams:()=>{fetches++;return Promise.resolve();}
  };
  const run=vm.runInNewContext(segment('function managePresenceEvents(){','function activeStreamSong(row){')+'; ({managePresenceEvents})',ctx);
  run.managePresenceEvents();
  for(let i=0;i<25;i++)instance.handlers.changed();
  assert.equal(timers.length,1);
  assert.equal(timers[0].delay,350);
  timers[0].fn();
  assert.equal(fetches,1);
});

test('no change to listen API, 50-play cap, 30-live cap or five-second cadence',()=>{
  const source=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
  assert.match(source,/if\(path==="\/api\/recent-listens" && m==="GET"\)/);
  assert.match(browser,/\.slice\(0,50\)/);
  assert.match(browser,/MAX_CURRENTLY_STREAMING = 30/);
  assert.match(browser,/if\(parse\(\)\.a==='listened'&&parse\(\)\.arg\.split\('\/'\)\[0\]!=='streaming'\)void refreshRecentListens\(\);\},5000\)/);
  assert.match(browser,/if\(parse\(\)\.a==='listened'\)void refreshActiveStreams\(\);\},5000\)/);
});
