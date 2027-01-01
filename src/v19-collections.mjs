// All routes read local snapshots only. No caller-supplied origin is fetched.
import {hiveState,hiveSchemaReady} from './v19-hive.js';
import {hiddenByDelist,markDelisted} from './delists.js';
import {policyFingerprint} from './v19-catalogue.js';

const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff'
}});
const bad=()=>reply({error:'Invalid collection request'},400);
const denied=()=>reply({error:'Collection unavailable'},404);
const rows=async(db,sql,...params)=>(await db.prepare(sql).bind(...params).all()).results||[];
const valid=id=>typeof id==='string'&&id.length>0&&id.length<=512&&!/[\x00-\x1f]/.test(id)&&!(id in Object.prototype)&&id!=='prototype';
function canonical(url){
 try{const u=new URL(url);return ['http:','https:'].includes(u.protocol)&&u.origin===url;}catch{return false;}
}
async function digest(data){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));
 return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,32);
}
function project(row,policy){
 let artists;
 try{artists=JSON.parse(row.artists||'[]');}catch{}
 const t={...row,artists:Array.isArray(artists)&&artists.length?artists:[row.artist||'Unknown Artist']};
 return hiddenByDelist(t,policy)?null:markDelisted(t,policy);
}
export async function resolve(db,refs,sources,policy,owner){
 const unique=[...new Set(refs.filter(valid))];
 const found=new Map();
 const local=unique.filter(x=>!x.includes('|')&&!x.startsWith('peer:'));
 const cols='t.id,t.title,t.artist,t.artists,t.album,t.duration,t.track_no,t.plays,t.created_at';
 if(local.length){
  const values=JSON.stringify(local);
  for(const t of await rows(db,'SELECT '+cols+' FROM tracks t JOIN json_each(?) j ON t.id=j.value',values))found.set(t.id,project(t,policy));
  const missing=local.filter(x=>!found.has(x));
  if(missing.length&&await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='deleted_duplicate_routes'").first()){
   for(const {old_id,...t} of await rows(db,'SELECT d.old_id,'+cols+' FROM json_each(?) j JOIN deleted_duplicate_routes d ON d.old_id=j.value JOIN tracks t ON t.id=d.new_id',JSON.stringify(missing)))
     found.set(old_id,project(t,policy));
  }
 }
 const mapped=new Map(), opaque=unique.filter(x=>/^peer:[a-f0-9]{64}$/.test(x));
 if(opaque.length&&sources.size){
  const links=await rows(db,`SELECT r.ref,r.origin,r.remote_id FROM json_each(?) j JOIN peer_track_refs r ON r.ref=j.value
   WHERE EXISTS(SELECT 1 FROM playlist_tracks l WHERE l.track_id=r.ref)
   OR EXISTS(SELECT 1 FROM user_playlist_tracks l JOIN user_playlists p ON p.id=l.playlist_id
    WHERE l.track_id=r.ref AND (p.is_public=1 OR p.user_id=?))`,JSON.stringify(opaque),owner);
  for(const r of links)mapped.set(r.ref,r.origin+'|'+r.remote_id);
 }
 const wanted=[];
 for(const ref of unique){
  const [origin,id,extra]=(mapped.get(ref)||ref).split('|');
  if(extra!==undefined||!sources.has(origin)||!id||!/^[-\w]{1,100}$/.test(id))continue;
  wanted.push({ref,peer:sources.get(origin),id,origin});
 }
 if(wanted.length){
  const remote=await rows(db,`SELECT json_extract(j.value,'$.ref') AS ref,json_extract(j.value,'$.origin') AS origin,
    h.remote_id,h.title,h.artist,h.artists,h.album,h.duration,h.track_no FROM json_each(?) j
    JOIN v19_hive_tracks h ON h.peer_id=json_extract(j.value,'$.peer') AND h.remote_id=json_extract(j.value,'$.id')
    WHERE h.shard=(SELECT MIN(s.shard) FROM v19_hive_tracks s WHERE s.peer_id=h.peer_id AND s.remote_id=h.remote_id)`,JSON.stringify(wanted));
  for(const {ref,...t} of remote)found.set(ref,project({...t,id:ref,peer_offline:false},policy));
 }
 return found;
}
function cover(p){
 const id=p.origin?p.id.slice(p.origin.length+1):p.id;
 if(p.kind==='user'&&Number(p.cover_v)>0&&p.cover_mode!=='mosaic')
   p.cover_url='/art/user-playlist/'+encodeURIComponent(id)+'?v='+Number(p.cover_v);
 return p;
}
async function peerLists(db,sources,id,offset,kind="",term=""){
 const pairs=[...sources].map(([url,peer])=>({url,peer}));
 if(!pairs.length)return [];
 const results=await rows(db,`SELECT json_extract(j.value,'$.url') AS origin,c.kind,e.value AS body
  FROM json_each(?) j JOIN peer_catalogue_chunks c ON c.peer_id=json_extract(j.value,'$.peer')
  JOIN json_each(c.body) e WHERE c.kind IN ('playlists','users') AND e.type='object'
  AND (?='' OR c.kind=?) AND json_type(e.value,'$.tracks')='array' AND json_type(e.value,'$.id')='text'
  AND (c.kind='playlists' OR json_extract(e.value,'$.is_public')=1)
  AND (?='' OR json_extract(j.value,'$.url')||'|'||json_extract(e.value,'$.id')=?)
  AND instr(lower(coalesce(json_extract(e.value,'$.name'),'')),lower(?))>0
  ORDER BY c.peer_id,c.kind,c.shard,CAST(e.key AS INTEGER) LIMIT ? OFFSET ?`,
  JSON.stringify(pairs),kind,kind,id,id,term,id?2:11,id?0:offset);
 return results.map(peerCard);
}
function peerCard({origin,kind,body}){
   const p=JSON.parse(body);
   if(!/^[-\w]{1,128}$/.test(p.id)||typeof p.name!=='string')throw Error('Malformed peer playlist');
   return cover({id:origin+'|'+p.id,origin,created_at:Number(p.created_at)||0,kind:kind==='users'?'user':'server',name:p.name.slice(0,256),
    cover_v:Number(p.cover_v)||0,cover_mode:p.cover_mode==='mosaic'?'mosaic':'custom',
    username:typeof p.username==='string'?p.username.slice(0,100):'',user_id:typeof p.user_id==='string'?p.user_id:'',
    track_count:p.tracks.length,refs:p.tracks.map(x=>{
     if(typeof x!=='string')return null;
     if(/^[-\w]{1,100}$/.test(x))return origin+'|'+x;
     const src=/^peer:[a-f0-9]{64}$/.test(x)&&p.track_sources?.[x];
     return src&&canonical(src.origin)&&typeof src.remote_id==='string'&&/^[-\w]{1,100}$/.test(src.remote_id)?src.origin+'|'+src.remote_id:null;
    })});

}
// Sort the three sources before applying pagination. Resolve covers and counts for just the displayed cards.
async function serverCards(db,primary,origin,term,offset){
 const records=await rows(db,`WITH candidates AS (
   SELECT id,name,created_at,cover_v,NULL AS cover_mode,NULL AS user_id,NULL AS username,'server' AS kind,NULL AS body
     FROM playlists
   UNION ALL SELECT p.id,p.name,p.created_at,p.cover_v,p.cover_mode,p.user_id,u.username,'user',NULL
     FROM user_playlists p LEFT JOIN user_accounts u ON u.id=p.user_id WHERE p.is_public=1
   UNION ALL SELECT ?||'|'||json_extract(e.value,'$.id'),json_extract(e.value,'$.name'),
     CAST(coalesce(json_extract(e.value,'$.created_at'),0) AS INTEGER),0,NULL,NULL,NULL,c.kind,e.value
     FROM peer_catalogue_chunks c JOIN json_each(c.body) e
     WHERE c.peer_id=? AND c.kind IN ('playlists','users') AND e.type='object'
     AND json_type(e.value,'$.id')='text' AND json_type(e.value,'$.tracks')='array'
     AND (c.kind='playlists' OR json_extract(e.value,'$.is_public')=1)
 ), page AS MATERIALIZED (
   SELECT * FROM candidates WHERE instr(lower(name),lower(?))>0
   ORDER BY created_at DESC,id DESC,kind LIMIT 11 OFFSET ?
 )
 SELECT p.*,
   CASE WHEN body IS NULL THEN CASE kind WHEN 'server' THEN
     (SELECT count(*) FROM playlist_tracks WHERE playlist_id=p.id) ELSE
     (SELECT count(*) FROM user_playlist_tracks WHERE playlist_id=p.id) END END AS track_count,
   CASE WHEN body IS NULL THEN CASE kind WHEN 'server' THEN
     (SELECT json_group_array(track_id) FROM (SELECT track_id FROM playlist_tracks WHERE playlist_id=p.id ORDER BY added_at,rowid LIMIT 9)) ELSE
     (SELECT json_group_array(track_id) FROM (SELECT track_id FROM user_playlist_tracks WHERE playlist_id=p.id ORDER BY added_at,rowid LIMIT 9)) END END AS preview
 FROM page p ORDER BY created_at DESC,id DESC,kind`,origin,origin?primary:null,term,offset);
 return records.map(({body,preview,...p})=>body?peerCard({origin,kind:p.kind,body}):cover({...p,refs:JSON.parse(preview)}));
}
export async function collectionResponse(url,db,{policy,session,hive,revision,instant=false}){
 const q=url.searchParams,scope=q.get('scope'),id=q.get('id')||'',offset=Number(q.get('offset')||0);
 const term=(q.get('q')||'').trim();
 if(q.has('q')&&(!instant||term.length>200||id||!['users','server','peer'].includes(scope)))return bad();
 if(!['users','server','peer','mine','resolve','detail'].includes(scope)||
   !Number.isSafeInteger(offset)||offset<0||offset>50000||id&&!valid(id)||
   [...q.keys()].some(k=>!['scope','id','offset','token','ref','q'].includes(k)||k!=='ref'&&q.getAll(k).length>1))return bad();
 const owner=session?.role==='admin'?'__wasp_admin__':session?.role==='user'?session.user_id:null;
 if(scope==='mine'&&!owner)return denied();
 if((scope==='detail'||scope==='mine')!==!!id)return bad();
 const inputs=q.getAll('ref');
 if(scope==='resolve'?(!inputs.length||inputs.length>50||inputs.some(x=>!valid(x))):inputs.length)return bad();
 const state=hive&&await hiveSchemaReady(db)?await hiveState(db):{peers:[],revision:''};
 const sources=new Map(state.peers.filter(p=>canonical(p.url)).map(p=>[p.url,p.id]));
 const primary=sources.size?(await db.prepare("SELECT value FROM settings WHERE key='primary_peer_id'").first())?.value:null;
 const seed=[primary,owner,revision,await policyFingerprint(policy),state.revision,[...sources],scope,id];
 if(term)seed.push(term);
 if(scope==='resolve'){
   const results=await resolve(db,inputs,sources,policy,owner);
   return reply({items:inputs.map(ref=>results.get(ref)||null),token:await digest(seed)});
 }
 let list=[],refs=[],more=false,card=null;
 const remote=id.includes('|');
 if(scope==='peer'||remote){
   if(scope==='mine'||!hive)return denied();
   const registry=id?sources:new Map([...sources].filter(([,pid])=>pid!==primary));
   list=await peerLists(db,registry,id,offset,'',term);
   if(id&&list.length!==1)return denied();
 }else if(id){
   if(scope!=='mine')card=await db.prepare("SELECT id,name,created_at,cover_v,'server' AS kind FROM playlists WHERE id=?").bind(id).first();
   if(!card)card=await db.prepare(`SELECT p.id,p.user_id,p.name,p.cover_v,p.cover_mode,p.created_at,p.is_public,'user' AS kind,u.username
     FROM user_playlists p LEFT JOIN user_accounts u ON u.id=p.user_id WHERE p.id=? AND ${scope==='mine'?'p.user_id=?':'p.is_public=1'}`)
     .bind(id,...(scope==='mine'?[owner]:[])).first();
   if(!card)return denied();
   const table=card.kind==='server'?'playlist_tracks':'user_playlist_tracks';
   card.track_count=(await db.prepare('SELECT COUNT(*) AS n FROM '+table+' WHERE playlist_id=?').bind(id).first()).n;
   const chunk=await rows(db,'SELECT track_id FROM '+table+' WHERE playlist_id=? ORDER BY added_at,rowid LIMIT 51 OFFSET ?',id,offset);
   list=[cover({...card,refs:chunk.map(r=>r.track_id)})];
 }else if(scope==='server'){
   const origin=[...sources].find(([,pid])=>pid===primary)?.[0]||'';
   list=await serverCards(db,primary,origin,term,offset);
 }else{
   const user=scope==='users',table=user?'user_playlist_tracks':'playlist_tracks';
   const source=(user?'user_playlists p JOIN user_accounts u ON p.user_id=u.id WHERE p.is_public=1':'playlists p WHERE 1')+
    (term?' AND instr(lower(p.name),lower(?))>0':'');
   const args=term?[term]:[];
   const data=await rows(db,`SELECT p.id,p.name,p.created_at,p.cover_v,${user?"p.user_id,u.username,p.cover_mode,'user'":"'server'"} AS kind,
    (SELECT count(*) FROM ${table} t WHERE t.playlist_id=p.id) AS track_count,
    (SELECT json_group_array(track_id) FROM (SELECT track_id FROM ${table} WHERE playlist_id=p.id ORDER BY added_at,rowid LIMIT 9)) AS preview
    FROM ${source}
    ORDER BY p.created_at DESC,p.id DESC LIMIT 11 OFFSET ?`,...args,offset);
   list=data.map(({preview,...p})=>cover({...p,refs:JSON.parse(preview)}));
   if(primary&&list.length<11){
    const localCount=(await rows(db,'SELECT count(*) n FROM '+source,...args))[0].n;
    const preferred=new Map([...sources].filter(([,pid])=>pid===primary));
    list.push(...await peerLists(db,preferred,'',Math.max(0,offset-localCount),user?'users':'playlists',term));
   }
 }
 if(id){
   const {refs:all,...meta}=list[0];card=meta;
   seed.push(meta,remote?all:null);
   const page=remote?all.slice(offset,offset+51):all;
   more=page.length>50;refs=page.slice(0,50);
 }else{
   more=list.length>10;list=list.slice(0,10);
   refs=list.flatMap(p=>p.refs.slice(0,9));
 }
 const token=await digest(seed);
 if(offset&&q.get('token')!==token)return reply({error:'Collection changed'},409);
 const found=await resolve(db,refs,sources,policy,owner);
 const payload=id?{playlist:card,items:refs.map(x=>found.get(x)).filter(Boolean),unavailable:refs.filter(x=>!found.get(x)).length}:
   {items:list.map(({refs,...p})=>({...p,preview:refs.slice(0,9).map(x=>found.get(x)).filter(Boolean)}))};
 return reply({...payload,hasMore:more,next:more?offset+(id?50:10):null,token});
}
