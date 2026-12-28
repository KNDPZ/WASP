// Search saved public peer metadata only. No network or audio I/O in queries.
import {v19SearchTerms,v19SearchPage} from './v19-search.js';
import {hiddenByDelist,markDelisted} from './delists.js';
const schemaNames=['v19_hive_shards','v19_hive_tracks','v19_hive_identity','v19_hive_fts','v19_hive_track_ai','v19_hive_track_ad','v19_hive_chunk_ai','v19_hive_chunk_au','v19_hive_chunk_ad'];
const ELIGIBLE=`SELECT id,url,name,last_ok,0 AS community FROM peers WHERE last_ok IS NOT NULL AND last_error IS NULL
 UNION ALL SELECT u.id,u.url,u.name,u.last_ok,1 FROM user_published_peers u
 LEFT JOIN user_peer_permissions p ON p.user_id=u.user_id WHERE u.last_ok IS NOT NULL AND u.last_error IS NULL
 AND COALESCE(p.enabled,(SELECT CAST(value AS INTEGER) FROM settings WHERE key='user_publish_default'),0)=1`;
export async function hiveSchemaReady(DB){
 const rows=(await DB.prepare('SELECT name FROM sqlite_master WHERE name IN ('+schemaNames.map(()=>'?').join(',')+')').bind(...schemaNames).all()).results||[];
 return rows.length===schemaNames.length&&(await DB.prepare("SELECT value FROM settings WHERE key='v19_hive_schema'").first())?.value==='1';
}
// Reject malformed or oversized metadata, never accept peer-supplied routing
// fields. Maintain exact credits for local delisting; do not truncate names.
export function projectHiveShard(body){
 const rows=JSON.parse(body);if(!Array.isArray(rows)||rows.length>6000)throw Error('Invalid snapshot shard');
 const seen=new Set(),out=[];
 const valid=(s,n)=>typeof s==='string'&&s.length<=n&&!s.includes('\u0000');
 for(const t of rows){
  if(!t||t.origin||t.remote_id||!valid(t.id,100)||!/^[-\w]+$/.test(t.id)||!valid(t.title,500)||!t.title.trim()||!valid(t.artist,500)||!valid(t.album??'',500)||seen.has(t.id))continue;
  let artists=t.artists;
  if(typeof artists==='string')try{artists=JSON.parse(artists);}catch{continue;}
  if(artists!=null&&(!Array.isArray(artists)||artists.length>32||artists.some(a=>!valid(a,500))))continue;
  if(t.delist_hidden||t.delisted)continue; // respect a source's own restrictions
  seen.add(t.id);
  out.push({id:t.id,title:t.title,artist:t.artist,artists:JSON.stringify(artists||[]),album:t.album||'',duration:Number.isFinite(Number(t.duration))?Math.max(0,Math.min(86400,Number(t.duration))):0,track_no:Number.isSafeInteger(Number(t.track_no))?Math.max(0,Number(t.track_no)):0});
 }
 return out;
}
// One bounded shard per tick, atomically replacing only if its token has not
// changed since reading. Repeated jobs are idempotent; no request-scoped mutex.
export async function indexHiveShard(DB){
 if(!await hiveSchemaReady(DB))return {ready:false,indexed:0};
 const row=await DB.prepare(`SELECT s.peer_id,s.shard,s.token,c.body FROM v19_hive_shards s
 JOIN peer_catalogue_chunks c ON c.peer_id=s.peer_id AND c.shard=s.shard AND c.kind='tracks'
 WHERE s.ready=0 AND s.peer_id IN (SELECT id FROM (${ELIGIBLE}))
 ORDER BY s.peer_id,s.shard LIMIT 1`).first();
 if(!row)return {ready:true,indexed:0};
 const items=projectHiveShard(row.body);
 const guard='EXISTS(SELECT 1 FROM v19_hive_shards WHERE peer_id=? AND shard=? AND token=? AND ready=0)';
 const key=[row.peer_id,row.shard,row.token];
 await DB.batch([
  DB.prepare('DELETE FROM v19_hive_tracks WHERE peer_id=? AND shard=? AND '+guard).bind(row.peer_id,row.shard,...key),
  DB.prepare(`INSERT INTO v19_hive_tracks(peer_id,shard,remote_id,title,artist,artists,album,duration,track_no)
   SELECT ?,?,json_extract(value,'$.id'),json_extract(value,'$.title'),json_extract(value,'$.artist'),json_extract(value,'$.artists'),json_extract(value,'$.album'),json_extract(value,'$.duration'),json_extract(value,'$.track_no')
   FROM json_each(?) WHERE ${guard}`).bind(row.peer_id,row.shard,JSON.stringify(items),...key),
  DB.prepare("UPDATE settings SET value=lower(hex(randomblob(16))) WHERE key='v19_hive_revision' AND "+guard).bind(...key),
  DB.prepare('UPDATE v19_hive_shards SET ready=1 WHERE peer_id=? AND shard=? AND token=? AND ready=0').bind(...key)
 ]);
 return {ready:true,indexed:items.length};
}
// Only peers whose entire saved snapshot is ready and whose last probe was
// within 24h are eligible. Admin registration wins duplicate URL ties.
const READY=`WITH eligible AS (${ELIGIBLE}), ranked AS (
 SELECT *,ROW_NUMBER() OVER(PARTITION BY url ORDER BY community,id) AS rn FROM eligible WHERE last_ok>=?
 ), ready AS (SELECT * FROM ranked p WHERE rn=1
 AND EXISTS(SELECT 1 FROM v19_hive_shards s WHERE s.peer_id=p.id)
 AND NOT EXISTS(SELECT 1 FROM v19_hive_shards s WHERE s.peer_id=p.id AND s.ready=0))`;
export async function hiveState(DB,now=Date.now()){
 const cutoff=now-86400000;
 const rows=(await DB.prepare(READY+' SELECT id,url,name,last_ok FROM ready ORDER BY id LIMIT 101').bind(cutoff).all()).results||[];
 const peers=rows.slice(0,100);
 const rev=(await DB.prepare("SELECT value FROM settings WHERE key='v19_hive_revision'").first())?.value||'';
 return {peers,cutoff,revision:rev,capped:rows.length>100};
}
async function peerPage(DB,{query,limit,offset,policy,state}){
 if(!limit||!state.peers.length)return {items:[],hasMore:false};
 const sql=`${READY}, selected AS (SELECT * FROM ready ORDER BY id LIMIT 100)
 SELECT t.remote_id,t.title,t.artist,t.artists,t.album,t.duration,t.track_no,p.url AS origin,p.name AS peer_name
 FROM v19_hive_fts JOIN v19_hive_tracks t ON t.rowid=v19_hive_fts.rowid JOIN selected p ON p.id=t.peer_id
 WHERE v19_hive_fts MATCH ? AND NOT EXISTS(SELECT 1 FROM v19_hive_tracks d WHERE d.peer_id=t.peer_id AND d.remote_id=t.remote_id AND d.shard<t.shard)
 ORDER BY bm25(v19_hive_fts,10.0,4.0,4.0,1.5),p.url,t.remote_id LIMIT ? OFFSET ?`;
 const rows=(await DB.prepare(sql).bind(state.cutoff,v19SearchTerms(query),limit+1,offset).all()).results||[];
 const allowed=new Set(state.peers.map(p=>p.url));
 return {hasMore:rows.length>limit,items:rows.slice(0,limit).flatMap(row=>{
  if(!allowed.has(row.origin))return [];
  let origin;try{const u=new URL(row.origin);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.origin!==row.origin)return [];origin=u.origin;}catch{return [];}
  const t={...row,origin,id:origin+'|'+row.remote_id,artists:JSON.parse(row.artists),peer_offline:false};
  return hiddenByDelist(t,policy)?[]:[markDelisted(t,policy)];
 })};
}
// Alternate local and remote slots, preserving each lane's stable ordering.
// Pages may be short (including entirely hidden pages); cursor advances by
// scanned slots. The combined window is bounded at 500 candidates.
export async function hiveSearchPage(DB,{query,limit,offset=0,policy,state}){
 const size=Math.min(limit,500-offset);
 const localStart=state.peers.length?Math.ceil(offset/2):offset;
 const localSize=state.peers.length?Math.ceil((offset+size)/2)-localStart:size;
 const peerStart=Math.floor(offset/2),peerSize=size-localSize;
 const [local,remote]=await Promise.all([
  localSize?v19SearchPage(DB,{query,limit:localSize,offset:localStart,policy}):Promise.resolve({items:[],hasMore:true}),
  peerSize?peerPage(DB,{query,limit:peerSize,offset:peerStart,policy,state}):Promise.resolve({items:[],hasMore:!!state.peers.length})
 ]);
 const items=[];for(let i=0;i<Math.max(local.items.length,remote.items.length);i++){
  if(local.items[i])items.push(local.items[i]);if(remote.items[i])items.push(remote.items[i]);
 }
 const more=offset+size<500&&(local.hasMore||remote.hasMore);
 return {items,hasMore:more,after:more?[offset+size]:null};
}
