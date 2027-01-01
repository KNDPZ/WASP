import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {adminAds,guestAds,validateAds} from '../src/guest-ads.mjs';
import {compareVersions} from '../src/release-updates.js';
import {socialApi} from '../src/social-profiles.js';
import {collectionResponse} from '../src/v19-collections.mjs';

function fixture(){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE settings(key TEXT PRIMARY KEY,value);
    CREATE TABLE playlists(id PRIMARY KEY,name,cover_v,created_at);
    CREATE TABLE user_accounts(id PRIMARY KEY,username);
    CREATE TABLE user_playlists(id PRIMARY KEY,user_id,name,cover_v,cover_mode,created_at,is_public);
    CREATE TABLE playlist_tracks(playlist_id,track_id,added_at);
    CREATE TABLE user_playlist_tracks(playlist_id,track_id,added_at);
    CREATE TABLE peer_catalogue_chunks(peer_id,kind,shard,body);`);
  const db={prepare(sql){const st=sqlite.prepare(sql);let args=[];return {
    bind(...values){args=values;return this;},async all(){return {results:st.all(...args)};},
    async first(){return st.get(...args);},async run(){return st.run(...args);}
  };}};
  return {sqlite,db};
}
const req=(path,settings)=>new Request('https://wasp.example'+path,settings);
test('guest ad defaults, admin persistence and both signed roles',async()=>{
  const {db}=fixture();
  assert.equal((await (await adminAds(req('/'),db)).json()).guestNotice,true);
  const cfg=validateAds({enabled:true,guestNotice:true,worker:'/* provider */',tags:[{title:'Test',code:'<script src="https://provider.example/tag.js"></script>'}]});
  const saved=await adminAds(req('/',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(cfg)}),db);
  assert.equal(saved.status,200);
  assert.equal((await (await guestAds(req('/api/ads/guest'),db,null)).json()).slots,1);
  assert.match(await (await guestAds(req('/api/ads/frame/0'),db,null)).text(),/provider.example/);
  for(const role of ['user','admin']){
    for(const path of ['/api/ads/frame/0','/api/ads/provider-worker.js']){
      assert.equal((await guestAds(req(path),db,{role})).status,404);
    }
    const res=await guestAds(req('/api/ads/guest'),db,{role});
    assert.match(res.headers.get('cache-control'),/no-store/);
    assert.equal((await res.json()).enabled,false);
  }
  const invalid=await adminAds(req('/',{method:'PUT',headers:{origin:'https://bad.example','Content-Type':'application/json'},body:'{}'}),db);
  assert.equal(invalid.status,403);
  assert.deepEqual(await (await adminAds(req('/'),db)).json(),cfg);
});
test('chronological server feed spans pages and private rows stay hidden',async()=>{
  const {db,sqlite}=fixture();
  sqlite.exec("INSERT INTO user_accounts VALUES('a','Alpha'); INSERT INTO user_playlists VALUES('private','a','Private',0,'',999,0)");
  for(let i=1;i<=13;i++){
    sqlite.prepare('INSERT INTO playlists VALUES(?,?,0,?)').run('s'+i,'Server',2*i);
    sqlite.prepare("INSERT INTO user_playlists VALUES(?,'a','Public',0,'',?,1)").run('u'+i,2*i+1);
  }
  const context={revision:'v',policy:{rules:[]},hive:false,session:null};
  const items=[];let offset=0,token='';
  do{
    const url=new URL('https://wasp.example/?'+new URLSearchParams({scope:'server',offset,token}));
    const data=await (await collectionResponse(url,db,context)).json();
    items.push(...data.items);offset=data.next;token=data.token;
  }while(offset);
  assert.deepEqual(items.map(p=>p.created_at),Array.from({length:26},(_,i)=>27-i));
  assert.equal(items[0].username,'Alpha');assert.equal(items[0].user_id,'a');
});
test('top thirty uses only public counts and search still returns a ranked user',async()=>{
  const {db,sqlite}=fixture();
  for(let i=0;i<33;i++){
    const id='u'+i;sqlite.prepare('INSERT INTO user_accounts VALUES(?,?)').run(id,'Member'+i);
    sqlite.prepare("INSERT INTO user_playlists VALUES(?,?,?,0,'',1,?)").run('p'+i,id,'List',i===32?0:1);
  }
  sqlite.exec("INSERT INTO user_playlists VALUES('extra','u7','Extra',0,'',2,1)");
  async function read(path){const r=req('/api/social/'+path);return (await socialApi(r,{DB:db},new URL(r.url),null)).json();}
  const top=(await read('contributors')).users;assert.equal(top.length,30);assert.equal(top[0].username,'Member7');
  assert.equal(top[0].public_playlists,2);assert.ok(!top.some(u=>u.id==='u32'));
  assert.equal((await read('users?query=Member7')).users[0].id,'u7');
});
test('maintenance release sorting h, h0, h1, i',()=>{
 for(const [a,b] of [['19.3.1h','19.3.1h0'],['19.3.1h0','19.3.1h1'],['19.3.1h1','19.3.1i']])assert.equal(compareVersions(a,b),-1);
});
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('worker checks current session on push and before showing a notification',async()=>{
  let enabled=true,providerCalls=0,notifications=0;
  class Registration{async showNotification(){notifications++;}}
  const registered=new Map(),api={};
  api.addEventListener=(name,fn)=>registered.set(name,fn);
  const registration=new Registration();
  const context={self:api,ServiceWorkerRegistration:Registration,fetch:async()=>Response.json({enabled}),
    importScripts(){api.addEventListener('push',async()=>{providerCalls++;await registration.showNotification('Test');});}};
  vm.runInNewContext(readFileSync(new URL('../public/sw.js',import.meta.url),'utf8'),context);
  async function push(){let pending;registered.get('push')({waitUntil(p){pending=p;}});await pending;}
  await push();enabled=false;await push();await registration.showNotification('Late');
  assert.equal(providerCalls,1);assert.equal(notifications,1);
});
