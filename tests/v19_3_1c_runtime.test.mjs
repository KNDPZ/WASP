import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import worker from '../src/index.js';
import {peerBackoff} from '../src/peer-backoff.mjs';
import {skipResponseCache} from '../src/docker-cache.mjs';
import {storage} from '../docker/storage.mjs';
const env={WASP_RUNTIME:'docker',SCANNER_SECRET:'test',MUSIC:{},DB:{
 prepare(sql){return {bind(){return this},async first(){return sql.includes('wasp_schema_version')?{value:'15.3'}:null},
 async all(){return {results:[]}},async run(){return {meta:{changes:0}}}}},
 async batch(){return []}
}};
const get=(path,overrides={})=>worker.fetch(new Request('http://fixture.invalid'+path),{...env,...overrides},{});
test('Docker switches and legacy guard independence',async()=>{
 const s=await (await get('/api/v19/status',{WASP_V19_PEER_BACKOFF:'1'})).json();
 assert.equal(s.dockerCatalogueCacheBypass,true);
 assert.equal(s.features.peerBackoff.enabled,false);
 assert.equal((await (await get('/api/v19/status',{WASP_V19_FORCE_LEGACY:'0',WASP_V19_PEER_BACKOFF:'1'})).json()).features.peerBackoff.enabled,true);
 for(const path of ['/api/site','/api/me','/api/v19/bootstrap','/api/announcements'])assert.equal(skipResponseCache(env,path),false);
});
test('Docker skips public cache reads and writes for catalogue including revisions, edge and rollback still work',async t=>{
 let reads=0,writes=0;
 const prior=globalThis.caches;
 t.after(()=>{globalThis.caches=prior});
 globalThis.caches={default:{match:async()=>{reads++},put:async()=>{writes++}}};
 for(const path of ['/api/tracks','/api/playlists','/api/user-playlists']){
  for(const suffix of ['','?v=123']){
   const response=await get(path+suffix);
   assert.equal(response.status,200,path+' '+await response.text());
  }
 }
 assert.deepEqual([reads,writes],[0,0]);
 for(const options of [{WASP_RUNTIME:undefined},{WASP_DOCKER_RESPONSE_CACHE:'1'}]){
   const r=await get('/api/tracks?v=123',options);
   assert.equal(r.headers.get('x-wasp-cache'),'MISS');
 }
 assert.deepEqual([reads,writes],[2,2]);
});
test('admin storage endpoint rejects guest and gateway requires scanner secret',async()=>{
 const r=await get('/api/admin/storage');
 assert.equal(r.status,403,await r.text());
 let status;
 await storage({method:'GET',headers:{}},{setHeader(){},writeHead(s){status=s},end(){}},'test');
 assert.equal(status,403);
});
test('progressive peer delays deduplicate failure bursts, cap at 15 minutes, allow success and manual reset',()=>{
 let now=100,clock=peerBackoff(()=>now);
 for(const delay of [30,60,120,240,480,900,900]){
  const a=clock.begin('peer'),b=clock.begin('peer');
  clock.fail(a);clock.fail(b);
  assert(clock.begin('other'));
  now+=delay*1000-1;assert.equal(clock.begin('peer'),null);
  now++;assert(clock.begin('peer'));
 }
 clock.succeed(clock.begin('peer'));
 clock.fail(clock.begin('peer'));now+=30000;
 assert(clock.begin('peer'));clock.fail(clock.begin('peer'));clock.reset('peer');
 assert(clock.begin('peer'));
});
test('expired-only cleanup, dry run, idempotence, error restart, refusal cases',()=>{
 execFileSync('python3',['-IB',fileURLToPath(new URL('./v19_cache_cleanup.py',import.meta.url))],{stdio:'pipe'});
});

test('real relay defers after server failure and leaves manual peer probe available',async t=>{
 const {createServer}=await import('node:http');
 const {createPeerRelay}=await import('../docker/peer-relay.mjs');
 const listen=async fn=>{
   const server=createServer(fn);
   await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
   t.after(()=>{server.closeAllConnections();server.close()});
   return 'http://127.0.0.1:'+server.address().port;
 };
 let attempts=0;
 const peer=await listen((req,res)=>{attempts++;res.writeHead(req.url==='/api/peer'?200:502);res.end('{}')});
 const worker=await listen((req,res)=>res.end(JSON.stringify([{id:'test',url:peer}])));
 const saved={...process.env};
 for(const k of ['WASP_V19_FORCE_LEGACY','WASP_V19_PEER_BACKOFF'])t.after(()=>{
  if(saved[k]===undefined)delete process.env[k];else process.env[k]=saved[k];
 });
 process.env.WASP_V19_FORCE_LEGACY='0';process.env.WASP_V19_PEER_BACKOFF='1';
 const relay=createPeerRelay({worker});
 const base=await listen((req,res)=>relay.handle(req,res));
 const probe=async path=>{const r=await fetch(base+'/_peer/test/api/'+path);await r.text();return r.status};
 assert.equal(await probe('tracks'),502);
 assert.equal(await probe('tracks'),503);
 assert.equal(attempts,1);
 assert.equal(await probe('peer'),200);
 assert.equal(attempts,2);
});
