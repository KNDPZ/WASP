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
test('hidden profile is 404 even if direct ID is known',async()=>{
  const {DB}=mockDB({id,username:'hidden',discoverable:0});const u=url('/api/social/profiles/'+id);
  const res=await socialApi(new Request(u),env(DB),u,null);
  assert.equal(res.status,404);
});
test('member can hide biography, avatar, and public playlist list',async()=>{
  const {DB,sqls}=mockDB({id,username:'Private-ish',bio:'secret',avatar_v:7,discoverable:1,show_bio:0,show_avatar:0,show_playlists:0});const u=url('/api/social/profiles/'+id);
  const data=await (await socialApi(new Request(u),env(DB),u,null)).json();
  assert.equal(data.bio,'');assert.equal(data.avatar_url,null);assert.equal(data.public_playlists,null);
  assert.deepEqual(data.playlists,[]);assert.equal(sqls.some(s=>s.includes('FROM user_playlists')),false);
});
test('private avatar is denied to anonymous visitors',async()=>{
  const {DB}=mockDB({id,username:'Private',avatar_v:7,discoverable:1,show_avatar:0});const u=url('/social/avatar/'+id);
  const res=await socialAvatar(new Request(u),env(DB),u,null);assert.equal(res.status,404);
});
test('account modal offers bio, find users, account and combined connection tabs',()=>{
  const html=readFileSync(new URL('../public/account-settings.html',import.meta.url),'utf8');
  for(const tab of ['bio','discover','account','connections'])assert.match(html,new RegExp('data-settings-tab="'+tab+'"'));
  assert.doesNotMatch(html,/data-settings-tab="mobile"/);
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/openAccountSettings\("bio"\)/);
  assert.match(app,/<details class="social-account-toggle">/);
});
