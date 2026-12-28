import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixture} from './delta-fixture.mjs';
import {restorePage} from '../public/v19-delta.mjs';
import {v19Configuration} from '../src/v19-performance.js';
const hash=x=>createHash('sha256').update(x).digest('hex');
const boot='/api/v19/bootstrap?limit=12';
function headers(prior){
 const h={'X-WASP-Delta':'1'};
 if(prior)h['X-WASP-Base']=[prior.scope,prior.checksum,[...prior.page.tracks,...prior.page.playlists].map(t=>hash(JSON.stringify(t)).slice(0,32)).join('')].join('.');
 return h;
}
const seed=async f=>(await f.call(boot,headers())).json();
test('independent activation, capability gates and previous client compatibility',async()=>{
 const f=fixture();
 assert.equal(v19Configuration().features.browserDeltaCache.enabled,false);
 for(const k of ['QUERY_APIS','SEARCH_APIS','FAST_HOME','BROWSER_DELTA_CACHE','FORCE_LEGACY']){
  assert.equal(v19Configuration({...f.config,['WASP_V19_'+k]:k==='FORCE_LEGACY'?'1':'0'}).features.browserDeltaCache.enabled,false);
 }
 assert.equal((await (await f.call('/api/v19/capabilities')).json()).resources.browserDeltaCache,true);
 assert.equal((await (await f.call(boot)).json()).delta,undefined);
 f.config.WASP_V19_BROWSER_DELTA_CACHE='0';
 assert.equal((await seed(f)).delta,undefined);
});
test('validated response is smaller and reconstructs exact bootstrap',async()=>{
 const f=fixture(),one=await seed(f),r=await f.call(boot,headers(one)),two=await r.json();
 assert.equal(r.headers.get('x-wasp-cache'),'validated');
 assert.equal(r.headers.get('cache-control'),'private, no-store');
 assert.ok(JSON.stringify(two).length<JSON.stringify(one.page).length);
 assert.deepEqual(await restorePage(two,one),one.page);
});
test('insert, delete, reorder, unversioned play update, playlist rename and tombstones',async()=>{
 const f=fixture(),one=await seed(f);
 f.db.exec("DELETE FROM tracks WHERE id='song-65';UPDATE tracks SET plays=23 WHERE id='song-67'; INSERT INTO tracks VALUES('new','New','New',NULL,'New',1,0,0,200); UPDATE playlists SET name='Renamed';UPDATE settings SET value='rev2' WHERE key='catalog_revision'");
 const r=await f.call(boot,headers(one)),two=await r.json();
 assert.equal(r.headers.get('x-wasp-cache'),'delta');assert.ok(two.removed.length>=2);
 const page=await restorePage(two,one);
 assert.equal(page.revision,'rev2');assert.equal(page.tracks[0].id,'new');
 assert.deepEqual(page,await (await f.call(boot)).json());
 f.db.exec("UPDATE tracks SET plays=30 WHERE id='new'");
 const changed=await (await f.call(boot,headers({...one,page,checksum:two.checksum}))).json();
 assert.equal(changed.unchanged,undefined);
});
test('account changes, logout and policy revocations force a fresh snapshot',async()=>{
 const f=fixture(),guest=await seed(f);
 f.db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(hash('fixture'),'user','u',Date.now()+60000);
 const member=await (await f.call(boot,{...headers(guest),cookie:'sid=fixture'})).json();
 assert.notEqual(member.scope,guest.scope);assert.ok(member.page);
 assert.ok((await (await f.call(boot,headers(member))).json()).page);
 f.db.exec("INSERT INTO delist_rules VALUES('1','artist','artist 4','','Artist 4','',123,1)");
 const hidden=await (await f.call(boot,headers(guest))).json();
 assert.notEqual(hidden.scope,guest.scope);assert.ok(hidden.page.tracks.every(t=>t.artist!=='Artist 4'));
});
test('malformed base, corruption and excluded endpoints',async()=>{
 const f=fixture(),one=await seed(f);
 assert.ok((await (await f.call(boot,{...headers(),'X-WASP-Base':'x'.repeat(4000)})).json()).page);
 const reply=await (await f.call(boot,headers(one))).json();
 one.page.tracks[0].title='corrupt';await assert.rejects(restorePage(reply,one),/checksum/);
 for(const path of ['search?q=Song','resolve?id=song-1','hive-search?q=Song','status','capabilities']){
  assert.equal((await f.call('/api/v19/'+path,headers())).headers.get('x-wasp-cache'),null);
 }
});
test('invalid cursors and oversized pages retain their HTTP errors',async()=>{
 const f=fixture();
 for(const q of ['limit=101','cursor=invalid']){
  const r=await f.call('/api/v19/tracks?'+q,headers());
  assert.equal(r.status,400);assert.equal(r.headers.get('x-wasp-cache'),null);
 }
});
test('storage denied, offline rejection, reconnect and disabled client',async t=>{
 const d=await import('../public/v19-delta.mjs?denied');
 globalThis.location={origin:'http://127.0.0.1'};
 globalThis.indexedDB={open(){throw Error('denied');}};
 t.after(()=>{delete globalThis.location;delete globalThis.indexedDB;});
 d.configureDelta(true);
 await assert.rejects(d.pageRequest(boot,async()=>{throw Error('offline');}),/offline/);
 const f=fixture(),fresh=async h=>{assert.deepEqual(h,{});return (await f.call(boot,h)).json();};
 assert.equal((await d.pageRequest(boot,fresh)).tracks.length,12);
 d.configureDelta(false);
 assert.equal((await d.pageRequest(boot,fresh)).tracks.length,12);
});
test('quota failure does not break fresh reads and reset rejects an in-flight response',async t=>{
 const d=await import('../public/v19-delta.mjs?quota');
 globalThis.location={origin:'http://127.0.0.1'};
 let writes=0;
 globalThis.indexedDB={open(){
  const o={result:{transaction(store,mode){
   if(mode==='readwrite'){writes++;throw Error('quota');}
   const tx={objectStore:()=>({get:()=>({result:undefined})})};
   queueMicrotask(()=>tx.oncomplete());return tx;
  }}};
  queueMicrotask(()=>o.onsuccess());return o;
 }};
 t.after(()=>{delete globalThis.location;delete globalThis.indexedDB;});
 d.configureDelta(true);
 const f=fixture(),read=async h=>(await f.call(boot,h)).json();
 assert.equal((await d.pageRequest(boot,read)).tracks.length,12);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(writes,1);
 await assert.rejects(d.pageRequest(boot,async h=>{d.resetDelta();return read(h);}),/Session changed/);
});
