import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {peerHealth,healthWrite,registrationGuard} from '../src/v19-peer-recovery.mjs';
import {v19Configuration} from '../src/v19-performance.js';
import {artMissCache} from '../public/v19-network.mjs';
import {createPeerRelay} from '../docker/peer-relay.mjs';

const flags={WASP_V19_PEER_RECOVERY:'1',WASP_V19_PEER_BACKOFF:'1',WASP_V19_FORCE_LEGACY:'0'};
test('recovery requires explicit activation, backoff and no legacy override',()=>{
 const enabled=e=>v19Configuration(e).features.peerRecovery.enabled;
 assert(enabled(flags));
 for(const key of Object.keys(flags))assert(!enabled({...flags,[key]:undefined}));
 assert(!enabled({...flags,WASP_V19_FORCE_LEGACY:'1'}));
});
test('registry health respects errors and HIVE freshness boundary',()=>{
 const now=100000000;
 assert.equal(peerHealth({},now),'unverified');
 assert.equal(peerHealth({last_ok:now,last_error:'x'},now),'unavailable');
 assert.equal(peerHealth({last_ok:now-86400001},now),'stale');
 assert.equal(peerHealth({last_ok:now-86400000},now),'healthy');
});
test('community updates respect current permission, origin and prior verification',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE settings(key,value);CREATE TABLE user_peer_permissions(user_id,enabled);
 CREATE TABLE user_published_peers(id,url,user_id,last_checked,last_ok,last_error,track_count);
 CREATE TABLE peers(id,url,last_ok,last_error,track_count);
 INSERT INTO user_peer_permissions VALUES(1,1);
 INSERT INTO user_published_peers VALUES('p','origin',1,2,2,NULL,5);
 INSERT INTO peers VALUES('p','admin',1,NULL,7)`);
 const DB={prepare:q=>({bind:(...args)=>()=>db.prepare(q).all(...args)})};
 const p={id:'p',url:'origin',community:true};
 const row=()=>db.prepare('SELECT * FROM user_published_peers').get();
 healthWrite(DB,p,false)();
 assert.equal(row().last_error,'Catalogue sync failed');
 registrationGuard(DB,p)();
 healthWrite(DB,p,true,9,10)();
 assert.equal(row().last_ok,10);assert.equal(row().track_count,9);assert.equal(row().last_error,null);
 assert.equal(db.prepare('SELECT track_count FROM peers').get().track_count,7);
 assert.throws(registrationGuard(DB,{...p,url:'changed'}));
 for(const sql of ['UPDATE user_peer_permissions SET enabled=0',
 "UPDATE user_peer_permissions SET enabled=1;UPDATE user_published_peers SET last_error='denied'",
 'UPDATE user_published_peers SET last_ok=NULL,last_error=NULL']){
  db.exec(sql);const before=row();
  assert.throws(registrationGuard(DB,p),/malformed JSON/);
  healthWrite(DB,p,true,22)();assert.deepEqual(row(),before);
 }
 db.close();
});
test('queued art misses expire, respect revisions and cap memory',()=>{
 let now=10;const cache=artMissCache(()=>now),key='/art/artist?name=A';
 assert(cache.failed(key));assert(cache.deferred(key));assert(!cache.deferred(key+'&v=1'));
 now+=45000;assert(!cache.deferred(key));assert(!cache.failed('/audio/song'));
 assert(cache.failed('/_peer/p/art/album?id=2'));
 cache.failed(key);cache.loaded(key);assert(!cache.deferred(key));
 cache.failed(key);for(let i=0;i<256;i++)cache.failed(key+i);
 assert(!cache.deferred(key));
});
test('cooldowns stay scoped and playback checks registration again after revoke and restore',async t=>{
 for(const [k,v] of Object.entries(flags)){const prev=process.env[k];process.env[k]=v;t.after(()=>{if(prev===undefined)delete process.env[k];else process.env[k]=prev;});}
 async function serve(handler){
  const s=http.createServer(handler);
  await new Promise(r=>s.listen(0,'127.0.0.1',r));
  t.after(()=>{s.closeAllConnections();s.close();});
  return 'http://127.0.0.1:'+s.address().port;
 }
 let registered=true,allowed=true,hits=0,plays=0;
 const url=await serve((q,r)=>{
  if(q.url==='/api/peer-plays'){hits++;r.writeHead(503);}
  if(q.url==='/audio/song')plays++;
  r.end('ok');
 });
 const worker=await serve((q,r)=>r.end(JSON.stringify(q.url==='/api/network/peers'?
  (registered?[{id:'p',url}]:[]):{allowed,known:true})));
 const relay=createPeerRelay({worker,scannerSecret:'test'});
 const base=await serve((q,r)=>relay.handle(q,r));
 const get=async path=>{const r=await fetch(base+'/_peer/p/'+path);await r.text();return r.status;};
 assert.equal(await get('api/peer-plays'),503);assert.equal(await get('api/peer-plays'),503);assert.equal(hits,1);
 assert.equal(await get('api/catalog-version'),200);
 assert.equal(await get('audio/song'),200);
 registered=false;assert.equal(await get('audio/song'),404);
 registered=true;allowed=false;assert.equal(await get('audio/song'),451);
 allowed=true;assert.equal(await get('audio/song'),200);assert.equal(plays,2);
});
