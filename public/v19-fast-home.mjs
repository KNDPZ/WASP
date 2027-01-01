// WASP v19.1.1: bounded, opt-in startup contracts, no global catalogue download.
// Optional page validation leaves audio and saved queue restoration untouched.
import {pageRequest} from './v19-delta.mjs?v=19.3.1h0';
export const FAST_HOME_LIMIT=12;
export const FAST_QUEUE_LIMIT=12;
export function canStartFastHome(status,capabilities,query=''){
  if(new URLSearchParams(query).get('wasp_fast')==='0')return false;
  return status?.features?.fastHome?.enabled===true && status.forceLegacy===false &&
    capabilities?.resources?.fastHome===true && capabilities?.resources?.bootstrap===true && capabilities?.resources?.resolve===true &&
    capabilities?.resources?.search===true;
}
export function fastQueueIds(snapshot){
  if(!snapshot)return [];
  if(!Array.isArray(snapshot.ids)||!snapshot.ids.includes(snapshot.current)||
      snapshot.ids.length>FAST_QUEUE_LIMIT)return null; // fall back; never truncate saved queue
  return [...new Set(snapshot.ids)];
}
export function normalizeFastTracks(rows){
  if(!Array.isArray(rows))throw new TypeError('Expected track array');
  const seen=new Set();
  return rows.filter(t=>{
    if(!t||typeof t.id!=='string'||!t.id||typeof t.title!=='string'||seen.has(t.id))return false;
    seen.add(t.id);return true;
  }).map(t=>({...t,artists:Array.isArray(t.artists)&&t.artists.length?t.artists:[t.artist||'Unknown Artist']}));
}
export async function fastJSON(url,{timeout=5500,signal}={}){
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
