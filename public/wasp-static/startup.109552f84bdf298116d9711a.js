// v19-collections.mjs
const WaspModule0=(()=>{
// Same-origin collection reads. Do not cache owner or queue requests across sessions.
async function readCollection(params,timeout=8000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const res=await fetch('/api/v19/collection?'+params,{signal:controller.signal,credentials:'same-origin',cache:'no-store'});
  if(!res.ok)throw Error(res.status===409?'Collection changed. Reload the list.':'Collection unavailable ('+res.status+').');
  const data=await res.json();
  if(!Array.isArray(data.items)||!data.token)throw Error('Invalid collection response.');
  return data;
 }finally{clearTimeout(timer);}
}
async function collectionPage(scope,id,offset,token,read=readCollection,term=""){
 const params=new URLSearchParams({scope});
 if(term)params.set('q',term);
 if(id)params.set('id',id);
 if(offset){params.set('offset',offset);params.set('token',token);}
 const page=await read(params),limit=id?50:10;
 if(!page.token||(token&&page.token!==token)||page.items.length>limit||
    typeof page.hasMore!=='boolean'||(page.hasMore&&page.next!==offset+limit)||
    (id&&(page.playlist?.id!==id||!Number.isInteger(page.unavailable)||page.unavailable<0||
       page.items.length+page.unavailable!==Math.min(limit,Math.max(0,page.playlist.track_count-offset)))))
   throw Error('Playlist changed. Reload the list.');
 return page;
}
async function collectPlaylist(scope,id,active,progress,read=readCollection,onPage=null){
 let offset=0,token='',unavailable=0,playlist;
 const items=[];
 do{
  if(!active())throw Error('Cancelled');
  const page=await collectionPage(scope,id,offset,token,read);
  if(!active())throw Error('Cancelled');
  token=page.token;playlist=page.playlist;
  if(playlist.track_count>50000)throw Error('Use the full library for playlists over 50,000 songs.');
  if(!Number.isSafeInteger(playlist.track_count)||playlist.track_count<0||
     page.hasMore!==(playlist.track_count>offset+50))throw Error('Inconsistent playlist page.');
  if(onPage)await onPage(page,offset);
  if(!active())throw Error('Cancelled');
  items.push(...page.items);unavailable+=page.unavailable;
  progress(items.length+unavailable,playlist.track_count);
  offset=page.hasMore?page.next:null;
 }while(offset!==null);
 if(items.length+unavailable!==playlist.track_count)throw Error('Incomplete playlist.');
 return {items,playlist,unavailable,token};
}
async function resolveSavedQueue(ids,read=readCollection,active=()=>true){
 const items=[],deadline=Date.now()+20000;
 let token='';
 for(let i=0;i<ids.length;){
  const params=new URLSearchParams({scope:'resolve'});
  const start=i;
  while(i<ids.length&&i-start<50){
   if(i>start&&params.toString().length+encodeURIComponent(ids[i]).length>6000)break;
   params.append('ref',ids[i++]);
  }
  const time=deadline-Date.now();
  if(!active()||time<=0)throw Error('Queue restore cancelled');
  const page=await read(params,Math.min(8000,time));
  if(!active()||!page.token||(token&&page.token!==token)||page.items.length!==i-start||
    page.items.some((t,n)=>!t||t.id!==ids[start+n]||typeof t.title!=='string'||t.delisted))
    throw Error('Restored queue changed');
  token=page.token;
  items.push(...page.items);
 }
 return {items};
}

return {readCollection,collectionPage,collectPlaylist,resolveSavedQueue};
})();
// v19-resilience.mjs
const WaspModule1=(()=>{
// Fixed labels only. Never record URLs, queries, account IDs or server text.
function classify(error){
 if(error?.name==='AbortError'||error?.name==='TimeoutError')return 'timeout';
 if(Number.isInteger(error?.status))return 'http-'+error.status;
 if(error?.name==='TypeError')return 'network';
 return 'invalid-response';
}
function bootTrace(){
 const events=[];
 return {
  add(step,outcome){
   events.push({step,outcome,ms:Math.round(performance.now())});
   if(events.length>24)events.shift();
  },
  read:()=>events.map(row=>({...row}))
 };
}
async function startupRead(step,read,enabled,trace,pause=()=>new Promise(r=>setTimeout(r,200))){
 for(let attempt=0;attempt<2;attempt++){
  try{return await read(attempt);}
  catch(e){
   const cause=classify(e);
   const retry=enabled&&!attempt&&['timeout','network','http-408','http-502','http-503','http-504'].includes(cause);
   trace.add(step,(retry?'retry-':'failed-')+cause);
   if(!retry)throw e;
   await pause();
  }
 }
}
// Only the scheduled peer pass receives this handle. Never share private data,
// peer lists or policy results. A revision check failure forces a normal read.
function reuseLocal(seed,revision,policy,epoch,force,now=Date.now()){
 return !!(seed&&!force&&revision&&revision!=='0'&&seed.revision===revision&&
  policy&&seed.policy===policy&&epoch===seed.epoch&&now>=seed.at&&now-seed.at<30000);
}

return {classify,bootTrace,startupRead,reuseLocal};
})();
// v19-network.mjs
const WaspModule2=(()=>{
// Only public site settings are shared. Keep parsed data separate per caller.
function shareSite(now=Date.now){
 let flight,until=0;
 return function read(loader,fresh=false){
  if(!fresh&&flight&&now()<until)return flight.then(copy);
  const pending=Promise.resolve().then(loader);
  flight=pending;until=Infinity;
  pending.then(()=>{if(flight===pending)until=now()+2500;},
               ()=>{if(flight===pending)flight=null;});
  return pending.then(copy);
 };
}
function copy(data){return JSON.parse(JSON.stringify(data));}
const shared=shareSite();
let hardening=false;
function hardened(){return hardening;}
function pollablePeer(p){
 return !hardening||!['unavailable','stale','unverified'].includes(p?.health);
}
let artRecovery=false;
function artMissCache(clock=Date.now){
 const misses=new Map();
 return {
  deferred(src){return (misses.get(src)||0)>clock();},
  failed(src){
   if(!src||src.length>2048||!/^\/(?:_peer\/[\w-]+\/)?art\/(artist|album|track)\?/.test(src))return false;
   misses.delete(src);
   misses.set(src,clock()+45000);
   if(misses.size>256)misses.delete(misses.keys().next().value);
   return true;
  },
  loaded(src){misses.delete(src);}
 };
}
let optimized=false;
const readNetworkFlag=()=>optimized;
function configureNetwork(status,query){
 optimized=status?.features?.networkPolish?.enabled===true&&!status.forceLegacy&&
   new URLSearchParams(query).get('wasp_network')!=='0';
 hardening=status?.features?.hardening?.enabled===true&&!status.forceLegacy&&new URLSearchParams(query).get('wasp_hardening')!=='0';
 artRecovery=optimized&&status?.features?.peerRecovery?.enabled===true&&new URLSearchParams(query).get('wasp_recovery')!=='0';
 return optimized;
}
function siteSettings(loader,fresh=false){
 return optimized?shared(loader,fresh):loader();
}
function nextInterval(current,state){
 if(state==='active')return 2000;
 if(state==='error')return Math.min(30000,Math.max(4000,current*2));
 return Math.min(10000,current+2000);
}
function localRevision(src,revision){
 if(!revision||!/^\/art\/(album|artist|track)\?/.test(src)||String(revision).length>100)return src;
 return src+'&wasp_rev='+encodeURIComponent(revision);
}

function createQueue(limit,start){
 const pending=new Set(),active=new Set();
 function pump(){
  while(active.size<limit&&pending.size){
   const img=pending.values().next().value;
   pending.delete(img);
   if(!img.isConnected)continue;
   active.add(img);
   let finished=false;
   function done(){if(finished)return;finished=true;active.delete(img);pump();}
   try{start(img,done);}catch{done();}
  }
 }
 return {
  add(img){if(!active.has(img))pending.add(img);pump();},
  remove(img){pending.delete(img);},
  stats(){return {active:active.size,waiting:pending.size};}
 };
}

// Observe only album/artist tiles and mosaic cells. Native lazy loading remains
// the fallback on engines without observers. No audio, avatars or queue writes.
let observing=false;
function deferArt(){return observing;}
function installArt(root=document.body){
 if(observing||!optimized||!globalThis.IntersectionObserver||!globalThis.MutationObserver)return;
 const thumbs=new Map(), misses=artMissCache();
 const queue=createQueue(4,(img,done)=>{
  io.unobserve(img);
  const src=img.dataset.waspArt;
  delete img.dataset.waspArt;
  const small=img.closest('.playlist-album-collage')&&/^\/art\/(album|artist|track)\?/.test(src)&&src.length<2048;
  const hit=small&&thumbs.get(src);
  const cached=hit&&hit.until>Date.now();
  if(artRecovery&&!cached&&misses.deferred(src)){
   img.style.display='none';done();return;
  }
  const deadline=setTimeout(()=>{
   img.removeAttribute('src');
   finish({type:'timeout'});
  },20000);
  function finish(ev){
   clearTimeout(deadline);
   img.removeEventListener('error',finish);img.removeEventListener('load',finish);
   try{
    if(artRecovery&&!cached){
     if(ev.type==='load')misses.loaded(src);
     else if(ev.type==='error'&&misses.failed(src))img.style.display='none';
    }
    // Reuse small local artwork for repeated mosaic cells on this page.
    if(small&&!cached&&ev.type==='load'&&img.naturalWidth>128){
     const canvas=document.createElement('canvas');
     canvas.width=canvas.height=128;
     const w=img.naturalWidth,h=img.naturalHeight,n=Math.min(w,h);
     canvas.getContext('2d').drawImage(img,(w-n)/2,(h-n)/2,n,n,0,0,128,128);
     const data=canvas.toDataURL('image/webp',0.8);
     if(data.length<=32768&&data.startsWith('data:image/')){
      thumbs.set(src,{data,until:Date.now()+300000});
      if(thumbs.size>48)thumbs.delete(thumbs.keys().next().value);
     }
    }
   }catch{/* Canvas may be disabled. Keep the original image. */}
   finally{done();}
  }
  img.addEventListener('load',finish);img.addEventListener('error',finish);
  img.loading='eager';img.decoding='async';img.src=cached?hit.data:src;
 });
 const io=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(!target.isConnected||!target.hasAttribute('data-wasp-art')){io.unobserve(target);queue.remove(target);continue;}
   if(isIntersecting)queue.add(target);else queue.remove(target);
   if(!target.hasAttribute('data-wasp-art'))io.unobserve(target);
  }
 },{rootMargin:'180px'});
 const selector='img[data-wasp-art]';
 function visit(node,add){
  if(node.nodeType!==1)return;
  const track=img=>{
   if(add)io.observe(img);
   else{io.unobserve(img);queue.remove(img);}
  };
  if(node.matches(selector))track(node);
  node.querySelectorAll(selector).forEach(track);
 }
 new MutationObserver(records=>{
  for(const r of records){
   for(const n of r.removedNodes)visit(n,false);
   for(const n of r.addedNodes)visit(n,true);
  }
 }).observe(root,{childList:true,subtree:true});
 observing=true;
 return queue.stats;
}

return {shareSite,hardened,pollablePeer,artMissCache,readNetworkFlag,configureNetwork,siteSettings,nextInterval,localRevision,createQueue,deferArt,installArt};
})();
// wasp-startup-performance.mjs
const WaspModule3=(()=>{
// WASP v19.0.0 — bounded, user-local startup timing for technical diagnosis.
// Off by default. Enable for ONE page load using ?wasp_perf=1.
// Never sends telemetry, stores identifiers, or copies URL query parameters.
const LABELS = new Set(['Songs','Playlists','Site','Reactions']);
const max = (value,limit=300000) => Number.isFinite(value) ? Math.max(0,Math.min(limit,Math.round(value))) : 0;
function createStartupPerformance({enabled=false,now=()=>performance.now(),startAt=null}={}) {
  const began=Number.isFinite(startAt)?startAt:now(), requests=[], milestones=[];
  let readyMs=null;
  const noop=Object.freeze({headers(){},bodyDone(){},finish(){}});
  return {
    enabled:Boolean(enabled),
    mark(stage){
      if(enabled&&['policy-checked','revision-checked','index-start','index-ready','render-start','render-ready'].includes(stage))
        milestones.push({stage,elapsedMs:max(now()-began)});
    },
    startRequest(label) {
      if(!enabled||!LABELS.has(label)||requests.length>=8)return noop;
      const started=now();
      const record={stage:label,startMs:max(started-began),headersMs:null,bodyMs:null,totalMs:null,
        decodedBytes:null,wireBytes:null,backendMs:null,status:null,outcome:'pending',edgeCache:'unknown'};
      requests.push(record);
      let finished=false;
      return {
        headers(status,headers){
          if(finished)return;
          record.headersMs=max(now()-started);
          record.status=Number.isInteger(status)&&status>=100&&status<=599?status:null;
          const length=Number(headers?.get?.('content-length'));
          if(Number.isFinite(length)&&length>0)record.wireBytes=max(length,1e9);
          const serverTiming=String(headers?.get?.('server-timing')||'');
          const match=serverTiming.match(/(?:^|,)\s*wasp_backend;dur=([\d.]+)/);
          if(match)record.backendMs=max(Number(match[1]));
          const cache=String(headers?.get?.('x-wasp-cache')||'').toUpperCase();
          if(cache==='HIT'||cache==='MISS')record.edgeCache=cache.toLowerCase();
        },
        bodyDone(decodedBytes){
          if(finished)return;
          record.bodyMs=max(now()-started);
          if(Number.isFinite(decodedBytes)&&decodedBytes>=0)record.decodedBytes=max(decodedBytes,1e9);
        },
        finish(ok){
          if(finished)return;finished=true;
          record.totalMs=max(now()-started);
          record.outcome=ok?'ok':'error';
        }
      };
    },
    ready(){if(enabled&&readyMs===null)readyMs=max(now()-began);},
    snapshot(){
      if(!enabled)return {enabled:false};
      // Return snapshots, never references to internal mutable state.
      return {enabled:true,readyMs,milestones:milestones.map(x=>({...x})),requests:requests.map(x=>({...x}))};
    },
    report(){
      if(!enabled)return 'WASP v19 performance tracing is disabled. Add ?wasp_perf=1 to the page URL to measure one startup.';
      const rows=[`WASP v19 performance baseline (local only; no URLs, user data or credentials)`,`Player ready: ${readyMs===null?'not yet':readyMs+'ms'}`];
      for(const m of milestones)rows.push('Milestone '+m.stage+': '+m.elapsedMs+'ms');
      for(const r of requests)rows.push([r.stage,`HTTP ${r.status??'-'}`,
        `headers=${r.headersMs??'-'}ms`,`stream=${r.bodyMs??'-'}ms`,`parse=${r.bodyMs===null||r.totalMs===null?'-':Math.max(0,r.totalMs-r.bodyMs)}ms`,`total=${r.totalMs??'-'}ms`,
        `decoded=${r.decodedBytes??'-'}B`,`encodedLength=${r.wireBytes??'-'}B`,
        `backend=${r.backendMs??'-'}ms`,`edge=${r.edgeCache}`,r.outcome].join(' | '));
      return rows.join('\n');
    }
  };
}

return {createStartupPerformance};
})();
// v19-delta.mjs
const WaspModule4=(()=>{
// One active scope per origin. Never render from storage without a successful
// response from the normal catalogue handler. Storage is always optional.
const name='wasp-public-pages-v1',store='pages',ttl=86400000;
const eligible=/^\/api\/v19\/(bootstrap|tracks|artists|albums|playlists|artist-tracks|album-tracks|playlist-tracks)(?:\?|$)/;
const encoder=new TextEncoder();
let enabled=false,epoch=0,opening;
async function digest(value){
 const data=await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(value)));
 return Array.from(new Uint8Array(data),x=>x.toString(16).padStart(2,'0')).join('');
}
function open(){
 if(!opening)opening=new Promise((resolve,reject)=>{
  const request=indexedDB.open(name,1);
  request.onupgradeneeded=()=>request.result.createObjectStore(store).createIndex('age','time');
  request.onerror=request.onblocked=()=>reject(Error('Storage unavailable'));
  request.onsuccess=()=>{
   const db=request.result;
   db.onversionchange=()=>{db.close();opening=null;};
   resolve(db);
  };
 });
 return opening;
}
function bounded(promise){
 let clock;
 return Promise.race([promise,new Promise((_,reject)=>{clock=setTimeout(()=>reject(Error('Storage timeout')),150);})]).finally(()=>clearTimeout(clock));
}
async function access(key,value,generation){
 const db=await open();
 if(generation!==epoch)return;
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(store,value?'readwrite':'readonly'),s=tx.objectStore(store);
  tx.onerror=tx.onabort=()=>reject(Error('Page storage failed'));
  if(!value){
   const get=s.get(key);tx.oncomplete=()=>resolve(get.result);return;
  }
  tx.oncomplete=()=>resolve();
  if(value===true){s.clear();return;}
  // Store the scope marker separately. Account/policy switches evict the old set.
  const marker=s.get('scope');
  marker.onsuccess=()=>{
   if(marker.result!==value.scope){s.clear();s.put(value.scope,'scope');}
   s.put(value,key);
   const all=s.index('age').getAllKeys();
   all.onsuccess=()=>{for(const k of all.result.slice(0,-32))s.delete(k);};
  };
 });
}
function configureDelta(active){enabled=active===true;epoch++;}
function resetDelta(){
 const generation=++epoch;
 if(enabled)void bounded(access('',true,generation)).catch(()=>{});
}
function unpack(page){
 const meta={...page},fields=page.tracks?['tracks','playlists']:['items'];
 const lengths=fields.map(k=>page[k].length),rows=fields.flatMap(k=>page[k]);
 for(const k of fields)delete meta[k];
 if(rows.length>100||rows.some(r=>!r||typeof r!=='object'))throw Error('Invalid page');
 return [meta,lengths,rows];
}
async function restorePage(reply,prior){
 if(reply.delta!==1||!/^[a-f0-9]{64}$/.test(reply.scope))throw Error('Invalid cache response');
 let page=reply.page;
 if(!page){
  if(!prior||prior.scope!==reply.scope)throw Error('Scope mismatch');
  if(reply.unchanged)page=prior.page;
  else{
   const old=unpack(prior.page)[2],fields=reply.lengths.length===2?['tracks','playlists']:['items'];
   if(reply.order.length>100||reply.lengths.length!==fields.length)throw Error('Invalid delta');
   const rows=reply.order.map(x=>Number.isInteger(x)?old[x]:x);
   page={...reply.meta};
   let pos=0;
   for(const [i,key] of fields.entries()){
    const n=reply.lengths[i];
    if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid length');
    page[key]=rows.slice(pos,pos+n);pos+=n;
   }
   // Replacing the entire ordered projection drops all tombstoned rows.
   if(pos!==rows.length)throw Error('Invalid projection');
  }
 }
 if(await digest(unpack(page))!==reply.checksum)throw Error('Page checksum mismatch');
 return page;
}
async function pageRequest(url,request){
 if(!enabled||!eligible.test(url)||!globalThis.crypto?.subtle)return request({});
 const generation=epoch;
 const fresh=async()=>{
  if(generation!==epoch)throw Error('Session changed before page request');
  const response=await request({});
  if(generation!==epoch)throw Error('Session changed during page request');
  return response;
 };
 let key,prior;
 const headers={'X-WASP-Delta':'1'};
 try{
  key=await digest([location.origin,url]);
  prior=await bounded(access(key,null,generation));
  if(prior&&/^[a-f0-9]{64}$/.test(prior.scope)&&Date.now()-prior.time<ttl&&prior.time<=Date.now()){
   const parts=unpack(prior.page);
   const hashes=await Promise.all(parts[2].map(async row=>(await digest(row)).slice(0,32)));
   headers['X-WASP-Base']=[prior.scope,await digest(parts),hashes.join('')].join('.');
  }else prior=null;
 }catch{return fresh();}
 if(generation!==epoch)return fresh();
 const reply=await request(headers);
 if(generation!==epoch)throw Error('Session changed during page request');
 if(!reply?.delta)return reply; // older Worker or flag disabled
 let page;
 try{page=await restorePage(reply,prior);}catch{return fresh();}
 if(generation!==epoch)throw Error('Session changed during page validation');
 const value={scope:reply.scope,time:Date.now(),page};
 if(encoder.encode(JSON.stringify(value)).byteLength<=131072){
  void bounded(access(key,value,generation)).catch(()=>{});
 }
 return page;
}

return {configureDelta,resetDelta,restorePage,pageRequest};
})();
// v19-fast-home.mjs
const WaspModule5=(()=>{
// WASP v19.1.1: bounded, opt-in startup contracts, no global catalogue download.
// Optional page validation leaves audio and saved queue restoration untouched.
const {pageRequest}=WaspModule4;
const FAST_HOME_LIMIT=12;
const FAST_QUEUE_LIMIT=12;
function canStartFastHome(status,capabilities,query=''){
  if(new URLSearchParams(query).get('wasp_fast')==='0')return false;
  return status?.features?.fastHome?.enabled===true && status.forceLegacy===false &&
    capabilities?.resources?.fastHome===true && capabilities?.resources?.bootstrap===true && capabilities?.resources?.resolve===true &&
    capabilities?.resources?.search===true;
}
function fastQueueIds(snapshot){
  if(!snapshot)return [];
  if(!Array.isArray(snapshot.ids)||!snapshot.ids.includes(snapshot.current)||
      snapshot.ids.length>FAST_QUEUE_LIMIT)return null; // fall back; never truncate saved queue
  return [...new Set(snapshot.ids)];
}
function normalizeFastTracks(rows){
  if(!Array.isArray(rows))throw new TypeError('Expected track array');
  const seen=new Set();
  return rows.filter(t=>{
    if(!t||typeof t.id!=='string'||!t.id||typeof t.title!=='string'||seen.has(t.id))return false;
    seen.add(t.id);return true;
  }).map(t=>({...t,artists:Array.isArray(t.artists)&&t.artists.length?t.artists:[t.artist||'Unknown Artist']}));
}
async function fastJSON(url,{timeout=5500,signal}={}){
  const controller=new AbortController();
  const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true});
  const clock=setTimeout(abort,timeout);
  try{
    return await pageRequest(url,async headers=>{
      const response=await fetch(url,{cache:'no-store',credentials:'same-origin',signal:controller.signal,headers:{accept:'application/json',...headers}});
      if(!response.ok)throw Object.assign(new Error('Fast API unavailable (HTTP '+response.status+')'),{status:response.status});
      return response.json();
    });
  }finally{clearTimeout(clock);signal?.removeEventListener('abort',abort);}
}

return {FAST_HOME_LIMIT,FAST_QUEUE_LIMIT,canStartFastHome,fastQueueIds,normalizeFastTracks,fastJSON};
})();
// playlist-rail.mjs
const WaspModule6=(()=>{
// WASP v18.9.7d: pure UI helpers shared by playlist rail and tests.
const playlistIsUnfinished = (playlist, imports = new Map()) => {
  const job=imports.get(String(playlist?.id||''));
  return Boolean(job && job.state === 'draft');
};
const playlistRailOrder = (playlists, imports = new Map()) =>
  [...playlists].sort((a,b)=>Number(playlistIsUnfinished(a,imports))-Number(playlistIsUnfinished(b,imports)) ||
    ((a.rail_order != null || b.rail_order != null) ?
      (a.rail_order == null ? Infinity : Number(a.rail_order)) - (b.rail_order == null ? Infinity : Number(b.rail_order)) : 0) ||
    (a.rail_order != null && b.rail_order != null ? 0 : (Number(b.created_at)||0)-(Number(a.created_at)||0)) ||
    String(a.name||'').localeCompare(String(b.name||'')));
const playlistRailStatus = (playlist, imports = new Map()) => {
  const job=imports.get(String(playlist?.id||''));
  if(job?.state==='draft')return {kind:'unfinished',label:'Unfinished',details:`${Number(job.matched)||0}/${Math.max(0,Number(job.total)||0)} found · ${Number(job.missing)||0} missing`};
  return {kind:playlist?.is_public?'public':'private',label:playlist?.is_public?'Public':'Private',details:''};
};
const playlistDropTrackIds=(raw=[])=>[...new Set(raw.map(x=>x&&typeof x==='object'?(x.ref||x.track_id||x.id):x).filter(Boolean).map(String))];

// Reorder an ID immediately before/after another ID, preserving all references.
function moveRailItem(ids, sourceId, targetId, after = false) {
  const list = [...ids];
  const from = list.indexOf(sourceId), to = list.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return list;
  list.splice(from, 1);
  const anchor = list.indexOf(targetId);
  list.splice(anchor + (after ? 1 : 0), 0, sourceId);
  return list;
}

// A playlist-card selection can replace its own DOM element during the click.
// e.target.closest() then loses the panel ancestry; the immutable dispatch
// path is the reliable source for outside-click decisions.
function playlistClickWasWithin(event, ...containers) {
  const path=typeof event?.composedPath==='function'?event.composedPath():[];
  return containers.some(container=>container && (path.includes(container) || container.contains?.(event?.target)));
}

// Deliberate drag-out removal threshold. A drag is removable only when the
// pointer is well outside the *scrollable list*, not merely between cards.
function playlistDragOutside(rect,x,y,threshold=72){
  if(!rect||!Number.isFinite(x)||!Number.isFinite(y)||x<=0||y<=0)return false;
  return x<rect.left-threshold||x>rect.right+threshold||y<rect.top-threshold||y>rect.bottom+threshold;
}

return {playlistIsUnfinished,playlistRailOrder,playlistRailStatus,playlistDropTrackIds,moveRailItem,playlistClickWasWithin,playlistDragOutside};
})();
// boot-stages.mjs
const WaspModule7=(()=>{
// The initial API requests run in parallel. The displayed stage is always a
// request that is still pending (rather than the label at a completed count).
const BOOT_STAGE_ICONS = Object.freeze({
  'Songs, artists and playlists': '/wasp-static/singer.29b59c2201e0b9dd2f7091b5.webp',
  'Songs': '/nav-icons/songs.gif',
  'Playlists': '/nav-icons/playlist.gif',
  'Site': '/nav-icons/internet.gif',
  'Reactions': '/nav-icons/reactions.gif',
  'Network peers': '/nav-icons/global-connection.gif?rev=1850d-netgif1',
});

function createBootStageTracker(names, update) {
  const stages = [...names];
  const pending = new Set(stages);
  let completed = 0;
  return {
    get current() { return stages.find(name => pending.has(name)) || null; },
    get completed() { return completed; },
    complete(name) {
      if (!pending.delete(name)) return;
      completed += 1;
      const active = stages.find(stage => pending.has(stage)) || 'Songs, artists and playlists';
      update(active, completed, stages.length);
    },
  };
}

return {BOOT_STAGE_ICONS,createBootStageTracker};
})();
// hive-startup.mjs
const WaspModule8=(()=>{
// WASP v18.9.0 — bounded HIVE metadata loading. No audio or UI dependencies.
async function fetchJsonBounded(url,ms=5000,fetchImpl=fetch){
  const ctrl=new AbortController();
  const timeout=setTimeout(()=>ctrl.abort(),Math.max(200,ms));
  try{
    const response=await fetchImpl(url,{signal:ctrl.signal,cache:'no-store'});
    if(!response.ok)return null;
    return await response.json();
  }catch{return null;}
  finally{clearTimeout(timeout);}
}
function cachedPeerTracks(peers,snapshots){
  const tracks=[];
  for(const peer of peers){
    if(!peer?.url)continue;
    const origin=String(peer.url).replace(/\/$/,'');
    const saved=snapshots.get(origin);
    if(!saved?.synced_at||!Array.isArray(saved.tracks))continue;
    for(const item of saved.tracks){
      if(!item?.id)continue;
      tracks.push({...item,id:origin+'|'+item.id,remote_id:item.id,origin,peer_name:peer.name||peer.url,peer_offline:true,cached_peer:true});
    }
  }
  return tracks;
}

return {fetchJsonBounded,cachedPeerTracks};
})();
// rss-home.mjs
const WaspModule9=(()=>{
// v18.3.0b RSS rail — independent of the persistent music player.
const escapeText=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safePublicUrl=s=>{try{const u=new URL(String(s||''));return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}};
function formatRSSItem(item){
 const link=safePublicUrl(item.url),cover=safePublicUrl(item.image);
 const media=cover?`<img loading="lazy" referrerpolicy="no-referrer" src="${escapeText(cover)}" alt="">`:'<span aria-hidden="true" class="rss-card-placeholder">◉</span>';
 const title=link?`<a href="${escapeText(link)}" target="_blank" rel="noopener noreferrer nofollow">${escapeText(item.title)}</a>`:`<b>${escapeText(item.title)}</b>`;
 return `<article class="rss-feed-item"><div class="rss-feed-media">${media}</div><div class="rss-feed-info">${title}${item.date?`<time class="rss-feed-date">${escapeText(item.date)}</time>`:''}<p class="muted">${escapeText(item.description||'')}</p></div></article>`;
}
async function mountHomeRSS(host,fetcher=fetch){
 if(!host?.isConnected)return;
 let manifest;try{const response=await fetcher('/api/rss',{cache:'no-store'});if(!response.ok)throw Error('RSS unavailable');manifest=await response.json();}
 catch{if(host.isConnected)host.remove();return;}
 if(!host.isConnected)return;
 if(!manifest.enabled||!manifest.tabs?.length){host.remove();return;}
 host.className='rss-home-block';
 const heading=manifest.heading?`<h2 class="rss-custom-heading">${escapeText(manifest.heading)}</h2>`:'';
 host.innerHTML=`<div class="rss-home-toolbar">${heading}<span class="rss-home-spacer"></span><button class="rss-refresh-button" type="button" title="Check for new RSS articles" aria-label="Refresh RSS feed">↻ Refresh feed</button></div><div class="rss-tab-bar"></div><div class="rss-home-body" role="tabpanel"></div><p class="rss-feed-status muted" role="status"></p>`;
 const bar=host.querySelector('.rss-tab-bar'),body=host.querySelector('.rss-home-body'),status=host.querySelector('.rss-feed-status'),refresh=host.querySelector('.rss-refresh-button');
 bar.dataset.position=manifest.position||'left';
 let generation=0,active=0;
 const show=async(index,force=false)=>{
   const tab=manifest.tabs[index];if(!tab)return;active=index;
   const my=++generation;
   [...bar.querySelectorAll('button')].forEach((b,i)=>b.setAttribute('aria-selected',String(i===index)));
   body.textContent='Loading feed…';status.textContent='';refresh.disabled=tab.kind==='embed';
   if(tab.kind==='embed'){
     const code=String(tab.code||'');
     if(/<\s*script\b|javascript\s*:|on\w+\s*=/i.test(code)){body.textContent='Unsupported active embed.';return;}
     const iframe=document.createElement('iframe');iframe.className='rss-embed-preview';iframe.setAttribute('sandbox','');iframe.setAttribute('referrerpolicy','no-referrer');iframe.setAttribute('loading','lazy');iframe.srcdoc=code;body.replaceChildren(iframe);return;
   }
   try{
     const path='/api/rss/feed/'+encodeURIComponent(tab.id)+(force?'?refresh=1':'');
     const r=await fetcher(path,{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'Feed unavailable');
     if(my!==generation||!host.isConnected)return;
     body.innerHTML=d.items?.length?`<div class="rss-feed-grid">${d.items.map(formatRSSItem).join('')}</div>`:'<p class="muted">No articles available in this feed yet.</p>';
     const when=d.updated_at?new Date(d.updated_at).toLocaleString():'';
     status.textContent=d.stale?'Showing saved articles; the publisher is temporarily unavailable.':d.refresh_throttled?'Recently checked. Refresh is limited to once per minute.':when?'Feed checked: '+when:'';
   }catch(e){if(my===generation&&host.isConnected){body.textContent='Could not load feed: '+e.message;status.textContent='';}}
 };
 const showTitles=manifest.show_titles!==false;
 bar.innerHTML=manifest.tabs.map((t,i)=>{
   const title=escapeText(t.title),custom=safePublicUrl(t.icon_url),icon=custom||'/wasp-static/logo.12c84d01666b00ffb0d73a30.webp';
   return `<button type="button" class="rss-tab-button${showTitles?'':' rss-icon-only'}" data-rss-idx="${i}" data-title="${title}" aria-label="${title}" title="${title}" aria-selected="${i===0}">${!showTitles||custom?`<img class="rss-tab-icon" src="${escapeText(icon)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:''}${showTitles?`<span>${title}</span>`:''}</button>`;
 }).join('');
 bar.addEventListener('click',e=>{const b=e.target.closest('[data-rss-idx]');if(b)void show(Number(b.dataset.rssIdx));});
 refresh.addEventListener('click',()=>{if(!refresh.disabled)void show(active,true);});
 void show(0);
}

return {formatRSSItem,mountHomeRSS};
})();
// art.js
const WaspModule10=(()=>{
// An album tag of "Unknown Album" (older uploads) or empty means the song is a single.
const albumName = (t) => (t.album && !/^unknown album$/i.test(t.album) ? t.album : "");
// A song can have several artists; it belongs to every one of them.
const artistsOf = (t) => (Array.isArray(t.artists) && t.artists.length ? t.artists : [t.artist || "Unknown Artist"]);
const artistLine = (t) => artistsOf(t).join(", ");
const primaryArtist = (t) => artistsOf(t)[0];
const artistArt = (name) =>
  !name || /^unknown/i.test(name) ? "" : "/art/artist?name=" + encodeURIComponent(name) + "&artv=15.0.3";
const albumArt = (t) =>
  albumName(t) && !/^unknown/i.test(primaryArtist(t))
    ? `/art/album?artist=${encodeURIComponent(primaryArtist(t))}&album=${encodeURIComponent(albumName(t))}&artv=15.0.3`
    : `/art/track?id=${encodeURIComponent(t.id)}&artv=15.0.3`;
// The front-page ad runs inside a sandboxed frame (no access to the site, its cookies or the admin session).
const adDoc = (html, stats) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>html,body{margin:0;height:100%;font-family:system-ui,sans-serif;color:#F3EFE8;background:transparent}</style></head><body>${stats ? `<script>window.adStats=${JSON.stringify(stats).replace(/</g, "\\u003c")}</script>` : ""}${html}</body></html>`;
const AD_SANDBOX = "allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation";

return {albumName,artistsOf,artistLine,primaryArtist,artistArt,albumArt,adDoc,AD_SANDBOX};
})();
// radio.js
const WaspModule11=(()=>{
// Radio: a queue of songs related to an artist's genre, mixing in the artist's own songs.
const {artistsOf}=WaspModule10;
const STOP = new Set(["music", "the", "and", "of"]);
const words = (list) => new Set(list.flatMap((g) => g.toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter((w) => w.length > 2 && !STOP.has(w)));
// How alike two genre lists are: a whole genre in common counts 3, a shared word ("punk") counts 1.
function relatedScore(a, b) {
  if (!a.length || !b.length) return 0;
  const B = b.map((x) => x.toLowerCase());
  const exact = a.filter((x) => B.includes(x.toLowerCase())).length;
  const wa = words(a), wb = words(b);
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return exact * 3 + shared;
}
const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// genres: { "Artist name": ["ska punk", ...] }. Returns { ids, matched } where matched = songs chosen because their genre is related.
function radioIds(tracks, genres, name, { target = 40, min = 30, seedCount = 6, first = null } = {}) {
  const mine = tracks.filter((t) => artistsOf(t).includes(name));
  const seedGenres = genres[name] || [];
  const scored = tracks.filter((t) => !artistsOf(t).includes(name))
    .map((t) => ({ t, s: Math.max(0, ...artistsOf(t).map((a) => relatedScore(seedGenres, genres[a] || []))) }));
  // closer genres are more likely to come first, but every related song has a chance
  const related = scored.filter((x) => x.s > 0).map((x) => ({ t: x.t, k: -Math.log(Math.random()) / (1 + x.s) }))
    .sort((p, q) => p.k - q.k).map((x) => x.t);
  const rest = shuffle(scored.filter((x) => x.s === 0).map((x) => x.t));
  const seed = first ? [first, ...shuffle(mine.filter((t) => t.id !== first.id))].slice(0, seedCount) : shuffle(mine).slice(0, seedCount);
  let pick = related.slice(0, Math.max(0, target - seed.length));
  const matched = pick.length;
  if (pick.length + seed.length < min) pick = pick.concat(rest.slice(0, min - pick.length - seed.length)); // not enough related songs: top up from the library
  const list = [...pick];
  seed.slice(1).forEach((t) => list.splice(Math.floor(Math.random() * Math.min(list.length + 1, 30)), 0, t));
  const ids = [...new Set([seed[0], ...list].filter(Boolean).map((t) => t.id))];
  return { ids, matched };
}

return {relatedScore,radioIds};
})();
// album-reactions.mjs
const WaspModule12=(()=>{
// Stable, entity-scoped identifiers. A vote belongs to the release, not its songs.
const normalizeAlbumPart = text => String(text||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
function albumReactionKey(album,artist){
 const a=normalizeAlbumPart(album),b=normalizeAlbumPart(artist);
 if(!a||!b||a.length>180||b.length>180)return '';
 return 'album:v1:'+JSON.stringify([a,b]);
}
function parseAlbumReactionKey(key){
 if(typeof key!=='string'||!key.startsWith('album:v1:')||key.length>512)return null;
 try{const pair=JSON.parse(key.slice(9));
  if(!Array.isArray(pair)||pair.length!==2||pair.some(x=>typeof x!=='string'))return null;
  const [album,artist]=pair;return albumReactionKey(album,artist)===key?{album,artist}:null;
 }catch{return null;}
}

return {normalizeAlbumPart,albumReactionKey,parseAlbumReactionKey};
})();
// artist-name.mjs
const WaspModule13=(()=>{
// WASP v18.5.0d hotfix 3: display-only artist identity. Never modify audio tags,
// database artist keys, or delist rules as a side effect of presentation.
// Align Cyrillic lookalikes with the backend (notably KoЯn -> Korn).
const LOOKALIKE={
  'а':'a','е':'e','о':'o','р':'p','с':'c','у':'y','х':'x',
  'і':'i','ї':'i','ј':'j','ѕ':'s','я':'r','в':'b','н':'h','к':'k','м':'m','т':'t'
};
function artistIdentity(name){
  const transliterated=String(name||'').normalize('NFKD').replace(/[а-яіїјѕ]/gi,c=>LOOKALIKE[c.toLowerCase()]||c);
  const ascii=transliterated.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  // Keep legacy ASCII keys unchanged; rescue fully non-Latin artist names
  // (e.g. +α/あるふぁきゅん。), previously all normalized to the empty key.
  return ascii || ('unicode '+transliterated.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim());
}
// "AC" may also be an independent artist. Repair only recognizable AC/DC
// recordings, and only when AC/DC is present in the same catalogue.
const ACDC_TITLES=new Set([
  'thunderstruck','highway to hell','back in black','hells bells','touch too much',
  'you shook me all night long','whole lotta rosie','rock n roll train',
  'for those about to rock we salute you','if you want blood youve got it',
  'dirty deeds done dirt cheap','let there be rock','tnt','shoot to thrill',
  'stiff upper lip','high voltage','the jack','its a long way to the top',
  'who made who','moneytalks','hell aint a bad place to be','down payment blues',
  'have a drink on me','ride on','problem child','live wire',
  'heatseeker','hard as a rock','rock or bust','realize','shot in the dark',
]);
const ACDC_ALBUMS=new Set([
  'highway to hell','back in black','the razors edge','black ice',
  'for those about to rock we salute you','dirty deeds done dirt cheap',
  'powerage','let there be rock','high voltage','tnt','ballbreaker',
  'stiff upper lip','fly on the wall','blow up your video','flick of the switch',
  'who made who','bonfire','rock or bust','power up','if you want blood youve got it',
  'overdriven and uncut the interviews',
]);
// AC_DC, AC-DC, AC/DC and AC/DC's stylized bolt all have the same
// normalized identity. Do not equate the entirely separate name "AC" unless
// a recording provides convincing evidence for the AC/DC attribution.
const GENERIC_ALBUMS=new Set(['greatest hits','the best of','best of','live','collection','unknown album','singles','compilation']);
const hasDirectAcDcCredit=name=>{
  const key=artistIdentity(name);
  return key==='ac dc'||key==='acdc';
};
function acDcAlbumEvidence(catalogue,artistsOf){
  const albums=new Set();
  for(const track of catalogue||[]){
    if(!artistsOf(track).some(hasDirectAcDcCredit))continue;
    const album=artistIdentity(track.album);
    if(album&&!GENERIC_ALBUMS.has(album))albums.add(album);
  }
  return albums;
}
function artistKeyForTrack(name,track,hasAcDc=false,acdcAlbums){
  const key=artistIdentity(name);
  if(key==='acdc')return 'ac dc';
  if(key!=='ac'||!hasAcDc||!track)return key;
  const title=artistIdentity(track.title);
  const album=artistIdentity(track.album);
  const explicitAlbumArtist=[track.album_artist,track.albumartist,track.albumArtist,...
    (Array.isArray(track.album_artists)?track.album_artists:[])].some(hasDirectAcDcCredit);
  // Artist name AC is ambiguous. Avoid tribute/cover compilations and avoid
  // extending a match based solely on an artist named AC somewhere else.
  const explicitAlbum=album.includes('ac dc') && !/\b(tribute|karaoke|cover|covers)\b/.test(album);
  const sharedRelease=album&&!GENERIC_ALBUMS.has(album)&&acdcAlbums?.has(album);
  return ACDC_TITLES.has(title)||ACDC_ALBUMS.has(album)||explicitAlbumArtist||explicitAlbum||sharedRelease?'ac dc':key;
}
function preferredArtistName(current,candidate,key){
  if(key==='ac dc')return 'AC/DC';
  if(key==='korn')return 'Korn';
  if(!current)return candidate;
  // Prefer already-authored mixed-case spelling over all-uppercase variants.
  const allCaps=s=>s===s.toUpperCase()&&/[A-Z]/.test(s)&&s.length>2;
  return allCaps(current)&&!allCaps(candidate)?candidate:current;
}

return {artistIdentity,acDcAlbumEvidence,artistKeyForTrack,preferredArtistName};
})();
// artist-index.mjs
const WaspModule14=(()=>{
// A catalogue-scoped index. Artist pages and badges share one identity map.
// Keep raw tags intact; group display variants without duplicating song counts.
const {artistIdentity,artistKeyForTrack,preferredArtistName,acDcAlbumEvidence}=WaspModule13;
function buildArtistIndex(catalogue, peerTracks, artistsOf, normalize, options={}) {
  const hasAcDc=options.hasAcDc??catalogue.some(t=>artistsOf(t).some(n=>['ac dc','acdc'].includes(artistIdentity(n))));
  const acdcAlbums=options.acdcAlbums??acDcAlbumEvidence(catalogue,artistsOf);
  const grouped=new Map(),sources=new Map(),coverKeys=new Map(),tracksByNormalized=new Map();
  const keyOf=(name,track)=>artistKeyForTrack(name,track,hasAcDc,acdcAlbums);
  const markSource=(name,track)=>{
    const key=keyOf(name,track);if(!key)return;
    let s=sources.get(key);if(!s){s={local:false,peer:false};sources.set(key,s);}
    const alternatives=Array.isArray(track.alternates)?track.alternates:[];
    const origins=[track.origin||'',...alternatives.map(a=>a.origin||'')];
    if(origins.includes(''))s.local=true;
    if(origins.some(Boolean))s.peer=true;
  };
  for(const track of catalogue){
    const names=[...new Set(artistsOf(track).filter(Boolean))];
    const seen=new Set();
    for(const name of names){
      const key=keyOf(name,track);if(!key||seen.has(key))continue;seen.add(key);
      let item=grouped.get(key);
      if(!item){item={id:name,name,songs:0,created:0,plays:0,tracks:[]};grouped.set(key,item);}
      item.name=preferredArtistName(item.name,name,key);item.id=item.name;
      item.songs++;item.tracks.push(track);
      item.created=Math.max(item.created,Number(track.created_at)||0);
      item.plays+=Number(track.plays)||0;
      markSource(name,track);
      if(track.origin&&!coverKeys.has(key))coverKeys.set(key,track.origin);
      if(!tracksByNormalized.has(key))tracksByNormalized.set(key,[]);
      tracksByNormalized.get(key).push(track);
    }
  }
  for(const track of peerTracks)for(const name of new Set(artistsOf(track).filter(Boolean)))markSource(name,track);
  const byName=new Map(),coverOrigin=new Map(),displayByKey=new Map();
  for(const [key,item] of grouped){
    byName.set(item.name,item);displayByKey.set(key,item.name);
    if(coverKeys.has(key))coverOrigin.set(item.name,coverKeys.get(key));
  }
  const alphabetical=[...byName.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const newest=[...byName.values()].sort((a,b)=>b.created-a.created||a.name.localeCompare(b.name));
  return {byName,sources,coverOrigin,tracksByNormalized,alphabetical,newest,hasAcDc,acdcAlbums,displayByKey,keyOf};
}

return {buildArtistIndex};
})();
// artists-sort.mjs
const WaspModule15=(()=>{
/** WASP v18.9.5b - deterministic, non-mutating sort of the entire artists index. */
const compareNames = new Intl.Collator(undefined, {sensitivity:'base', numeric:true});
const nameOrder = (a,b) => {
  const left=String(a?.name??'');
  const right=String(b?.name??'');
  return compareNames.compare(left,right) || (left<right?-1:left>right?1:0);
};
const countOf = entry => {
  const count=Number(entry?.songs);
  return Number.isFinite(count) && count>=0 ? count : 0;
};
/**
 * Name: A-Z by default, Z-A reversed.
 * Songs: most-first by default; fewest-first reversed.
 * Equal song counts always tie-break by name in the SAME direction as the mode.
 */
function sortArtistEntries(entries,{mode='name',reverse=false}={}){
  const dir=reverse?-1:1;
  return [...entries].sort((a,b)=>{
    const nameDifference=nameOrder(a,b)*dir;
    if(mode==='songs'){
      const countDifference=(countOf(b)-countOf(a))*dir;
      return countDifference||nameDifference;
    }
    return nameDifference;
  });
}

return {sortArtistEntries};
})();
// artist-merges.mjs
const WaspModule16=(()=>{
// Read-only artist display projection. Original recording credits remain unchanged.
const exactArtistKey=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
function artistMergeLookup(groups){
  const found=new Map();
  for(const group of groups||[]){
    const master=String(group.master_name||'').trim();if(!master)continue;
    for(const label of [master,group.primary_wasp_name,...(group.wasp_aliases||[])]){
      const key=exactArtistKey(label);if(!key)continue;
      const owners=found.get(key)||[];
      if(!owners.some(row=>row.master_artist_id===group.master_artist_id))owners.push(group);
      found.set(key,owners);
    }
  }
  return found;
}
function groupsForArtist(name,lookup){return lookup.get(exactArtistKey(name))||[];}
function groupForArtist(name,lookup){
  const groups=groupsForArtist(name,lookup);
  // The master's own name wins over aliases shared by collaboration tracks.
  return groups.find(g=>exactArtistKey(g.master_name)===exactArtistKey(name))||groups[0]||null;
}
function mergedCreditNames(track,artistsOf,lookup){
  const original=artistsOf(track),result=[];
  const add=name=>{if(name&&!result.some(n=>exactArtistKey(n)===exactArtistKey(name)))result.push(name);};
  for(const name of original){
    const owners=groupsForArtist(name,lookup);
    if(owners.length)for(const owner of owners)add(owner.master_name);
    else add(name);
  }
  const albumNames=Array.isArray(track?.album_artists)?track.album_artists:[];
  const joined=[];
  for(const names of [original,albumNames])if(names.length>1){
    for(const separator of [' & ', ', ', '; ', ' / '])joined.push(names.join(separator));
  }
  for(const full of [track?.artist,track?.album_artist,track?.albumArtist,track?.albumartist,...albumNames,...joined]){
    for(const group of groupsForArtist(full,lookup))add(group.master_name);
  }
  return result;
}
function artistAliasesForGroup(group){return [...new Set([group?.primary_wasp_name,...(group?.wasp_aliases||[])].filter(Boolean))];}

return {exactArtistKey,artistMergeLookup,groupsForArtist,groupForArtist,mergedCreditNames,artistAliasesForGroup};
})();
// search-index.mjs
const WaspModule17=(()=>{
// WASP v18.5: DOM-free search helpers. The index belongs to one catalogue
// revision and is discarded whenever tracks or delist visibility change.
// Keep the original case-insensitive substring matching semantics: no token,
// accent, or fuzzy matching changes are introduced by this optimization.
function createCatalogueSearchIndex(tracks,{artistsOf,artistLine,albumName,artistKey,canonicalArtistLine}) {
  const searchableText=new WeakMap();
  const visibleArtistKeys=new Set();
  const makeText=t=>`${t.title} ${artistLine(t)} ${albumName(t)} ${canonicalArtistLine?.(t)||""}`.toLowerCase();
  for(const t of tracks){
    searchableText.set(t,makeText(t));
    if(!t.delist_hidden){
      for(const artist of artistsOf(t))visibleArtistKeys.add(artistKey(artist,t));
    }
  }
  // Stable sorting matches Array.sort's original behavior for equal dates.
  const recentTracks=[...tracks].sort((a,b)=>b.created_at-a.created_at);
  function matchesTrack(t,needle){
    if(!needle)return true; // keep pre-v18.5 behavior for delisted-but-visible cards
    if(t.delist_hidden)return false;
    let text=searchableText.get(t);
    if(text===undefined){ // reaction and playlist tracks outside the main catalogue
      text=makeText(t);
      searchableText.set(t,text);
    }
    return text.includes(needle);
  }
  function recentMatches(needle,limit){
    const result=[];
    for(const track of recentTracks){
      if(matchesTrack(track,needle)){
        result.push(track);
        if(result.length>=limit)break;
      }
    }
    return result;
  }
  return {matchesTrack,visibleArtistKeys,recentTracks,recentMatches};
}

// Select top 5 fresh + 5 popular in O(N * 5) instead of sorting every album,
// artist, song and playlist twice for each search. Stable ordering on ties
// preserves the original Array.sort/take behavior. 'shuffle' stays injected
// so the home page retains its existing randomized mix and layout.
function selectMixedItems(items,newer,hotter,shuffle){
  const used=new Set();
  const top=(rank,count)=>{
    // Hold score next to each shortlisted candidate so each item's ranking
    // expression runs once, even in a catalogue with thousands of entries.
    const selected=[];
    for(const item of items){
      if(used.has(item.id))continue;
      const score=Number(rank(item))||0;
      let insertion=0;
      while(insertion<selected.length && score<=selected[insertion].score)insertion++;
      if(insertion<count){
        selected.splice(insertion,0,{item,score});
        if(selected.length>count)selected.pop();
      }
    }
    const result=selected.map(entry=>entry.item);
    for(const item of result)used.add(item.id);
    return result;
  };
  const fresh=top(newer,5);
  const hot=top(hotter,5);
  const rest=shuffle(items.filter(item=>!used.has(item.id)));
  const others=[];
  for(const item of rest){
    if(used.has(item.id))continue;
    used.add(item.id);others.push(item);
    if(others.length===10)break;
  }
  return shuffle([...fresh,...hot,...others]);
}

return {createCatalogueSearchIndex,selectMixedItems};
})();
// listening-index.mjs
const WaspModule18=(()=>{
// Source-aware constant-time lookups for Recently Listened and Currently Streaming.
// Build once per catalogue revision instead of scanning the whole HIVE for every
// visible history entry or live-stream tile.
function createListeningTrackIndex(tracks, localOrigin, canonicalOrigin = x => x) {
  const index = new Map();
  const add = (origin, id, track) => {
    if (!origin || !id) return;
    let source = index.get(origin);
    if (!source) { source = new Map(); index.set(origin, source); }
    // Preserve the first catalogue match, as the original Array.find did.
    if (!source.has(String(id))) source.set(String(id), track);
  };
  for (const track of tracks) {
    if (!track?.id) continue;
    const origin = track.origin || localOrigin;
    const id = track.remote_id || track.id;
    add(origin, id, track);
    const canonical = canonicalOrigin(origin);
    if (canonical && canonical !== origin) add(canonical, id, track);
    // Local records are also addressable directly by their un-namespaced ID.
    if (!track.origin) add(localOrigin, track.id, track);
  }
  return index;
}
function findListeningTrack(index, origin, id) {
  return id == null ? null : index.get(origin)?.get(String(id)) || null;
}

return {createListeningTrackIndex,findListeningTrack};
})();
// artist-discography.mjs
const WaspModule19=(()=>{
// Pure catalogue presentation helpers. All rankings are based on tracks that
// WASP can actually play; no external popularity figures are invented.
const yearOf = t => {const value=Number(t?.release_year || t?.year || 0);return Number.isInteger(value)&&value>=1850&&value<=new Date().getFullYear()+1?value:0;};
const norm=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const releasesType=(t,n)=>String(t?.release_type||t?.album_type||t?.release_primary_type||t?.primary_type||'').toLowerCase();
// A credited artist remains associated with a compilation even when the other
// tracks have different performers. Expand only an established, non-generic
// release; never add an unrelated "Greatest Hits" recording by title alone.
function expandArtistAlbumTracks(artistTracks,allTracks){
  const own=new Map((artistTracks||[]).filter(t=>t?.id).map(t=>[String(t.id),t]));
  const names=new Set((artistTracks||[]).map(t=>norm(t?.album)).filter(x=>x&&
    !/^(greatest hits|the greatest hits|best of|the best of|live|unknown album|demo|singles|compilation|collection|the collection|essentials)$/.test(x)));
  for(const t of allTracks||[]){
    if(!t?.id||own.has(String(t.id)))continue;
    if(names.has(norm(t.album)))own.set(String(t.id),t);
  }
  return [...own.values()];
}
// Preserve edition-specific album and single tags across duplicate local/peer
// recordings. The player can deduplicate audio routes, but the discography
// must use the original catalogue entries, or an entire release disappears.
function artistDiscographyTracks(name, originalCatalogue, artistsOf, identity=norm) {
  const wanted=identity(name);
  if(!wanted)return [];
  const all=(originalCatalogue||[]).filter(t=>t?.id);
  const credited=all.filter(t=>artistsOf(t).some(a=>identity(a,t)===wanted));
  return expandArtistAlbumTracks(credited,all);
}

// Both the artist overview and dedicated discography route display every
// indexed release. Filters never impose a second eight-release ceiling.
function visibleArtistDiscography(releases, type='all', sort='date', reverse=false) {
  const selected=(releases||[]).filter(r=>type==='all'||(type==='singles'?r.kind==='single':r.kind!=='single'));
  // Always group chronologically by decade, including while sorting the names
  // *within* decades. Reversing flips both decade and intra-decade order.
  return [...selected].sort((a,b)=>{
    const decadeOf=r=>Number(r.year)>=1850?Math.floor(Number(r.year)/10):-1;
    const d=decadeOf(b)-decadeOf(a);
    if(d)return reverse?-d:d;
    const by=sort==='name'?a.name.localeCompare(b.name):
      (Number(b.year)||0)-(Number(a.year)||0)||(Number(b.created)||0)-(Number(a.created)||0)||a.name.localeCompare(b.name);
    return reverse?-by:by;
  });
}

// Multiple peers may supply the same file under the same release. Collapse
// repeated recordings *within that release only*, retaining distinct album
// and single appearances of the same song.
function sameReleaseRecording(a,b) {
  if(!norm(a?.title)||norm(a.title)!==norm(b?.title))return false;
  const aArtist=norm((a.artists||[])[0]||a.artist),bArtist=norm((b.artists||[])[0]||b.artist);
  if(!aArtist||aArtist!==bArtist)return false;
  const da=Number(a.duration),db=Number(b.duration);
  return da>0&&db>0&&Math.abs(da-db)<=2;
}
function sourcePreference(t) {return t?.peer_offline?0:t?.origin?1:2;}

function buildArtistDiscography(tracks) {
  const releases=new Map();
  for(const t of tracks){
    if(!t?.id)continue;
    const name=String(t.album||'').trim()||String(t.title||'').trim()||'Untitled single';
    const key=norm(name)||String(t.id);
    let item=releases.get(key);
    if(!item){item={key,name,tracks:[],year:0,created:0,type:'',coverTrack:t};releases.set(key,item);}
    const duplicate=item.tracks.findIndex(x=>x.id===t.id||sameReleaseRecording(x,t));
    if(duplicate<0)item.tracks.push(t);
    else if(sourcePreference(t)>sourcePreference(item.tracks[duplicate]))item.tracks[duplicate]=t;
    item.year=Math.max(item.year,yearOf(t));
    item.created=Math.max(item.created,Number(t.created_at)||0);
    if(!item.type)item.type=releasesType(t);
    if(!item.coverTrack?.cover_url&&t.cover_url)item.coverTrack=t;
  }
  return [...releases.values()].map(item=>{
    const tag=item.type;
    // The release type is authoritative when supplied by tags. A single track
    // from an incomplete album is NOT sufficient evidence that it is a single.
    item.kind=/(compilation)/.test(tag)?'compilation':/(ep|single)/.test(tag)?'single':/(album|lp)/.test(tag)?'album':
      /(\bep\b|\bsingle\b)/i.test(item.name)?'single':item.tracks.length===1&&norm(item.name)===norm(item.tracks[0].title)?'single':'album';
    item.tracks.sort((a,b)=>(Number(a.disc_no)||1)-(Number(b.disc_no)||1)||(Number(a.track_no)||999)-(Number(b.track_no)||999)||String(a.title).localeCompare(String(b.title)));
    return item;
  }).sort((a,b)=>b.year-a.year||b.created-a.created||a.name.localeCompare(b.name));
}
function artistPopularTracks(tracks,limit=10){
  const sorted=[...new Map(tracks.filter(t=>t?.id).map(t=>[t.id,t])).values()].sort((a,b)=>
    (Number(b.plays)||0)-(Number(a.plays)||0)||(Number(b.created_at)||0)-(Number(a.created_at)||0)||String(a.title).localeCompare(String(b.title)));
  return {tracks:sorted.slice(0,limit),hasPlays:sorted.some(t=>Number(t.plays)>0)};
}
function featuringArtistPlaylists(artist,playlists,trackById,artistsOf,identity=norm){
  const wanted=identity(artist),seen=new Set();
  return playlists.map(p=>{
    if(!p||!p.id||seen.has(p.id))return null;seen.add(p.id);
    let count=0;
    for(const entry of Array.isArray(p.tracks)?p.tracks:[]){
      const raw=typeof entry==='object'?(entry.ref||entry.track_id||entry.id):entry;
      const id=String(raw||'');
      const fromOrigin=p.origin&&!id.startsWith(p.origin+'|')?p.origin+'|'+id:id;
      const t=trackById[id]||trackById[fromOrigin];
      if(t&&artistsOf(t).some(name=>identity(name,t)===wanted))count++;
    }
    return count?{playlist:p,count}:null;
  }).filter(Boolean).sort((a,b)=>b.count-a.count||String(a.playlist.name).localeCompare(String(b.playlist.name)));
}

return {expandArtistAlbumTracks,artistDiscographyTracks,visibleArtistDiscography,buildArtistDiscography,artistPopularTracks,featuringArtistPlaylists};
})();
// queue-session.mjs
const WaspModule20=(()=>{
// Per-tab WASP playback session. sessionStorage intentionally keeps tabs from
// overwriting one another while surviving refresh and same-tab navigation.
const QUEUE_KEY='wasp:playback-session:v1820';
const MAX_IDS=3000;
function makeQueueSnapshot({queue,qi,qLabel,playlistScope,ctxPl,shufKind,repeat,left,counted,position},now=Date.now()){
  if(!Array.isArray(queue)||!queue.length||qi<0||qi>=queue.length)return null;
  const ids=queue.slice(0,MAX_IDS).filter(x=>typeof x==='string'&&x.length<=512);
  const current=queue[qi];if(!ids.includes(current))return null;
  const scope=playlistScope&&typeof playlistScope.name==='string'?{
    id:String(playlistScope.id||'').slice(0,512),name:playlistScope.name.slice(0,256),
    ids:Array.isArray(playlistScope.ids)?playlistScope.ids.filter(x=>typeof x==='string').slice(0,MAX_IDS):[]
  }:null;
  return {v:1,savedAt:now,ids,current,index:qi,label:String(qLabel||'').slice(0,256),scope,
    contextId:typeof ctxPl==='string'?ctxPl.slice(0,512):typeof ctxPl?.id==='string'?ctxPl.id.slice(0,512):null,
    shuffle:String(shufKind||'').slice(0,32),repeat:[0,2,3].includes(repeat)?repeat:0,
    left:Math.max(0,Math.min(3,Number(left)||0)),counted:!!counted,
    position:Math.max(0,Math.min(86400,Number.isFinite(position)?position:0))};
}
function parseQueueSnapshot(raw,now=Date.now()){
  try{
    const data=typeof raw==='string'?JSON.parse(raw):raw;
    if(!data||data.v!==1||!Array.isArray(data.ids)||data.ids.length>MAX_IDS||
      data.ids.some(x=>typeof x!=='string'||x.length>512)||typeof data.current!=='string'||
      !data.ids.includes(data.current)||typeof data.savedAt!=='number'||
      now-data.savedAt>30*86400000||data.savedAt>now+60000)return null;
    return data;
  }catch{return null;}
}
function recoverQueueSnapshot(snapshot,lookup){
  if(!snapshot)return null;
  const ids=snapshot.ids.filter(id=>Boolean(lookup[id]));
  if(!ids.length)return null;
  const current=lookup[snapshot.current]?snapshot.current:ids[0];
  const index=Number.isInteger(snapshot.index)&&ids[snapshot.index]===current?snapshot.index:ids.indexOf(current);
  return {ids,current,index,position:current===snapshot.current?Math.max(0,Number(snapshot.position)||0):0,
    counted:current===snapshot.current&&!!snapshot.counted,
    scope:snapshot.scope?{...snapshot.scope,ids:snapshot.scope.ids.filter(id=>!!lookup[id])}:null};
}

return {QUEUE_KEY,makeQueueSnapshot,parseQueueSnapshot,recoverQueueSnapshot};
})();
// radio-builder.js
const WaspModule21=(()=>{
// Radio and playlist suggestions use catalogue metadata only. No audio or
// playlist data is changed unless a member explicitly saves a selection.
const normal = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const artistNames = track => Array.isArray(track?.artists) && track.artists.length ? track.artists : [track?.artist || ''];
const trackYear = t => {const y=Number(t?.release_year || t?.year || 0); return Number.isInteger(y)&&y>=1850&&y<=new Date().getFullYear()+1?y:0;};
const trackGenres = (t, known={}) => {
  const raw=[t?.genre, ...(Array.isArray(t?.genres)?t.genres:[])];
  artistNames(t).forEach(a=>raw.push(...(known[a]||[])));
  return [...new Set(raw.flatMap(g=>String(g||'').split(/[,;|]/)).map(x=>x.trim()).filter(Boolean))];
};
const tokens = s=>new Set(normal(s).split(' ').filter(Boolean));
function similarity(a,b){const A=tokens(a),B=tokens(b);if(!A.size||!B.size)return 0;let both=0;for(const w of A)if(B.has(w))both++;return 2*both/(A.size+B.size);}
const protectedVersion = name => (normal(name).match(/\b(live|remix|remaster|acoustic|instrumental|demo|karaoke|radio edit|sped up|slowed)\b/g)||[]).sort().join(' ');
const baseTitle = title => String(title||'').replace(/\s*[([]\s*(?:feat\.?|ft\.?|featuring)\b[^)\]]*[)\]]/ig,'').replace(/\b(feat\.?|ft\.?|featuring)\s+.+$/i,'').trim();
function duplicateCandidates(ids, byId){
 const groups=[];const used=new Set();
 for(let i=0;i<ids.length;i++){
   if(used.has(i))continue;
   const t=byId[ids[i]];if(!t?.title)continue;
   const group=[i],artists=artistNames(t).map(normal).filter(Boolean),version=protectedVersion(t.title);
   for(let j=i+1;j<ids.length;j++){
     const u=byId[ids[j]];if(!u?.title)continue;
     const their=artistNames(u).map(normal).filter(Boolean);
     if(!artists.some(a=>their.includes(a)))continue;
     // Different live, demo or remix editions remain separate unless the title is identical.
     if(protectedVersion(u.title)!==version)continue;
     const titleScore=similarity(baseTitle(t.title),baseTitle(u.title));
     if(titleScore<.87)continue;
     // Two distinct releases of similar names are suggestions, never auto-removals.
     group.push(j);used.add(j);
   }
   if(group.length>1){groups.push(group);used.add(i);}
 }
 return groups;
}
function artistSearchTokens(input){return [...new Set(String(input||'').split(',').map(s=>s.trim()).filter(Boolean))];}
const randomShuffle = (rows,rnd=Math.random)=>{const a=[...rows];for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const genreRelated = (a,b) => {
 const A=a.map(normal),B=b.map(normal);if(!A.length||!B.length)return false;
 if(A.some(g=>B.includes(g)))return true;
 // Related genres must share a meaningful tag component, not generic 'music'.
 const common=new Set(A.flatMap(g=>g.split(' ')).filter(w=>w.length>3&&!['music','rock','indie'].includes(w)));
 return B.some(g=>g.split(' ').some(w=>common.has(w)));
};
function createRadioSelection({tracks=[],mode='decade',decade=1980,artist='',selectedGenres=[],knownGenres={},similarArtists=[],topTracks=[],count=20,rnd=Math.random}={}) {
 const desired=Math.min(100,Math.max(1,Math.floor(Number(count)||20)));
 const playable=tracks.filter(t=>t&&t.id&&!t.peer_offline);
 let eligible=[];
 if(mode==='decade')eligible=playable.filter(t=>{const y=trackYear(t);return y>0&&(decade==='pre'?y<1960:Math.floor(y/10)*10===Number(decade));});
 if(mode==='genre'){
   const selected=selectedGenres.map(normal).filter(Boolean);
   eligible=playable.filter(t=>trackGenres(t,knownGenres).some(g=>selected.includes(normal(g))));
 }
 if(mode==='artist'){
   const key=normal(artist),close=new Set(similarArtists.map(normal).filter(Boolean));
   const seedGenres=Object.entries(knownGenres).filter(([a])=>normal(a)===key).flatMap(([,g])=>g);
   const direct=playable.filter(t=>artistNames(t).some(a=>normal(a)===key));
   const others=playable.filter(t=>!direct.includes(t)&&artistNames(t).some(a=>close.has(normal(a))||genreRelated(seedGenres,knownGenres[a]||[])));
   eligible=[...randomShuffle(direct,rnd),...randomShuffle(others,rnd)];
 }
 if(mode==='top'){
   const indexed=new Map();for(const t of playable){const k=normal(t.title)+'|'+normal(artistNames(t)[0]);if(!indexed.has(k))indexed.set(k,t);}
   eligible=topTracks.map(r=>{const name=normal(r.name||r.title),artist=normal(r.artist);return indexed.get(name+'|'+artist)||playable.find(t=>normal(t.title)===name&&artistNames(t).some(a=>{const k=normal(a);return k===artist||(k.length>2&&artist.includes(k));}));}).filter(Boolean);
 }
 const unique=[...new Map(eligible.map(t=>[t.id,t])).values()];
 const chosen=mode==='artist'||mode==='top'?unique.slice(0,desired):randomShuffle(unique,rnd).slice(0,desired);
 return {ids:chosen.map(t=>t.id),requested:desired,available:unique.length,limited:unique.length<desired};
}

return {normal,artistNames,trackYear,trackGenres,duplicateCandidates,artistSearchTokens,createRadioSelection};
})();
// sidebar-bbcode.js
const WaspModule22=(()=>{
// Safe, small-footprint BBCode for the public-site credits footer.
// Only a small set of tags is recognized; no raw HTML or JavaScript is executed.
const SAFE_COLORS = new Set(['white', 'gray', 'grey', 'silver', 'green', 'yellow', 'orange', 'red', 'blue']);
function safeSidebarUrl(value) {
  const raw=String(value || '').trim();
  // Disallow data:, javascript:, protocol-relative URLs and off-origin HTTP.
  if (/^\/(?!\/)[^\s<>]*$/.test(raw)) return raw;
  if (!/^https:\/\//i.test(raw)) return '';
  try { const u=new URL(raw); return u.protocol==='https:' && !u.username && !u.password ? u.href : ''; }
  catch { return ''; }
}
function safeColor(value) {
  const s=String(value||'').trim().toLowerCase();
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(s) || SAFE_COLORS.has(s) ? s : '';
}

function renderSidebarBBCode(target, raw) {
  target.replaceChildren();
  const input=String(raw||'').slice(0,8000);
  // Images are deliberately matched as a complete pair, so their URL text
  // cannot be interpreted as markup. Unrecognized tags are harmless text.
  const token=/\[img\]([\s\S]*?)\[\/img\]|\[(\/)?(b|i|u|center|color|url|br)(?:=([^\]\r\n]+))?\]/gi;
  const levels=[{tag:'root',node:target}];
  let pos=0, match, count=0;
  const current=()=>levels[levels.length-1].node;
  const addText=text=>{ if(text)current().append(document.createTextNode(text)); };
  while((match=token.exec(input))!==null && count++<350) {
    addText(input.slice(pos,match.index));pos=token.lastIndex;
    if (match[1]!==undefined) {
      const url=safeSidebarUrl(match[1]);
      if(url){const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';current().append(img);}
      else addText(match[0]);
      continue;
    }
    const closing=!!match[2],tag=match[3].toLowerCase(),arg=match[4]||'';
    if(tag==='br'&&!closing){current().append(document.createElement('br'));continue;}
    if (closing) {
      if(levels.length>1 && levels[levels.length-1].tag===tag){
        const last=levels.pop();
        if(tag==='url' && last.fromText){
          const url=safeSidebarUrl(last.node.textContent);
          if(url){last.node.href=url;} else last.node.replaceWith(document.createTextNode(last.node.textContent));
        }
      } else addText(match[0]);
      continue;
    }
    if(levels.length>12){addText(match[0]);continue;}
    if(tag==='color'&&!safeColor(arg)){addText(match[0]);continue;}
    const url=tag==='url' ? safeSidebarUrl(arg) : '';
    if(tag==='url'&&arg&&!url){addText(match[0]);continue;}
    const element=document.createElement(({b:'strong',i:'em',u:'u',center:'span',color:'span',url:'a'})[tag]);
    if(tag==='center')element.className='bb-center';
    if(tag==='color')element.style.color=safeColor(arg);
    if(tag==='url'){
      if(url)element.href=url;
      element.target='_blank';element.rel='noopener noreferrer';element.referrerPolicy='no-referrer';
    }
    current().append(element);levels.push({tag,node:element,fromText:tag==='url'&&!arg});
  }
  addText(input.slice(pos));
}

// Safely display credits saved by the older HTML editor. Scripts, styles and
// arbitrary attributes are discarded; existing database values are retained
// untouched, so an upgrade cannot erase previously saved work.
function legacySidebarToBBCode(source) {
  const raw=String(source||'');
  if(!raw.includes('<'))return raw;
  if(typeof DOMParser==='undefined')return raw.replace(/<[^>]*>/g,'');
  const parsed=new DOMParser().parseFromString(raw,'text/html');
  const walk=node=>{
    if(node.nodeType===3)return node.nodeValue||'';
    if(node.nodeType!==1)return '';
    const tag=node.tagName.toLowerCase();
    if(['script','style','iframe','object','embed','svg','head','noscript'].includes(tag))return '';
    if(tag==='br')return '\n';
    if(tag==='img'){const url=safeSidebarUrl(node.getAttribute('src'));return url?`[img]${url}[/img]`:'';}
    const content=Array.from(node.childNodes).map(walk).join('');
    if(tag==='a'){
      const url=safeSidebarUrl(node.getAttribute('href'));
      return url?`[url=${url}]${content}[/url]`:content;
    }
    if(['b','strong'].includes(tag))return `[b]${content}[/b]`;
    if(['i','em'].includes(tag))return `[i]${content}[/i]`;
    if(tag==='u')return `[u]${content}[/u]`;
    if(['div','p','li','h1','h2','h3','section'].includes(tag))return content+'\n';
    return content;
  };
  return Array.from(parsed.body.childNodes).map(walk).join('').trim();
}

return {renderSidebarBBCode,legacySidebarToBBCode};
})();
// app.js
const WaspModule23=(()=>{
const {collectionPage,collectPlaylist,resolveSavedQueue}=WaspModule0;
const {startupRead,bootTrace,reuseLocal}=WaspModule1;
const startup=bootTrace();
window.__waspStartupTrace=startup.read;
let resilient=false,bootPending=true,accountEpoch=0,peerSeed=null;
function legacy(reason){
 startup.add('legacy',reason);
 window.__waspBoot?.status('Fast Home','Full catalogue: '+reason);
 bootPending=false;
 return load();
}
const {hardened,pollablePeer,configureNetwork,readNetworkFlag,siteSettings,installArt,localRevision,deferArt,nextInterval}=WaspModule2;
function imageSource(src){
 if(!deferArt())return 'src="'+esc(src)+'"';
 return 'data-wasp-art="'+esc(localRevision(src,fastHomeData?.revision||catalogueRevision))+'"';
}
function readSite(fresh=false){
 return siteSettings(()=>fastJSON('/api/site',{timeout:6500}),fresh);
}
const {createStartupPerformance}=WaspModule3;
const {configureDelta,resetDelta}=WaspModule4;
const {canStartFastHome,fastQueueIds,normalizeFastTracks,fastJSON}=WaspModule5;
// Opt-in developer diagnostics only. Does not send performance data anywhere.
// The legacy app loader and all requests remain the sole production path.
window.__waspV19Perf=createStartupPerformance({
  enabled:new URLSearchParams(location.search).get('wasp_perf')==='1',
  startAt:0 // performance.now() is relative to navigation start, not module import.
});
const {playlistRailOrder,playlistRailStatus,playlistDropTrackIds,moveRailItem,playlistClickWasWithin,playlistDragOutside}=WaspModule6;
const {BOOT_STAGE_ICONS,createBootStageTracker}=WaspModule7;
const {fetchJsonBounded,cachedPeerTracks}=WaspModule8;
const {mountHomeRSS}=WaspModule9;
const {radioIds}=WaspModule11;
const {albumReactionKey}=WaspModule12;
const {buildArtistIndex}=WaspModule14;
const {sortArtistEntries}=WaspModule15;
const {artistMergeLookup,mergedCreditNames,groupForArtist,artistAliasesForGroup,exactArtistKey}=WaspModule16;
const {artistIdentity,artistKeyForTrack}=WaspModule13;
const {createCatalogueSearchIndex,selectMixedItems}=WaspModule17;
const {createListeningTrackIndex,findListeningTrack}=WaspModule18;
const {buildArtistDiscography,artistDiscographyTracks,visibleArtistDiscography,artistPopularTracks,featuringArtistPlaylists}=WaspModule19;
const {QUEUE_KEY,makeQueueSnapshot,parseQueueSnapshot,recoverQueueSnapshot}=WaspModule20;
const {createRadioSelection,duplicateCandidates,artistSearchTokens,trackYear,trackGenres,normal}=WaspModule21;
const {renderSidebarBBCode,legacySidebarToBBCode}=WaspModule22;
const {artistArt:_artistArt,albumArt:_albumArt,albumName,artistsOf,artistLine,primaryArtist,adDoc,AD_SANDBOX}=WaspModule10;
// v13: Docker injects same-origin relay_base in the local peer registry.
// Cloudflare Workers keep using their existing direct-peer behavior.
const peerRelays = new Map();
const peerSourceOrigins = new Map();
const peerCanonicalOrigins = new Map();
function registeredPeerOrigin(origin) { return peerSourceOrigins.get(origin) || origin; }
function peerResourceUrl(origin, resource) {
  const base=peerRelays.get(String(origin||'').replace(/\/$/,'')) || String(origin||'').replace(/\/$/,'');
  return base + resource;
}
function registerPeerRelay(peer) {
  if (!peer || !peer.url) return;
  const origin=String(peer.url).replace(/\/$/,'');
  const base=peer.relay_base || origin;
  let lookupChanged=peerRelays.get(origin)!==base || peerSourceOrigins.get(origin)!==origin;
  peerRelays.set(origin,base);
  peerSourceOrigins.set(origin,origin);
  for (const alias of (Array.isArray(peer.origin_aliases) ? peer.origin_aliases : [])) {
    try { const canonical=new URL(alias).origin;
      if(peerRelays.get(canonical)!==base||peerSourceOrigins.get(canonical)!==origin)lookupChanged=true;
      peerRelays.set(canonical,base);peerSourceOrigins.set(canonical,origin);
      if(!peerCanonicalOrigins.has(origin))peerCanonicalOrigins.set(origin,canonical);
    } catch {}
  }
  if(lookupChanged)listeningTrackIndexCache=null;
}
// Prefix peer origin so remote artwork and audio are fetched from Docker's
// local gateway when available, rather than from a browser-blocked Tailscale IP.
const albumArt = (t) => {
  // A peer track's public id is namespaced here, but its artwork endpoint expects
  // the original ID assigned by that peer (not origin|id).
  const u = _albumArt(t && t.remote_id ? {...t,id:t.remote_id} : t);
  return t && t.origin && u.startsWith("/") ? peerResourceUrl(t.origin,u) : u;
};
// Master artwork: PollenForager's saved first photo, then the original WASP
// credit's artwork, then the WASP icon. Never leave a merged artist avatar blank.
const artistArt = (name, origin) => {
  const group=groupForName(name);
  const isMaster=group&&exactArtistKey(group.master_name)===exactArtistKey(name);
  if(isMaster&&!group.manual&&/^[A-Za-z0-9_-]{1,90}$/.test(group.master_artist_id))
    return '/api/bioscrapper/photo?artist_id='+encodeURIComponent(group.master_artist_id)+'&index=0';
  const source=isMaster?(group.primary_wasp_name||group.wasp_aliases?.[0]||name):name;
  const u=_artistArt(source);
  const peerOrigin=origin||getArtistIndex().coverOrigin.get(getArtistIndex().displayByKey.get(artistIdentity(source))||source);
  return peerOrigin&&u.startsWith('/')?peerResourceUrl(peerOrigin,u):u||'/wasp-static/logo.12c84d01666b00ffb0d73a30.webp';
};
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (s) => { s = Math.floor(s || 0); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const plural = (n, w) => `${n} ${n === 1 ? w : w + "s"}`;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const audio = $("#audio");
const TABS = { recent: "Recently added", top: "Most listened", listened: "Recently listened", artists: "Artists", playlists: "Playlists", radio: "Radio", hearts: "Most hearted", stars: "Most starred", user: "My playlists", profile: "Profile", request: "Request" };
// Icon assets are the original user-supplied images; dark glyphs get a light CSS treatment.
const NAV_ICONS = {home:'/nav-icons/home.webp',...Object.fromEntries(Object.keys(TABS).map((key) => [key, key === "stars" ? "/star.png" : key === "profile" ? "/nav-icons/settings.png" : `/nav-icons/${key}.png`]))};
const originalIcons={...NAV_ICONS};
for(const key in NAV_ICONS) NAV_ICONS[key]='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
function showIcons(set){
 Object.assign(NAV_ICONS,originalIcons,set);
 document.querySelectorAll('img[data-wasp-icon]').forEach(el=>el.src=NAV_ICONS[el.dataset.waspIcon]);
}
import('/wasp-static/navigation.e5912444cfa1daeaf8cdb8b9.js').then(m=>showIcons(m.default),()=>showIcons({}));

let sidebarCollapsed = store.get('sidebarCollapsed', false) === true;
const sidebarTooltip = $('#sidebarHoverTip');
function hideSidebarTooltip() { if(sidebarTooltip) sidebarTooltip.hidden=true; }
function showSidebarTooltip(text, x, y) {
  if(!sidebarCollapsed || !sidebarTooltip) return hideSidebarTooltip();
  sidebarTooltip.textContent = text;
  sidebarTooltip.hidden=false;
  const w=sidebarTooltip.offsetWidth,h=sidebarTooltip.offsetHeight;
  sidebarTooltip.style.left = Math.max(8,Math.min(x+16,window.innerWidth-w-8))+'px';
  sidebarTooltip.style.top = Math.max(8,Math.min(y+16,window.innerHeight-h-8))+'px';
}
function setSidebarCollapsed(value) {
  sidebarCollapsed=Boolean(value);
  document.body.classList.toggle('sidebar-collapsed',sidebarCollapsed);
  const toggle=$('#sidebarToggle');
  if(toggle){
    toggle.setAttribute('aria-expanded',String(!sidebarCollapsed));
    toggle.setAttribute('aria-label',sidebarCollapsed?'Expand sidebar':'Collapse sidebar');
    toggle.title=sidebarCollapsed?'Expand sidebar':'Collapse sidebar';
  }
  store.set('sidebarCollapsed',sidebarCollapsed);
  hideSidebarTooltip();
}
setSidebarCollapsed(sidebarCollapsed);
$('#sidebarToggle').addEventListener('click',()=>setSidebarCollapsed(!sidebarCollapsed));

// WASP v18.8 — separate mobile menu state; the existing desktop sidebar
// collapse preference and audio/player DOM must remain untouched.
const mobileNavMedia=window.matchMedia('(max-width:760px)');
const mobileNavToggle=$('#mobileNavToggle');
const mobileNavClose=$('#mobileNavClose');
const mobileNav=$('#mobileNav');
function setMobileNavOpen(open,{restoreFocus=false}={}) {
  const active=Boolean(open && mobileNavMedia.matches);
  document.body.classList.toggle('mobile-nav-open',active);
  mobileNavToggle.setAttribute('aria-expanded',String(active));
  mobileNavToggle.setAttribute('aria-label',active?'Close navigation menu':'Open navigation menu');
  mobileNavToggle.title=active?'Close menu':'Open menu';
  // Hide the menu from keyboard/screen-reader navigation when not displayed.
  mobileNav.inert=mobileNavMedia.matches && !active;
  if(active)mobileNavClose.focus();
  else if(restoreFocus && mobileNavMedia.matches)mobileNavToggle.focus();
}
mobileNavToggle.addEventListener('click',()=>setMobileNavOpen(!document.body.classList.contains('mobile-nav-open'),{restoreFocus:true}));
mobileNavClose.addEventListener('click',()=>setMobileNavOpen(false,{restoreFocus:true}));
mobileNav.addEventListener('click',event=>{
  if(event.target.closest('a[href^="#"]'))setMobileNavOpen(false);
});
window.addEventListener('hashchange',()=>setMobileNavOpen(false));
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&document.body.classList.contains('mobile-nav-open')){
    event.preventDefault();setMobileNavOpen(false,{restoreFocus:true});
  }
});
function updateMobileNavBreakpoint(){
  setMobileNavOpen(false);
  // Keep guest-only menu entries hidden on both mobile and desktop.
  if(typeof renderNav==='function'){
    const {a}=parse();
    renderNav(a==='artist'||a==='similar'?'artists':a==='playlist'?'playlists':a==='album'?'recent':a);
  }
}
mobileNavMedia.addEventListener?.('change',updateMobileNavBreakpoint);
setMobileNavOpen(false);

$('#nav').addEventListener('pointerover',e=>{
  const item=e.target.closest('.nav-item');
  if(item)showSidebarTooltip(item.dataset.label,e.clientX,e.clientY);
});
$('#nav').addEventListener('pointermove',e=>{
  const item=e.target.closest('.nav-item');
  if(item)showSidebarTooltip(item.dataset.label,e.clientX,e.clientY);
});
$('#nav').addEventListener('pointerleave',hideSidebarTooltip);
$('#nav').addEventListener('focusin',e=>{
  const item=e.target.closest('.nav-item');
  if(item){const r=item.getBoundingClientRect();showSidebarTooltip(item.dataset.label,r.right,r.top+8);}
});
$('#nav').addEventListener('focusout',hideSidebarTooltip);
window.addEventListener('scroll',hideSidebarTooltip,true);
window.addEventListener('blur',hideSidebarTooltip);
const KEY = { heart: "hearts", like: "likes", dislike: "dislikes" };

let tracks = [], byId = {}, playlists = [], userPublicPlaylists = [], peerPlaylists = [], query = "";
let peerTrackLookup = new Map();
// Delisting is an instance-local playback restriction. Keep the cards, titles,
// and historical telemetry; only playback and optional search are affected.
let localDelists={rules:[],searchable:true};
const normDelist=v=>String(v||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
function delistReason(t){
  if(!t||!localDelists.rules?.length)return '';
  const names=artistsOf(t).map(normDelist),title=normDelist(t.title);
  for(const rule of localDelists.rules){
    if(rule.kind==='artist'&&names.includes(rule.key_artist))return 'artist';
    if(rule.kind==='song'&&title===rule.key_title&&names.includes(rule.key_artist))return 'song';
  }
  return '';
}
function delistHidden(t){
 if(!t)return false;
 const names=artistsOf(t).map(normDelist),title=normDelist(t.title);
 return (localDelists.rules||[]).some(r=>Boolean(Number(r.hide_search))&&names.includes(r.key_artist)&&
  (r.kind==='artist'||(r.kind==='song'&&title===r.key_title)));
}
function markDelistedTrack(t){if(t){t.delist_reason=delistReason(t);t.delisted=!!t.delist_reason;t.delist_hidden=delistHidden(t);}return t;}
function applyDelists(){
  for(const t of tracks)markDelistedTrack(t);
  for(const t of peerTrackLookup.values())markDelistedTrack(t);
  for(const t of Object.values(byId))markDelistedTrack(t);
  for(const t of peerReactionTracks.values())markDelistedTrack(t);
}
let policyRead=0,policyApplied=0,lastPolicyTime=0;
async function refreshDelists({rerender=false,signal}={}){
  const ticket=++policyRead;
  try{
    const r=await fetch('/api/delists',{cache:'no-store',signal});if(!r.ok)return;
    const next=await r.json();if(!Array.isArray(next.rules))return;
    const changed=JSON.stringify(localDelists)!==JSON.stringify(next);
    if(ticket<policyApplied)return true;
    policyApplied=ticket;lastPolicyTime=Date.now();
    if(hardened()&&!changed)return true;
    localDelists=next;applyDelists();
    if(changed&&cur()?.delisted){routingIntent=false;clearRouteTimer();audio.pause();audio.removeAttribute('src');audio.load();routeNotice('This track has been delisted on this server.');}
    if(changed){if(rerender)resetDelta();invalidateArtistIndex();starRankingCache.clear();}
    if(changed&&rerender){richState=null;collectionView=null;render();}
    return true;
  }catch{}
}
setInterval(()=>{if(!document.hidden)void refreshDelists({rerender:true});},30000);

// Recreated only after loading a fresh catalogue (including peer snapshots).
// Artist cards never scan the entire local/HIVE library one by one.
// PollenForager approved artist groups affect ONLY catalogue presentation.
// Original tags, file hashes, delist decisions and track references are intact.
let appliedArtistMerges=[],artistMergeIndex=new Map(),artistMergeFetched=false;
const groupForName=name=>groupForArtist(name,artistMergeIndex);
const mergedArtistsOf=track=>mergedCreditNames(track,artistsOf,artistMergeIndex);
function artistMatchesSearch(name,query){
 const group=groupForName(name);
 const variants=group?[name,...artistAliasesForGroup(group)]:[name];
 return variants.some(value=>artistIdentity(value).includes(query));
}
async function refreshArtistMergeMap({rerender=true}={}){
  try{
    const response=await fetch('/api/bioscrapper/merges',{cache:'no-store',signal:AbortSignal.timeout(2200)});
    if(!response.ok)return;
    const data=await response.json();
    const next=data.enabled&&Array.isArray(data.items)?data.items:[];
    if(JSON.stringify(next)===JSON.stringify(appliedArtistMerges))return;
    appliedArtistMerges=next;artistMergeIndex=artistMergeLookup(next);
    invalidateArtistIndex();
    if(rerender&&!loadingCatalogue)render();
  }catch{/* PollenForager unavailable never blocks the original music catalogue. */}
  finally{artistMergeFetched=true;}
}
let artistIndexCache = null;
let searchIndexCache = null;
let listeningTrackIndexCache = null;
let recentAlbumCache = null;
let homeAlbumCache = null;
let homePlaylistCache = null;
function invalidateArtistIndex() {
  artistIndexCache=null;
  searchIndexCache=null;
  listeningTrackIndexCache=null;
  recentAlbumCache=null;
  homeAlbumCache=null;
  homePlaylistCache=null;
}
function getArtistIndex() {
  if(currentRich(richState)&&richState.index)return richState.index;
  if (!artistIndexCache) artistIndexCache=buildArtistIndex(tracks,peerTrackLookup.values(),mergedArtistsOf,normalizeRecording);
  return artistIndexCache;
}
function canonicalArtistKey(name,track){
  const index=getArtistIndex();
  const canonical=groupForName(name)?.master_name||name;
  return artistKeyForTrack(canonical,track,index.hasAcDc,index.acdcAlbums);
}
function displayArtistName(name,track){
  const index=getArtistIndex(),master=groupForName(name)?.master_name||name;
  const key=artistKeyForTrack(master,track,index.hasAcDc,index.acdcAlbums);
  return index.displayByKey.get(key)||master;
}
function canonicalArtistLine(track){
  return [...new Set(mergedArtistsOf(track).map(name=>displayArtistName(name,track)))].join(', ');
}
// Index visible, searchable metadata once per catalogue/delist change. Reaction
// history can hold remote tracks outside the main catalogue; those are indexed
// lazily by WeakMap without changing the exact title/artist/album matching rules.
function getSearchIndex() {
  if (!searchIndexCache) searchIndexCache=createCatalogueSearchIndex(tracks,{
    artistsOf,artistLine,albumName,artistKey:(name,track)=>canonicalArtistKey(name,track),canonicalArtistLine
  });
  return searchIndexCache;
}

let primaryPeerOrigin = "";
let peerSnapshots = new Map();
let stalePeerSnapshots = new Set();
let recentListens = [];
let activeListeningKeys = new Set();
let activeStreamTracks = [];
let activeListenerCount = 0;
let activeListenerCountPartial = false;
const MAX_CURRENTLY_STREAMING = 30;
let recentBusy=false,liveBusy=false;
const recentSourceEvents=new Map(),liveSourceSnapshots=new Map(),liveSourceSequence=new Map();
const recentSessionKey='wasp:recent-listens:v186';
try{
  const saved=JSON.parse(sessionStorage.getItem(recentSessionKey)||'null');
  if(saved && Date.now()-saved.at<180000 && Array.isArray(saved.events)){
    recentListens=saved.events.slice(0,50);
    for(const event of recentListens){
      const key=event.source_server||location.origin;
      if(!recentSourceEvents.has(key))recentSourceEvents.set(key,[]);
      recentSourceEvents.get(key).push(event);
    }
  }
}catch{}
let liveEventStream=null,liveEventStreamFailed=false,liveRefreshTimer=null;
let listeningSourcesCache=null,listeningSourcesAt=0,listeningSourcesPromise=null;
let lastLiveRenderSignature="";
const lastLivePeerPoll=new Map();
// Peer lookup is shared across both independently refreshed sections; no
// active-stream request may delay the Recently Listened timeline.
async function listeningSources(){
  if(listeningSourcesCache && Date.now()-listeningSourcesAt<30000)return listeningSourcesCache;
  if(listeningSourcesPromise)return listeningSourcesPromise;
  listeningSourcesPromise=(async()=>{
    const r=await fetch('/api/network/peers',{cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(!r.ok)throw Error('Peer lookup unavailable');
    const peers=arr(await r.json()).filter(pollablePeer);peers.forEach(registerPeerRelay);
    listeningSourcesCache=[{base:'',origin:location.origin},...peers.map(p=>({base:p.relay_base||p.url,origin:p.url}))];
    listeningSourcesAt=Date.now();return listeningSourcesCache;
  })().finally(()=>{listeningSourcesPromise=null;});
  return listeningSourcesPromise;
}
let view = { ids: [], label: "", pl: null }; // what the main area is showing (what a click on a row plays)
let queue = [], qi = -1, qLabel = "", ctxPl = null; // what is playing, and the playlist it came from
let repeat = store.get("rep", 0), left = 0, counted = false, shufKind = "";
let resumePosition=0, queueRestored=false, lastQueueSave=0;
let mine = store.get("mine", {});
// crypto.randomUUID() is only available in secure contexts (HTTPS / localhost).
// Over plain HTTP on a public IP it throws and the boot screen never finishes.
function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
let vid = store.get("vid", null);
if (!vid) { vid = makeId(); store.set("vid", vid); }

// ---------- site name, tab title, browser icon, front-page ad (set by the admin) ----------
let site = store.get("site", { name: "WASP", title: "", favicon: 0, show_brand_icon: false, brand_mode:"text", brand_v:0, sidebar:{enabled:false,html:""}, ad: { enabled: false, html: "", height: 340 } });
const setTip = (sel, text) => { const b = $(sel); b.dataset.tip = text; b.setAttribute("aria-label", text); };
function applySite() {
  const brand = $("#brand");
  brand.textContent = "";
  if(site.brand_mode==="image" && site.brand_v){
    const image=document.createElement("img");image.className="brand-image";image.alt=site.name||"WASP";
    image.src=`/site/brand?v=${site.brand_v}`;brand.append(image);
  }else{
  if (site.show_brand_icon) {
    const img = document.createElement("img");
    img.className = "brand-icon";
    img.alt = "";
    img.src = site.favicon ? `/site/favicon?v=${site.favicon}` : "/wasp-static/logo.12c84d01666b00ffb0d73a30.webp";
    brand.append(img);
  }
  brand.append(document.createTextNode(site.name || "WASP"));
  }
  // The compact sidebar keeps a small recognizable icon even for image-based brands.
  const mini=document.createElement('img');mini.className='mini-brand-icon';mini.alt='';
  mini.src=site.favicon ? `/site/favicon?v=${site.favicon}` : '/wasp-static/logo.12c84d01666b00ffb0d73a30.webp';
  brand.append(mini);
  applySidebarCredits();
  document.title = site.title || site.name || "WASP";
  $("#favicon").href = site.favicon ? `/site/favicon?v=${site.favicon}` : "/wasp-static/logo.12c84d01666b00ffb0d73a30.webp";
}
let lastCreditsBBCode=null;
function applySidebarCredits(){
  const target=$("#sidebarCredits");if(!target)return;
  const credits=site.sidebar||{};
  const source=credits.enabled
    ? (credits.bbcode!==null && credits.bbcode!==undefined
        ? String(credits.bbcode) : (credits.html ? legacySidebarToBBCode(credits.html) : "")).trim()
    : "";
  target.hidden=!source;
  if(source===lastCreditsBBCode)return;
  lastCreditsBBCode=source;
  if(!source){target.replaceChildren();return;}
  const block=document.createElement("div");block.className="sidebar-credits-content";
  renderSidebarBBCode(block,source);
  target.replaceChildren(block);
}
function adSlot() {
  const ad = site.ad;
  if (!ad || !ad.enabled || !ad.html.trim()) return "";
  return `<div class="spslot"><iframe class="spframe" title="Featured" sandbox="${AD_SANDBOX}" referrerpolicy="no-referrer" style="height:${ad.height}px" srcdoc="${esc(adDoc(ad.html, adStats()))}"></iframe></div>`;
}
applySite();

// Keep one animated GIF mounted while its request stage remains active;
// change src only on an actual transition, so every frame can keep looping.
let bootStageLabel = 'Songs, artists and playlists';
function paintBoot(pct, what) {
  const fill = $('#bootFill');
  if (!fill) return;
  const progress = Math.max(0, Math.min(100, Math.round(pct)));
  fill.style.width = progress + '%';
  const label = what || bootStageLabel;
  const icon = $('#bootIcon');
  const nextSrc = BOOT_STAGE_ICONS[label] || BOOT_STAGE_ICONS['Songs, artists and playlists'];
  if (icon && (bootStageLabel !== label || icon.getAttribute('src') !== nextSrc)) {
    icon.setAttribute('src', nextSrc);
  }
  if (label !== bootStageLabel) {
    bootStageLabel = label;
    $('#bootWhat').textContent = label;
  }
}
function hideBoot() {
  paintBoot(100, 'Songs, artists and playlists');
  const el = $('#boot');
  if (!el) return;
  setTimeout(() => { el.classList.add('hide'); el.setAttribute('hidden', ''); }, 220);
}
// Keep the startup screen mounted until initial catalogue and player view
// are truly ready. No timed reveal of a partially populated page.
window.__waspAppStarted=true;
window.__waspBoot?.end('App initialization','OK','Main script and imports loaded');
window.__waspBoot?.status('Initial catalogue','Preparing local library and player');
paintBoot(3, 'Songs, artists and playlists');
// The sidebar must describe the deployed Worker, not a stale HTML asset.
// Failure leaves the baked-in release label intact (never guesses a new version).
async function refreshDeployedBuildLabel(){
  try{
    const response=await fetch('/api/version',{cache:'no-store'});
    if(!response.ok)throw new Error('Build version unavailable');
    const build=await response.json();
    if(!/^\d+\.\d+\.\d+(?:[a-z][0-9]*)?$/.test(String(build.version||'')))return;
    const label=`WASP v${build.version}${build.label?' — '+build.label:''}`;
    const node=$('#sidebarRelease');if(!node)return;
    node.setAttribute('aria-label','Current WASP release: '+label);
    node.title=label;
    node.querySelectorAll('.sidebar-release-item').forEach(el=>{el.textContent=label;});
    node.dataset.buildSha=build.sha||'';
  }catch{
    const node=$('#sidebarRelease');
    if(node){
      const label='WASP · Installed version unverified';
      node.setAttribute('aria-label',label);node.title=label;
      node.querySelectorAll('.sidebar-release-item').forEach(el=>{el.textContent=label;});
    }
  }
}
void refreshDeployedBuildLabel();


const art = (src, label, cls = "") =>
  `<span class="art ${cls}" data-i="${esc((label || "?").trim().charAt(0).toUpperCase())}">${src ? `<img loading="lazy" alt="" ${imageSource(src)}>` : ""}</span>`;
// If external album/artist art is missing, walk matching MP3 embedded-cover
// endpoints before giving up. Peer URLs are kept source-aware so browsers
// behind a private Tailscale bridge never have to access the peer directly.
const artworkFallbacks=new WeakMap();
function embeddedTrackUrl(t){
 const id=t.remote_id||t.id;
 return t.origin ? peerResourceUrl(t.origin,"/art/track?id="+enc(id)+"&artv=15.0.3") : "/art/track?id="+enc(id)+"&artv=15.0.3";
}
function validExplicitCover(t){
 if(!t.cover_url)return "";
 try{
  const u=new URL(t.cover_url,t.origin||location.origin);
  if(t.origin&&u.origin===new URL(t.origin).origin)return peerResourceUrl(t.origin,u.pathname+u.search);
  return u.protocol==="https:"?u.href:"";
 }catch{return "";}
}
function artworkForMatchingTracks(kind,params,failedUrl){
 const id=params.get("id"),name=params.get(kind==="artist"?"name":"artist"),album=params.get("album");
 const candidates=[];
 const first=kind==="track"?tracks.find(t=>String(t.remote_id||t.id)===id):null;
 const effectiveArtist=name||(first&&primaryArtist(first));
 const effectiveAlbum=album||(first&&albumName(first));
 // The failed artwork path can fire for hundreds of artist images at once.
 // Use the catalogue-wide index instead of another full music scan per image.
 const pool=effectiveArtist && typeof getArtistIndex==='function' ? (getArtistIndex().tracksByNormalized.get(normalizeRecording(effectiveArtist))||[]) : tracks;
 const matching=pool.filter(t=>{
  if(kind==="track"&&String(t.remote_id||t.id)===id)return true;
  if(!effectiveArtist||!artistsOf(t).some(a=>a.toLowerCase()===String(effectiveArtist).toLowerCase()))return false;
  return kind==="artist"||!effectiveAlbum||albumName(t).toLowerCase()===String(effectiveAlbum).toLowerCase();
 });
 // Prefer same-source album art (when peer and local copies both exist).
 const failedOrigin=new URL(failedUrl,location.href).origin;
 matching.sort((a,b)=>{
  const aSame=new URL(embeddedTrackUrl(a),location.href).origin===failedOrigin;
  const bSame=new URL(embeddedTrackUrl(b),location.href).origin===failedOrigin;
  return Number(bSame)-Number(aSame);
 });
 for(const t of matching.slice(0,24)){
  const direct=embeddedTrackUrl(t),explicit=validExplicitCover(t);
  if(explicit)candidates.push(explicit);
  candidates.push(direct);
 }
 return candidates;
}
document.addEventListener("error",e=>{
 const img=e.target;if(img.tagName!=="IMG")return;
 // Keep the element attached until the custom cover's inline fallback runs.
 if(img.matches('.owned-cover-image > img.playlist-cover'))return;
 const src=new URL(img.src,location.href),kind=src.pathname.split("/").pop();
 let candidates=artworkFallbacks.get(img);
 if(!candidates){
  if(src.pathname==='/api/bioscrapper/photo'){
    const id=src.searchParams.get('artist_id');const master=appliedArtistMerges.find(g=>g.master_artist_id===id);
    img.src=master?_artistArt(master.primary_wasp_name||master.wasp_aliases?.[0]||master.master_name):'/wasp-static/logo.12c84d01666b00ffb0d73a30.webp';return;
  }
  if(!["artist","album","track"].includes(kind)||!src.pathname.includes("/art/")){
   img.remove();return;
  }
  candidates=artworkForMatchingTracks(kind,src.searchParams,img.src);
  candidates=[...new Set(candidates)].filter(x=>x&&new URL(x,location.href).href!==img.src);
  artworkFallbacks.set(img,candidates);
 }
 const next=candidates.shift();if(next){img.src=next;return;}
 if(kind==='artist')img.src='/wasp-static/logo.12c84d01666b00ffb0d73a30.webp';else img.remove();
},true);

let loadError = "";
let catalogueRevision = "";
let lastCatalogueCheck = 0;
let loadingCatalogue = false;
let initialCatalogueFinished = false;
let fastHomeActive=false, fastLegacyRequested=false, fastHomeData=null;
// v19.2.0: first progressive milestone, opt-in local server playlists only.
// Peer/user playlists and unreconciled references continue to use the complete
// catalogue fallback. No player/audio element is recreated.
let fastBrowseAllowed=false, fastGroupsAllowed=false, fastDetailsAllowed=false, fastPlaylistListState=null, fastPlaylistDetailState=null;
let fastLocalDetailState=null,fastRecentSongsState=null;
let fastLocalGroupStates={artists:null,albums:null};
let instantLibrary=false,radioEnabled=false;
let fastHiveAllowed=false,fastHivePeerCount=0;
let fastSearchRows=[],fastSearchCursor=null,fastSearchTerm='',fastSearchBusy=false,fastSearchError='',fastSearchToken=0,fastSearchAbort=null;
let recentRefreshBusy = false;
function setRecentRefreshBusy(busy){
  recentRefreshBusy=busy;
  const button=document.querySelector('#subbar [data-refresh-recent]');
  if(button){button.disabled=busy;if(busy)button.setAttribute('aria-busy','true');else button.removeAttribute('aria-busy');}
}
let peerRevisionSnapshot = new Map();
const catalogueURL=(path)=>catalogueRevision && catalogueRevision!=="0" ? path+"?v="+encodeURIComponent(catalogueRevision) : path;

const arr = (x) => (Array.isArray(x) ? x : []);
async function getJson(url, fresh=false, onPhase=null) { // { data } or { fail: "what went wrong" }
  const ctrl = new AbortController();
  // Fixed labels only, never URL query values or personal metadata.
  const perfLabel=({ '/api/tracks':'Songs','/api/playlists':'Playlists',
    '/api/site':'Site','/api/entity-reactions':'Reactions' })[url.split(/[?#]/,1)[0]];
  const perfSpan=window.__waspV19Perf?.startRequest(perfLabel);
  // A full WASP catalogue can exceed 47 MB decoded. Unlike small API responses,
  // allow the public route time to transfer AND parse the complete JSON body.
  const fullCatalogue = /^\/api\/tracks(?:[?#]|$)/.test(url);
  if(fullCatalogue)startup.add('catalogue','full-tracks-request');
  const timeoutMs = fullCatalogue ? 240000 : 20000;
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal, ...(fresh?{cache:"no-store"}:{}) });
    perfSpan?.headers(r.status,r.headers);
    if(onPhase)onPhase('HTTP '+r.status+' · receiving response');
    // Observe decoded network bytes without cloning a 40+ MB catalogue or
    // buffering it twice. Only the initial, required songs request is traced.
    // Response.json() is still responsible for decoding the final JSON.
    let parsedResponse=r;
    if((onPhase||window.__waspV19Perf?.enabled)&&fullCatalogue&&r.ok&&r.body?.pipeThrough&&typeof TransformStream==='function'){
      let received=0,lastNotice=0;
      const stream=r.body.pipeThrough(new TransformStream({
        transform(chunk,controller){
          received+=chunk.byteLength||0;
          if(Date.now()-lastNotice>=800){
            lastNotice=Date.now();
            onPhase?.('Streaming song catalogue · '+(received/1048576).toFixed(1)+' MB decoded');
          }
          controller.enqueue(chunk);
        },
        flush(){perfSpan?.bodyDone(received);onPhase?.('Catalogue transfer complete · '+(received/1048576).toFixed(1)+' MB · parsing JSON');}
      }));
      parsedResponse=new Response(stream);
    }else if(onPhase)onPhase('Reading '+(Number(r.headers.get('content-length'))/1048576||0).toFixed(1)+' MB response and parsing JSON');
    const j = await parsedResponse.json().catch(() => undefined);
    perfSpan?.finish(r.ok && j !== undefined);
    if (!r.ok || j === undefined) return { fail: `${url} answered ${r.status}${j && j.error ? ": " + j.error : ""}` };
    return { data: j };
  } catch (e) {
    perfSpan?.finish(false);
    const timedOut = e && e.name === "AbortError";
    return { fail: timedOut ? `${url} did not answer. The Worker is up, but D1 is not responding. In Cloudflare, open the Worker → Settings → Bindings and confirm DB (D1) and MUSIC (R2) are listed.` : `${url}: ${(e && e.message) || "no connection"}` };
  } finally { clearTimeout(timer); }
}
async function loadPeers(localIds, knownPeers=null) {
  // Pull catalogues from peer instances (admin-configured). Songs stream from the peer origin.
  let peers = knownPeers;
  if (!Array.isArray(peers)) peers = arr(await fetchJsonBounded('/api/network/peers', 5000));
  peers.forEach(registerPeerRelay);
  primaryPeerOrigin = peers.find(p=>p.is_primary)?.url?.replace(/\/$/,"") || "";
  const remote = [];
  await Promise.all(peers.map(async (peer) => {
    if (!peer.url) return;
    const originKey=peer.url.replace(/\/$/,"");
    const saved=peerSnapshots.get(originKey);
    // If a reachable peer becomes unavailable, preserve the last metadata-only
    // snapshot instead of making its local-designated catalogue disappear.
    // This does not imply the remote audio can play while the peer is offline.
    const useSaved=(offline=false)=>{
      if(!saved?.synced_at || !Array.isArray(saved.tracks))return;
      for(const t of saved.tracks)if(t?.id)remote.push({...t,id:originKey+"|"+t.id,remote_id:t.id,origin:originKey,peer_name:peer.name||peer.url,peer_offline:offline});
    };
    try {
      if(!pollablePeer(peer)){useSaved(true);return;}
      let reachable=true;
      if(saved && saved.synced_at){
        try {
          const r=await fetch((peer.relay_base||peer.url)+"/api/catalog-version",{cache:"no-store",signal:AbortSignal.timeout(4000)});
          if(r.ok){const revision=(await r.json()).revision||"";
            peerRevisionSnapshot.set(originKey,revision);
            if(revision && saved.revision && revision!==saved.revision)stalePeerSnapshots.add(originKey);
          }else reachable=false;
        }catch{reachable=false;}
      }
      if(saved && Array.isArray(saved.tracks) && saved.synced_at && !stalePeerSnapshots.has(originKey)){
        useSaved(!reachable);return;
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      const base=(peer.relay_base||peer.url).replace(/\/$/, "");
      let revision="";
      try {const v=await fetch(base+"/api/catalog-version",{signal:AbortSignal.timeout(5000),cache:"no-store"});
        if(v.ok){revision=(await v.json()).revision||"";peerRevisionSnapshot.set(peer.url.replace(/\/$/,""),revision);}
      }catch{}
      const r = await fetch(base + "/api/tracks" + (revision&&revision!=="0" ? "?v="+encodeURIComponent(revision) : ""), { signal: ctrl.signal, headers: { accept: "application/json" } });
      clearTimeout(timer);
      if (!r.ok) {useSaved(true);return;}
      const list = arr(await r.json());
      for (const t of list) {
        if (!t || !t.id) continue; // remote IDs are scoped by their origin; local ID collisions are valid
        const origin=peer.url.replace(/\/$/, "");
        remote.push({
          ...t,
          id: origin + '|' + t.id,
          remote_id: t.id,
          origin,
          peer_name: peer.name || peer.url,
          plays: t.plays || 0,
          hearts: t.hearts || 0,
          likes: t.likes || 0,
          dislikes: t.dislikes || 0,
        });
      }
    } catch { useSaved(true); }
  }));
  return remote;
}
// Merge entries when artist/title/duration match. The administrator's
// explicitly selected primary server MUST win over other copies, including
// Cloudflare R2, without changing the underlying file or track origin.
const normalizeRecording = s => String(s||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
function localSourceRank(t) {
  // Prefer a playable local alternative to an offline snapshot of the primary
  // peer. A cached entry can still appear as metadata when no other copy exists.
  if(t.peer_offline)return 0;
  if (primaryPeerOrigin && t.origin === primaryPeerOrigin) return 3;
  return t.origin ? 1 : 2;
}
let routeCatalogue=new Map(),routeRecordingIndex=new Map(),artistDiscographyCatalogue=[];
const routeIdentity=t=>`${t.origin||''}|${t.remote_id||(t.origin&&String(t.id).startsWith(t.origin+'|')?String(t.id).slice(t.origin.length+1):t.id)}`;
const routeNorm=s=>String(s||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
function routeRecordingKey(t){
  const artist=routeNorm((t.artists||[])[0]||t.artist),title=routeNorm(t.title),album=routeNorm(t.album);
  if(!artist||!title||!album||!Number(t.duration))return '';
  return JSON.stringify([artist,title,album]);
}
function samePlayableRecording(a,b){
  if(routeIdentity(a)===routeIdentity(b))return true;
  // Metadata matching is conservative and never compares versions across albums.
  const key=routeRecordingKey(a);if(!key||key!==routeRecordingKey(b))return false;
  const ad=Number(a.duration),bd=Number(b.duration);
  return ad>0&&bd>0&&Math.abs(ad-bd)<=2;
}
function dedupeCatalogue(items) {
  artistDiscographyCatalogue=items; // Unmerged edition metadata for complete discography.
  routeCatalogue=new Map();routeRecordingIndex=new Map();
  const groups = new Map(), members=new Map(), output=[];
  for (const t of items) {
    const routeKey=routeRecordingKey(t);if(routeKey){if(!routeRecordingIndex.has(routeKey))routeRecordingIndex.set(routeKey,[]);routeRecordingIndex.get(routeKey).push(t);}
    const artist=normalizeRecording((t.artists&&t.artists[0])||t.artist), title=normalizeRecording(t.title);
    const duration=Math.round(Number(t.duration)||0);
    const version=/\b(live|remix|remaster|acoustic|instrumental|demo|edit)\b/i.test(t.title||"");
    const key=artist && title && duration>0 && !version ? `${artist}|${title}|${Math.round(duration/3)}` : `unique:${t.origin||"local"}:${t.id}`;
    if(!members.has(key))members.set(key,[]);
    members.get(key).push(t);
    const prior=groups.get(key);
    if (!prior) { t.alternates=[]; groups.set(key,t); output.push(t); }
    else if (localSourceRank(t)>localSourceRank(prior)) {
      t.alternates=[{origin:prior.origin||null,id:prior.id},...(prior.alternates||[])];
      output[output.indexOf(prior)]=t;groups.set(key,t);
    } else {
      prior.alternates.push({origin:t.origin||null,id:t.id});
    }
  }
  for(const group of members.values())for(const t of group)routeCatalogue.set(t.id,group);
  return output;
}
// HIVE sync is not a startup gate. Cached metadata is enough to paint a
// usable page; remote HTTP is deferred and individually time-bounded.
// Reuse the registry instead of requesting /api/network/peers three times.
async function loadPeerPlaylists(peers,{cacheOnly=false}={}){
  await Promise.all(peers.map(async peer=>{
    if(!peer?.url)return;
    try{
      const origin=peer.url.replace(/\/$/,"");
      registerPeerRelay(peer);
      const via=(peer.relay_base||origin).replace(/\/$/,"");
      const peerRev=peerRevisionSnapshot.get(origin);
      const v=peerRev&&peerRev!=="0"?"?v="+encodeURIComponent(peerRev):"";
      const saved=peerSnapshots.get(origin);
      let system=[],users=[];
      if(cacheOnly||!pollablePeer(peer)||(saved?.synced_at&&!stalePeerSnapshots.has(origin))){
        system=arr(saved?.playlists);users=arr(saved?.users);
      }else{
        const [a,b]=await Promise.all([
          fetchJsonBounded(via+'/api/playlists'+v,5000),
          fetchJsonBounded(via+'/api/user-playlists'+v,5000)
        ]);
        system=Array.isArray(a)?a:arr(saved?.playlists);
        users=Array.isArray(b)?b:arr(saved?.users);
      }
      const mapped=[...system.map(item=>({...item,kind:'server'})),...users.map(item=>({...item,kind:'user'}))]
        .map(item=>({...item,origin,id:origin+'|'+item.id,
          tracks:arr(item.tracks).map(id=>String(id).startsWith('peer:')?id:origin+'|'+id)}));
      if(origin===primaryPeerOrigin){
        playlists.push(...mapped.filter(item=>item.kind==='server'));
        userPublicPlaylists.push(...mapped.filter(item=>item.kind==='user'));
      }else peerPlaylists.push(...mapped);
    }catch{/* One failing peer must never delay another peer or the UI. */}
  }));
}
async function loadPeerListeningCounts(peers,remote){
  try{
    const urls=['/api/peer-plays',...peers.filter(p=>p?.url&&pollablePeer(p)).map(p=>(p.relay_base||p.url).replace(/\/$/,'')+'/api/peer-plays')];
    const rows=(await Promise.all(urls.map(url=>fetchJsonBounded(url,6000)))).flatMap(arr);
    const totals=new Map();
    for(const row of rows){
      const key=String(row.origin||'').replace(/\/$/,'')+'|'+row.remote_id;
      totals.set(key,(totals.get(key)||0)+Math.max(0,Number(row.plays)||0));
    }
    for(const track of [...tracks,...remote]){
      const origin=track.origin?registeredPeerOrigin(track.origin):location.origin;
      const key=(peerCanonicalOrigins.get(origin)||origin)+'|'+(track.remote_id||track.id);
      track.plays=(Number(track.plays)||0)+(totals.get(key)||0);
    }
  }catch{}
}
// Reuse boot-time D1 snapshots/peer registry on the immediate second pass;
// there is no reason to read the same remote metadata twice in a few seconds.
let recentPeerRegistry=null,peerRegistryReadAt=0,peerSnapshotsReadAt=0;
let startupPeerRefreshQueued=false;
function schedulePostBootPeerRefresh(){
  const seed=peerSeed;peerSeed=null;
  if(startupPeerRefreshQueued)return;
  startupPeerRefreshQueued=true;
  // A task boundary allows the initial screen to paint before network work.
  setTimeout(()=>{startupPeerRefreshQueued=false;if(!loadingCatalogue)void load({background:true,seed});},350);
}
async function readPeerRegistry(deadlineMs=5000,force=false){
  if(!force&&recentPeerRegistry&&Date.now()-peerRegistryReadAt<10000)return recentPeerRegistry;
  const result=await fetchJsonBounded('/api/network/peers',deadlineMs);
  const peers=arr(result);
  if(Array.isArray(result)){recentPeerRegistry=peers;peerRegistryReadAt=Date.now();}
  peers.forEach(registerPeerRelay);
  primaryPeerOrigin=peers.find(p=>p.is_primary)?.url?.replace(/\/$/,'')||'';
  return peers;
}
async function readPeerSnapshots(deadlineMs=5000,force=false){
  if(!force&&peerSnapshotsReadAt&&Date.now()-peerSnapshotsReadAt<10000)return;
  const rows=await fetchJsonBounded('/api/peer-catalogue',deadlineMs);
  if(!Array.isArray(rows))return;
  peerSnapshotsReadAt=Date.now();
  const previous=peerSnapshots;
  peerSnapshots=new Map(rows.filter(x=>x?.origin).map(row=>[row.origin.replace(/\/$/,''),row]));
  for(const [origin,row] of peerSnapshots){
    if(row.synced_at!==previous.get(origin)?.synced_at||row.revision!==previous.get(origin)?.revision)
      stalePeerSnapshots.delete(origin);
  }
}

// v19.1.1: an independent, opt-in Home. The legacy catalogue path is not
// requested here and remains available if any prerequisite fails.
async function checkBootPolicy(){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);
  try{
    if(!await refreshDelists({signal:ctrl.signal})){
      startup.add('policy',ctrl.signal.aborted?'failed-timeout':'failed-unavailable');
      throw Error('Policy unavailable');
    }
  }finally{clearTimeout(timer);}
}
async function bootStart(){
  try{
    // Direct server playlist bookmarks may start without /api/tracks when the
    // separate progressive-browse canary is opted in; other pages stay legacy.
    const entryRoute=parse();
    const networkStatus=startupRead('status',()=>fastJSON('/api/v19/status',{timeout:2200}),false,startup);
    window.__waspNetworkReady=networkStatus.then(config=>{
      resilient=config?.features?.fastHomeResilience?.enabled===true&&!config.forceLegacy&&new URLSearchParams(location.search).get('wasp_resilience')!=='0';
      if(configureNetwork(config,location.search)){
        try{window.__waspArtworkStats=installArt();}catch{/* native lazy loading */}
      }
    },()=>{});
    if(!['home','playlists','playlist','artists','recent','artist','album','user','userplaylist','profile','radio'].includes(entryRoute.a))return void legacy('entry-route');
    const status=await networkStatus;
    if(new URLSearchParams(location.search).get('wasp_fast')==='0')return void legacy('tab-bypass');
    if(status?.forceLegacy)return void legacy('force-legacy');
    if(!status?.features?.fastHome?.enabled)return void legacy('fast-home-disabled');
    window.__waspBoot?.status('Fast Home','Checking indexed search and current catalogue');
    const read=(step,fn)=>startupRead(step,fn,resilient,startup);
    // Settings are public. Overlap their first request with capability discovery.
    // A failed speculative read is only retried if this route enters Fast Home.
    const settings=resilient?readSite().then(value=>({value}),error=>({error})):null;
    const capabilities=await read('capabilities',attempt=>fastJSON('/api/v19/capabilities',{timeout:attempt?3500:4500}));
    if(!canStartFastHome(status,capabilities,location.search))return void legacy('capability-unavailable');
    configureDelta(status.features.browserDeltaCache?.enabled===true&&capabilities.resources.browserDeltaCache===true&&new URLSearchParams(location.search).get('wasp_delta')!=='0');
    fastBrowseAllowed=!!(status?.features?.progressiveBrowse?.enabled===true&&
      capabilities?.resources?.progressiveBrowse===true);
    fastGroupsAllowed=!!(status?.features?.progressiveGroups?.enabled===true&&
      capabilities?.resources?.artists===true&&capabilities?.resources?.albums===true);
    fastHiveAllowed=!!(status?.features?.hiveSearch?.enabled===true&&capabilities?.resources?.hiveSearch===true);
    fastDetailsAllowed=!!(status?.features?.progressiveDetails?.enabled===true&&
      capabilities?.resources?.progressiveDetails===true&&fastGroupsAllowed);
    collectionEnabled=fastBrowseAllowed&&status.features.collections?.enabled===true&&capabilities.resources.collections===true&&new URLSearchParams(location.search).get('wasp_collections')!=='0';
    richEnabled=fastDetailsAllowed&&status.features.richDetails?.enabled===true&&capabilities.resources.richDetails===true&&new URLSearchParams(location.search).get('wasp_rich')!=='0';
    if(status.features.instantLibrary?.enabled)instantLibrary=fastHiveAllowed&&collectionEnabled&&richEnabled&&fastGroupsAllowed&&new URLSearchParams(location.search).get('wasp_instant')!=='0';
    radioEnabled=instantLibrary&&status.features.radio?.enabled===true&&capabilities.resources.radio===true&&new URLSearchParams(location.search).get('wasp_radio')!=='0';
    const fastDirectRoute=radioEnabled&&entryRoute.a==='radio'||status.features.instantLibrary?.enabled&&instantLibrary&&entryRoute.a==='recent'&&entryRoute.arg==='hive'||richEnabled&&entryRoute.a==='artist'&&entryRoute.arg.endsWith('/discography')||collectionEnabled&&(['user','userplaylist'].includes(entryRoute.a)||entryRoute.a==='playlists'&&['users','peer'].includes(entryRoute.arg))||entryRoute.a==='playlists'&&['','server'].includes(entryRoute.arg)||
      entryRoute.a==='playlist'||entryRoute.a==='artists'&&!entryRoute.arg||
      entryRoute.a==='recent'&&entryRoute.arg==='albums'||
      fastDetailsAllowed&&(entryRoute.a==='artist'&&!entryRoute.arg.endsWith('/discography')||
        entryRoute.a==='album'||entryRoute.a==='recent'&&['','songs'].includes(entryRoute.arg));
    if(entryRoute.a!=='home' && entryRoute.a!=='profile' && (!fastBrowseAllowed || !fastDirectRoute ||
      (entryRoute.a==='artists'&&!fastGroupsAllowed ||
       entryRoute.a==='recent'&&entryRoute.arg==='albums'&&!fastGroupsAllowed)))return void legacy('route-requires-library');
    // Do not truncate any saved playback queue. A long queue is kept intact
    // by the legacy path when bounded restoration is unavailable.
    let snapshot=null;
    try{snapshot=parseQueueSnapshot(sessionStorage.getItem(QUEUE_KEY));}catch{}
    const queueIds=fastQueueIds(snapshot);
    const extendedQueue=collectionEnabled&&snapshot&&(queueIds===null||queueIds.some(id=>id.includes('|')||id.startsWith('peer:')));
    if(queueIds===null&&!extendedQueue)return void legacy('saved-queue-requires-library');
    window.__waspBoot?.status('Fast Home','Loading bounded local music and player metadata');
    const [bootstrap,siteResponse,restored]=await Promise.all([
      read('bootstrap',attempt=>fastJSON('/api/v19/bootstrap?limit=12',{timeout:attempt?3500:6500})),
      read('site',async attempt=>{
        if(!settings||attempt)return readSite();
        const first=await settings;
        if('error' in first)throw first.error;
        return first.value;
      }),
      extendedQueue?restoreCollectionQueue(snapshot):queueIds?.length?read('resolve',attempt=>fastJSON('/api/v19/resolve?'+queueIds.map(id=>'id='+encodeURIComponent(id)).join('&'),{timeout:attempt?3500:6500})):Promise.resolve({items:[]}),
      resilient?checkBootPolicy():readNetworkFlag()?refreshDelists():null
    ]);
    if(bootstrap?.fullCatalogueLoaded!==false||!Array.isArray(bootstrap.tracks)||
      !Array.isArray(bootstrap.playlists)||!Array.isArray(restored?.items))throw new Error('Invalid fast bootstrap');
    const recent=normalizeFastTracks(bootstrap.tracks);
    const restoredRows=normalizeFastTracks(restored.items);
    if(queueIds?.length&&queueIds.some(id=>!restoredRows.some(row=>row.id===id)))
      throw new Error('Restored queue changed; using complete catalogue');
    // Apply the current instance policy BEFORE showing any music, and keep
    // the audio element mounted. API results are also filtered on the server.
    if(!readNetworkFlag()&&!resilient)await refreshDelists();
    fastHomeData={recent,playlists:bootstrap.playlists,revision:bootstrap.revision};
    tracks=recent;playlists=[];byId=Object.fromEntries([...recent,...restoredRows].map(row=>[row.id,markDelistedTrack(row)]));
    loadError='';
    if(siteResponse&&typeof siteResponse.name==='string'){
      site={...siteResponse,ad:siteResponse.ad||{enabled:false,html:'',height:340}};
      store.set('site',site);applySite();
    }
    bootPending=false;fastHomeActive=true;initialCatalogueFinished=true;
    startup.add('home','bootstrap-ready');
    restorePlaybackQueue();
    render(); // Every displayed song has an addressable ID and valid /audio route.
    window.__waspBoot?.end('Fast Home','OK','Bounded local music ready; full catalogue deferred');
    window.__waspBoot?.end('Initial catalogue','OK','Fast Home ready without /api/tracks');
    window.__waspV19Perf?.mark('render-ready');window.__waspV19Perf?.ready();
    window.__waspBoot?.ready('Fast Home playable; complete library on demand');hideBoot();
    if(readNetworkFlag())window.requestAnimationFrame(()=>performance.mark('wasp-fast-home-frame'));
  }catch(error){
    window.__waspBoot?.end('Fast Home','WARN','Fast API unavailable; reverting to legacy');
    fastHomeActive=false;initialCatalogueFinished=false;
    const failure=startup.read().reverse().find(e=>e.outcome.startsWith('failed-'));
    void legacy(failure?failure.step+'-'+failure.outcome:
      error?.message==='Invalid fast bootstrap'?'invalid-bootstrap':
      error?.message?.startsWith('Restored queue changed')?'queue-mismatch':'startup-exception');
  }
}
async function enableFullLibrary(reason='explicit-full-view'){
  if(!fastHomeActive||fastLegacyRequested)return;
  fastLegacyRequested=true;startup.add('library',reason);
  ++fastSearchToken;fastSearchAbort?.abort();fastSearchAbort=null;
  const current=$('#list');
  if(current&&parse().a!=='home')current.innerHTML='<p class="muted" role="status">Loading the complete local and HIVE catalogue for this section. Music playback stays active…</p>';
  const previous={tracks,byId,playlists,userPublicPlaylists,peerPlaylists};
  // Keep the old player alive while the legacy loader fetches full metadata.
  const success=await load({background:true});
  if(success){fastHomeActive=false;fastBrowseAllowed=false;fastGroupsAllowed=false;fastDetailsAllowed=false;fastHomeData=null;fastPlaylistListState=null;fastPlaylistDetailState=null;fastLocalDetailState=null;fastRecentSongsState=null;fastLocalGroupStates={artists:null,albums:null};render();}
  else{
    // A failed late-stage peer request must never destroy Fast Home's last
    // working player lookup, even if the legacy loader assigned partial state.
    tracks=previous.tracks;byId=previous.byId;playlists=previous.playlists;
    userPublicPlaylists=previous.userPublicPlaylists;peerPlaylists=previous.peerPlaylists;
    if(current)current.innerHTML='<p class="muted" role="alert">Complete library unavailable. Your current music remains available. <a href="#home">Return to Fast Home</a>.</p>';
  }
  fastLegacyRequested=false;
  return success;
}
async function playFullServerPlaylistFromPreview(id){
  if(instantLibrary&&fastHomeActive)return playOnDemand('detail',id);
  // Preserve the existing all-tracks playlist queue semantics. A preview must
  // never start a truncated first-50 queue as though it were the full playlist.
  const ok=fastHomeActive?await enableFullLibrary('play-whole-playlist'):true;
  if(!ok)return;
  const p=playlists.find(item=>item.id===id);
  const ids=arr(p?.tracks).filter(trackId=>byId[trackId]&&!byId[trackId].delisted);
  if(ids.length)startQueue(ids,ids[0],`Playlist “${p.name}”`,p.id);
  else popup('Playlist unavailable','No playable tracks are available in this server playlist.');
}
// v19.2.0a Stage 2: progressive local artist and album grids. The original
// artist/album DETAIL routes still use the full catalogue, preserving merged
// artist identities, bio/gallery subtabs, discography and complete HIVE queues.
// Search here filters the currently loaded page only; do not misrepresent it
// as a complete global/peer search. A failed group request stays recoverable.
function renderProgressiveLocalGroups(route){
  if(route.a==='artists'&&!route.arg){renderFastLocalGroups('artists');return true;}
  if(route.a==='recent'&&route.arg==='albums'){renderFastLocalGroups('albums');return true;}
  return false;
}
// A visible button remains available for keyboard users and browsers without observation.
let pageObserver=null;
function followPage(button){
 pageObserver?.disconnect();
 if(!button||!instantLibrary||!window.IntersectionObserver)return;
 pageObserver=new IntersectionObserver(([entry],observer)=>{
  if(entry.isIntersecting&&button.isConnected){observer.disconnect();button.click();}
 },{rootMargin:'140px'});
 pageObserver.observe(button);
}
function renderFastLocalGroups(kind){
  const artists=kind==='artists';
  renderNav(artists?'artists':'recent');
  renderSub(artists?'artists':'recent',artists?null:'albums');
  noView();
  const el=$('#list');
  const signature=instantLibrary?JSON.stringify([query,accountEpoch,localDelists]):'';
  if(fastLocalGroupStates[kind]?.signature!==signature)fastLocalGroupStates[kind]=null;
  if(!fastLocalGroupStates[kind])fastLocalGroupStates[kind]={signature,items:[],cursor:null,hasMore:true,loading:false,initialized:false,error:''};
  const state=fastLocalGroupStates[kind];
  const visible=state.items.filter(item=>!query||String(artists?item.name:item.album).toLowerCase().includes(query.toLowerCase()));
  const card=item=>artists
    ?`<a class="tile" href="#artist/${enc(item.name)}">${art(artistArt(item.name),item.name)}<b>${esc(item.name)}</b><span class="muted">${item.track_count===null?(instantLibrary?'Artist':'Local artist'):plural(Number(item.track_count)||0,'song')}</span></a>`
    :`<a class="tile sq" href="#album/${enc(item.artist)}/${enc(item.album)}">${art(albumArt({artist:item.artist,artists:[item.artist],album:item.album}),item.album)}<b>${esc(item.album)}</b><span class="muted">${esc(item.artist)}</span></a>`;
  el.innerHTML=(instantLibrary?`<h2>${artists?'Artists':'Albums'} · Local &amp; HIVE</h2>`:`<div class="fast-home-status"><span>Progressive ${artists?'Artists':'Albums'} · Local catalogue · A–Z</span><button class="btn ghost" type="button" data-v19-full>Browse complete HIVE library</button></div>
    <p class="muted">Local ${artists?'artists':'albums'} in alphabetical pages of 25. Artist and album detail pages still load the complete catalogue to preserve existing features.${query?' Search filters only the pages already loaded.':''}</p>
`)+`
    <div class="grid ${artists?'artist-progressive-grid':'s browse-page-grid'}">${visible.map(card).join('')}</div>
    ${state.loading&&!state.items.length?'<p class="muted" role="status">Loading groups…</p>':''}
    ${state.error?`<p class="muted" role="alert">${esc(state.error)}</p>`:''}
    ${state.hasMore&&!state.loading?`<div class="artist-more-holder"><button type="button" class="btn" data-v19-group-next>Load more ${kind}</button></div>`:''}
    ${!visible.length&&state.initialized&&!state.hasMore?empty('No matching '+kind+'.'):''}`;
  el.querySelector('[data-v19-full]')?.addEventListener('click',()=>void enableFullLibrary());
  el.querySelector('[data-v19-group-next]')?.addEventListener('click',()=>void fetchFastLocalGroups(kind));
  if(state.initialized&&!state.error)followPage(el.querySelector('[data-v19-group-next]'));
  if(!state.initialized&&!state.loading&&!state.error&&!fastLegacyRequested)void fetchFastLocalGroups(kind);
}
async function fetchFastLocalGroups(kind){
  const state=fastLocalGroupStates[kind];
  if(!fastHomeActive||!fastBrowseAllowed||!fastGroupsAllowed||!state||state.loading||!state.hasMore)return;
  state.loading=true;state.error='';
  try{
    const params=new URLSearchParams({limit:'25'});
    if(state.cursor)params.set('cursor',state.cursor);
    if(instantLibrary){params.delete('limit');params.set('kind',kind);if(query)params.set('q',query);}
    const data=await fastJSON('/api/v19/'+(instantLibrary?'library':kind)+'?'+params.toString(),{timeout:9000});
    if(!Array.isArray(data?.items)||typeof data.hasMore!=='boolean'||(data.hasMore&&!data.nextCursor))
      throw new Error('Invalid group response');
    const seen=new Set(state.items.map(x=>x.id));
    for(const item of data.items){
      if(!item||typeof item.id!=='string'||seen.has(item.id))continue;
      if((kind==='artists'&&typeof item.name!=='string')||(kind==='albums'&&(typeof item.artist!=='string'||typeof item.album!=='string')))continue;
      if(kind==='albums'&&!item.album.trim())continue;
      seen.add(item.id);state.items.push(item);
    }
    state.cursor=data.nextCursor||null;state.hasMore=data.hasMore;state.initialized=true;
  }catch(error){if(instantLibrary&&error.status===409){if(state.cursor)fastLocalGroupStates[kind]=null;else void enableFullLibrary('group-recovery');}
    else state.error='Unable to load '+kind+'. Retry.';}
  finally{
    state.loading=false;
    const route=parse();
    if(fastHomeActive&&!fastLegacyRequested&&(kind==='artists'&&route.a==='artists'||kind==='albums'&&route.a==='recent'&&route.arg==='albums'))
      renderFastLocalGroups(kind);
  }
}
// v19.2.0b Stage 3: explicit LOCAL-only detail previews and recent-song pages.
// Rich bio, PollenForager gallery, artist merges, complete album/HIVE queues and
// account/peer data remain available via the unchanged legacy rendering path.
// This opt-in is independent of Stage 1 Playlists and Stage 2 local grids.
function detailTimeout(ms){
 if(typeof AbortSignal.timeout==='function')return AbortSignal.timeout(ms);
 const ctrl=new AbortController();setTimeout(()=>ctrl.abort(),ms);return ctrl.signal;
}
let richEnabled=false,richState=null;
function currentRich(s){
 return s&&s===richState&&s.hash===location.hash&&s.epoch===accountEpoch&&fastHomeActive&&!fastLegacyRequested;
}
function detailCatalogue(){
 return currentRich(richState)&&richState.items?richState.items:tracks;
}
function renderRichRoute(route){
 if(!richEnabled||!['artist','album'].includes(route.a))return false;
 const albumMode=route.a==='album',full=!albumMode&&route.arg.endsWith('/discography');
 const parts=(full?route.arg.slice(0,-12):route.arg).split('/').map(dec);
 if(parts.length!==(albumMode?2:1)||parts.some(v=>!v||v.length>200))return false;
 const [artist,album]=parts;
 if(currentRich(richState))return true;
 const s=richState={hash:location.hash,epoch:accountEpoch,artist,album,full};
 artistView=null;artistDiscographyView=null;noView();
 renderNav(albumMode?'recent':'artists');renderSub(albumMode?'recent':'artists',albumMode?'albums':null);
 const el=$('#list');
 el.innerHTML='<p class="muted" role="status">Loading '+esc(album||artist)+'…</p>';
 void loadRichRoute(s,el);
 return true;
}
async function loadRichRoute(s,el){
 const rows=[],seen=new Set();
 let offset=0,token='',master,groups,peerCount;
 try{
  do{
   const q=new URLSearchParams({artist:s.artist});
   if(s.album)q.set('album',s.album);
   if(offset){q.set('offset',offset);q.set('token',token);}
   const data=await fastJSON('/api/v19/rich-detail?'+q,{timeout:12000});
   if(!currentRich(s))return;
   if(!data.token||token&&token!==data.token||!Array.isArray(data.items)||data.items.length>100||
    data.next!==null&&data.next!==offset+100)throw Error('Invalid detail page.');
   if(!offset){groups=data.groups;master=data.master;peerCount=data.indexedPeers;}
   token=data.token;
   for(const t of normalizeFastTracks(data.items)){
    if(!seen.has(t.id)&&!delistHidden(t)){rows.push(t);seen.add(t.id);}
   }
   offset=data.next;
   if(offset>=5000)throw Error('Use the full view for this large selection.');
   if(instantLibrary&&offset===100&&rows.length){
    const first=rows.filter(t=>!t.origin&&[t.artist,...t.artists].some(a=>routeNorm(a)===routeNorm(s.artist)));
    if(first.length){
     saveCollectionRows(first);
     view={ids:first.map(t=>t.id),label:s.artist,pl:null};
     el.insertAdjacentHTML('beforeend','<section>'+songTiles(first)+'</section>');
    }
   }
   if(offset)el.querySelector('[role=status]').textContent='Loading '+(s.album||s.artist)+' · '+rows.length+' tracks…';
  }while(offset!==null);
  if(!rows.length)throw Error('No visible tracks in the current index.');
  if(instantLibrary){
   const live=await availableRows(rows);
   if(!currentRich(s))return;
   if(!live.length)throw Error('No reachable tracks.');
   rows.splice(0,rows.length,...live);
  }else await registerCollectionSources(rows);
  if(!currentRich(s))return;
  appliedArtistMerges=groups;artistMergeIndex=artistMergeLookup(groups);invalidateArtistIndex();
  const selected=[],recordings=new Map();
  for(const t of rows.sort((a,b)=>localSourceRank(b)-localSourceRank(a))){
   const key=routeRecordingKey(t);
   const prior=key&&recordings.get(key);
   if(prior&&samePlayableRecording(prior,t)&&prior.origin!==t.origin&&
      !prior.delisted&&!t.delisted&&JSON.stringify(prior.artists)===JSON.stringify(t.artists)){
    prior.alternates=[...(prior.alternates||[]),{id:t.id,origin:t.origin}];
    continue;
   }
   if(key)recordings.set(key,t);
   selected.push(t);
  }
  s.items=selected;
  s.index=buildArtistIndex(selected,[],mergedArtistsOf,normalizeRecording);
  saveCollectionRows(rows);
  if(s.album)albumPage(el,master,s.album,selected);
  else artistPage(el,master,s.full);
  if(!currentRich(s))return;
  startup.add('detail',s.album?'rich-album':'rich-artist');
  const bar=document.createElement('div');bar.className='fast-home-status';
  bar.innerHTML='<span>Indexed peers · '+Number(peerCount)+'</span><button class="btn ghost" data-v19-full>Open complete library</button>';
  if(!instantLibrary)el.prepend(bar);
  if(!view.ids.length)throw Error('No matching visible release or artist. Try the local preview.');
  if(!s.album){
   const feature=el.querySelector('.artist-featured');
   if(feature)feature.innerHTML='<h2>Featuring '+esc(master)+'</h2><button class="btn ghost" data-v19-full>'+(instantLibrary?'Show all featured playlists':'Find playlists in the complete library')+'</button>';
  }
  for(const image of el.querySelectorAll('.artist-hero-photo,.hero img')){
   image.addEventListener('error',()=>{image.src='/wasp-static/logo.12c84d01666b00ffb0d73a30.webp';},{once:true});
  }
  markRows();
 }catch(error){
  if(!currentRich(s))return;
  s.items=null;s.index=null;noView();
  startup.add('detail','rich-unavailable');
  if(instantLibrary)return void enableFullLibrary('detail-recovery');
  el.innerHTML='<p role="alert">'+esc(error.message)+'</p><button class="btn" data-rich-retry>Retry</button> <button class="btn ghost" data-rich-preview>Local preview</button> <button class="btn ghost" data-v19-full>Open complete library</button>';
  el.querySelector('[data-rich-retry]').onclick=()=>{richState=null;render();};
  el.querySelector('[data-rich-preview]').onclick=()=>{richState=null;renderFastLocalDetail(s.album?'album-tracks':'artist-tracks',s.artist,s.album||'');};
 }
}

// One bounded server read per page. Discard responses after a navigation or account change.
async function showHive(host,row,tile){
 const epoch=accountEpoch,policy=JSON.stringify(localDelists),shelf=!!row;
 const active=()=>host.isConnected&&fastHomeActive&&!fastLegacyRequested&&epoch===accountEpoch&&policy===JSON.stringify(localDelists);
 const rows=[];
 let cursor='',loading=false;
 const next=async()=>{
  if(!active()||loading)return;
  loading=true;
  host.querySelector('[data-next]')?.remove();
  host.insertAdjacentHTML('beforeend','<p role="status" data-next>Loading HIVE songs…</p>');
  try{
   const params=new URLSearchParams({kind:'hive'});
   if(cursor)params.set('cursor',cursor);
   if(!shelf&&query)params.set('q',query);
   const page=await fastJSON('/api/v19/library?'+params,{timeout:9000});
   if(!active())return;
   const items=normalizeFastTracks(page.items).filter(t=>!delistHidden(t)).slice(0,shelf?12:25);
   const live=await availableRows(items);
   if(!active())return;
   items.splice(0,items.length,...live);
   saveCollectionRows(items);rows.push(...items);
   cursor=page.nextCursor;
   if(shelf){
    host.innerHTML=row('HIVE songs',items.map(tile).join('')+moreTile('#recent/hive','Browse HIVE songs'));
    if(!items.length)host.insertAdjacentHTML('beforeend','<p class="muted">No visible songs on this HIVE page.</p>');
    view.ids.push(...items.map(t=>t.id));
   }else{
    view={ids:rows.map(t=>t.id),label:'HIVE songs',pl:null};
    host.querySelector('[data-next]').remove();
    host.insertAdjacentHTML('beforeend',songTiles(items)+(cursor?'<button class="btn" data-next>More HIVE songs</button>':rows.length?'':empty('No matching songs from indexed peers.')));
    host.querySelector('[data-next]')?.addEventListener('click',next);
    followPage(host.querySelector('[data-next]'));
   }
   markRows();
  }catch(error){
   if(!active())return;
   host.querySelector('[data-next]')?.remove();
   host.insertAdjacentHTML('beforeend','<button class="btn ghost" data-next>Refresh HIVE songs</button>');
   host.querySelector('[data-next]').onclick=()=>render();
  }finally{loading=false;}
 };
 await next();
}
function renderProgressiveDetails(route){
  if(instantLibrary&&route.a==='recent'&&query&&['','songs'].includes(route.arg)){
   renderNav('recent');renderSub('recent','songs');renderFastHome($('#list'));return true;
  }
  if(instantLibrary&&route.a==='recent'&&route.arg==='hive'){
   renderNav('recent');renderSub('recent','songs');noView();
   const el=$('#list');
   el.innerHTML='<h2>HIVE songs</h2><a href="#recent/songs">Recently added locally</a><div id="hiveSongs"></div>';
   void showHive(el.querySelector('#hiveSongs'));return true;
  }
  if(renderRichRoute(route))return true;
  if(route.a==='recent'&&['','songs'].includes(route.arg)){renderFastRecentSongs();return true;}
  if(route.a==='artist'&&route.arg&&!route.arg.endsWith('/discography')){
    const name=dec(route.arg);if(!name||name.length>200)return false;
    renderFastLocalDetail('artist-tracks',name,'');return true;
  }
  if(route.a==='album'){
    const parts=route.arg.split('/');if(parts.length!==2)return false;
    const [artist,album]=parts.map(dec);if(!artist||!album||artist.length>200||album.length>200)return false;
    renderFastLocalDetail('album-tracks',artist,album);return true;
  }
  return false;
}
function renderFastRecentSongs(){
  renderNav('recent');renderSub('recent','songs');noView();
  const el=$('#list');
  if(!fastRecentSongsState)fastRecentSongsState={items:[],cursor:null,hasMore:true,loading:false,initialized:false,error:''};
  const state=fastRecentSongsState;
  const visible=state.items.filter(t=>!query||[t.title,t.artist,t.album].join(' ').toLowerCase().includes(query.toLowerCase()));
  view={ids:visible.map(t=>t.id),label:'Recently added local songs (loaded pages)',pl:null};
  el.innerHTML=(instantLibrary?'<h2>Recently added locally</h2><a class="btn ghost" href="#recent/hive">Browse HIVE songs</a>':`<div class="fast-home-status"><span>Progressive Recently Added · Local songs</span><button type="button" class="btn ghost" data-v19-full>Open complete HIVE catalogue</button></div>
    <p class="muted">Newest local tracks, 25 per page. Search filters loaded songs only; HIVE and complete sorting remain in the full catalogue.</p>
`)+`
    ${songTiles(visible)}
    ${!state.initialized&&state.loading?'<p class="muted" role="status">Loading recent songs…</p>':''}
    ${state.error?`<p class="muted" role="alert">${esc(state.error)}</p>`:''}
    ${!state.loading&&(state.hasMore||state.error)?'<div class="artist-more-holder"><button type="button" class="btn" data-v19-recent-next>'+
      (state.error?'Retry':'Load more songs')+'</button></div>':''}
    ${state.initialized&&!state.items.length&&!state.hasMore?empty('No local songs available.'):''}`;
  el.querySelector('[data-v19-full]')?.addEventListener('click',()=>void enableFullLibrary());
  el.querySelector('[data-v19-recent-next]')?.addEventListener('click',()=>void fetchFastRecentSongs());
  markRows();
  if(state.initialized&&!state.error)followPage(el.querySelector('[data-v19-recent-next]'));
  if(!state.initialized&&!state.loading&&!state.error&&!fastLegacyRequested)void fetchFastRecentSongs();
}
async function fetchFastRecentSongs(){
  const state=fastRecentSongsState;
  if(!state||state.loading||!state.hasMore||!fastDetailsAllowed||!fastHomeActive)return;
  state.loading=true;state.error='';
  try{
    const params=new URLSearchParams({limit:'25'});if(state.cursor)params.set('cursor',state.cursor);
    const data=await fastJSON('/api/v19/tracks?'+params,{timeout:9000});
    if(!Array.isArray(data?.items)||typeof data.hasMore!=='boolean'||data.hasMore&&!data.nextCursor)throw new Error('Invalid recent page');
    const seen=new Set(state.items.map(t=>t.id));
    for(const t of normalizeFastTracks(data.items))if(!seen.has(t.id)){seen.add(t.id);byId[t.id]=markDelistedTrack(t);state.items.push(byId[t.id]);}
    state.cursor=data.nextCursor||null;state.hasMore=data.hasMore;state.initialized=true;
  }catch(e){
    if(String(e?.message||'').includes('409')){state.items=[];state.cursor=null;state.initialized=false;state.hasMore=true;}
    state.error='Recent songs unavailable. Retry.';
  }finally{state.loading=false;if(fastHomeActive&&parse().a==='recent'&&['','songs'].includes(parse().arg))renderFastRecentSongs();}
}
function renderFastLocalDetail(kind,artist,album){
  const albumMode=kind==='album-tracks',key=JSON.stringify([kind,artist,album]);
  renderNav(albumMode?'recent':'artists');renderSub(albumMode?'recent':'artists',albumMode?'albums':null);noView();
  const el=$('#list');
  if(!fastLocalDetailState||fastLocalDetailState.key!==key)fastLocalDetailState={key,kind,artist,album,items:[],cursor:null,hasMore:true,loading:false,initialized:false,error:''};
  const state=fastLocalDetailState;
  const shown=state.items.filter(t=>!query||[t.title,t.artist,t.album].join(' ').toLowerCase().includes(query.toLowerCase()));
  view={ids:shown.map(t=>t.id),label:albumMode?album:artist,pl:null};
  const back=albumMode?'#recent/albums':'#artists';
  const header=albumMode
    ?`<div class="hero">${art(albumArt({artist,artists:[artist],album}),album)}<div><h1>${esc(album)}</h1><span class="muted">${esc(artist)} · local tracks only</span></div></div>`
    :`<div class="hero">${art(artistArt(artist),artist,'round')}<div><h1>${esc(artist)}</h1><span class="muted">Local artist preview · ${state.items.length} loaded tracks</span></div></div>`;
  const extra=albumMode?'This preview groups the selected local artist and album only. Soundtracks, other performers, reactions and complete album queues use full view.':
    'This is not the full artist identity merge, discography, bio or gallery. Full view preserves PollenForager and HIVE metadata.';
  el.innerHTML=`<a class="back" href="${back}">← ${albumMode?'Albums':'Artists'}</a>
    <div class="fast-home-status"><span>Progressive ${albumMode?'Album':'Artist'} Details · Local catalogue</span><button type="button" class="btn ghost" data-v19-full>Open complete ${albumMode?'album':'artist'} and HIVE view</button></div>
    ${header}<p class="muted">${extra}</p>
    <p class="muted">Loaded ${state.items.length} visible local tracks. ${state.hasMore?'Additional tracks available.':'End of local preview.'} Search filters loaded rows only.</p>
    <div class="playlist-consistent-table" aria-label="Local ${albumMode?'album':'artist'} tracks">${shown.map((t,i)=>row(t,albumMode?(Number(t.track_no)||i+1):i+1,'',true)).join('')}</div>
    ${state.loading&&!state.initialized?'<p role="status" class="muted">Loading local tracks…</p>':''}
    ${state.error?`<p role="alert" class="muted">${esc(state.error)}</p>`:''}
    ${!state.loading&&(state.hasMore||state.error)?'<div class="artist-more-holder"><button type="button" class="btn" data-v19-detail-next>'+
       (state.error?'Retry': 'Load more local tracks')+'</button></div>':''}
    ${state.initialized&&!state.items.length&&!state.hasMore?empty('No visible local tracks for this selection. Open complete HIVE view to check other identities.'):''}`;
  el.querySelector('[data-v19-full]')?.addEventListener('click',()=>void enableFullLibrary());
  el.querySelector('[data-v19-detail-next]')?.addEventListener('click',()=>void fetchFastLocalDetail());
  markRows();
  if(!state.initialized&&!state.loading&&!state.error&&!fastLegacyRequested)void fetchFastLocalDetail();
}
async function fetchFastLocalDetail(){
  const state=fastLocalDetailState;
  if(!state||state.loading||!state.hasMore||!fastHomeActive||!fastDetailsAllowed)return;
  state.loading=true;state.error='';
  try{
    const params=new URLSearchParams({artist:state.artist,limit:state.kind==='album-tracks'?'50':'25'});
    if(state.kind==='album-tracks')params.set('album',state.album);
    if(state.cursor)params.set('cursor',state.cursor);
    const data=await fastJSON('/api/v19/'+state.kind+'?'+params.toString(),{timeout:10000});
    if(data?.localOnly!==true||!Array.isArray(data?.items)||typeof data?.hasMore!=='boolean'||data.hasMore&&!data.nextCursor)
      throw new Error('Invalid detail response');
    const seen=new Set(state.items.map(t=>t.id));
    for(const t of normalizeFastTracks(data.items))if(!seen.has(t.id)){seen.add(t.id);byId[t.id]=markDelistedTrack(t);state.items.push(byId[t.id]);}
    state.cursor=data.nextCursor||null;state.hasMore=data.hasMore;state.initialized=true;
  }catch(e){
    if(String(e?.message||'').includes('409')){state.items=[];state.cursor=null;state.initialized=false;state.hasMore=true;}
    state.error='Local details unavailable. Retry or open the complete HIVE view.';
  }finally{
    state.loading=false;
    const route=parse();
    if(fastHomeActive&&!fastLegacyRequested&&fastLocalDetailState===state&&
      (state.kind==='artist-tracks'&&route.a==='artist'&&dec(route.arg)===state.artist||
       state.kind==='album-tracks'&&route.a==='album'&&route.arg.split('/').length===2&&
         dec(route.arg.split('/')[0])===state.artist&&dec(route.arg.split('/')[1])===state.album))
      renderFastLocalDetail(state.kind,state.artist,state.album);
  }
}

// Fast server-playlist browsing. Never promote a summary to a complete playlist
// and never silently drop unknown/HIVE track references from a saved queue.
let collectionEnabled=false,collectionView=null,collectionAction=0;
async function availableRows(rows){
 if(!rows.some(t=>t.origin))return rows;
 let peers=[];
 try{peers=await fastJSON('/api/network/peers',{timeout:3500});}catch{}
 const online=new Set();
 for(const peer of Array.isArray(peers)?peers:[]){
  if(peer.online){registerPeerRelay(peer);online.add(String(peer.url).replace(/\/$/,''));}
 }
 return rows.filter(t=>!t.origin||online.has(t.origin));
}
async function registerCollectionSources(rows){
 const origins=new Set(rows.map(t=>t.origin).filter(Boolean));
 if(!origins.size)return;
 const peers=await fastJSON('/api/network/peers',{timeout:4500});
 for(const peer of peers){
  const url=String(peer.url).replace(/\/$/,'');
  if(peer.online&&origins.has(url)){registerPeerRelay(peer);origins.delete(url);}
 }
 if(origins.size)throw Error('A peer is offline. Please retry later.');
}
async function restoreCollectionQueue(snapshot){
 const epoch=accountEpoch;
 try{
  const data=await resolveSavedQueue(snapshot.ids,undefined,()=>epoch===accountEpoch);
  await registerCollectionSources(data.items);
  if(epoch!==accountEpoch)throw Error('Session changed');
  return data;
 }catch{throw Error('Restored queue changed');}
}
function currentCollection(s){
 return fastHomeActive&&!fastLegacyRequested&&s===collectionView&&s.hash===location.hash&&s.epoch===accountEpoch;
}
function saveCollectionRows(rows){
 for(const track of rows){
  const reason=track.delist_reason;
  byId[track.id]=markDelistedTrack(track);
  if(reason){track.delisted=true;track.delist_reason=reason;}
 }
}
async function moreCollection(s){
 if(!currentCollection(s)||s.loading||!s.more)return;
 s.loading=true;paintCollection(s);
 try{
  const page=await collectionPage(s.scope,s.id,s.offset,s.token,undefined,s.term);
  if(!currentCollection(s))return;
  const rows=s.id?page.items:page.items.flatMap(p=>p.preview);
  if(instantLibrary){
   const live=await availableRows(s.id?rows:[...page.items,...rows]);
   if(s.id){
    page.items=live;
    page.unavailable+=rows.length-page.items.length;
   }else{
    const visible=new Set(live);
    page.items=page.items.filter(p=>visible.has(p));
    for(const p of page.items)p.preview=p.preview.filter(t=>visible.has(t));
   }
  }else await registerCollectionSources(s.id?rows:[...page.items,...rows]);
  if(!currentCollection(s))return;
  saveCollectionRows(s.id?page.items:page.items.flatMap(p=>p.preview));
  s.items.push(...page.items);
  s.meta=page.playlist;s.token=page.token;s.offset=page.next;s.more=page.hasMore;
  s.unavailable+=page.unavailable||0;
 }catch(e){s.error=e.message;}
 finally{s.loading=false;if(currentCollection(s))paintCollection(s);}
}
// Only the current play intent may start or extend this queue.
async function playOnDemand(scope,id,chosen=null,expected='',source=null){
 const epoch=accountEpoch,policy=JSON.stringify(localDelists),prefix=[];
 let ticket=++collectionAction,target=null,skipped=0,pl;
 const active=()=>ticket===collectionAction&&epoch===accountEpoch&&policy===JSON.stringify(localDelists)&&
   (target?queue===target:!source||currentCollection(source));
 const note=text=>{const host=$('#collectionStatus');if(host&&source&&currentCollection(source))host.textContent=text;};
 note('Preparing playlist…');
 try{
  await collectPlaylist(scope,id,active,(n,total)=>note(n===total?'':'Loading '+n+' of '+total+'…'),undefined,async page=>{
   if(expected&&expected!==page.token)throw Error('Playlist changed. Reopen the playlist.');
   const reachable=await availableRows(page.items);
   if(!active())return;
   const usable=reachable.filter(t=>!t.delisted&&!delistReason(t)&&!delistHidden(t));
   skipped+=page.unavailable+page.items.length-usable.length;
   saveCollectionRows(usable);
   const ids=usable.map(t=>t.id);
   if(!target){
    prefix.push(...ids);
    if(!prefix.length||chosen&&!prefix.includes(chosen))return;
    pl={...page.playlist,tracks:[...prefix]};
    startQueue(prefix,chosen||prefix[0],pl.name,pl);
    ticket=collectionAction;target=queue;
    startup.add('playlist','first-playable-page');
   }else if(ids.length){
    target.push(...ids);pl.tracks.push(...ids);
    if(playlistScope?.id===id)playlistScope.ids.push(...ids);
    renderQueue();rememberPlaybackQueue(true);
   }
  });
  if(!target)throw Error('The selected music is unavailable.');
  if(skipped){note(skipped+' songs unavailable.');popup('Playlist',skipped+' unavailable or restricted songs skipped.');}
 }catch(error){
  if(!active()){
   if(target&&target===queue&&ticket===collectionAction&&epoch===accountEpoch)popup('Queue incomplete','Availability changed. Reopen the playlist.');
   return;
  }
  note(error.message);popup(target?'Queue incomplete':'Playlist unavailable',error.message);
 }
}
async function runCollection(s,id,mode,chosen){
 if(!s||!currentCollection(s))return;
 if(instantLibrary&&mode==='play')return playOnDemand(s.scope==='mine'?'mine':'detail',id,chosen,s.id?s.token:'',s);
 const ticket=++collectionAction;
 const active=()=>currentCollection(s)&&ticket===collectionAction;
 const note=text=>{const el=$('#collectionStatus');if(el&&active())el.textContent=text;};
 note('Preparing the playlist…');
 try{
  const data=await collectPlaylist(s.scope==='mine'?'mine':'detail',id,active,
   (done,total)=>note('Preparing '+done+' of '+total+' songs…'));
  if(!active())return;
  if(s.id&&s.token!==data.token)throw Error('Playlist changed. Reload the list.');
  await registerCollectionSources(data.items);
  if(!active())return;
  const usable=data.items.filter(t=>!t.delisted&&!delistReason(t)&&!delistHidden(t));
  let ids=usable.map(t=>t.id);
  const skipped=data.playlist.track_count-ids.length;
  if(!ids.length||chosen&&!ids.includes(chosen))throw Error('The selected music is unavailable.');
  if(skipped){
   if(mode==='copy')throw Error('Copy paused. Check unavailable songs in this playlist.');
   if(!window.confirm(skipped+' unavailable or restricted songs. Play only the '+ids.length+' available songs?')){note('Queue unchanged.');return;}
  }
  saveCollectionRows(usable);
  const p={...data.playlist,tracks:ids};
  note('');
  if(mode==='copy'){openPlaylistCopy(p);return;}
  if(mode==='shuffle')ids=shuffled(ids);
  startQueue(ids,chosen||ids[0],p.name,p,mode==='shuffle'?'list':'');
 }catch(e){if(active()){note(e.message);popup('Playlist unavailable',e.message);}}
}
function paintCollection(s){
 const el=$('#list'),p=s.meta,owned=s.scope==='mine';
 const y=window.scrollY,top=el.scrollTop,parent=el.parentElement,outer=parent.scrollTop;
 const section=s.id?(p?.origin?'peer':p?.kind==='user'?'users':'server'):s.scope;
 renderNav(owned?'user':'playlists');renderSub(owned?'':'playlists',section);noView();
 let body='';
 if(s.id){
  const ids=s.items.map(t=>t.id);
  body='<a class="back" href="'+(owned?'#user/'+(p?.is_public?'public':'private'):'#playlists/'+section)+'">← Playlists</a>';
  if(p){
   view={ids,label:p.name,pl:p,collection:true};
   body+=playlistHero({...p,tracks:ids},ids,plural(p.track_count,'song'),{owned})+
    '<button class="btn" data-collection-play="'+esc(p.id)+'">Play all</button> <button class="btn ghost" data-collection-shuffle>Shuffle all</button>'+
    '<p class="muted">'+ids.length+' loaded · '+s.unavailable+' unavailable so far</p>'+
    '<div class="playlist-consistent-table playlist-public-tracks">'+s.items.map((t,i)=>row(t,i+1,'',true)).join('')+'</div>';
  }
 }else{
  const cards=s.items.filter(c=>!query||c.name.toLowerCase().includes(query)).map(c=>
   playlistTile({...c,tracks:c.preview.map(t=>t.id)},'',{showOwner:!!c.username}).replace('data-playpl=','data-collection-play='));
  body=(query&&!instantLibrary?'<p>Filtering loaded playlists only.</p>':'')+
   (cards.length?'<div class="grid s browse-page-grid">'+cards.join('')+'</div>':s.loading||s.error?'':empty('No matching playlists.'));
 }
 el.innerHTML=(instantLibrary?'<div class="fast-home-status">'+(owned?'<button class="btn ghost" data-collection-full>Edit playlist</button>':''):'<div class="fast-home-status"><button class="btn ghost" data-collection-full>'+
  (owned?'Manage and edit in full library':'Open complete library')+'</button>')+'<span id="collectionStatus" role="status"></span></div>'+body+
  (s.error?'<p role="alert">'+esc(s.error)+'</p><button class="btn" data-collection-retry>Reload list</button>':
   s.loading?'<p role="status" aria-busy="true">Loading '+(s.id?'songs':'playlists')+'…</p>':
   s.more?'<button class="btn" data-collection-more>Load more '+(s.id?'songs':'playlists')+'</button>':'');
 el.querySelector('[data-collection-more]')?.addEventListener('click',()=>void moreCollection(s));
 el.querySelector('[data-collection-retry]')?.addEventListener('click',()=>{collectionView=null;render();});
 if(el.querySelector('[data-collection-full]'))el.querySelector('[data-collection-full]').onclick=()=>void enableFullLibrary(owned?'playlist-editor':'collection-full-view');
 for(const button of el.querySelectorAll('[data-collection-play]'))button.onclick=()=>void runCollection(s,button.dataset.collectionPlay,'play');
 const shuffleButton=el.querySelector('[data-collection-shuffle]');
 if(shuffleButton)shuffleButton.onclick=()=>void runCollection(s,s.id,'shuffle');
 markRows();
 followPage(el.querySelector('[data-collection-more]'));
 if(s.painted){el.scrollTop=top;parent.scrollTop=outer;window.scrollTo(window.scrollX,y);}
 s.painted=true;
}
function renderCollection({a,arg}){
 if(a==='user'){renderPage();return true;}
 const id=['playlist','userplaylist'].includes(a)&&arg?dec(arg):'';
 const scope=id?(a==='userplaylist'?'mine':'detail'):a==='playlists'?(arg||'server'):'';
 if(!['mine','detail','server','users','peer'].includes(scope)||(!fastHiveAllowed&&(scope==='peer'||id.includes('|'))))return false;
 const term=instantLibrary&&!id?query:'';
 if(collectionView&&collectionView.term===term&&currentCollection(collectionView)){paintCollection(collectionView);return true;}
 collectionView={id,scope,term,hash:location.hash,epoch:accountEpoch,offset:0,token:'',items:[],more:true,unavailable:0};
 void moreCollection(collectionView);return true;
}

function renderProgressiveServerPlaylists(route){
  if(route.a==='playlists' && (!route.arg||route.arg==='server')){
    if(!collectionEnabled){void enableFullLibrary('combined-playlists');return true;}
    renderFastServerPlaylistList();return true;
  }
  if(route.a==='playlist' && route.arg){
    renderFastServerPlaylistDetail(dec(route.arg));return true;
  }
  return false;
}
function renderFastServerPlaylistList(){
  renderNav('playlists');renderSub('playlists','server');noView();
  const el=$('#list');
  if(!fastPlaylistListState)fastPlaylistListState={items:[],cursor:null,hasMore:true,loading:false,initialized:false,error:''};
  const state=fastPlaylistListState;
  const visible=state.items.filter(p=>!query||String(p.name||'').toLowerCase().includes(query));
  const card=p=>`<div class="tile sq pltile"><div class="covwrap"><a class="covlink" href="#playlist/${enc(p.id)}" aria-label="Open ${esc(p.name)}">${ownedPlaylistCover({...p,tracks:[]})}</a><span class="fabcell"><button type="button" class="fab" data-v19-playpl="${esc(p.id)}" aria-label="Play full ${esc(p.name)} playlist"><svg class="fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg></button></span></div><a class="ttl" href="#playlist/${enc(p.id)}"><b>${esc(p.name)}</b><span class="muted">${plural(Number(p.track_count)||0,'song')}</span></a></div>`;
  el.innerHTML=`<div class="fast-home-status"><span>Progressive Playlists · Local server</span><button class="btn ghost" type="button" data-v19-full>Browse complete HIVE library</button></div>
    <p class="muted">Browse server playlists without downloading the entire catalogue. Peer and user playlists remain available through the complete HIVE library.${query?' Search filters only playlists loaded so far.':''}</p>
    <div class="grid s browse-page-grid">${visible.map(card).join('')}</div>
    ${state.error?`<p role="alert" class="muted">${esc(state.error)}</p>`:''}
    ${state.hasMore?'<div class="artist-more-holder"><button class="btn" type="button" data-v19-pl-next>Load more playlists</button></div>':''}
    ${!visible.length&&!state.hasMore?empty('No matching server playlists.'):''}`;
  el.querySelector('[data-v19-full]')?.addEventListener('click',()=>void enableFullLibrary());
  el.querySelectorAll('[data-v19-playpl]').forEach(button=>button.addEventListener('click',()=>void playFullServerPlaylistFromPreview(button.dataset.v19Playpl)));
  const button=el.querySelector('[data-v19-pl-next]');
  if(button){button.disabled=state.loading;button.textContent=state.loading?'Loading playlists…':'Load more playlists';
    button.addEventListener('click',()=>void fetchFastPlaylistPage());}
  if(!state.initialized&&!state.loading&&!state.error&&!fastLegacyRequested)void fetchFastPlaylistPage();
}
async function fetchFastPlaylistPage(){
  const state=fastPlaylistListState;
  if(!fastHomeActive||!fastBrowseAllowed||!state||state.loading||!state.hasMore)return;
  state.loading=true;state.error='';
  try{
    const params=new URLSearchParams({limit:'50'});
    if(state.cursor)params.set('cursor',state.cursor);
    const data=await fastJSON('/api/v19/playlists?'+params.toString(),{timeout:9000});
    if(!Array.isArray(data?.items)||typeof data?.hasMore!=='boolean'||
       data.hasMore&&!data.nextCursor)throw new Error('Invalid playlist page');
    const seen=new Set(state.items.map(p=>p.id));
    for(const p of data.items)if(typeof p.id==='string'&&typeof p.name==='string'&&!seen.has(p.id)){
      seen.add(p.id);state.items.push(p);
    }
    state.cursor=data.nextCursor||null;state.hasMore=!!data.hasMore;
    state.initialized=true;
  }catch(error){state.error='Playlist page unavailable. Retry or use complete HIVE browsing.';}
  finally{state.loading=false;if(fastHomeActive&&parse().a==='playlists'&&['','server'].includes(parse().arg))renderFastServerPlaylistList();}
}
function renderFastServerPlaylistDetail(id){
  renderNav('playlists');renderSub('playlists','server');noView();
  const el=$('#list');
  if(!fastPlaylistDetailState||fastPlaylistDetailState.id!==id)
    fastPlaylistDetailState={id,items:[],cursor:null,hasMore:true,loading:false,initialized:false,error:'',playlist:null};
  const state=fastPlaylistDetailState;
  const current=state.playlist,ids=state.items.map(t=>t.id);
  if(current)view={ids,label:current.name,pl:current.id};
  el.innerHTML=`<a class="back" href="#playlists">← Server playlists</a>
    ${current?playlistHero({...current,tracks:ids},ids,plural(Number(current.track_count)||ids.length,'song')):'<p class="muted" role="status">Loading playlist details…</p>'}
    <p class="muted">${current?'Showing '+ids.length+' loaded, visible songs. Full-playlist queues and HIVE references remain available using the complete library.':''}</p>
    <div class="playlist-consistent-table playlist-public-tracks" aria-label="Playlist tracks">${state.items.map((t,n)=>row(t,n+1,'',true)).join('')}</div>
    ${state.error?`<p class="muted" role="alert">${esc(state.error)}</p>`:''}
    ${state.hasMore?'<div class="artist-more-holder"><button type="button" class="btn" data-v19-pl-tracks>Load more songs</button></div>':''}
    <div class="artist-more-holder"><button type="button" class="btn ghost" data-v19-full>Open full playlist and HIVE queue</button></div>`;
  el.querySelector('[data-v19-full]')?.addEventListener('click',()=>void enableFullLibrary());
  const button=el.querySelector('[data-v19-pl-tracks]');
  if(button){button.disabled=state.loading;button.textContent=state.loading?'Loading songs…':'Load more songs';
    button.addEventListener('click',()=>void fetchFastPlaylistTracks());}
  markRows();
  if(!state.initialized&&!state.loading&&!state.error&&!fastLegacyRequested)void fetchFastPlaylistTracks();
}
async function fetchFastPlaylistTracks(){
  const state=fastPlaylistDetailState;
  if(!fastHomeActive||!fastBrowseAllowed||!state||state.loading||!state.hasMore)return;
  state.loading=true;state.error='';
  try{
    const params=new URLSearchParams({id:state.id,limit:'50'});
    if(state.cursor)params.set('cursor',state.cursor);
    const data=await fastJSON('/api/v19/playlist-tracks?'+params.toString(),{timeout:9500});
    if(data?.requiresLegacy===true){
      // Existing HIVE resolver is authoritative for mixed-origin playlists.
      state.loading=false;void enableFullLibrary('playlist-source');return;
    }
    if(data?.playlist?.id!==state.id||!Array.isArray(data?.items)||typeof data?.hasMore!=='boolean'||
       data.hasMore&&!data.nextCursor)throw new Error('Invalid playlist response');
    state.playlist={...data.playlist,track_count:data.playlist.track_count??0};
    const seen=new Set(state.items.map(t=>t.id));
    for(const track of normalizeFastTracks(data.items))if(!seen.has(track.id)){
      seen.add(track.id);const safe=markDelistedTrack(track);
      byId[safe.id]=safe;state.items.push(safe);
    }
    state.hasMore=data.hasMore;state.cursor=data.nextCursor||null;state.initialized=true;
  }catch(error){
    if(String(error?.message||'').includes('404')){
      state.loading=false;void enableFullLibrary('playlist-404');return;
    }
    state.error='Playlist detail unavailable. Retry or open the complete library.';
  }finally{
    state.loading=false;
    if(fastHomeActive&&!fastLegacyRequested&&parse().a==='playlist'&&dec(parse().arg)===state.id)renderFastServerPlaylistDetail(state.id);
  }
}
function renderFastHome(el){
  noView();
  if(!fastHomeData){el.innerHTML=empty('Fast Home is not ready.');return;}
  const latest=fastHomeData.recent.filter(t=>!t.delist_hidden);
  const searching=!!query;
  if(!searching&&(fastSearchBusy||fastSearchTerm)){
    ++fastSearchToken;fastSearchAbort?.abort();fastSearchAbort=null;
    fastSearchBusy=false;fastSearchTerm='';fastSearchRows=[];fastSearchCursor=null;
  }
  if(searching && fastSearchTerm!==query){
    // Supersede an in-flight search immediately; never wait 7 seconds for
    // obsolete keystrokes before searching the newest user input.
    fastSearchAbort?.abort();
    fastSearchRows=[];fastSearchCursor=null;fastSearchError='';
    void fetchFastSearch(query,false);
  }
  const items=(searching?(fastSearchTerm===query?fastSearchRows:[]):latest).filter(t=>!t.delist_hidden);
  for(const t of items)if(!byId[t.id])byId[t.id]=markDelistedTrack(t);
  const tile=(t)=>`<button class="tile sq song${t.delisted?' delisted-track':''}" type="button" data-id="${esc(t.id)}" aria-disabled="${t.delisted?'true':'false'}">${art(albumArt(t),t.title)}<b>${esc(t.title)}</b><span class="muted">${esc(artistLine(t))}${searching&&fastHiveAllowed&&t.origin?' · '+esc(t.peer_name||'HIVE'):''}</span></button>`;
  const row=(label,html)=>`<section class="hsec"><h2>${esc(label)}</h2><div class="hscroll"><button class="hnav hnav-left" data-scroll="-1" aria-label="Scroll ${esc(label)} left">‹</button><div class="hrow">${html}</div><button class="hnav hnav-right" data-scroll="1" aria-label="Scroll ${esc(label)} right">›</button></div></section>`;
  const intro=instantLibrary?'':`<div class="fast-home-status"><span>Fast Home · Local catalogue</span><button type="button" class="btn ghost" data-v19-full>Load complete HIVE library</button></div>`;
  const songs=row(searching?'Matching songs':'Recently added songs',items.map(tile).join('')+(searching?'':moreTile('#recent','View all songs')));
  const albumKeys=new Set(),artistKeys=new Set(),albums=[],artists=[];
  for(const t of (instantLibrary&&searching?items:latest)){const a=artistLine(t),album=String(t.album||'').trim();
    if(a&&!artistKeys.has(a)){artistKeys.add(a);artists.push({name:a,track:t});}
    if(album){const key=a.toLowerCase()+'|'+album.toLowerCase();if(!albumKeys.has(key)){albumKeys.add(key);albums.push({name:album,artist:a,track:t});}}
  }
  const artistsRow=row(searching?'Artists in results':'Artists from recent songs',artists.slice(0,12).map(x=>`<a class="tile" href="#artist/${enc(x.name)}">${art(artistArt(x.name),x.name)}<b>${esc(x.name)}</b></a>`).join('')+moreTile('#artists','Browse all artists'));
  const albumsRow=row(searching?'Albums in results':'Albums from recent songs',albums.slice(0,12).map(x=>`<a class="tile sq" href="#album/${enc(x.artist)}/${enc(x.name)}">${art(albumArt(x.track),x.name)}<b>${esc(x.name)}</b><span class="muted">${esc(x.artist)}</span></a>`).join('')+moreTile('#recent/albums','Browse all albums'));
  const featured=searching?'':adSlot();
  const playlistRows=searching?'':row('Playlists',fastHomeData.playlists.slice(0,8).map(p=>`<a class="tile sq" href="#playlist/${enc(p.id)}">${art('/nav-icons/playlists.png',p.name)}<b>${esc(p.name)}</b><span class="muted">${Number(p.track_count)||0} songs</span></a>`).join('')+moreTile('#playlists','All playlists'));
  el.innerHTML=intro+(featured?`<div class="home-ad">${featured}</div>`:'')+
    (searching?`<p class="muted" role="status">${fastSearchBusy?'Searching indexed tracks…':fastSearchError?esc(fastSearchError):items.length?`${items.length} ${fastHiveAllowed?'indexed':'local'} results`:'No matching songs.'} ${fastHiveAllowed?`Saved HIVE snapshots: ${fastHivePeerCount} eligible peers. Results may be incomplete; offline, stale or unindexed sources are omitted.`:'HIVE-wide search is available after loading the complete library.'}</p>`:'')+
    songs+(searching?(instantLibrary&&items.length?artistsRow+albumsRow:''):(instantLibrary?'<div id="hiveShelf"></div>':'')+artistsRow+albumsRow+playlistRows)+
    (searching&&fastSearchCursor?'<button class="btn" type="button" data-v19-more '+(fastSearchBusy?'disabled':'')+'>More search results</button>':'')+
    (!searching&&site?.rss?.enabled?'<section id="homeRSS" aria-label="RSS feeds"></section>':'');
  view={ids:items.map(t=>t.id),label:searching?(fastHiveAllowed?'Indexed HIVE search results':'Local search results'):'Recently added songs',pl:null};
  if(instantLibrary&&!searching)void showHive(el.querySelector('#hiveShelf'),row,tile);
  if(!searching&&site?.rss?.enabled){const rss=el.querySelector('#homeRSS');if(rss)void mountHomeRSS(rss);}
}
async function fetchFastSearch(term,append){
  if(!fastHomeActive || (!append&&term!==query) || fastSearchBusy&&append)return;
  if([...term].length<2){fastSearchTerm=term;fastSearchRows=[];fastSearchCursor=null;fastSearchBusy=false;fastSearchError='Enter at least two characters to search.';render();return;}
  const token=++fastSearchToken;
  fastSearchAbort?.abort();
  const controller=new AbortController();fastSearchAbort=controller;
  if(!append){fastSearchRows=[];fastSearchCursor=null;}
  const cursor=append?fastSearchCursor:null;
  fastSearchTerm=term;fastSearchBusy=true;fastSearchError='';render();
  try{
    const path=(fastHiveAllowed?'/api/v19/hive-search?q=':'/api/v19/search?q=')+encodeURIComponent(term)+'&limit=25'+(cursor?'&cursor='+encodeURIComponent(cursor):'');
    let data;
    try{data=await fastJSON(path,{timeout:7000,signal:controller.signal});}
    catch(error){
      if(!fastHiveAllowed||append||controller.signal.aborted)throw error;
      data=await fastJSON('/api/v19/search?q='+encodeURIComponent(term)+'&limit=25',{timeout:5000,signal:controller.signal});
      if(token!==fastSearchToken||term!==query||!fastHomeActive)return;
      fastSearchError='HIVE index unavailable. Showing local matches.';
      data.nextCursor=null; // do not submit a local cursor to the HIVE endpoint
    }
    if(token!==fastSearchToken||term!==query||!fastHomeActive)return;
    let next=normalizeFastTracks(data?.items);
    if(fastHiveAllowed){
      fastHivePeerCount=Number(data.indexedPeers)||0;
      if(next.some(t=>t.origin)){
        // Docker's registry supplies the existing same-origin relay route.
        const online=new Set();
        try{
          const registry=await fastJSON('/api/network/peers',{timeout:3500,signal:controller.signal});
          if(token!==fastSearchToken||term!==query||!fastHomeActive)return;
          for(const peer of registry){if(peer.online){registerPeerRelay(peer);online.add(peer.url.replace(/\/$/,''));}}
        }catch{if(token!==fastSearchToken||term!==query||!fastHomeActive)return;fastSearchError='Peer registry unavailable; showing local matches from this page.';}
        next=next.filter(t=>!t.origin||online.has(t.origin));
      }
    }
    fastSearchRows=append?[...fastSearchRows,...next.filter(t=>!fastSearchRows.some(old=>old.id===t.id))]:next;
    fastSearchCursor=data?.nextCursor||null;
    next.forEach(t=>{const serverBlocked=t.delisted,serverHidden=t.delist_hidden;byId[t.id]=markDelistedTrack(t);if(serverBlocked)t.delisted=true;if(serverHidden)t.delist_hidden=true;});
  }catch(error){if(token===fastSearchToken){fastSearchCursor=null;fastSearchError='Indexed search unavailable. Retry your search.';if(instantLibrary&&!controller.signal.aborted)void enableFullLibrary('search-recovery');}}
  finally{if(token===fastSearchToken){fastSearchBusy=false;fastSearchAbort=null;if(fastHomeActive&&(parse().a==='home'||instantLibrary&&parse().a==='recent'&&['','songs'].includes(parse().arg)))render();}}
}

async function load({background=false,force=false,seed=null}={}) {
  if(loadingCatalogue)return false;
  loadingCatalogue=true;
  const epoch=accountEpoch;
  const eligible=()=>resilient&&!force&&(!background||!!seed);

  let verifiedRevision='';
  startup.add('catalogue',seed?'peer-pass':force?'forced':background?'refresh':'foreground');
  const showRecentSpinner=background&&parse().a==='recent';
  if(showRecentSpinner)setRecentRefreshBusy(true);
  try {
  if(!background)window.__waspBoot?.status('Initial catalogue','Checking policy and catalogue revision');
  // The policy endpoint is noncritical and bounded; it must not lock the splash.
  if(!background)window.__waspBoot?.status('Delist policy','Reading server filters (max 2.5s)');
  let policyCompleted=false;
  await Promise.race([
    Promise.resolve().then(()=>refreshDelists()).then(ok=>{policyCompleted=ok===true;}).catch(()=>{}),
    new Promise(resolve=>setTimeout(resolve,2500))
  ]);
  if(!background){window.__waspV19Perf?.mark('policy-checked');window.__waspBoot?.end('Delist policy',policyCompleted?'OK':'WARN',policyCompleted?'Policy checked':'Time limit reached; continuing');}
  if(!background)window.__waspBoot?.status('Catalogue revision','GET /api/catalog-version');
  try {const r=await fetch("/api/catalog-version",{cache:"no-store",signal:AbortSignal.timeout(3000)});if(r.ok){catalogueRevision=verifiedRevision=(await r.json()).revision||"";if(!background)window.__waspBoot?.end('Catalogue revision','OK','Revision received');}else if(!background)window.__waspBoot?.end('Catalogue revision','WARN','HTTP '+r.status);}catch(e){if(!background)window.__waspBoot?.end('Catalogue revision','WARN',e?.name==='TimeoutError'?'Timed out':'Unavailable');}

  if(!background)window.__waspV19Perf?.mark('revision-checked');
  const policy=(!background||seed)&&policyCompleted?JSON.stringify(localDelists):'';
  const reuse=eligible()&&reuseLocal(seed,verifiedRevision,policy,accountEpoch,force);
  if(seed)startup.add('peer-pass',reuse?'reuse-local':'reload-local');
  const steps = [
    ["/api/tracks", "Songs"],
    ["/api/playlists", "Playlists"],
    ["/api/site", "Site"],
    ["/api/entity-reactions", "Reactions"],
  ];
  // These fetches stay concurrent for speed. Show the earliest unfinished
  // request, not a completed-count label that may describe a finished stage.
  const bootStages = createBootStageTracker(steps.map(([, label]) => label), (active, completed, total) => {
    if(!background)paintBoot(8 + Math.round(72 * completed / total), active);
  });
  if(!background)paintBoot(6, bootStages.current);
  const results = await Promise.all(steps.map(async ([url, label]) => {
    const began=Date.now();
    if(!background)window.__waspBoot?.status(label,'GET '+url);
    try {
      if(reuse&&url==='/api/tracks')return {data:seed.tracks.slice(0,seed.count)};
      if(reuse&&url==='/api/playlists')return {data:seed.playlists};
      const resolved=["/api/tracks","/api/playlists"].includes(url)?catalogueURL(url):url;
      const target=force&&["/api/tracks","/api/playlists"].includes(url)
        ?resolved+(resolved.includes('?')?'&':'?')+'_refresh='+Date.now():resolved;
      const result=readNetworkFlag()&&target==='/api/site'
        ?await readSite(force).then(data=>({data}),()=>getJson(target,force))
        :await getJson(target,force,!background?(phase)=>window.__waspBoot?.status(label,phase):null);
      if(!background){
        const count=Array.isArray(result.data)?' · '+result.data.length.toLocaleString()+' entries':'';
        const status=result.fail?'ERROR':'OK';
        window.__waspBoot?.end(label,status,result.fail?'Request failed: '+String(result.fail).replace(/\?.*?(?=\s|$)/g,'').slice(0,115):'Received'+count+' · '+((Date.now()-began)/1000).toFixed(1)+'s');
      }
      return result;
    } finally {
      bootStages.complete(label);
    }
  }));
  const [t, p, s, en] = results;
  const seedTime=Date.now(),localCount=t.data?.length;
  // The catalogue and server playlists are required for an actually usable
  // library. A backend error must not be misrepresented as "ready / 0 songs".
  if(!background&&(t.fail||!Array.isArray(t.data)||p.fail||!Array.isArray(p.data))){
    throw new Error(t.fail||p.fail||'Required catalogue endpoint returned invalid JSON');
  }
  if(background && (t.fail||!Array.isArray(t.data)))throw new Error(t.fail||'Song catalogue refresh unavailable');
  entity = { artist: (en.data && en.data.artist) || {}, album: (en.data && en.data.album) || {}, playlist: (en.data && en.data.playlist) || {} };
  ratedPlaylistCache = arr(en.data?.playlist_meta);
  tracks = arr(t.data); playlists = arr(p.data);
  // Read-only virtual album links from reviewed HIVE reconstructions. Original
  // peer recordings retain their source, remote ID, and underlying audio.
  if(!background)window.__waspBoot?.status('Album links','GET /api/recreated-album-tracks (optional)');
  try{const r=await fetch('/api/recreated-album-tracks',{cache:'no-store',signal:AbortSignal.timeout(6500)});
    if(r.ok){const additional=arr(await r.json());for(const item of additional){
      if(!item?.origin||!item.remote_id||!item.album)continue;
      const virtualId=item.origin+'|'+item.remote_id+'|recreated|'+item.album;
      if(!tracks.some(t=>t.id===virtualId))tracks.push({...item,id:virtualId,remote_id:item.remote_id,virtual_album:true});
    }}
    if(!background)window.__waspBoot?.end('Album links',r.ok?'OK':'WARN','HTTP '+r.status);
  }catch(e){if(!background)window.__waspBoot?.end('Album links','WARN',e?.name==='TimeoutError'?'Timed out after 6.5s':'Optional album links unavailable');}
  if(!background)window.__waspBoot?.status('Public playlists','GET /api/user-playlists (optional)');
  try {const r=await fetch(catalogueURL("/api/user-playlists"),{signal:AbortSignal.timeout(4500)});if(r.ok)userPublicPlaylists=arr(await r.json());if(!background)window.__waspBoot?.end('Public playlists',r.ok?'OK':'WARN','HTTP '+r.status);}catch(e){if(!background)window.__waspBoot?.end('Public playlists','WARN',e?.name==='TimeoutError'?'Timed out after 4.5s':'Unavailable');}
  peerPlaylists=[];
  loadError = t.fail || p.fail || (t.data && !Array.isArray(t.data) ? "/api/tracks returned something unexpected" : "");
  if (s.data && typeof s.data.name === "string") { site = { ...s.data, ad: s.data.ad || { enabled: false, html: "", height: 340 } }; store.set("site", site); applySite(); }
  // Version 18.9.2: only cached peer data may gate the first display.
  // Warm local catalogue remains useful if the registry, D1 or a peer is slow.
  if(!background)paintBoot(90, 'Network peers');
  let remote=[];
  const localIds=new Set(tracks.map(item=>item.id));
  if(background){
    // Full peer synchronization occurs AFTER the player is usable.
    // The registry is fetched once per pass, and remote fetches are bounded.
    const [peers]=await Promise.all([
      readPeerRegistry(5000,force),readPeerSnapshots(5000,force)
    ]);
    remote=await loadPeers(localIds,peers);
    peerTrackLookup=new Map(remote.map(item=>[item.id,item]));
    await Promise.all([
      loadPeerReactionCounts(),
      loadPeerPlaylists(peers),
      loadPeerListeningCounts(peers,remote)
    ]);
  }else{
    window.__waspBoot?.status('Peer snapshots','Reading cached HIVE peers (max 1.8s)');
    const [peers]=await Promise.all([
      readPeerRegistry(1800),readPeerSnapshots(1800)
    ]);
    remote=cachedPeerTracks(peers,peerSnapshots);
    peerTrackLookup=new Map(remote.map(item=>[item.id,item]));
    await loadPeerPlaylists(peers,{cacheOnly:true});
    window.__waspBoot?.end('Peer snapshots','OK',peers.length+' peers · '+remote.length+' cached tracks');
  }
  if(!background){window.__waspV19Perf?.mark('index-start');window.__waspBoot?.status('Music index','Merging tracks and preparing player lookup');}
  if (remote.length) tracks = dedupeCatalogue(tracks.concat(remote));
  else tracks = dedupeCatalogue(tracks);
  byId = Object.fromEntries(tracks.map((x) => [x.id, x]));
  for(const [id,group] of routeCatalogue)if(!byId[id])byId[id]=group.find(t=>t.id===id);
  // Keep peer playlist tracks addressable even when catalogue deduplication hides them.
  for(const [key,t] of peerTrackLookup) if(!byId[key]) byId[key]=t;
  // A public playlist can contain a song borrowed from a third RiffVault instance.
  // The publishing server includes its real origin and track ID in track_sources.
  for (const pl of [...playlists,...userPublicPlaylists,...peerPlaylists]) {
    for (const [ref, src] of Object.entries(pl.track_sources || {})) {
      if (!src || !src.origin || !src.remote_id) continue;
      let source;
      try { source=new URL(src.origin); } catch { continue; }
      if (!['https:','http:'].includes(source.protocol)) continue;
      const t={...src,id:ref,origin:source.origin,remote_id:src.remote_id,
        artists:[src.artist||'Unknown Artist'],title:src.title||'Unknown song',
        album:src.album||'',duration:Number(src.duration)||0,
        cover_url:src.cover_url||''};
      if (!byId[ref]) byId[ref]=t;
      peerTrackLookup.set(ref,byId[ref]);
    }
  }

  if(!background)window.__waspBoot?.status('User peer tracks','GET /api/user/peer-tracks (optional)');
  try {
    const r=await fetch("/api/user/peer-tracks",{signal:AbortSignal.timeout(5500)});
    if(r.ok)for(const t of await r.json())if(!byId[t.id])byId[t.id]={...t,remote_id:t.remote_id,origin:t.origin,artists:[t.artist],cover_url:t.cover_url};
    if(!background)window.__waspBoot?.end('User peer tracks',r.ok?'OK':'WARN','HTTP '+r.status);
  } catch(e) {if(!background)window.__waspBoot?.end('User peer tracks','WARN',e?.name==='TimeoutError'?'Timed out after 5.5s':'Optional peer track list unavailable');}
  applyDelists();
  invalidateArtistIndex();reactableAlbumCache=null;
  restorePlaybackQueue(); // leaves the current playing queue intact
  if(!background){
    window.__waspV19Perf?.mark('index-ready');
    window.__waspBoot?.end('Music index','OK',tracks.length.toLocaleString()+' playable entries indexed');
    window.__waspV19Perf?.mark('render-start');
    window.__waspBoot?.status('Rendering player','Building the initial page and its navigation');
    initialCatalogueFinished=true;
    paintBoot(100, "Songs, artists and playlists");
  }
  render(); // only current browse content is replaced, never #audio or player controls
  if(!artistMergeFetched)void refreshArtistMergeMap();
  if(!background)peerSeed=null;
  if(eligible()&&!background&&policy&&verifiedRevision&&epoch===accountEpoch&&policy===JSON.stringify(localDelists)){
    peerSeed={tracks:t.data,count:localCount,playlists:p.data,policy,revision:verifiedRevision,epoch,at:seedTime};
  }
  if(!background){window.__waspV19Perf?.mark('render-ready');window.__waspV19Perf?.ready();window.__waspBoot?.end('Rendering player','OK','View rendered');window.__waspBoot?.end('Initial catalogue','OK','Initial requests completed');window.__waspBoot?.ready();hideBoot();schedulePostBootPeerRefresh();}
  return true;
  } catch (e) {
    if(!background){
      loadError = (e && e.message) || String(e);
      console.error('WASP initial catalogue unavailable:',loadError);
      const el = $("#list");
      if (el) el.innerHTML = errorBox("The initial library could not be loaded.", loadError);
      window.__waspBoot?.error('Initial catalogue',loadError);
      const state=document.getElementById('bootWhat');if(state)state.textContent='The library is not ready. Copy the diagnostic report or retry.';
      // Keep the trace visible. Do not show an unfinished browse page.
    } else console.warn('WASP background catalogue refresh failed:',(e&&e.message)||String(e));
    return false;
  } finally {loadingCatalogue=false;if(showRecentSpinner)setRecentRefreshBusy(false);}
}
async function refreshRecentlyAdded(){
  if(loadingCatalogue)return;
  const ok=await load({background:true,force:true});
  if(!ok)popup('Refresh unavailable','Could not load newly added songs. Your current music session is unchanged.');
}
// Check a cheap one-row revision instead of continuously downloading tracks.
// When a change is published, the next re-fetch uses a revision-keyed edge cache.
async function pollCatalogueChanges() {
  // The fast Home never silently downloads /api/tracks on a timer.
  // Delist refresh independently enforces current playback restrictions.
  if(bootPending||!initialCatalogueFinished||fastHomeActive || document.hidden || loadingCatalogue)return;
  if(Date.now()-lastCatalogueCheck<20000)return;
  lastCatalogueCheck=Date.now();
  let updated=false;
  if(!hardened()||Date.now()-lastPolicyTime>15000)await refreshDelists();
  try {const r=await fetch("/api/catalog-version",{cache:"no-store"});if(r.ok){
    const value=(await r.json()).revision||"0";
    if(catalogueRevision && value!==catalogueRevision)updated=true;
  }}catch{}
  try {
    const peers=arr(await (await fetch("/api/network/peers",{cache:"no-store"})).json());
    for(const peer of peers){
      if(!pollablePeer(peer))continue;
      const origin=peer.url?.replace(/\/$/,"");if(!origin)continue;
      const response=await fetch((peer.relay_base||origin)+"/api/catalog-version",{cache:"no-store",signal:AbortSignal.timeout(6000)});
      if(!response.ok)continue;
      const revision=(await response.json()).revision||"0";
      if(peerRevisionSnapshot.has(origin)&&peerRevisionSnapshot.get(origin)!==revision)updated=true;
      peerRevisionSnapshot.set(origin,revision);
    }
  }catch{}
  if(updated)await load({background:true});
}
setInterval(pollCatalogueChanges,30000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)pollCatalogueChanges();});
// An admin sync in another tab should refresh the open music view immediately.
window.addEventListener("storage",event=>{if(event.key==="wasp_peer_sync"){
  if(bootPending||fastHomeActive)return; // peer federation backfill is deferred until full browsing
  lastCatalogueCheck=0;void load({background:true});
}});
window.addEventListener("hashchange",()=>{pollCatalogueChanges();});
const errorBox = (text, detail) => `<div class="empty"><p>${esc(text)}</p>${detail ? `<details style="margin:12px 0"><summary style="justify-content:center;font-size:14px">Details</summary><p class="muted" style="word-break:break-word">${esc(detail)}</p></details>` : ""}<button class="btn" type="button" data-act="retry">Try again</button></div>`;

// ---------- routing ----------
const SUBS = { songs: "Songs", artists: "Artists", albums: "Albums", playlists: "Playlists" };
const SUBMAPS = {
  top: { items: { ranked: "Most listened", telemetry: "Telemetry" }, def: "ranked" },
  recent: { items: SUBS, def: "songs" },
  hearts: { items: { songs: "Songs", albums: "Albums", artists: "Artists", playlists: "Playlists" }, def: "songs" },
  stars: { items: { songs: "Songs", albums: "Albums", artists: "Artists", playlists: "Playlists" }, def: "songs" },
  likes: { items: { songs: "Songs", artists: "Artists", playlists: "Playlists" }, def: "songs" },
  dislikes: { items: { songs: "Songs", artists: "Artists", playlists: "Playlists" }, def: "songs" },
  playlists: { items: { server: "Server playlists", peer: "Peer playlists", users: "Users playlists" }, def: "server" },
  request: { items: { queue: "Active queue", previous: "Previous requests", new: "Make a request" }, def: "queue" },
};
const LIMIT = { top: 100, hearts: 50, stars: 50, likes: 20, dislikes: 20 };
const RX = ["hearts", "stars"];
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const enc = encodeURIComponent;
const dict = () => Object.create(null);
function parse() {
  const raw = location.hash.slice(1) || "home", i = raw.indexOf("/");
  return { a: i < 0 ? raw : raw.slice(0, i), arg: i < 0 ? "" : raw.slice(i + 1) };
}
// Public member discovery stays available to guests; owner/account routes do not.
function isGuestPublicProfileRoute(route){
  if(route.a!=='profile')return false;
  const section=dec(route.arg||'');
  return section==='discover'||/^[0-9a-f-]{36}$/i.test(section);
}
function requiresAccountSession(route){
  return route.a==='user'||route.a==='userplaylist'||(route.a==='profile'&&!isGuestPublicProfileRoute(route));
}
// Left menu is only the main sections. Sub tabs live in the sticky bar under search.
function updatePublishNoticeBadges(){
  const visible=!!(currentAccount?.authenticated&&currentAccount?.role==='user'&&currentAccount.publish_notice);
  const nav=document.querySelector('#nav a[href="#profile"]');
  if(nav){
    // Anchor the expanded notification to Account settings, not the sidebar.
    nav.classList.toggle('nav-has-notices', visible);
    nav.querySelectorAll('.nav-notice-dot').forEach(n=>n.remove());
    if(visible){
      const dot=document.createElement('span');dot.className='nav-notice-dot notice-expanded';dot.setAttribute('aria-label','Publishing permission approved');nav.appendChild(dot);
      const frame=nav.querySelector('.nav-icon-frame');if(frame){const compact=dot.cloneNode(true);compact.className='nav-notice-dot notice-compact';frame.appendChild(compact);}
    }
  }
  document.querySelectorAll('#accountSettingsLayout [data-settings-tab="connections"]').forEach(publish=>{
    publish.querySelectorAll('.publish-subtab-dot').forEach(el=>el.remove());
    if(visible){const d=document.createElement('span');d.className='publish-subtab-dot';d.setAttribute('aria-label','Publishing permission approved');publish.appendChild(d);}
  });
}
let lastNavMarkup = null;
function renderNav(tab) {
  const entries=mobileNavMedia.matches?[['home','Home'],...Object.entries(TABS)]:Object.entries(TABS);
  // Guests can view public profiles from playlist owners / Find Users without
  // being shown a personal Profile entry in the desktop or mobile sidebar.
  const markup = entries.filter(([k]) => !['user','profile'].includes(k) || currentAccount?.authenticated).map(([k, v]) =>
    `<a class="nav-item" href="#${k}" aria-label="${esc(v)}" data-label="${esc(v)}"${(k === tab || (k === "home" && tab === "")) ? ' aria-current="page"' : ""}><span class="nav-icon-frame" aria-hidden="true"><img class="nav-icon${["hearts","stars"].includes(k) ? " nav-icon-color" : ""}" data-wasp-icon="${k}" decoding="async" src="${NAV_ICONS[k]}" alt=""></span><span class="nav-label">${esc(v)}</span></a>`).join("");
  if(markup!==lastNavMarkup){
    hideSidebarTooltip();
    $("#nav").innerHTML=markup;
    lastNavMarkup=markup;
  }
  updatePublishNoticeBadges();
}
function renderSub(tab, sub) {
  const bar = $("#subbar");
  const sm = SUBMAPS[tab];
  if (!bar) return;
  if (!sm) { bar.hidden = true; bar.innerHTML = ""; return; }
  bar.hidden = false;
  bar.setAttribute("aria-label", TABS[tab] || "Sections");
  bar.innerHTML = Object.entries(sm.items).map(([s, sv]) =>
    `<a href="#${tab}${s === sm.def ? "" : "/" + s}"${s === sub ? ' aria-current="page"' : ""}>${sv}</a>`).join("")+
    (tab==='recent'&&parse().a==='recent'?`<button type="button" class="recent-catalogue-refresh" data-refresh-recent
      aria-label="Check for newly added songs" title="Check for newly added songs"
      ${recentRefreshBusy?'disabled aria-busy="true"':''}><img src="/nav-icons/refresh.png" alt="" aria-hidden="true"></button>`:'');
}
const match = (t) => getSearchIndex().matchesTrack(t,query);
const latest = (l) => Math.max(0, ...l.map((t) => t.created_at));
// The number from the song's own track tag, even when only one song of the album is here. Without any tags, the position.
const numLabel = (t, i, l) => t.track_no || (l.some((x) => x.track_no) ? "–" : i + 1);
const byTrack = (x, y) => (x.track_no || 999) - (y.track_no || 999) || x.title.localeCompare(y.title);

// v17.0.2: exact location indicators, including hidden duplicate sources.
// A primary peer remains remote storage even if its copy is preferred for playback.
const sourceGlyphs={
  server:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><circle cx="7" cy="6.5" r=".8" fill="currentColor"/><circle cx="7" cy="17.5" r=".8" fill="currentColor"/></svg>',
  cloud:'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 17H7a4.5 4.5 0 0 1-.7-8.95 6.2 6.2 0 0 1 11.7 1.1A4 4 0 0 1 20 17Z"/></svg>'
};
function sourcesForTrack(t){
  const alternatives=Array.isArray(t?.alternates)?t.alternates:[];
  const origins=[t?.origin||'',...alternatives.map(a=>a.origin||'')];
  return {local:origins.includes(''),peer:origins.some(Boolean)};
}
function sourceIcons(source){
  const parts=[];
  if(source.local)parts.push(`<span class="source-location local" title="Stored on this WASP server" aria-label="Local server">${sourceGlyphs.server}</span>`);
  if(source.peer)parts.push(`<span class="source-location peer" title="Available from another WASP peer" aria-label="Peer server">${sourceGlyphs.cloud}</span>`);
  return parts.length?`<span class="source-icons" role="group" aria-label="${source.local&&source.peer?'Local and peer sources':source.local?'Local source':'Peer source'}">${parts.join('')}</span>`:'';
}
function artistSources(name){
  return getArtistIndex().sources.get(artistIdentity(name)) || {local:false,peer:false};
}
const sourceTitle=(text,src)=>`${sourceIcons(src)}${esc(text)}`;

function artistLinks(t){
  return [...new Set(mergedArtistsOf(t).map(name=>displayArtistName(name,t)))].map(name=>`<span class="artist-inline-link" role="link" tabindex="0" data-artist-link="${esc(name)}" title="View ${esc(name)}">${esc(name)}</span>`).join('<span class="artist-separator" aria-hidden="true">, </span>');
}
function row(t, num, extra = "", cover = false) {
  // Metadata is shown only when verified/available; never infer a release year.
  const year=trackYear(t),tags=trackGenres(t);
  return `<div class="track-row-wrap"><button draggable="true" class="row track-detail-row${t.delisted?' delisted-track':''}" data-id="${esc(t.id)}" aria-disabled="${!!t.delisted}" title="${t.delisted?'Delisted on this WASP server':''}"><span class="n">${cover ? art(albumArt(t), albumName(t) || t.title) : num}</span>
    <span class="t">${sourceTitle(t.title,sourcesForTrack(t))}${t.delisted?'<span class="delisted-label">Unavailable</span>':''}<small class="compact-artist">${artistLinks(t)}</small></span>
    <span class="al muted" title="Album">${esc(extra || albumName(t) || "Single")}</span>
    <span class="row-artists muted" title="Artists">${artistLinks(t)}</span>
    <span class="row-year muted" title="Release year">${year||'—'}</span>
    <span class="row-genre muted" title="Genre">${esc(tags.join(', ') || '—')}</span>
    <span class="row-duration muted" title="Duration">${fmt(t.duration)}</span></button><button type="button" class="track-row-add" data-add-track="${esc(t.id)}" title="Add ${esc(t.title)} to playlist" aria-label="Add ${esc(t.title)} to playlist">＋</button></div>`;
}
function rowHeading(){return `<div class="track-column-head" aria-hidden="true"><span>#</span><span>Title</span><span>Album</span><span>Artists</span><span>Year</span><span>Genre</span><span>Duration</span></div>`;}
const songTiles = (l, extra) => `<div class="grid s">${l.map((t) =>
  `<button draggable="true" class="tile sq song${t.delisted?' delisted-track':''}" data-id="${esc(t.id)}" aria-disabled="${!!t.delisted}">${art(albumArt(t), albumName(t) || t.title)}<b>${sourceTitle(t.title,sourcesForTrack(t))}${t.delisted?' · Unavailable':''}</b><span class="muted">${esc(canonicalArtistLine(t))}</span>${extra ? `<span class="muted">${esc(extra(t))}</span>` : ""}</button>`).join("")}</div>`;
const empty = (msg) => `<div class="empty">${msg}</div>`;
let entity = { artist: {}, album: {}, playlist: {} };
let ratedPlaylistCache = []; // Locally voted peer playlists remain listed when a peer is offline.
const ownedPlaylistIndex = new Map(); // Private playlist data is only available to the owner.
const ecount = (type, key) => (entity[type] && has(entity[type], key) ? entity[type][key] : { hearts: 0, likes: 0, dislikes: 0 });
// v18.0.7: five-star votes are separate from existing heart and legacy reactions.
// Fetch only on-screen ratings and never request a complete voter ledger.
const starCache=new Map(),starKey=(type,key)=>type+'\x1f'+key;
function starsMarkup(type,key){
  const state=starCache.get(starKey(type,key))||{mine:0,average:0,votes:0};
  const mine=Math.max(0,Math.min(5,Number(state.mine)||0));
  return `<span class="rating-stars" data-star-type="${esc(type)}" data-star-key="${esc(key)}" role="group" aria-label="Rate ${type} from one to five stars">${Array.from({length:5},(_,i)=>`<button type="button" class="rate-star${i<mine?' filled':''}" data-star-value="${i+1}" aria-pressed="${i+1===mine}" aria-label="Rate ${i+1} of 5 stars" title="${i+1} of 5 stars">${i<mine?'★':'☆'}</button>`).join('')}<small class="rating-avg" title="Average rating across voters">${state.votes?Number(state.average).toFixed(1)+' ('+state.votes+')':''}</small></span>`;
}
let starsTimer=0,starsBusy=false;
function scheduleStarRefresh(){clearTimeout(starsTimer);starsTimer=setTimeout(refreshVisibleStars,250);}
async function refreshVisibleStars(){if(starsBusy)return;const nodes=[...document.querySelectorAll('.rating-stars')].slice(0,115);const entries=[...new Map(nodes.map(el=>[starKey(el.dataset.starType,el.dataset.starKey),{type:el.dataset.starType,key:el.dataset.starKey}])).values()];
 if(!entries.length)return;const owner=accountEpoch;starsBusy=true;
 try{const res=await fetch('/api/stars/batch',{method:'POST',headers:{'content-type':'application/json','X-Visitor':vid},body:JSON.stringify({targets:entries}),cache:'no-store'});if(!res.ok)return;
 const data=await res.json();if(owner!==accountEpoch)return;const keys=new Map((data.items||[]).map(x=>[starKey(x.type,x.key),x]));
 for(const target of entries)starCache.set(starKey(target.type,target.key),keys.get(starKey(target.type,target.key))||{votes:0,average:0,mine:0});
 for(const el of nodes){const state=starCache.get(starKey(el.dataset.starType,el.dataset.starKey))||{};const mine=Number(state.mine)||0;
  el.querySelectorAll('[data-star-value]').forEach(button=>{const n=Number(button.dataset.starValue);button.classList.toggle('filled',n<=mine);if(button.textContent!==(n<=mine?'★':'☆'))button.textContent=n<=mine?'★':'☆';button.setAttribute('aria-pressed',String(n===mine));});
  const avg=el.querySelector('.rating-avg');if(avg){const next=state.votes?Number(state.average).toFixed(1)+' ('+state.votes+')':'';if(avg.textContent!==next)avg.textContent=next;}
 }
 }catch{}finally{starsBusy=false;if(owner!==accountEpoch)scheduleStarRefresh();}
}
async function setStarVote(button){const host=button.closest('.rating-stars'),type=host?.dataset.starType,key=host?.dataset.starKey;
 if(!type||!key)return;const owner=accountEpoch;const score=Number(button.dataset.starValue),prev=starCache.get(starKey(type,key))||{};
 const stars=Number(prev.mine)===score?0:score;
 const item={type,key,stars};
 if(type==='track'){
   const t=tracks.find(t=>String(t.id)===key)||peerTrackLookup.get(key)||byId[key];if(t?.origin){item.origin=registeredPeerOrigin(t.origin);item.remote_id=t.remote_id||String(t.id).split('|').at(-1);item.key=item.origin+'|'+item.remote_id;}
 }else if(type==='artist'){const t=tracks.find(t=>t.origin&&artistsOf(t).includes(key));if(t)item.origin=registeredPeerOrigin(t.origin);
 }else if(type==='playlist'){const p=lookupReactedPlaylist(key);if(p?.origin)item.origin=registeredPeerOrigin(p.origin);}
 else if(type==='album'){const group=findReactableAlbum(key);if(group&&!group.tracks.some(t=>!t.origin)){const peer=group.tracks.find(t=>t.origin);if(peer)item.origin=registeredPeerOrigin(peer.origin);}}
 button.disabled=true;
 try{const res=await fetch('/api/stars',{method:'POST',headers:{'content-type':'application/json','X-Visitor':vid},body:JSON.stringify(item)});const saved=await res.json();if(owner!==accountEpoch)return;if(!res.ok)throw Error(saved.error||'Rating was not saved');starCache.set(starKey(type,key),saved);starRankingCache.delete(type+':most');starRankingCache.delete(type+':least');scheduleStarRefresh();if(parse().a==='stars')void refreshStarRankings(document.querySelector('#list'),parse().arg.split('/')[0]||'songs');
 }catch(e){popup('Rating not saved',e.message||'Please retry.');}finally{button.disabled=false;}
}
document.addEventListener('click',e=>{const star=e.target.closest('[data-star-value]');if(!star)return;e.preventDefault();e.stopPropagation();void setStarVote(star);},true);
const starObserver=new MutationObserver(()=>scheduleStarRefresh());
starObserver.observe(document.querySelector('#list'),{childList:true,subtree:true});
function reactCircles(type, key) {
  const c = ecount(type, key), m = mine[type[0] + ":" + key] || {};
  const one = ([k, icon, label, cnt]) => `<span class="rc"><button type="button" class="circ tip${m[k] ? " on" : ""}" data-ent="${type}" data-key="${esc(key)}" data-r="${k}" data-tip="${m[k] ? "Remove " + label.toLowerCase() : label}" aria-label="${label}" aria-pressed="${!!m[k]}"><svg><use href="#${icon}"/></svg></button><small>${c[cnt] || 0}</small></span>`;
  return `<span class="rcircles" role="group" aria-label="Heart and rate this ${type}" data-type="${type}" data-key="${esc(key)}">${one(["heart","i-heart","Heart","hearts"])}${starsMarkup(type,key)}</span>`;
}
async function reactEntity(type, key, kind) {
  const mk = type[0] + ":" + key, m = (mine[mk] ?? (mine[mk]={})), on = !m[kind];
  const previousMine={...m},previousCounts={...ecount(type,key)};
  if (!has(entity[type], key)) entity[type][key] = { hearts: 0, likes: 0, dislikes: 0 };
  const c = entity[type][key], f = { heart: "hearts", like: "likes", dislike: "dislikes" };
  m[kind] = on; c[f[kind]] = Math.max(0, c[f[kind]] + (on ? 1 : -1));
  const other = kind === "like" ? "dislike" : kind === "dislike" ? "like" : null;
  if (on && other && m[other]) { m[other] = false; c[f[other]] = Math.max(0, c[f[other]] - 1); }
  store.set("mine", mine);
  const repaint = () => { const el = [...document.querySelectorAll("#list .rcircles")].find((x) => x.dataset.type === type && x.dataset.key === key); if (el) { const p = type === 'playlist' ? lookupReactedPlaylist(key) : null; el.outerHTML = el.classList.contains('playlist-ratings') && p ? playlistReactControls(p) : reactCircles(type, key); const b = [...document.querySelectorAll("#list [data-ent]")].find((x) => x.dataset.ent === type && x.dataset.key === key && x.dataset.r === kind); if (b) b.focus(); } };
  repaint();
  try {
    const playlist=type==='playlist' ? lookupReactedPlaylist(key) : null;
    const remoteArtist=type==='artist' ? tracks.find(t=>t.origin&&artistsOf(t).some(n=>n.toLowerCase()===key.toLowerCase())) : null;
    const remoteAlbum=type==='album' ? findReactableAlbum(key)?.tracks.find(t=>t.origin) : null;
    const localAlbum=type==='album' ? findReactableAlbum(key)?.tracks.some(t=>!t.origin) : false;
    const extra=playlist ? {origin:registeredPeerOrigin(playlist.origin||''),name:playlist.name,
      cover_url:playlist.cover_url||'',playlist_kind:playlist.kind||'server',username:playlist.username||'',
      track_count:arr(playlist.tracks).length} : remoteArtist ? {origin:registeredPeerOrigin(remoteArtist.origin)} : remoteAlbum&&!localAlbum?{origin:registeredPeerOrigin(remoteAlbum.origin)}:{};
    const r = await fetch("/api/react-entity", { method: "POST", headers: { "content-type": "application/json", "X-Visitor": vid }, body: JSON.stringify({ type, key, kind, on, ...extra }) });
    if (!r.ok) { const j=await r.json().catch(()=>({}));throw Error(j.error||'Could not save reaction.'); }
    Object.assign(c, await r.json()); repaint();
  } catch (e) {
    // A failed vote must not remain in the UI or localStorage as a phantom vote.
    Object.assign(m, previousMine);Object.assign(c, previousCounts);store.set('mine',mine);repaint();
    popup('Reaction not saved',e.message||'Please try again.');
  }
}
const actions = (radio, ent) => `<div class="form" style="margin:12px 0"><button class="btn" data-act="play">Play</button><button class="btn ghost" data-act="shuf">Shuffle</button>${radio ? `<button class="btn ghost" data-act="radio" title="Songs from the same genre, to discover more music"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-radio"/></svg>Radio</button>` : ""}${ent ? reactCircles(ent.type, ent.key) : ""}</div>`;
const noView = () => { view = { ids: [], label: "", pl: null }; };

async function paintSpotifyImportStatus(playlistId){
  const place=$('#spotifyImportStatus');if(!place)return;
  try{
    const r=await fetch('/api/user/spotify-imports',{cache:'no-store'});
    if(!r.ok)return;
    const imp=arr(await r.json()).find(x=>x.playlist_id===playlistId);
    if(!imp||(imp.state==='complete'&&!imp.completed_partial)){place.textContent='';return;}
    const knownComplete=imp.state==='complete';
    place.innerHTML=`<section class="spotify-import-status" aria-label="Spotify recreation progress">
      <b>${knownComplete?'Playlist finalized · remaining songs':'Recreating your Spotify playlist'}</b>
      <p class="muted">${imp.matched} of ${Math.max(imp.total,imp.source_total||0)}${imp.partial&&!imp.source_total?'+':''} songs found · <span class="spotify-local">${imp.local} local</span> · <span class="spotify-peer">${imp.peer} on peers</span> · ${imp.missing} known missing${imp.source_total>imp.total?` · ${imp.source_total-imp.total} titles not retrieved`:''}.</p>
      ${imp.partial?`<p class="muted">${imp.user_supplied_count?`${imp.total} known titles (${imp.user_supplied_count} supplied by you).`:`Spotify returned ${imp.total} songs${imp.source_total?` of ${imp.source_total} reported`:""}.`} Full Spotify list is not verified.</p>`:''}
      <div class="spotify-import-progress"><progress max="${Math.max(1,imp.total,imp.source_total||0)}" value="${imp.matched}"></progress></div>
      <div class="spotify-import-actions"><button class="btn ghost" type="button" data-spotify-import="refresh">Refresh matches</button>
        ${knownComplete?'':`<button class="btn" type="button" data-spotify-import="complete">${imp.missing||imp.partial?'Mark as done ANYWAYS':'Mark as done'}</button>`}</div>
      ${imp.missing||imp.partial?'<p class="muted">You can add the remaining missing songs later.</p>':''}
      ${imp.partial?'<details class="spotify-supplement"><summary>Add remaining song list manually</summary><p class="muted">Paste one song per line: title, a tab, then artist. You can copy two columns from a spreadsheet.</p><textarea rows="5" maxlength="500000" aria-label="Track list" data-track-list></textarea><button class="btn ghost" type="button" data-supplement>Add titles and match</button></details>':''}
      ${imp.missing?'<details class="spotify-missing-list"><summary>Show songs not found in HIVE</summary><div data-missing-list class="muted">Loading…</div></details>':''}
      <p class="muted" id="spotifyImportStatusMsg" role="status"></p>
    </section>`;
    const details=place.querySelector('.spotify-missing-list');if(details)details.addEventListener('toggle',async()=>{
      if(!details.open||details.dataset.loaded)return;const target=details.querySelector('[data-missing-list]');
      try{const r=await fetch(`/api/user/spotify-imports/${enc(imp.id)}/missing`);if(!r.ok)throw Error('Unable to read missing songs');const j=await r.json();
        target.innerHTML=arr(j.songs).map(t=>`<div class="spotify-missing-item"><div class="spotify-missing-row"><span>${esc(t.t)} <small class="muted">· ${esc(t.a)}</small></span><button type="button" class="btn ghost" data-missing-action="potential" data-index="${Number(t.request_index)}">Potential matches</button><button type="button" class="btn ghost" data-missing-action="search" data-title="${esc(t.t)}" data-artist="${esc(t.a)}">Search song</button><button type="button" class="btn ghost" data-missing-action="request" data-title="${esc(t.t)}" data-artist="${esc(t.a)}">Request</button></div><div class="spotify-potential-panel" data-potential-panel hidden></div></div>`).join('')||'No known missing songs.';details.dataset.loaded='1';
        target.onclick=async e=>{const b=e.target.closest('[data-missing-action]');if(!b)return;const title=b.dataset.title,artist=b.dataset.artist;
          if(b.dataset.missingAction==='potential'){
            const item=b.closest('.spotify-missing-item'),panel=item?.querySelector('[data-potential-panel]'),index=Number(b.dataset.index);
            if(!panel||!Number.isSafeInteger(index))return;
            if(!panel.hidden){panel.hidden=true;b.setAttribute('aria-expanded','false');return;}
            panel.hidden=false;b.setAttribute('aria-expanded','true');
            const inputValue=item.querySelector('.spotify-missing-row span')?.firstChild?.textContent?.trim()||'';
            panel.innerHTML=`<div class="spotify-potential-heading"><label>Find a recording in local music or connected peers<input data-potential-query type="search" maxlength="100" value="${esc(inputValue)}" placeholder="Search title, artist or album"></label><button class="btn ghost" type="button" data-potential-search>Find matches</button></div><div data-potential-results class="muted" role="status">Searching catalogue…</div>`;
            const results=panel.querySelector('[data-potential-results]'),query=panel.querySelector('[data-potential-query]');
            const suggest=async()=>{
              const btn=panel.querySelector('[data-potential-search]');btn.disabled=true;results.textContent='Searching existing local and peer catalogue…';
              try{const res=await fetch(`/api/user/spotify-imports/${enc(imp.id)}/candidates`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({index,query:query.value.trim()})});
                const j=await res.json();if(!res.ok)throw Error(j.error||'Unable to find matches');
                results.innerHTML=arr(j.candidates).length?`<p class="muted">Review title, artist and version before selecting. Local songs appear first when scores are equal.</p>`+arr(j.candidates).map(c=>`<div class="spotify-potential-result"><span><b>${esc(c.title)}</b><small>${esc(c.artist)}${c.album?` · ${esc(c.album)}`:''} · ${c.peer?'Peer':'Local'} · Match score ${Number(c.score)||0}/100</small></span><button type="button" class="btn ghost" data-potential-choose data-origin="${esc(c.origin)}" data-id="${esc(c.id)}">Use this song</button></div>`).join(''):'No candidates found. Try a different title or artist, or request the song.';
              }catch(e){results.textContent=e.message||'Search failed';}finally{btn.disabled=false;}
            };
            panel.querySelector('[data-potential-search]').onclick=suggest;
            query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();void suggest();}};
            results.onclick=async e=>{const chosen=e.target.closest('[data-potential-choose]');if(!chosen)return;chosen.disabled=true;
              try{const res=await fetch(`/api/user/spotify-imports/${enc(imp.id)}/choose`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({index,id:chosen.dataset.id,origin:chosen.dataset.origin})});const j=await res.json();if(!res.ok)throw Error(j.error||'Unable to use this recording');
                popup('Song matched',`${j.chosen.title} · ${j.chosen.artist} (${j.chosen.peer?'peer':'local'}).`);await load();render();
              }catch(e){popup('Match not saved',e.message||'Please try again.');chosen.disabled=false;}
            };
            await suggest();return;
          }
          b.disabled=true;try{if(b.dataset.missingAction==='request'){const res=await fetch(`/api/user/spotify-imports/${enc(imp.id)}/request`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title,artist})});const j=await res.json();if(!res.ok)throw Error(j.error||'Request failed');popup(j.in_library?'Song found':j.requested?'Request added':'Already requested',j.in_library?'Refresh matches to add the song.':j.requested?'Added to the request queue.':'This song is already in the queue.');return;}let offset=0,checked=0,reachable=0,match=false;do{const res=await fetch(`/api/user/spotify-imports/${enc(imp.id)}/search`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({title,artist,offset})});const j=await res.json();if(!res.ok)throw Error(j.error||'Search failed');match=!!j.found;checked+=Number(j.refreshed||0);reachable+=Number(j.reachable||0);offset=j.nextOffset;b.textContent=`Searching ${checked}/${j.totalPeers||0}…`;}while(offset!=null&&checked<100&&b.isConnected);if(b.isConnected)popup(match?'Song found':'Search complete',`${match?'A matching song is in the catalogue. Refresh matches to add it.':'No matching song found. You can request it.'} Checked ${checked} connected peer(s); ${reachable} answered. Matches are catalogue-based.`);}catch(e){popup('Unable to complete action',e.message);}finally{b.disabled=false;b.textContent=b.dataset.missingAction==='search'?'Search song':'Request';}};
      }catch(e){target.textContent=e.message;}
    });
    const supplement=place.querySelector('[data-supplement]');if(supplement)supplement.onclick=async()=>{
      supplement.disabled=true;const message=place.querySelector('#spotifyImportStatusMsg');message.textContent='Matching supplied titles…';
      try{const r=await fetch(`/api/user/spotify-imports/${enc(imp.id)}/supplement`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:place.querySelector('[data-track-list]').value})});const j=await r.json();if(!r.ok)throw Error(j.error||'Unable to add song list');await load();render();}catch(e){message.textContent=e.message;supplement.disabled=false;}
    };
    place.querySelectorAll('button[data-spotify-import]').forEach(button=>button.onclick=async()=>{
      const action=button.dataset.spotifyImport;const partial=!!(imp.missing||imp.partial);if(action==='complete'&&partial&&!confirm('Mark as done ANYWAYS? You can add the remaining missing songs later.'))return;place.querySelectorAll('button').forEach(b=>b.disabled=true);
      const message=$('#spotifyImportStatusMsg');message.textContent=action==='refresh'?'Checking peer catalogues…':'Finishing…';
      try{
        const response=await fetch(`/api/user/spotify-imports/${enc(imp.id)}/${action}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({confirm_partial:action==='complete'&&partial})});
        const j=await response.json();if(!response.ok)throw Error(j.error||'Unable to update playlist');
        if(action==='complete'){message.textContent=j.promoted?'Published as a server playlist.':'Playlist completed. It remains private unless you publish it.';await load();if(j.promoted){location.hash='#playlist/'+enc(j.server_playlist_id);}render();}
        else {await load();render();}
      }catch(error){message.textContent=error.message;place.querySelectorAll('button').forEach(b=>b.disabled=false);}
    });
  }catch{}
}

let lastBrowseHash = location.hash && !/^#settings(?:\/|$)/.test(location.hash) ? location.hash : "#home";
function render() {
  // The full-screen boot trace owns initial loading. Do not reveal a
  // partially populated page beneath it when profile/auth state changes.
  if(bootPending)return;
  if(loadingCatalogue && !initialCatalogueFinished)return;
  // Legacy thumbs-up and thumbs-down bookmarks now show star-vote rankings.
  if(["likes","dislikes"].includes(parse().a)){location.hash="#stars";return;}
  // Old #settings bookmarks are routed to the in-page profile without a reload.
  if(parse().a === 'settings'){
    const section=settingsTab(parse().arg||'bio');
    history.replaceState(history.state,'',location.pathname+location.search+'#profile'+(section==='bio'?'':'/'+section));
  }
  if(requiresAccountSession(parse())){
    // Avoid treating the initial unknown session as logged out. The first
    // /api/me response will finish the route check, without reloading audio.
    if(!accountStateReady){
      renderNav('');renderSub('',null);noView();
      $('#list').innerHTML='<p class="muted">Checking account session…</p>';
      return;
    }
    if(!currentAccount?.authenticated){
      if(location.hash!=='#home')location.hash='#home';
      return;
    }
  }
  // The profile workspace loads its own account, directory and social data.
  // Enter it only after the guest/session checks, without leaving Fast Home.
  if(fastHomeActive&&parse().a==='profile'){
    startup.add('profile','bounded-workspace');
    renderPage();
    return;
  }
  if(fastHomeActive && parse().a!=='home'){
    if(radioEnabled&&parse().a==='radio'&&!fastLegacyRequested){
      startup.add('radio','bounded-builder');
      renderPage();return;
    }
    if(collectionEnabled&&renderCollection(parse()))return;
    if(fastBrowseAllowed && renderProgressiveServerPlaylists(parse()))return;
    if(fastGroupsAllowed && renderProgressiveLocalGroups(parse()))return;
    if(fastDetailsAllowed && renderProgressiveDetails(parse()))return;
    if(!fastLegacyRequested)void enableFullLibrary(['artist','album','playlists','playlist','user','userplaylist','profile','recent','radio','hearts','stars'].includes(parse().a)?'route-'+parse().a:'navigation');
    return;
  }
  try { renderPage(); }
  catch (e) { console.error(e); $("#list").innerHTML = errorBox("This page couldn't be shown.", String((e && e.message) || e)); noView(); }
}
function renderPage() {
  releaseArtistGridObserver();
  releaseBrowseGridObserver();
  const { a, arg } = parse();
  const artistListSort=$('#artistListSort');
  if(artistListSort) artistListSort.hidden=a!=='artists';
  if (a === "profile") {
    renderNav("profile");renderSub("",null);noView();
    const raw=dec(arg),publicId=/^[0-9a-f-]{36}$/i.test(raw)?raw:'';
    const section=publicId?'discover':settingsTab(raw||'bio');
    void renderProfileWorkspace(section,publicId);
    return;
  }
  if (a === "user") {
    renderNav("user");renderSub("",null);
    const section=arg||"private";
    $("#subbar").hidden=false;
    $("#subbar").innerHTML=`<a href="#user/private" ${section==="private"?'aria-current="page"':""}>Private playlists</a><a href="#user/public" ${section==="public"?'aria-current="page"':""}>Public playlists</a>`;
    $("#list").innerHTML='<h1>My playlists</h1>'+
      (section==='private'?`<form id="spotifyImportForm" class="spotify-import-form" autocomplete="off">
        <h3>Recreate a Spotify or Deezer playlist</h3>
        <p class="muted">Paste a public Spotify or Deezer playlist link. WASP prioritizes playable songs stored locally, then checks your connected peers for songs unavailable locally. Missing songs are requested individually across the HIVE.</p>
        <label for="spotifyImportUrl">Spotify or Deezer playlist URL</label>
        <div class="spotify-import-controls"><input id="spotifyImportUrl" type="url" placeholder="https://www.deezer.com/playlist/... or a Spotify link" required maxlength="300"><button class="btn" type="submit">Import to My Playlists</button></div>
        <p id="spotifyImportMsg" class="muted" role="status" aria-live="polite"></p>
      </form>`:'')+'<div id="myLists">Loading…</div>';
    const importForm=$('#spotifyImportForm');
    if(importForm)importForm.onsubmit=async event=>{
      event.preventDefault();const btn=importForm.querySelector('button'),msg=$('#spotifyImportMsg');
      btn.disabled=true;msg.textContent='Reading playlist songs and checking your WASP peers…';
      try{
        const r=await fetch('/api/user/spotify-import',{method:'POST',headers:{'content-type':'application/json'},
          body:JSON.stringify({url:$('#spotifyImportUrl').value.trim()})});
        const j=await r.json();if(!r.ok)throw Error(j.error||'Import failed');
        msg.textContent=`${j.local} local, ${j.peer} from peers, ${j.missing} missing song requests.`;
        await load();location.hash='#userplaylist/'+enc(j.playlist_id);render();
      }catch(error){msg.textContent=error.message;}finally{btn.disabled=false;}
    };
    (async()=>{
      const place=$("#myLists");
      try {
        // Fetch independent reads concurrently; previously every step waited
        // for the previous DB round-trip before the playlist grid appeared.
        const [meResult,playlistResult,importResult]=await Promise.all([
          fetch('/api/me'),fetch('/api/user/playlists'),fetch('/api/user/spotify-imports')]);
        const me=await meResult.json();
        if(!me.authenticated){place.textContent='Sign in to view your playlists.';return;}
        if(!playlistResult.ok){place.textContent='Unable to load playlists.';return;}
        const pls=(await playlistResult.json()).filter(p=>!!p.is_public===(section==='public'));
        let imports=[];try{if(importResult.ok)imports=arr(await importResult.json());}catch{}
        const status=new Map(imports.map(item=>[item.playlist_id,item]));
        const covers=async()=>{
          if(!fastHomeActive||!collectionEnabled)return;
          const epoch=accountEpoch;
          const refs=pls.flatMap(p=>arr(p.tracks).slice(0,9)).filter(id=>typeof id==='string').slice(0,450);
          try{
            const result=await resolveSavedQueue(refs,undefined,()=>place.isConnected&&epoch===accountEpoch);
            await registerCollectionSources(result.items);
            if(!place.isConnected||epoch!==accountEpoch)return;
            saveCollectionRows(result.items);
          }catch{/* The editor link remains usable when artwork is missing. */}
        };
        if(!instantLibrary)await covers();
        const grid=pls.map(p=>{const current=status.get(p.id),extra=current?.state==='draft'?`<span class="spotify-import-pending">Recreating · ${current.matched}/${current.total}${current.partial?'+':''} · ${current.missing} missing</span>`:'';
          return `<div class="tile sq pltile"><div class="covwrap"><a class="covlink" href="#userplaylist/${enc(p.id)}" aria-label="Open ${esc(p.name)}">${ownedPlaylistCover(p)}</a>${instantLibrary&&fastHomeActive?`<span class="fabcell"><button type="button" class="fab" data-owned-play="${esc(p.id)}" aria-label="Play ${esc(p.name)}">▶</button></span>`:''}</div><a class="ttl" href="#userplaylist/${enc(p.id)}"><b>${esc(p.name)}</b><span class="muted">${plural((p.tracks||[]).length,"song")}</span>${extra}</a></div>`;
        }).join("");
        if(instantLibrary&&fastHomeActive){
          const owner=accountEpoch;
          void covers().then(()=>{
           if(place.isConnected&&owner===accountEpoch)place.querySelectorAll('.covlink').forEach((a,i)=>{if(pls[i])a.innerHTML=ownedPlaylistCover(pls[i]);});
          });
        }
        if(place.isConnected)place.innerHTML=grid?`<div class="grid s my-playlists-grid">${grid}</div>`:empty("No playlists yet. Use + in the player to create one.");
      } catch {if(place.isConnected)place.textContent='Unable to load playlists.';}
    })();return;
  }
  if(a==="userplaylist"){
    renderNav("user");renderSub("",null);const el=$("#list");el.innerHTML="Loading playlist…";
    (async()=>{const playlistId=dec(arg),owner=accountEpoch;
      const current=()=>owner===accountEpoch&&parse().a==='userplaylist'&&dec(parse().arg)===playlistId;
      const [r,rr]=await Promise.all([fetch('/api/user/playlists/'+enc(playlistId)),fetch('/api/user/peer-tracks?playlist_id='+enc(playlistId))]);
      if(!current())return;
      if(!r.ok){el.textContent=r.status===404?'Playlist not found.':'Sign in required.';return;}
      const p=await r.json();if(!current())return;ownedPlaylistIndex.set(p.id,p);
      const ids=(p.tracks||[]).map(ref=>typeof ref==='object'?(ref.ref||ref.track_id||ref.id):ref);
      let savedRefs=[];try{if(rr.ok)savedRefs=arr(await rr.json());}catch{}
      if(!current()||playlistId!==p.id)return;
      const savedMap=new Map(savedRefs.map(t=>[t.id,t]));for(const id of ids){const t=savedMap.get(id);if(!t)continue;
        const direct=peerTrackLookup.get(registeredPeerOrigin(t.origin)+'|'+t.remote_id)||peerTrackLookup.get(t.origin+'|'+t.remote_id);
        const cached={...t,id,artists:[t.artist],peer_offline:true};
        if(direct&&!direct.peer_offline)byId[id]={...direct,id};else byId[id]=cached;
      }
      view={ids:ids.filter(id=>byId[id]),label:p.name,pl:p};
      el.innerHTML=`<a class="back" href="#user/${p.is_public?'public':'private'}">← My playlists</a><div class="owned-playlist-header owned-playlist-public-layout">${playlistHero(p,ids,p.is_public?'Public user playlist':'Private playlist',{owned:true})}<div class="owned-playlist-utility-actions"><button type="button" class="btn ghost" id="playlistCog" aria-label="Edit playlist settings" title="Edit playlist">⚙ Settings</button><button type="button" class="btn ghost" id="playlistDuplicateScan">Find duplicates</button></div></div><div id="playlistDuplicatePanel" class="playlist-duplicate-panel" hidden></div><p role="alert" class="msg err" id="playlistDraftError"></p><div id="spotifyImportStatus"></div><div class="playlist-draft-toolbar" id="playlistDraftToolbar" hidden><button class="btn ghost" type="button" id="playlistUndo" title="Undo the last five removals">↶ Undo</button><button class="btn" type="button" id="playlistCommit">Save changes</button><span class="muted" id="playlistDraftCount"></span></div><div class="playlist-track-list playlist-consistent-table" id="ownedTrackList" aria-label="Playlist tracks"></div>`;
      el.querySelector('#playlistCog').onclick=()=>openEditPlaylist(p);
      void paintSpotifyImportStatus(p.id);
      initOwnedTrackEditor(el,p,ids);
    })();return;
  }
  if (a === "home") { renderNav(""); renderSub("", null);
    if(fastHomeActive)renderFastHome($("#list"));else landing($("#list"));
    markRows(); return; }
  const tab = a === "artist" || a === "similar" || a === "tag" ? "artists" : a === "playlist" ? "playlists" : a === "album" ? "recent" : has(TABS, a) ? a : "recent";
  const sm = SUBMAPS[tab];
  const head = arg.split("/")[0];
  const sub = !sm ? null : a === "album" ? "albums" : has(sm.items, head) ? head : sm.def;
  renderNav(tab);
  renderSub(tab, sub);
  const el = $("#list");
  // v17: telemetry/rankings use a lazy same-origin document. The fixed #audio
  // element, queue and control handlers in index.html are NEVER replaced.
  if(tab==='top'||RX.includes(tab)){
    renderTelemetryMount(el,tab,sub);
    if(tab==='stars')void refreshStarRankings(el,sub);
    return;
  }
  if (tab === "request") { if (sub === "new") requestForm(el); else if (sub === "previous") requestPrevious(el, arg.split("/")[1]); else requestQueue(el); return; }
  if (tab === "radio") { radioPage(el);return; }
  // Reaction charts may contain locally cached peer songs even if the remote
  // catalogue is temporarily offline (and this installation has no uploads).
  const hasChartData = (tab === "listened") || RX.includes(tab) && (
    (sub === 'songs' && peerReactionTracks.size) ||
    (sub === 'artists' && Object.keys(entity.artist).length) ||
    (sub === 'playlists' && (ratedPlaylistCache.length || playlists.length || peerPlaylists.length || userPublicPlaylists.length))
  );
  if (!tracks.length && !hasChartData) {
    el.innerHTML = loadError ? errorBox("The music library couldn't be loaded.", loadError) : empty("No music yet. Check back soon."); noView(); return;
  }
  if (a === "artist") { const parts=arg.split("/"); artistPage(el,dec(parts[0]),parts[1]==="discography"); }
  else if (a === "similar") similarPage(el, dec(arg));
  else if (a === "tag") {const [tag,...parts]=arg.split('/');void tagPage(el,dec(tag),Math.max(1,Number(parts[0])||1));}
  else if (a === "playlist") playlistPage(el, dec(arg));
  else if (a === "album") albumPage(el, ...arg.split("/").map(dec));
  else if (tab === "recent") {
    if (sub === "artists") artistGrid(el, true);
    else if (sub === "albums") albumGrid(el);
    else if (sub === "playlists") playlistGrid(el, true);
    else songList(el);
  }
  else if (tab === "artists") artistGrid(el, false);
  else if (tab === "playlists") {
    if(sub==="users") {
      noView();renderPlaylistPages(el,userPublicPlaylists.filter(p=>!query||p.name.toLowerCase().includes(query)),p=>playlistTile(p,'',{showOwner:true}),"No public user playlists yet.");
    }else if(sub==="peer") {
      noView();renderPlaylistPages(el,peerPlaylists.filter(p=>!query||p.name.toLowerCase().includes(query)),p=>playlistTile(p,`from ${new URL(p.origin).hostname}`),"No peer playlists yet.");
    }else playlistGrid(el,false);
  }
  else if (tab === "listened") {recentListView(el);void refreshRecentListens();void refreshActiveStreams();}
  else if (RX.includes(tab) && sub === "artists") reactedArtists(el, tab);
  else if (RX.includes(tab) && sub === "playlists") reactedPlaylists(el, tab);
  else listView(el, tab);
  markRows();
}

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
function pickMix(items, newer, hotter) {
  // Keep the original 5 recent + 5 popular + 10 mixed layout and randomization,
  // but select the small top-K sets in linear time instead of sorting the
  // complete HIVE catalogue twice on every search.
  return selectMixedItems(items,newer,hotter,shuffle);
}
function artistPool() {
  return getArtistIndex().alphabetical;
}
const moreTile = (href, label) => `<a class="simtile" href="${href}"><span class="art round dots" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></span><b>Show more</b><span class="muted">${esc(label)}</span></a>`;
// Feed the Home album carousel from the same cached, deduplicated catalogue
// groups used by the Albums tab. Never synthesize a new audio/playlist item.
function homeAlbumEntries(groups) {
  return groups.map(group=>({
    id:albumGroupKey(group),group,
    // Also cache the multi-credit text instead of rebuilding every song's
    // artist line for each character in the Home search box.
    searchText:`${group.name} ${group.artist} ${group.tracks.map(t=>artistLine(t)).join(' ')}`.toLowerCase(),
    created:group.tracks.reduce((n,t)=>Math.max(n,Number(t.created_at)||0),0),
    plays:group.tracks.reduce((n,t)=>n+Math.max(0,Number(t.plays)||0),0),
    source:group.tracks.reduce((o,t)=>{const s=sourcesForTrack(t);return {local:o.local||s.local,peer:o.peer||s.peer};},{local:false,peer:false})
  }));
}
function getHomeAlbumEntries(visibleOnly=false) {
  if(!homeAlbumCache)homeAlbumCache={};
  const key=visibleOnly?'visible':'all';
  if(!homeAlbumCache[key])homeAlbumCache[key]=homeAlbumEntries(visibleOnly
    ? buildAlbums(tracks.filter(t=>!t.delist_hidden)) : reactableAlbums());
  return homeAlbumCache[key];
}
function getHomePlaylistEntries() {
  if(!homePlaylistCache)homePlaylistCache=playlists.map(p=>({
    id:p.id,p,created:p.updated_at||p.created_at||0,
    plays:arr(p.tracks).reduce((n,id)=>n+((byId[id]&&byId[id].plays)||0),0)
  }));
  return homePlaylistCache;
}
function landing(el) {
  noView();
  if (loadError && !tracks.length) { el.innerHTML = errorBox("The music library couldn't be loaded.", loadError); return; }
  if (!tracks.length) {
    el.innerHTML=empty("No music yet. Check back soon.")+(site?.rss?.enabled&&!query?'<section id="homeRSS" aria-label="RSS feeds"></section>':'');
    if(site?.rss?.enabled&&!query){const host=el.querySelector('#homeRSS');if(host)void mountHomeRSS(host);}
    return;
  }
  const qOk = (s) => !query || String(s).toLowerCase().includes(query);
  const searchableArtists=query ? getSearchIndex().visibleArtistKeys : null;
  const artists = pickMix(artistPool().filter((a) => qOk(a.name)&&(!query||searchableArtists.has(normDelist(a.name)))), (a) => a.created, (a) => a.plays);
  // Use the exact same release groups as #recent/albums and the album page.
  // A compilation stays one album even when its songs have different artists.
  // The home rails mix recently added, popular and other available entries.
  const albums = pickMix(getHomeAlbumEntries(Boolean(query)).filter(a=>!query||a.searchText.includes(query)), (a) => a.created, (a) => a.plays);
  const songs = pickMix(tracks.filter(match).map((t) => ({ id: t.id, t, created: t.created_at || 0, plays: t.plays || 0 })), (s) => s.created, (s) => s.plays);
  const pls = pickMix(getHomePlaylistEntries().filter((p) => qOk(p.p.name)), (p) => p.created, (p) => p.plays);
  const ad = query ? "" : adSlot();
  const row = (title, inner) => `<section class="hsec"><h2>${title}</h2><div class="hscroll"><button class="hnav hnav-left" data-scroll="-1" aria-label="Scroll ${title} left">‹</button><div class="hrow">${inner}</div><button class="hnav hnav-right" data-scroll="1" aria-label="Scroll ${title} right">›</button></div></section>`;
  el.innerHTML =
    (ad ? `<div class="home-ad">${ad}</div>` : "")
    + row("Artists", artists.map((a) => `<a class="tile" href="#artist/${enc(a.name)}">${art(artistArt(a.name), a.name)}<b>${sourceTitle(a.name,artistSources(a.name))}</b><span class="muted">${plural(a.songs, "song")}</span></a>`).join("") + moreTile("#artists", "All artists"))
    + row("Albums", albums.map(({group,source}) => `<a class="tile sq" href="${albumHref(group)}">${art(albumArt(group.tracks[0]),group.name)}<b>${sourceTitle(group.name,source)}</b><span class="muted">${esc(group.artist)} · ${plural(group.tracks.length,"song")}</span></a>`).join("") + moreTile("#recent/albums", "All albums"))
    + row("Songs", songs.map((s) => `<button class="tile sq song${s.t.delisted?' delisted-track':''}" data-id="${s.t.id}" aria-disabled="${!!s.t.delisted}">${art(albumArt(s.t), albumName(s.t) || s.t.title)}<b>${sourceTitle(s.t.title,sourcesForTrack(s.t))}</b><span class="muted">${esc(artistLine(s.t))}</span></button>`).join("") + moreTile("#recent", "All songs"))
    + row("Playlists", pls.map((x) => playlistTile(x.p)).join("") + moreTile("#playlists", "All playlists"))
    + (site?.rss?.enabled&&!query ? '<section id="homeRSS" aria-label="RSS feeds"></section>' : '');
  if(site?.rss?.enabled&&!query){const host=el.querySelector('#homeRSS');if(host)void mountHomeRSS(host);}
  view = { ids: songs.map((s) => s.t.id), label: "Home", pl: null };
}

// Browse-page limits control DOM creation instead of rendering entire catalogues.
// Individual playlist/album detail views and the persistent player are unaffected.
const PLAYLIST_PAGE_SIZE = 50;
const RECENT_MAX_ITEMS = 100;
const RECENT_BATCH_SIZE = 20;
let browseGridObserver = null;
function releaseBrowseGridObserver() {
  if (browseGridObserver) { browseGridObserver.disconnect(); browseGridObserver=null; }
}
function playlistPageWindow(page,total){
  // Bounded pagination: show edges, current page neighbors and ellipses.
  const shown=new Set([0,total-1]);
  for(let i=Math.max(0,page-2);i<=Math.min(total-1,page+2);i++)shown.add(i);
  if(page<3)for(let i=0;i<Math.min(5,total);i++)shown.add(i);
  if(page>=total-3)for(let i=Math.max(0,total-5);i<total;i++)shown.add(i);
  const sorted=[...shown].sort((a,b)=>a-b),out=[];
  sorted.forEach((n,i)=>{if(i&&n-sorted[i-1]>1)out.push('ellipsis');out.push(n);});
  return out;
}
function renderPlaylistPages(el, entries, card, emptyMessage) {
  releaseBrowseGridObserver();
  if (!entries.length) { el.innerHTML=empty(emptyMessage); return; }
  const total=Math.ceil(entries.length/PLAYLIST_PAGE_SIZE);
  el.innerHTML='<div class="grid s browse-page-grid"></div><nav class="browse-page-nav" aria-label="Playlist pages"><span class="muted browse-page-info" aria-live="polite"></span><div class="browse-page-controls"><button type="button" class="browse-page-edge browse-first" aria-label="First page" title="First page">«</button><button type="button" class="btn ghost browse-prev">Previous</button><div class="browse-page-numbers" aria-label="Page numbers"></div><button type="button" class="btn browse-next">Next</button><button type="button" class="browse-page-edge browse-last" aria-label="Last page" title="Last page">»</button></div></nav>';
  const grid=el.querySelector('.browse-page-grid'),previous=el.querySelector('.browse-prev'),next=el.querySelector('.browse-next'),info=el.querySelector('.browse-page-info');
  const first=el.querySelector('.browse-first'),last=el.querySelector('.browse-last'),numbers=el.querySelector('.browse-page-numbers');
  let page=0;
  const paint=()=>{
    if(!grid.isConnected)return;
    const start=page*PLAYLIST_PAGE_SIZE;
    grid.innerHTML=entries.slice(start,start+PLAYLIST_PAGE_SIZE).map(card).join('');
    first.disabled=previous.disabled=page===0;
    last.disabled=next.disabled=page===total-1;
    info.textContent=`Page ${page+1} of ${total} · ${start+1}–${Math.min(start+PLAYLIST_PAGE_SIZE,entries.length)} of ${entries.length}`;
    numbers.innerHTML=playlistPageWindow(page,total).map(n=>n==='ellipsis'?'<span class="browse-page-ellipsis" aria-hidden="true">…</span>':`<button type="button" class="browse-page-number${n===page?' selected':''}" data-page="${n}" aria-label="Page ${n+1}" ${n===page?'aria-current="page"':''}>${n+1}</button>`).join('');
    markRows();
  };
  const go=n=>{n=Math.max(0,Math.min(total-1,n));if(n===page)return;page=n;paint();el.scrollIntoView({block:'start'});};
  first.addEventListener('click',()=>go(0));previous.addEventListener('click',()=>go(page-1));
  next.addEventListener('click',()=>go(page+1));last.addEventListener('click',()=>go(total-1));
  numbers.addEventListener('click',event=>{const button=event.target.closest('[data-page]');if(button)go(Number(button.dataset.page));});
  paint();
}
function renderRecentBatches(el, entries, card, emptyMessage, options={}) {
  releaseBrowseGridObserver();
  entries=entries.slice(0,RECENT_MAX_ITEMS);
  if(!entries.length){el.innerHTML=empty(emptyMessage);return;}
  el.innerHTML='<div class="grid s browse-recent-grid '+(options.gridClass||'')+'"></div><div class="artist-more-holder browse-recent-more"><button type="button" class="btn browse-recent-button">Load more</button></div>';
  const grid=el.querySelector('.browse-recent-grid'), holder=el.querySelector('.browse-recent-more'), button=holder.querySelector('button');
  let count=0;
  const addMore=()=>{
    if(!grid.isConnected)return;
    const end=Math.min(entries.length,count+RECENT_BATCH_SIZE);
    if(end<=count)return;
    grid.insertAdjacentHTML('beforeend',entries.slice(count,end).map(card).join(''));
    count=end;
    if(options.trackIds)view={ids:entries.map(t=>t.id),label:'Recently added',pl:null};
    markRows();
    if(count===entries.length){holder.remove();releaseBrowseGridObserver();}
    else button.textContent=`Load more (${entries.length-count} remaining)`;
  };
  button.addEventListener('click',addMore);
  addMore();
  if(count<entries.length&&typeof IntersectionObserver!=='undefined'){
    browseGridObserver=new IntersectionObserver(items=>{
      if(items.some(item=>item.isIntersecting)&&holder.isConnected)addMore();
    },{rootMargin:'240px 0px'});
    browseGridObserver.observe(holder);
  }
}
// Recently added > Songs: newest 100, initially 20, then progressively append.
function songList(el) {
  const l = getSearchIndex().recentMatches(query,RECENT_MAX_ITEMS);
  renderRecentBatches(el,l,t=>songTiles([t]).replace(/^<div class="grid s">|<\/div>$/g,''),"Nothing matches your search.",{trackIds:true});
}

// A persistent player lives in index.html. The separate telemetry document
// receives display-only rows and sends explicit, origin-checked play/navigation
// messages to this existing player. No iframe is allowed to own audio.
function telemetryRankRows(tab,sub,sort='most'){
  const field=tab;
  if(tab==='top' && sub==='telemetry')return [];
  if(tab==='top'||sub==='songs'){
    let rows=(tab==='top'?tracks:reactedSongPool()).filter(match);
    const totals=tab==='top'?null:peerRankingTotals();
    const score=t=>tab==='top'?(Number(t.plays)||0):chartScore(t,field,totals);
    if(tab!=='top')rows=rows.filter(t=>score(t)>0);
    rows.sort((a,b)=>(sort==='least'?score(a)-score(b):score(b)-score(a))||(Number(b.created_at)||0)-(Number(a.created_at)||0));
    rows=rows.slice(0,LIMIT[tab]);
    view={ids:rows.map(t=>t.id),label:TABS[tab],pl:null};
    return rows.map(t=>({kind:'song',id:t.id,title:t.title,subtitle:artistLine(t),
      cover:albumArt(t),score:score(t),scoreLabel:tab==='top'?'plays':field}));
  }
  noView();
  if(sub==='albums')return reactableAlbums().map(g=>({group:g,key:albumGroupKey(g),score:Number(ecount('album',albumGroupKey(g))[field])||0}))
    .filter(r=>r.key&&r.score>0&&(!query||`${r.group.name} ${r.group.artist}`.toLowerCase().includes(query)))
    .sort((a,b)=>(sort==='least'?a.score-b.score:b.score-a.score)||a.group.name.localeCompare(b.group.name)).slice(0,LIMIT[tab])
    .map(r=>({kind:'album',id:albumHref(r.group),title:r.group.name,subtitle:r.group.artist,cover:albumArt(r.group.tracks[0]),score:r.score,scoreLabel:field}));
  if(sub==='artists')return Object.keys(entity.artist).map(name=>({name,score:Number(entity.artist[name]?.[field])||0}))
    .filter(r=>r.score>0&&(!query||r.name.toLowerCase().includes(query)))
    .sort((a,b)=>(sort==='least'?a.score-b.score:b.score-a.score)||String(a.name||'').localeCompare(String(b.name||''))).slice(0,LIMIT[tab])
    .map(r=>({kind:'artist',title:r.name,id:r.name,cover:artistArt(r.name),score:r.score,scoreLabel:field}));
  return allRatedPlaylists().map(p=>({p,score:Number(ecount('playlist',p.id)[field])||0}))
    .filter(r=>r.score>0&&(!query||r.p.name.toLowerCase().includes(query)))
    .sort((a,b)=>(sort==='least'?a.score-b.score:b.score-a.score)||String(a.p.name||'').localeCompare(String(b.p.name||''))).slice(0,LIMIT[tab])
    .map(r=>({kind:'playlist',id:r.p.id,title:r.p.name,cover:playlistCoverUrl(r.p),
      subtitle:r.p.username?`By ${r.p.username}`:'WASP',score:r.score,scoreLabel:field}));
}
// Most starred is driven by real five-star votes, not the old thumbs-up counts.
// Keep a short client-side snapshot to avoid repeated Cloudflare D1 reads while
// switching Songs / Albums / Artists / Playlists. No voter identities are requested.
const starRankingCache=new Map();
async function refreshStarRankings(el,sub,sort='most'){
  sort=sort==='least'?'least':'most';
  if(!el||!['songs','albums','artists','playlists'].includes(sub))return;
  const type={songs:'track',albums:'album',artists:'artist',playlists:'playlist'}[sub];
  const owner=accountEpoch,policy=JSON.stringify(localDelists);
  const cacheKey=type+':'+sort;
  let cached=starRankingCache.get(cacheKey);
  if(!cached||Date.now()-cached.at>15000){
    try{
      const res=await fetch('/api/stars/rankings?type='+encodeURIComponent(type)+'&sort='+sort,{cache:'no-store'});
      if(!res.ok)throw Error('Star rankings unavailable');
      const data=await res.json();if(owner!==accountEpoch||policy!==JSON.stringify(localDelists))return;cached={at:Date.now(),rows:Array.isArray(data.items)?data.items:[]};starRankingCache.set(cacheKey,cached);
    }catch(e){
      const current=parse();if(current.a==='stars'&&(current.arg.split('/')[0]||'songs')===sub){
        const frame=el.querySelector(':scope > iframe.wasp-telemetry-frame');
        if(frame)frame.contentWindow?.postMessage({type:'wasp:telemetry-data',mode:'stars',sub,query,items:[],error:'Unable to load star rankings; please retry.'},location.origin);
      }
      return;
    }
  }
  const current=parse();if(current.a!=='stars'||(current.arg.split('/')[0]||'songs')!==sub)return;
  let rows=[];
  for(const r of cached.rows){
    const key=String(r.key||'');if(!key)continue;
    let item;
    if(type==='track'){
      const t=byId[key]||peerTrackLookup.get(key)||tracks.find(x=>x.id===key);
      if(!t||query&&!(`${t.title} ${artistLine(t)} ${albumName(t)}`.toLowerCase().includes(query)))continue;
      item={kind:'song',id:t.id,title:t.title,subtitle:artistLine(t),cover:albumArt(t)};
    }else if(type==='artist'){
      if(query&&!key.toLowerCase().includes(query))continue;
      item={kind:'artist',id:key,title:key,subtitle:'Artist',cover:artistArt(key)};
    }else if(type==='album'){
      const group=findReactableAlbum(key);if(!group||query&&!`${group.name} ${group.artist}`.toLowerCase().includes(query))continue;
      item={kind:'album',id:albumHref(group),title:group.name,subtitle:group.artist,cover:albumArt(group.tracks[0])};
    }else{
      const p=lookupReactedPlaylist(key);
      if(!p||query&&!p.name.toLowerCase().includes(query))continue;
      item={kind:'playlist',id:p.id,title:p.name,subtitle:p.username?`By ${p.username}`:'WASP playlist',cover:playlistCoverUrl(p)};
    }
    rows.push({...item,score:Number(r.score)||0,scoreLabel:'stars',average:Number(r.average)||0,votes:Number(r.votes)||0});
  }
  if(type==='track')view={ids:rows.map(r=>r.id),label:TABS.stars,pl:null};else noView();
  const frame=el.querySelector(':scope > iframe.wasp-telemetry-frame');
  if(frame)frame.contentWindow?.postMessage({type:'wasp:telemetry-data',mode:'stars',sub,query,items:rows},location.origin);
}
function sendTelemetryRows(frame,tab,sub,sort='most'){
  if(!frame?.contentWindow)return;
  frame.contentWindow.postMessage({type:'wasp:telemetry-data',mode:tab,sub,
    query,items:tab==='stars'?[]:telemetryRankRows(tab,sub,sort)},location.origin);
}
function renderTelemetryMount(el,tab,sub){
  // Preserve the already-loaded feature document when changing telemetry tabs.
  // The parent audio player is never removed or re-instantiated.
  const existing=el.querySelector(':scope > iframe.wasp-telemetry-frame');
  if(existing){sendTelemetryRows(existing,tab,sub);return;}
  const frame=document.createElement('iframe');
  frame.className='wasp-telemetry-frame';frame.title='WASP HIVE Telemetry and charts';
  frame.setAttribute('referrerpolicy','same-origin');
  frame.setAttribute('loading','lazy');
  frame.style.height='540px';
  // Build the same-origin feature view only after the navigation actually opens it.
  frame.src='/telemetry.html?v=18.3.0';
  el.replaceChildren(frame);
  noView();
  frame.addEventListener('load',()=>sendTelemetryRows(frame,tab,sub));
}
window.addEventListener('message',event=>{
  const frame=document.querySelector('#list .wasp-telemetry-frame');
  if(!frame||event.source!==frame.contentWindow||event.origin!==location.origin)return;
  const data=event.data;
  if(!data||typeof data!=='object'||typeof data.type!=='string')return;
  if(data.type==='wasp:telemetry-ready'){
    const {a,arg}=parse();
    if(a==='top'||RX.includes(a)){const sub=arg.split('/')[0]||(a==='top'?'ranked':'songs');if(a==='stars')void refreshStarRankings(document.querySelector('#list'),sub);else sendTelemetryRows(frame,a,sub);}
  } else if(data.type==='wasp:telemetry-rank-sort'){
    const {a,arg}=parse(),sub=arg.split('/')[0]||'songs';
    if(['stars','hearts'].includes(a)&&['songs','albums','artists','playlists'].includes(sub)){
      const sort=data.sort==='least'?'least':'most';
      if(a==='stars')void refreshStarRankings(document.querySelector('#list'),sub,sort);
      else sendTelemetryRows(frame,a,sub,sort);
    }
  } else if(data.type==='wasp:telemetry-height'){
    const h=Number(data.height);
    if(Number.isFinite(h))frame.style.height=Math.max(250,Math.min(15000,h+8))+'px';
  } else if(data.type==='wasp:telemetry-play'){
    const id=String(data.id||'');
    if(byId[id]&&!byId[id].delisted)play(id); // Never create a second audio element.
  } else if(data.type==='wasp:telemetry-navigate'){
    const allowed=/^#(?:artist|album|playlist|top|hearts|stars)(?:\/[^?#]*)?$/;
    if(typeof data.href==='string'&&data.href.length<=500&&allowed.test(data.href))location.hash=data.href;
  }
});

// Most listened / hearted / liked / disliked
function listView(el, tab) {
  let l = (tab === "top" ? tracks : reactedSongPool()).filter(match), extra;
  if (tab === "top") { l.sort((x, y) => y.plays - x.plays || y.created_at - x.created_at); extra = (t) => plural(t.plays, "play"); }
  else {
    const totals=peerRankingTotals(), score=t=>chartScore(t,tab,totals);
    l = l.filter((t) => score(t) > 0).sort((x, y) => score(y) - score(x) || y.created_at - x.created_at);
    extra = (t) => plural(score(t), tab.slice(0, -1));
  }
  l = l.slice(0, LIMIT[tab]);
  view = { ids: l.map((t) => t.id), label: TABS[tab], pl: null };
  const head = tab === "top" ? "" : `<p class="muted" style="margin:0 0 12px">Top ${LIMIT[tab]} ${TABS[tab].toLowerCase()}</p>`;
  el.innerHTML = l.length ? head + songTiles(l, extra)
    : empty(tab === "top" ? "Nothing matches your search." : "Nothing here yet. Songs show up once someone reacts to them.");
}

// Read-only community listening timeline. No usernames or IP addresses are shared.
function listenKey(event){
  const origin=registeredPeerOrigin(event.origin||event.source_server||location.origin);
  return origin+'|'+(event.remote_id||event.track_id||'');
}
function relativeListenTime(playedAt,now=Date.now()){
  const t=Number(playedAt);
  if(!Number.isFinite(t)||t<=0)return 'Time unknown';
  const seconds=Math.max(0,Math.floor((now-t)/1000));
  if(seconds<60)return 'Just now';
  const mins=Math.floor(seconds/60);
  if(mins<60)return mins===1?'1 min ago':mins+' mins ago';
  const hrs=Math.floor(mins/60);
  if(hrs<24)return hrs===1?'1 hr ago':hrs+' hrs ago';
  const days=Math.floor(hrs/24);
  if(days<30)return days===1?'1 day ago':days+' days ago';
  const months=Math.floor(days/30);
  if(months<12)return months===1?'1 month ago':months+' months ago';
  const years=Math.floor(days/365);
  return years<=1?'1 year ago':years+' years ago';
}
function updateRelativeListenTimes(){
  if(parse().a!=='listened')return;
  document.querySelectorAll('#list .recent-played-at[data-played-at]').forEach(el=>{
    el.textContent=relativeListenTime(el.dataset.playedAt);
    el.setAttribute('aria-label','Last played '+el.textContent);
  });
}
function normalizeLiveStream(row,server){
  if(!row?.track_id)return null;
  const origin=registeredPeerOrigin(row.origin||server);
  return {origin,track_id:String(row.track_id),started_at:Number(row.started_at)||0,
    listeners:Math.max(1,Number(row.listeners)||1)};
}
// Consolidate identical songs sourced from more than one server. The list is
// capped to 30 ONLY after merging; listener totals are independent of this cap.
function summarizeLiveStreams(sources){
  const songs=new Map();
  let listenerCount=0,partial=false;
  for(const source of sources){
    if(!partial)partial=source.partial;
    if(!source.liveOk)continue;
    listenerCount+=source.listenerCount;
    if(!partial)partial=source.partial;
    for(const row of source.live){
      const stream=normalizeLiveStream(row,source.origin);
      if(!stream)continue;
      const key=listenKey(stream);
      const old=songs.get(key);
      if(old){old.started_at=Math.max(old.started_at,stream.started_at);old.listeners+=stream.listeners;}
      else songs.set(key,{...stream,key});
    }
  }
  return {listenerCount,partial,tracks:[...songs.values()].sort((a,b)=>
    b.started_at-a.started_at||a.key.localeCompare(b.key)).slice(0,MAX_CURRENTLY_STREAMING),
    keys:new Set(sources.flatMap(source=>(source.liveKeys||source.live)
      .map(row=>normalizeLiveStream(row,source.origin)).filter(Boolean).map(stream=>listenKey(stream))))};
}
async function listeningFetch(source,path,timeout=5500){
  try{const r=await fetch(source.base+path,{cache:'no-store',signal:AbortSignal.timeout(timeout)});
    return r.ok?await r.json():null;
  }catch{return null;}
}
function getListeningTrackIndex(){
  if(!listeningTrackIndexCache)
    listeningTrackIndexCache=createListeningTrackIndex(tracks,location.origin,registeredPeerOrigin);
  return listeningTrackIndexCache;
}
function resolveListeningTrack(origin,id){
  const found=findListeningTrack(getListeningTrackIndex(),origin,id);
  if(found)return found;
  // Borrowed playlist records may be playable even when deduplicated out of
  // the main catalogue. Preserve these existing peer/local fallback paths.
  if(origin===location.origin && byId[id] && !byId[id].origin)return byId[id];
  return peerTrackLookup.get(origin+'|'+id)||byId[origin+'|'+id]||null;
}
function paintRecentListening(){
  if(parse().a!=='listened'||parse().arg.split('/')[0]==='streaming')return;
  const host=document.querySelector('#recentListeningMount');
  if(host){host.innerHTML=recentSongsGrid();markRows();}
}
function paintLiveListening(){
  if(parse().a!=='listened')return;
  const host=document.querySelector('#liveListeningMount');
  if(host){host.innerHTML=parse().arg.split('/')[0]==='streaming'?streamingView():livePreview();markRows();}
  // Keep live markers accurate in recent cards without rebuilding their images.
  for(const meta of document.querySelectorAll('#recentListeningMount .recent-listen-meta[data-live-key]')){
    const active=activeListeningKeys.has(meta.dataset.liveKey),existing=meta.querySelector('.recent-streaming');
    if(active&&!existing)meta.insertAdjacentHTML('beforeend','<span class="recent-streaming" role="img" aria-label="Streaming now" title="Someone is listening right now"><img src="/streaming.png" alt=""></span>');
    if(!active&&existing)existing.remove();
  }
}
function rebuildRecentListens(){
  const all=[...recentSourceEvents.values()].flat();
  const seen=new Set();
  const next=all.sort((x,y)=>Number(y.played_at)-Number(x.played_at)).filter(x=>{
    const key=listenKey(x)+'|'+Math.round(Number(x.played_at)/15000);
    if(seen.has(key))return false;seen.add(key);return true;
  }).slice(0,50);
  // The 5-second network polling often returns identical history. Avoid
  // destroying and rebuilding 50 covers when nothing visible has changed.
  if(JSON.stringify(next)===JSON.stringify(recentListens))return;
  recentListens=next;
  try{sessionStorage.setItem(recentSessionKey,JSON.stringify({at:Date.now(),events:recentListens}));}catch{}
  paintRecentListening();
}
async function refreshRecentListens(){
  if(recentBusy||document.hidden||parse().a!=='listened'||parse().arg.split('/')[0]==='streaming')return;
  recentBusy=true;
  try{
    const sources=await listeningSources();
    // Local history paints as soon as it arrives. Batch all peer responses
    // into one final repaint, rather than repainting 50 images per peer.
    const allowed=new Set(sources.map(s=>s.origin));
    let peerChanged=false;
    for(const origin of recentSourceEvents.keys())if(!allowed.has(origin)){
      recentSourceEvents.delete(origin);peerChanged=true;
    }
    await Promise.all(sources.map(async source=>{
      const raw=await listeningFetch(source,'/api/recent-listens',4500);
      if(!Array.isArray(raw))return; // retain last good result for offline peers
      recentSourceEvents.set(source.origin,raw.map(e=>({...e,source_server:source.origin})).slice(0,50));
      if(!source.base)rebuildRecentListens();
      else peerChanged=true;
    }));
    if(peerChanged)rebuildRecentListens();
  }catch{}finally{recentBusy=false;}
}
function applyLiveSnapshots(){
  const live=summarizeLiveStreams([...liveSourceSnapshots.values()]);
  activeListeningKeys=live.keys;activeStreamTracks=live.tracks;
  activeListenerCount=live.listenerCount;activeListenerCountPartial=live.partial;
  const signature=JSON.stringify([live.tracks,live.listenerCount,live.partial,[...live.keys].sort()]);
  if(signature!==lastLiveRenderSignature){
    lastLiveRenderSignature=signature;
    paintLiveListening(); // only the live mount, never the player or history cards
  }
}
async function refreshLiveSource(source){
  const seq=(liveSourceSequence.get(source.origin)||0)+1;
  liveSourceSequence.set(source.origin,seq);
  const liveRaw=await listeningFetch(source,'/api/active-streams?summary=1',4000);
  // Never overwrite a newer SSE-triggered read with an older polling result.
  if(liveSourceSequence.get(source.origin)!==seq)return;
  const legacy=Array.isArray(liveRaw),live=legacy?liveRaw:arr(liveRaw?.tracks);
  liveSourceSnapshots.set(source.origin,{origin:source.origin,live,
    liveKeys:legacy?live:(arr(liveRaw?.keys).length?arr(liveRaw.keys):live),
    liveOk:liveRaw!==null,partial:legacy||liveRaw===null,
    listenerCount:legacy?live.length:Math.max(0,Number(liveRaw?.listener_count)||0)});
  applyLiveSnapshots();
}
async function refreshActiveStreams({force=false,localOnly=false}={}){
  if((!force&&document.hidden)||parse().a!=='listened')return;
  if(liveBusy&&!localOnly)return;
  if(!localOnly)liveBusy=true;
  const button=document.querySelector('#liveListeningMount .live-refresh');
  if(button&&!localOnly){button.disabled=true;button.setAttribute('aria-busy','true');button.title='Refreshing currently streaming';}
  try{
    const sources=await listeningSources();
    if(!localOnly){
      const allowed=new Set(sources.map(s=>s.origin));
      for(const key of liveSourceSnapshots.keys())if(!allowed.has(key))liveSourceSnapshots.delete(key);
    }
    const now=Date.now();
    const targets=(localOnly?sources.filter(s=>!s.base):sources).filter(source=>{
      if(source.base && !force && now-(lastLivePeerPoll.get(source.origin)||0)<8000)return false;
      if(source.base)lastLivePeerPoll.set(source.origin,now);
      return true;
    });
    await Promise.all(targets.map(refreshLiveSource));
  }catch{}finally{
    if(!localOnly){
      liveBusy=false;
      const current=document.querySelector('#liveListeningMount .live-refresh');
      if(current){current.disabled=false;current.removeAttribute('aria-busy');current.title='Refresh currently streaming';}
    }
  }
}
function managePresenceEvents(){
  if(parse().a!=='listened'||document.hidden){liveEventStream?.close();liveEventStream=null;return;}
  if(liveEventStream||liveEventStreamFailed||!('EventSource' in window))return;
  const stream=new EventSource('/api/presence/events');
  liveEventStream=stream;
  stream.addEventListener('changed',()=>{
    if(parse().a==='listened'&&!document.hidden){
      // A single trailing refresh for any burst. The previous calculation
      // queued overlapping timers and redundant network requests per event.
      if(liveRefreshTimer===null)liveRefreshTimer=setTimeout(()=>{
        liveRefreshTimer=null;
        if(parse().a==='listened'&&!document.hidden)
          void refreshActiveStreams({force:true,localOnly:true});
      },350);
    }
  });
  stream.onerror=()=>{
    // Cloudflare Workers and older peers do not provide this gateway stream.
    // Close rather than continuously retry a 404; 5s polling remains active.
    stream.close();if(liveEventStream===stream)liveEventStream=null;
    liveEventStreamFailed=true;
    // Retry eventually after transient disconnects. Unsupported Cloudflare
    // Workers incur at most one small retry per minute while viewing LIVE.
    setTimeout(()=>{liveEventStreamFailed=false;managePresenceEvents();},60000);
  };
}
function activeStreamSong(row){
  const server=registeredPeerOrigin(row.origin);
  const id=row.track_id;
  const t=resolveListeningTrack(server,id);
  const recent=recentListens.find(e=>listenKey(e)===row.key);
  return {row,t,title:t?.title||recent?.title||'Unknown song',
    artist:t?canonicalArtistLine(t):recent?.artist||'Unknown artist',
    cover:t?albumArt(t):recent?.cover_url||''};
}
function liveSongCard(data){
  const {row,t,title,artist,cover}=data;
  const count=Math.max(1,Number(row.listeners)||1);
  return `<${t?'button':'div'} class="tile sq song live-track"${t?` data-id="${esc(t.id)}"`:''}>${art(cover,title)}
    <b>${esc(title)}</b><span class="muted">${esc(artist)}</span>
    <span class="live-track-status"><img src="/streaming.png" alt="" aria-hidden="true">Streaming <span class="live-track-count" title="${count} active playback session${count===1?'':'s'}" aria-label="${count} active playback session${count===1?'':'s'}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-user"/></svg><span>${count.toLocaleString()}</span></span></span></${t?'button':'div'}>`;
}
function listenerBadge(){
  const label=activeListenerCount.toLocaleString()+ (activeListenerCountPartial?'+':'');
  const explanation=activeListenerCountPartial?'At least ':' ';
  return `<span class="live-listeners" role="status" aria-label="${explanation.trim()}${activeListenerCount} active playback sessions" title="${activeListenerCountPartial?'At least ':' '}${activeListenerCount} active playback sessions across connected WASP servers${activeListenerCountPartial?' (a peer is running an older version)':''}"><span>${label}</span><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#i-user"/></svg></span>`;
}
function liveSectionHeader(showListeners){
  return `<div class="live-section-heading"><div><h2>Currently Streaming</h2><p class="muted">Songs being played across connected WASP servers</p></div>
    <div class="live-stats">${showListeners?listenerBadge():''}<button class="live-refresh" type="button" data-refresh-live aria-label="Refresh currently streaming" title="Refresh currently streaming" ${liveBusy?'disabled aria-busy="true"':''}><img class="live-refresh-icon" src="/nav-icons/refresh.png" alt="" aria-hidden="true"></button><span class="live-badge">LIVE</span></div></div>`;
}
function livePreview(){
  const songs=activeStreamTracks.filter(row=>{
    if(!query)return true;
    const data=activeStreamSong(row);
    return `${data.title} ${data.artist}`.toLowerCase().includes(query);
  }).map(activeStreamSong);
  // Mobile: show exactly the first three active songs; the View all link
  // sits below rather than consuming one of those three slots.
  const mobile=mobileNavMedia.matches;
  const width=Math.max(300,$('#list').clientWidth||window.innerWidth-250);
  const cols=mobile?3:Math.max(2,Math.floor((width+14)/(170+14)));
  const more=songs.length>cols;
  const display=mobile?songs.slice(0,3):more?songs.slice(0,cols-1):songs;
  const overflow=more?mobile?`<a class="live-mobile-view-all" href="#listened/streaming">View all currently streaming (${songs.length})</a>`:
    `<a class="live-more-tile" href="#listened/streaming" aria-label="View currently streaming"><span class="live-more-circle" aria-hidden="true"><span>•••</span></span><b>View currently streaming</b></a>`:'';
  return `<section class="live-preview" aria-label="Currently Streaming">${liveSectionHeader(false)}
    ${songs.length?`<div class="live-preview-grid" style="--live-cols:${cols}">${display.map(liveSongCard).join('')}${mobile?'':overflow}</div>${mobile?overflow:''}`:
      '<p class="muted live-empty">No songs are being streamed right now.</p>'}</section>`;
}
function streamingView(){
  const songs=activeStreamTracks.filter(row=>{
    if(!query)return true;
    const data=activeStreamSong(row);
    return `${data.title} ${data.artist}`.toLowerCase().includes(query);
  }).map(activeStreamSong);
  view={ids:songs.filter(x=>x.t).map(x=>x.t.id),label:'Currently streaming',pl:null};
  return `<section class="live-full" aria-label="Currently Streaming">${liveSectionHeader(true)}
    ${songs.length?`<div class="grid s live-all-grid">${songs.map(liveSongCard).join('')}</div>`:
      '<p class="muted live-empty">No songs are being streamed right now.</p>'}
    </section>`;
}
function recentSongsGrid(){
  const l=recentListens.filter(x=>!query||`${x.title} ${x.artist} ${x.album}`.toLowerCase().includes(query));
  const resolved=l.map(event=>{
    const server=registeredPeerOrigin(event.origin||event.source_server);
    const t=resolveListeningTrack(server,event.remote_id||event.track_id);
    return {event,t};
  });
  view={ids:resolved.filter(x=>x.t).map(x=>x.t.id),label:'Recently listened',pl:null};
  return resolved.length?`<div class="grid s">${resolved.map(({event:e,t})=>{
    const cover=t?albumArt(t):e.cover_url||'';
    const info=esc(e.title||'Unknown song');
    const live=activeListeningKeys.has(listenKey(e));
    const played=Number(e.played_at)||0;
    const time=`<time class="recent-played-at muted" data-played-at="${played}" aria-label="Last played ${esc(relativeListenTime(played))}">${esc(relativeListenTime(played))}</time>`;
    const streaming=live?'<span class="recent-streaming" role="img" aria-label="Streaming now" title="Someone is listening right now"><img src="/streaming.png" alt=""></span>':'';
    return `<${t?'button':'div'} class="tile sq song" ${t?`data-id="${esc(t.id)}"`:''}>${art(cover,e.album||e.title)}<b>${info}</b><span class="muted">${esc(t?canonicalArtistLine(t):(e.artist||'Unknown artist'))}</span><div class="recent-listen-meta" data-live-key="${esc(listenKey(e))}"><span class="muted">${plural(Number(e.plays)||1,'play')}</span>${time}${streaming}</div></${t?'button':'div'}>`;
  }).join('')}</div>`:empty('No listening activity recorded yet.');
}
function recentListView(el){
  if(!el)return;
  const streaming=parse().arg.split('/')[0]==='streaming';
  // Keep these subtabs below the heading, as in the approved mockup, rather
  // than in the global sticky search bar.
  $('#subbar').hidden=true;
  const tabs=`<nav class="listened-tabs" aria-label="Listening activity"><a href="#listened"${streaming?'':' aria-current="page"'}>Recently listened</a><a href="#listened/streaming"${streaming?' aria-current="page"':''}>Currently streaming</a></nav>`;
  managePresenceEvents();
  el.innerHTML=`<h1>Recently listened</h1><p class="muted" style="margin-top:0">Latest 50 confirmed plays across this WASP server and connected peers · updates every 5 seconds</p>`+
    tabs+`<div id="liveListeningMount">${streaming?streamingView():livePreview()}</div>`+
    (streaming?'':`<div class="recent-list-divider"></div><div id="recentListeningMount">${recentSongsGrid()}</div>`);
}
setInterval(()=>{if(parse().a==='listened'&&parse().arg.split('/')[0]!=='streaming')void refreshRecentListens();},5000);
// All live views reconcile every five seconds, independently of the timeline.
// The Docker/native gateway also pushes immediate change notifications via SSE;
// direct Cloudflare Workers and older peers automatically use this fallback.
setInterval(()=>{if(parse().a==='listened')void refreshActiveStreams();},5000);
document.addEventListener('visibilitychange',()=>{
  managePresenceEvents();
  if(!document.hidden&&parse().a==='listened'){
    void refreshActiveStreams({force:true});
    if(parse().arg.split('/')[0]!=='streaming')void refreshRecentListens();
  }
});
setInterval(updateRelativeListenTimes,30000);
window.addEventListener('hashchange',managePresenceEvents);
window.addEventListener('resize',()=>{if(parse().a==='listened' && parse().arg!=='streaming'){
  // A resize changes how many covers fit in the single-row preview.
  paintLiveListening();
}});
// A song with several artists is listed under each of them.
// Render a bounded first batch immediately, then append more as the viewer
// scrolls (or clicks Load more). The player and queue are never remounted.
/* WASP_ARTIST_SORT_V1895B */
let artistListSortMode = 'name';
let artistListSortReverse = false;
function initArtistListSort(){
  const search=$('#q');
  if(!search||$('#artistListSort'))return;
  const controls=document.createElement('div');
  controls.id='artistListSort';
  controls.className='artist-list-sort';
  controls.hidden=true;
  controls.innerHTML='<label for="artistListSortMode">Sort by</label>'+
    '<select id="artistListSortMode" aria-label="Sort artists by"><option value="name">Name</option><option value="songs">Songs</option></select>'+
    '<button type="button" id="artistListSortReverse" aria-label="Reverse artist sort" aria-pressed="false" title="Reverse artist sort">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4"/></svg></button>';
  const host=search.closest('.artist-search-host');
  (host||search).insertAdjacentElement('afterend',controls);
  controls.querySelector('#artistListSortMode').addEventListener('change',event=>{
    artistListSortMode=event.target.value==='songs'?'songs':'name';
    if(parse().a==='artists')render();
  });
  controls.querySelector('#artistListSortReverse').addEventListener('click',event=>{
    artistListSortReverse=!artistListSortReverse;
    event.currentTarget.setAttribute('aria-pressed',String(artistListSortReverse));
    event.currentTarget.title=artistListSortReverse?'Normal artist sort':'Reverse artist sort';
    if(parse().a==='artists')render();
  });
}
initArtistListSort();
const ARTIST_BATCH_SIZE = 48;
let artistGridObserver = null;
function releaseArtistGridObserver() {
  if (artistGridObserver) {artistGridObserver.disconnect();artistGridObserver=null;}
}
function artistGrid(el, recent) {
  releaseArtistGridObserver();
  const index=getArtistIndex();
  const searchTokens=!recent ? artistSearchTokens(query).map(artistIdentity) : [];
  let entries;
  if (recent && query) {
    // Recently added > Artists is song-search-based, unlike Artists tab's
    // artist-name search. Keep this old behavior without an N×N scan.
    const subset=buildArtistIndex(tracks.filter(match),[],mergedArtistsOf,normalizeRecording,{hasAcDc:index.hasAcDc,acdcAlbums:index.acdcAlbums});
    entries=subset.newest;
  } else entries=recent?index.newest:index.alphabetical;
  if (searchTokens.length) {
    const visible=getSearchIndex().visibleArtistKeys;
    entries=entries.filter(e=>searchTokens.some(token=>artistMatchesSearch(e.name,token))&&visible.has(artistIdentity(e.name)));
  }
  if(!recent) entries=sortArtistEntries(entries,{mode:artistListSortMode,reverse:artistListSortReverse});
  noView();
  if(recent) entries=entries.slice(0,RECENT_MAX_ITEMS);
  if (!entries.length) { el.innerHTML=empty("Nothing matches your search.");return; }
  const card=(entry)=>`<a class="tile" href="#artist/${enc(entry.name)}">${art(artistArt(entry.name),entry.name)}<b>${sourceTitle(entry.name,artistSources(entry.name))}</b><span class="muted">${plural(entry.songs,"song")}</span></a>`;
  el.innerHTML='<div class="grid artist-progressive-grid"></div><div class="artist-more-holder"><button type="button" class="btn artist-more" aria-label="Load more artists">Load more artists</button></div>';
  const grid=el.querySelector('.artist-progressive-grid');
  const holder=el.querySelector('.artist-more-holder');
  const button=holder.querySelector('button');
  let count=0;
  const addMore=()=>{
    if(!grid.isConnected)return;
    const until=Math.min(entries.length,count+(recent?RECENT_BATCH_SIZE:ARTIST_BATCH_SIZE));
    if(until<=count)return;
    grid.insertAdjacentHTML('beforeend',entries.slice(count,until).map(card).join(''));
    count=until;
    if(count===entries.length){holder.remove();releaseArtistGridObserver();}
    else button.textContent=`Show more artists (${entries.length-count} remaining)`;
  };
  button.addEventListener('click',addMore);
  addMore();
  if(count<entries.length && typeof IntersectionObserver!=='undefined'){
    artistGridObserver=new IntersectionObserver(items=>{
      if(items.some(item=>item.isIntersecting)&&holder.isConnected)addMore();
    },{rootMargin:'240px 0px'});
    artistGridObserver.observe(holder);
  }
}

// The album name belongs to the release, not always to the track performer.
// Soundtracks and compilations are frequently credited to different artists;
// grouping only by shared artist split one record into many duplicate cards.
// Keep generic, collision-prone titles (e.g. "Greatest Hits") artist-scoped.
const albumIdentity = name => (normalizeRecording(name)||(String(name||'').trim()?artistIdentity(name):'')).replace(/\b([a-z0-9]+) s\b/g,'$1s').replace(/\s+/g, ' ').trim();
const ambiguousAlbum = name => /^(greatest hits|the greatest hits|best of|the best of|live|singles|unknown album|demo|unplugged|collection|the collection|essentials)$/i.test(albumIdentity(name));
function buildAlbums(ts) {
  const grouped = new Map();
  for (const t of ts) {
    const name=albumName(t), key=albumIdentity(name);
    if (!key) continue;
    const bucket=grouped.get(key)||[];
    bucket.push(t); grouped.set(key,bucket);
  }
  const out=[];
  for (const group of grouped.values()) {
    // Artist overlap matters only for ambiguous titles shared by unrelated
    // releases. Most album titles, including multi-artist game soundtracks,
    // identify one record even when each track has different performers.
    let clusters=[group];
    if (ambiguousAlbum(albumName(group[0]))) {
      const parent=group.map((_,i)=>i);
      const find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));
      const owner=new Map();
      group.forEach((t,i)=>artistsOf(t).forEach(artist=>{
        const k=normalizeRecording(artist),prior=owner.get(k);
        if(prior!==undefined)parent[find(i)]=find(prior);
        else owner.set(k,i);
      }));
      const found=new Map();group.forEach((t,i)=>{
        const k=find(i);if(!found.has(k))found.set(k,[]);found.get(k).push(t);
      });
      clusters=[...found.values()];
    }
    for (const songs of clusters) {
      const counts=new Map();
      songs.forEach(t=>{const artist=primaryArtist(t);counts.set(artist,(counts.get(artist)||0)+1);});
      const [artist,count]=[...counts].sort((a,b)=>b[1]-a[1])[0];
      // Preserve the credited artist when it owns the majority of the record.
      const displayArtist=counts.size>1 && count <= songs.length/2?'Various Artists':artist;
      out.push({name:albumName(songs[0]),artist:displayArtist,tracks:songs});
    }
  }
  return out;
}

// Ratings use the exact album grouping seen in the browser, including multi-artist compilations.
let reactableAlbumCache=null;
function reactableAlbums(){if(currentRich(richState)&&richState.items)return buildAlbums(richState.items);return reactableAlbumCache||(reactableAlbumCache=buildAlbums(tracks));}
function albumGroupKey(group){return albumReactionKey(group?.name,group?.artist);}
function findReactableAlbum(key){return reactableAlbums().find(group=>albumGroupKey(group)===key);}
function albumReactionControls(group){const key=albumGroupKey(group);return key?`<span class="album-rating">${reactCircles('album',key)}</span>`:'';}
function artistReleaseGroup(release){return reactableAlbums().find(group=>albumIdentity(group.name)===albumIdentity(release.name)&&group.tracks.some(t=>release.tracks.some(rt=>rt.id===t.id)))||{name:release.name,artist:primaryArtist(release.coverTrack),tracks:release.tracks};}
function albumHref(group,preferredArtist){const a=preferredArtist&&group.tracks.some(t=>artistsOf(t).some(n=>canonicalArtistKey(n,t)===artistIdentity(preferredArtist)))?preferredArtist:group.artist;return '#album/'+enc(a)+'/'+enc(group.name);}
// Each album tile expands its tracks directly underneath its own grid row.
// This state is scoped to the current albums page, not to the global queue.
let albumGridEntries=[];
let selectedAlbumGridKey=null;
function insertAlbumDetailBelowRow(tile,panel){
  const grid=tile.parentElement;
  if(!grid||!panel)return;
  // Grid order is measurable after layout: place the panel after the last card
  // sharing the selected card's row. The panel spans every grid column.
  let last=tile;
  for(let next=tile.nextElementSibling;next&&next.matches('[data-album-expand], [data-artist-release]');next=next.nextElementSibling){
    if(Math.abs(next.offsetTop-tile.offsetTop)>2)break;
    last=next;
  }
  last.after(panel);
}
function openAlbumGridTile(tile){
  const index=Number(tile.dataset.albumExpand);
  const group=albumGridEntries[index];if(!group)return;
  const grid=tile.parentElement;
  const key=albumGroupKey(group);
  const previous=grid?.querySelector('.album-grid-detail');
  previous?.remove();
  grid?.querySelectorAll('[data-album-expand]').forEach(x=>{
    x.classList.remove('selected');x.setAttribute('aria-expanded','false');
  });
  if(selectedAlbumGridKey===key){selectedAlbumGridKey=null;return;}
  selectedAlbumGridKey=key;
  tile.classList.add('selected');tile.setAttribute('aria-expanded','true');
  const songs=[...group.tracks].sort(byTrack);
  const panel=document.createElement('section');panel.className='album-grid-detail artist-release-expanded';
  panel.dataset.albumGridIndex=String(index);
  panel.innerHTML=`<h3><a class="album-title-link" href="${albumHref(group)}">${esc(group.name)}</a> <small class="muted">${plural(songs.length,'song')}</small></h3>
     <div class="artist-release-buttons"><button class="pill" type="button" data-album-grid-play="${index}">▶ Play album</button>${albumReactionControls(group)}</div>
     ${songs.map((t,i)=>row(t,numLabel(t,i,songs))).join('')}`;
  insertAlbumDetailBelowRow(tile,panel);
}
function albumGrid(el) {
  // Recent albums are grouped/sorted once, not rebuilt for every visit.
  // Search still groups the matching songs (the pre-v18.5 behavior), so a
  // filtered compilation's track list and reaction links remain accurate.
  const l=query?buildAlbums(tracks.filter(match)).sort((x,y)=>latest(y.tracks)-latest(x.tracks)||x.name.localeCompare(y.name))
    :(recentAlbumCache||(recentAlbumCache=buildAlbums(tracks).sort((x,y)=>latest(y.tracks)-latest(x.tracks)||x.name.localeCompare(y.name))));
  noView();
  albumGridEntries=l;
  selectedAlbumGridKey=null;
  renderRecentBatches(el,l,(al,index)=>`<button type="button" class="tile sq album-grid-tile" draggable="true" data-album-expand="${l.indexOf(al)}" aria-expanded="false" aria-label="Show tracks on ${esc(al.name)}">${art(albumArt(al.tracks[0]),al.name)}<b>${esc(al.name)}</b><span class="muted">${esc(al.artist)}</span></button>`,
    'No albums yet. Albums appear when songs have an album tag.');
}

function albumPage(el, artist, album) {
  const scoped=arguments[3];
  // Resolve using the same grouping as the album grid, so opening a
  // soundtrack includes its other performers, not just the tile's artist.
  const wanted=albumIdentity(album);
  let group=buildAlbums(scoped||tracks).find(x=>albumIdentity(x.name)===wanted &&
    (artistIdentity(x.artist)===artistIdentity(artist)||x.tracks.some(t=>artistsOf(t).some(name=>canonicalArtistKey(name,t)===artistIdentity(artist)))));
  // The main album grid uses the deduplicated player catalogue. A release
  // might only exist on an alternate copy, so resolve the fuller edition here.
  const completeRelease=!scoped&&typeof artistDiscographyCatalogue!=='undefined'&&artistDiscographyCatalogue.length
    ? buildArtistDiscography(artistDiscographyTracks(artist,artistDiscographyCatalogue,artistsOf,canonicalArtistKey))
      .find(r=>albumIdentity(r.name)===wanted)
    : null;
  if(completeRelease&&(!group||completeRelease.tracks.length>group.tracks.length))
    group={name:completeRelease.name,artist,tracks:completeRelease.tracks};
  const l=(group?.tracks||[]).slice().sort(byTrack);
  if(!l.length){el.innerHTML=`<a class="back" href="#recent/albums">← Albums</a>`+empty('Album not found.');noView();return;}
  view={ids:l.map(t=>t.id),label:group.name,pl:null};
  el.innerHTML=`<a class="back" href="#recent/albums">← Albums</a>
    <div class="hero"><span class="album-hero-drag" draggable="true" data-album-hero title="Drag album to a playlist">${art(albumArt(l[0]),group.name)}</span><div><h1>${esc(group.name)}</h1><span class="muted">${esc(group.artist)} · ${plural(l.length,'song')}</span><div class="album-page-actions">${actions()}${albumReactionControls(group)}</div></div></div>
    ${l.map((t,i)=>row(t,numLabel(t,i,l))).join('')}`;
}

// v18.2.0: the artist landing page keeps the biography/lineup tabs, but
// makes listening, chronological releases and HIVE playlists the primary view.
// Keep long player titles readable without allowing them to spill into controls.
function updatePlayingTitleScroll(){
  const box=document.getElementById('playerTitleWindow'),text=document.getElementById('pt');
  if(!box||!text)return;
  text.classList.remove('player-title-moving');
  text.style.removeProperty('--title-travel');
  text.style.removeProperty('--title-duration');
  const distance=Math.ceil(text.scrollWidth-box.clientWidth);
  box.dataset.overflow=distance>3?'yes':'no';
  if(distance>3){
    text.style.setProperty('--title-travel',`-${distance+6}px`);
    text.style.setProperty('--title-duration',`${Math.max(7,Math.round(distance/27)+5)}s`);
    text.classList.add('player-title-moving');
  }
}
if(typeof document!=='undefined'){
  const titleBox=document.getElementById('playerTitleWindow');
  if(titleBox){
    const tip=document.createElement('div');tip.className='player-title-follow-tip';tip.setAttribute('role','tooltip');document.body.appendChild(tip);
    titleBox.addEventListener('pointermove',e=>{
      if(titleBox.dataset.overflow!=='yes'){tip.hidden=true;return;}
      tip.textContent=document.getElementById('pt')?.textContent||'';
      tip.hidden=false;
      const w=tip.offsetWidth,h=tip.offsetHeight;
      tip.style.left=Math.max(8,Math.min(innerWidth-w-8,e.clientX+14))+'px';
      tip.style.top=Math.max(8,Math.min(innerHeight-h-8,e.clientY+16))+'px';
    });
    titleBox.addEventListener('pointerleave',()=>{tip.hidden=true;});
    tip.hidden=true;
    if(typeof ResizeObserver==='function')new ResizeObserver(updatePlayingTitleScroll).observe(titleBox);
    requestAnimationFrame(updatePlayingTitleScroll);
  }
}

let artistDiscographyView = null;
function artistReleaseMarkup(release, index, display, expanded) {
  const cover=art(albumArt(release.coverTrack),release.name);
  const type=release.kind==='single'?'Single / EP':release.kind==='compilation'?'Compilation':'Album';
  const detail=`${release.year||'Date unavailable'} · ${type}`;
  if(display==='list')return `<section class="artist-release-list-row" data-release-item="${index}">
    <div class="artist-release-list-head">${cover}<div class="artist-release-list-info"><strong>${esc(release.name)}</strong><small class="muted">${esc(detail)} · ${plural(release.tracks.length,'available song')}</small><div class="artist-release-buttons"><button type="button" class="pill" data-artist-release-play="${index}">▶ Play release</button>${albumReactionControls(artistReleaseGroup(release))}</div></div></div>
    <div class="artist-release-songs">${release.tracks.map((t,i)=>row(t,numLabel(t,i,release.tracks))).join('')}</div></section>`;
  return `<button type="button" class="tile sq artist-release-tile${expanded?' selected':''}" draggable="true" data-artist-release="${index}" aria-expanded="${expanded}" aria-label="${esc(release.name)} · Show available songs">${cover}<b>${esc(release.name)}</b><span class="muted">${esc(detail)}</span></button>`;
}
function paintArtistDiscography() {
  const state=artistDiscographyView,el=$('#artistDiscography');
  if(!state||!el)return;
  const releases=visibleArtistDiscography(state.releases,state.type,state.sort,state.reverse);
  const controls=`<div class="artist-discography-controls" role="group" aria-label="Discography filters">
    <div class="artist-discography-tabs">${[['all','All'],['albums','Albums'],['singles','Singles & EPs']].map(([k,label])=>`<button type="button" class="pill${state.type===k?' on':''}" data-artist-type="${k}" aria-pressed="${state.type===k}">${label}</button>`).join('')}</div>
    <div class="artist-discography-options"><label>Sort by<select aria-label="Sort discography" data-artist-sort><option value="date"${state.sort==='date'?' selected':''}>Release date</option><option value="name"${state.sort==='name'?' selected':''}>Name</option></select></label>
    <button type="button" class="pill artist-sort-reverse" data-artist-reverse title="Reverse ${state.sort==='name'?'name':'release date'} order" aria-label="Reverse discography order" aria-pressed="${state.reverse}">${state.reverse?'↑↓':'↓↑'}</button>
    <div role="group" class="artist-view-toggle" aria-label="Discography view"><button type="button" class="pill${state.display==='grid'?' on':''}" data-artist-display="grid" aria-label="Grid view" aria-pressed="${state.display==='grid'}">▦ Grid</button><button type="button" class="pill${state.display==='list'?' on':''}" data-artist-display="list" aria-label="List view" aria-pressed="${state.display==='list'}">☷ List</button></div></div></div>`;
  const expanded=releases.findIndex(r=>r.key===state.expanded);
  const decades=new Map();
  releases.forEach((r,i)=>{
    const label=Number(r.year)>=1850?`${Math.floor(Number(r.year)/10)*10}s`:'Unknown date';
    if(!decades.has(label))decades.set(label,[]);
    decades.get(label).push({release:r,index:i});
  });
  const body=releases.length?[...decades].map(([decade,rows])=>`<section class="artist-decade-section"><h3 class="artist-decade-heading">${esc(decade)}</h3><div class="artist-releases ${state.display==='grid'?'grid s':'artist-release-list'}">${rows.map(({release:r,index:i})=>artistReleaseMarkup(r,i,state.display,r.key===state.expanded)).join('')}</div></section>`).join(''):empty('No releases in this category.');
  const detail=state.display==='grid'&&expanded>=0?`<div class="artist-release-expanded artist-release-inline" data-release-expanded-index="${expanded}" aria-live="polite"><h3><a class="album-title-link" href="${albumHref(artistReleaseGroup(releases[expanded]),state.name)}">${esc(releases[expanded].name)}</a> <span class="muted">${plural(releases[expanded].tracks.length,'available song')}</span></h3><div class="artist-release-buttons"><button class="pill" type="button" data-artist-release-play="${expanded}">▶ Play release</button>${albumReactionControls(artistReleaseGroup(releases[expanded]))}</div>${releases[expanded].tracks.map((t,i)=>row(t,numLabel(t,i,releases[expanded].tracks))).join('')}</div>`:'';
  const allLink=state.full?`<span class="artist-discography-count">${releases.length} indexed releases · <a class="artist-discography-all" href="#artist/${enc(state.name)}">← Artist overview</a></span>`:
    `<span class="artist-discography-count">${releases.length} shown of ${state.releases.length} indexed releases · <a class="artist-discography-all" href="#artist/${enc(state.name)}/discography">Discography page</a></span>`;
  el.innerHTML=`<div class="artist-section-head"><h2>Discography</h2>${allLink}</div>${controls}${body}${detail}`;
  // The expanded panel belongs to the selected album's grid row, rather than
  // being appended after every album/decade. Applies on mobile and desktop.
  if(expanded>=0&&state.display==='grid'){
    const tile=el.querySelector(`[data-artist-release="${expanded}"]`);
    const panel=el.querySelector('.artist-release-inline');
    if(tile&&panel)insertAlbumDetailBelowRow(tile,panel);
  }
  state.visible=releases;
}
function openArtistImage(src,alt='Artist picture'){
  let dialog=document.getElementById('artistPictureDialog');
  if(!dialog){
    dialog=document.createElement('dialog');dialog.id='artistPictureDialog';dialog.className='artist-image-dialog';
    dialog.innerHTML='<div class="artist-picture-frame"><img alt=""></div>';
    document.body.append(dialog);
    dialog.addEventListener('click',event=>{const rect=dialog.getBoundingClientRect();if(event.target===dialog||(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom))dialog.close();});
  }
  const image=dialog.querySelector('img');image.src=src;image.alt=alt;dialog.showModal();
}
if(typeof document!=='undefined')document.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('.artist-hero-photo')){event.preventDefault();openArtistImage(event.target.src,event.target.alt);}});
// BioScrapper metadata is requested once for the current artist page.
// The existing WASP providers continue to load independently as fallback.
async function loadBioScrapper(name,identity=''){
  try{
    const url='/api/artist-enrichment?name='+encodeURIComponent(name)+(identity?'&identity='+encodeURIComponent(identity):'');
    const response=await fetch(url,{cache:'no-store',signal:detailTimeout(9000)});
    if(!response.ok)throw Error('BioScrapper unavailable');
    const payload=await response.json();
    if(!artistView||artistView.name!==name||parse().a!=='artist')return;
    artistView.bioscrapper=payload.status==='ok'?payload:null;
    artistView.bioscrapperStatus=payload.status;
    artistView.bioscrapperChoices=payload.identities||[];
    const photo=document.querySelector('.artist-hero-photo');
    if(photo&&artistView.bioscrapper?.gallery?.length){photo.src=artistView.bioscrapper.gallery[0].url;photo.alt='Open '+name+' photo gallery';}
    paintArtist();refreshArtistPopular();
  }catch{
    if(artistView?.name===name){artistView.bioscrapper=null;artistView.bioscrapperStatus='unavailable';paintArtist();}
  }
}
function artistPopularFromBioscrapper(ts,ranked){
  if(!Array.isArray(ranked)||!ranked.length)return [];
  const norm=v=>String(v||'').normalize('NFKC').toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const used=new Set(),result=[];
  for(const item of ranked){const title=norm(item?.name);if(!title)continue;
    const track=ts.find(t=>!used.has(t.id)&&norm(t.title)===title);
    if(track){used.add(track.id);result.push(track);}}
  return result;
}
function artistPopularDisplay(v){
  const local=artistPopularTracks(v.tracks||[],10);
  const b=v.bioscrapper;
  // No cross-identity track ranking until WASP has verified mapping for
  // each individual song. Choosing a biography alone is not proof of ownership.
  if(!b||b.status!=='ok'||b.preferred==='wasp'||(!b.merged&&(b.identities||[]).length>1))return {list:local.tracks,ranked:false,hasPlays:local.hasPlays};
  const ranked=artistPopularFromBioscrapper(v.tracks||[],b.sections?.popular_tracks?.data);
  return ranked.length?{list:ranked.slice(0,10),ranked:true,hasPlays:local.hasPlays}:{list:local.tracks,ranked:false,hasPlays:local.hasPlays};
}
function refreshArtistPopular(){
  const v=artistView,root=document.querySelector('.artist-popular');if(!v||!root)return;
  const result=artistPopularDisplay(v),shown=result.list.slice(0,5);
  root.innerHTML=`<div class="artist-section-head"><h2>Popular</h2><small class="muted">${result.ranked?'Last.fm ranking · HIVE play counts':result.hasPlays?'Most played across connected HIVE catalogues':'Available recordings · no confirmed play ranking yet'}</small></div>`+
    (shown.map((t,i)=>`<div class="artist-popular-row">${row(t,i+1)}<span class="artist-popular-count">${result.hasPlays?plural(Math.max(0,Number(t.plays)||0),'HIVE play'):'Available in HIVE'}</span></div>`).join('')||empty('No available songs.'))+
    (result.list.length>5?'<button type="button" class="pill artist-popular-more" data-artist-popular-more>Show more</button>':'');
  const ids=result.list.map(t=>t.id);view.ids=ids.concat((v.tracks||[]).map(t=>t.id).filter(id=>!ids.includes(id)));
}
let galleryDialogIndex=0,galleryDialogItems=[],galleryDialogName='';
function openBioGallery(index=0){
  const images=artistView?.bioscrapper?.gallery||[];if(!images.length)return;
  galleryDialogItems=images;galleryDialogName=artistView.name;galleryDialogIndex=Math.max(0,Math.min(images.length-1,index));
  let dialog=document.getElementById('bioscrapperGalleryDialog');
  if(!dialog){
    dialog=document.createElement('dialog');dialog.id='bioscrapperGalleryDialog';dialog.className='bioscrapper-dialog';
    dialog.innerHTML=`<div class="bioscrapper-gallery-layout"><div class="bioscrapper-gallery-heading"><strong class="bioscrapper-gallery-title"></strong><button type="button" class="pill" data-bioscrapper-close>✕ Close</button></div><div class="bioscrapper-gallery-stage"><button class="bioscrapper-gallery-arrow" type="button" data-bioscrapper-prev aria-label="Previous image"><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18 9 12l6-6"/></svg></span></button><img class="bioscrapper-gallery-main" alt=""><button class="bioscrapper-gallery-arrow" type="button" data-bioscrapper-next aria-label="Next image"><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></span></button></div><div class="bioscrapper-gallery-thumbnails" aria-label="Photo thumbnails"></div></div>`;
    document.body.append(dialog);
    dialog.addEventListener('click',event=>{
      if(event.target===dialog||event.target.closest('[data-bioscrapper-close]'))dialog.close();
      if(event.target.closest('[data-bioscrapper-prev]'))selectBioGallery(-1,true);
      if(event.target.closest('[data-bioscrapper-next]'))selectBioGallery(1,true);
      const thumb=event.target.closest('[data-bioscrapper-photo]');if(thumb)selectBioGallery(Number(thumb.dataset.bioscrapperPhoto));
    });
    dialog.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();selectBioGallery(event.key==='ArrowLeft'?-1:1,true);}});
    // Mouse wheel over thumbnail strip scrolls horizontally, never changes
    // the current photo. The rest of the page retains normal wheel behavior.
    dialog.querySelector('.bioscrapper-gallery-thumbnails').addEventListener('wheel',event=>{
      const strip=event.currentTarget;
      if(strip.scrollWidth<=strip.clientWidth+1)return;
      const delta=Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY;
      if(!delta)return;event.preventDefault();strip.scrollLeft+=delta;
    },{passive:false});
  }
  if(!dialog.open)dialog.showModal();renderBioGallery();
}
function selectBioGallery(index,relative=false){if(!galleryDialogItems.length)return;galleryDialogIndex=((relative?galleryDialogIndex+index:index)+galleryDialogItems.length)%galleryDialogItems.length;renderBioGallery();}
function renderBioGallery(){
  const dialog=document.getElementById('bioscrapperGalleryDialog');if(!dialog?.open)return;
  const chosen=galleryDialogItems[galleryDialogIndex];
  dialog.querySelector('.bioscrapper-gallery-title').textContent=galleryDialogName+' · '+(galleryDialogIndex+1)+'/'+galleryDialogItems.length;
  const image=dialog.querySelector('.bioscrapper-gallery-main');
  image.alt=galleryDialogName+' photo '+(galleryDialogIndex+1);
  // A fixed-size stage prevents portrait/landscape jumps. Animate each
  // completed photo change, including cached images, but honour reduced motion.
  const source=chosen.url;image.onload=()=>{
    if(image.getAttribute('src')!==source)return;
    image.classList.remove('bio-photo-enter');void image.offsetWidth;image.classList.add('bio-photo-enter');
  };image.onerror=()=>image.classList.remove('bio-photo-enter');
  if(image.getAttribute('src')!==source)image.src=source;
  else if(image.complete&&image.naturalWidth)image.onload();
  const thumbs=dialog.querySelector('.bioscrapper-gallery-thumbnails');
  thumbs.innerHTML=galleryDialogItems.map((item,i)=>`<button type="button" data-bioscrapper-photo="${i}" class="${i===galleryDialogIndex?'selected':''}" aria-label="View image ${i+1}"><img src="${esc(item.url)}" loading="lazy" alt=""></button>`).join('');
  thumbs.querySelector('.selected')?.scrollIntoView({inline:'nearest',block:'nearest'});
  // Photos remain locally proxied; the full source link is intentionally hidden.
}
async function fetchArtistsByTag(tag,{limit=9,offset=0}={}){
  const res=await fetch('/api/bioscrapper/tagged?tag='+encodeURIComponent(tag)+'&limit='+limit+'&offset='+offset,{signal:detailTimeout(6500),cache:'no-store'});
  if(!res.ok)throw Error('PollenForager tag lookup unavailable');
  const data=await res.json();return {items:(Array.isArray(data.items)?data.items:[]).filter(x=>x&&typeof x.name==='string'&&x.name),total:Math.max(0,Number(data.total)||0)};
}
async function loadArtistsByTag(tag){
  const current=artistView;if(!current)return;
  const panel=document.getElementById('apanel');if(!panel)return;
  panel.textContent='Finding scraped artists with this tag…';
  try{
    const {items,total}=await fetchArtistsByTag(tag,{limit:9});
    if(artistView!==current||current.tab!=='tags'||!panel.isConnected)return;
    const more=total>9;
    panel.innerHTML=`<button class="pill" type="button" data-artist-tags-back>← All tags</button><h3>${esc(tag)}</h3>`+
      (items.length?`<div class="artist-hero-similar" aria-label="Artists tagged ${esc(tag)}">${items.map(s=>simTile(s)).join('')}${more?`<a class="simtile artist-similar-more" href="#tag/${enc(tag)}"><span class="art round dots" aria-hidden="true">•••</span><b>Show more</b><span class="muted">${total-9} more</span></a>`:''}</div>`:'<p class="muted">No scraped artist with this tag is available.</p>');
  }catch{if(panel.isConnected)panel.innerHTML='<p class="muted">Unable to load saved tag matches.</p>';}
}
async function tagPage(el,tag,page=1){
  noView();renderNav('artists');
  const back=`<a class="back" href="#artists">← All artists</a>`;
  el.innerHTML=`${back}<h1>Artists tagged ${esc(tag)}</h1><p class="muted">Loading…</p>`;
  try{
    const offset=(page-1)*60;
    const {items,total}=await fetchArtistsByTag(tag,{limit:60,offset});
    const parsed=parse(),parts=parsed.arg.split('/');
    if(parsed.a!=='tag'||dec(parts[0])!==tag||Math.max(1,Number(parts[1])||1)!==page)return;
    const maxPage=Math.max(1,Math.ceil(total/60));
    const paging=maxPage>1?`<nav class="artist-tag-pager" aria-label="Tag results pages"><a class="pill" href="#tag/${enc(tag)}/${page-1}" ${page<=1?'aria-disabled="true" tabindex="-1"':''}>Previous</a><span>Page ${page} of ${maxPage}</span><a class="pill" href="#tag/${enc(tag)}/${page+1}" ${page>=maxPage?'aria-disabled="true" tabindex="-1"':''}>Next</a></nav>`:'';
    el.innerHTML=`${back}<h1>Artists tagged ${esc(tag)}</h1><p class="muted">${plural(total,'scraped artist')} · Available WASP artists open their artist pages.</p>`+
      (items.length?`<div class="grid">${items.map(item=>simTile(item,true)).join('')}</div>${paging}`:empty('No scraped artists on this page.'));
  }catch{if(parse().a==='tag')el.innerHTML=`${back}<h1>Artists tagged ${esc(tag)}</h1>`+empty('Unable to load tag matches.');}
}
function artistPage(el, name) {
  const full=arguments[2]===true;
  const group=groupForName(name);
  if(group&&name!==group.master_name){
    location.hash='#artist/'+enc(group.master_name)+(full?'/discography':'');return;
  }
  let ts=getArtistIndex().tracksByNormalized.get(artistIdentity(name)) || [];
  if(!ts.length)ts=[...peerTrackLookup.values()].filter(t=>mergedArtistsOf(t).some(a=>canonicalArtistKey(a,t)===artistIdentity(name)));
  if(!ts.length){el.innerHTML=`<a class="back" href="#artists">← All artists</a>`+empty('Artist not found.');noView();return;}
  // Aggregated HIVE plays on catalogue tracks are already deduplicated during load().
  // When there is no play telemetry, display available songs without claiming
  // unsupported Spotify popularity or fetching another API.
  const popular=artistPopularTracks(ts,10),releases=buildArtistDiscography(
    artistDiscographyTracks(name,currentRich(richState)?richState.items:artistDiscographyCatalogue.length?artistDiscographyCatalogue:tracks,mergedArtistsOf,canonicalArtistKey));
  const allIds=popular.tracks.map(t=>t.id).concat(ts.map(t=>t.id).filter(id=>!popular.tracks.some(t=>t.id===id)));
  view={ids:allIds,label:name,pl:null};
  const preview=popular.tracks.slice(0,5);
  const popularRows=preview.map((t,i)=>`<div class="artist-popular-row">${row(t,i+1)}<span class="artist-popular-count">${popular.hasPlays?plural(Math.max(0,Number(t.plays)||0),'HIVE play'):'Available in HIVE'}</span></div>`).join('');
  const features=featuringArtistPlaylists(name,[...playlists,...userPublicPlaylists,...peerPlaylists,...ownedPlaylistIndex.values()],byId,mergedArtistsOf,canonicalArtistKey).slice(0,12);
  const discGrid=store.get('artistDiscographyDisplay','grid');
  artistDiscographyView={name,releases,full,type:'all',display:discGrid==='list'?'list':'grid',sort:'date',reverse:false,expanded:null,visible:[]};
  const heroImage=artistArt(name);
  el.innerHTML=`<a class="back" href="#artists">← All artists</a>
    <section class="artist-hero-banner artist-hero-expanded" aria-label="${esc(name)} artist"><img class="artist-hero-photo" src="${esc(heroImage)}" alt="Expand ${esc(name)} artist portrait" loading="lazy" tabindex="0" role="button" aria-label="Expand ${esc(name)} artist portrait"/><div class="artist-hero-gradient"></div><div class="artist-banner-content"><span class="artist-badge">Across the HIVE</span><h1>${esc(name)}</h1><span class="artist-banner-counts"><span>${plural(ts.length,'available song')} · ${plural(releases.length,'release')}</span>${sourceIcons(artistSources(name))}</span>${full?'':`<div class="artist-hero-details"><div class="tabs" id="atabs" role="group" aria-label="About ${esc(name)}"></div><div class="apanel" id="apanel" aria-live="polite"></div></div>`}</div></section>
    <div class="artist-hero-actions">${actions(true,{type:'artist',key:name})}</div>
    ${full?'':`<section class="artist-popular"><div class="artist-section-head"><h2>Popular</h2><small class="muted">${popular.hasPlays?'Most played across connected HIVE catalogues':'Available recordings · no confirmed play ranking yet'}</small></div>${popularRows||empty('No available songs.')}${popular.tracks.length>5?`<button type="button" class="pill artist-popular-more" data-artist-popular-more>Show more</button>`:''}</section>`}
    <section class="artist-discography" id="artistDiscography"></section>
    ${full?'':`<section class="artist-featured"><div class="artist-section-head"><h2>Featuring ${esc(name)}</h2></div>${features.length?`<div class="grid s">${features.map(x=>ownedPlaylistIndex.has(x.playlist.id)?`<a class="tile sq artist-featured-owned" href="#userplaylist/${enc(x.playlist.id)}">${ownedPlaylistCover(x.playlist)}<b>${esc(x.playlist.name)}</b><span class="muted">${plural(x.count,'song')} from ${esc(name)}</span></a>`:playlistTile(x.playlist,`${plural(x.count,'song')} from ${name}`)).join('')}</div>`:empty('No available playlists currently feature this artist.')}</section>`}`;
  paintArtistDiscography();
  artistView=full?null:{name,tab:'bio',bio:undefined,similar:undefined,tracks:ts,bioscrapper:null,bioscrapperStatus:'loading'};
  if(!full){paintArtist();loadBio(name);loadSimilar(name);void loadBioScrapper(name);}
}
let artistView = null;
const genreLine = (g) => g.slice(0, 3).map((x) => x.replace(/\b\p{L}/gu, (c) => c.toUpperCase())).join(", ");
const genreCache = {};
// A peer's tracks are playable here, but they are not files hosted by this server.
// Keep this distinction on both Similar Artists views (including the full page).
function artistAvailability(name) {
  const wanted=artistIdentity(name);
  const catalogue=[...detailCatalogue(),...peerTrackLookup.values()];
  let peer=null;
  for (const track of catalogue) {
    const matched=mergedArtistsOf(track).find(a=>canonicalArtistKey(a,track)===wanted);
    if (!matched) continue;
    if (!track.origin || track.origin===primaryPeerOrigin) return {kind:"local", name:displayArtistName(matched,track), origin:track.origin||null};
    if (!peer) peer={kind:"peer",name:displayArtistName(matched,track),origin:track.origin};
  }
  return peer || {kind:"absent",name,origin:null};
}
// tabs: Biography first; Lineup only for bands; Similar artists last
function paintArtist() {
  const v = artistView;
  if (!v || !$("#atabs")) return;
  const tabs = [["bio", "Biography"], ...(v.bio && v.bio.kind === "band" ? [["lineup", "Lineup"]] : []),
    ...(v.bioscrapper?.gallery?.length?[["gallery","Gallery"]]:[]), ["tags","Tags"], ["similar", "Similar artists"]];
  if (!tabs.some(([k]) => k === v.tab)) v.tab = "bio";
  $("#atabs").innerHTML = tabs.map(([k, label]) => `<button type="button" class="tab" data-atab="${k}" aria-pressed="${k === v.tab}">${label}</button>`).join("");
  let html = "";
  if (v.tab === "bio") {
    const b=v.bioscrapper,part=b?.sections?.biography;
    const text=(b?.preferred==='wasp'&&v.bio?.text)?'':(b?.manual_biography||part?.data?.content||part?.data?.summary||part?.data?.text||'');
    const sourceUrl=b?.manual_biography_source||part?.source_url||'';
    const link=/^https:\/\//.test(sourceUrl)?` <a href="${esc(sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a>`:'';
    html=text?`<p class="bio">${esc(text)}${link}</p>`:(v.bio===undefined?`<p class="muted">Loading biography…</p>`:
      v.bio?.text?`<p class="bio">${esc(v.bio.text)} <a href="${esc(v.bio.url)}" target="_blank" rel="noopener">${esc(v.bio.source)}</a></p>`:'<p class="muted">No biography found for this artist.</p>');
    if(v.bioscrapperStatus==='ambiguous')html+='<p class="muted">Multiple performers share this name. Choose an identity below for its biography; songs remain grouped until their identifiers are verified.</p>';
    if(v.bioscrapperStatus==='ambiguous'&&v.bioscrapperChoices?.length)html+=`<div class="bioscrapper-identity-choices">${v.bioscrapperChoices.map(c=>`<button class="pill" data-bioscrapper-identity="${esc(c.id)}" type="button">${esc(c.label)} · ${esc(c.disambiguation||'Identity')}</button>`).join('')}</div>`;
  } else if (v.tab === "lineup") {
    const m = (v.bio && v.bio.members) || [];
    if (m.some((p) => !("image" in p)) && !v.lineupAsked) { v.lineupAsked = true; loadLineup(v.name); }
    html = m.length ? `<div class="artist-hero-lineup" aria-label="All known lineup members">${m.map(memberTile).join("")}</div><p class="muted artist-hero-credit">${plural(m.length,'lineup member')} · Biographical details from available sources.</p>` : `<p class="muted">No lineup information found.</p>`;
  } else if(v.tab==='gallery'){
    const pictures=v.bioscrapper?.gallery||[];
    html=pictures.length?`<div class="bioscrapper-gallery-grid">${pictures.map((item,i)=>`<button type="button" data-bioscrapper-gallery-photo="${i}" aria-label="Open artist photo ${i+1}"><img src="${esc(item.url)}" alt="${esc(v.name)} artist photo" loading="lazy"></button>`).join('')}</div>`:'<p class="muted">No PollenForager gallery is saved for this artist.</p>';
  } else if(v.tab==='tags'){
    const tags=v.bioscrapper?.sections?.tags?.data;
    html=Array.isArray(tags)&&tags.length?`<div class="bioscrapper-tags">${tags.slice(0,50).map(t=>`<button type="button" class="pill" data-artist-tag="${esc(t.name)}">${esc(t.name)}</button>`).join('')}</div>`:(Array.isArray(genreCache[v.name])&&genreCache[v.name].length?`<div class="bioscrapper-tags">${genreCache[v.name].map(tag=>`<span class="pill">${esc(tag)}</span>`).join('')}</div>`:'<p class="muted">No saved artist tags.</p>');
  } else {
    const saved=v.bioscrapper?.sections?.similar_artists?.data;
    const list=(v.bioscrapper?.preferred==='wasp'&&Array.isArray(v.similar)&&v.similar.length)?v.similar:(Array.isArray(saved)&&saved.length?saved:v.similar);
    if (list === undefined) html = `<p class="muted">Loading similar artists…</p>`;
    else if (!list.length) html = `<p class="muted">No similar artists found.</p>`;
    else {
      const more = list.length > 9, shown = more ? list.slice(0, 9) : list;
      html = `<div class="artist-hero-similar" aria-label="Similar artists">${shown.map((s) => simTile(s)).join("")}${more ? `<a class="simtile artist-similar-more" href="#similar/${enc(v.name)}"><span class="art round dots" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></span><b>Show more</b><span class="muted">${list.length - 9} more</span></a>` : ""}</div>`;
    }
  }
  $("#apanel").innerHTML = html;
}
const memberTile = (p) => {
  const inner = `${art(p.image || "", p.name, "round")}<b>${esc(p.name)}</b>${p.role ? `<span class="muted">${esc(p.role)}</span>` : ""}`;
  return p.url ? `<a class="simtile" href="${esc(p.url)}" target="_blank" rel="noopener" title="Open on Wikipedia">${inner}</a>` : `<div class="simtile">${inner}</div>`;
};
function artistInfoEndpoints(name, endpoint) {
  const local = `${endpoint}?name=${enc(name)}`;
  const origins = [...new Set(detailCatalogue().filter(t => t.origin && artistsOf(t).includes(name)).map(t => t.origin))];
  const remote = origins.map(origin => peerResourceUrl(origin, local));
  const hasLocal = detailCatalogue().some(t => !t.origin && artistsOf(t).includes(name));
  return hasLocal ? [local, ...remote] : [...remote, local];
}
async function fetchArtistInfo(name, endpoint) {
  for (const url of artistInfoEndpoints(name, endpoint)) {
    try {
      const r = await fetch(url, { signal: detailTimeout(9000) });
      if (r.ok) return await r.json();
    } catch { /* try another connected source */ }
  }
  return null;
}
async function loadLineup(name) {
  let members = null;
  const details = await fetchArtistInfo(groupForName(name)?.primary_wasp_name||name, "/api/lineup");
  if (details) members = arr(details.members);
  if (!members || !artistView || artistView.name !== name || !artistView.bio) return;
  artistView.bio.members = members;
  paintArtist();
}
function simTile(s, big) {
  const available=artistAvailability(s.name);
  const image = available.kind!=="absent" ? artistArt(available.name,available.origin) : s.image || "";
  const label=available.kind==="local" ? "In your library" : available.kind==="peer" ? "Peer Library" : "Not in the library";
  const inner=`${art(image,s.name,"round")}<b>${sourceTitle(s.name,artistSources(s.name))}</b><span class="muted">${label}</span>`;
  return available.kind!=="absent"
    ? `<a class="${big ? "tile" : "simtile"}" href="#artist/${enc(available.name)}" title="Open ${esc(available.name)}">${inner}</a>`
    : `<button type="button" class="${big ? "tile" : "simtile"}" data-req="${esc(s.name)}" title="Request this artist">${inner}</button>`;
}
async function loadBio(name) {
  let b = null;
  b = await fetchArtistInfo(groupForName(name)?.primary_wasp_name||name, "/api/bio");
  const cur = parse();
  if (!artistView || artistView.name !== name || cur.a !== "artist" || dec(cur.arg) !== name) return; // the page changed while we waited
  artistView.bio = b;
  if (b && b.genres && b.genres.length) { genreCache[name] = b.genres; const g = $("#genre"); if (g) g.textContent = " · " + genreLine(b.genres); }
  paintArtist();
}
// The full Similar Artists page must use the same Docker peer relay as the
// artist detail panel. An empty answer is not final: another peer may have a
// populated recommendation cache even if the first source has none.
async function fetchSimilarArtists(name) {
  for (const url of artistInfoEndpoints(name,"/api/similar")) {
    try {
      const r=await fetch(url,{signal:detailTimeout(11000)});
      if (!r.ok) continue;
      const items=arr((await r.json()).artists).filter(x=>x&&typeof x.name==="string"&&x.name.trim());
      if (items.length) return items;
    } catch { /* retry using the next connected peer */ }
  }
  return [];
}
async function loadSimilar(name) {
  const list=await fetchSimilarArtists(groupForName(name)?.primary_wasp_name||name);
  if (!artistView || artistView.name !== name) return;
  artistView.similar=list;
  paintArtist();
}
// the page with every similar artist
async function similarPage(el, name) {
  noView();
  const back = `<a class="back" href="#artist/${enc(name)}">← Back to artist</a>`;
  el.innerHTML = `${back}<h1 style="margin:0 0 4px">Similar to ${esc(name)}</h1><p class="muted">Loading…</p>`;
  const list=await fetchSimilarArtists(name);
  const cur = parse();
  if (cur.a !== "similar" || dec(cur.arg) !== name) return;
  el.innerHTML = `${back}<h1 style="margin:0 0 4px">Similar to ${esc(name)}</h1><p class="muted" style="margin-top:0">${plural(list.length, "artist")}. Local and peer artists open their artist pages; unavailable artists can be requested.</p>`
    + (list.length ? `<div class="grid">${list.map((s) => simTile(s, true)).join("")}</div>` : empty("No similar artists found."));
}

// Radio: 30+ songs from the same genre (from your library), starting with a song by this artist
async function startRadio(name) {
  if(boundedRadio())return quickStation(name);
  let genres = {};
  try { genres = await (await fetch("/api/genres")).json(); } catch {}
  genres = { ...genres, ...genreCache };
  const { ids, matched } = radioIds(tracks, genres, name);
  if (!ids.length) return;
  startQueue(ids, ids[0], `Radio · ${name}`, null, "radio");
  if (!matched) popup("Radio is mixing your whole library", `We don't have genre information for ${name} yet, or nothing else in the library matches it, so this radio mixes songs from everywhere.`);
}
// Instant track radio creates a temporary queue, never a persistent playlist.
// The exact currently playing track is first; other catalogue songs are
// selected by artist/genre relevance (with a random fallback).
async function startTrackRadio(track=cur()){
  if(!track||!byId[track.id]||track.delisted||track.peer_offline)return false;
  const artist=primaryArtist(track);
  if(boundedRadio())return quickStation(artist,track);
  let genres={};
  try{const r=await fetch('/api/genres',{cache:'no-store'});if(r.ok)genres=await r.json();}catch{}
  genres={...genres,...genreCache};
  const tagged=trackGenres(track,genres);
  if(tagged.length)genres[artist]=[...new Set([...(genres[artist]||[]),...tagged])];
  const candidates=tracks.filter(t=>t&&!t.delisted&&!t.peer_offline&&byId[t.id]);
  const {ids}=radioIds(candidates,genres,artist,{target:30,min:12,seedCount:1,first:track});
  const ordered=[track.id,...ids.filter(id=>id!==track.id)];
  // If this server has no genre metadata, still include other available
  // recordings (including tracks by the same artist) rather than refusing a
  // radio with many songs but only one tagged artist.
  const seen=new Set(ordered);
  for(const candidate of shuffled(candidates)){
    if(ordered.length>=Math.min(12,candidates.length))break;
    if(!seen.has(candidate.id)){seen.add(candidate.id);ordered.push(candidate.id);}
  }
  if(ordered.length===1){popup('Not enough songs','Add more music to your WASP catalogue to make a track radio.');return false;}
  startQueue(ordered,track.id,`Track radio · ${track.title}`,null,'radio');
  return true;
}
window.waspMobileTrackRadio=()=>startTrackRadio(cur());
// "Surprise me" on the front-page slider: a random song and 9 more that follow its genre
async function surpriseMe() {
  if (!tracks.length) return;
  let genres = {};
  try { genres = await (await fetch("/api/genres")).json(); } catch {}
  genres = { ...genres, ...genreCache };
  const known = (t) => artistsOf(t).some((a) => (genres[a] || []).length);
  const withGenre = tracks.filter(known), pool = withGenre.length ? withGenre : tracks;
  const first = pool[Math.floor(Math.random() * pool.length)];
  const seed = artistsOf(first).find((a) => (genres[a] || []).length) || primaryArtist(first);
  const { ids } = radioIds(tracks, genres, seed, { target: 10, min: 10, seedCount: 1, first });
  startQueue(ids, ids[0], `Surprise mix · ${genreLine(genres[seed] || []) || "random songs"}`, null, "radio");
}
const adStats = () => {
  const sum = (k) => tracks.reduce((n, t) => n + (t[k] || 0), 0), out = {};
  if (sum("hearts")) out["heart-count"] = sum("hearts").toLocaleString();
  if (sum("likes")) out["like-count"] = sum("likes").toLocaleString();
  out["song-count"] = tracks.length.toLocaleString();
  return out;
};
window.addEventListener("message", (e) => { // the slider (a sandboxed frame) asks the app to play something
  const f = document.querySelector(".spframe");
  if (f && e.source === f.contentWindow && e.data && (e.data.type === "ad:shuffle" || e.data.type === "wasp:featured-shuffle")) surpriseMe();
});

// v18.0.6: Public, anonymous HIVE Radio. Generates an ephemeral player queue,
// never writes a playlist until an authenticated user explicitly saves it.
let radioMode='artist',radioSession=null,radioKnownGenres={},radioGenresLoaded=false,radioGenresLoading=false;
let radioCount='20',radioCustomCount='20',radioArtist='',radioDecade='1980',radioSelections=new Set(),radioGenrePage=0,radioGenreWheelAt=0;
const RADIO_GENRE_PAGE_SIZE=24;
function boundedRadio(){return radioEnabled&&fastHomeActive&&!fastLegacyRequested;}
let stationGeneration=0,stationGenres=null;
async function stationTracks(params,valid){
  const data=await fastJSON('/api/v19/radio?'+new URLSearchParams(params),{timeout:15000});
  if(!valid())return null;
  const rows=await availableRows(data.items);
  if(!valid())return null;
  saveCollectionRows(rows);
  return rows.map(t=>t.id).filter(id=>byId[id]&&!byId[id].delisted);
}
async function quickStation(name,track=null){
  const serial=++stationGeneration,epoch=accountEpoch,hash=location.hash;
  const valid=()=>serial===stationGeneration&&hash===location.hash&&epoch===accountEpoch&&boundedRadio();
  try{
    let ids=await stationTracks({mode:'artist',artist:name,count:30},valid);
    if(!ids||!valid())return false;
    if(track)ids=[track.id,...ids.filter(id=>id!==track.id)].slice(0,30);
    if(ids.length<12){
      const extra=await stationTracks({mode:'random',count:30},valid);
      if(!extra)return false;
      ids=[...new Set([...ids,...extra])].slice(0,30);
    }
    if(ids.length<(track?2:1))throw Error('No additional playable tracks.');
    startQueue(ids,ids[0],track?'Track radio · '+track.title:'Radio · '+name,null,'radio');
    return true;
  }catch(e){if(valid())popup('Radio unavailable',e.message);return false;}
}
async function fetchRadioGenres(){
  if(boundedRadio()){
    if(radioMode!=='genre'||stationGenres||radioGenresLoading)return;
    radioGenresLoading=true;
    try{stationGenres=(await fastJSON('/api/v19/radio?mode=genres',{timeout:12000})).items;}
    catch{if(parse().a==='radio'&&radioMode==='genre'){const box=$('#radioOptions');if(box)box.textContent='Genres unavailable. Select Genre to retry.';}}
    finally{radioGenresLoading=false;}
    if(stationGenres&&boundedRadio()&&parse().a==='radio'&&radioMode==='genre')radioPage($('#list'));
    return;
  }
  if(radioGenresLoaded||radioGenresLoading)return;
  radioGenresLoading=true;
  try{const r=await fetch('/api/genres');if(r.ok){const g=await r.json();if(g&&typeof g==='object')radioKnownGenres=g;}}
  catch{}finally{radioGenresLoaded=true;radioGenresLoading=false;if(parse().a==='radio')radioPage($('#list'));}
}
function radioGenreOptions(){
  if(boundedRadio())return stationGenres||[];
  const genres=new Set();for(const t of tracks)trackGenres(t,radioKnownGenres).forEach(g=>genres.add(g));
  return [...genres].sort((a,b)=>a.localeCompare(b));
}
function radioOptions(){
  if(radioMode==='artist'){
    return `<div class="radio-artist-picker"><label class="radio-field" for="radioArtist">Artist</label><input id="radioArtist" type="search" role="combobox" aria-autocomplete="list" aria-controls="radioArtistSuggestions" aria-expanded="false" maxlength="160" value="${esc(radioArtist)}" placeholder="Search an artist" autocomplete="off" required><div id="radioArtistSuggestions" class="radio-artist-suggestions" role="listbox" aria-label="Matching artists" hidden></div></div><p class="muted radio-hint">Starts with this artist, then includes available songs from related artists where supported by HIVE metadata.</p>`;
  }
  if(radioMode==='decade')return `<label class="radio-field">Decade<select id="radioDecade"><option value="pre" ${radioDecade==='pre'?'selected':''}>Pre-1960</option>${Array.from({length:Math.floor(new Date().getFullYear()/10)*10/10-1960/10+1},(_,i)=>1960+i*10).map(y=>`<option value="${y}" ${radioDecade===String(y)?'selected':''}>${y}s</option>`).join('')}</select></label><p class="muted radio-hint">Only songs with verified release years are eligible.</p>`;
  if(radioMode==='genre'){
    if(boundedRadio()&&radioGenresLoading)return '<p role="status">Loading available genres…</p>';
    const options=radioGenreOptions();const pages=Math.max(1,Math.ceil(options.length/RADIO_GENRE_PAGE_SIZE));radioGenrePage=Math.min(radioGenrePage,pages-1);
    const visible=options.slice(radioGenrePage*RADIO_GENRE_PAGE_SIZE,(radioGenrePage+1)*RADIO_GENRE_PAGE_SIZE);
    return `<fieldset class="radio-genres"><legend>Choose one or more genres</legend><div class="radio-genre-page" role="group" aria-label="Genre page ${radioGenrePage+1} of ${pages}">${visible.length?visible.map(g=>`<label class="radio-genre-pill${radioSelections.has(g)?' selected':''}"><input type="checkbox" name="radioGenre" value="${esc(g)}" ${radioSelections.has(g)?'checked':''}><span>${esc(g)}</span></label>`).join(''):'<p class="muted">No tagged genres found. Try another mode or refresh the music catalogue.</p>'}</div><div class="radio-genre-pages" role="group" aria-label="Genre pages">${Array.from({length:pages},(_,i)=>`<button type="button" class="radio-genre-dot${i===radioGenrePage?' on':''}" aria-label="Genre page ${i+1}" aria-current="${i===radioGenrePage?'page':'false'}" data-radio-genre-page="${i}"></button>`).join('')}</div></fieldset>`;
  }
  return `<p class="muted radio-hint">All-time most-played tracks from the HIVE's confirmed, deduplicated telemetry. Unavailable catalogue tracks are excluded.</p>`;
}
function radioPage(el){
  if(!el)return;
  void fetchRadioGenres();
  renderNav('radio');renderSub('',null);
  const options=[['artist','Artist'],['genre','Genre'],['decade','Decade'],['top','Top songs']];
  const ids=radioSession?.ids.filter(id=>byId[id]&&!byId[id].peer_offline)||[];
  if(ids.length)view={ids,label:radioSession.label,pl:null};else noView();
  el.innerHTML=`<section class="radio-page"><div class="radio-heading"><img src="/nav-icons/radio.png" alt="" class="radio-logo"><div><span class="eyebrow">WASP · HIVE listening</span><h1>HIVE Radio</h1><p class="muted">Build a music mix from songs currently available across your connected HIVE.</p></div></div>
    <form id="radioBuilder" class="radio-builder">
      <div class="radio-mode-row"><div class="radio-modes" role="group" aria-label="Radio selection">${options.map(([key,title])=>`<button class="radio-mode${radioMode===key?' on':''}" type="button" data-radio-mode="${key}" aria-pressed="${radioMode===key}">${title}</button>`).join('')}</div><div class="radio-selected-genres" id="radioSelectedGenres" aria-label="Selected radio genres" ${radioMode==='genre'?'':'hidden'}></div></div>
      <div class="radio-options" id="radioOptions">${radioOptions()}</div>
      <label class="radio-field radio-count">Songs in radio<select id="radioCount"><option value="20" ${radioCount==='20'?'selected':''}>20 songs</option><option value="30" ${radioCount==='30'?'selected':''}>30 songs</option><option value="50" ${radioCount==='50'?'selected':''}>50 songs</option><option value="custom" ${radioCount==='custom'?'selected':''}>Custom (up to 100)</option></select></label>
      <label class="radio-field radio-custom" id="radioCustomLabel" ${radioCount==='custom'?'':'hidden'}>Custom number<input id="radioCustom" type="number" min="1" max="100" value="${esc(radioCustomCount)}"></label>
      <button class="btn radio-generate" type="submit" id="radioGenerate">Generate radio</button>
      <p class="msg" id="radioError" role="status" aria-live="polite"></p>
    </form>
    <div class="radio-output" id="radioOutput">${radioSession?`<div class="radio-result-head"><div><h2>${esc(radioSession.label)}</h2><p class="muted">${ids.length} available songs in this temporary radio queue · ${radioSession.requested} requested</p></div><div class="radio-actions"><button class="btn" type="button" id="radioPlay" ${!ids.length?'disabled':''}>▶ Play</button><button class="btn ghost" type="button" id="radioSave" ${!ids.length?'disabled':''}>+ Save as playlist</button></div></div>${ids.length?rowHeading()+ids.map((id,i)=>row(byId[id],i+1)).join(''):empty('No available songs for this radio.')}`:''}</div>
  </section>`;
  // The selected genre chips sit beside the mode buttons and allow one-click removal.
  // All controls use the same radioSelections state and underlying checkboxes.
  const genreContainer=el.querySelector('#radioSelectedGenres');
  const paintRadioGenres=()=>{
    if(!genreContainer||radioMode!=='genre')return;
    const selections=[...radioSelections];
    genreContainer.innerHTML=selections.map(genre=>`<button type="button" class="radio-genre-chip" data-selected-genre="${esc(genre)}" aria-label="Remove ${esc(genre)} from radio"><span>${esc(genre)}</span><span class="radio-chip-x" aria-hidden="true">×</span></button>`).join('');
    genreContainer.hidden=!selections.length;
  };
  el.querySelector('#radioOptions').addEventListener('change',event=>{
    if(event.target.matches('input[name="radioGenre"]')){
      event.target.checked?radioSelections.add(event.target.value):radioSelections.delete(event.target.value);
      event.target.closest('.radio-genre-pill')?.classList.toggle('selected',event.target.checked);paintRadioGenres();
    }
  });
  genreContainer.addEventListener('click',event=>{
    const chip=event.target.closest('[data-selected-genre]');if(!chip)return;
    const genre=chip.dataset.selectedGenre;
    const input=[...el.querySelectorAll('input[name="radioGenre"]')].find(x=>x.value===genre);
    if(input){input.checked=false;input.closest(".radio-genre-pill")?.classList.remove("selected");}
    radioSelections.delete(genre);paintRadioGenres();
  });
  el.querySelector('#radioOptions').addEventListener('click',event=>{
    const dot=event.target.closest('[data-radio-genre-page]');if(!dot)return;
    radioGenrePage=Number(dot.dataset.radioGenrePage)||0;radioPage(el);
  });
  // Wheel over the genre pills moves one page per gesture. Keep normal page
  // scrolling at the first/last genre page, and throttle trackpad momentum.
  const genrePage=el.querySelector('.radio-genre-page');
  genrePage?.addEventListener('wheel',event=>{
    if(radioMode!=='genre'||event.ctrlKey)return;
    const delta=Math.abs(event.deltaY)>=Math.abs(event.deltaX)?event.deltaY:event.deltaX;
    if(!delta)return;
    const pageCount=el.querySelectorAll('[data-radio-genre-page]').length;
    const next=Math.max(0,Math.min(pageCount-1,radioGenrePage+(delta>0?1:-1)));
    if(next===radioGenrePage)return;
    const now=Date.now();
    event.preventDefault();
    if(now-radioGenreWheelAt<450)return;
    radioGenreWheelAt=now;
    radioGenrePage=next;radioPage(el);
  },{passive:false});
  paintRadioGenres();
  // Native datalist popups may open beside the input. Use an accessible, limited
  // listbox anchored directly below the search field instead.
  const artistInput=el.querySelector('#radioArtist'),artistBox=el.querySelector('#radioArtistSuggestions');
  if(artistInput&&artistBox){
    let timer,seq=0;
    let names=boundedRadio()?[]:[...new Set(tracks.flatMap(artistsOf).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    let matches=[],selected=-1;
    const close=()=>{clearTimeout(timer);seq++;artistBox.hidden=true;artistBox.innerHTML='';artistInput.setAttribute('aria-expanded','false');artistInput.removeAttribute('aria-activedescendant');selected=-1;};
    const update=(open=true,ready=false)=>{
      const query=artistInput.value.trim().toLocaleLowerCase();
      if(!open||!query){close();return;}
      if(boundedRadio()&&!ready){
        close();const ticket=seq;
        timer=setTimeout(async()=>{
          try{
            const page=await fastJSON('/api/v19/library?kind=artists&q='+enc(query));
            if(ticket!==seq||!artistBox.isConnected)return;
            names=page.items.map(t=>t.name);update(true,true);
          }catch{if(ticket===seq)close();}
        },220);return;
      }
      matches=names.filter(n=>n.toLocaleLowerCase().includes(query)).sort((a,b)=>{
        const aStart=a.toLocaleLowerCase().startsWith(query),bStart=b.toLocaleLowerCase().startsWith(query);
        return Number(bStart)-Number(aStart)||a.localeCompare(b);
      }).slice(0,8);
      if(!matches.length){close();return;}
      selected=-1;
      artistBox.innerHTML=matches.map((n,i)=>`<button type="button" class="radio-artist-option" id="radioArtistOption${i}" role="option" aria-selected="false" data-artist-option="${esc(n)}">${esc(n)}</button>`).join('');
      artistBox.hidden=false;artistInput.setAttribute('aria-expanded','true');
    };
    const choose=(n)=>{artistInput.value=n;radioArtist=n;close();artistInput.focus();};
    artistInput.addEventListener('focus',()=>update());
    artistInput.addEventListener('input',()=>{radioArtist=artistInput.value;update();});
    artistInput.addEventListener('keydown',e=>{
      if(e.key==='Escape'){if(!artistBox.hidden){e.preventDefault();close();}return;}
      if(e.key==='Enter'&&!artistBox.hidden&&selected>=0){e.preventDefault();choose(matches[selected]);return;}
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      if(artistBox.hidden){update();if(artistBox.hidden)return;}
      e.preventDefault();selected=e.key==='ArrowDown'?(selected+1)%matches.length:(selected-1+matches.length)%matches.length;
      artistBox.querySelectorAll('[data-artist-option]').forEach((option,i)=>option.setAttribute('aria-selected',String(i===selected)));
      artistInput.setAttribute('aria-activedescendant',`radioArtistOption${selected}`);
      artistBox.querySelector(`#radioArtistOption${selected}`)?.scrollIntoView({block:'nearest'});
    });
    // Prevent input blur on pointer selection; support touchscreen and mouse.
    artistBox.addEventListener('pointerdown',e=>{if(e.target.closest('[data-artist-option]'))e.preventDefault();});
    artistBox.addEventListener('click',e=>{const option=e.target.closest('[data-artist-option]');if(option)choose(option.dataset.artistOption);});
    artistInput.addEventListener('blur',close);
  }
  el.querySelectorAll('[data-radio-mode]').forEach(b=>b.onclick=()=>{
    const f=el.querySelector('#radioBuilder');if(f){if(f.querySelector('#radioArtist'))radioArtist=f.querySelector('#radioArtist').value.trim();radioDecade=f.querySelector('#radioDecade')?.value||radioDecade;/* radioSelections persists across genre pages */}
    radioMode=b.dataset.radioMode;radioPage(el);
  });
  el.querySelector('#radioCount').onchange=e=>{radioCount=e.target.value;el.querySelector('#radioCustomLabel').hidden=radioCount!=='custom';};
  el.querySelector('#radioBuilder').onsubmit=async e=>{
    e.preventDefault();const btn=el.querySelector('#radioGenerate'),message=el.querySelector('#radioError');
    const count=radioCount==='custom'?Number(el.querySelector('#radioCustom').value):Number(radioCount);
    if(!Number.isInteger(count)||count<1||count>100){message.textContent='Custom radio size must be between 1 and 100.';return;}
    radioCustomCount=String(count);if(el.querySelector('#radioArtist'))radioArtist=el.querySelector('#radioArtist').value.trim();
    radioDecade=el.querySelector('#radioDecade')?.value||radioDecade;
    /* radioSelections persists across genre pages */
    if(radioMode==='artist'&&!radioArtist){message.textContent='Choose an artist.';return;}
    if(boundedRadio()&&radioMode==='genre'&&radioSelections.size>100){message.textContent='Choose up to 100 genres.';return;}
    if(radioMode==='genre'&&!radioSelections.size){message.textContent='Choose at least one genre.';return;}
    btn.disabled=true;message.textContent='Selecting eligible songs from HIVE…';
    try{
      let selection;
      if(boundedRadio()){
        const serial=++stationGeneration,epoch=accountEpoch;
        const valid=()=>btn.isConnected&&serial===stationGeneration&&epoch===accountEpoch&&parse().a==='radio'&&boundedRadio();
        const params={mode:radioMode,count};
        if(radioMode==='artist'){
          params.artist=radioArtist;
          const related=await Promise.race([fetchSimilarArtists(radioArtist).catch(()=>[]),new Promise(r=>setTimeout(()=>r([]),1200))]);
          if(!valid())return;
          params.similar=JSON.stringify(related.map(a=>a.name.trim()).filter(n=>n&&n.length<=200).slice(0,24));
        }
        if(radioMode==='genre')params.genres=JSON.stringify([...radioSelections]);
        if(radioMode==='decade')params.decade=radioDecade;
        const ids=await stationTracks(params,valid);
        if(!ids||!valid())return;
        selection={ids,available:ids.length,requested:count,limited:ids.length<count};
        startup.add('radio','station-ready');
      }else{
      let similar=[],top=[];
      if(radioMode==='artist')similar=(await fetchSimilarArtists(radioArtist)).map(x=>x.name);
      if(radioMode==='top'){
        const response=await fetch('/api/radio/top',{cache:'no-store'});
        if(!response.ok)throw Error('All-time HIVE telemetry is unavailable. Try again later.');top=arr(await response.json());
      }
      selection=createRadioSelection({tracks,mode:radioMode,artist:radioArtist,decade:radioDecade==='pre'?'pre':Number(radioDecade),selectedGenres:[...radioSelections],knownGenres:radioKnownGenres,similarArtists:similar,topTracks:top,count});
      }
      const selected=radioMode==='artist'?radioArtist:radioMode==='decade'?(radioDecade==='pre'?'Pre-1960':radioDecade+'s'):radioMode==='genre'?[...radioSelections].join(' + '):'All-time top songs';
      radioSession={...selection,label:'HIVE Radio · '+selected,created:Date.now()};
      if(!selection.ids.length){radioPage(el);popup('No matching songs','No currently available HIVE tracks match this selection. Try a different artist, genre or decade.');return;}
      startQueue(selection.ids,selection.ids[0],radioSession.label,null,'radio');
      radioPage(el);
      if(selection.limited)popup('Limited HIVE availability',`You requested ${count} songs, but only ${selection.available} matching songs are available right now. You can expand HIVE by connecting more WASP servers. If you own a server, sign in and check Account Settings → Publish for contributing a server link.`);
    }catch(error){message.textContent=error.message||'Unable to generate radio.';}finally{if(btn.isConnected)btn.disabled=false;}
  };
  const play=el.querySelector('#radioPlay');if(play)play.onclick=()=>{
    const playable=radioSession?.ids.filter(id=>byId[id]&&!byId[id].peer_offline)||[];
    if(playable.length)startQueue(playable,playable[0],radioSession.label,null,'radio');
  };
  const save=el.querySelector('#radioSave');if(save)save.onclick=async()=>{
    if(requireUserForPlaylist())return;
    const p={name:('Radio · '+radioSession.label.replace(/^HIVE Radio · /,'').slice(0,42)+' · '+new Date().toLocaleDateString()+' '+makeId().slice(0,4)).slice(0,80),tracks:radioSession.ids};
    save.disabled=true;save.textContent='Saving songs…';
    try{
      const refs=await registerPlaylistTracks(p);
      const response=await postJSON('/api/user/playlists/copy',{name:p.name,tracks:refs});const data=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(data.error||'Could not save your radio as a playlist.');
      if(!boundedRadio())await load();
      location.hash='#userplaylist/'+enc(data.id);popup('Playlist saved',`Saved ${refs.length} radio songs to your account. Audio files have not been copied or deleted.`);
    }catch(error){popup('Could not save radio',error.message||'Please retry.');}finally{save.disabled=false;save.textContent='+ Save as playlist';}
  };
}

// Owned playlists share one cover rendering path for details, cards, and the editor.
// A missing cover is rendered as a 3 x 3 grid of nine album artworks.
// Track removals are in-memory until Save. Navigating away or refreshing discards them.
function initOwnedTrackEditor(el,p,original){
  let draft=[...original], history=[];const toolbar=el.querySelector('#playlistDraftToolbar');
  const list=el.querySelector('#ownedTrackList'),count=el.querySelector('#playlistDraftCount');
  const undo=el.querySelector('#playlistUndo'),save=el.querySelector('#playlistCommit'),error=el.querySelector('#playlistDraftError');
  const dupButton=el.querySelector('#playlistDuplicateScan'),dupPanel=el.querySelector('#playlistDuplicatePanel');
  const changed=()=>draft.length!==original.length||draft.some((id,i)=>id!==original[i]);
  const duplicates=()=>duplicateCandidates(draft,byId);
  function paintDuplicates(){
    const groups=duplicates();dupButton.textContent=groups.length?`Possible duplicates (${groups.length})`:'Find duplicates';
    if(dupPanel.hidden)return;
    dupPanel.innerHTML=`<div class="playlist-dup-title"><h3>Possible duplicate tracks</h3><p class="muted">Suggestions only. Similar titles by overlapping artists can be different recordings. Review each before removal.</p></div>`+
      (groups.length?groups.map((g,index)=>`<div class="playlist-dup-group"><b>Group ${index+1}</b><p class="muted">${g.map(i=>`#${i+1}: ${esc(byId[draft[i]]?.title||'Unavailable')} — ${esc(artistLine(byId[draft[i]]||{}))}`).join(' · ')}</p><div class="playlist-dup-controls"><label>Candidate to remove <select aria-label="Duplicate candidate to remove">${g.map(i=>`<option value="${i}">#${i+1} ${esc(byId[draft[i]]?.title||'Track')}</option>`).join('')}</select></label><button class="btn ghost" type="button" data-dup-remove>Stage removal</button><button class="btn ghost" type="button" data-dup-undo ${history.length?'':'disabled'}>↶ Undo</button></div></div>`).join(''):'<p class="muted">No possible duplicates found in this playlist.</p>');
  }
  function stageRemoval(index){if(!Number.isInteger(index)||index<0||index>=draft.length)return;history.push({index,ref:draft[index]});if(history.length>5)history.shift();draft.splice(index,1);error.textContent='';paint();}
  function undoRemoval(){const last=history.pop();if(!last)return;draft.splice(last.index,0,last.ref);error.textContent='';paint();}
  dupButton.onclick=()=>{dupPanel.hidden=!dupPanel.hidden;dupButton.setAttribute('aria-expanded',String(!dupPanel.hidden));paintDuplicates();};
  dupPanel.onclick=e=>{if(e.target.closest('[data-dup-undo]'))return undoRemoval();if(e.target.closest('[data-dup-remove]')){const group=e.target.closest('.playlist-dup-group');stageRemoval(Number(group.querySelector('select').value));}};
  function paint(){
    list.innerHTML=draft.map((id,i)=>{
      const t=byId[id],available=t&&!t.peer_offline;
      return `<div class="owned-track-line"><button type="button" class="owned-remove" data-remove-index="${i}" title="Remove ${esc(t?.title||'track')}" aria-label="Remove ${esc(t?.title||'track')} from playlist">×</button>${available?row(t,i+1):`<div class="owned-missing-track"><span class="muted">${i+1}.</span> <span><b>${esc(t?.title||'Unavailable track')}</b>${t?.artist?`<small class="muted"> · ${esc(t.artist)}</small>`:''}${t?.album?`<small class="muted"> · ${esc(t.album)}</small>`:''} <small class="muted">Unavailable</small></span>${!t?.title||!t?.artist?`<span class="owned-recovery-inputs"><input data-recovery-title placeholder="Song title" aria-label="Song title" maxlength="200"><input data-recovery-artist placeholder="Artist" aria-label="Artist" maxlength="200"></span>`:""}<span class="owned-recovery-actions"><button type="button" class="btn ghost" data-recover="search" data-ref="${esc(id)}">Search song</button><button type="button" class="btn ghost" data-recover="request" data-ref="${esc(id)}">Request</button></span><div data-recover-result="${esc(id)}" class="muted"></div></div>`}</div>`;
    }).join('')||empty('This playlist is empty. Add music using + in the player.');
    toolbar.hidden=!changed();count.textContent=`${original.length-draft.length} removal${original.length-draft.length===1?'':'s'} pending`;
    undo.disabled=!history.length;view.ids=draft.filter(id=>byId[id]&&!byId[id].peer_offline);paintDuplicates();markRows();
  }
  list.onclick=async e=>{
    const action=e.target.closest('[data-recover]');if(action){e.preventDefault();e.stopPropagation();if(changed()){popup('Save or undo changes','Save or undo pending track removals before searching for replacements.');return;}
      const ref=action.dataset.ref,t=byId[ref],mode=action.dataset.recover;const target=action.closest('.owned-missing-track').querySelector('[data-recover-result]');
      const missingRow=action.closest('.owned-missing-track'),title=missingRow.querySelector('[data-recovery-title]')?.value.trim(),artist=missingRow.querySelector('[data-recovery-artist]')?.value.trim();if((!t?.title||!t?.artist)&&(!title||!artist)&&mode!=='reload'){target.textContent='Enter the song title and artist first. This older playlist reference has no saved metadata.';return;}
      action.disabled=true;target.textContent=mode==='search'?'Searching connected peers…':'Submitting request…';
      try{
        if(mode==='reload'){await load();render();return;}
        const call=async(payload)=>{const res=await fetch('/api/user/playlist-track-search',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({playlist_id:p.id,ref,title,artist,...payload})});const j=await res.json();if(!res.ok)throw Error(j.error||'Unable to search');return j;};
        if(mode==='replace'){await call({replace:action.dataset.candidate});await load();render();return;}
        if(mode==='request'){const j=await call({request:true});target.textContent=j.in_library?'Song found in the catalogue. Use Search song.':j.requested?'Request added.':'Already requested.';return;}
        let offset=0,checked=0,reachable=0,j={candidates:[]};do{j=await call({deep:true,offset});checked+=Number(j.refreshed||0);reachable+=Number(j.reachable||0);offset=j.nextOffset;target.textContent=`Searching connected peers… ${checked}/${j.totalPeers||0}`;}while(offset!=null&&checked<100&&target.isConnected);
        if(!target.isConnected)return;
        const candidates=arr(j.candidates);target.innerHTML=`<small>Checked ${checked} connected peer(s); ${reachable} answered. Matches use catalogue metadata, not audio playback checks.</small>`+(candidates.length?candidates.map(c=>`<div>${esc(c.title)} · ${esc(c.artist)} · ${c.peer?'Peer':'Local'} <button type="button" class="btn ghost" data-recover="${c.existing?'reload':'replace'}" data-ref="${esc(ref)}" data-candidate="${esc(c.id)}">${c.existing?'Reload playlist':'Use this song'}</button></div>`).join(''):`<div>No alternate catalogue match found. Try again later or request the song.</div>`);
      }catch(e){target.textContent=e.message;}finally{action.disabled=false;}return;
    }
    const b=e.target.closest('[data-remove-index]');if(!b)return;
    e.preventDefault();e.stopPropagation();const index=Number(b.dataset.removeIndex);
    if(!Number.isInteger(index)||index<0||index>=draft.length)return;
    stageRemoval(index);
  };
  undo.onclick=undoRemoval;
  save.onclick=async()=>{
    if(!changed())return;save.disabled=true;error.textContent='';
    const pending=document.createElement('div');pending.className='playlist-save-progress';pending.setAttribute('role','status');pending.setAttribute('aria-live','polite');pending.innerHTML='<img src="/assets/playlist-loading.gif" alt="" aria-hidden="true"><span>Saving playlist songs…</span>';toolbar.append(pending);await new Promise(requestAnimationFrame);
    try{
      const r=await fetch(`/api/user/playlists/${enc(p.id)}/tracks`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({tracks:draft})});
      const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Unable to save playlist tracks.');
      original=[...draft];history=[];paint();popup('Playlist saved','Your track removals were saved. The songs remain in their original storage.');
    }catch(e){error.textContent=e.message||'Save failed.';}finally{pending.remove();save.disabled=false;}
  };
  paint();
}

function albumCollage9(p) {
  const covers=[], seen=new Set();
  for (const raw of p.tracks||[]) {
    const ref=typeof raw==='object'?(raw.ref||raw.track_id||raw.id):raw;
    const t=byId[ref]||peerTrackLookup.get(ref);
    if (!t) continue;
    const u=albumArt(t);
    if (u && !seen.has(u)) {seen.add(u);covers.push({url:u,label:albumName(t)||t.title||'?'});}
    if (covers.length===9) break;
  }
  if (!covers.length) return `<span class="playlist-cover-empty" aria-label="No album artwork"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13M9 9l12-2M5 21a4 3 0 1 0 0-6 4 3 0 0 0 0 6zm12-2a4 3 0 1 0 0-6 4 3 0 0 0 0 6z" fill="currentColor"/></svg></span>`;
  return `<span class="playlist-album-collage" aria-label="Nine album covers from playlist songs">${Array.from({length:9},(_,i)=>{const cover=covers[i%covers.length];return `<i class="album-grid-tile" data-letter="${esc(cover.label.charAt(0).toUpperCase())}"><img loading="lazy" alt="" ${imageSource(cover.url)}></i>`;}).join('')}</span>`;
}
function ownedPlaylistCover(p){
  const fallback=albumCollage9(p);
  const source=playlistCoverUrl(p);
  if(!source)return fallback;
  return `<span class="owned-cover-image"><img class="playlist-cover" loading="lazy" src="${esc(source)}" alt="${esc(p.name)} cover" onerror="this.parentElement.hidden=true;this.parentElement.nextElementSibling.hidden=false"></span><span class="owned-cover-fallback" hidden>${fallback}</span>`;
}

function playlistPending(modal,busy,message='Saving playlist changes…'){
  const status=modal?.querySelector('[data-playlist-saving]');if(!status)return;
  status.hidden=!busy;
  status.querySelector('[data-saving-caption]').textContent=message;
  modal.setAttribute('aria-busy',String(Boolean(busy)));
}
function openEditPlaylist(p){
  document.getElementById('editOwnedPlaylistDlg')?.remove();
  const modal=document.createElement('dialog');
  modal.id='editOwnedPlaylistDlg';modal.className='playlist-edit-dialog';
  modal.innerHTML=`<div class="playlist-edit-modal-content">
    <div class="playlist-edit-modal-header"><h2>Edit playlist</h2><button class="playlist-modal-close" type="button" id="closePlaylistEdit" aria-label="Close">×</button></div>
    <div class="playlist-edit-preview">${ownedPlaylistCover(p)}</div>
    <div class="playlist-edit-line"><div><span class="playlist-edit-label">Name</span><strong>${esc(p.name)}</strong></div><button class="btn ghost" type="button" id="changePlaylistName">Change name</button></div>
    <label class="playlist-rename hidden" id="playlistRename">New name<input id="editPlaylistName" maxlength="80" value="${esc(p.name)}"></label>
    <div class="playlist-cover-options"><strong>Playlist image</strong><p class="muted playlist-cover-note">By default, your cover displays nine album artworks in a 3 × 3 grid.</p>
      <div class="playlist-cover-choice-actions"><button type="button" class="btn ghost" id="useAlbumGrid">Use album-art grid</button><button type="button" class="btn ghost" id="chooseTrackCover" aria-expanded="false" aria-controls="playlistCoverTrackPicker">Choose from playlist tracks</button></div>
      <div id="playlistCoverTrackPicker" class="playlist-cover-track-picker hidden"><label for="playlistCoverTrackSearch">Find artwork in this playlist</label><input id="playlistCoverTrackSearch" type="search" autocomplete="off" placeholder="Search song, artist or album"><div id="playlistCoverTrackChoices" class="playlist-cover-track-choices" role="group" aria-label="Playlist track artwork"></div><p id="playlistCoverTrackSelected" class="muted" aria-live="polite"></p></div></div>
    <label class="playlist-upload-label">Upload a custom image<input type="file" id="editPlaylistCover" accept="image/jpeg,image/png,image/webp"></label>
    <label class="playlist-choice playlist-public-choice"><input type="checkbox" id="editPlaylistPublic" ${p.is_public?'checked':''}>Public playlist</label>
    <div class="playlist-save-progress" data-playlist-saving hidden role="status" aria-live="polite"><img src="/assets/playlist-loading.gif" alt="" aria-hidden="true"><span data-saving-caption>Saving playlist changes…</span></div><p id="editPlaylistMsg" class="msg err" role="alert"></p>
    <div class="playlist-edit-actions"><button class="btn ghost" type="button" id="cancelPlaylistEdit">Cancel</button><button class="btn" type="button" id="savePlaylist">Save changes</button></div>
    <div class="playlist-delete-zone"><p class="muted">Deleting removes only this playlist and its cover; songs and source files are never deleted.</p><button type="button" class="btn danger" id="deleteOwnedPlaylist">Delete playlist</button></div>
  </div>`;
  document.body.append(modal);modal.showModal();
  const fileInput=modal.querySelector('#editPlaylistCover');
  const preview=modal.querySelector('.playlist-edit-preview');
  const msg=modal.querySelector('#editPlaylistMsg');
  let previewUrl=null, selectedTrack=null, forceGrid=p.cover_mode==='mosaic'||!p.cover_url;
  const chooser=modal.querySelector('#playlistCoverTrackPicker');
  const search=modal.querySelector('#playlistCoverTrackSearch');
  const choices=modal.querySelector('#playlistCoverTrackChoices');
  const selectedCaption=modal.querySelector('#playlistCoverTrackSelected');
  // These are only tracks belonging to this playlist; never offer the entire
  // HIVE catalogue or a custom URL as a selected cover source.
  const coverTracks=(p.tracks||[]).map(raw=>{
    const ref=typeof raw==='object'?(raw.ref||raw.track_id||raw.id):raw;
    const track=byId[ref]||peerTrackLookup.get(ref);
    return track?{ref,track,src:albumArt(track)}:null;
  }).filter(Boolean);
  function renderChoices(){
    const q=search.value.trim().toLocaleLowerCase();
    const matches=coverTracks.filter(x=>!q||[x.track.title,x.track.artist,x.track.album].some(v=>String(v||'').toLocaleLowerCase().includes(q)));
    choices.innerHTML=matches.slice(0,72).map(x=>`<button type="button" class="playlist-cover-track-option${selectedTrack?.ref===x.ref?' selected':''}" data-cover-ref="${esc(x.ref)}" aria-pressed="${selectedTrack?.ref===x.ref}"><img src="${esc(x.src)}" loading="lazy" alt=""><span><b>${esc(x.track.title||'Untitled track')}</b><small>${esc(x.track.artist||'Unknown artist')}</small></span></button>`).join('')||'<p class="muted">No matching playlist tracks with artwork available.</p>';
    selectedCaption.textContent=matches.length>72?`Showing 72 of ${matches.length} matches. Refine your search to find another track.`:'';
  }
  function renderPreview(){
    if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
    if(fileInput.files[0]){previewUrl=URL.createObjectURL(fileInput.files[0]);preview.innerHTML=`<img class="playlist-cover" src="${esc(previewUrl)}" alt="Cover preview">`;return;}
    if(selectedTrack){preview.innerHTML=`<img class="playlist-cover" src="${esc(selectedTrack.src)}" alt="Selected song artwork preview">`;return;}
    preview.innerHTML=forceGrid?albumCollage9(p):ownedPlaylistCover(p);
  }
  modal.querySelector('#chooseTrackCover').onclick=()=>{
    chooser.classList.toggle('hidden');const shown=!chooser.classList.contains('hidden');
    modal.querySelector('#chooseTrackCover').setAttribute('aria-expanded',String(shown));
    if(shown){renderChoices();search.focus();}
  };
  search.oninput=renderChoices;
  choices.onclick=e=>{
    const button=e.target.closest('[data-cover-ref]');if(!button)return;
    const found=coverTracks.find(t=>t.ref===button.dataset.coverRef);if(!found)return;
    selectedTrack=found;fileInput.value='';forceGrid=false;msg.textContent='';renderChoices();renderPreview();
    selectedCaption.textContent=`Selected artwork from: ${found.track.title||'Untitled track'}`;
  };
  fileInput.onchange=()=>{if(fileInput.files[0]){selectedTrack=null;forceGrid=false;}renderChoices();renderPreview();};
  modal.querySelector('#useAlbumGrid').onclick=()=>{fileInput.value='';selectedTrack=null;forceGrid=true;renderPreview();renderChoices();};
  modal.querySelector('#changePlaylistName').onclick=()=>{modal.querySelector('#playlistRename').classList.toggle('hidden');modal.querySelector('#editPlaylistName').focus();};
  modal.addEventListener('close',()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);modal.remove();},{once:true});
  modal.querySelector('#closePlaylistEdit').onclick=()=>modal.close();
  modal.querySelector('#cancelPlaylistEdit').onclick=()=>modal.close();
  modal.querySelector('#savePlaylist').onclick=async()=>{
    const save=modal.querySelector('#savePlaylist');const name=modal.querySelector('#editPlaylistName').value.trim();
    if(!name){msg.textContent='Playlist name cannot be empty.';return;}
    const file=fileInput.files[0];
    if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)){msg.textContent='Choose a JPEG, PNG or WebP under 5 MB.';return;}
    save.disabled=true;msg.textContent='';playlistPending(modal,true);await new Promise(requestAnimationFrame);
    try{
      let coverFile=file;
      if(selectedTrack&&!file){
        // The browser retrieves the image already displayed for this playlist
        // track and uploads only image bytes (not the audio) to WASP's existing
        // authenticated cover endpoint. A failed cross-origin art read is not
        // silently replaced by the wrong image.
        let response;
        try{response=await fetch(selectedTrack.src,{mode:'cors',credentials:'omit'});}catch{throw Error('Artwork cannot be read from this peer. Connect the peer relay or upload the artwork manually.');}
        if(!response.ok)throw Error(`Track artwork is not available (HTTP ${response.status}).`);
        const type=(response.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
        if(!['image/jpeg','image/png','image/webp'].includes(type))throw Error('Selected track has no usable JPEG, PNG or WebP artwork.');
        const blob=await response.blob();if(!blob.size||blob.size>5*1024*1024)throw Error('Selected track artwork must be under 5 MB.');
        coverFile=blob;
      }
      if(coverFile){const r=await fetch(`/api/user/playlists/${enc(p.id)}/cover`,{method:'PUT',headers:{'content-type':coverFile.type},body:coverFile});if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Cover upload failed.');}
      const r=await fetch(`/api/user/playlists/${enc(p.id)}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({name,is_public:modal.querySelector('#editPlaylistPublic').checked,cover_mode:coverFile?'copied':forceGrid?'mosaic':'copied'})});
      if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Unable to save.');
      modal.close();await load();location.hash='#userplaylist/'+enc(p.id);render();popup('Playlist updated','Your changes were saved.');
    }catch(e){msg.textContent=e.message||'Unable to save.';}finally{save.disabled=false;playlistPending(modal,false);}
  };
  modal.querySelector('#deleteOwnedPlaylist').onclick=async()=>{
    const button=modal.querySelector('#deleteOwnedPlaylist');
    if(button.dataset.confirm!=='yes'){button.dataset.confirm='yes';button.textContent='Confirm: delete this playlist only';msg.textContent='Click again to permanently delete this playlist. Your music files will stay intact.';return;}
    button.disabled=true;playlistPending(modal,true,'Deleting playlist…');await new Promise(requestAnimationFrame);
    try{const r=await fetch(`/api/user/playlists/${enc(p.id)}`,{method:'DELETE'});if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Delete failed.');
      modal.close();location.hash='#user/private';await load();popup('Playlist deleted','Only the playlist was deleted. Your songs have not been affected.');
    }catch(e){msg.textContent=e.message;button.disabled=false;}finally{playlistPending(modal,false);}
  };
}

// Resolve covers relative to the server that owns the playlist, not the viewer's
// origin. Public user playlists expose /art/user-playlist/<id>; system playlists
// expose cover_v and serve their custom cover from /art/playlist?id=<id>.
function playlistCoverUrl(p) {
  if (p.cover_mode === 'mosaic') return '';
  const raw=String(p.cover_url || p.image || '').trim();
  if (raw) {
    try {
      const u=new URL(raw,p.origin || location.origin);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        if (p.origin && (u.origin===new URL(p.origin).origin || u.pathname.startsWith('/art/')))
          return peerResourceUrl(p.origin,u.pathname+u.search);
        return u.href;
      }
    } catch {}
  }
  // Only the server-managed playlist collection uses the /art/playlist route.
  // User playlists use /art/user-playlist and supply their own cover_url.
  if (p.cover_v && !p.user_id && !p.username && p.kind !== 'user') {
    const rawId=String(p.id || '').startsWith((p.origin || '') + '|')
      ? String(p.id).slice(p.origin.length + 1) : String(p.id || '');
    const origin=p.origin || location.origin;
    return p.origin ? peerResourceUrl(p.origin,`/art/playlist?id=${enc(rawId)}&v=${enc(p.cover_v)}`) : `${origin}/art/playlist?id=${enc(rawId)}&v=${enc(p.cover_v)}`;
  }
  return '';
}
// Always leave a cover-sized fallback in the DOM. This is important for older
// peers, missing R2 objects and mixed-content-blocked HTTP artwork: the tile
// still has an image area and its hover Play control remains accessible.
function mosaic(p) {
  return ownedPlaylistCover(p);
}

// Public user-playlist owner links are separate anchors, not nested within
// the playlist link. Remote peer owners open on their own WASP origin.
function userProfileHref(p) {
  if(!/^[0-9a-f-]{36}$/i.test(String(p.user_id||'')))return '';
  if(!p.origin)return '#profile/'+enc(p.user_id);
  try{const url=new URL(p.origin,location.origin);
    if(!['http:','https:'].includes(url.protocol))return '';
    return url.origin===location.origin?'#profile/'+enc(p.user_id):url.origin+'/#profile/'+enc(p.user_id);
  }catch{return '';}
}
// A playlist tile: the picture opens the playlist; the round play button plays it.
function playlistTile(p, subtext, {showOwner=false}={}) {
  const n = p.track_count??p.tracks.filter((i) => byId[i]).length;
  const href=userProfileHref(p),owner=esc(p.username||'Unknown user');
  const footer=showOwner?`<span class="muted playlist-owner-caption">by ${href?`<a class="playlist-owner-link" href="${esc(href)}" aria-label="View ${owner}'s public profile">${owner}</a>`:`<span>${owner}</span>`} · ${esc(plural(p.track_count??arr(p.tracks).length,'song'))}</span>`:'';
  return `<div class="tile sq pltile"><div class="covwrap"><a class="covlink" href="#playlist/${enc(p.id)}" aria-label="Open ${esc(p.name)}">${mosaic(p)}</a><span class="fabcell"><button type="button" class="fab" data-playpl="${esc(p.id)}" aria-label="Play ${esc(p.name)}"><svg class="fill" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg></button></span></div><a class="ttl" href="#playlist/${enc(p.id)}"><b>${esc(p.name)}</b>${showOwner?'':`<span class="muted">${esc(subtext || plural(n, "song"))}</span>`}</a>${footer}</div>`;
}
function playlistGrid(el, recent) {
  let l = playlists.filter((p) => !query || p.name.toLowerCase().includes(query));
  if (recent) l = [...l].sort((x, y) => (y.updated_at || y.created_at) - (x.updated_at || x.created_at));
  noView();
  if(recent)renderRecentBatches(el,l,p=>playlistTile(p),"No playlists yet.",{gridClass:"mobile-playlist-grid"});
  else {
    const combined=[...l,...userPublicPlaylists.filter(p=>!query||p.name.toLowerCase().includes(query))];
    combined.sort((a,b)=>Number(b.created_at||0)-Number(a.created_at||0)||String(b.id).localeCompare(String(a.id)));
    renderPlaylistPages(el,combined,p=>playlistTile(p,'',{showOwner:!!p.username}),"No playlists yet.");
  }
}

// Most hearted / liked / disliked: artists and playlists
function reactedArtists(el, tab) {
  // Entity reactions are local to this WASP host and may refer to artists
  // from connected peers. Do not require a local track or the removed libNames helper.
  const rows = Object.keys(entity.artist).map((n) => ({ n, c: entity.artist[n][tab] || 0 }))
    .filter((x) => x.c > 0 && (!query || x.n.toLowerCase().includes(query)))
    .sort((x, y) => y.c - x.c || x.n.localeCompare(y.n)).slice(0, LIMIT[tab]);
  noView();
  el.innerHTML = rows.length ? `<p class="muted" style="margin:0 0 12px">Top ${LIMIT[tab]} ${TABS[tab].toLowerCase()} artists</p><div class="grid">${rows.map((x) =>
    `<a class="tile" href="#artist/${enc(x.n)}">${art(artistArt(x.n), x.n)}<b>${esc(x.n)}</b><span class="muted">${plural(x.c, tab.slice(0, -1))}</span></a>`).join("")}</div>`
    : empty("Nothing here yet. Artists show up once someone reacts to them on their page.");
}
function allRatedPlaylists() {
  const all = new Map();
  // Prefer currently available playlists for accurate artwork and playback links.
  for (const p of ratedPlaylistCache) if (p?.id) all.set(p.id, { ...p, tracks: arr(p.tracks) });
  for (const p of [...playlists, ...userPublicPlaylists, ...peerPlaylists]) if (p?.id) all.set(p.id, p);
  return [...all.values()];
}
function lookupReactedPlaylist(key) {
  return ownedPlaylistIndex.get(key) || allRatedPlaylists().find(p=>p.id===key);
}
function reactedPlaylists(el, tab) {
  const rows = allRatedPlaylists().map((p) => ({ p, c: ecount("playlist", p.id)[tab] || 0 }))
    .filter((x) => x.c > 0 && (!query || x.p.name.toLowerCase().includes(query)))
    .sort((x, y) => y.c - x.c || x.p.name.localeCompare(y.p.name)).slice(0, LIMIT[tab]);
  noView();
  el.innerHTML = rows.length ? `<p class="muted" style="margin:0 0 12px">Top ${LIMIT[tab]} ${TABS[tab].toLowerCase()} playlists</p><div class="grid s">${rows.map((x) => playlistTile(x.p, plural(x.c, tab.slice(0, -1)))).join("")}</div>`
    : empty("Nothing here yet. Playlists show up once someone reacts to them on their page.");
}

// On playlist detail pages keep the original Heart icon + word, with
// icon-only thumbs-up and thumbs-down. All votes belong to this server.
function playlistReactControls(p) {
  const type='playlist',key=p.id,c=ecount(type,key),m=mine['p:'+key]||{};
  const heart=`<span class="rc"><button type="button" class="circ tip${m.heart?' on':''}" data-ent="playlist" data-key="${esc(key)}" data-r="heart" aria-label="Heart playlist" aria-pressed="${!!m.heart}"><svg><use href="#i-heart"/></svg></button><small>${c.hearts||0}</small></span>`;
  return `<span class="rcircles playlist-ratings" role="group" aria-label="Heart and rate playlist" data-type="playlist" data-key="${esc(key)}">${heart}${starsMarkup(type,key)}</span>`;
}

function playlistHero(p,ids,subtitle,{owned=false}={}){
 // Use the same source-aware cover and failure fallback as playlist cards.
 const cover=mosaic(p);
 return `<div class="playlist-detail-hero"><div class="playlist-detail-cover">${cover}</div><h1>${esc(p.name)}</h1><p class="muted">${esc(subtitle)}</p><div class="playlist-detail-actions">${playlistReactControls(p)}${owned?'':`<button class="btn playlist-copy" data-copy-playlist="${esc(p.id)}" title="Copy playlist to your account" aria-label="Copy playlist">＋ Copy to my playlists</button>`}</div></div>`;
}
function playlistPage(el, id) {
  const remote=peerPlaylists.find(p=>p.id===id) || playlists.find(p=>p.id===id && p.origin) || ratedPlaylistCache.find(p=>p.id===id && p.origin);
  const user=userPublicPlaylists.find(p=>p.id===id) || ratedPlaylistCache.find(p=>p.id===id && p.kind==='user');
  if(remote||user){
    const p=remote||user;
    const ids=arr(p.tracks).map(i=>{if(!p.origin)return i;const raw=String(i);if(raw.startsWith("peer:"))return raw;const remoteId=raw.startsWith(p.origin+"|")?raw.slice(p.origin.length+1):raw;return byId[p.origin+"|"+remoteId]?p.origin+"|"+remoteId:remoteId;}).filter(i=>byId[i]);
    noView();
    const target=remote?(p.origin===primaryPeerOrigin?"server":"peer"):"users";
    el.innerHTML=`<a class="back" href="#playlists/${target}">← Playlists</a>${playlistHero(p,ids,remote?(p.origin===primaryPeerOrigin?"Server playlist":"Peer playlist"):"Public user playlist")}<div class="playlist-consistent-table playlist-public-tracks" aria-label="Playlist tracks">${ids.map((i,n)=>row(byId[i],n+1)).join("")||empty("Songs are not available from this server.")}</div>`;
    view={ids,label:p.name,pl:p};return;
  }
  const p = playlists.find((x) => x.id === id);
  if (!p) { el.innerHTML = `<a class="back" href="#playlists">← All playlists</a>` + empty("Playlist not found."); noView(); return; }
  const l = p.tracks.map((i) => byId[i]).filter(Boolean);
  view = { ids: l.map((t) => t.id), label: `Playlist “${p.name}”`, pl: p.id };
  el.innerHTML = `<a class="back" href="#playlists">← All playlists</a>
    ${playlistHero(p,l.map(t=>t.id),plural(l.length,"song"))}
    <div class="playlist-consistent-table playlist-public-tracks" aria-label="Playlist tracks">${l.map((t, i) => row(t, i + 1, "", true)).join("")}</div>`;
}

// ---------- requests ----------
const KIND = { song: "Song", artist: "Artist", album: "Album", playlist: "Playlist" };
let prefill = "", flash = "", reqKind = "song", picked = null, sugg = [], active = -1, seq = 0, timer = 0;

function prefillRequest(name) { reqKind = "artist"; prefill = name; location.hash = "#request/new"; }
function popup(title, text) { $("#msgT").textContent = title; $("#msgP").textContent = text; $("#msgDlg").showModal(); $("#msgOk").focus(); }

async function requestQueue(el) {
  noView();
  el.innerHTML = `<p class="muted">Loading the queue…</p>`;
  let list = [];
  try { list = arr(await (await fetch("/api/requests")).json()); } catch {}
  const cur = parse();
  if (cur.a !== "request" || cur.arg.split("/")[0] !== "") return;
  const note = flash ? `<p class="msg" role="status">${esc(flash)}</p>` : ""; flash = "";
  const sub = (r) => r.kind === "song" ? [r.artist, r.album].filter(Boolean).join(" · ") : r.kind === "album" ? r.artist
    : r.kind === "artist" && r.matched_local!=null ? `${r.matched_local} local · ${r.matched_peer||0} on peers` : r.kind === "playlist" ? (r.total ? `${r.url?.includes("deezer.com")?"Deezer":"Spotify"} playlist · ${r.total}${r.partial ? "+" : ""} songs${r.matched != null ? ` · ${r.matched_local??r.matched} already here${r.matched_peer?` · ${r.matched_peer} found in peer servers`:''}` : ""}` : `${r.url?.includes("deezer.com")?"Deezer":"Spotify"} playlist`) : "";
  el.innerHTML = note + (list.length ? list.map((r, i) =>
    `<div class="qline"><span class="n muted">${i + 1}</span>${art(r.image, r.title, "lg")}<span class="t">${esc(r.title)}<small>${esc(sub(r))}${r.remote?' · <span title="Requested on a connected WASP server">HIVE peer</span>':''}</small></span><span class="chip">${KIND[r.kind]}</span></div>`).join("")
    : empty(`The queue is empty. <a href="#request/new">Request something</a>.`));
}

// Previous requests: what has been added already, by kind
async function requestPrevious(el, third) {
  noView();
  const kinds = { songs: "song", albums: "album", artists: "artist", playlists: "playlist" }, names = { songs: "Songs", albums: "Albums", artists: "Artists", playlists: "Playlists" };
  const key = has(kinds, third) ? third : "songs";
  const pills = Object.entries(names).map(([k, v]) => `<a class="tab" href="#request/previous${k === "songs" ? "" : "/" + k}"${k === key ? ' aria-current="page"' : ""}>${v}</a>`).join("");
  el.innerHTML = `<div class="tabs" role="group" aria-label="Previous requests by kind" style="margin-bottom:16px">${pills}</div><p class="muted">Loading…</p>`;
  let list = [];
  try { list = arr(await (await fetch("/api/requests/history")).json()); } catch {}
  const cur = parse();
  if (cur.a !== "request" || cur.arg.split("/")[0] !== "previous") return;
  const rows = list.filter((r) => r.kind === kinds[key]);
  const lower = (s) => String(s).toLowerCase();
  const link = (r) => {
    if (r.kind === "playlist") return playlists.some((p) => p.id === r.playlist_id) ? `#playlist/${enc(r.playlist_id)}` : "";
    if (r.kind === "artist") { const n = tracks.flatMap(artistsOf).find((a) => lower(a) === lower(r.title)); return n ? `#artist/${enc(n)}` : ""; }
    if (r.kind === "album") { const t = tracks.find((x) => lower(albumName(x)) === lower(r.title)); return t ? `#album/${enc(primaryArtist(t))}/${enc(albumName(t))}` : ""; }
    return "";
  };
  const sub = (r) => r.kind === "song" ? [r.artist, r.album].filter(Boolean).join(" · ") : r.kind === "album" ? r.artist : "";
  const body = rows.length ? rows.map((r, i) => {
    const when = new Date(r.done_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    const inner = `<span class="n muted">${i + 1}</span>${art(r.image, r.title, "lg")}<span class="t">${esc(r.title)}<small>${esc(sub(r))}</small></span><span class="chip">${r.local_completion?'Completed locally':'Completed'} ${esc(when)}</span>`;
    const href = link(r);
    return href ? `<a class="qline" href="${href}" style="color:inherit;text-decoration:none">${inner}</a>` : `<div class="qline">${inner}</div>`;
  }).join("") : empty(`No ${names[key].toLowerCase()} have been added from requests yet.`);
  el.innerHTML = `<div class="tabs" role="group" aria-label="Previous requests by kind" style="margin-bottom:16px">${pills}</div>${body}`;
}

// Spotify's official search requires optional server-side API credentials.
let spotifySearchTimer=0,spotifySearchSeq=0,spotifySearchHits=[],playlistSearchProvider='deezer';
async function searchSpotifyPlaylists() {
  const input=$("#spotifyPlaylistSearch"), area=$("#spotifyPlaylistResults");
  if(!input||!area)return;
  const q=input.value.trim(),token=++spotifySearchSeq;
  if(q.length<2){area.innerHTML="";return;}
  area.innerHTML='<p class="muted">Searching '+(playlistSearchProvider==='deezer'?'Deezer':'Spotify')+'…</p>';
  try {
    const provider=playlistSearchProvider;
    const r=await fetch("/api/"+provider+"/search-playlists?q="+enc(q));
    const j=await r.json();
    if(token!==spotifySearchSeq||provider!==playlistSearchProvider||!$("#spotifyPlaylistResults"))return;
    if(!r.ok){area.innerHTML=`<p class="muted spotify-error">${esc(j.error||"Playlist search is unavailable.")}</p>`;return;}
    spotifySearchHits=Array.isArray(j)?j:[];
    area.innerHTML=spotifySearchHits.length?spotifySearchHits.map((p,i)=>
      `<button type="button" class="spotify-result" data-spotify-choice="${i}">${art(p.image,p.title)}<span class="t"><b>${esc(p.title)}</b><small>${esc(p.sub||(provider==='deezer'?"Deezer playlist":"Spotify playlist"))}</small></span></button>`).join("")
      :'<p class="muted">No matching playlists. You can still paste a link.</p>';
  } catch {if(token===spotifySearchSeq&&$("#spotifyPlaylistResults"))area.innerHTML='<p class="muted">Playlist search could not connect. Paste a link instead.</p>';}
}
$("#list").addEventListener("input",e=>{
  if(e.target.id!=="spotifyPlaylistSearch")return;
  clearTimeout(spotifySearchTimer);
  spotifySearchTimer=setTimeout(searchSpotifyPlaylists,350);
});
$("#list").addEventListener("click",e=>{
  const choice=e.target.closest("[data-spotify-choice]");
  if(!choice)return;
  const p=spotifySearchHits[Number(choice.dataset.spotifyChoice)];
  if(!p||!(/^https:\/\/open\.spotify\.com\/playlist\/[A-Za-z0-9]+$/.test(p.url)||/^https:\/\/www\.deezer\.com\/playlist\/\d+$/.test(p.url)))return;
  $("#rq").value=p.url;onType();
  $("#spotifyPlaylistResults").innerHTML=`<p class="muted">Selected: ${esc(p.title)}</p>`;
});

$('#list').addEventListener('click',e=>{
  const provider=e.target.closest('[data-playlist-provider]');if(!provider)return;
  playlistSearchProvider=provider.dataset.playlistProvider;
  spotifySearchSeq++;spotifySearchHits=[];clearTimeout(spotifySearchTimer);
  $('#list').querySelectorAll('[data-playlist-provider]').forEach(b=>b.setAttribute('aria-pressed',String(b===provider)));
  const results=$('#spotifyPlaylistResults'),input=$('#spotifyPlaylistSearch');if(results)results.innerHTML='';
  if(input?.value.trim().length>=2)void searchSpotifyPlaylists();
});
function requestForm(el) {
  noView();
  const pl = reqKind === "playlist";
  el.innerHTML = `<form class="reqform" id="reqForm" autocomplete="off">
    <p class="muted" style="margin-top:0">Ask for a song, artist, album or a Spotify/Deezer playlist. Requests wait in the queue until they are added.</p>
    <div class="tabs" role="group" aria-label="What are you requesting?">${Object.entries(KIND).map(([k, v]) =>
      `<button type="button" class="tab" data-kind="${k}" aria-pressed="${k === reqKind}">${v}</button>`).join("")}</div>
    ${pl ? `<div class="spotify-search-block"><label class="muted" for="spotifyPlaylistSearch">Search public playlists</label>
      <div class="tabs" role="group" aria-label="Playlist source"><button type="button" class="tab" data-playlist-provider="deezer" aria-pressed="${playlistSearchProvider==='deezer'}">Deezer · No key</button><button type="button" class="tab" data-playlist-provider="spotify" aria-pressed="${playlistSearchProvider==='spotify'}">Spotify</button></div>
      <input id="spotifyPlaylistSearch" type="search" autocomplete="off" placeholder="Search by playlist name or artist" maxlength="80" aria-describedby="spotifySearchHelp">
      <p id="spotifySearchHelp" class="muted">Choose a result to fill the playlist link below.</p>
      <div id="spotifyPlaylistResults" class="spotify-results" role="status" aria-live="polite"></div></div>` : ""}
    <div class="combo">
      <label for="rq" class="muted">${pl ? "Spotify or Deezer playlist link" : `Search for a ${KIND[reqKind].toLowerCase()}`}</label>
      <input id="rq" type="text" ${pl ? "" : 'role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="rqList"'} placeholder="${pl ? "Paste a public Spotify or Deezer playlist URL" : "Start typing a name"}" maxlength="200" style="width:100%;margin-top:6px">
      <ul id="rqList" class="sugg hidden" role="listbox" aria-label="Suggestions"></ul>
    </div>
    <div id="rqPick"></div>
    <button class="btn" id="rqGo" type="submit" disabled>Add to queue</button>
  </form>`;
  picked = null; sugg = []; active = -1;
  if (prefill) { $("#rq").value = prefill; prefill = ""; onType(); }
}
function onType() {
  const v = $("#rq").value.trim();
  picked = null; $("#rqPick").innerHTML = "";
  if (reqKind === "playlist") { $("#rqGo").disabled = !v; return; }
  $("#rqGo").disabled = true; clearTimeout(timer);
  if (v.length < 2) { closeList(); return; }
  const my = ++seq;
  timer = setTimeout(async () => {
    let r;
    try { r = await (await fetch(`/api/suggest?type=${reqKind}&q=${enc(v)}`)).json(); } catch { r = {}; }
    if (my !== seq || !$("#rq")) return;
    sugg = Array.isArray(r) ? r : [];
    showList(sugg, Array.isArray(r) ? "No matches. Try a different spelling." : "Search is unavailable right now.");
  }, 250);
}
function showList(items, none) {
  const ul = $("#rqList"); active = -1;
  ul.innerHTML = items.length ? items.map((s, i) =>
    `<li role="option" id="rqo${i}" data-i="${i}" aria-selected="false">${art(s.image, s.title)}<span class="t">${esc(s.title)}<small>${esc(s.sub)}</small></span></li>`).join("")
    : `<li class="none" role="presentation">${esc(none)}</li>`;
  ul.classList.remove("hidden"); $("#rq").setAttribute("aria-expanded", "true");
}
function closeList() {
  const ul = $("#rqList"); if (!ul) return;
  ul.classList.add("hidden"); $("#rq").setAttribute("aria-expanded", "false"); $("#rq").removeAttribute("aria-activedescendant");
}
function setActive(i) {
  document.querySelectorAll("#rqList li[role=option]").forEach((li, k) => li.setAttribute("aria-selected", k === i));
  active = i;
  const li = $("#rqo" + i);
  if (li) { $("#rq").setAttribute("aria-activedescendant", "rqo" + i); li.scrollIntoView({ block: "nearest" }); }
}
function onKey(e) {
  if (reqKind === "playlist") return;
  const open = !$("#rqList").classList.contains("hidden") && sugg.length;
  if (e.key === "ArrowDown" && open) { e.preventDefault(); setActive((active + 1) % sugg.length); }
  else if (e.key === "ArrowUp" && open) { e.preventDefault(); setActive((active - 1 + sugg.length) % sugg.length); }
  else if (e.key === "Enter" && open && active >= 0) { e.preventDefault(); choose(active); }
  else if (e.key === "Escape") closeList();
}
function choose(i) {
  const s = sugg[i]; if (!s) return;
  picked = s; $("#rq").value = s.title; closeList();
  $("#rqPick").innerHTML = `<div class="pick">${art(s.image, s.title, "lg")}<span class="t">${esc(s.title)}<small>${esc(s.sub)}</small></span><span class="chip">${KIND[reqKind]}</span></div>`;
  $("#rqGo").disabled = false;
}
async function sendRequest() {
  const body = reqKind === "playlist" ? { kind: "playlist", url: $("#rq").value.trim() } : picked ? { kind: reqKind, id: String(picked.id) } : null;
  if (!body) return;
  const go = $("#rqGo"); go.disabled = true; go.textContent = "Adding…";
  let r, j = {};
  try {
    r = await fetch("/api/request", { method: "POST", headers: { "content-type": "application/json", "X-Visitor": vid }, body: JSON.stringify(body) });
    j = await r.json();
  } catch { r = { ok: false }; j = { error: "Couldn't reach the server. Try again." }; }
  go.textContent = "Add to queue"; go.disabled = false;
  if (r.ok) { flash = `Added to the queue${j.position ? ` — you're number ${j.position}` : ""}.`; location.hash = "#request"; return; }
  if (j.code === "in_queue") popup("Already in the queue", "This has already been requested and is waiting in the queue.");
  else if (j.code === "in_library") popup("Already in the library", "This is already here. Search for it, or look under Recently added.");
  else popup("Couldn't add your request", j.error || "Something went wrong.");
}
$("#list").addEventListener("input", (e) => { if (e.target.id === "rq") onType(); });
$("#list").addEventListener("keydown", (e) => { if (e.target.id === "rq") onKey(e); });
$("#list").addEventListener("submit", (e) => { if (e.target.id === "reqForm") { e.preventDefault(); sendRequest(); } });
$("#list").addEventListener("mousedown", (e) => { const li = e.target.closest("#rqList li[role=option]"); if (li) { e.preventDefault(); choose(+li.dataset.i); } });
document.addEventListener("click", (e) => { if (!e.target.closest(".combo")) closeList(); });
$("#msgOk").addEventListener("click", () => $("#msgDlg").close());

// ---------- playback + queue ----------
const shuffled = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cur = () => byId[audio.dataset.id];

// A playing playlist can come from this server, a public user, or a connected peer.
// Preserve its playable track references when playback begins: remote IDs are already
// namespaced by origin, and another server may reuse the same numeric track ID.
let playlistScope = null;
function rememberPlaybackQueue(force=false) {
  if(!queue.length||qi<0)return;
  const now=Date.now();if(!force&&now-lastQueueSave<1800)return;
  lastQueueSave=now;
  const position=queueRestored&&!audio.src?resumePosition:(Number(audio.currentTime)||0);
  const snapshot=makeQueueSnapshot({queue,qi,qLabel,playlistScope,ctxPl,shufKind,repeat,left,counted,position},now);
  if(snapshot)try{sessionStorage.setItem(QUEUE_KEY,JSON.stringify(snapshot));}catch{/* storage may be disabled */}
}
function restorePlaybackQueue() {
  // Only on initial catalogue boot: never replace an actively playing queue when
  // a peer sync or catalogue poll reloads the library in the same tab.
  if(queue.length)return;
  let snapshot;try{snapshot=parseQueueSnapshot(sessionStorage.getItem(QUEUE_KEY));}catch{return;}
  const restored=recoverQueueSnapshot(snapshot,byId);if(!restored)return;
  queue=restored.ids;qLabel=snapshot.label||'Restored queue';ctxPl=snapshot.contextId||null;
  playlistScope=restored.scope;shufKind=snapshot.shuffle||'';repeat=snapshot.repeat||0;
  left=snapshot.left||0;counted=restored.counted;resumePosition=restored.position;
  qi=queue.indexOf(restored.current);queueRestored=true;
  // Set the player display and Up next, but never set audio.src or call play().
  play(restored.current,{restored:true,position:restored.position,counted:restored.counted,left,queueIndex:restored.index});
  try{upOpen=sessionStorage.getItem('wasp:upnext-open:v1820')==='1';paintPanels();}catch{}
  paintRepeat();
}
function resumeRestoredPlayback() {
  if(!queueRestored||!cur()||audio.src)return false;
  if(cur()?.delisted){queueRestored=false;routeNotice("Delisted on this WASP server.");return true;}
  queueRestored=false;
  beginRoute(cur(),resumePosition);
  rememberPlaybackQueue(true);
  return true;
}
function findPlaylist(pl) {
  if (!pl) return null;
  if (typeof pl === "object") return pl;
  return [...playlists, ...peerPlaylists, ...userPublicPlaylists].find(p => p.id === pl) || null;
}
function startQueue(ids, id, label, pl, kind = "") {
  ids=ids.filter(trackId=>byId[trackId]&&!byId[trackId].delisted);
  if(!ids.length){popup('No playable tracks','Every matching track is delisted or unavailable on this WASP server.');return;}
  if(!ids.includes(id))id=ids[0];
  collectionAction++;
  const source = findPlaylist(pl);
  playlistScope = source ? {
    id: source.id,
    name: source.name,
    ids: ids.filter(trackId => !!byId[trackId]),
  } : null;
  queue = [...ids]; qLabel = label; ctxPl = pl; shufKind = kind; queueRestored=false; resumePosition=0; play(id);
}
const mediaUrl = (t, path) => (t && t.origin ? peerResourceUrl(t.origin,path) : path);
// HIVE Smart Routing: browser-observed health only; no music bytes are probed or cached.
const routingHealth=new Map();
const routeOrigin=t=>t.origin?(peerCanonicalOrigins.get(registeredPeerOrigin(t.origin))||registeredPeerOrigin(t.origin)): '';
let playbackRoute=null,routeSerial=0,routeTimer=0,routingIntent=false;
const routeClock=()=>Date.now();
function routeHealth(origin){return routingHealth.get(origin)||{};}
function routeScore(t,now=routeClock(),random=Math.random){
  const h=routeHealth(routeOrigin(t));
  const preferred=primaryPeerOrigin&&registeredPeerOrigin(t.origin)===primaryPeerOrigin?0:!t.origin?10:18;
  return preferred+(t.peer_offline?450:0)+Math.min(100,(Number(h.latency)||0)/20)+Math.min(100,(Number(h.listeners)||0)*3)+(h.failedUntil>now?180:0)+random()*26;
}
function routeCandidates(t){
  const group=routeRecordingIndex.get(routeRecordingKey(t))||routeCatalogue.get(t.id)||[t];
  const unique=new Map();for(const source of [t,...group])if(samePlayableRecording(t,source))unique.set(routeIdentity(source),source);
  // Canonical aliases of one peer must not masquerade as redundant origins.
  const candidates=new Map();for(const source of unique.values()){
    const origin=source.origin?(peerCanonicalOrigins.get(registeredPeerOrigin(source.origin))||registeredPeerOrigin(source.origin)):'';
    const key=origin+'|'+(source.remote_id||source.id);
    if(!candidates.has(key))candidates.set(key,source);
  }
  return [...candidates.values()].map(source=>({source,score:routeScore(source)})).sort((a,b)=>a.score-b.score).slice(0,6).map(x=>x.source);
}
let routeDemandLast=0,routeDemandBusy=false;
async function refreshRouteDemand(sources){
  if(sources.length<2||routeDemandBusy||routeClock()-routeDemandLast<60000)return;
  routeDemandBusy=true;routeDemandLast=routeClock();
  const origins=[...new Map(sources.filter(t=>t.origin).map(t=>[routeOrigin(t),t])).values()].slice(0,4);
  const get=async base=>{try{const r=await fetch(base+'/api/active-streams?routing=1',{signal:AbortSignal.timeout(3500),cache:'no-store'});const d=r.ok?await r.json():null;return Array.isArray(d?.sources)?d.sources:null;}catch{return null;}};
  try{
    const values=await Promise.all([get(''),...origins.map(t=>get(peerResourceUrl(t.origin,'')))]);
    const local=values[0];
    if(local){for(const t of sources){const o=routeOrigin(t),demand=local.filter(r=>(r.origin?(peerCanonicalOrigins.get(registeredPeerOrigin(r.origin))||registeredPeerOrigin(r.origin)):'')===o).reduce((n,r)=>n+Math.max(0,Number(r.listeners)||0),0);routingHealth.set(o,{...routeHealth(o),localDemand:demand,listeners:demand});}}
    origins.forEach((t,i)=>{const rows=values[i+1];if(!rows)return;const o=routeOrigin(t),h=routeHealth(o);const own=rows.filter(r=>!r.origin).reduce((n,r)=>n+Math.max(0,Number(r.listeners)||0),0);routingHealth.set(o,{...h,listeners:(h.localDemand||0)+own});});
  }finally{routeDemandBusy=false;}
}
function clearRouteTimer(){clearTimeout(routeTimer);routeTimer=0;}
function routeNotice(message){const el=$('#routeStatus');if(el)el.textContent=message;}
function routeUrl(t){return mediaUrl(t,'/audio/'+enc(t.remote_id||(t.origin&&String(t.id).startsWith(t.origin+'|')?String(t.id).slice(t.origin.length+1):t.id)));}
function armRouteTimer(route,delay=10000){
  clearRouteTimer();if(!route||!routingIntent)return;
  const serial=route.serial,attempt=route.attempt;
  routeTimer=setTimeout(()=>{if(playbackRoute?.serial===serial&&playbackRoute.attempt===attempt&&routingIntent&&!audio.ended)recoverRoute('Stream timed out');},delay);
}
function startRouteSource(route,position){
  if(playbackRoute!==route||!routingIntent)return;
  clearRouteTimer();const source=route.sources[route.index];if(!source)return;
  route.source=source;route.attempt++;route.measured=false;route.started=routeClock();route.resume=Math.max(0,Number(position)||0);route.lastTime=route.resume;
  route.loading=true;route.switching=true;const attempt=route.attempt;
  audio.src=routeUrl(source);
  const completeMetadata=()=>{
    if(playbackRoute!==route||route.attempt!==attempt||!route.loading||audio.readyState<1)return;
    if(route.resume>0){try{audio.currentTime=Math.min(route.resume,Number.isFinite(audio.duration)?Math.max(0,audio.duration-.25):route.resume);}catch{}}
    route.loading=false;
  };
  route.onMetadata=completeMetadata;
  audio.play().catch(error=>{
    if(playbackRoute!==route||route.attempt!==attempt)return;
    if(error?.name==='NotAllowedError'){routingIntent=false;clearRouteTimer();routeNotice('Press play to continue.');return;}
    if(error?.name!=='AbortError')recoverRoute('Playback source unavailable');
  });
  armRouteTimer(route);
}
function recoverRoute(reason){
  const route=playbackRoute;if(!route||!routingIntent||route.exhausted)return;
  const position=route.loading?route.resume:(audio.seeking?Number(audio.currentTime)||route.lastTime:route.lastTime);
  const origin=routeOrigin(route.source),h=routeHealth(origin);
  routingHealth.set(origin,{...h,failedUntil:routeClock()+120000});clearRouteTimer();
  if(route.index+1<route.sources.length){route.index++;routeNotice('HIVE: switching source…');startRouteSource(route,position);return;}
  // One bounded retry even if no mirror exists; never skip or loop endlessly.
  if(!route.retried){route.retried=true;routeNotice('HIVE: reconnecting…');startRouteSource(route,position);return;}
  route.exhausted=true;routingIntent=false;audio.pause();routeNotice(reason+'. Press play to retry.');
}
function beginRoute(t,position=0){
  if(t?.delisted){routeNotice('Delisted on this WASP server.');return;}
  clearRouteTimer();routingIntent=true;routeNotice('');
  playbackRoute={serial:++routeSerial,attempt:0,sources:routeCandidates(t),index:0,retried:false,exhausted:false,lastTime:position,source:null,loading:true};
  startRouteSource(playbackRoute,position);
  void refreshRouteDemand(playbackRoute.sources);
}
audio.addEventListener('loadedmetadata',()=>playbackRoute?.onMetadata?.());
audio.addEventListener('playing',()=>{
  const route=playbackRoute;if(!route||!routingIntent)return;
  route.onMetadata?.();route.switching=false;clearRouteTimer();
  const origin=routeOrigin(route.source),h=routeHealth(origin),latency=Math.max(0,routeClock()-route.started);
  if(!route.measured){routingHealth.set(origin,{...h,latency:h.latency?(h.latency*.75+latency*.25):latency,failedUntil:0});route.measured=true;}routeNotice(route.index||route.retried?'HIVE: playback recovered.':'');
});
audio.addEventListener('waiting',()=>{if(playbackRoute&&routingIntent&&!routeTimer)armRouteTimer(playbackRoute);});
audio.addEventListener('stalled',()=>{if(playbackRoute&&routingIntent&&!routeTimer)armRouteTimer(playbackRoute);});
audio.addEventListener('error',()=>{if(audio.error&&playbackRoute&&routingIntent)recoverRoute('No available playback source');});
audio.addEventListener('seeking',()=>{const route=playbackRoute;if(route&&!route.loading){route.lastTime=Number(audio.currentTime)||0;if(routingIntent&&!routeTimer)armRouteTimer(route);}});
audio.addEventListener('seeked',()=>{if(playbackRoute&&routingIntent&&audio.readyState>=3)clearRouteTimer();});
audio.addEventListener('timeupdate',()=>{const route=playbackRoute;if(route&&!route.loading&&Number.isFinite(audio.currentTime)){
  if(!audio.seeking&&audio.currentTime>route.lastTime+.1)clearRouteTimer();route.lastTime=audio.currentTime;}});
audio.addEventListener('play',()=>{if(playbackRoute){routingIntent=true;if(!playbackRoute.exhausted&&!routeTimer&&audio.readyState<3)armRouteTimer(playbackRoute);}});
audio.addEventListener('pause',()=>{if(playbackRoute&&!playbackRoute.switching&&!audio.error&&!audio.ended){routingIntent=false;clearRouteTimer();}});
function play(id,opts={}) {
  if(!opts.restored&&boundedRadio())stationGeneration++;
  const t = byId[id];
  if (!t) return;
  if(t.delisted){popup('Playback unavailable','This song or one of its artists is delisted on this WASP server.');return;}
  qi = opts.restored&&queue[opts.queueIndex]===id?opts.queueIndex:queue.indexOf(id);
  if (qi < 0) { queue = [id]; qi = 0; }
  audio.dataset.id=id;
  if(opts.restored){counted=!!opts.counted;left=Number(opts.left)||0;resumePosition=Math.max(0,Number(opts.position)||0);}
  else {counted=false;left=repeat?repeat-1:0;resumePosition=0;queueRestored=false;
    // Only a user playback action may start streaming; restore never autoplays.
    beginRoute(t);}
  // Peer listens count on this WASP instance without altering the peer's files.
  // Keep the earlier stream active only until the new audio begins playing.
  $("#pc").innerHTML = art(albumArt(t), albumName(t) || t.title, "lg");
  $("#pc").setAttribute("draggable","true");
  $("#pt").textContent = t.title;
  requestAnimationFrame(updatePlayingTitleScroll);
  $("#pa").textContent = artistLine(t);
  const names=[...new Set(artistsOf(t).flatMap(n=>String(n).split(',').map(x=>x.trim())).filter(Boolean).map(n=>displayArtistName(n,t)))];$("#pa").href=names.length===1?'#artist/'+enc(names[0]):'#artists';
  $("#pa").dataset.artists=names.join(', ');
  $("#pa").title=names.length>1?'Browse all contributing artists':'Open artist page';
  if (navigator.mediaSession && typeof MediaMetadata === "function") {
    // Broken artwork URLs must never interrupt queue updates or playback controls.
    try {
      const artSrc = albumArt(t);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title, artist: artistLine(t), album: albumName(t),
        artwork: artSrc ? [{ src: artSrc.startsWith("http") ? artSrc : new URL(artSrc, location.href).href }] : [],
      });
    } catch (e) { console.warn("Unable to set media-session artwork", e); }
  }
  paintReact(); paintShuffle(); markRows(); renderQueue();rememberPlaybackQueue(true);
  syncMobilePlayerTrackState();
  if (!$("#lyrics").classList.contains("hidden")) loadLyrics();
}
const step = (d) => {
  if(!queue.length)return;
  for(let n=1;n<=queue.length;n++){
    const id=queue[(Math.max(qi,0)+d*n+queue.length*2)%queue.length];
    if(byId[id]&&!byId[id].delisted){play(id);return;}
  }
  routingIntent=false;audio.pause();audio.removeAttribute('src');audio.load();
};

function shuffleIn(kind) {
  if(instantLibrary&&fastHomeActive&&['all','artist'].includes(kind)){
    void enableFullLibrary('shuffle-'+kind).then(ok=>{if(ok)shuffleIn(kind);});return;
  }
  const t = cur();
  let ids, label;
  if (kind === "all") { ids = tracks.map(x => x.id); label = fastHomeActive?'Shuffling Fast Home songs':'Shuffling all songs'; }
  else if (kind === "artist") {
    if (!t) return;
    const artists = artistsOf(t);
    ids = tracks.filter(x => artistsOf(x).some(a => artists.includes(a))).map(x => x.id);
    label = `Shuffling ${artists.join(", ")}`;
  } else {
    // Do not look up peer/user playlists in the server-only playlist array.
    // Use the exact source-aware playable IDs captured when playback started.
    if (!playlistScope) return;
    ids = playlistScope.ids.filter(id => !!byId[id]);
    label = `Shuffling “${playlistScope.name}”`;
  }
  if (!ids.length) return;
  if (kind !== "playlist") { playlistScope = null; ctxPl = null; }
  queue = shuffled(ids); qLabel = label; shufKind = kind; closeShuf();
  if (queue.length > 1 && queue[0] === audio.dataset.id) [queue[0], queue[1]] = [queue[1], queue[0]];
  play(queue[0]);
}
function paintShuffle() {
  const t = cur(), p = playlistScope;
  $("#sArtist").disabled = !t;
  $("#sList").disabled = !(p && p.ids.some(id => !!byId[id]));
  $("#sArtist").title = t ? "" : "Play a song first";
  $("#sList").title = p ? `Random song from “${p.name}”` : "Play a song from a playlist to use this";
  $("#shuf").classList.toggle("on", !!shufKind);
  setTip("#shuf", shufKind ? qLabel : "Shuffle");
}

// the slide-up menu that lets you choose what to shuffle
const shufBtn = $("#shuf"), shufMenu = $("#shufMenu");
function openShuf(open) {
  shufMenu.classList.toggle("open", open);
  shufBtn.setAttribute("aria-expanded", open);
  if (open) { paintShuffle(); (shufMenu.querySelector(".sitem:not(:disabled)") || shufBtn).focus(); }
}
const closeShuf = () => openShuf(false);
shufBtn.addEventListener("click", (e) => { e.stopPropagation(); openShuf(!shufMenu.classList.contains("open")); });
document.addEventListener("click", (e) => { if (!e.target.closest(".shufwrap")) closeShuf(); });
shufMenu.addEventListener("keydown", (e) => {
  const items = [...shufMenu.querySelectorAll(".sitem:not(:disabled)")], i = items.indexOf(document.activeElement);
  if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); if (items.length) items[(i + 1) % items.length].focus(); }
  else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); if (items.length) items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === "Escape") { closeShuf(); shufBtn.focus(); }
});
function markRows() { document.querySelectorAll("#list [data-id]").forEach((r) => r.classList.toggle("on", r.dataset.id === audio.dataset.id)); }

function renderQueue() {
  const up = [];
  for (let k = 1; k < queue.length && up.length < 50; k++) up.push(byId[queue[(qi + k) % queue.length]]);
  const queueLabel=$("#uql");queueLabel.replaceChildren();
  if(playlistScope?.id){const link=document.createElement('a');link.href='#playlist/'+encodeURIComponent(playlistScope.id);link.textContent=qLabel;link.title='Open playlist';queueLabel.append(link);}else {
    const releaseName=/^Release [“\"](.+)[”\"]$/.exec(qLabel)?.[1];
    const playing=byId[queue[qi]];const group=releaseName&&playing?reactableAlbums().find(g=>albumIdentity(g.name)===albumIdentity(releaseName)&&g.tracks.some(t=>t.id===playing.id)):null;
    if(group){const link=document.createElement('a');link.href=albumHref(group,primaryArtist(playing));link.textContent=qLabel;link.title='Open this release under '+primaryArtist(playing);queueLabel.append(link);}
    else queueLabel.textContent=qLabel;
  }
  $("#uplist").innerHTML = up.length ? up.filter(Boolean).map((t) =>
    `<button class="qrow${t.delisted?' delisted-track':''}" data-id="${esc(t.id)}" aria-disabled="${!!t.delisted}">${art(albumArt(t), albumName(t) || t.title)}<span class="t">${esc(t.title)}<small>${esc(artistLine(t))}</small></span></button>`).join("")
    : empty(queue.length ? "That's the last song." : "Play a song to see what's next.");
}

// Local reaction counts for peer music, never posted to the remote host.
const peerReactionCounts=new Map();
// The cache is not a second library. It only holds metadata for peer songs
// that have received reactions on this WASP instance.
const peerReactionTracks=new Map();
const peerReactionKey=t=>`${registeredPeerOrigin(t.origin)}|${t.remote_id||String(t.id).split("|").at(-1)}`;
function reactionRecordingKey(t) {
  if(!t || !t.title || !(t.artist || t.artists?.length) || !(Number(t.duration)>0)) return "";
  if(/\b(live|remix|remaster|acoustic|instrumental|demo|edit)\b/i.test(t.title)) return "";
  const artist=normalizeRecording(primaryArtist(t)||t.artist), title=normalizeRecording(t.title);
  return artist && title ? `${artist}|${title}|${Math.round(Number(t.duration)/3)}` : "";
}
// Peer votes always reflect THIS server's voters. Remote peers cannot change
// the local chart, and an identical song on two peers must appear only once.
function peerRankingTotals() {
  const byRecording=new Map();
  for(const [key,c] of peerReactionCounts) {
    const t=peerReactionTracks.get(key)||peerTrackLookup.get(key);
    const identity=reactionRecordingKey(t);
    if (!identity) continue;
    const totals=byRecording.get(identity)||{hearts:0,likes:0,dislikes:0};
    for(const field of ["hearts","likes","dislikes"]) totals[field]+=Math.max(0,Number(c[field])||0);
    byRecording.set(identity,totals);
  }
  return byRecording;
}
function chartScore(t,field,totals) {
  const identity=reactionRecordingKey(t);
  if (identity && totals.has(identity)) return (t.origin?0:Number(t[field])||0)+totals.get(identity)[field];
  return t.origin?Number(peerReactionCounts.get(peerReactionKey(t))?.[field]||0):Number(t[field]||0);
}
function reactedSongPool() {
  const all=[...tracks],seen=new Set(all.map(t=>reactionRecordingKey(t)).filter(Boolean));
  const ids=new Set(all.map(t=>t.id));
  for(const t of peerReactionTracks.values()) {
    const identity=reactionRecordingKey(t);
    if (!t.title || ids.has(t.id) || (identity && seen.has(identity))) continue;
    // Never add a second tile for a duplicate recording; prefer the live song.
    all.push(t);ids.add(t.id);if(identity)seen.add(identity);
    if(!byId[t.id]) byId[t.id]=t;
  }
  return all;
}
async function loadPeerReactionCounts(){
 try{const r=await fetch("/api/peer-reactions",{headers:{"X-Visitor":vid}});if(!r.ok)return;
 for(const x of await r.json()){const key=`${x.origin}|${x.remote_id}`;
  peerReactionCounts.set(key,x);
  if(x.title){
   const track={id:key,remote_id:x.remote_id,origin:x.origin,title:x.title,
    artist:x.artist||"Unknown Artist",artists:[x.artist||"Unknown Artist"],
    album:x.album||"",duration:Number(x.duration)||0,cover_url:x.cover_url||"",
    created_at:Number(x.created_at)||0,cached_peer:true};
   peerReactionTracks.set(key,track);
  }
  // Always refresh the local visitor's state; previously unvoted songs may
  // have been voted on another device, or the vote may have been removed.
  mine[key]={heart:!!x.my_heart,like:!!x.my_like,dislike:!!x.my_dislike};
 }
 store.set("mine",mine);
 }catch{}
}
// Reactions are stored on THIS server for peers and local songs. Refresh the
// active song without re-fetching the 1,328-track peer catalogue, so votes
// from other listeners become visible promptly to guests and signed-in users.
let reactionMutationCount=0;
let reactionReadSeq=0;
async function refreshCurrentReaction() {
  const t=cur();
  if (!t || reactionMutationCount || document.hidden) return;
  const isPeer=!!t.origin;
  const key=isPeer?peerReactionKey(t):t.id;
  const args=new URLSearchParams(isPeer
    ? {origin:registeredPeerOrigin(t.origin),remote_id:t.remote_id||String(t.id).split("|").at(-1)}
    : {id:t.id});
  const seq=++reactionReadSeq;
  try {
    const r=await fetch("/api/reaction-state?"+args,{headers:{"X-Visitor":vid},cache:"no-store"});
    if (!r.ok) return;
    const latest=await r.json();
    const now=cur();
    if (!now || reactionMutationCount || seq!==reactionReadSeq || (isPeer?peerReactionKey(now):now.id)!==key) return;
    if (isPeer) peerReactionCounts.set(key,latest);
    else for(const field of ["hearts","likes","dislikes"]) now[field]=Number(latest[field])||0;
    mine[key]={heart:!!latest.my_heart,like:!!latest.my_like,dislike:!!latest.my_dislike};
    store.set("mine",mine);
    paintReact();
  } catch { /* keep the last known counts if temporarily offline */ }
}
setInterval(refreshCurrentReaction,10000);
setInterval(async()=>{
  if(document.hidden || !RX.includes(parse().a) || reactionMutationCount) return;
  try {
    await loadPeerReactionCounts();
    const e=await fetch("/api/entity-reactions",{cache:"no-store"});
    if(e.ok){const data=await e.json();entity={artist:data.artist||{},album:data.album||{},playlist:data.playlist||{}};ratedPlaylistCache=arr(data.playlist_meta);}
    // v14: a compact, indexed reaction summary instead of downloading and
    // rebuilding the complete 1,328-track catalogue every 15 seconds.
    const r=await fetch("/api/track-reaction-counts",{cache:"no-store"});
    if(r.ok){
      const updates=new Map((await r.json()).map(t=>[t.id,t]));
      for(const t of tracks)if(!t.origin){
        const latest=updates.get(t.id)||{};
        for(const field of ["hearts","likes","dislikes"])t[field]=Number(latest[field])||0;
      }
    }
    if(RX.includes(parse().a))render();
  }catch{}
},15000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshCurrentReaction();});
// v18.8.0c: two distinct mobile arrows. Left collapses/restores the entire
// player, right opens reactions only while an active or paused track exists.
const reactionHandle=$('#mobileReactionHandle');
const mobilePlayerToggle=$('#mobilePlayerToggle');
const mobilePlayer=$('#player');
function syncMobilePlayerTrackState(){
  const hasTrack=Boolean(cur() && !audio.ended);
  mobilePlayer.classList.toggle('mobile-track-ready',hasTrack);
  mobilePlayer.classList.toggle('mobile-player-idle',!hasTrack);
  reactionHandle.hidden=!hasTrack;
  if(!hasTrack){setMobileReactionsOpen(false);setMobileVolumeOpen(false);}
  requestAnimationFrame(updatePlayingTitleScroll);
}
function setMobilePlayerCollapsed(collapsed){
  const active=Boolean(collapsed && mobileNavMedia.matches);
  mobilePlayer.classList.toggle('mobile-player-collapsed',active);
  mobilePlayerToggle.setAttribute('aria-expanded',String(!active));
  mobilePlayerToggle.setAttribute('aria-label',active?'Show music player':'Hide music player');
  mobilePlayerToggle.title=active?'Show music player':'Hide music player';
  mobilePlayerToggle.querySelector('path').setAttribute('d',active?'M12 21V5m-7 7 7-7 7 7':'M12 3v16m-7-7 7 7 7-7');
  if(active){
    setMobileReactionsOpen(false);
    setMobileVolumeOpen(false);
    // When the player is tucked down, dismiss any open full-window panel.
    if(lyMode!=='closed'||upOpen){lyMode='closed';upOpen=false;paintPanels();}
  }
  requestAnimationFrame(updatePlayingTitleScroll);
}
mobilePlayerToggle.addEventListener('click',()=>setMobilePlayerCollapsed(!mobilePlayer.classList.contains('mobile-player-collapsed')));
mobileNavMedia.addEventListener?.('change',()=>{
  if(!mobileNavMedia.matches)setMobilePlayerCollapsed(false);
  syncMobilePlayerTrackState();
});
// v18.8.0c: Use the REAL reaction, repeat and playlist controls in the mobile
// pull-up drawer. On desktop, put them back in their original DOM positions so
// the desktop layout, click handlers, keyboard behavior and play state stay intact.
const playerExtras=$('#playerReactions');
const desktopReactionAnchor=document.createComment('desktop song reactions');
const desktopRepeatAnchor=document.createComment('desktop repeat position');
const desktopPlaylistAnchor=document.createComment('desktop add-to-playlist position');
playerExtras.before(desktopReactionAnchor);
$('#rep').before(desktopRepeatAnchor);
$('#playlistAdd').before(desktopPlaylistAnchor);
function arrangePlayerExtras(){
  if(mobileNavMedia.matches){
    $('#player').append(playerExtras);
    playerExtras.append($('#rep'),$('#playlistAdd'));
  }else{
    desktopReactionAnchor.after(playerExtras);
    desktopRepeatAnchor.after($('#rep'));
    desktopPlaylistAnchor.after($('#playlistAdd'));
  }
  requestAnimationFrame(updatePlayingTitleScroll);
}
arrangePlayerExtras();
mobileNavMedia.addEventListener?.('change',arrangePlayerExtras);
let suppressReactionClick=false, reactionTouchY=null;
function setMobileReactionsOpen(open){
  const active=Boolean(open && mobileNavMedia.matches && cur() && !audio.ended);
  $('#player').classList.toggle('mobile-reactions-open',active);
  reactionHandle.setAttribute('aria-expanded',String(active));
  reactionHandle.setAttribute('aria-label',active?'Hide song options':'Show song options');
  requestAnimationFrame(updatePlayingTitleScroll);
}
reactionHandle.addEventListener('click',()=>{
  if(suppressReactionClick){suppressReactionClick=false;return;}
  setMobileReactionsOpen(!$('#player').classList.contains('mobile-reactions-open'));
});
reactionHandle.addEventListener('touchstart',event=>{
  reactionTouchY=event.touches.length===1?event.touches[0].clientY:null;
},{passive:true});
reactionHandle.addEventListener('touchend',event=>{
  if(reactionTouchY===null || !event.changedTouches.length)return;
  const shift=event.changedTouches[0].clientY-reactionTouchY;
  reactionTouchY=null;
  if(Math.abs(shift)>22){
    suppressReactionClick=true;
    setMobileReactionsOpen(shift<0);
  }
},{passive:true});
mobileNavMedia.addEventListener?.('change',()=>setMobileReactionsOpen(false));
// ---------- reactions ----------
function paintReact() {
  const t=cur(),remote=!!t?.origin;
  const starEl=$("#playerStars");if(starEl){starEl.innerHTML=t?starsMarkup("track",remote?registeredPeerOrigin(t.origin)+"|"+(t.remote_id||String(t.id).split("|").at(-1)):t.id):"";scheduleStarRefresh();}
  const key=t ? (remote?peerReactionKey(t):t.id):"";
  const m=(t&&mine[key])||{};
  const counts=remote?(peerReactionCounts.get(key)||{hearts:0,likes:0,dislikes:0}):t;
  [["bh","ch","heart"],["bl","cl","like"],["bd","cd","dislike"]].forEach(([b,c,k])=>{
    $("#"+b).disabled=!t;
    $("#"+b).classList.toggle("on",!!m[k]);
    $("#"+b).setAttribute("aria-pressed",!!m[k]);
    $("#"+c).textContent=t ? Number(counts?.[KEY[k]]||0) : 0;
    setTip("#"+b,{heart:["Heart this song","Remove heart"],like:["Like","Remove like"],dislike:["Dislike","Remove dislike"]}[k][m[k]?1:0]+(remote?" (saved on this server)":""));
  });
}
async function react(kind) {
  const t=cur();if(!t)return;
  reactionMutationCount++;
  reactionReadSeq++; // ignore an older refresh racing with the user's click
  const remote=!!t.origin,key=remote?peerReactionKey(t):t.id;
  const m=(mine[key] ?? (mine[key]={})),prior={...m};
  const counts=remote?(peerReactionCounts.get(key)||{hearts:0,likes:0,dislikes:0}):t;
  const priorCounts={...counts};
  const on=!m[kind];
  const bump=(k,d)=>counts[KEY[k]]=Math.max(0,Number(counts[KEY[k]]||0)+d);
  m[kind]=on;bump(kind,on?1:-1);
  const other=kind==="like"?"dislike":kind==="dislike"?"like":null;
  if(on&&other&&m[other]){m[other]=false;bump(other,-1);}
  if(remote)peerReactionCounts.set(key,counts);
  store.set("mine",mine);paintReact();
  try {
    const endpoint=remote?"/api/peer-react":"/api/react/"+t.id;
    const body=remote?{kind,on,origin:registeredPeerOrigin(t.origin),
      remote_id:t.remote_id||String(t.id).split("|").at(-1),
      title:t.title,artist:primaryArtist(t)||t.artist||"",album:albumName(t)||"",
      duration:Number(t.duration)||0,
      cover_url:t.cover_url||""}:{kind,on};
    const r=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json","X-Visitor":vid},body:JSON.stringify(body)});
    if(!r.ok)throw Error("Reaction wasn't saved");
    const saved=await r.json();
    if(remote){
      peerReactionCounts.set(key,saved);
      peerReactionTracks.set(key,{...t,id:key,origin:registeredPeerOrigin(t.origin),
        remote_id:t.remote_id||String(t.id).split("|").at(-1),
        artist:primaryArtist(t)||t.artist||"",artists:artistsOf(t)});
    }else Object.assign(t,saved);
  }catch{mine[key]=prior;if(remote)peerReactionCounts.set(key,priorCounts);else Object.assign(t,priorCounts);store.set("mine",mine);popup("Couldn't save reaction","Please try again.");}
  finally {reactionMutationCount=Math.max(0,reactionMutationCount-1);}
  paintReact();
  // Update the Most hearted/liked/disliked chart without requiring navigation.
  if (RX.includes(parse().a)) render();
}
$("#trackRadio")?.addEventListener("click",()=>void startTrackRadio(cur()));
$("#bh").addEventListener("click", () => react("heart"));
$("#bl").addEventListener("click", () => react("like"));
$("#bd").addEventListener("click", () => react("dislike"));

// ---------- controls ----------
// The Recently Added refresh lives in the sticky sub-navigation, not #list.
// Re-fetch catalogue/peer snapshots without reloading the document or player.
$("#subbar").addEventListener('click',event=>{
  const button=event.target.closest('[data-refresh-recent]');
  if(!button||button.disabled||parse().a!=='recent')return;
  event.preventDefault();void refreshRecentlyAdded();
});
$("#list").addEventListener("click", (e) => {
  const refresh=e.target.closest('[data-refresh-live]');
  if(refresh){e.preventDefault();void refreshActiveStreams({force:true});return;}
  const ent = e.target.closest("[data-ent]");
  if (ent) { reactEntity(ent.dataset.ent, ent.dataset.key, ent.dataset.r); return; }
  const ownedPlay=e.target.closest('[data-owned-play]');
  if(ownedPlay){void playOnDemand('mine',ownedPlay.dataset.ownedPlay);return;}
  const pp = e.target.closest("[data-playpl]");
  if (pp) {
    if(instantLibrary&&fastHomeActive){void playOnDemand('detail',pp.dataset.playpl);return;}
    const p=[...playlists,...peerPlaylists,...userPublicPlaylists].find(x=>x.id===pp.dataset.playpl);
    const ids=p ? arr(p.tracks).map(raw=>{
      const id=typeof raw==='object' ? (raw.ref||raw.track_id||raw.id) : raw;
      if(byId[id])return id;
      const remote=p.origin && !String(id).startsWith('peer:') ? `${p.origin}|${id}` : null;
      return remote && byId[remote] ? remote : null;
    }).filter(Boolean) : [];
    if(ids.length)startQueue(ids,ids[0],`Playlist “${p.name}”`,p.id);
    else if(p)popup('No playable songs','This playlist has no tracks available from its connected server.');
    return;
  }
  if(e.target.matches('.artist-hero-photo')){
    const image=e.target.closest('.artist-hero-banner')?.querySelector('.artist-hero-photo');
    if(artistView?.bioscrapper?.gallery?.length)openBioGallery(0);else if(image?.src)openArtistImage(image.src,image.alt);return;
  }
  const artistLink=e.target.closest('[data-artist-link]');
  if(artistLink){e.preventDefault();e.stopPropagation();location.hash='#artist/'+enc(artistLink.dataset.artistLink);return;}
  const dType=e.target.closest('[data-artist-type]');
  if(dType&&artistDiscographyView){artistDiscographyView.type=dType.dataset.artistType;artistDiscographyView.expanded=null;paintArtistDiscography();return;}
  const reverse=e.target.closest('[data-artist-reverse]');if(reverse&&artistDiscographyView){artistDiscographyView.reverse=!artistDiscographyView.reverse;artistDiscographyView.expanded=null;paintArtistDiscography();return;}
  const display=e.target.closest('[data-artist-display]');
  if(display&&artistDiscographyView){artistDiscographyView.display=display.dataset.artistDisplay;store.set('artistDiscographyDisplay',artistDiscographyView.display);artistDiscographyView.expanded=null;paintArtistDiscography();return;}
  const releasePlay=e.target.closest('[data-artist-release-play]');
  if(releasePlay&&artistDiscographyView){const release=artistDiscographyView.visible[Number(releasePlay.dataset.artistReleasePlay)];if(release?.tracks.length){const ids=release.tracks.map(t=>t.id);startQueue(ids,ids[0],`Release “${release.name}”`,null);}return;}
  const release=e.target.closest('[data-artist-release]');
  if(release&&artistDiscographyView){const r=artistDiscographyView.visible[Number(release.dataset.artistRelease)];if(r){artistDiscographyView.expanded=artistDiscographyView.expanded===r.key?null:r.key;paintArtistDiscography();}return;}
  const more=e.target.closest('[data-artist-popular-more]');
  if(more&&artistDiscographyView){const ranked=artistView?artistPopularDisplay(artistView):{list:artistPopularTracks(getArtistIndex().tracksByNormalized.get(artistIdentity(artistDiscographyView.name))||[],10).tracks};const rows=ranked.list.slice(5).map((t,i)=>`<div class="artist-popular-row">${row(t,i+6)}<span class="artist-popular-count">${plural(Math.max(0,Number(t.plays)||0),'HIVE play')}</span></div>`).join('');more.insertAdjacentHTML('beforebegin',rows);more.remove();return;}
  const identity=e.target.closest('[data-bioscrapper-identity]');if(identity&&artistView){void loadBioScrapper(artistView.name,identity.dataset.bioscrapperIdentity);return;}
  const galleryPhoto=e.target.closest('[data-bioscrapper-gallery-photo]');if(galleryPhoto){openBioGallery(Number(galleryPhoto.dataset.bioscrapperGalleryPhoto));return;}
  const tag=e.target.closest('[data-artist-tag]');if(tag&&artistView){void loadArtistsByTag(tag.dataset.artistTag);return;}
  const backTags=e.target.closest('[data-artist-tags-back]');if(backTags&&artistView){paintArtist();return;}
  const at = e.target.closest("[data-atab]");
  if (at && artistView) { artistView.tab = at.dataset.atab; paintArtist(); return; }
  const rq = e.target.closest("[data-req]");
  if (rq) { prefillRequest(rq.dataset.req); return; }
  const k = e.target.closest("[data-kind]");
  if (k) { reqKind = k.dataset.kind; requestForm($("#list")); return; }
  const b = e.target.closest("[data-act]");
  if (b && b.dataset.act === "retry") { load(); return; }
  if (b) {
    if (b.dataset.act === "radio") { startRadio(dec(parse().arg)); return; }
    if (!view.ids.length) return;
    if(view.collection){void runCollection(collectionView,view.pl.id,b.dataset.act==='play'?'play':'shuffle');return;}
    if (b.dataset.act === "play") startQueue(view.ids, view.ids[0], view.label, view.pl);
    else { const q = shuffled(view.ids); startQueue(q, q[0], `Shuffling ${view.label}`, view.pl, "list"); }
    return;
  }
  const loadComplete=e.target.closest('[data-v19-full]');if(loadComplete){void enableFullLibrary();return;}
  const fastMore=e.target.closest('[data-v19-more]');if(fastMore){void fetchFastSearch(query,true);return;}
  const expandAlbum=e.target.closest('[data-album-expand]');
  if(expandAlbum){e.preventDefault();openAlbumGridTile(expandAlbum);return;}
  const playAlbum=e.target.closest('[data-album-grid-play]');
  if(playAlbum){const g=albumGridEntries[Number(playAlbum.dataset.albumGridPlay)];
    if(g){const ids=g.tracks.map(t=>t.id).filter(id=>byId[id]&&!byId[id].delisted);
      if(ids.length)startQueue(ids,ids[0],`Release “${g.name}”`,null);}
    return;
  }
  const r = e.target.closest(".row, .tile[data-id]");
  if (r){
    const chosen=r.dataset.id;
    if(byId[chosen]?.delisted){popup("Delisted", "Playback is disabled on this server.");return;}
    // Artist pages have a Popular queue in `view`. Album tracks must not
    // inherit it: clicking a release song should play THAT track.
    const albumPanel=r.closest('[data-release-expanded-index], [data-release-item], [data-album-grid-index]');
    if(albumPanel){
      let groupTracks=[], label='Album';
      if(albumPanel.hasAttribute('data-album-grid-index')){
        const g=albumGridEntries[Number(albumPanel.dataset.albumGridIndex)];
        if(g){groupTracks=g.tracks;label=g.name;}
      }else if(artistDiscographyView){
        const ix=Number(albumPanel.dataset.releaseExpandedIndex??albumPanel.dataset.releaseItem);
        const rel=artistDiscographyView.visible[ix];
        if(rel){groupTracks=rel.tracks;label=rel.name;}
      }
      const albumIds=groupTracks.map(t=>t.id).filter(id=>byId[id]&&!byId[id].delisted);
      if(!albumIds.includes(chosen)){
        popup('Track unavailable','This album track is not currently playable from your WASP catalogue.');return;
      }
      startQueue(albumIds,chosen,`Release “${label}”`,null);
      return;
    }
    if(view.collection){void runCollection(collectionView,view.pl.id,'play',chosen);return;}
    startQueue(view.ids,chosen,view.label,view.pl);
  }
});
$("#list").addEventListener('keydown',e=>{if(e.target.matches('[data-artist-link]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();location.hash='#artist/'+enc(e.target.dataset.artistLink);}});
$("#list").addEventListener("change",e=>{if(e.target.matches('[data-artist-sort]')&&artistDiscographyView){artistDiscographyView.sort=e.target.value==='name'?'name':'date';artistDiscographyView.expanded=null;paintArtistDiscography();}});
$("#uplist").addEventListener("click", (e) => { const r = e.target.closest(".qrow"); if (r) play(r.dataset.id); });
window.addEventListener("hashchange", () => {
  pageObserver?.disconnect();
  richState=null;collectionView=null;
  // A route change must display the latest typed query without leaving an
  // old debounced render scheduled for a different page.
  cancelScheduledSearch();
  if(parse().a === "settings"){render();return;}
  lastBrowseHash = location.hash || "#home";
  // #profile and all other sections share the existing audio element.
  render();window.scrollTo(0, 0);
});
$("#pa").addEventListener('click',e=>{
  const names=artistSearchTokens(e.currentTarget.dataset.artists);
  if(names.length<2)return;
  e.preventDefault();$("#q").value=names.join(', ');query=names.join(', ').toLowerCase();
  if(parse().a==='artists')render();else location.hash='#artists';
});
// Search is CPU-bound in large federated libraries. Wait until typing settles
// instead of re-rendering all Home/Artists/Albums/Recently-added sections on
// every keypress. Clearing, pressing Enter and route changes remain immediate.
const SEARCH_RENDER_DELAY_MS=240;
let searchRenderTimer=null;
function cancelScheduledSearch(){
  if(searchRenderTimer!==null){clearTimeout(searchRenderTimer);searchRenderTimer=null;}
}
function commitSearch(){
  cancelScheduledSearch();
  if(parse().a!=="request")render();
}
function scheduleSearch(){
  cancelScheduledSearch();
  if(parse().a==="request")return;
  if(!query){commitSearch();return;}
  searchRenderTimer=setTimeout(()=>{searchRenderTimer=null;if(parse().a!=="request")render();},SEARCH_RENDER_DELAY_MS);
}
// Artist-page quick navigation. Does not re-render the artist page while typing.
const quickResults=document.getElementById('artistQuickResults');
let quickMatches=[],quickActive=0;
function artistQuickContext(){return parse().a==='artist';}
function hideArtistQuick(){quickResults.hidden=true;quickResults.innerHTML='';quickMatches=[];$('#q').setAttribute('aria-expanded','false');}
function drawArtistQuick(){
  if(!artistQuickContext()||!$('#q').value.trim()){hideArtistQuick();return;}
  const text=artistIdentity($('#q').value.trim());
  const visible=getSearchIndex().visibleArtistKeys;
  quickMatches=getArtistIndex().alphabetical.filter(x=>artistMatchesSearch(x.name,text)&&visible.has(artistIdentity(x.name))).sort((a,b)=>{
    const ax=artistIdentity(a.name),bx=artistIdentity(b.name);
    return Number(bx===text)-Number(ax===text)||Number(bx.startsWith(text))-Number(ax.startsWith(text))||a.name.localeCompare(b.name);
  }).slice(0,8);
  quickActive=Math.min(quickActive,Math.max(0,quickMatches.length-1));
  quickResults.innerHTML=quickMatches.length?quickMatches.map((item,i)=>`<a class="artist-quick-item${i===quickActive?' active':''}" href="#artist/${enc(item.name)}" data-artist-quick="${esc(item.name)}" role="option" aria-selected="${i===quickActive}"><span class="art round"><img src="${esc(artistArt(item.name))}" alt="" loading="lazy"></span><span><b>${esc(item.name)}</b><small>${plural(item.songs||item.tracks?.length||0,'song')}</small></span></a>`).join(''):'<p class="artist-quick-empty">No matching artists</p>';
  quickResults.hidden=false;$('#q').setAttribute('aria-expanded','true');
}
function chooseArtistQuick(index=quickActive){
  const match=quickMatches[index];if(!match)return false;
  hideArtistQuick();cancelScheduledSearch();$('#q').value='';query='';location.hash='#artist/'+enc(match.name);return true;
}
quickResults.addEventListener('click',event=>{
  const item=event.target.closest('[data-artist-quick]');if(!item)return;
  event.preventDefault();const name=item.dataset.artistQuick;const idx=quickMatches.findIndex(x=>x.name===name);chooseArtistQuick(idx);
});
document.addEventListener('click',event=>{if(!event.target.closest('.artist-search-host'))hideArtistQuick();});
window.addEventListener('hashchange',hideArtistQuick);
$("#q").addEventListener("input", (e) => {
  query=e.target.value.trim().toLowerCase();
  if(!e.isComposing){if(artistQuickContext()){cancelScheduledSearch();quickActive=0;drawArtistQuick();}else scheduleSearch();}
});
$("#q").addEventListener("compositionend",(e)=>{
  query=e.target.value.trim().toLowerCase();if(artistQuickContext()){quickActive=0;drawArtistQuick();}else scheduleSearch();
});
$("#q").addEventListener("keydown",(e)=>{
  if(artistQuickContext()&&['ArrowDown','ArrowUp','Escape','Enter'].includes(e.key)){
    if(e.key==='Escape'){hideArtistQuick();return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(quickResults.hidden)drawArtistQuick();quickActive=(quickActive+(e.key==='ArrowDown'?1:-1)+Math.max(1,quickMatches.length))%Math.max(1,quickMatches.length);drawArtistQuick();return;}
    if(e.key==='Enter'){e.preventDefault();if(quickResults.hidden)drawArtistQuick();chooseArtistQuick();return;}
  }
  if(e.key==="Enter"){e.preventDefault();query=e.currentTarget.value.trim().toLowerCase();hideArtistQuick();commitSearch();}
});
$("#pp").addEventListener("click", () => {
  if(resumeRestoredPlayback())return;
  if (audio.src) {
    if(playbackRoute?.exhausted&&cur())return beginRoute(cur(),playbackRoute.lastTime);
    if(routingIntent&&!audio.ended){routingIntent=false;if(playbackRoute)playbackRoute.switching=false;clearRouteTimer();return audio.pause();}
    if(audio.paused){routingIntent=true;if(playbackRoute)armRouteTimer(playbackRoute);return audio.play().catch(()=>{});}
    return audio.pause();
  }
  if(view.collection){void runCollection(collectionView,view.pl.id,'play');return;}
  if (view.ids.length) startQueue(view.ids, view.ids[0], view.label, view.pl); else shuffleIn("all");
});
$("#prev").addEventListener("click", () => { if (audio.currentTime > 3) audio.currentTime = 0; else step(-1); });
$("#next").addEventListener("click", () => step(1));
$("#sAll").addEventListener("click", () => shuffleIn("all"));
$("#sArtist").addEventListener("click", () => shuffleIn("artist"));
$("#sList").addEventListener("click", () => shuffleIn("playlist"));
$("#seek").addEventListener("input", (e) => { if (audio.duration) audio.currentTime = (e.target.value / 100) * audio.duration; });

function paintRepeat() {
  $("#repT").textContent = repeat ? String(repeat) : "";
  $("#rep").classList.toggle("on", !!repeat);
  setTip("#rep", repeat ? `Repeat: each song ${repeat} times` : "Repeat: off");
}
$("#rep").addEventListener("click", () => {
  repeat = repeat === 0 ? 2 : repeat === 2 ? 3 : 0;
  store.set("rep", repeat); left = repeat ? repeat - 1 : 0; paintRepeat();
});

const volEl = $("#vol");
audio.volume = volEl.value = store.get("vol", 1);
volEl.addEventListener("input", () => { audio.volume = +volEl.value; audio.muted = false; store.set("vol", +volEl.value); paintVol(); });
const mobileVolumeWrap=$('#player');
function setMobileVolumeOpen(open){
  const active=Boolean(open && mobileNavMedia.matches);
  mobileVolumeWrap.classList.toggle('mobile-volume-open',active);
  $('#mute').setAttribute('aria-expanded',String(active));
  $('#mute').setAttribute('aria-label',active?'Close volume control':mobileNavMedia.matches?(audio.muted||audio.volume===0?'Volume muted, open volume control':'Open volume control'):'Mute');
}
$('#mute').addEventListener('click',()=>{
  if(mobileNavMedia.matches){setMobileVolumeOpen(!mobileVolumeWrap.classList.contains('mobile-volume-open'));return;}
  audio.muted=!audio.muted;paintVol();
});
document.addEventListener('pointerdown',event=>{
  if(mobileVolumeWrap.classList.contains('mobile-volume-open')&&!event.target.closest('.vol'))setMobileVolumeOpen(false);
});
mobileNavMedia.addEventListener?.('change',()=>setMobileVolumeOpen(false));
function paintVol() {
  $("#muteI").innerHTML = `<use href="#i-${audio.muted || audio.volume === 0 ? "mute" : "vol"}"/>`;
  setTip("#mute",mobileNavMedia.matches?(audio.muted||audio.volume===0?"Muted · Volume":"Volume"):audio.muted?"Unmute":"Mute");
  if(mobileNavMedia.matches && !mobileVolumeWrap.classList.contains('mobile-volume-open'))$('#mute').setAttribute('aria-label',audio.muted||audio.volume===0?'Volume muted, open volume control':'Open volume control');
}
syncMobilePlayerTrackState();

// Lyrics: 1st click opens a side panel, 2nd makes it full screen (everything except the player bar), 3rd closes it.
// Up next opens on the right; next to full-screen lyrics it simply sits beside them and the lyrics make room.
let lyMode = "closed", upOpen = false;
function paintPanels() {
  $("#lyrics").classList.toggle("hidden", lyMode === "closed");
  $("#lyrics").classList.toggle("full", lyMode === "full");
  $("#upnext").classList.toggle("hidden", !upOpen);
  const c = document.body.classList;
  c.toggle("q-open", !mobileNavMedia.matches && (lyMode === "side" || (upOpen && lyMode !== "full")));
  c.toggle("ly-full", lyMode === "full"); c.toggle("up-open", upOpen);
  $("#lybtn").setAttribute("aria-expanded", lyMode !== "closed");
  setTip("#lybtn", lyMode === "closed" ? "Lyrics" : lyMode === "side" ? "Lyrics full screen" : "Close lyrics");
  $("#qbtn").setAttribute("aria-expanded", upOpen);
  // Mobile panels already have one-tap dismissal in the player; avoid
  // leaving the optional reaction/volume popovers over the full-screen view.
  if(mobileNavMedia.matches&&(upOpen||lyMode!=='closed')){
    setMobileReactionsOpen(false);
    setMobileVolumeOpen(false);
  }
}
$("#qbtn").addEventListener("click", () => {
  upOpen = !upOpen;
  try{sessionStorage.setItem('wasp:upnext-open:v1820',upOpen?'1':'0');}catch{}
  if(upOpen && (mobileNavMedia.matches || lyMode === 'side'))lyMode='closed';
  paintPanels();
});
$('#uqx').addEventListener('click',()=>{upOpen=false;paintPanels();});
$("#lybtn").addEventListener("click", () => {
  const was = lyMode;
  lyMode = mobileNavMedia.matches ? (was === 'closed' ? 'full' : 'closed') :
    was === "closed" ? "side" : was === "side" ? "full" : "closed";
  if (lyMode !== 'closed' && mobileNavMedia.matches || lyMode === 'side') upOpen = false;
  paintPanels();
  if (was === "closed") loadLyrics(); else if (lyMode === "full") syncLyrics(true);
});
$("#lyx").addEventListener("click", () => { lyMode = "closed"; paintPanels(); });
mobileNavMedia.addEventListener?.('change',()=>{
  if(mobileNavMedia.matches && lyMode==='side')lyMode='full';
  if(mobileNavMedia.matches && lyMode!=='closed')upOpen=false;
  paintPanels();
});
document.addEventListener("keydown", (e) => { // Desktop steps back; mobile closes in one action.
  if(e.key!=="Escape" || document.querySelector("dialog[open]"))return;
  if(upOpen && mobileNavMedia.matches){upOpen=false;paintPanels();return;}
  if(lyMode==='closed')return;
  lyMode=mobileNavMedia.matches?'closed':lyMode==='full'?'side':'closed';paintPanels();
});

// ---------- lyrics ----------
const lyrCache = new Map();
let lyr = { id: null, synced: null, line: -1 };
async function loadLyrics() {
  const t = cur(), body = $("#lybody");
  lyr = { id: t ? t.id : null, synced: null, line: -1 };
  $("#lyt").textContent = t ? t.title : "";
  if (!t) { body.innerHTML = empty("Play a song to see its lyrics."); return; }
  body.innerHTML = `<p class="muted">Looking for lyrics…</p>`;
  let d = lyrCache.get(t.id);
  if (d === undefined) {
    try { const r = await fetch(t.origin ? "/api/lyrics?title="+enc(t.title)+"&artist="+enc(primaryArtist(t))+"&album="+enc(albumName(t))+"&duration="+enc(t.duration||0) : "/api/lyrics?id=" + enc(t.id)); d = r.ok ? await r.json() : r.status === 404 ? null : undefined; } catch { d = undefined; }
    if (d !== undefined) lyrCache.set(t.id, d);
  }
  if (lyr.id !== (cur() || {}).id) return; // the song changed while we were waiting
  if (d === undefined) { body.innerHTML = empty("Lyrics are unavailable right now."); return; }
  if (!d || (!d.synced && !d.plain)) { body.innerHTML = empty(d && d.instrumental ? "This song is instrumental." : "No lyrics found for this song."); return; }
  $("#lyt").textContent = `${t.title}${d.source ? " · " + d.source : ""}`;
  if (d.synced) {
    lyr.synced = d.synced;
    body.innerHTML = d.synced.map(([s, l]) => `<button class="ly" data-t="${s}">${l ? esc(l) : "♪"}</button>`).join("");
    syncLyrics(true);
  } else body.innerHTML = `<p class="plain">${esc(d.plain)}</p>`;
}
function syncLyrics(force) {
  if (!lyr.synced || $("#lyrics").classList.contains("hidden")) return;
  const now = audio.currentTime + 0.25;
  let lo = 0, hi = lyr.synced.length - 1, idx = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (lyr.synced[mid][0] <= now) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
  if (idx === lyr.line && !force) return;
  lyr.line = idx;
  const els = $("#lybody").children;
  for (let i = 0; i < els.length; i++) els[i].classList.toggle("now", i === idx);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (els[idx]) els[idx].scrollIntoView({ block: "center", behavior: force || calm ? "auto" : "smooth" });
}
$("#lybody").addEventListener("click", (e) => { const b = e.target.closest(".ly"); if (b) { audio.currentTime = +b.dataset.t; audio.play(); } });
audio.addEventListener("seeked", () => syncLyrics());

// v15.0.7: a live signal means HTMLAudioElement playback, not a range
// request or a completed play count. The random in-memory ID is not linked to
// a user, visitor cookie, IP, or account and is never returned by the API.
const liveStreamSession=makeId();
let reportedStream=null, lastStreamHeartbeat=0;
let streamPostChain=Promise.resolve();
function streamPayload(t){
  return {origin:t.origin?registeredPeerOrigin(t.origin):'',
    track_id:t.origin?(t.remote_id||String(t.id).split('|').at(-1)):t.id};
}
function streamPost(action,track){
  const body=JSON.stringify({session_id:liveStreamSession,action,...(track||{})});
  // Serialize state changes: an older pause must not outrun a newer play.
  streamPostChain=streamPostChain.catch(()=>{}).then(()=>fetch('/api/active-streams',{
    method:'POST',headers:{'content-type':'application/json'},body,cache:'no-store',keepalive:true
  }).catch(()=>{}));
}
function syncLiveStream(force=false){
  const t=playbackRoute?.source||cur();
  const playing=!!(t&&audio.currentSrc&&!audio.paused&&!audio.ended&&audio.readyState>=2);
  const key=playing?listenKey({...streamPayload(t),source_server:location.origin}):'';
  const now=Date.now();
  if(!playing){
    if(reportedStream){reportedStream=null;lastStreamHeartbeat=0;streamPost('stop');}
    return;
  }
  if(reportedStream!==key||force||now-lastStreamHeartbeat>=25000){
    reportedStream=key;lastStreamHeartbeat=now;streamPost('playing',streamPayload(t));
  }
}
audio.addEventListener('playing',()=>syncLiveStream(true));
audio.addEventListener('play',()=>syncLiveStream());
audio.addEventListener('pause',()=>syncLiveStream());
audio.addEventListener('ended',()=>syncLiveStream());
audio.addEventListener('emptied',()=>{syncLiveStream();syncMobilePlayerTrackState();});
setInterval(()=>syncLiveStream(),5000);
window.addEventListener('pagehide',()=>{
  if(reportedStream){
    reportedStream=null;
    // A page being discarded cannot await fetch; the TTL is a fallback.
    try{navigator.sendBeacon('/api/active-streams',new Blob([JSON.stringify({session_id:liveStreamSession,action:'stop'})],{type:'application/json'}));}catch{}
  }
});

// Retry confirmed listen submissions with the original per-play UUID. A short
// server failure must not lose telemetry; session storage survives page reloads.
const pendingPlayKey='wasp:pending-plays:v182';
let pendingPlays=[];try{pendingPlays=JSON.parse(sessionStorage.getItem(pendingPlayKey)||'[]');if(!Array.isArray(pendingPlays))pendingPlays=[];}catch{}
let sendingPlays=false;
function savePendingPlays(){try{sessionStorage.setItem(pendingPlayKey,JSON.stringify(pendingPlays));}catch{}}
async function flushPendingPlays(){
 if(sendingPlays)return;sendingPlays=true;
 try{const now=Date.now();pendingPlays=pendingPlays.filter(p=>p&&now-p.created<86400000).slice(-100);
 for(const p of [...pendingPlays].filter(p=>!p.next||p.next<=now).slice(0,8)){
  try{const headers={'X-WASP-Play-Id':p.id,'X-WASP-TZ-Offset':String(new Date().getTimezoneOffset()),...(p.body?{'content-type':'application/json'}:{})};const r=await fetch(p.url,{method:'POST',headers,...(p.body?{body:JSON.stringify(p.body)}:{}),signal:AbortSignal.timeout(10000)});if(r.ok||([400,401,403,404].includes(r.status))){pendingPlays=pendingPlays.filter(x=>x.id!==p.id);continue;}}catch{}
  p.tries=(p.tries||0)+1;p.next=Date.now()+Math.min(300000,5000*2**Math.min(p.tries-1,6));
 }
 }finally{sendingPlays=false;savePendingPlays();}
}
function submitConfirmedPlay(url,body){pendingPlays.push({id:makeId(),url,body,created:Date.now(),tries:0});pendingPlays=pendingPlays.slice(-100);savePendingPlays();void flushPendingPlays();}
setInterval(()=>{if(pendingPlays.length)void flushPendingPlays();},5000);
window.addEventListener('online',()=>void flushPendingPlays());
if(pendingPlays.length)void flushPendingPlays();
audio.addEventListener('seeked',()=>rememberPlaybackQueue(true));
audio.addEventListener('pause',()=>rememberPlaybackQueue(true));
window.addEventListener('pagehide',()=>rememberPlaybackQueue(true));
audio.addEventListener("timeupdate", () => {
  rememberPlaybackQueue();
  $("#cur").textContent = fmt(audio.currentTime); $("#dur").textContent = fmt(audio.duration);
  syncLyrics();
  if (audio.duration) $("#seek").value = (audio.currentTime / audio.duration) * 100;
  const t = cur();
  if (t && !counted && !playbackRoute?.loading && audio.currentTime >= 10) {
    counted = true; t.plays++;
    const played=playbackRoute?.source||t;
    if(played.origin) submitConfirmedPlay("/api/play-peer",{origin:registeredPeerOrigin(played.origin),remote_id:played.remote_id||String(played.id).split("|").at(-1),title:t.title,artist:artistLine(t),album:albumName(t),cover_url:t.cover_url||"",duration:t.duration||0});
    else submitConfirmedPlay("/api/play/" + played.id);
  }
});
audio.addEventListener("play", () => { setTip("#pp", "Pause"); $("#ppi").innerHTML = '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>'; });
audio.addEventListener("pause", () => { setTip("#pp", "Play"); $("#ppi").innerHTML = '<path d="M7 4v16l13-8z"/>'; });
audio.addEventListener("ended", () => {
  syncMobilePlayerTrackState();
  const route=playbackRoute,expected=Number(cur()?.duration)||0;
  if(route&&routingIntent&&expected>0&&Number(audio.duration)>0&&Number(audio.duration)<expected-5&&route.sources.length>1){recoverRoute('Source ended early');return;}
  clearRouteTimer();
  if (left > 0) { left--; counted=false; audio.currentTime = 0; audio.play(); } else step(1);
});
if ("mediaSession" in navigator) {
  try{navigator.mediaSession.setActionHandler('pause',()=>{routingIntent=false;clearRouteTimer();if(playbackRoute)playbackRoute.switching=false;audio.pause();});navigator.mediaSession.setActionHandler('play',()=>{if(resumeRestoredPlayback())return;if(playbackRoute?.exhausted&&cur())beginRoute(cur(),playbackRoute.lastTime);else {routingIntent=true;audio.play().catch(()=>{});}});}catch{}
  navigator.mediaSession.setActionHandler("previoustrack", () => step(-1));
  navigator.mediaSession.setActionHandler("nexttrack", () => step(1));
}

// keep page padding and the Up next panel clear of the player bar
new ResizeObserver(() => document.documentElement.style.setProperty("--ph", $("#player").offsetHeight + "px")).observe($("#player"));

// the site name (top left) opens the landing page only
$("#brand").addEventListener("click", (e) => {
  if (location.hash === "#home") { e.preventDefault(); $("#q").value = ""; query = ""; commitSearch(); window.scrollTo(0, 0); }
});

// ---------- admin gear + login dialog ----------
$("#gear").addEventListener("click", async () => {
  if (currentAccount?.authenticated && currentAccount.role === "user") return;
  try { if ((await (await fetch("/api/me")).json()).admin) { location.href = "/admin.html"; return; } } catch {}
  $("#dlg").showModal(); $("#lid").focus();
});
$("#lcancel").addEventListener("click", () => $("#dlg").close());
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: $("#lid").value, password: $("#lpw").value }) });
  if (r.ok) { window.waspGuestAds?.changed(true);accountEpoch++;resetDelta();const me=await r.json(); $("#dlg").close(); $("#lpw").value=""; $("#lerr").textContent=""; await refreshAccount(); if(me.role === "admin")location.href="/admin.html";else {const already=location.hash==="#profile";location.hash="#profile";if(already)render();} } else $("#lerr").textContent = (await r.json()).error;
});


// User playlists, including remote tracks. All actions are explicitly initiated by the signed-in user.
let currentAccount=null,accountStateReady=false;
// The signed-in avatar uses WASP's own protected profile API. It is fetched
// only when the account changes or its picture changes, never on each 30s poll.
let headerAvatarOwner='',headerAvatarURL='',headerAvatarRequest=0;
function renderHeaderAvatar(){
  const signedIn=!!currentAccount?.authenticated;
  const img=$("#accountAvatarImage"),fallback=$("#accountAvatarFallback");
  const avatar=headerAvatarURL&&signedIn?headerAvatarURL:'';
  if(avatar){if(img.getAttribute('src')!==avatar)img.src=avatar;img.hidden=false;fallback.hidden=true;}
  else{img.hidden=true;img.removeAttribute('src');fallback.hidden=false;
    fallback.replaceChildren();
    if(signedIn){fallback.textContent=[...String(currentAccount.username||'?')][0]?.toUpperCase()||'?';}
    else{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');const use=document.createElementNS('http://www.w3.org/2000/svg','use');use.setAttribute('href','#i-user');svg.append(use);fallback.append(svg);}
  }
}
async function refreshAccountAvatar(force=false){
  const owner=currentAccount?.authenticated&&currentAccount.role==='user'?String(currentAccount.username||''):'';
  if(!owner){headerAvatarRequest++;headerAvatarOwner='';headerAvatarURL='';renderHeaderAvatar();return;}
  if(!force&&headerAvatarOwner===owner)return;
  const ticket=++headerAvatarRequest;
  headerAvatarOwner=owner;headerAvatarURL='';renderHeaderAvatar();
  try{
    const r=await fetch('/api/social/me',{cache:'no-store'});
    if(!r.ok)throw Error('Profile photo unavailable');
    const data=await r.json();
    if(ticket!==headerAvatarRequest||currentAccount?.username!==owner||!currentAccount?.authenticated)return;
    // Only accept a same-origin, versioned avatar route, not arbitrary URLs.
    const candidate=String(data?.avatar_url||'');
    headerAvatarURL=/^\/social\/avatar\/[0-9a-f-]{36}\?v=\d+$/i.test(candidate)?candidate:'';
    renderHeaderAvatar();
  }catch{if(ticket===headerAvatarRequest&&currentAccount?.username===owner){headerAvatarOwner='';headerAvatarURL='';renderHeaderAvatar();}}
}
$("#accountAvatarImage").addEventListener('error',()=>{$("#accountAvatarImage").hidden=true;$("#accountAvatarFallback").hidden=false;});
window.addEventListener('wasp:profile-photo-changed',()=>void refreshAccountAvatar(true));
function closeAccountMenu(){$("#accountDrop").classList.add('hidden');$("#gear").setAttribute('aria-expanded','false');}
function setAccountMenuOpen(open){
  if(!currentAccount?.authenticated){closeAccountMenu();return;}
  $("#accountDrop").classList.toggle('hidden',!open);
  $("#gear").setAttribute('aria-expanded',String(!!open));
  if(open)syncAccountMenuRoute();
}
function syncAccountMenuRoute(){
  const hash=location.hash||'';
  const current=hash==='#profile'?'bio':hash.startsWith('#profile/discover')||(/^#profile\/[0-9a-f-]{36}$/i.test(hash))?'discover':hash.startsWith('#profile/account')?'account':hash.startsWith('#profile/connections')?'connections':hash.startsWith('#user/private')?'playlists':'';
  $("#accountDrop").querySelectorAll('[data-account-route]').forEach(a=>{
    if(a.dataset.accountRoute===current)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
}
let accountRead=0;
function resetAccountViews(){
  accountEpoch++;resetDelta();
  ownedPlaylistIndex.clear();starCache.clear();starRankingCache.clear();
  peerSeed=null;collectionAction++;collectionView=null;richState=null;
  closePlaylistRail();
  playlistRailState={...playlistRailState,selected:'',playlists:[],serverPlaylists:[],imports:new Map(),busy:false};
  playlistRailDrag=null;playlistRailAlbumPending=null;playlistReorderDrag=null;
  for(const id of ['playlistRailItems','playlistRailSongs','playlistTrackTitle','playlistRailNotice']){
    const el=document.getElementById(id);if(el)el.textContent='';
  }
}
async function refreshAccount(){
  const ticket=++accountRead,epoch=accountEpoch;
  const priorUser=currentAccount?.username,priorRole=currentAccount?.role;
  const beforeAuth=Boolean(currentAccount?.authenticated),wasReady=accountStateReady;
  let next=null;
  try {const r=await fetch("/api/me",{cache:'no-store'});next=r.ok?await r.json():null;}catch{}
  if(ticket!==accountRead||epoch!==accountEpoch)return;
  currentAccount=next;
  window.waspGuestAds?.session(next);
  accountStateReady=true;
  const nowAuth=Boolean(currentAccount?.authenticated);
  const switched=wasReady&&(priorUser!==currentAccount?.username||beforeAuth!==nowAuth||priorRole!==currentAccount?.role);
  if(switched)resetAccountViews();
  if(beforeAuth!==nowAuth){
    const {a}=parse();
    renderNav(a==='home'?'':a==='artist'||a==='similar'?'artists':a==='playlist'?'playlists':a==='album'?'recent':a);
  }
  $("#whoami").textContent=currentAccount?.authenticated?currentAccount.username:"Sign In";
  $("#accountMenu").classList.toggle("signed-in",!!currentAccount?.authenticated);
  $("#gear").setAttribute('aria-label',currentAccount?.authenticated?'Profile and account menu':'Log in');
  if(!currentAccount?.authenticated)closeAccountMenu();
  syncAccountMenuRoute();
  void refreshAccountAvatar();
  updatePublishNoticeBadges();
  // Local public announcements belong to every visitor, including guests.
  void pollServerAnnouncements();
  // Keep + visible to guests; it opens a themed sign-in requirement dialog.
  $("#playlistAdd").hidden = false;
  document.querySelectorAll(".album-add").forEach(b=>b.hidden=false);
  // Directly entered private URLs, or an expired session, never retain the
  // account workspace. Public user discovery keeps working without login.
  if(requiresAccountSession(parse())){
    if(!nowAuth){if(location.hash!=='#home')location.hash='#home';}
    else if(!wasReady||switched)render();
  }else if(switched)render();
}
const postJSON=(url,body,method="POST")=>fetch(url,{method,headers:{"content-type":"application/json"},body:JSON.stringify(body)});

// v18.1.1: public server-local announcements, including visitors without accounts.
// Brief shared-edge cached polling provides a near-live feed without a paid
// third-party push service or a long-running Worker/D1 connection. Notices are
// remembered in this origin's browser cache until dismissed/fully displayed.
const ANNOUNCEMENTS_SEEN='wasp-announcements-handled-v1811';
const ANNOUNCEMENTS_STARTED='wasp-announcements-started-v1811';
const ANNOUNCEMENTS_SOUND='wasp-announcements-sound-v1811';
const ANNOUNCEMENT_TTL_MS=10*60*1000;
function announcementExpiresAt(notice){
  const created=Number(notice?.created_at);
  return Number.isFinite(created)&&created>0 ? created+ANNOUNCEMENT_TTL_MS : 0;
}
function announcementIsActive(notice,now=Date.now()){
  const expiry=announcementExpiresAt(notice);
  return !!notice?.id&&expiry>now&&Number(notice.created_at)<=now+60000;
}
let announcementInterval=2000;
let announcementTimer=null,announcementPollTime=0,announcementPolling=false;
let announcementQueue=[],announcementVisible=false,announcementCurrent=null;
let announcementAudio=null;
function announcementHandled(){return new Set(store.get(ANNOUNCEMENTS_SEEN,[]));}
function finishAnnouncement(id){
  store.set(ANNOUNCEMENTS_SEEN,[...new Set([...announcementHandled(),id])].slice(-150));
  const starts=store.get(ANNOUNCEMENTS_STARTED,{});delete starts[id];store.set(ANNOUNCEMENTS_STARTED,starts);
}
function announcementSoundEnabled(){return store.get(ANNOUNCEMENTS_SOUND,true)!==false;}
function prepareAnnouncementAudio(){
  if(!announcementSoundEnabled()||announcementAudio)return;
  try {const AC=window.AudioContext||window.webkitAudioContext;if(AC)announcementAudio=new AC();}catch{}
}
// Unlock WebAudio only after a user gesture; autoplay policies may suppress
// sound for passive visitors. The separate audio graph never touches playback.
document.addEventListener('pointerdown',()=>{
  prepareAnnouncementAudio();
  if(announcementAudio?.state==='suspended')announcementAudio.resume().catch(()=>{});
},{passive:true});
function dingServerAnnouncement(){
  if(!announcementSoundEnabled()||document.hidden)return;
  try{
    prepareAnnouncementAudio();const ctx=announcementAudio;if(!ctx||ctx.state!=='running')return;
    const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.type='sine';osc.frequency.setValueAtTime(880,now);
    osc.frequency.exponentialRampToValueAtTime(1174.66,now+0.10);
    gain.gain.setValueAtTime(0.0001,now);
    gain.gain.exponentialRampToValueAtTime(0.026,now+0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001,now+0.16);
    osc.connect(gain);gain.connect(ctx.destination);osc.start(now);osc.stop(now+0.17);
  }catch{/* Never interrupt music or announcements if audio is unavailable. */}
}
function suspendAnnouncement(){
  clearTimeout(announcementTimer);announcementTimer=null;
  $('#serverAnnouncements').replaceChildren();announcementVisible=false;
  const previous=announcementCurrent;announcementCurrent=null;return previous;
}
function showNextServerAnnouncement(){
  if(announcementVisible)return;
  const box=$('#serverAnnouncements');
  while(announcementQueue.length){
    const notice=announcementQueue.shift();
    if(!announcementIsActive(notice))continue;
    if(announcementHandled().has(notice.id))continue;
    const starts=store.get(ANNOUNCEMENTS_STARTED,{});
    const began=Number(starts[notice.id])||Date.now();
    if(!starts[notice.id]){starts[notice.id]=began;store.set(ANNOUNCEMENTS_STARTED,starts);}
    const remaining=Math.min(30000-(Date.now()-began),announcementExpiresAt(notice)-Date.now());
    if(remaining<=0){finishAnnouncement(notice.id);continue;}
    const card=document.createElement('div');card.className='wasp-announcement';card.dataset.severity=notice.severity||'info';
    const opacity=Number(notice.opacity);
    card.style.setProperty('--announcement-opacity',String(Number.isFinite(opacity)?Math.max(.5,Math.min(.98,opacity)):.87));
    const titleRow=document.createElement('div');titleRow.className='announcement-heading';
    const title=document.createElement('strong');title.textContent=notice.title;
    const sound=document.createElement('button');sound.type='button';sound.className='announcement-sound';
    const updateSound=()=>{sound.textContent=announcementSoundEnabled()?'♪':'♪̸';sound.title=announcementSoundEnabled()?'Mute announcement ding':'Enable announcement ding';sound.setAttribute('aria-label',sound.title);sound.setAttribute('aria-pressed',String(announcementSoundEnabled()));};
    updateSound();sound.onclick=()=>{store.set(ANNOUNCEMENTS_SOUND,!announcementSoundEnabled());updateSound();};
    const close=document.createElement('button');close.type='button';close.className='announcement-close';close.setAttribute('aria-label','Dismiss announcement');close.textContent='×';
    const body=document.createElement('div');body.className='announcement-body';body.textContent=notice.body;
    titleRow.append(title,sound,close);card.append(titleRow,body);box.replaceChildren(card);
    announcementVisible=true;announcementCurrent=notice;
    const dismiss=()=>{suspendAnnouncement();finishAnnouncement(notice.id);showNextServerAnnouncement();};
    close.onclick=dismiss;
    announcementTimer=setTimeout(dismiss,remaining);
    dingServerAnnouncement();
    return;
  }
}
async function pollServerAnnouncements(force=false){
  if(announcementPolling||document.hidden)return;
  if(readNetworkFlag()&&Date.now()-announcementPollTime<(force?1000:announcementInterval))return;
  if(!force&&Date.now()-announcementPollTime<2000)return;
  announcementPolling=true;announcementPollTime=Date.now();
  let state='error';
  const controller=new AbortController(),deadline=readNetworkFlag()?setTimeout(()=>controller.abort(),12000):null;
  try{
    const r=await fetch('/api/announcements',{cache:'no-store',signal:controller.signal});
    if(!r.ok)return;
    const data=await r.json(),handled=announcementHandled(),now=Date.now();
    // A tab can remain open during expiry or receive a stale edge response.
    // Neither a current nor queued message is allowed past its fixed deadline.
    if(announcementCurrent&&!announcementIsActive(announcementCurrent,now)){
      const expired=suspendAnnouncement();if(expired)finishAnnouncement(expired.id);
    }
    announcementQueue=announcementQueue.filter(a=>announcementIsActive(a,now));
    const queued=new Set(announcementQueue.map(x=>x.id));
    const incoming=(Array.isArray(data.items)?data.items:[]).filter(a=>announcementIsActive(a,now)&&!handled.has(a.id)&&!queued.has(a.id)&&a.id!==announcementCurrent?.id);
    // New messages take precedence over an older displayed announcement.
    // A preempted message retains its original remaining display time.
    if(incoming.length&&announcementCurrent){
      const previous=suspendAnnouncement();
      if(previous)announcementQueue.push(previous);
    }
    // The feed is newest-first, so place new messages ahead of old backlog.
    announcementQueue=[...incoming,...announcementQueue];
    state=incoming.length||announcementCurrent||announcementQueue.length?'active':'idle';
    showNextServerAnnouncement();
  }catch{/* Temporary network errors do not interrupt the music player. */}
  finally{clearTimeout(deadline);announcementPolling=false;if(readNetworkFlag())announcementInterval=nextInterval(announcementInterval,state);}
}
window.addEventListener('focus',()=>void pollServerAnnouncements(true));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void pollServerAnnouncements(true);});
window.addEventListener('online',()=>void pollServerAnnouncements(true));
// WASP v18.10.3: lazy-load profile UI when the in-page profile route opens.
// An absent/stale social-profile asset must never block the music player boot.
let socialProfileModulePromise = null;
async function loadSocialProfileModule() {
  if (!socialProfileModulePromise) {
    socialProfileModulePromise = import('/social-profile.mjs?v=19.3.1i').catch(error => {
      socialProfileModulePromise = null;
      throw new Error('The social-profile module could not be loaded. Verify public/social-profile.mjs was uploaded and hard-refresh the browser. (' + (error?.message || 'Asset unavailable') + ')');
    });
  }
  return socialProfileModulePromise;
}
// WASP v18.10.3 — in-page profile workspace; #list is replaced, never #audio.
let accountSettingsTemplate = null;
let accountSettingsOpenToken = 0;
let accountSettingsTabToken = 0;
let selectedProfileUserId = '';
function settingsTab(value){return ["account","bio","discover","connections"].includes(value)?value:(["publish","mobile"].includes(value)?"connections":"bio");}
function settingsFeedback(node,message,error=false){
  if(!node)return;
  node.textContent=message;
  node.classList.toggle('err',Boolean(error));
}
async function renderAccountSettingsSection(which="account"){
  which=settingsTab(which);
  const token=++accountSettingsTabToken;
  const root=document.querySelector('#list #accountSettingsLayout');
  if(!root)return;
  root.querySelectorAll('[data-settings-tab]').forEach(button=>{
    const selected=button.dataset.settingsTab===which;
    if(selected)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  });
  const place=root.querySelector('#accountSettingsContent');
  place.innerHTML='<p class="muted">Loading settings…</p>';
  try {
    const res=await fetch('/api/me',{cache:'no-store'});
    if(!res.ok)throw Error('Unable to check your account session.');
    const me=await res.json();
    if(token!==accountSettingsTabToken || !root.isConnected||parse().a!=="profile")return;
    if(!me.authenticated){
      root.querySelectorAll('[data-settings-tab]').forEach(tab=>{
        if(tab.dataset.settingsTab!=='discover')tab.remove();
      });
      root.querySelector('[data-profile-logout]')?.remove();
      // A session may have expired between route navigation and the API check.
      // All nonpublic account sections go back Home, never to a login-style Bio.
      if(which!=='discover'){
        if(location.hash!=='#home')location.hash='#home';
        return;
      }
    }
    // User discovery is public: guests and administrators may browse members.
    // Only editing their own Bio or account security settings requires sign-in.
    if(which==='discover'){
      const {renderUserDirectory}=await loadSocialProfileModule();
      if(token!==accountSettingsTabToken||!root.isConnected||parse().a!=="profile")return;
      await renderUserDirectory(place,{selectedUserId:selectedProfileUserId,isCurrent:()=>token===accountSettingsTabToken&&root.isConnected&&parse().a==='profile'});return;
    }
    if(!me.authenticated){
      place.innerHTML='<p>Sign in or register to create and manage your WASP profile.</p><div class="profile-guest-actions"><button type="button" class="btn" id="settingsSignIn">Sign in</button><button type="button" class="btn ghost" id="settingsRegister">Register</button></div>';
      place.querySelector('#settingsSignIn').onclick=()=>{$('#dlg').showModal();$('#lid').focus();};
      place.querySelector('#settingsRegister').onclick=()=>{$('#registerDlg').showModal();$('#regUser').focus();};
      return;
    }
    if(me.role==='user'&&which==='bio'){
      const {renderBioProfile}=await loadSocialProfileModule();
      if(token!==accountSettingsTabToken||!root.isConnected||parse().a!=="profile")return;
      await renderBioProfile(place,{isCurrent:()=>token===accountSettingsTabToken&&root.isConnected&&parse().a==='profile'});return;
    }
    if(me.role!=='user'){
      place.innerHTML='<p>Administrator account settings are managed in the admin dashboard.</p><a class="btn account-admin-link" href="/admin.html#account">Open admin account settings</a>';
      return;
    }
    if(which==='connections'){
      // Mobile bridge may be disabled or unavailable; publishing still works.
      const response=await fetch('/api/user/mobile-keys',{cache:'no-store'});
      const mobile=response.ok?await response.json():{enabled:false,secret_ready:false,keys:[]};
      if(token!==accountSettingsTabToken||!root.isConnected||parse().a!=="profile")return;
      place.innerHTML=`<div class="settings-panel"><h3>WASP Mobile Bridge <span class="muted">· v16.0.5 staging</span></h3>
        <p class="muted">Connect Subsonic / OpenSubsonic applications to this WASP server. Use a separate key per device. Do not enter your WASP website password into a mobile player.</p>
        <p><strong>Server URL:</strong> <code>${esc(location.origin)}/mobile</code> <button type="button" class="btn ghost" id="copyMobileUrl">Copy URL</button></p>
        <p class="muted">Server status: ${mobile.enabled?'Enabled':'Disabled by administrator'}. ${mobile.secret_ready?'Mobile credentials available.':'Setup required. Ask an administrator to configure the secret under Admin → Network → Mobile Bridge.'}</p>
        <form id="createMobileKey" class="password-form" autocomplete="off"><label>Device / app name
          <input name="label" required minlength="2" maxlength="64" placeholder="My Android music player"></label>
          <button type="submit" class="btn" ${!mobile.enabled||!mobile.secret_ready?'disabled':''}>Generate mobile app key</button></form>
        <div id="mobileSecretBox" class="hidden" role="status" aria-live="polite"></div>
        <p id="mobileFeedback" class="msg" role="status" aria-live="polite"></p>
        <h3>Connected devices</h3><div id="mobileKeyList">${mobile.keys.length?mobile.keys.map(k=>`<div class="published-peer-row"><div><strong>${esc(k.label)}</strong><p class="muted">Created ${new Date(k.created_at).toLocaleString()}</p></div><button type="button" class="btn ghost" data-revoke-mobile="${esc(k.id)}">Revoke</button></div>`).join(''):'<p class="muted">No mobile keys yet.</p>'}</div>
        <p class="muted">The key is displayed once. Storing it in your chosen music player gives that app access to this WASP server until you revoke it.</p></div>`;
      place.querySelector('#copyMobileUrl').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+'/mobile');settingsFeedback(place.querySelector('#mobileFeedback'),'Server URL copied.');}catch{settingsFeedback(place.querySelector('#mobileFeedback'),'Copy the server URL shown above.',true);}};
      place.querySelector('#createMobileKey').onsubmit=async e=>{
        e.preventDefault();const form=e.currentTarget,button=form.querySelector('button');button.disabled=true;
        try{
          const res=await postJSON('/api/user/mobile-keys',{label:form.elements.label.value});
          const v=await res.json();if(!res.ok)throw Error(v.error||'Could not create mobile key.');
          const secret=place.querySelector('#mobileSecretBox');secret.classList.remove('hidden');secret.replaceChildren();
          secret.classList.add('mobile-key-reveal');
          const heading=document.createElement('p');heading.className='mobile-key-heading';heading.textContent='Copy this key now — it will not be shown again.';
          const pill=document.createElement('div');pill.className='mobile-key-pill';
          const code=document.createElement('code');code.className='mobile-key-value';code.textContent=v.secret;
          const copy=document.createElement('button');copy.type='button';copy.className='mobile-key-copy';
          copy.setAttribute('aria-label','Copy mobile app key');copy.setAttribute('title','Copy mobile app key');
          copy.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
          const notice=document.createElement('p');notice.className='mobile-key-notice';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
          copy.onclick=async()=>{
            try{
              await navigator.clipboard.writeText(v.secret);
              notice.textContent='Mobile app key copied to clipboard!';
              notice.classList.remove('err');
              settingsFeedback(place.querySelector('#mobileFeedback'),'Key copied successfully.');
            }catch{
              notice.textContent='Automatic copy unavailable. Select the key above to copy it.';
              notice.classList.add('err');
              settingsFeedback(place.querySelector('#mobileFeedback'),'Could not copy key automatically.',true);
            }
          };
          pill.append(code,copy);secret.append(heading,pill,notice);
          form.reset();const list=place.querySelector('#mobileKeyList');
          const row=document.createElement('div');row.className='published-peer-row';const label=document.createElement('strong');label.textContent=v.label;
          const revoke=document.createElement('button');revoke.type='button';revoke.className='btn ghost';revoke.textContent='Revoke';revoke.dataset.revokeMobile=v.id;
          row.append(label,revoke);list.querySelector('.muted')?.remove();list.prepend(row);
          settingsFeedback(place.querySelector('#mobileFeedback'),'Mobile key created. Store it securely.');
        }catch(err){settingsFeedback(place.querySelector('#mobileFeedback'),err.message,true);}
        finally{button.disabled=!mobile.enabled||!mobile.secret_ready;}
      };
      place.querySelector('#mobileKeyList').addEventListener('click',async e=>{
        const button=e.target.closest('[data-revoke-mobile]');if(!button)return;
        if(!confirm('Revoke access for this mobile device?'))return;
        button.disabled=true;
        try{const r=await fetch('/api/user/mobile-keys/'+encodeURIComponent(button.dataset.revokeMobile),{method:'DELETE'});if(!r.ok)throw Error('Could not revoke key.');button.closest('.published-peer-row')?.remove();settingsFeedback(place.querySelector('#mobileFeedback'),'Mobile device revoked.');}
        catch(err){settingsFeedback(place.querySelector('#mobileFeedback'),err.message,true);button.disabled=false;}
      });
      // Continue below to append publishing options in the same connection tab.
    }
    if(which==='connections'){
      const res=await fetch('/api/user/publish',{cache:'no-store'});
      if(!res.ok)throw Error('Unable to load publishing settings.');
      const data=await res.json();
      if(token!==accountSettingsTabToken || !root.isConnected||parse().a!=="profile")return;
      if(currentAccount){currentAccount.publish_notice=false;updatePublishNoticeBadges();}
      place.insertAdjacentHTML('beforeend',`<div class="settings-panel"><h3>Publish WASP links</h3><p class="muted">Contribute public HTTPS WASP servers to expand the catalogue. Links are added as peers only, never as the administrator's primary server. Publishing requires permission from an administrator.</p>
        ${data.enabled ? `<form id="publishLinkForm" class="form"><input type="url" id="publishUrl" required maxlength="250" placeholder="https://your-wasp.example.org" aria-label="WASP server URL"><button class="btn" type="submit">Add link</button></form>` : `<p class="msg">Publishing has not been enabled for this account.</p>${data.request_pending?'<p class="publish-pending">Your request to publish is pending administrator approval.</p>':'<button class="btn" type="button" id="requestPublish">Request to Publish</button>'}`}
        <p id="publishFeedback" class="msg" role="status" aria-live="polite"></p><h3>Your submitted links</h3>
        <div id="myPublishedLinks">${Array.isArray(data.links) && data.links.length ? data.links.map(l=>`<div class="published-peer-row"><div><b>${esc(l.name||'WASP')}</b><p class="muted">${esc(l.url)} · ${l.online?'Online':'Offline'} · ${Number(l.track_count)||0} tracks</p></div><button class="btn ghost" data-unpublish="${esc(l.id)}" type="button">Remove</button></div>`).join('') : '<p class="muted">No links published yet.</p>'}</div></div>`);
      place.querySelector('#requestPublish')?.addEventListener('click',async e=>{
        const button=e.currentTarget;button.disabled=true;
        try {const r=await postJSON('/api/user/publish/request',{});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Could not send request.');await renderAccountSettingsSection('connections');}
        catch(err){settingsFeedback(place.querySelector('#publishFeedback'),err.message,true);button.disabled=false;}
      });
      place.querySelector('#publishLinkForm')?.addEventListener('submit',async e=>{
        e.preventDefault();const form=e.currentTarget,button=form.querySelector('button');button.disabled=true;
        try {const r=await postJSON('/api/user/publish',{url:form.querySelector('#publishUrl').value});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Unable to publish link.');await renderAccountSettingsSection('connections');}
        catch(err){settingsFeedback(place.querySelector('#publishFeedback'),err.message,true);button.disabled=false;}
      });
      place.querySelectorAll('[data-unpublish]').forEach(button=>button.addEventListener('click',async()=>{
        if(!confirm('Remove this WASP link from your published peers?'))return;
        button.disabled=true;
        try {const r=await fetch('/api/user/publish/'+encodeURIComponent(button.dataset.unpublish),{method:'DELETE'});if(!r.ok)throw Error('Could not remove link.');await renderAccountSettingsSection('connections');}
        catch(err){settingsFeedback(place.querySelector('#publishFeedback'),err.message,true);button.disabled=false;}
      }));
      return;
    }
    place.innerHTML=`<div id="socialAccountProfileSettings"><p class="muted">Loading profile and privacy settings…</p></div><div class="settings-panel"><p class="settings-signed-in">Signed in as <strong>${esc(me.username)}</strong></p>
      <details class="social-account-toggle"><summary>Change username</summary><form id="changeUsernameForm" class="password-form"><label>New username<input type="text" name="username" value="${esc(me.username)}" required minlength="3" maxlength="32" pattern="[A-Za-z0-9_-]{3,32}" autocomplete="username"></label><label>Current password<input type="password" name="password" required autocomplete="current-password"></label><button class="btn" type="submit">Update username</button><p id="usernameFeedback" class="msg" role="status" aria-live="polite"></p></form></details>
      <details class="social-account-toggle"><summary>Change password</summary><form id="changePasswordForm" class="password-form"><label>Current password<input type="password" name="current" required autocomplete="current-password"></label><label>New password<input type="password" name="password" required minlength="8" autocomplete="new-password"></label><label>Confirm new password<input type="password" name="confirm" required minlength="8" autocomplete="new-password"></label><button class="btn" type="submit">Update password</button><p id="passwordFeedback" class="msg" role="status" aria-live="polite"></p></form></details></div>`;
    place.querySelector('#changeUsernameForm').addEventListener('submit',async e=>{
      e.preventDefault();const form=e.currentTarget,button=form.querySelector('button');button.disabled=true;
      try {const data=Object.fromEntries(new FormData(form));const r=await postJSON('/api/user/username',data,'PUT');const j=await r.json().catch(()=>({}));
        if(!r.ok)throw Error(j.error||'Username change failed.');
        form.elements.password.value='';await refreshAccount();
        if(!form.isConnected)return;
        place.querySelector('.settings-signed-in strong').textContent=currentAccount?.username||data.username;
        form.elements.username.value=currentAccount?.username||data.username;
        settingsFeedback(place.querySelector('#usernameFeedback'),'Username updated.');
      }catch(err){settingsFeedback(place.querySelector('#usernameFeedback'),err.message,true);}
      finally{button.disabled=false;}
    });
    // Biography and public profile visibility are edited here, not on Bio.
    // Load independently so a social API failure never hides password controls.
    const socialSettingsMount=place.querySelector('#socialAccountProfileSettings');
    void loadSocialProfileModule().then(({renderSocialProfileSettings})=>
      renderSocialProfileSettings(socialSettingsMount,{isCurrent:()=>token===accountSettingsTabToken&&root.isConnected&&parse().a==="profile"&&socialSettingsMount.isConnected})
    ).catch(err=>{if(socialSettingsMount.isConnected)socialSettingsMount.textContent=err.message||'Profile settings unavailable.';});
    place.querySelector('#changePasswordForm').addEventListener('submit',async e=>{
      e.preventDefault();const form=e.currentTarget,button=form.querySelector('button');button.disabled=true;
      try {const r=await postJSON('/api/user/password',Object.fromEntries(new FormData(form)));const j=await r.json().catch(()=>({}));
        if(!r.ok)throw Error(j.error||'Password change failed.');form.reset();
        settingsFeedback(place.querySelector('#passwordFeedback'),'Password changed successfully.');
      }catch(err){settingsFeedback(place.querySelector('#passwordFeedback'),err.message,true);}
      finally{button.disabled=false;}
    });
  }catch(err){
    if(token===accountSettingsTabToken && root.isConnected && parse().a==='profile'){
      place.replaceChildren();const feedback=document.createElement('p');feedback.className='msg err';feedback.setAttribute('role','alert');feedback.textContent=err.message||'Unable to load settings.';place.append(feedback);
      const retry=document.createElement('button');retry.type='button';retry.className='btn ghost';retry.textContent='Retry';retry.onclick=()=>renderAccountSettingsSection(which);place.append(retry);
    }
  }
}
async function renderProfileWorkspace(section='bio',memberId=''){
  section=settingsTab(section);selectedProfileUserId=memberId||'';
  const seq=++accountSettingsOpenToken;
  const mount=$('#list');
  mount.innerHTML='<p class="muted">Loading profile…</p>';
  try{
    if(!accountSettingsTemplate){
      const r=await fetch('/account-settings.html',{cache:'no-store'});
      if(!r.ok)throw Error('Unable to load the profile workspace.');
      const doc=new DOMParser().parseFromString(await r.text(),'text/html');
      accountSettingsTemplate=doc.querySelector('#accountSettingsLayout');
      if(!accountSettingsTemplate)throw Error('Profile workspace template is unavailable.');
    }
    if(seq!==accountSettingsOpenToken||parse().a!=='profile')return;
    mount.replaceChildren(accountSettingsTemplate.cloneNode(true));
    const shell=mount.querySelector('#accountSettingsLayout');
    if(!currentAccount?.authenticated){
      // Don't flash private tabs while the guest directory is being fetched.
      shell.querySelectorAll('[data-settings-tab]').forEach(tab=>{
        if(tab.dataset.settingsTab!=='discover')tab.remove();
      });
      shell.querySelector('[data-profile-logout]')?.remove();
    }
    shell.querySelector('[data-profile-logout]')?.addEventListener('click',()=>void logOutWithoutReload());
    // User playlists are managed at #user/private; no popup and no reload.
    shell.querySelectorAll('[data-settings-tab]').forEach(link=>{
      const active=link.dataset.settingsTab===section;
      if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
    });
    await renderAccountSettingsSection(section);
  }catch(err){if(seq===accountSettingsOpenToken&&parse().a==='profile')mount.textContent=err.message||'Profile unavailable.';}
}
// Auth state changes must not unmount or reset the player, its queue, or #audio.
async function logOutWithoutReload(){
  try{
    const response=await fetch('/api/logout',{method:'POST'});
    if(!response.ok)throw Error('Could not log out.');
    window.waspGuestAds?.changed(false);accountEpoch++;resetDelta();
    $('#accountDrop')?.classList.add('hidden');
    await refreshAccount();
    // Replace only the browsing view; audio is a sibling of #list and keeps playing.
    if(['profile','user','userplaylist'].includes(parse().a))location.hash='#home';
    else render();
  }catch(error){popup('Log out failed',error.message||'Please try again.');}
}

function canManagePlaylists() { return Boolean(currentAccount?.authenticated && (currentAccount.role === "user" || currentAccount.role === "admin")); }
function requireUserForPlaylist() {
  if (canManagePlaylists()) return false;
  $("#signinRequiredDlg").showModal();
  return true;
}
$("#signinRequiredCancel").onclick = () => $("#signinRequiredDlg").close();
$("#signinRequiredLogin").onclick = () => {
  $("#signinRequiredDlg").close();
  $("#dlg").showModal();
};
$("#signinRequiredRegister").onclick = () => {
  $("#signinRequiredDlg").close();
  $("#registerDlg").showModal();
};
async function openPlaylistAdd(ids){
  if(requireUserForPlaylist()) return;
  const d=$("#playlistDialog"), list=$("#playlistOptions");
  d.dataset.ids=ids.join(",");
  const r=await fetch("/api/user/playlists");
  if(!r.ok){alert("Please sign in again.");return;}
  const ps=await r.json();
  list.innerHTML=ps.length?ps.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} (${p.is_public?"public":"private"})</option>`).join(""):`<option value="">Create a playlist first</option>`;
  $("#playlistMessage").textContent="";
  d.showModal();
}
async function addToPlaylist(id,ids){
  for(const tid of ids){
    const t=byId[tid];if(!t)continue;
    let ref=tid;
    if(t.origin){const r=await postJSON("/api/peer-track-ref",{origin:registeredPeerOrigin(t.origin),id:t.remote_id || (t.origin && String(t.id).startsWith(t.origin+"|") ? String(t.id).slice(t.origin.length+1) : t.id),title:t.title,artist:primaryArtist(t),album:albumName(t),duration:t.duration,cover_url:t.cover_url || ""});const j=await r.json();if(!r.ok)throw Error(j.error||"Peer unavailable");ref=j.ref;}
    const r=await postJSON(`/api/user/playlists/${enc(id)}/tracks`,{track_id:ref});
    if(!r.ok)throw Error((await r.json()).error||"Could not add track");
  }
}
$("#playlistAdd").addEventListener("click",()=>{const t=cur();if(t)openPlaylistAdd([t.id]);});


// v18.9.7d: persistent My Playlists rail. The audio element, route and main
// player remain mounted while browsing or dragging into this panel.
const playlistRailEl=$('#myPlaylistRail'),playlistTracksEl=$('#myPlaylistTracks');
const playlistAlbumDlg=$('#playlistRailAlbumDlg');
let playlistRailState={open:false,tracksOpen:false,selected:'',playlists:[],serverPlaylists:[],imports:new Map(),busy:false,deletePlaylists:false,deleteTracks:false};
let playlistRailDrag=null,playlistRailAlbumPending=null,playlistReorderDrag=null,playlistReorderSuppressUntil=0;
const railRemovalHint=document.createElement('div');railRemovalHint.className='playlist-drag-removal-hint';railRemovalHint.setAttribute('role','status');railRemovalHint.setAttribute('aria-live','off');document.body.append(railRemovalHint);
const playlistRailHideTimers=new WeakMap();
function playlistRailMessage(message){$('#playlistRailNotice').textContent=message||'';}
function playlistRailIcon(p){return ownedPlaylistCover(p);}
function playlistRailSelected(){return playlistRailState.playlists.find(p=>p.id===playlistRailState.selected)||null;}
// Animate while keeping the exiting panel mounted until its transition ends.
// A rapid close/open cancels the stale hiding timer and retains the player's state.
function playlistPanelVisibility(panel,open){
  const old=playlistRailHideTimers.get(panel);if(old)clearTimeout(old);
  if(open){
    if(panel.hidden){panel.hidden=false;panel.classList.remove('rail-visible');
      requestAnimationFrame(()=>{if(!panel.hidden&&(panel===playlistRailEl?playlistRailState.open:playlistRailState.tracksOpen))panel.classList.add('rail-visible');});
    }else panel.classList.add('rail-visible');
  }else if(!panel.hidden){
    panel.classList.remove('rail-visible');
    playlistRailHideTimers.set(panel,setTimeout(()=>{
      if(!panel.classList.contains('rail-visible'))panel.hidden=true;
      playlistRailHideTimers.delete(panel);
    },210));
  }
}
function playlistRailSyncLayout(){
  document.body.classList.toggle('playlist-rail-open',playlistRailState.open);
  document.body.classList.toggle('playlist-track-open',playlistRailState.open&&playlistRailState.tracksOpen);
  playlistPanelVisibility(playlistRailEl,playlistRailState.open);
  playlistPanelVisibility(playlistTracksEl,playlistRailState.open&&playlistRailState.tracksOpen);
  playlistRailEl.classList.toggle('playlist-delete-mode',playlistRailState.deletePlaylists);
  playlistTracksEl.classList.toggle('playlist-delete-mode',playlistRailState.deleteTracks);
  $('#playlistRailDelete').setAttribute('aria-pressed',String(playlistRailState.deletePlaylists));
  $('#playlistTrackDelete').setAttribute('aria-pressed',String(playlistRailState.deleteTracks));
}
function closePlaylistRailTracks(){playlistRailState.tracksOpen=false;playlistRailState.deleteTracks=false;playlistRailSyncLayout();}
function closePlaylistRail(){playlistRailState.open=false;playlistRailState.tracksOpen=false;playlistRailState.deleteTracks=false;playlistRailState.deletePlaylists=false;playlistRailSyncLayout();}
function playlistRailPaint(){
  const items=$('#playlistRailItems');
  const ordered=playlistRailOrder(playlistRailState.playlists,playlistRailState.imports);
  items.innerHTML=ordered.map(p=>{const s=playlistRailStatus(p,playlistRailState.imports),selected=p.id===playlistRailState.selected;
    return `<article class="playlist-rail-entry${selected?' active':''}${s.kind==='unfinished'?' is-unfinished':''}" data-rail-playlist="${esc(p.id)}" draggable="${!playlistRailState.deletePlaylists}" tabindex="0" title="Drag to reorder · Alt+Up/Down to move" aria-label="${esc(p.name)} · ${s.label}">
      <div class="playlist-rail-cover" title="Play ${esc(p.name)}">${playlistRailIcon(p)}<button type="button" class="playlist-rail-play" data-rail-play="${esc(p.id)}" aria-label="Play ${esc(p.name)}"><span class="playlist-rail-play-icon">▶</span></button><button type="button" class="playlist-rail-trash" data-rail-delete-playlist="${esc(p.id)}" aria-label="Delete playlist ${esc(p.name)}" title="Delete playlist only">🗑</button></div>
      <div class="playlist-rail-info"><b>${esc(p.name)}</b><small>${plural(arr(p.tracks).length,'song')}</small><span class="playlist-rail-status ${s.kind}">${esc(s.label)}</span>${s.details?`<small class="playlist-rail-progress">${esc(s.details)}</small>`:''}</div>
    </article>`;
  }).join('')||'<p class="muted playlist-rail-empty">No private playlists yet. Create one to start.</p>';
  // Administrators see server-created playlists too, distinctly labelled. They
  // are not editable through the private user-playlist API.
  if(currentAccount?.role==='admin' && playlistRailState.serverPlaylists.length){
    items.insertAdjacentHTML('beforeend',`<h3 class="playlist-rail-section">Server playlists · Admin</h3>`+
      playlistRailState.serverPlaylists.map(p=>`<article class="playlist-rail-entry playlist-server-entry" data-rail-server="${esc(p.id)}" tabindex="0" aria-label="Open server playlist ${esc(p.name)}">
        <div class="playlist-rail-cover">${mosaic(p)}<button type="button" class="playlist-rail-play" data-rail-server-play="${esc(p.id)}" aria-label="Play ${esc(p.name)}"><span class="playlist-rail-play-icon">▶</span></button></div>
        <div class="playlist-rail-info"><b>${esc(p.name)}</b><small>${plural(arr(p.tracks).length,'song')}</small><span class="playlist-rail-status">Server</span></div>
      </article>`).join(''));
  }
}
async function playlistRailRefresh(){
  if(playlistRailState.busy)return;
  const state=playlistRailState,owner=accountEpoch;
  const stale=()=>owner!==accountEpoch||state!==playlistRailState;
  state.busy=true;
  try{
    const [pr,ir]=await Promise.all([fetch('/api/user/playlists',{cache:'no-store'}),fetch('/api/user/spotify-imports',{cache:'no-store'})]);
    if(!pr.ok)throw Error(pr.status===401?'Sign in to access your playlists.':'Unable to load playlists.');
    const playlists=arr(await pr.json());let imports=[];if(ir.ok)imports=arr(await ir.json());
    if(stale())return;
    state.playlists=playlists;
    if(currentAccount?.role==='admin'){
      try{const serverResponse=await fetch('/api/playlists',{cache:'no-store'});state.serverPlaylists=serverResponse.ok?arr(await serverResponse.json()):[];}catch{state.serverPlaylists=[];}
      if(stale())return;
    }else playlistRailState.serverPlaylists=[];
    playlistRailState.imports=new Map(imports.filter(x=>x.playlist_id).map(x=>[String(x.playlist_id),x]));
    if(playlistRailState.selected&&!playlists.some(p=>p.id===playlistRailState.selected)){playlistRailState.selected='';closePlaylistRailTracks();}
    for(const p of playlists)ownedPlaylistIndex.set(p.id,p);
    playlistRailMessage('');playlistRailPaint();
    if(playlistRailState.selected&&playlistRailState.tracksOpen)await playlistRailShowTracks(playlistRailState.selected);
  }catch(e){if(!stale())playlistRailMessage(e.message||'Unable to load playlists.');}finally{state.busy=false;}
}
async function openPlaylistRail(){
  if(requireUserForPlaylist())return;
  setMobileNavOpen(false);playlistRailState.open=true;playlistRailSyncLayout();
  await playlistRailRefresh();
}
function playlistRailTrackIds(p){return playlistDropTrackIds(p?.tracks).filter(id=>byId[id]&&!byId[id].delisted);}
async function playlistRailPeerFallback(p){
  const owner=accountEpoch;
  try{const response=await fetch('/api/user/peer-tracks?playlist_id='+enc(p.id));if(!response.ok)return;
    const rows=arr(await response.json());if(owner!==accountEpoch)return;for(const t of rows){if(!t?.id||byId[t.id]&&!byId[t.id].peer_offline)continue;
      const origin=registeredPeerOrigin(t.origin||'');const direct=peerTrackLookup.get(origin+'|'+t.remote_id)||peerTrackLookup.get(t.origin+'|'+t.remote_id);
      byId[t.id]=direct&&!direct.peer_offline?{...direct,id:t.id}:{...t,artists:[t.artist],peer_offline:true};
    }
  }catch{}
}
async function playlistRailShowTracks(id){
  const owner=accountEpoch;
  if(playlistRailState.selected!==id)playlistRailState.deleteTracks=false;
  playlistRailState.selected=id;playlistRailPaint();
  const p=playlistRailSelected();if(!p){closePlaylistRailTracks();return;}
  playlistRailState.tracksOpen=true;playlistRailSyncLayout();
  $('#playlistTrackTitle').textContent=p.name;
  const container=$('#playlistRailSongs');container.innerHTML='<p class="muted">Loading playlist songs…</p>';
  if(instantLibrary&&fastHomeActive){
    try{
      let offset=0,token='';
      do{
        const page=await collectionPage('mine',id,offset,token);
        if(owner!==accountEpoch||playlistRailState.selected!==id||!playlistRailState.tracksOpen)return;
        saveCollectionRows(page.items);
        token=page.token;offset=page.hasMore?page.next:null;
      }while(offset!==null);
    }catch(error){if(owner===accountEpoch&&playlistRailState.selected===id)container.textContent=error.message;return;}
  }else await playlistRailPeerFallback(p);
  if(owner!==accountEpoch)return;
  if(playlistRailState.selected!==id||!playlistRailState.open||!playlistRailState.tracksOpen)return;
  container.innerHTML=arr(p.tracks).map((raw,i)=>{
    const id=typeof raw==='object'?(raw.ref||raw.track_id||raw.id):raw,t=byId[id];
    return `<button type="button" class="playlist-rail-track" data-rail-track="${esc(id||'')}" draggable="${!playlistRailState.deleteTracks}" title="Drag to reorder · Alt+Up/Down to move" aria-disabled="${!t||t.delisted?'true':'false'}">
      <span class="playlist-rail-track-number">${i+1}</span><span class="playlist-rail-song-art">${t?art(albumArt(t),t.title):'<span class="playlist-rail-unavailable-art">♪</span>'}<span class="playlist-rail-song-action" aria-hidden="true">${playlistRailState.deleteTracks?'🗑':'▶'}</span></span>
      <span class="playlist-rail-track-meta"><b>${esc(t?.title||'Unavailable recording')}</b><small>${esc(t?artistLine(t):'Missing · review from playlist page')}</small></span>
    </button>`;
  }).join('')||'<p class="muted">No songs yet. Drag a song or album here, or use + on a track.</p>';
}
async function playlistRailPlay(p,id=null){
  if(instantLibrary&&fastHomeActive)return playOnDemand('mine',p.id,id);
  await playlistRailPeerFallback(p);
  const ids=playlistRailTrackIds(p);if(!ids.length){popup('Nothing playable','This playlist has no available songs.');return;}
  startQueue(ids,id&&ids.includes(id)?id:ids[0],`Playlist “${p.name}”`,p.id);
}
async function playlistRailCreate(payload=null){
  if(requireUserForPlaylist())return;
  try{
    const used=new Set(playlistRailState.playlists.map(p=>p.name.toLowerCase()));let name='New playlist',num=2;
    while(used.has(name.toLowerCase()))name='New playlist '+num++;
    const ids=payload?.ids?playlistDropTrackIds(payload.ids).filter(id=>byId[id]&&!byId[id].delisted):[];
    if(payload && !ids.length)throw Error('No playable songs were dragged.');
    const refs=ids.length?await registerPlaylistTracks({tracks:ids}):null;
    const r=refs?await postJSON('/api/user/playlists/copy',{name,tracks:refs}):await postJSON('/api/user/playlists',{name,is_public:false});const j=await r.json().catch(()=>({}));
    if(!r.ok)throw Error(j.error||'Unable to create playlist');
    await playlistRailRefresh();
    playlistRailMessage(refs?`Created “${name}” with ${refs.length} song(s).`:`Created “${name}”.`);
    popup('Playlist created',refs?`Created “${name}” with ${refs.length} song(s). Change the cover and visibility in Settings.`:'New empty private playlist. Change its title, cover and visibility in Settings.');
  }catch(e){popup('Playlist not created',e.message||'Try again.');}
}
function playlistRailShowImport(){if(requireUserForPlaylist())return;
  closePlaylistRail();if(location.hash!=='#user/private')location.hash='#user/private';else render();
  requestAnimationFrame(()=>document.querySelector('#spotifyImportUrl')?.focus());
}
$('#playlistRailHubSettings').onclick=playlistRailShowImport;
$('#playlistRailCreate').onclick=()=>playlistRailCreate();
// Drop a track, player cover or entire album directly onto Create Playlist.
const playlistRailCreateBtn=$('#playlistRailCreate');
playlistRailCreateBtn.addEventListener('dragover',e=>{if(!playlistRailDrag?.ids?.length)return;e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';playlistRailCreateBtn.classList.add('rail-create-drop-ready');});
playlistRailCreateBtn.addEventListener('dragleave',()=>playlistRailCreateBtn.classList.remove('rail-create-drop-ready'));
playlistRailCreateBtn.addEventListener('drop',e=>{const payload=playlistRailDrag;if(!payload?.ids?.length)return;e.preventDefault();e.stopPropagation();playlistRailDrag=null;playlistRailCreateBtn.classList.remove('rail-create-drop-ready');playlistRailClearReorder();void playlistRailCreate(payload);});
$('#playlistRailClose').onclick=closePlaylistRail;
$('#playlistTrackClose').onclick=closePlaylistRailTracks;
$('#playlistRailDelete').onclick=()=>{playlistRailState.deletePlaylists=!playlistRailState.deletePlaylists;playlistRailSyncLayout();playlistRailPaint();};
$('#playlistTrackDelete').onclick=()=>{playlistRailState.deleteTracks=!playlistRailState.deleteTracks;playlistRailSyncLayout();const p=playlistRailSelected();if(p)void playlistRailShowTracks(p.id);};
$('#playlistRailSettings').onclick=()=>{const p=playlistRailSelected();if(!p)return;closePlaylistRail();location.hash='#userplaylist/'+enc(p.id);};
async function playlistRailRemovePlaylist(id){
  const p=playlistRailState.playlists.find(row=>row.id===id);if(!p)return;
  if(!confirm(`Delete playlist “${p.name}”? Only this playlist, its cover and saved playlist membership will be deleted. Audio files and songs in other playlists stay intact.`))return;
  try{
    const r=await fetch('/api/user/playlists/'+enc(id),{method:'DELETE'});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Unable to delete playlist.');
    if(playlistRailState.selected===id){playlistRailState.selected='';closePlaylistRailTracks();}
    await playlistRailRefresh();playlistRailMessage(`Deleted “${p.name}”. Music files were not deleted.`);
  }catch(e){popup('Unable to delete playlist',e.message||'Try again.');}
}
async function playlistRailRemoveSong(id){
  const p=playlistRailSelected();if(!p||!id)return;
  try{
    const r=await fetch(`/api/user/playlists/${enc(p.id)}/tracks`,{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({track_id:id})});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Unable to remove this song.');
    await playlistRailRefresh();playlistRailMessage('Removed from playlist only. Music is unchanged.');
  }catch(e){popup('Unable to remove song',e.message||'Try again.');}
}
playlistRailEl.addEventListener('click',e=>{
  if(Date.now()<playlistReorderSuppressUntil)return;
  const remove=e.target.closest('[data-rail-delete-playlist]');
  if(remove){e.stopPropagation();if(playlistRailState.deletePlaylists)void playlistRailRemovePlaylist(remove.dataset.railDeletePlaylist);return;}
  const serverPlay=e.target.closest('[data-rail-server-play]');if(serverPlay){e.stopPropagation();const p=playlistRailState.serverPlaylists.find(p=>p.id===serverPlay.dataset.railServerPlay);if(p){if(instantLibrary&&fastHomeActive)return void playOnDemand("detail",p.id);const ids=playlistRailTrackIds(p);if(ids.length)startQueue(ids,ids[0],`Server playlist “${p.name}”`,p.id);else popup('Nothing playable','No available tracks in this playlist.');}return;}
  const server=e.target.closest('[data-rail-server]');if(server){closePlaylistRail();location.hash='#playlist/'+enc(server.dataset.railServer);return;}
  if(playlistRailState.deletePlaylists)return;
  const play=e.target.closest('[data-rail-play]');if(play){e.stopPropagation();const p=playlistRailState.playlists.find(p=>p.id===play.dataset.railPlay);if(p)void playlistRailPlay(p);return;}
  const entry=e.target.closest('[data-rail-playlist]');if(entry)void playlistRailShowTracks(entry.dataset.railPlaylist);
});
playlistRailEl.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-rail-playlist]')){e.preventDefault();void playlistRailShowTracks(e.target.dataset.railPlaylist);}});
playlistTracksEl.addEventListener('click',e=>{if(Date.now()<playlistReorderSuppressUntil)return;const row=e.target.closest('[data-rail-track]');if(!row)return;if(playlistRailState.deleteTracks){void playlistRailRemoveSong(row.dataset.railTrack);return;}const p=playlistRailSelected();if(!p)return;if(row.getAttribute('aria-disabled')==='true'){popup('Track unavailable','This track is missing or delisted. You can still reorder it.');return;}void playlistRailPlay(p,row.dataset.railTrack);});
// Preserve the existing + add-to-playlist flow and authentication checks.
document.addEventListener('click',e=>{
  const button=e.target.closest('#list [data-add-track]');if(!button)return;
  e.preventDefault();e.stopPropagation();void openPlaylistAdd([button.dataset.addTrack]);
},true);
// Nav click opens the drawer, not a full page redraw. Deep links to existing
// playlist detail / settings retain their original behavior.
document.addEventListener('click',e=>{
  const anchor=e.target.closest('#nav a[href="#user"]');if(!anchor||e.defaultPrevented||e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
  e.preventDefault();if(playlistRailState.open)closePlaylistRail();else void openPlaylistRail();
},true);
// Outside-click dismissal is staged: close the song list first, then the
// playlist rail on the next outside click. Dialogs and the nav toggle are safe.
document.addEventListener('click',e=>{
  // The rail click handler repaints the selected card before this document
  // listener runs. e.target is then detached, so closest('#myPlaylistRail')
  // reports false even though the click started *inside* the rail.
  // composedPath() preserves the original event ancestry until dispatch ends.
  const path=typeof e.composedPath==='function'?e.composedPath():[];
  const controlClick=path.some(node=>node instanceof Element&&node.matches('dialog,#nav a[href="#user"]'))
    || (e.target instanceof Element&&Boolean(e.target.closest('dialog,#nav a[href="#user"]')));
  if(!playlistRailState.open||controlClick||playlistClickWasWithin(e,playlistRailEl,playlistTracksEl))return;
  if(playlistRailState.tracksOpen)closePlaylistRailTracks();else closePlaylistRail();
});
// Reordering uses only exact owned IDs and saves to the server, never localStorage.
async function playlistRailSaveOrder(order){
  const r=await fetch('/api/user/playlists/order',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({order})});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Unable to save playlist order.');
}
async function playlistRailMovePlaylist(source,target,after=false){
  const ordered=playlistRailOrder(playlistRailState.playlists,playlistRailState.imports);
  const first=ordered.find(p=>p.id===source),second=ordered.find(p=>p.id===target);
  if(!first||!second||source===target)return;
  if(playlistRailStatus(first,playlistRailState.imports).kind==='unfinished' !==
     (playlistRailStatus(second,playlistRailState.imports).kind==='unfinished')){
    playlistRailMessage('Unfinished playlists must remain at the bottom.');return;
  }
  const ids=moveRailItem(ordered.map(p=>p.id),source,target,after);
  playlistRailState.playlists.forEach(p=>p.rail_order=ids.indexOf(p.id));playlistRailPaint();
  try{await playlistRailSaveOrder(ids);playlistRailMessage('Playlist order saved.');}
  catch(e){playlistRailMessage(e.message);await playlistRailRefresh();}
}
async function playlistRailMoveTrack(source,target,after=false){
  const p=playlistRailSelected();if(!p||source===target)return;
  const ids=arr(p.tracks).map(raw=>String(typeof raw==='object'?(raw.ref||raw.track_id||raw.id):raw));
  const ordered=moveRailItem(ids,source,target,after);
  if(ordered.every((id,i)=>id===ids[i]))return;
  // Fast optimistic presentation; API validates exact playlist membership.
  p.tracks=ordered;void playlistRailShowTracks(p.id);
  try{
    const r=await fetch(`/api/user/playlists/${enc(p.id)}/tracks/order`,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({order:ordered})});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Unable to save song order.');
  }catch(e){popup('Unable to reorder songs',e.message);await playlistRailRefresh();}
}
function playlistRailClearReorder(){
  playlistReorderDrag=null;
  railRemovalHint.classList.remove('is-visible');
  document.querySelectorAll('.rail-reorder-over,.rail-reordering,.rail-remove-ready').forEach(el=>el.classList.remove('rail-reorder-over','rail-reordering','rail-remove-ready'));
}
// Track drag-out and reorder separately. Never remove on a normal in-list
// reorder, a drop onto another playlist, or a drop onto Create Playlist.
function playlistDragRemovalAt(x,y,target=null){
  const drag=playlistReorderDrag;
  if(!drag||!['playlist','track'].includes(drag.kind))return false;
  const list=document.getElementById(drag.kind==='playlist'?'playlistRailItems':'playlistRailSongs');
  const overUsefulTarget=target instanceof Element&&Boolean(target.closest('#playlistRailCreate,[data-rail-playlist],#playlistRailAlbumDlg'));
  const ready=!overUsefulTarget && playlistDragOutside(list?.getBoundingClientRect(),x,y,72);
  drag.removeReady=ready;
  document.querySelectorAll('.rail-remove-ready').forEach(el=>el.classList.remove('rail-remove-ready'));
  if(ready){
    const selector=drag.kind==='playlist'?`[data-rail-playlist="${CSS.escape(drag.id)}"]`:`[data-rail-track="${CSS.escape(drag.id)}"]`;
    (drag.kind==='playlist'?playlistRailEl:playlistTracksEl).querySelector(selector)?.classList.add('rail-remove-ready');
    railRemovalHint.textContent=drag.kind==='playlist'?'Release to review playlist deletion':'Release to remove from this playlist';
    railRemovalHint.style.left=`${Math.min(innerWidth-240,Math.max(8,x+14))}px`;
    railRemovalHint.style.top=`${Math.max(8,Math.min(innerHeight-50,y+14))}px`;
    railRemovalHint.classList.add('is-visible');
  }else railRemovalHint.classList.remove('is-visible');
  return ready;
}
function playlistFinishDragOut(drag){
  if(!drag?.removeReady)return false;
  playlistReorderSuppressUntil=Date.now()+350;
  playlistRailDrag=null;playlistRailClearReorder();
  if(drag.kind==='playlist')void playlistRailRemovePlaylist(drag.id); // confirm deletion
  else void playlistRailRemoveSong(drag.id); // playlist membership only
  return true;
}
document.addEventListener('dragover',e=>{
  if(!playlistReorderDrag)return;
  if(e.clientX>0&&e.clientY>0){playlistReorderDrag.lastX=e.clientX;playlistReorderDrag.lastY=e.clientY;}
  const active=playlistDragRemovalAt(e.clientX,e.clientY,e.target);
  if(active){e.preventDefault();e.dataTransfer.dropEffect='move';}
},true);
document.addEventListener('drop',e=>{
  if(!playlistReorderDrag||!playlistReorderDrag.removeReady)return;
  e.preventDefault();playlistFinishDragOut(playlistReorderDrag);
});

playlistRailEl.addEventListener('dragstart',e=>{
  const entry=e.target.closest('[data-rail-playlist]');if(playlistRailState.deletePlaylists||!entry||e.target.closest('[data-rail-play],[data-rail-delete-playlist]'))return;
  playlistReorderDrag={kind:'playlist',id:entry.dataset.railPlaylist};
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-wasp-rail-order',entry.dataset.railPlaylist);
  entry.classList.add('rail-reordering');
});
playlistRailEl.addEventListener('dragover',e=>{
  if(playlistRailState.deletePlaylists||playlistReorderDrag?.kind!=='playlist')return;
  const target=e.target.closest('[data-rail-playlist]');if(!target)return;
  e.preventDefault();e.stopImmediatePropagation();e.dataTransfer.dropEffect='move';
  playlistRailEl.querySelectorAll('.rail-reorder-over').forEach(x=>x.classList.remove('rail-reorder-over'));
  target.classList.add('rail-reorder-over');
},true);
playlistRailEl.addEventListener('drop',e=>{
  if(playlistRailState.deletePlaylists||playlistReorderDrag?.kind!=='playlist')return;
  e.preventDefault();e.stopImmediatePropagation();
  const target=e.target.closest('[data-rail-playlist]'),source=playlistReorderDrag.id;
  const after=!!target&&e.clientY>target.getBoundingClientRect().top+target.getBoundingClientRect().height/2;
  playlistReorderSuppressUntil=Date.now()+300;playlistRailClearReorder();
  if(target)void playlistRailMovePlaylist(source,target.dataset.railPlaylist,after);
},true);
playlistRailEl.addEventListener('dragend',e=>{
  if(playlistReorderDrag?.kind==='playlist'){
    if(e.clientX>0&&e.clientY>0)playlistDragRemovalAt(e.clientX,e.clientY,document.elementFromPoint(e.clientX,e.clientY));
    if(playlistFinishDragOut(playlistReorderDrag))return;
  }playlistRailClearReorder();
});
playlistTracksEl.addEventListener('dragstart',e=>{
  const row=e.target.closest('[data-rail-track]');if(playlistRailState.deleteTracks||!row)return;
  playlistReorderDrag={kind:'track',id:row.dataset.railTrack};
  playlistRailDrag={type:'track',ids:[row.dataset.railTrack],name:'Playlist song'};
  e.dataTransfer.effectAllowed='copyMove';e.dataTransfer.setData('application/x-wasp-rail-track',row.dataset.railTrack);
  row.classList.add('rail-reordering');
});
playlistTracksEl.addEventListener('dragover',e=>{
  if(playlistRailState.deleteTracks||playlistReorderDrag?.kind!=='track')return;
  const target=e.target.closest('[data-rail-track]');if(!target)return;
  e.preventDefault();e.dataTransfer.dropEffect='move';
  playlistTracksEl.querySelectorAll('.rail-reorder-over').forEach(x=>x.classList.remove('rail-reorder-over'));
  target.classList.add('rail-reorder-over');
});
playlistTracksEl.addEventListener('drop',e=>{
  if(playlistRailState.deleteTracks||playlistReorderDrag?.kind!=='track')return;
  e.preventDefault();const target=e.target.closest('[data-rail-track]'),source=playlistReorderDrag.id;
  const after=!!target&&e.clientY>target.getBoundingClientRect().top+target.getBoundingClientRect().height/2;
  playlistReorderSuppressUntil=Date.now()+300;playlistRailDrag=null;playlistRailClearReorder();
  if(target)void playlistRailMoveTrack(source,target.dataset.railTrack,after);
});
playlistTracksEl.addEventListener('dragend',e=>{
  if(playlistReorderDrag?.kind==='track'){
    if(e.clientX>0&&e.clientY>0)playlistDragRemovalAt(e.clientX,e.clientY,document.elementFromPoint(e.clientX,e.clientY));
    if(playlistFinishDragOut(playlistReorderDrag))return;
  }playlistRailDrag=null;playlistRailClearReorder();
});
playlistRailEl.addEventListener('keydown',e=>{
  if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
  const entry=e.target.closest('[data-rail-playlist]');if(!entry)return;
  const order=playlistRailOrder(playlistRailState.playlists,playlistRailState.imports),idx=order.findIndex(p=>p.id===entry.dataset.railPlaylist),other=order[idx+(e.key==='ArrowUp'?-1:1)];
  if(!other)return;e.preventDefault();void playlistRailMovePlaylist(entry.dataset.railPlaylist,other.id,e.key==='ArrowDown');
});
playlistTracksEl.addEventListener('keydown',e=>{
  if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
  const row=e.target.closest('[data-rail-track]'),p=playlistRailSelected();if(!row||!p)return;
  const ids=arr(p.tracks).map(raw=>String(typeof raw==='object'?(raw.ref||raw.track_id||raw.id):raw)),idx=ids.indexOf(row.dataset.railTrack),other=ids[idx+(e.key==='ArrowUp'?-1:1)];
  if(!other)return;e.preventDefault();void playlistRailMoveTrack(row.dataset.railTrack,other,e.key==='ArrowDown');
});
// Dragging is opt-in and never changes playback or album catalogue ownership.
// Only local browser events may submit a drop; text/plain URLs are ignored.
function playlistRailDragPayload(target){
  if(target.closest('#pc')){const t=cur();return t?{type:'track',ids:[t.id],name:t.title}:null;}
  const line=target.closest('[data-id]');if(line?.dataset.id&&byId[line.dataset.id]&&!byId[line.dataset.id].delisted)return {type:'track',ids:[line.dataset.id],name:byId[line.dataset.id].title};
  const hero=target.closest('[data-album-hero]');if(hero&&parse().a==='album'&&view.ids?.length)return {type:'album',ids:view.ids.filter(id=>byId[id]&&!byId[id].delisted),name:view.label||'Album'};
  const album=target.closest('[data-album-expand]');if(album){const group=albumGridEntries[Number(album.dataset.albumExpand)];if(group?.tracks?.length)return {type:'album',ids:group.tracks.filter(t=>!t.delisted).map(t=>t.id),name:group.name};}
  const release=target.closest('[data-artist-release]');if(release&&artistDiscographyView){const item=artistDiscographyView.visible[Number(release.dataset.artistRelease)];if(item?.tracks?.length)return {type:'album',ids:item.tracks.filter(t=>!t.delisted).map(t=>t.id),name:item.name};}
  return null;
}
document.addEventListener('dragstart',e=>{
  if(!(e.target instanceof Element)||e.target.closest('.my-playlist-rail,.my-playlist-tracks'))return;
  const payload=playlistRailDragPayload(e.target);if(!payload?.ids?.length)return;
  playlistRailDrag=payload;e.dataTransfer.effectAllowed='copy';
  e.dataTransfer.setData('application/x-wasp-playlist',JSON.stringify(payload));
  e.dataTransfer.setData('text/plain','WASP playlist music');
  if(canManagePlaylists()&&!playlistRailState.open)void openPlaylistRail();
},true);
document.addEventListener('dragend',()=>{playlistRailDrag=null;playlistRailEl.querySelectorAll('.rail-drop-over').forEach(x=>x.classList.remove('rail-drop-over'));},true);
playlistRailEl.addEventListener('dragover',e=>{const entry=e.target.closest('[data-rail-playlist]');if(!entry||!playlistRailDrag)return;e.preventDefault();e.dataTransfer.dropEffect='copy';entry.classList.add('rail-drop-over');});
playlistRailEl.addEventListener('dragleave',e=>{const entry=e.target.closest('[data-rail-playlist]');if(entry&&!entry.contains(e.relatedTarget))entry.classList.remove('rail-drop-over');});
playlistRailEl.addEventListener('drop',async e=>{
  const entry=e.target.closest('[data-rail-playlist]'),payload=playlistRailDrag;playlistRailDrag=null;
  if(!entry||!payload?.ids?.length)return;e.preventDefault();entry.classList.remove('rail-drop-over');
  const p=playlistRailState.playlists.find(p=>p.id===entry.dataset.railPlaylist);if(!p)return;
  const ids=playlistDropTrackIds(payload.ids).filter(id=>byId[id]&&!byId[id].delisted);if(!ids.length)return;
  if(payload.type==='album'){playlistRailAlbumPending={p,ids,name:payload.name};
    $('#playlistRailAlbumTitle').textContent=`Add “${payload.name}” to “${p.name}”?`;
    $('#playlistRailAlbumSummary').textContent=`Add ${ids.length} songs from this album. Existing songs remain in the playlist. No music files are copied.`;
    $('#playlistRailAlbumError').textContent='';playlistAlbumDlg.showModal();return;
  }
  try{await addToPlaylist(p.id,ids);await playlistRailRefresh();popup('Added to playlist',`Added ${ids.length} song${ids.length===1?'':'s'} to ${p.name}.`);}
  catch(error){popup('Unable to add music',error.message||'Try again.');}
});
$('#playlistRailAlbumCancel').onclick=()=>{playlistRailAlbumPending=null;playlistAlbumDlg.close();};
playlistAlbumDlg.querySelector('form').onsubmit=async e=>{
  e.preventDefault();const pending=playlistRailAlbumPending;if(!pending)return;
  const button=$('#playlistRailAlbumConfirm');button.disabled=true;$('#playlistRailAlbumError').textContent='';
  try{const refs=await registerPlaylistTracks({tracks:pending.ids});const r=await postJSON(`/api/user/playlists/${enc(pending.p.id)}/tracks/batch`,{tracks:refs});const j=await r.json().catch(()=>({}));
    if(!r.ok)throw Error(j.error||'Unable to add album');playlistRailAlbumPending=null;playlistAlbumDlg.close();
    await playlistRailRefresh();popup('Album added',`${j.added??refs.length} song(s) added to ${pending.p.name}.`);
  }catch(err){$('#playlistRailAlbumError').textContent=err.message||'Unable to add album.';}finally{button.disabled=false;}
};
// Keep the rail in sync after account changes or playlist settings saves, without
// making any new polling requests while the rail is closed.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&playlistRailState.open)void playlistRailRefresh();});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!playlistRailState.open||document.querySelector('dialog[open]'))return;
  if(playlistRailState.tracksOpen){closePlaylistRailTracks();}
  else closePlaylistRail();
});

// Copy all songs to a private playlist, or append the songs to one you already own.
// The peer URL + original track ID are retained so playback uses the source server.
async function registerPlaylistTracks(p){
  const ids=arr(p.tracks);const refs=new Array(ids.length);
  let cursor=0;
  const worker=async()=>{
    while(cursor<ids.length){const i=cursor++,id=ids[i];const t=byId[id]||peerTrackLookup.get(id);
      if(!t)throw Error(`Track ${i+1} is unavailable from the source. No changes saved.`);
      if(!t.origin){refs[i]=id;continue;}
      const remoteId=t.remote_id||(String(t.id).startsWith(t.origin+'|')?String(t.id).slice(t.origin.length+1):t.id);
      const r=await postJSON('/api/peer-track-ref',{origin:registeredPeerOrigin(t.origin),id:remoteId,title:t.title,artist:primaryArtist(t),album:albumName(t),duration:t.duration,cover_url:t.cover_url||''});
      const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||`Could not register ${t.title||'peer track'}`);refs[i]=j.ref;
    }
  };
  await Promise.all(Array.from({length:Math.min(5,ids.length)},worker));return refs;
}
async function openPlaylistCopy(p){
  document.getElementById('copyPlaylistDlg')?.remove();
  const r=await fetch('/api/user/playlists');if(!r.ok){popup('Session expired','Please sign in again.');return;}
  const owned=arr(await r.json());const d=document.createElement('dialog');d.id='copyPlaylistDlg';d.className='playlist-edit-dialog';
  d.innerHTML=`<form class="playlist-copy-form" method="dialog"><div class="playlist-edit-modal-header"><h2>Save playlist</h2><button class="playlist-modal-close" type="button" id="copyClose" aria-label="Close">×</button></div>
    <p class="muted">${esc(p.name)} · ${p.tracks?.length||0} songs</p>
    <label class="playlist-copy-option"><input type="radio" name="copyMode" value="new" checked> Copy to a new playlist</label>
    <label class="playlist-copy-field" id="copyNameWrap">Playlist name<input id="copyName" maxlength="80" value="${esc(p.name+' (copy)')}"></label>
    <label class="playlist-copy-option"><input type="radio" name="copyMode" value="existing"> Add all songs to an existing playlist</label>
    <label class="playlist-copy-field" id="copyExistingWrap" hidden>Choose your playlist<select id="copyExisting">${owned.map(x=>`<option value="${esc(x.id)}">${esc(x.name)} (${x.is_public?'public':'private'})</option>`).join('')}</select></label>
    <p class="muted">New copies use a 3 × 3 album-art cover. You can upload your own cover later.</p>
    <p class="msg err" id="copyError" role="alert"></p><div class="playlist-edit-actions"><button type="button" class="btn ghost" id="copyCancel">Cancel</button><button type="submit" class="btn" id="copySave">Save playlist</button></div>
  </form>`;
  document.body.append(d);d.showModal();
  d.addEventListener('close',()=>d.remove(),{once:true});
  const mode=()=>d.querySelector('input[name="copyMode"]:checked').value;
  function toggle(){const existing=mode()==='existing';d.querySelector('#copyNameWrap').hidden=existing;d.querySelector('#copyExistingWrap').hidden=!existing;d.querySelector('#copySave').textContent=existing?'Add songs':'Copy playlist';}
  d.querySelectorAll('input[name="copyMode"]').forEach(x=>x.onchange=toggle);
  d.querySelector('#copyClose').onclick=()=>d.close();d.querySelector('#copyCancel').onclick=()=>d.close();
  d.querySelector('form').onsubmit=async e=>{
    e.preventDefault();const save=d.querySelector('#copySave'),err=d.querySelector('#copyError');save.disabled=true;err.textContent='';
    try{
      const name=d.querySelector('#copyName').value.trim();const existing=mode()==='existing';
      if(existing&&!d.querySelector('#copyExisting').value)throw Error('You have no playlists yet. Choose New playlist.');
      if(!existing&&!name)throw Error('Enter a playlist name.');
      const refs=await registerPlaylistTracks(p);
      if(existing){const id=d.querySelector('#copyExisting').value;
        const r=await postJSON(`/api/user/playlists/${enc(id)}/tracks/batch`,{tracks:refs});const j=await r.json().catch(()=>({}));
        if(!r.ok)throw Error(j.error||'Could not add songs.');d.close();await load();location.hash='#userplaylist/'+enc(id);popup('Songs added',`${j.added??refs.length} songs added to your playlist.`);
      }else{const r=await postJSON('/api/user/playlists/copy',{name,tracks:refs});const j=await r.json().catch(()=>({}));
        if(!r.ok)throw Error(j.error||'Could not copy playlist.');if(j.skipped)throw Error(`${j.skipped} songs could not be copied.`);
        d.close();await load();location.hash='#userplaylist/'+enc(j.id);popup('Playlist copied','Your copy includes the source tracks and a nine-tile album-art cover.');}
    }catch(x){err.textContent=x.message||'Unable to save.';}finally{save.disabled=false;}
  };
}

document.addEventListener("click",async e=>{
  const copy=e.target.closest('[data-copy-playlist]');if(copy){
    if(!canManagePlaylists()){popup('Sign in required','Sign in to save playlists.');return;}
    if(fastHomeActive&&collectionEnabled&&collectionView?.id===copy.dataset.copyPlaylist){void runCollection(collectionView,collectionView.id,'copy');return;}
    const p=[...playlists,...peerPlaylists,...userPublicPlaylists].find(x=>x.id===copy.dataset.copyPlaylist);
    if(p)openPlaylistCopy(p);return;
  }
  const b=e.target.closest(".album-add");if(b)openPlaylistAdd(b.dataset.albumIds.split(","));
  const arrow=e.target.closest(".hnav");if(arrow){const sc=arrow.closest(".hsec")?.querySelector(".hrow");sc?.scrollBy({left:Number(arrow.dataset.scroll)*Math.max(240,sc.clientWidth*.8),behavior:"smooth"});}
});
$("#playlistCancel").onclick=()=>$("#playlistDialog").close();
$("#playlistSave").onclick=async()=>{
 const b=$("#playlistSave"), ids=$("#playlistDialog").dataset.ids.split(",");b.disabled=true;
 try{
  let id=$("#playlistOptions").value;
  const name=$("#newPlaylistName").value.trim();
  if(name){const r=await postJSON("/api/user/playlists",{name,is_public:$("#newPlaylistPublic").checked});const j=await r.json();if(!r.ok)throw Error(j.error);id=j.id;}
  if(!id)throw Error("Choose or create a playlist.");
  await addToPlaylist(id,ids);$("#playlistDialog").close();$("#newPlaylistName").value="";
 }catch(e){$("#playlistMessage").textContent=e.message;}finally{b.disabled=false;}
};
$("#lregister").onclick=()=>{$("#dlg").close();$("#registerDlg").showModal();};
$("#regCancel").onclick=()=>$("#registerDlg").close();
$("#registerForm").onsubmit=async e=>{
 e.preventDefault();
 const username=$("#regUser").value,password=$("#regPw").value;
 const r=await postJSON("/api/register",{username,password,confirm:$("#regPw2").value});
 const j=await r.json().catch(()=>({}));
 if(!r.ok){$("#regErr").textContent=j.error||'Registration failed.';return;}
 // New users may sign in immediately; neither operation reloads #audio.
 const session=await postJSON('/api/login',{id:username,password}).catch(()=>null);
 $("#registerDlg").close();$("#regPw").value='';$("#regPw2").value='';$("#regErr").textContent='';
 if(session?.ok){window.waspGuestAds?.changed(true);accountEpoch++;resetDelta();await refreshAccount();const already=location.hash==='#profile';location.hash='#profile';if(already)render();}
 else{$("#dlg").showModal();$("#lid").value=username;}
};
$("#accountMenu").addEventListener('mouseenter',()=>{if(matchMedia('(hover:hover) and (pointer:fine)').matches)setAccountMenuOpen(true);});
$("#accountMenu").addEventListener('mouseleave',()=>setAccountMenuOpen(false));
// Do not open on touch focus: a tap would otherwise open on focus and close on click.
$("#accountMenu").addEventListener('focusin',()=>{if(matchMedia('(hover:hover) and (pointer:fine)').matches)setAccountMenuOpen(true);});
$("#gear").addEventListener('keydown',e=>{if(e.key==='ArrowDown'&&currentAccount?.authenticated){e.preventDefault();setAccountMenuOpen(true);$("#accountDrop").querySelector('a')?.focus();}});
$("#accountMenu").addEventListener('focusout',e=>{if(!$("#accountMenu").contains(e.relatedTarget))setAccountMenuOpen(false);});
$("#gear").addEventListener('click',e=>{
  if(!currentAccount?.authenticated)return; // Guest button keeps its login dialog.
  e.stopPropagation();
  if(matchMedia('(hover:hover) and (pointer:fine)').matches){closeAccountMenu();const already=location.hash==='#profile';location.hash='#profile';if(already)render();}
  else setAccountMenuOpen($("#accountDrop").classList.contains('hidden'));
});
$("#accountDrop").addEventListener('click',e=>{if(e.target.closest('a'))closeAccountMenu();});
document.addEventListener('click',e=>{if(!e.target.closest('#accountMenu'))closeAccountMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAccountMenu();});
$("#userLogout").onclick=()=>void logOutWithoutReload();
window.addEventListener('hashchange',()=>{closeAccountMenu();syncAccountMenuRoute();refreshAccount();});
refreshAccount();

paintRepeat(); paintVol(); paintReact(); paintShuffle(); renderQueue();
void bootStart();

// The announcement feed remains active for guests and registered users alike.
// A short public shared-edge cache keeps repeated checks from hitting D1 per user.
setInterval(()=>{if(document.visibilityState==='visible')void pollServerAnnouncements();},2000);
// Account approval state is independent of the server-wide announcement feed.
setInterval(()=>{if(document.visibilityState==='visible'&&currentAccount?.role==='user')void refreshAccount();},30000);

return {};
})();
// artist-trend-geometry.mjs
const WaspModule24=(()=>{
// Pure chart geometry for the last 12 UTC calendar months.
const WIDTH=1200, TOP=10, BOTTOM=170;
function trendGeometry(model){
  const months=Array.isArray(model?.months)?model.months:[];
  const days=Array.isArray(model?.days)?model.days:[];
  if(months.length!==12||!days.length)return {line:'',area:''};
  const byKey=new Map(months.map((m,i)=>[m.key,i]));
  const max=Math.max(1,...days.map(d=>Number(d.plays)||0));
  const points=[];
  for(const item of days){
    const str=String(item.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(str))continue;
    const monthIndex=byKey.get(str.slice(0,7));if(monthIndex===undefined)continue;
    const [year,mon,day]=str.split('-').map(Number),length=new Date(Date.UTC(year,mon,0)).getUTCDate();
    const x=monthIndex*100+(day-1)*100/length;
    const y=BOTTOM-Math.max(0,Number(item.plays)||0)/max*(BOTTOM-TOP);
    points.push([x,y]);
  }
  if(!points.length)return {line:'',area:''};
  const fmt=([x,y])=>`${x.toFixed(2)} ${y.toFixed(2)}`;
  const line='M'+fmt(points[0])+' '+points.slice(1).map(p=>'L'+fmt(p)).join(' ');
  const area=line+` L${points.at(-1)[0].toFixed(2)} ${BOTTOM} L${points[0][0].toFixed(2)} ${BOTTOM} Z`;
  return {line,area};
}

return {trendGeometry};
})();
// artist-listening-trend.mjs
const WaspModule25=(()=>{
// WASP v18.9.4a — transparent artist-hero listening chart, lazily loaded.
const {trendGeometry}=WaspModule24;

const NS='http://www.w3.org/2000/svg';
const root=document.getElementById('list');
let activeRequest=null;
let scheduled=false;
function svgEl(tag,attributes={}){
  const el=document.createElementNS(NS,tag);
  for(const [key,value] of Object.entries(attributes))el.setAttribute(key,String(value));
  return el;
}
function showMessage(panel,message){
  const area=panel.querySelector('.artist-trend-plot');
  area.replaceChildren();
  const p=document.createElement('p');p.className='artist-trend-empty';p.textContent=message;
  area.append(p);
}
function paint(panel,model){
  if(!panel.isConnected||panel.dataset.artist!==model.artist)return;
  const area=panel.querySelector('.artist-trend-plot');area.replaceChildren();
  if(!Array.isArray(model.months)||model.months.length!==12||!Array.isArray(model.days)){
    showMessage(panel,'Listening data is unavailable.');return;
  }
  const months=panel.querySelector('.artist-trend-months');months.replaceChildren();
  for(const month of model.months){
    const span=document.createElement('span');span.textContent=month.label;
    span.title=`${month.label} ${month.year}`;months.append(span);
  }
  const caption=panel.querySelector('.artist-trend-summary');
  caption.textContent=`${Number(model.totalPlays||0).toLocaleString()} confirmed HIVE plays · last 12 months`;
  const svg=svgEl('svg',{viewBox:'0 0 1200 185',preserveAspectRatio:'none','aria-hidden':'true'});
  const defs=svgEl('defs');const grad=svgEl('linearGradient',{id:'wasp-artist-trend-shade',x1:'0',y1:'0',x2:'0',y2:'1'});
  grad.append(svgEl('stop',{offset:'0%','stop-color':'#ff7481','stop-opacity':'0.39'}));
  grad.append(svgEl('stop',{offset:'100%','stop-color':'#ff7481','stop-opacity':'0'}));
  defs.append(grad);svg.append(defs);
  for(let i=0;i<12;i++){
    const x=i*100;
    if(i%2===1)svg.append(svgEl('rect',{x,y:0,width:100,height:185,fill:'rgba(255,255,255,.055)'}));
    svg.append(svgEl('line',{x1:x,y1:0,x2:x,y2:185,stroke:'rgba(255,255,255,.15)','stroke-width':1}));
  }
  svg.append(svgEl('line',{x1:1200,y1:0,x2:1200,y2:185,stroke:'rgba(255,255,255,.15)'}));
  const geo=trendGeometry(model);
  if(geo.line && Number(model.totalPlays)>0){
    svg.append(svgEl('path',{d:geo.area,fill:'url(#wasp-artist-trend-shade)'}));
    svg.append(svgEl('path',{d:geo.line,fill:'none',stroke:'#ff7481','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round','vector-effect':'non-scaling-stroke'}));
  }else{
    svg.append(svgEl('line',{x1:0,x2:1200,y1:170,y2:170,stroke:'rgba(255,255,255,.25)','stroke-width':1}));
    caption.textContent='No confirmed HIVE listening events in the last 12 months';
  }
  area.append(svg);
}
function currentArtist(){
  if(!location.hash.startsWith('#artist/'))return null;
  const hero=root?.querySelector('.artist-hero-expanded .artist-banner-content');
  if(!hero||!hero.querySelector('#atabs'))return null;
  const name=hero.querySelector('h1')?.textContent?.trim();
  const counts=hero.querySelector('.artist-banner-counts');
  return name&&counts?{hero,name,counts}:null;
}
function update(){
  scheduled=false;
  const info=currentArtist();if(!info)return;
  const {hero,name,counts}=info;
  const already=hero.querySelector('.artist-listening-trend');
  if(already&&already.dataset.artist===name)return;
  if(activeRequest)activeRequest.abort();
  const panel=document.createElement('section');panel.className='artist-listening-trend';
  panel.dataset.artist=name;panel.setAttribute('aria-label',`Recent Listening Trend for ${name}`);
  panel.innerHTML='<div class="artist-trend-heading">Recent Listening Trend</div><div class="artist-trend-scroll"><div class="artist-trend-inner"><div class="artist-trend-plot" aria-label="Loading listening activity"></div><div class="artist-trend-months" aria-label="Last twelve months"></div></div></div><div class="artist-trend-summary" aria-live="polite">Loading confirmed HIVE listening history…</div>';
  counts.insertAdjacentElement('afterend',panel);
  const controller=new AbortController();activeRequest=controller;
  fetch('/api/telemetry?artist='+encodeURIComponent(name),{signal:controller.signal,cache:'no-store'})
    .then(async r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();})
    .then(model=>{
      if(model?.ok!==true||model?.period!=='12-calendar-months')throw Error('Artist telemetry API is unavailable');
      paint(panel,model);
    })
    .catch(error=>{if(controller.signal.aborted)return;
      if(!panel.isConnected)return;
      showMessage(panel,'Listening trend temporarily unavailable.');
      panel.querySelector('.artist-trend-summary').textContent='Confirmed HIVE history only · no estimates';
    })
    .finally(()=>{if(activeRequest===controller)activeRequest=null;});
}
function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(update);}}
if(root){new MutationObserver(schedule).observe(root,{childList:true,subtree:true});}
addEventListener('hashchange',schedule);
if(document.readyState==='loading')addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();

return {};
})();
// wasp-marque-config.mjs
const WaspModule26=(()=>{
// WASP v18.9.5. Persist the optional Marque settings alongside the existing
// Featured Slides HTML via a non-executable HTML comment. This works with the
// existing admin settings API, without a Worker or database migration.
const MARQUE_DEFAULTS = Object.freeze({
  enabled:false, position:'top', message:'MESSAGE', background:'#e9c804', foreground:'#000000', speed:55
});
const MARK='WASP_MARQUEE_V1895';
const RE=/\s*<!--\s*WASP_MARQUEE_V1895:([^\s<>]+)\s*-->\s*/g;
const speedValue=(v)=>{const n=Number(v);return Number.isFinite(n)?Math.max(20,Math.min(200,Math.round(n/5)*5)):MARQUE_DEFAULTS.speed;};
const color=(v,fallback)=>/^#[0-9a-fA-F]{6}$/.test(String(v))?String(v).toLowerCase():fallback;
function normalizeMarque(value={}) {
 const a=value&&typeof value==='object'?value:{};
 const message=String(a.message??MARQUE_DEFAULTS.message).replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim();
 return {enabled:a.enabled===true,position:a.position==='bottom'?'bottom':'top',
  message:message||MARQUE_DEFAULTS.message,
  background:color(a.background,MARQUE_DEFAULTS.background),
  foreground:color(a.foreground,MARQUE_DEFAULTS.foreground),
  speed:speedValue(a.speed??MARQUE_DEFAULTS.speed)};
}
function splitMarqueHtml(html) {
 const source=String(html||'');let found=null;
 for(const match of source.matchAll(RE)){
  try {found=normalizeMarque(JSON.parse(decodeURIComponent(match[1])));}catch{/* invalid metadata stays disabled */}
 }
 return {html:source.replace(RE,'').trimEnd(),config:found||normalizeMarque(),hasSaved:Boolean(found)};
}
function mergeMarqueHtml(html,config) {
 const body=splitMarqueHtml(html).html;
 const value=encodeURIComponent(JSON.stringify(normalizeMarque(config)));
 return (body?body+'\n':'')+`<!-- ${MARK}:${value} -->`;
}
function marqueText(message,repetitions=24) {
 return Array.from({length:repetitions},()=>String(message||MARQUE_DEFAULTS.message).toUpperCase()+'  -  ').join('');
}
// The travel time is proportional to the real rendered pixel distance, not to a fixed 60s loop.
// Longer announcements consequently move at the SAME readable speed as shorter ones.
function marqueDurationSeconds(distancePx,speed=MARQUE_DEFAULTS.speed) {
 const distance=Math.max(1,Number(distancePx)||1);
 return Math.max(2,Math.round(distance/speedValue(speed)*100)/100);
}
function makeMarque(config){
 const c=normalizeMarque(config);
 const el=document.createElement('div');el.className='wasp-marque';
 el.setAttribute('role','region');el.setAttribute('aria-label','Scrolling announcement: '+c.message);
 el.style.setProperty('--marque-bg',c.background);el.style.setProperty('--marque-ink',c.foreground);
 const track=document.createElement('div');track.className='wasp-marque-track';
 const groups=[];
 for(let n=0;n<2;n++){
  const group=document.createElement('span');group.className='wasp-marque-group';
  group.setAttribute('aria-hidden','true');track.append(group);groups.push(group);
 }
 el.append(track);
 const layout=()=>{
  if(!el.isConnected)return;
  // Measure one repetition in the actual CSS font (including letter spacing).
  const phrase=marqueText(c.message,1);
  groups[0].textContent=phrase;
  const oneWidth=Math.max(1,groups[0].getBoundingClientRect().width);
  // At least one full viewport plus overlap, so the tape loops without blank space.
  const count=Math.max(1,Math.min(48,Math.ceil((el.clientWidth*1.25+24)/oneWidth)));
  const fullText=marqueText(c.message,count);
  groups[0].textContent=fullText;groups[1].textContent=fullText;
  const distance=groups[0].getBoundingClientRect().width;
  el.style.setProperty('--marque-duration',marqueDurationSeconds(distance,c.speed)+'s');
 };
 let observer=null;
 if(typeof ResizeObserver==='function'){
  observer=new ResizeObserver(layout);observer.observe(el);
 }
 el._waspMarqueCleanup=()=>observer?.disconnect();
 requestAnimationFrame(layout);
 document.fonts?.ready?.then(()=>{if(el.isConnected)layout();});
 return el;
}

return {MARQUE_DEFAULTS,normalizeMarque,splitMarqueHtml,mergeMarqueHtml,marqueText,marqueDurationSeconds,makeMarque};
})();
// wasp-marque-home.mjs
const WaspModule27=(()=>{
const {readNetworkFlag,siteSettings}=WaspModule2;
const {fastJSON}=WaspModule5;
const {splitMarqueHtml,makeMarque}=WaspModule26;
let config=null;
let latestFetch=0;
const list=document.getElementById('list');
const isHome=()=>!location.hash||location.hash==='#home'||location.hash==='#';
function paint(){
 if(!list)return;
 const previous=list.querySelector('.wasp-marque-home');
 if(!config?.enabled||!isHome()||document.getElementById('q')?.value?.trim()){
   previous?._waspMarqueCleanup?.();previous?.remove();return;
 }
 const slider=list.querySelector(':scope > .home-ad');
 const firstRail=list.querySelector(':scope > .hsec');
 if(!slider&&!firstRail){previous?.remove();return;}
 const anchor=slider||firstRail;
 const where=config.position==='bottom'&&slider?'after':'before';
 if(previous&&previous.dataset.signature===JSON.stringify(config)&&previous.dataset.position===config.position&&
   (where==='before'?previous.nextElementSibling===anchor:previous.previousElementSibling===anchor))return;
 previous?._waspMarqueCleanup?.();previous?.remove();
 const tape=makeMarque(config);
 tape.classList.add('wasp-marque-home');tape.dataset.position=config.position;tape.dataset.signature=JSON.stringify(config);
 if(where==='after')anchor.after(tape);else anchor.before(tape);
}
async function load(fresh=false){
 const seq=++latestFetch;
 try {
  await window.__waspNetworkReady;
  if(readNetworkFlag()&&!isHome())return;
  const site=await siteSettings(()=>fastJSON('/api/site',{timeout:6500}),fresh);
  if(seq!==latestFetch)return;
  config=splitMarqueHtml(site.ad?.html).config;
  paint();
 }catch {if(seq===latestFetch){config=null;paint();}}
}
if(list){
 let pending=false;
 const observer=new MutationObserver(()=>{
  if(pending)return;pending=true;
  requestAnimationFrame(()=>{pending=false;paint();});
 });
 observer.observe(list,{childList:true,subtree:false});
 window.addEventListener('hashchange',()=>{void load();paint();});
 window.addEventListener('pageshow',event=>{if(event.persisted)void load(true);});
 document.getElementById('q')?.addEventListener('input',()=>requestAnimationFrame(paint));
 void load();
}

return {};
})();