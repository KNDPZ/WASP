import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.js';
import {readFileSync} from 'node:fs';

function fixture(){
  const sql=new DatabaseSync(':memory:');
  class Q{constructor(query,args=[]){this.query=query;this.args=args}bind(...args){return new Q(this.query,args)}
    async first(){return sql.prepare(this.query).get(...this.args)||null}
    async all(){return {results:sql.prepare(this.query).all(...this.args)}}
    async run(){const r=sql.prepare(this.query).run(...this.args);return {meta:{changes:r.changes}}}}
  const DB={prepare:q=>new Q(q),batch:async list=>{sql.exec('BEGIN');try{for(const q of list)await q.run();sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}};
  const env={DB,ASSETS:{fetch:async()=>new Response('Missing',{status:404})},MUSIC:{put:async()=>{},get:async()=>null,delete:async()=>{},list:async()=>({objects:[],truncated:false})}};
  const api=async(path,method='GET',payload,cookie='')=>{
    const resp=await worker.fetch(new Request('https://wasp.test'+path,{method,headers:{...(cookie?{cookie}:{}),...(payload!==undefined?{'content-type':'application/json'}:{})},body:payload!==undefined?JSON.stringify(payload):undefined}),env,{});
    return {status:resp.status,body:await resp.json().catch(()=>null),cookie:resp.headers.get('set-cookie')?.split(';')[0]||''};
  };
  return {sql,api};
}
const spotifyId='7LQWEN3CgFCE9Q2gZ5Q7Zv';
async function setup(){
  const setup=fixture();const {sql,api}=setup;
  await api('/api/site');
  const reg=await api('/api/register','POST',{username:'playlistowner',password:'correct-horse-123',confirm:'correct-horse-123'});
  assert.equal(reg.status,201,JSON.stringify(reg.body));
  const login=await api('/api/login','POST',{id:'playlistowner',password:'correct-horse-123'});
  assert.ok(login.cookie);const owner=login.cookie;
  sql.prepare('INSERT INTO tracks(id,title,artist,album,created_at) VALUES(?,?,?,?,?)').run('local-fuzzy','Dear Agony (Acoustic)','Breaking Benjamin','Dear Agony',Date.now());
  sql.prepare('INSERT INTO peers(id,url,name,added_at) VALUES(?,?,?,?)').run('remote-peer','https://remote.example','Remote',Date.now());
  sql.prepare('INSERT INTO peer_catalogue_chunks(peer_id,kind,shard,body) VALUES(?,?,?,?)').run('remote-peer','tracks',0,JSON.stringify([
    {id:'remote-fuzzy',title:'Without You (Acoustic Version)',artist:'Breaking Benjamin',album:'Dear Agony'},
    {id:'remote-other',title:'Entirely Different',artist:'Somebody Else',album:'Misc'}
  ]));
  const created=await api('/api/user/spotify-import','POST',{url:`https://open.spotify.com/playlist/${spotifyId}`},owner);
  assert.equal(created.status,201,JSON.stringify(created.body));assert.equal(created.body.missing,2);
  return {...setup,owner,id:created.body.id,playlist:created.body.playlist_id};
}
function spotifyMock(input){
  const url=String(input);
  if(url.startsWith('https://open.spotify.com/oembed?'))return Response.json({title:'Missing Mix'});
  if(url===`https://open.spotify.com/embed/playlist/${spotifyId}`){
    return new Response(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({entity:{name:'Missing Mix'},trackList:[
      {title:'Dear Agony',subtitle:'Breaking Benjamin'},
      {title:'Without You',subtitle:'Breaking Benjamin'}
    ]})}</script>`,{headers:{'content-type':'text/html'}});
  }
  throw new Error('No external network in test');
}

test('Potential matches: owner reviews a near local match, selects it, refreshes without losing it, then finishes',async()=>{
  const old=globalThis.fetch;globalThis.fetch=async input=>spotifyMock(input);
  try{
    const {sql,api,owner,id,playlist}=await setup();
    const missing=await api(`/api/user/spotify-imports/${id}/missing`,'GET',undefined,owner);
    assert.equal(missing.status,200);assert.deepEqual(missing.body.songs.map(s=>s.request_index),[0,1]);
    const suggestions=await api(`/api/user/spotify-imports/${id}/candidates`,'POST',{index:0,query:''},owner);
    assert.equal(suggestions.status,200,JSON.stringify(suggestions.body));
    assert.ok(suggestions.body.candidates.some(c=>c.id==='local-fuzzy'&&!c.peer));
    const chosen=await api(`/api/user/spotify-imports/${id}/choose`,'POST',{index:0,id:'local-fuzzy',origin:''},owner);
    assert.equal(chosen.status,200,JSON.stringify(chosen.body));assert.equal(chosen.body.local,1);assert.equal(chosen.body.missing,1);
    assert.equal(sql.prepare('SELECT COUNT(*) n FROM user_playlist_tracks WHERE playlist_id=?').get(playlist).n,1);
    const refreshed=await api(`/api/user/spotify-imports/${id}/refresh`,'POST',{},owner);
    assert.equal(refreshed.status,200,JSON.stringify(refreshed.body));assert.equal(refreshed.body.local,1);
    assert.equal(sql.prepare('SELECT COUNT(*) n FROM user_playlist_tracks WHERE playlist_id=? AND track_id=?').get(playlist,'local-fuzzy').n,1);
    assert.deepEqual(JSON.parse(sql.prepare('SELECT manual_matches_json m FROM spotify_user_imports WHERE id=?').get(id).m),{'0':{id:'local-fuzzy',origin:''}});
    assert.equal((await api(`/api/user/spotify-imports/${id}/complete`,'POST',{},owner)).status,409);
  }finally{globalThis.fetch=old;}
});

test('Potential matches: peer selection saves a playable peer reference, persists on refresh; rejects forged selection and cross-user access',async()=>{
  const old=globalThis.fetch;globalThis.fetch=async input=>spotifyMock(input);
  try{
    const {sql,api,owner,id,playlist}=await setup();
    const suggestions=await api(`/api/user/spotify-imports/${id}/candidates`,'POST',{index:1,query:''},owner);
    assert.equal(suggestions.status,200);assert.ok(suggestions.body.candidates.some(c=>c.id==='remote-fuzzy'&&c.peer));
    const unauthorized=await api(`/api/user/spotify-imports/${id}/choose`,'POST',{index:1,id:'remote-fuzzy',origin:'https://remote.example'});
    assert.equal(unauthorized.status,401);
    const bad=await api(`/api/user/spotify-imports/${id}/choose`,'POST',{index:1,id:'fake-track',origin:'https://remote.example'},owner);
    assert.equal(bad.status,409);
    const invalid=await api(`/api/user/spotify-imports/${id}/candidates`,'POST',{index:2000,query:''},owner);
    assert.equal(invalid.status,400);
    const chosen=await api(`/api/user/spotify-imports/${id}/choose`,'POST',{index:1,id:'remote-fuzzy',origin:'https://remote.example'},owner);
    assert.equal(chosen.status,200,JSON.stringify(chosen.body));assert.equal(chosen.body.peer,1);assert.equal(chosen.body.missing,1);
    assert.equal(sql.prepare("SELECT COUNT(*) n FROM user_playlist_tracks WHERE playlist_id=? AND track_id LIKE 'peer:%'").get(playlist).n,1);
    const refreshed=await api(`/api/user/spotify-imports/${id}/refresh`,'POST',{},owner);
    assert.equal(refreshed.body.peer,1);
    const second=await api('/api/register','POST',{username:'otherowner',password:'other-pass-456',confirm:'other-pass-456'});
    assert.equal(second.status,201);const other=(await api('/api/login','POST',{id:'otherowner',password:'other-pass-456'})).cookie;
    assert.equal((await api(`/api/user/spotify-imports/${id}/candidates`,'POST',{index:0,query:''},other)).status,404);
    assert.equal((await api(`/api/user/spotify-imports/${id}/choose`,'POST',{index:0,id:'local-fuzzy',origin:''},other)).status,404);
  }finally{globalThis.fetch=old;}
});

test('potential match UI exposes review, search and explicit manual choice',()=>{
 const js=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 assert.ok(js.includes('data-missing-action="potential"'));
 assert.match(js,/data-potential-choose/);
 assert.ok(js.includes('/choose'));
 assert.match(js,/Use this song/);
});
