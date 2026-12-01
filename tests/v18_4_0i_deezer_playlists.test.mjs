import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.js';
import {deezerPlaylist,deezerPlaylistId,deezerSearchPlaylists} from '../src/deezer-playlists.js';

const id='123456789',link='https://www.deezer.com/playlist/'+id;
const song=(n)=>({title:'Song '+n,artist:{name:'Band'}});
const mock=(expectedTotal=240,failFrom=Infinity)=>async input=>{
 const url=new URL(String(input));
 if(url.hostname!=='api.deezer.com')throw Error('Unexpected hostname '+url.hostname);
 if(url.pathname==='/search/playlist')return Response.json({data:[{id,title:'Test Mix',user:{name:'Owner'},nb_tracks:3,picture_medium:'https://e-cdns-images.dzcdn.net/images/cover/a/250x250.jpg'}, {id:123,public:false,title:'Hidden'}, {id:'evil',title:'wrong'}]});
 if(url.pathname==='/playlist/'+id)return Response.json({title:'Test Mix',public:true,nb_tracks:expectedTotal,tracks:{total:expectedTotal,data:Array.from({length:Math.min(25,expectedTotal)},(_,i)=>song(i+1)),next:expectedTotal>25?'https://api.deezer.com/playlist/'+id+'/tracks?index=25':null}});
 if(url.pathname==='/playlist/'+id+'/tracks'){
  const start=+url.searchParams.get('index'),count=Math.min(+url.searchParams.get('limit'),Math.max(0,expectedTotal-start));
  if(start>=failFrom)return new Response('bad',{status:502});
  return Response.json({data:Array.from({length:count},(_,i)=>song(start+i+1)),next:start+count<expectedTotal?'next':null});
 }
 throw Error('Unexpected endpoint: '+url.pathname);
};
const hash=async value=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))).toString('hex');
function setup(){
 const sql=new DatabaseSync(':memory:');
 class Q{constructor(query,args=[]){this.query=query;this.args=args}bind(...a){return new Q(this.query,a)}
  async first(){if(this.query.includes('SUM(created_at > ?1')){const normalized=this.query.replaceAll('?1','?').replaceAll('?2','?').replaceAll('?3','?');return sql.prepare(normalized).get(this.args[0],this.args[1],this.args[0],this.args[2])||null;}return sql.prepare(this.query).get(...this.args)||null}async all(){return {results:sql.prepare(this.query).all(...this.args)}}
  async run(){return {meta:{changes:sql.prepare(this.query).run(...this.args).changes}}}}
 const DB={prepare:s=>new Q(s),batch:async queries=>{sql.exec('BEGIN');try{for(const q of queries)await q.run();sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}};
 const env={DB,ASSETS:{fetch:async()=>new Response('missing',{status:404})},MUSIC:{get:async()=>null,put:async()=>{},delete:async()=>{},list:async()=>({objects:[],truncated:false})}};
 const call=async(path,method='GET',data,token='',extra={})=>{
  const resp=await worker.fetch(new Request('https://wasp.test'+path,{method,headers:{...(token?{cookie:'sid='+token}:{}),...(data!==undefined?{'content-type':'application/json'}:{}),...extra},body:data!==undefined?JSON.stringify(data):undefined}),env,{waitUntil:()=>{}});
  return {status:resp.status,body:await resp.json().catch(()=>null)};
 };
 const login=async(role,user='member')=>{const token=crypto.randomUUID();sql.prepare('INSERT INTO sessions(token,expires,role,user_id) VALUES(?,?,?,?)').run(await hash(token),Date.now()+1e6,role,user);return token};
 return {sql,DB,env,call,login};
}
test('Deezer URL validation is strict, including regional paths and no unsafe redirects',()=>{
 assert.equal(deezerPlaylistId(link),id);
 assert.equal(deezerPlaylistId('https://www.deezer.com/us/playlist/'+id+'?utm=x'),id);
 assert.equal(deezerPlaylistId('http://www.deezer.com/playlist/'+id),null);
 assert.equal(deezerPlaylistId('https://www.deezer.com.evil.example/playlist/'+id),null);
 assert.equal(deezerPlaylistId('https://example.org/?next='+encodeURIComponent(link)),null);
});
test('Deezer playlist search is keyless and excludes private or malformed results',async()=>{
 const calls=[];const data=await deezerSearchPlaylists('My Test',{fetcher:async (...args)=>{calls.push(args);return mock()(args[0])}});
 assert.equal(calls.length,1);assert.match(String(calls[0][0]),/^https:\/\/api\.deezer\.com\/search\/playlist\?/);
 assert.equal(data.length,1);assert.equal(data[0].url,link);assert.match(data[0].sub,/3 songs/);
 assert.equal((await deezerSearchPlaylists('a',{fetcher:()=>{throw Error('should not call')}})).length,0);
});
test('fetches > 200 playlist songs with pagination and retains source order',async()=>{
 const pl=await deezerPlaylist(link,{fetcher:mock(240)});
 assert.equal(pl.meta.total,240);assert.equal(pl.meta.source_total,240);assert.equal(pl.meta.partial,false);
 assert.equal(pl.meta.source_status,'verified');assert.equal(pl.meta.tracks[0].t,'Song 1');assert.equal(pl.meta.tracks[239].t,'Song 240');
 assert.equal(pl.dedupe,'playlist|deezer|'+id);
});
test('partial pagination stays incomplete; private playlists rejected; no hostile URL fetches',async()=>{
 const pl=await deezerPlaylist(link,{fetcher:mock(240,125)});
 assert.equal(pl.meta.total,125);assert.equal(pl.meta.source_total,240);assert.equal(pl.meta.partial,true);
 const privatePl=await deezerPlaylist(link,{fetcher:async()=>Response.json({title:'Secret',public:0})});
 assert.match(privatePl.error,/private/i);
 assert.ok((await deezerPlaylist('https://example.com/playlist/'+id,{fetcher:()=>{throw Error('SSRF')}})).error);
 const empty=await deezerPlaylist(link,{fetcher:async()=>Response.json({title:'Empty Mix',public:true,nb_tracks:0,tracks:{data:[],total:0}})});
 assert.match(empty.error,/no available songs/i);
});
test('public Deezer playlist requests are inserted, deduped, and refreshable with existing admin flow',async()=>{
 const f=setup(),original=globalThis.fetch;
 globalThis.fetch=mock(3);
 try{
  await f.call('/api/site');
  const query=await f.call('/api/deezer/search-playlists?q=Test');assert.equal(query.status,200);assert.equal(query.body[0].url,link);
  const req=await f.call('/api/request','POST',{kind:'playlist',url:link},'',{'X-Visitor':'visitor-12345678'});
  assert.equal(req.status,201,JSON.stringify(req.body));
  const row=f.sql.prepare('SELECT * FROM requests WHERE kind=?').get('playlist');assert.equal(row.dedupe,'playlist|deezer|'+id);
  const meta=JSON.parse(row.meta);assert.equal(meta.total,3);assert.equal(meta.source_status,'verified');
  const dup=await f.call('/api/request','POST',{kind:'playlist',url:link},'',{'X-Visitor':'visitor-12345678'});assert.equal(dup.status,409);
  const admin=await f.login('admin');
  const refreshed=await f.call('/api/admin/requests/'+row.id+'/refresh','POST',{},admin);
  assert.equal(refreshed.status,200,JSON.stringify(refreshed.body));assert.equal(refreshed.body.total,3);
  // Only an administrator can complete the public request. Matched audio stays local.
  for(let i=1;i<=3;i++)f.sql.prepare('INSERT INTO tracks(id,title,artist,album,created_at) VALUES(?,?,?,?,?)').run('local-'+i,'Song '+i,'Band','Album',Date.now());
  const completed=await f.call('/api/admin/requests/'+row.id+'/complete','POST',{confirm_missing:true},admin);
  assert.equal(completed.status,200,JSON.stringify(completed.body));assert.equal(completed.body.status,'done');
  assert.equal(f.sql.prepare('SELECT COUNT(*) n FROM playlist_tracks WHERE playlist_id=?').get(completed.body.playlist_id).n,3);
  // Other peers must retain a safe Deezer request URL when mirroring.
  const origin=crypto.randomUUID();
  f.sql.prepare(`INSERT INTO hive_request_state(origin_id,request_id,status,kind,title,artist,album,image,url,created_at,updated_at,source_url)
    VALUES(?,?, 'active','playlist','Foreign Deezer','','','','https://www.deezer.com/playlist/123456789',?,?,?)`)
    .run(origin,crypto.randomUUID(),Date.now(),Date.now(),'https://remote.example');
  const requests=await f.call('/api/requests');assert.equal(requests.status,200);
  assert.equal(requests.body.find(x=>x.remote&&x.title==='Foreign Deezer').url,link);
 }finally{globalThis.fetch=original;f.sql.close()}
});
test('Deezer user imports use the existing local-first matching and can be refreshed',async()=>{
 const f=setup(),original=globalThis.fetch;globalThis.fetch=mock(3);
 try{
  await f.call('/api/site');
  const user=await f.login('user','member-1');
  f.sql.prepare('INSERT INTO tracks(id,title,artist,album,created_at) VALUES(?,?,?,?,?)').run('loc-1','Song 1','Band','Album',Date.now());
  const response=await f.call('/api/user/spotify-import','POST',{url:link},user);
  assert.equal(response.status,201,JSON.stringify(response.body));assert.equal(response.body.local,1);assert.equal(response.body.missing,2);
  const row=f.sql.prepare('SELECT * FROM spotify_user_imports WHERE id=?').get(response.body.id);
  assert.equal(row.spotify_url,link);assert.equal(row.source_total,3);assert.equal(row.partial,0);
  f.sql.prepare('INSERT INTO tracks(id,title,artist,album,created_at) VALUES(?,?,?,?,?)').run('loc-2','Song 2','Band','Album',Date.now());
  const refreshed=await f.call('/api/user/spotify-imports/'+response.body.id+'/refresh','POST',{},user);
  assert.equal(refreshed.status,200,JSON.stringify(refreshed.body));assert.equal(refreshed.body.local,2);
  assert.equal((await f.call('/api/user/spotify-imports')).status,401);
 }finally{globalThis.fetch=original;f.sql.close()}
});
test('request and admin UI visibly offer both providers without exposing authentication',()=>{
 const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const admin=readFileSync(new URL('../public/admin.html',import.meta.url),'utf8');
 assert.match(app,/data-playlist-provider="deezer"/);assert.match(app,/api\/"\+provider\+"\/search-playlists/);
 assert.match(app,/Spotify or Deezer playlist/);assert.match(admin,/Recreate a Spotify or Deezer playlist/);
});
