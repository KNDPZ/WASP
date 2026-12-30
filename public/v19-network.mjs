// Only public site settings are shared. Keep parsed data separate per caller.
export function shareSite(now=Date.now){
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
export function hardened(){return hardening;}
export function pollablePeer(p){
 return !hardening||!['unavailable','stale','unverified'].includes(p?.health);
}
let artRecovery=false;
export function artMissCache(clock=Date.now){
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
export let optimized=false;
export function configureNetwork(status,query){
 optimized=status?.features?.networkPolish?.enabled===true&&!status.forceLegacy&&
   new URLSearchParams(query).get('wasp_network')!=='0';
 hardening=status?.features?.hardening?.enabled===true&&!status.forceLegacy&&new URLSearchParams(query).get('wasp_hardening')!=='0';
 artRecovery=optimized&&status?.features?.peerRecovery?.enabled===true&&new URLSearchParams(query).get('wasp_recovery')!=='0';
 return optimized;
}
export function siteSettings(loader,fresh=false){
 return optimized?shared(loader,fresh):loader();
}
export function nextInterval(current,state){
 if(state==='active')return 2000;
 if(state==='error')return Math.min(30000,Math.max(4000,current*2));
 return Math.min(10000,current+2000);
}
export function localRevision(src,revision){
 if(!revision||!/^\/art\/(album|artist|track)\?/.test(src)||String(revision).length>100)return src;
 return src+'&wasp_rev='+encodeURIComponent(revision);
}

export function createQueue(limit,start){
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
export function deferArt(){return observing;}
export function installArt(root=document.body){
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
