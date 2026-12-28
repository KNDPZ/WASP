// Conditional public-page transport. Only the newly authorized page determines
// the result. No client-supplied IDs are looked up and no server history is kept.
const pages=/^\/api\/v19\/(bootstrap|tracks|artists|albums|playlists|artist-tracks|album-tracks|playlist-tracks)$/;
const encoder=new TextEncoder();
const size=x=>encoder.encode(x).byteLength;
async function digest(value){
 const data=await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(value)));
 return Array.from(new Uint8Array(data),x=>x.toString(16).padStart(2,'0')).join('');
}
export function deltaRequested(req,path){
 return pages.test(path)&&req.headers.get('X-WASP-Delta')==='1';
}
export async function deltaResponse(result,req,session){
 if(result.status!==200)return result;
 const text=await result.clone().text();
 if(size(text)>131072)return result;
 const page=JSON.parse(text);
 if(page.requiresLegacy||typeof page.policy!=='string'||typeof page.revision!=='string')return result;
 const fields=page.tracks?['tracks','playlists']:['items'];
 const meta={...page},rows=[];
 for(const field of fields){
  if(!Array.isArray(page[field]))return result;
  rows.push(...page[field]);delete meta[field];
 }
 if(rows.length>100)return result;
 const scope=await digest(['wasp-page-1',new URL(req.url).origin,session?.token||'guest',session?.role||'',session?.user_id||'',page.policy]);
 const hashes=await Promise.all(rows.map(async row=>(await digest(row)).slice(0,32)));
 const lengths=fields.map(k=>page[k].length);
 const checksum=await digest([meta,lengths,rows]);
 const headers=new Headers(result.headers);
 headers.set('Cache-Control','private, no-store');
 headers.set('Vary','Cookie, X-WASP-Delta, X-WASP-Base');
 headers.delete('content-length');
 const send=(body,mode)=>{
  headers.set('X-WASP-Cache',mode);
  return new Response(body,{headers});
 };
 const full=()=>send(JSON.stringify({delta:1,scope,checksum,page}),'snapshot');
 const raw=req.headers.get('X-WASP-Base')||'';
 if(raw.length>3500||!/^([a-f0-9]{64}\.){2}([a-f0-9]{32})*$/.test(raw))return full();
 const [prior,previous,list]=raw.split('.');
 if(prior!==scope)return full();
 if(previous===checksum)return send(JSON.stringify({delta:1,scope,checksum,unchanged:true}),'validated');
 const old=list.match(/.{32}/g)||[];
 if(old.length>100)return full();
 const order=hashes.map((h,i)=>{
  const at=old.indexOf(h);
  return at<0?rows[i]:at;
 });
 const removed=old.map((_,i)=>i).filter(i=>!order.includes(i));
 const patch=JSON.stringify({delta:1,scope,checksum,meta,lengths,order,removed});
 return size(patch)<size(text)?send(patch,'delta'):full();
}
