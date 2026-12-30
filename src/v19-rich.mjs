// One selected work or artist. Only saved, eligible HIVE snapshots are joined.
import {hiveState,hiveSchemaReady} from './v19-hive.js';
import {markDelisted,hiddenByDelist} from './delists.js';
import {normalizePollenGroups,aliasKey} from './pollen-merge.js';
import {policyFingerprint} from './v19-catalogue.js';
const send=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{
 'content-type':'application/json; charset=utf-8','cache-control':'private, no-store'
}});
const safe=s=>typeof s==='string'&&s.trim()&&s.length<=200&&!/[\x00-\x1f]/.test(s);
const columns='t.title,t.artist,t.artists,t.album,t.duration,t.track_no';
const generic="('greatest hits','the greatest hits','best of','the best of','live','unknown album','demo','unplugged','singles','compilation','collection','the collection','essentials')";
export async function richResponse(url,db,{policy,revision,hive}){
 const q=url.searchParams,artist=q.get('artist'),album=q.get('album'),offset=Number(q.get('offset')||0);
 if(!safe(artist)||album!==null&&!safe(album)||!Number.isSafeInteger(offset)||offset<0||offset>4900||offset%100||
    [...q.keys()].some(k=>!['artist','album','offset','token'].includes(k)||q.getAll(k).length!==1))
  return send({error:'Invalid detail request'},400);
 const settings=Object.fromEntries((await db.prepare("SELECT key,value FROM settings WHERE key IN ('pollen_merge_enabled','pollen_merge_groups')").all()).results.map(r=>[r.key,r.value]));
 let groups=[];
 if(settings.pollen_merge_enabled==='1'){
  try{groups=normalizePollenGroups(JSON.parse(settings.pollen_merge_groups||'[]'),{allowCustom:true});}catch{}
 }
 const key=aliasKey(artist);
 const group=groups.find(g=>aliasKey(g.master_name)===key)||groups.find(g=>g.wasp_aliases.some(a=>aliasKey(a)===key));
 const names=group?[artist,group.master_name,...group.wasp_aliases]:[artist];
 const state=hive&&await hiveSchemaReady(db)?await hiveState(db):{peers:[],revision:''};
 const peers=state.peers.filter(p=>{try{const u=new URL(p.url);return /^https?:$/.test(u.protocol)&&u.origin===p.url;}catch{return false;}}).map(p=>({id:p.id,url:p.url}));
 const seed=JSON.stringify([artist,album,revision,await policyFingerprint(policy),groups,state.revision,peers]);
 const token=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(seed))),b=>b.toString(16).padStart(2,'0')).join('');
 if(offset&&q.get('token')!==token)return send({error:'Detail changed'},409);
 const remote=peers.length?` UNION ALL SELECT json_extract(p.value,'$.url')||'|'||t.remote_id AS id,
  json_extract(p.value,'$.url') AS origin,t.remote_id,${columns},0 AS plays,0 AS created_at
  FROM json_each((SELECT peers FROM args)) p JOIN v19_hive_tracks t ON t.peer_id=json_extract(p.value,'$.id')
  WHERE NOT EXISTS(SELECT 1 FROM v19_hive_tracks d WHERE d.peer_id=t.peer_id AND d.remote_id=t.remote_id AND d.shard<t.shard)`:'';
 const match=`lower(trim(artist)) IN (SELECT name FROM names) OR EXISTS(
  SELECT 1 FROM json_each(CASE WHEN json_valid(artists) THEN artists ELSE '[]' END) a
  WHERE lower(trim(a.value)) IN (SELECT name FROM names))`;
 // Include guest performers on a named soundtrack, but never expand generic
 // titles from unrelated artists. The browser applies its normal grouping too.
 const sql=`WITH args AS (SELECT ? peers, ? aliases, ? target), names AS (SELECT lower(trim(value)) name FROM json_each((SELECT aliases FROM args))),
 pool AS NOT MATERIALIZED (
 SELECT t.id,NULL AS origin,NULL AS remote_id,${columns},t.plays,t.created_at FROM tracks t${remote}
 ), selected AS MATERIALIZED (SELECT * FROM pool WHERE ${album?'lower(trim(album))=lower(trim((SELECT target FROM args)))':match})
 SELECT * FROM selected
 ${album?'':`UNION ALL SELECT * FROM pool WHERE lower(trim(album)) IN
   (SELECT lower(trim(album)) FROM selected WHERE trim(album)<>'' AND lower(trim(album)) NOT IN ${generic})
   AND id NOT IN (SELECT id FROM selected)`}
 ORDER BY id LIMIT 101 OFFSET ?`;
 const params=[JSON.stringify(peers),JSON.stringify(names),album,offset];
 const rows=(await db.prepare(sql).bind(...params).all()).results;
 const items=[];
 for(const row of rows.slice(0,100)){
  if(!row.id||row.id in Object.prototype||row.id==='prototype'||row.origin&&!/^[-\w]{1,100}$/.test(row.remote_id))continue;
  let credits;
  try{credits=JSON.parse(row.artists);}catch{}
  const t={...row,artists:Array.isArray(credits)&&credits.length?credits:[row.artist]};
  if(!hiddenByDelist(t,policy))items.push(markDelisted(t,policy));
 }
 // Enrich only this page. Older snapshots may lack optional metadata tables.
 const tables=new Set((await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('telemetry_track_metadata','hive_file_album_years','hive_metadata','peer_listens')").all()).results.map(r=>r.name));
 const local=items.filter(t=>!t.origin);
 if(local.length&&tables.size){
  const joins=[],years=[];
  if(tables.has('telemetry_track_metadata')){
   joins.push('LEFT JOIN telemetry_track_metadata tm ON tm.track_id=t.id');years.push('NULLIF(tm.release_year,0)');
  }
  if(tables.has('hive_file_album_years')){
   joins.push('LEFT JOIN hive_file_album_years fa ON fa.artist=lower(trim(t.artist)) AND fa.album=lower(trim(t.album))');years.push('NULLIF(fa.year,0)');
  }
  if(tables.has('hive_metadata')){
   joins.push("LEFT JOIN hive_metadata am ON am.artist=lower(trim(t.artist)) AND am.title='' AND am.album=lower(trim(t.album)) AND am.field='release_year' AND t.album<>''",
    "LEFT JOIN hive_metadata yt ON yt.artist=lower(trim(t.artist)) AND yt.title=lower(trim(t.title)) AND yt.album=lower(trim(t.album)) AND yt.field='release_year'");
   years.push('CAST(am.value AS INTEGER)','CAST(yt.value AS INTEGER)');
  }
  if(years.length){
   const info=await db.prepare('SELECT t.id,coalesce('+years.join(',')+',0) AS year FROM json_each(?) j JOIN tracks t ON t.id=j.value '+joins.join(' ')+' LIMIT 100').bind(JSON.stringify(local.map(t=>t.id))).all();
   const dates=new Map(info.results.map(r=>[r.id,r.year]));
   for(const t of local)t.release_year=dates.get(t.id)||0;
  }
 }
 const remoteItems=items.filter(t=>t.origin);
 if(remoteItems.length&&tables.has('peer_listens')){
  const counts=await db.prepare(`SELECT j.key AS idx,p.plays FROM json_each(?) j JOIN peer_listens p
   ON p.origin=json_extract(j.value,'$[0]') AND p.remote_id=json_extract(j.value,'$[1]')`).bind(JSON.stringify(remoteItems.map(t=>[t.origin,t.remote_id]))).all();
  for(const c of counts.results)remoteItems[c.idx].plays=c.plays;
 }
 return send({items,token,next:rows.length>100?offset+100:null,indexedPeers:peers.length,
  groups:offset?undefined:groups,master:group?.master_name||artist});
}
