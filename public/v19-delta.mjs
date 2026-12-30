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
export function configureDelta(active){enabled=active===true;epoch++;}
export function resetDelta(){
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
export async function restorePage(reply,prior){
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
export async function pageRequest(url,request){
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
