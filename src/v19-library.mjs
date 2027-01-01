// Read only existing indexed metadata. No audio, live peer fetches or shared user cache.
import {hiveState,hiveSchemaReady} from './v19-hive.js';
import {hiddenByDelist,markDelisted} from './delists.js';
import {policyFingerprint} from './v19-catalogue.js';
const send=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store'
}});
const remote=` FROM json_each(?) p JOIN v19_hive_tracks t ON t.peer_id=json_extract(p.value,'$.id')
 WHERE NOT EXISTS(SELECT 1 FROM v19_hive_tracks d WHERE d.peer_id=t.peer_id AND d.remote_id=t.remote_id AND d.shard<t.shard)`;
async function tokenOf(value){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export async function libraryResponse(url,db,{policy,revision}){
 const q=url.searchParams,kind=q.get('kind'),term=(q.get('q')||'').trim(),album=kind==='albums';
 const bad=()=>send({error:'Invalid library page'},400);
 if(!['artists','albums','hive'].includes(kind)||term.length>200||
  [...q.keys()].some(k=>!['kind','q','cursor'].includes(k)||q.getAll(k).length!==1))return bad();
 const state=await hiveSchemaReady(db)?await hiveState(db):{peers:[],revision:''};
 const peers=state.peers.filter(p=>{try{const u=new URL(p.url);return /^https?:$/.test(u.protocol)&&u.origin===p.url;}catch{return false;}}).map(({id,url})=>({id,url}));
 const key=await tokenOf([kind,term,revision,await policyFingerprint(policy),state.revision,peers]);
 let after=null;
 if(q.has('cursor')){
  try{
   const c=JSON.parse(q.get('cursor'));
   if(!Array.isArray(c)||c.length!==3||c.some(x=>typeof x!=='string'||x.length>1024))return bad();
   if(c[0]!==key)return send({error:'Library changed'},409);
   after=c.slice(1);
  }catch{return bad();}
 }
 const sources=JSON.stringify(peers),items=[];
 let more=false,last;
 if(kind==='hive'){
  const result=peers.length?(await db.prepare(`SELECT t.peer_id,t.remote_id,t.artist,t.artists,t.album,t.title,t.track_no,t.duration,
   json_extract(p.value,'$.url') origin ${remote}
   AND (t.peer_id,t.remote_id)>(?,?) AND instr(lower(t.title||' '||t.artist||' '||coalesce(t.album,'')),lower(?))>0
   ORDER BY t.peer_id,t.remote_id LIMIT 26`).bind(sources,...(after||['','']),term).all()).results:[];
  more=result.length>25;
  for(const {peer_id,...row} of result.slice(0,25)){
   last=[peer_id,row.remote_id];
   if(!/^[-\w]{1,100}$/.test(row.remote_id))continue;
   let credits;try{credits=JSON.parse(row.artists);}catch{}
   const track={...row,id:row.origin+'|'+row.remote_id,artists:Array.isArray(credits)&&credits.length?credits:[row.artist]};
   if(!hiddenByDelist(track,policy))items.push(markDelisted(track,policy));
  }
 }else{
  // Read just the next groups from each source. Keep the local expression index usable.
  const a='lower(trim(t.artist))',b=album?'lower(trim(t.album))':"''";
  const keys=album?a+','+b:a;
  const params=after?(album?after:[after[0]]):[];
  const conditions=` AND ${a}<>'' ${album?"AND "+b+"<>''":''}
    ${after?'AND ('+keys+')>('+params.map(()=>'?').join(',')+')':''}
    ${term?'AND instr('+ (album?b:a) +',lower(?))>0':''}`;
  if(term)params.push(term);
  const query=from=>`SELECT ${a} ka,${b} kb,min(t.artist) artist,${album?'min(t.album)':'NULL'} album,count(*) n
    ${from} ${conditions} GROUP BY ${keys} ORDER BY ${keys} LIMIT 26`;
  const local=' FROM tracks t WHERE 1';
  const sql=`WITH l AS (${query(local)}),r AS (${query(remote)})
    SELECT ka,kb,min(artist) artist,min(album) album,sum(n) n FROM
    (SELECT * FROM l UNION ALL SELECT * FROM r) GROUP BY ka,kb ORDER BY ka,kb LIMIT 26`;
  const rows=(await db.prepare(sql).bind(...params,sources,...params).all()).results;
  more=rows.length>25;
  const hidden=policy.rules?.some(r=>Number(r.hide_search));
  for(const r of rows.slice(0,25)){
   last=[r.ka,r.kb];
   if(hidden){
    const proof=from=>'SELECT t.artist,t.artists,t.title '+from+' AND '+a+'=?'+(album?' AND '+b+'=?':'');
    const args=album?last:[r.ka];
    const result=await db.prepare(proof(local)+' UNION ALL '+proof(remote)+' LIMIT 129').bind(...args,sources,...args).all();
    if(!result.results.some(t=>!hiddenByDelist(t,policy))){
     if(result.results.length===129)return send({error:'Group visibility could not be verified'},409);
     continue;
    }
   }
   items.push({id:JSON.stringify(last),track_count:hidden?null:r.n,...(album?{artist:r.artist,album:r.album}:{name:r.artist})});
  }
 }
 return send({items,hasMore:more,nextCursor:more?JSON.stringify([key,...last]):null,indexedPeers:peers.length});
}
