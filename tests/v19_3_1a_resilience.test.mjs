import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {bootTrace,startupRead,reuseLocal} from '../public/v19-resilience.mjs';
import {fastQueueIds,normalizeFastTracks,canStartFastHome} from '../public/v19-fast-home.mjs';
import {v19Configuration} from '../src/v19-performance.js';
const source=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const app=source('public/app.js');
function fn(name){
 const pattern=new RegExp('^(?:async )?function '+name+'\\(','m');
 const start=app.search(pattern);assert.ok(start>=0,name);
 return app.slice(start,app.indexOf('\n}',start)+2);
}
const flags={WASP_V19_FORCE_LEGACY:'0',WASP_V19_QUERY_APIS:'1',WASP_V19_SEARCH_APIS:'1',WASP_V19_FAST_HOME:'1',WASP_V19_FAST_HOME_RESILIENCE:'1'};
test('resilience requires explicit activation, fast prerequisites and current Docker wiring',()=>{
 assert.equal(v19Configuration(flags).features.fastHomeResilience.enabled,true);
 for(const k in flags)assert.equal(v19Configuration({...flags,[k]:k.endsWith('LEGACY')?'1':'0'}).features.fastHomeResilience.enabled,false);
 for(const f of ['docker/start.sh','docker-compose.yml','.env.example'])assert.match(source(f),/WASP_V19_FAST_HOME_RESILIENCE/);
});
const noop=()=>{},timeout=()=>Object.assign(Error('secret query'),{name:'AbortError'});
function fixture({errors=[],query='',snapshot=null,route='home',hidden=false,rev='1',off=false}={}){
 const trace=bootTrace(),calls=[],queued=[],visible=[];
 const context={
  startup:trace,startupRead:(...args)=>startupRead(...args,noop),reuseLocal,fastQueueIds,normalizeFastTracks,canStartFastHome,
  URLSearchParams,AbortController,AbortSignal,console,window:{},location:{search:query},optimized:false,
  configureNetwork:()=>false,configureDelta:noop,QUEUE_KEY:'fixture',sessionStorage:{getItem:noop},parseQueueSnapshot:()=>snapshot,
  route,parse:()=>({a:context.route,arg:''}),instantLibrary:false,radioEnabled:false,fastHomeActive:false,fastLegacyRequested:false,bootPending:true,
  accountEpoch:0,peerSeed:null,loadingCatalogue:false,initialCatalogueFinished:false,resilient:false,
  startupPeerRefreshQueued:false,localDelists:{},readSite:async()=>({name:'Test'}),store:{set:noop},applySite:noop,
  fastJSON:async(url,opts)=>{
   calls.push([url,opts.timeout]);
   if(url.endsWith('status'))return v19Configuration({...flags,WASP_V19_FAST_HOME_RESILIENCE:off?'0':'1'});
   if(url.endsWith('capabilities')){
    if(errors.length)throw errors.shift();
    return {resources:{fastHome:true,bootstrap:true,search:true,resolve:true}};
   }
   if(url.includes('bootstrap'))return {fullCatalogueLoaded:false,tracks:[{id:'one',title:'One'}],playlists:[]};
   throw Error('Unexpected URL');
  },
  setTimeout:(f,ms)=>{if(ms===350)queued.push(f);},clearTimeout:noop,
  refreshDelists:async()=>{context.localDelists={rules:hidden?[1]:[]};return true;},
  markDelistedTrack:x=>x,restorePlaybackQueue:noop,hideBoot:noop,artistMergeFetched:true,
  render:()=>{visible.push(context.route);if(context.fastHomeActive&&context.route!=='home'&&!context.fastLegacyRequested)context.transition=context.enableFullLibrary('navigation');},
  $:()=>null,fastSearchToken:0,fastSearchAbort:null,fastPlaylistListState:null,fastPlaylistDetailState:null,
  setRecentRefreshBusy:noop,paintBoot:noop,createBootStageTracker:()=>({complete:noop}),
  catalogueURL:x=>x,getJson:async url=>{calls.push([url]);return {data:url==='/api/tracks'?[{id:'local'}]:[]};},
  fetch:async url=>({ok:true,json:async()=>url==='/api/catalog-version'?{revision:rev}:[]}),
  arr:x=>Array.isArray(x)?x:[],readPeerSnapshots:noop,readPeerRegistry:()=>[],peerSnapshots:new Map(),
  cachedPeerTracks:()=>[],loadPeers:async()=>{calls.push(['peer-sync']);return [];},loadPeerPlaylists:noop,
  loadPeerReactionCounts:noop,loadPeerListeningCounts:noop,dedupeCatalogue:x=>x,routeCatalogue:new Map(),
  applyDelists:noop,invalidateArtistIndex:noop,userPublicPlaylists:[],peerPlaylists:[],tracks:[],byId:{},playlists:[],
  calls,queued,visible,rev
 };
 vm.createContext(context);
 vm.runInContext(['legacy','bootStart','checkBootPolicy','load','schedulePostBootPeerRefresh','enableFullLibrary'].map(fn).join('\n'),context);
 context.count=path=>calls.filter(([url])=>url===path).length;
 return context;
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('capability timeout recovers on one bounded retry without downloading tracks',async()=>{
 const c=fixture({errors:[timeout()]});await c.bootStart();
 assert.deepEqual(c.calls.filter(([x])=>x.endsWith('capabilities')).map(x=>x[1]),[4500,3500]);
 assert.equal(c.fastHomeActive,true);assert.equal(c.count('/api/tracks'),0);
 assert.equal(c.startup.read()[0].outcome,'retry-timeout');
});
test('exhausted retry preserves full fallback and refreshes HIVE without repeated tracks/playlists',async()=>{
 const c=fixture({errors:[timeout(),timeout()]});await c.bootStart();await settle();
 assert.equal(c.queued.length,1);c.queued.shift()();await settle();
 assert.equal(c.count('/api/v19/capabilities'),2);
 for(const path of ['/api/tracks','/api/playlists','peer-sync'])assert.equal(c.count(path),1,path);
 assert.ok(c.startup.read().some(e=>e.outcome==='capabilities-failed-timeout'));
 assert.equal(c.startup.read().at(-1).outcome,'reuse-local');
});
test('navigation during pending startup opens a single full library on demand',async()=>{
 const c=fixture();const p=c.bootStart();c.route='radio';await p;await c.transition;
 assert.equal(c.count('/api/tracks'),1);assert.equal(c.fastHomeActive,false);
 assert.ok(c.startup.read().some(e=>e.outcome==='navigation'));
});
test('permission failures are never retried, long queues never truncated',async()=>{
 for(const input of [{errors:[Object.assign(Error('denied'),{status:403})]},{snapshot:{ids:Array(13).fill('x'),current:'x'}}]){
  const c=fixture(input);await c.bootStart();await settle();
  assert.equal(c.count('/api/v19/capabilities'),1);assert.equal(c.count('/api/tracks'),1);
  assert.equal(c.count('/api/v19/bootstrap?limit=12'),0);
 }
});
test('tab bypass and disabled feature preserve single-attempt behavior',async()=>{
 for(const input of [{query:'?wasp_resilience=0'},{off:true}]){
  const c=fixture({...input,errors:[timeout()]});await c.bootStart();await settle();
  assert.equal(c.count('/api/v19/capabilities'),1);assert.equal(c.count('/api/tracks'),1);
 }
});
test('full refresh on revision, policy, account, forced or expired handoff',()=>{
 const seed={at:5,revision:'a',policy:'p',epoch:1};
 assert.ok(reuseLocal(seed,'a','p',1,false,6));
 for(const args of [['b','p',1,false,6],['a','q',1,false,6],['a','p',2,false,6],['a','p',1,true,6],['a','p',1,false,30006],['','p',1,false,6],['a','',1,false,6]])assert.equal(reuseLocal(seed,...args),false);
});
test('diagnostics stay bounded and omit raw errors',async()=>{
 const t=bootTrace();for(let i=0;i<30;i++)await assert.rejects(startupRead('site',()=>{throw timeout();},false,t));
 assert.equal(t.read().length,24);assert.doesNotMatch(JSON.stringify(t.read()),/secret/);
});
test('real abort clock at 4500 ms then a successful fetch through the shipped Fast Home client',async t=>{
 const {fastJSON}=await import('../public/v19-fast-home.mjs');
 const c=fixture(),read=c.fastJSON,original=globalThis.fetch;
 let tries=0;
 t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async(url,{signal})=>{
  assert.equal(url,'/api/v19/capabilities');
  if(++tries===1)return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
  return Response.json({resources:{fastHome:true,bootstrap:true,search:true,resolve:true}});
 };
 c.startupRead=startupRead;
 c.fastJSON=(url,options)=>url.endsWith('capabilities')?fastJSON(url,options):read(url,options);
 await c.bootStart();
 assert.equal(tries,2);assert.equal(c.fastHomeActive,true);assert.equal(c.count('/api/tracks'),0);
});
test('changed policy between initial render and peer pass re-reads both lists',async()=>{
 const c=fixture({errors:[timeout(),timeout()]});
 await c.bootStart();await settle();
 c.refreshDelists=async()=>{c.localDelists={rules:[1]};return true;};
 c.queued.shift()();await settle();
 assert.equal(c.count('/api/tracks'),2);assert.equal(c.count('/api/playlists'),2);
 assert.equal(c.startup.read().at(-1).outcome,'reload-local');
});
