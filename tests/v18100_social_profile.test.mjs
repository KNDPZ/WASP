import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {socialBio,validAvatar,socialApi,socialAvatar,MAX_SOCIAL_AVATAR} from '../src/social-profiles.js';

function mockDB(profile={id:'11111111-1111-4111-8111-111111111111',username:'listener',bio:'Hi',avatar_v:7,discoverable:1,show_bio:1,show_avatar:1,show_playlists:1}){
  const sqls=[];
  const DB={prepare(sql){sqls.push(sql);const binding={args:[],bind(...args){this.args=args;return this;},async run(){return {};},async first(){if(sql.includes('FROM user_accounts u LEFT JOIN'))return profile;if(sql.includes('COUNT(*) AS total'))return {public_count:3,private_count:9};return null;},async all(){if(sql.includes('FROM user_playlists'))return {results:[{id:'55555555-5555-4555-8555-555555555555',name:'Public List',cover_v:0,cover_mode:'mosaic'}]};return {results:[]};}};return binding;}};
  return {DB,sqls};
}
const id='11111111-1111-4111-8111-111111111111';
const url=(path)=>new URL('https://wasp.example'+path);
const env=(DB)=>({DB,MUSIC:{async get(){return null;},async put(){},async delete(){}}});

test('bio validates unicode, size and control characters',()=>{
  assert.equal(socialBio('  音楽が好き \r\n  '),'音楽が好き');
  assert.throws(()=>socialBio('a'.repeat(501)),/500/);
  assert.throws(()=>socialBio('a\u0000b'),/control/);
});
test('avatars validate real file signatures, reject SVG and large files',()=>{
  assert.equal(validAvatar('image/png',Uint8Array.from([137,80,78,71,13,10,26,10,1]).buffer),true);
  assert.equal(validAvatar('image/png',new TextEncoder().encode('<svg onload="alert(1)">').buffer),false);
  assert.equal(validAvatar('image/jpeg',Uint8Array.from([255,216,255,224,0]).buffer),true);
  assert.equal(validAvatar('image/webp',new Uint8Array(MAX_SOCIAL_AVATAR+1).buffer),false);
});
test('own profile is inaccessible to visitors and returns private count to owner only',async()=>{
  const {DB}=mockDB();let u=url('/api/social/me');
  const denied=await socialApi(new Request(u),env(DB),u,null);assert.equal(denied.status,401);
  const res=await socialApi(new Request(u),env(DB),u,{role:'user',user_id:id});
  const data=await res.json();assert.equal(data.private_playlists,9);assert.equal(data.public_playlists,3);
});
test('public profile contains no private playlist count or IDs',async()=>{
  const {DB}=mockDB();const u=url('/api/social/profiles/'+id);
  const res=await socialApi(new Request(u),env(DB),u,null);assert.equal(res.status,200);
  const data=await res.json();assert.equal(data.public_playlists,3);
  assert.equal(data.private_playlists,undefined);assert.equal(data.playlists.length,1);
  assert.equal(JSON.stringify(data).includes('private_count'),false);
});
test('legacy hidden profiles become public without changing their old settings',async()=>{
  const {DB}=mockDB({id,username:'formerly hidden',discoverable:0,show_avatar:0,show_playlists:0,show_bio:1,avatar_v:7});
  const u=url('/api/social/profiles/'+id);
  const res=await socialApi(new Request(u),env(DB),u,null);
  assert.equal(res.status,200);
  const data=await res.json();assert.equal(data.public_playlists,3);
  assert.equal(data.avatar_url,`/social/avatar/${id}?v=7`);
  assert.equal(data.private_playlists,undefined);
});
test('profile always shows avatar and public playlists; old privacy flags are ignored',async()=>{
  const {DB,sqls}=mockDB({id,username:'Public user',bio:'secret',avatar_v:7,discoverable:0,show_bio:0,show_avatar:0,show_playlists:0});
  const u=url('/api/social/profiles/'+id);
  const data=await (await socialApi(new Request(u),env(DB),u,null)).json();
  assert.equal(data.bio,'');assert.equal(data.avatar_url,`/social/avatar/${id}?v=7`);
  assert.equal(data.public_playlists,3);assert.equal(data.playlists.length,1);
  assert.ok(sqls.some(s=>s.includes('WHERE user_id=? AND is_public=1')));
});
test('anonymous visitors can load saved avatar even for legacy private profiles',async()=>{
  const {DB}=mockDB({id,username:'Private',avatar_v:7,discoverable:0,show_avatar:0});
  const u=url('/social/avatar/'+id);
  const saved={body:'image',writeHttpMetadata(h){h.set('content-type','image/png');}};
  const res=await socialAvatar(new Request(u),{DB,MUSIC:{async get(){return saved;}}},u,null);
  assert.equal(res.status,200);assert.equal(await res.text(),'image');
});
test('profile PUT saves biography visibility only, ignoring legacy hidden settings',async()=>{
  const {DB,sqls}=mockDB();const u=url('/api/social/me');
  const res=await socialApi(new Request(u,{method:'PUT',headers:{'content-type':'application/json'},
    body:JSON.stringify({bio:'Hello',show_bio:false,discoverable:false,show_avatar:false,show_playlists:false})}),env(DB),u,{role:'user',user_id:id});
  assert.equal(res.status,200);
  const update=sqls.find(s=>s.includes('INSERT INTO user_social_profiles(user_id,bio,show_bio'));
  assert.ok(update);assert.doesNotMatch(update,/show_avatar|show_playlists|discoverable/);
});
test('directory includes accounts even if they never saved a profile',async()=>{
  const {DB,sqls}=mockDB();const u=url('/api/social/users?query=lis');
  const res=await socialApi(new Request(u),env(DB),u,null);
  assert.equal(res.status,200);
  assert.ok(sqls.some(s=>s.includes('FROM user_accounts u LEFT JOIN user_social_profiles p')));
  assert.ok(!sqls.some(s=>s.includes('p.discoverable=1')));
});
test('new public profile settings offer bio and granular listening controls',()=>{
  const module=readFileSync(new URL('../public/social-profile.mjs',import.meta.url),'utf8');
  assert.match(module,/id="socialShowBio"/);
  for(const oldId of ['socialDiscoverable','socialShowAvatar','socialShowPlaylists'])assert.ok(!module.includes(oldId),oldId);
  assert.match(module,/Your private playlists and their count remain visible only to you/);
});
test('account modal offers bio, find users, account and combined connection tabs',()=>{
  const html=readFileSync(new URL('../public/account-settings.html',import.meta.url),'utf8');
  for(const tab of ['bio','discover','account','connections'])assert.match(html,new RegExp('data-settings-tab="'+tab+'"'));
  assert.doesNotMatch(html,/data-settings-tab="mobile"/);
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/openAccountSettings\("bio"\)/);
  assert.match(app,/<details class="social-account-toggle">/);
});

test('guests can open Find Users without the account sign-in gate',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  const start=app.indexOf('async function renderAccountSettingsSection');
  const body=app.slice(start,app.indexOf('async function openAccountSettings',start));
  assert.ok(body.indexOf("if(which==='discover')") < body.indexOf('if(!me.authenticated)'));
});
