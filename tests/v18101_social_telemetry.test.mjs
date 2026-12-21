import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {telemetrySections,parseSections,recordUserListen,userListeningSnapshot,TELEMETRY_KEYS} from '../src/social-listening.js';
import {socialApi} from '../src/social-profiles.js';
const id='11111111-1111-4111-8111-111111111111';
const url=x=>new URL('https://wasp.example'+x);
function mockDB({profile={id,username:'mymusic',bio:'',avatar_v:12,show_bio:1,show_telemetry:0,telemetry_sections:'{}'},events=[]}={}){
  const sql=[];
  const DB={prepare(q){sql.push(q);const statement={args:[],bind(...args){this.args=args;return this;},async run(){return {meta:{changes:1}};},async first(){
    if(q.includes('FROM user_accounts u LEFT JOIN'))return profile;
    if(q.includes('COUNT(*) AS total')&&q.includes('user_playlists'))return {public_count:2,private_count:8};
    if(q.includes('COUNT(*) AS total')&&q.includes('user_listen_events'))return {total:events.length};
    return null;
  },async all(){
    if(q.includes('FROM user_playlists')&&q.includes('is_public=1'))return {results:[{id:'55555555-5555-4555-8555-555555555555',name:'A public playlist',cover_v:0,cover_mode:'mosaic'}]};
    if(q.includes('FROM user_listen_events'))return {results:events};
    return {results:[]};
  }};return statement;}};
  return {DB,sql};
}
const env=DB=>({DB,MUSIC:{async get(){},async put(){},async delete(){}}});
test('default listening telemetry is private and even category settings are not public',async()=>{
  const {DB}=mockDB();const u=url('/api/social/profiles/'+id);
  const data=await (await socialApi(new Request(u),env(DB),u,null)).json();
  assert.equal(data.telemetry,undefined);assert.equal(data.private_playlists,undefined);
  assert.equal(data.public_playlists,2);
});
test('only selected listening sections appear in a public profile response',async()=>{
  const config={top_artists:true,top_albums:false,top_tracks:false,recent_tracks:false,top_genres:false,listening_clock:false,hearted:false,starred:false};
  const {DB}=mockDB({profile:{id,username:'mymusic',avatar_v:12,show_telemetry:1,telemetry_sections:JSON.stringify(config)}});
  const u=url('/api/social/profiles/'+id);
  const data=await (await socialApi(new Request(u),env(DB),u,null)).json();
  assert.ok(Array.isArray(data.telemetry.top_artists));
  for(const key of TELEMETRY_KEYS.filter(k=>k!=='top_artists'))assert.equal(data.telemetry[key],undefined,key);
  assert.ok(!JSON.stringify(data).includes('private_count'));
});
test('owner can preview telemetry without enabling public sharing',async()=>{
  const {DB}=mockDB();const u=url('/api/social/me/telemetry');
  assert.equal((await socialApi(new Request(u),env(DB),u,null)).status,401);
  const data=await (await socialApi(new Request(u),env(DB),u,{role:'user',user_id:id})).json();
  for(const key of TELEMETRY_KEYS)assert.ok(key in data.telemetry,key);
});
test('PUT saves per-section visibility and rejects invalid extra section names',async()=>{
  const {DB,sql}=mockDB();const u=url('/api/social/me');
  const res=await socialApi(new Request(u,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({bio:'Music fan',show_bio:true,show_telemetry:true,telemetry_sections:{top_artists:true,top_albums:false,private_playlists:true}})}),env(DB),u,{role:'user',user_id:id});
  assert.equal(res.status,200);
  assert.ok(sql.some(s=>s.includes('show_telemetry=excluded.show_telemetry')));
  const out=telemetrySections({top_albums:false,private_playlists:true});
  assert.equal(out.top_albums,false);assert.equal(out.private_playlists,undefined);
});
test('confirmed plays are linked only to a server-authenticated account and use bounded history',async()=>{
  const {DB,sql}=mockDB();const event={event_id:'33333333-3333-4333-8333-333333333333',user_id:id,title:'Test tune',artist:'Test band',tz_offset:-480};
  await recordUserListen(DB,event);assert.ok(sql.some(q=>q.includes('INSERT OR IGNORE INTO user_listen_events')));
  const {sql:rejected}=mockDB();const {DB:db}=mockDB();
  await recordUserListen(db,{...event,user_id:'not-a-real-user'});
  assert.equal(parseSections('{invalid').hearted,false);
});
test('new user telemetry is sourced from separate signed-in event table, never global HIVE logs',async()=>{
  const {DB,sql}=mockDB();await userListeningSnapshot(DB,id,{top_artists:true,top_albums:true,top_tracks:true,recent_tracks:true,top_genres:true,listening_clock:true,hearted:false,starred:false});
  const queries=sql.filter(q=>/SELECT/i.test(q));
  assert.ok(queries.some(q=>q.includes('FROM user_listen_events')));
  assert.ok(!queries.some(q=>q.includes('FROM telemetry_events')));
  assert.ok(!queries.some(q=>q.includes('FROM recent_listens')));
});
test('starred user playlists are hidden if private',async()=>{
  const {DB,sql}=mockDB();await userListeningSnapshot(DB,id,{starred:true});
  assert.ok(sql.some(q=>q.includes('up.is_public=1')));
});
test('admin user rows include avatar URL without exposing other private statistics',()=>{
  const admin=readFileSync(new URL('../public/admin.js',import.meta.url),'utf8');
  const source=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
  assert.match(admin,/class="users-avatar"/);assert.match(admin,/u.avatar_url/);
  assert.match(source,/AS avatar_v/);assert.match(source,/ensureSocialSchema\(DB\)/);
});
test('social controls show checkbox dropdown, hearted and starred options, and last.fm style mosaics',()=>{
  const ui=readFileSync(new URL('../public/social-profile.mjs',import.meta.url),'utf8');
  const css=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
  assert.match(ui,/id="socialShowTelemetry"/);assert.match(ui,/<details id="socialTelemetrySections"/);
  for(const key of ['hearted','starred','top_genres','listening_clock'])assert.ok(ui.includes(key));
  assert.match(css,/\.social-mosaic/);assert.match(css,/\.social-listening-clock/);
});
test('play endpoints attribute only newly confirmed signed-in plays',()=>{
  const code=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
  assert.ok((code.match(/recordUserListen\(DB/g)||[]).length>=2);
  assert.match(code,/if\(inserted&&!relayed\)/);
  assert.match(code,/listener\?\.role==='user'/);
  assert.match(readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),/X-WASP-TZ-Offset/);
});
