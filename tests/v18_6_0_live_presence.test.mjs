import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EventEmitter} from 'node:events';
import vm from 'node:vm';
import {createLivePresenceHub} from '../docker/live-presence.mjs';

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const browser=read('public/app.js');
const id='12345678-1234-4234-8234-123456789abc';
const id2='99999999-1234-4234-8234-123456789abc';
function viewer(){
 const req=new EventEmitter(),res=new EventEmitter();
 res.writes=[];res.destroyed=false;
 res.writeHead=(status,headers)=>{res.status=status;res.headers=headers;};
 res.write=t=>{res.writes.push(t);return true;};
 res.end=()=>{res.destroyed=true;res.emit('close');};
 return {req,res};
}
test('18.6 SSE publishes anonymous changes instantly, not heartbeat renewals',()=>{
 const hub=createLivePresenceHub({keepaliveMs:60000});
 const {req,res}=viewer();hub.subscribe(req,res);
 assert.equal(res.status,200);
 assert.match(res.headers['content-type'],/text\/event-stream/);
 assert.match(res.writes.join(''),/event: ready/);
 const starting=hub.stats().revision;
 assert.equal(hub.observed({session_id:id,action:'playing',track_id:'song1'},1000),true);
 assert.equal(hub.stats().revision,starting+1);
 assert.equal(hub.observed({session_id:id,action:'playing',track_id:'song1'},10000),false);
 assert.equal(hub.stats().revision,starting+1,'no event for a routine heartbeat');
 assert.equal(hub.observed({session_id:id2,action:'playing',track_id:'song1'},20000),true);
 assert.equal(hub.stats().sessions,2);
 assert.equal(hub.observed({session_id:id,action:'playing',track_id:'song2'},30000),true);
 assert.equal(hub.observed({session_id:id,action:'stop'},32000),true);
 assert.equal(hub.observed({session_id:id,action:'stop'},33000),false);
 const text=res.writes.join('');
 assert.doesNotMatch(text,/song1|song2|session_id|12345678-1234/i,'stream must not reveal session or song identifiers');
 assert.match(text,/event: changed/);
 req.emit('close');assert.equal(hub.stats().viewers,0);
 hub.close();
});
test('18.6 stream expires crashed tabs and caps concurrent viewers',()=>{
 const hub=createLivePresenceHub({ttlMs:65,keepaliveMs:60000,maxClients:1});
 const first=viewer();hub.subscribe(first.req,first.res);
 const second=viewer();hub.subscribe(second.req,second.res);
 assert.equal(second.res.status,503);
 hub.observed({session_id:id,action:'playing',track_id:'one'},1000);
 const before=hub.stats().revision;
 hub.prune(1100);
 assert.equal(hub.stats().sessions,0);
 assert.equal(hub.stats().revision,before+1);
 hub.close();
});
test('18.6 merges concurrent listeners per song before enforcing the 30-song card cap',()=>{
 const start=browser.indexOf('function normalizeLiveStream('),end=browser.indexOf('async function listeningFetch(',start);
 const js=browser.slice(start,end);
 const funcs=vm.runInNewContext(js+'; ({summarizeLiveStreams})',{
   registeredPeerOrigin:x=>x,listenKey:x=>x.origin+'|'+x.track_id,MAX_CURRENTLY_STREAMING:30,
   Set,Map,Number,Math,String
 });
 const a={origin:'https://local.example',live:[{track_id:'songA',listeners:4,started_at:100}],liveOk:true,listenerCount:4,partial:false};
 const b={origin:'https://local.example',live:[{track_id:'songA',listeners:2,started_at:110}],liveOk:true,listenerCount:2,partial:false};
 const merged=funcs.summarizeLiveStreams([a,b]);
 assert.equal(merged.tracks.length,1);
 assert.equal(merged.tracks[0].listeners,6);
 assert.equal(merged.listenerCount,6);
 const forty={origin:'https://peer.example',live:Array.from({length:40},(_,i)=>({track_id:'song'+i,listeners:3,started_at:100+i})),liveOk:true,listenerCount:120,partial:false};
 const many=funcs.summarizeLiveStreams([forty]);
 assert.equal(many.tracks.length,30);
 assert.equal(many.listenerCount,120,'full session count is independent of card count');
 const unavailable=funcs.summarizeLiveStreams([a,{origin:'unreachable',live:[],liveOk:false,listenerCount:0,partial:true}]);
 assert.equal(unavailable.listenerCount,4);
 assert.equal(unavailable.partial,true);
});
test('18.6 UI adds a per-song user icon + count and updates both listened views',()=>{
 assert.match(browser,/class="live-track-count"/);
 assert.match(browser,/\$\{count\.toLocaleString\(\)\}/);
 assert.match(browser,/<use href="#i-user"\/>/);
 assert.match(browser,/MAX_CURRENTLY_STREAMING = 30/);
 assert.match(browser,/new EventSource\('\/api\/presence\/events'\)/);
 assert.match(browser,/stream\.addEventListener\('changed'/);
 assert.match(browser,/if\(parse\(\)\.a==='listened'\)void refreshActiveStreams\(\)/);
 assert.match(browser,/if\(signature!==lastLiveRenderSignature\)/);
 assert.match(browser,/lastLivePeerPoll/);
 assert.match(browser,/liveSourceSequence\.get\(source\.origin\)!==seq/);
 assert.match(read('docker/gateway.mjs'),/livePresence\.observed\(JSON\.parse\(raw\)\)/);
 assert.match(read('public/style.css'),/\.live-track-count svg/);
});
test('18.6 activity history caches independently and Worker coalesces reads',()=>{
 assert.match(browser,/recentSessionKey='wasp:recent-listens:v186'/);
 assert.match(browser,/recentSourceEvents=new Map/);
 assert.match(browser,/function rebuildRecentListens\(/);
 assert.match(browser,/if\(!Array\.isArray\(raw\)\)return/);
 assert.match(browser,/document\.querySelector\('#recentListeningMount'\)/);
 const server=read('src/index.js');
 assert.match(server,/sharedListeningRead\(DB,liveSummaryCache,1250/);
 assert.match(server,/sharedListeningRead\(DB,recentHistoryCache,4000/);
 assert.match(server,/liveSummaryCache\.delete\(DB\)/);
 assert.match(server,/recentHistoryCache\.delete\(DB\)/);
});
test('18.6 release preserves Portainer mounts and updates public/admin version',()=>{
 assert.equal(JSON.parse(read('package.json')).version,'18.9.0');
 assert.match(read('src/index.js'),/const BUILD_VERSION = "18\.9\.0"/);
 assert.match(read('public/index.html'),/WASP v18\.9\.0 — Progressive Startup & HIVE Loading Optimization/);
 assert.match(read('public/index.html'),/style\.css\?v=18\.9\.0/);
 const compose=read('docker-compose.yml');
 assert.match(compose,/container_name: wasp-v16-staging/);
 assert.match(compose,/  wasp-v16:/);
 for(const mount of ['MUSIC2_FOLDER','MUSIC3_FOLDER','MUSIC4_FOLDER','wasp-v16-local-state'])assert.ok(compose.includes(mount));
});
