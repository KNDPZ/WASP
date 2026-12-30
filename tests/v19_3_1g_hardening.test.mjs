import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {v19Configuration} from '../src/v19-performance.js';
import {configureNetwork,hardened,pollablePeer} from '../public/v19-network.mjs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const app=read('public/app.js');
function code(name){
 const start=app.search(new RegExp('^(?:async )?function '+name+'\\(','m'));
 assert(start>=0,name);
 return app.slice(start,app.indexOf('\n}',start)+2);
}
test('explicit opt-in with legacy and single tab rollback',()=>{
 const env={WASP_V19_FORCE_LEGACY:'0',WASP_V19_HARDENING:'1'};
 for(const [config,query,expected] of [[{},'',false],[env,'',true],[env,'?wasp_hardening=0',false],[{...env,WASP_V19_FORCE_LEGACY:'1'},'',false]]){
  configureNetwork(v19Configuration(config),query);
  assert.equal(hardened(),expected);
  for(const health of ['unavailable','stale','unverified'])assert.equal(pollablePeer({health}),!expected);
  assert(pollablePeer({health:'healthy'}));assert(pollablePeer({}));
 }
 for(const f of ['.env.example','docker-compose.yml','docker/start.sh'])assert.match(read(f),/WASP_V19_HARDENING/);
});
test('delist ordering protects new rules and identical polls avoid a catalogue walk',async()=>{
 const pending=[],rules={rules:[{kind:'artist',key_artist:'example'}]};
 let walks=0,pauses=0;
 const ctx=vm.createContext({policyRead:0,policyApplied:0,lastPolicyTime:0,localDelists:{rules:[]},
   fetch:()=>new Promise(r=>pending.push(data=>r({ok:true,json:async()=>data}))),
   hardened:()=>true,applyDelists:()=>walks++,cur:()=>({delisted:true}),
   clearRouteTimer(){},audio:{pause(){pauses++},load(){},removeAttribute(){}},routeNotice(){},
   invalidateArtistIndex(){},starRankingCache:new Map(),routingIntent:true});
 vm.runInContext(code('refreshDelists'),ctx);
 const a=ctx.refreshDelists(),b=ctx.refreshDelists();
 pending[1](rules);assert(await b);pending[0]({rules:[]});await a;
 const c=ctx.refreshDelists();pending[2](rules);await c;
 assert.equal(ctx.localDelists,rules);assert.equal(walks,1);assert.equal(pauses,1);
});
test('account switch clears owner views without changing queue or player and ignores late rail data',async()=>{
 let resolve;
 const pending=new Promise(r=>resolve=r);
 const ctx=vm.createContext({accountEpoch:1,collectionAction:0,playlistRailState:{busy:false,playlists:[1],selected:'a'},
  ownedPlaylistIndex:new Map([['a',1]]),starCache:new Map([['a',1]]),starRankingCache:new Map([['a',1]]),
  queue:['playing'],audio:{paused:false},closePlaylistRail(){},resetDelta(){},document:{getElementById(){return null}},
  arr:x=>x,fetch:()=>pending,playlistRailMessage(){throw Error('stale notice')}});
 vm.runInContext(code('resetAccountViews')+'\n'+code('playlistRailRefresh'),ctx);
 const before=ctx.playlistRailRefresh();ctx.resetAccountViews();ctx.playlistRailState.busy=true;
 resolve({ok:true,json:async()=>[{id:'old'}]});await before;
 assert.equal(ctx.playlistRailState.playlists.length,0);assert(ctx.playlistRailState.busy);
 for(const cache of [ctx.ownedPlaylistIndex,ctx.starCache,ctx.starRankingCache])assert.equal(cache.size,0);
 assert.deepEqual(ctx.queue,['playing']);assert.equal(ctx.audio.paused,false);
});
test('storage-denied fallback cannot return a response after an account change',async t=>{
 const d=await import('../public/v19-delta.mjs?hardening');
 globalThis.location={origin:'http://localhost'};
 globalThis.indexedDB={open(){throw Error('denied')}};
 t.after(()=>{delete globalThis.location;delete globalThis.indexedDB;});
 d.configureDelta(true);
 await assert.rejects(d.pageRequest('/api/v19/tracks?limit=1',async headers=>{
  assert.deepEqual(headers,{});d.resetDelta();return {items:[1]};
 }),/Session changed/);
});
