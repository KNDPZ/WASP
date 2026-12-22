import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderListeningTelemetry} from '../public/social-profile.mjs';
import {userListeningSnapshot} from '../src/social-listening.js';

const source=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const userId='11111111-1111-4111-8111-111111111111';
const entries=(count,kind)=>Array.from({length:count},(_,i)=>({name:kind+' '+i,title:kind+' '+i,artist:'Artist '+i,plays:count-i,played_at:Date.now()-i*60000,cover_url:null}));

test('13 artists/albums complete the mosaic and top/recent songs hold 20 in a five-row scrollport',()=>{
  const html=renderListeningTelemetry({period_days:30,listens:100,
    top_artists:entries(13,'Artist'),top_albums:entries(13,'Album'),
    top_tracks:entries(20,'Track'),recent_tracks:entries(20,'Recent'),top_genres:entries(5,'Genre')});
  assert.equal((html.match(/social-mosaic-tile /g)||[]).length,26);
  assert.equal((html.match(/social-music-line/g)||[]).length,45);
  assert.equal((html.match(/social-music-scroll/g)||[]).length,2);
  assert.match(html,/Top artists <small>Top 13/);
  assert.match(html,/Top albums <small>Top 13/);
  assert.match(html,/Recently listened <small>Latest 20 · scroll/);
  assert.match(html,/Top genres <small>Top 5/);
  assert.match(source('public/style.css'),/\.social-music-scroll\{height:252px;max-height:252px;overflow-y:auto/);
});

test('personal circular clock contains 24 telemetry-style annular sectors, real busiest hour and zero-state',()=>{
  const clock=Array(24).fill(0);clock[23]=5;
  const html=renderListeningTelemetry({period_days:30,listens:5,listening_clock:clock});
  assert.equal((html.match(/class="social-clock-sector /g)||[]).length,24);
  assert.match(html,/>23:00<\/text>/);
  assert.match(html,/>5 plays<\/text>/);
  assert.match(html,/role="group" aria-label="24-hour listening clock/);
  const zero=renderListeningTelemetry({listening_clock:Array(24).fill(0)});
  assert.match(zero,/>—<\/text>/);
});

test('backend uses 13/13/20/20 limits but keeps genres top 5 and 30-day window',async()=>{
  const sql=[];
  const DB={prepare(q){sql.push(q);return {bind(){return this;},async run(){return{};},async first(){return{total:7};},async all(){return{results:[]};}};}};
  const result=await userListeningSnapshot(DB,userId,{top_artists:true,top_albums:true,top_tracks:true,recent_tracks:true,top_genres:true,listening_clock:true});
  assert.equal(result.period_days,30);
  assert.ok(sql.some(q=>q.includes('GROUP BY lower(artist)')&&q.includes('LIMIT 13')));
  assert.ok(sql.some(q=>q.includes('GROUP BY lower(album),lower(artist)')&&q.includes('LIMIT 13')));
  assert.ok(sql.some(q=>q.includes('GROUP BY lower(title),lower(artist)')&&q.includes('LIMIT 20')));
  assert.ok(sql.some(q=>q.includes('ORDER BY played_at DESC LIMIT 20')));
  assert.match(source('src/social-listening.js'),/\.slice\(0,5\)/);
});

test('Bio auto-loads owner telemetry, preference panels live in Account settings, guest route remains public',()=>{
  const social=source('public/social-profile.mjs'),app=source('public/app.js');
  const bio=social.slice(social.indexOf('export async function renderBioProfile'),social.indexOf('export async function renderSocialProfileSettings'));
  const settings=social.slice(social.indexOf('export async function renderSocialProfileSettings'),social.indexOf('function publicProfileMarkup'));
  assert.match(bio,/fetch\('\/api\/social\/me\/telemetry'/);
  assert.doesNotMatch(bio,/socialPreviewTelemetry|Preview my listening profile|id="socialShowBio"/);
  assert.match(settings,/About me/);assert.match(settings,/Public profile/);
  assert.match(settings,/socialShowTelemetry/);assert.match(settings,/socialShowBio/);
  assert.match(app,/socialAccountProfileSettings/);
  assert.match(app,/renderSocialProfileSettings\(socialSettingsMount/);
  assert.match(app,/if \(a === "profile"\)/);
  assert.match(app,/renderPublicUserProfile\(detail,userId/);
  assert.match(app,/playlist-owner-link/);
  assert.match(app,/showOwner:true/);
  assert.match(social,/fetch\('\/api\/social\/profiles\/'/);
  assert.match(social,/href="#playlist\/\$\{encodeURIComponent\(p.id\)\}" class="social-playlist-card"/);
});
