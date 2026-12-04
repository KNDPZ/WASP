import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';

function setup(){
  const sql=new DatabaseSync(':memory:');
  class Q{constructor(s,args=[]){this.s=s;this.args=args}bind(...args){return new Q(this.s,args)}
    async first(){if(this.s.includes('SUM(created_at > ?1')){const normalized=this.s.replaceAll('?1','?').replaceAll('?2','?').replaceAll('?3','?');return sql.prepare(normalized).get(this.args[0],this.args[1],this.args[0],this.args[2])||null;}return sql.prepare(this.s).get(...this.args)||null}
    async all(){return {results:sql.prepare(this.s).all(...this.args)}}
    async run(){return {meta:{changes:sql.prepare(this.s).run(...this.args).changes}}}}
  const DB={prepare:s=>new Q(s),batch:async commands=>{sql.exec('BEGIN');try{for(const q of commands)await q.run();sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e;}}};
  const env={DB,ASSETS:{fetch:async()=>new Response('missing',{status:404})},MUSIC:{get:async()=>null,put:async()=>{},delete:async()=>{},list:async()=>({objects:[]})}};
  const call=async(path,method='GET',data,token='',extra={})=>{
    const res=await worker.fetch(new Request('https://wasp.test'+path,{method,headers:{...(token?{cookie:'sid='+token}:{}),...(data!==undefined?{'content-type':'application/json'}:{}),...extra},body:data!==undefined?JSON.stringify(data):undefined}),env,{waitUntil:()=>{}});
    return {status:res.status,body:await res.json().catch(()=>null)};
  };
  const login=async(role,userId)=>{
    const token=crypto.randomUUID(),digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
    const hash=Buffer.from(digest).toString('hex');
    sql.prepare('INSERT INTO sessions(token,expires,role,user_id) VALUES(?,?,?,?)').run(hash,Date.now()+1000000,role,userId||null);
    return token;
  };
  return {sql,env,call,login};
}
const sha=async value=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))).toString('hex');
function seedImport(f,{user='__wasp_admin__',id,track='Hold on',artist='Band'}){
  const pid=crypto.randomUUID(),now=Date.now();
  f.sql.prepare('INSERT INTO user_playlists(id,user_id,name,is_public,created_at) VALUES(?,?,?,0,?)').run(pid,user,'Draft '+id,now);
  f.sql.prepare(`INSERT INTO spotify_user_imports(id,user_id,playlist_id,spotify_url,tracks_json,total,partial,missing,missing_json,updated_at,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(id,user,pid,'https://open.spotify.com/playlist/'+id.padEnd(22,'A'),JSON.stringify([{t:track,a:artist}]),1,0,1,JSON.stringify([{t:track,a:artist,request_index:0}]),now,now);
  return pid;
}
function seedRequests(f,voter,count,at=Date.now()){
  const insert=f.sql.prepare(`INSERT INTO requests(id,kind,title,artist,dedupe,voter,ip,created_at) VALUES(?,?,?,?,?,?,?,?)`);
  for(let i=0;i<count;i++)insert.run(crypto.randomUUID(),'song','other-'+i,'x',crypto.randomUUID(),voter,'seed',at);
}

test('admin can hold more than 50 unfinished imports and recover all drafts; ordinary users remain scoped',async()=>{
 const f=setup();try{
  await f.call('/api/site');const admin=await f.login('admin'),user=await f.login('user','member-1');
  await f.call('/api/user/spotify-imports','GET',undefined,admin);
  for(let i=0;i<55;i++)seedImport(f,{id:'admin-'+i});
  const res=await f.call('/api/user/spotify-imports','GET',undefined,admin);
  assert.equal(res.status,200);assert.equal(res.body.length,55);
  assert.equal(res.body.every(row=>row.state==='draft'),true);
  const outsider=await f.call('/api/user/spotify-imports','GET',undefined,user);
  assert.equal(outsider.status,200);assert.equal(outsider.body.length,0);
  assert.equal((await f.call('/api/user/spotify-imports')).status,401);
 }finally{f.sql.close()}
});

test('admin missing-song request bypasses quotas; ordinary user and unauthenticated callers do not',async()=>{
 const f=setup();try{
  await f.call('/api/site');const admin=await f.login('admin'),user=await f.login('user','member-1');
  await f.call('/api/user/spotify-imports','GET',undefined,admin);
  seedImport(f,{id:'admin-import',track:'Unreleased Admin Song'});
  seedImport(f,{user:'member-1',id:'user-import',track:'Unreleased User Song'});
  seedRequests(f,await sha('spotify-import:member-1'),10);
  const denied=await f.call('/api/user/spotify-imports/user-import/request','POST',{title:'Unreleased User Song',artist:'Band'},user);
  assert.equal(denied.status,429,JSON.stringify(denied.body));
  const allowed=await f.call('/api/user/spotify-imports/admin-import/request','POST',{title:'Unreleased Admin Song',artist:'Band'},admin);
  assert.equal(allowed.status,200,JSON.stringify(allowed.body));assert.equal(allowed.body.requested,1);
  const again=await f.call('/api/user/spotify-imports/admin-import/request','POST',{title:'Unreleased Admin Song',artist:'Band'},admin);
  assert.equal(again.status,200);assert.equal(again.body.already_requested,true);
  const deniedCross=await f.call('/api/user/spotify-imports/admin-import/request','POST',{title:'Unreleased Admin Song',artist:'Band'},user);
  assert.equal(deniedCross.status,404);
 }finally{f.sql.close()}
});

test('administrator playlist-draft completion publishes to manageable server playlists',async()=>{
 const f=setup();try{
  await f.call('/api/site');const admin=await f.login('admin');
  await f.call('/api/user/spotify-imports','GET',undefined,admin);
  const pid=seedImport(f,{id:'complete-test'});
  const r=await f.call('/api/user/spotify-imports/complete-test/complete','POST',{confirm_partial:true},admin);
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.promoted,true);
  assert.ok(f.sql.prepare('SELECT id FROM playlists WHERE id=?').get(r.body.server_playlist_id));
  assert.equal(f.sql.prepare('SELECT id FROM user_playlists WHERE id=?').get(pid),undefined);
  assert.equal(f.sql.prepare('SELECT id FROM spotify_user_imports WHERE id=?').get('complete-test'),undefined);
  const p=await f.call('/api/playlists');assert.equal(p.status,200);assert.ok(p.body.find(x=>x.id===r.body.server_playlist_id));
 }finally{f.sql.close()}
});

test('admin console provides direct Spotify import workflow and versioned Docker name',()=>{
 const html=readFileSync(new URL('../public/admin.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../public/admin.js',import.meta.url),'utf8');
 const compose=readFileSync(new URL('../docker-compose.yml',import.meta.url),'utf8');
 assert.match(html,/id="plTabRecreate"/);assert.match(html,/id="plAdminSpotifyForm"/);
 assert.match(js,/if \(k === 'playlists'\) showPlaylistSubtab/);
 assert.match(js,/plAdminSpotifyDrafts/);assert.match(js,/\/api\/user\/spotify-imports/);
 assert.match(js,/\/complete/);assert.match(js,/\/candidates/);
 assert.match(compose,/container_name: wasp-v16-staging/); // preserve Portainer's deployed identity across versions
 assert.match(compose,/wasp-v16-local-state:/,'persistent state volume remains the same');
});

test('ordinary song request limits remain, but signed-in administrator can request after public queue limit',async()=>{
 const f=setup();const original=globalThis.fetch;
 globalThis.fetch=async url=>{
   const target=String(url);
   if(target.includes('api.deezer.com/track/'))return Response.json({title:'Never Played Before',artist:{name:'Unique Band'},album:{title:'Unreleased'}});
   throw Error('Unexpected external fetch: '+target);
 };
 try{
   await f.call('/api/site');const admin=await f.login('admin');
   seedRequests(f,'another-user',501);
   const data={kind:'song',id:'12345678'};
   const header={'X-Visitor':'visitor-12345678'};
   const guest=await f.call('/api/request','POST',data,'',header);
   assert.equal(guest.status,429,JSON.stringify(guest.body));
   const accepted=await f.call('/api/request','POST',data,admin,header);
   assert.equal(accepted.status,201,JSON.stringify(accepted.body));
   assert.equal(accepted.body.ok,true);
   const duplicate=await f.call('/api/request','POST',data,admin,header);
   assert.equal(duplicate.status,409,'admin must still obey duplicate-request prevention');
   const forged=await f.call('/api/request','POST',{kind:'song',id:'12345679'},'',{'X-Visitor':'admin-12345678'});
   assert.equal(forged.status,429,'visitor name must not grant admin privileges');
 }finally{globalThis.fetch=original;f.sql.close()}
});

test('admin can create an 11th concurrent Spotify playlist draft; regular user remains capped at ten',async()=>{
 const f=setup(),before=globalThis.fetch;
 const spotifyId='7LQWEN3CgFCE9Q2gZ5Q7Zv';
 globalThis.fetch=async input=>{
   const u=String(input);
   if(u.startsWith('https://open.spotify.com/oembed?'))return Response.json({title:'New imported mix'});
   if(u===`https://open.spotify.com/embed/playlist/${spotifyId}`)return new Response(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({entity:{name:'New imported mix',trackCount:1},trackList:[{title:'Unreleased Extra Song',subtitle:'Test Band'}]})}</script>`);
   throw Error('Unexpected external fetch '+u);
 };
 try{
   await f.call('/api/site');const admin=await f.login('admin'),user=await f.login('user','member-1');
   await f.call('/api/user/spotify-imports','GET',undefined,admin);
   for(let i=0;i<10;i++){
     seedImport(f,{id:'admin-existing-'+i});
     seedImport(f,{user:'member-1',id:'user-existing-'+i});
   }
   const uri={url:`https://open.spotify.com/playlist/${spotifyId}`};
   const denied=await f.call('/api/user/spotify-import','POST',uri,user);
   assert.equal(denied.status,429,JSON.stringify(denied.body));
   const accepted=await f.call('/api/user/spotify-import','POST',uri,admin);
   assert.equal(accepted.status,201,JSON.stringify(accepted.body));
   assert.equal(f.sql.prepare('SELECT COUNT(*) AS n FROM spotify_user_imports WHERE user_id=?').get('__wasp_admin__').n,11);
 }finally{globalThis.fetch=before;f.sql.close()}
});
