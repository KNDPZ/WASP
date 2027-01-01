// Server-side station selection. Only track references enter the random sort.
// Reuse the playlist resolver to enforce the current visibility and peer rules.
import {resolve} from './v19-collections.mjs';
import {hiveSchemaReady,hiveState} from './v19-hive.js';

const send=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store'}});
const rows=async(db,sql,...args)=>(await db.prepare(sql).bind(...args).all()).results||[];
const norm=s=>s.trim().toLowerCase();
const list=(q,key,max)=> {
 const values=JSON.parse(q.get(key)||'[]');
 if(!Array.isArray(values)||values.length>max||values.some(x=>typeof x!=='string'||!x.trim()||x.length>200))throw Error();
 return [...new Set(values.map(norm))];
};
const split=s=>String(s||'').split(/[,;|]/).map(x=>x.trim()).filter(Boolean);
export async function radioResponse(url,db,{policy,top}){
 const q=url.searchParams,mode=q.get('mode'),count=Number(q.get('count')??20);
 const artist=(q.get('artist')||'').trim(),decade=q.get('decade');
 const bad=()=>send({error:'Invalid radio selection'},400);
 if(!['artist','genre','genres','decade','top','random'].includes(mode)||
    !Number.isInteger(count)||count<1||count>100||artist.length>200||
    [...q.keys()].some(k=>!['mode','count','artist','decade','genres','similar'].includes(k)||q.getAll(k).length!==1)||
    mode==='artist'&&!artist||mode==='decade'&&decade!=='pre'&&(!/^\d{3}0$/.test(decade||'')||+decade<1960||+decade>new Date().getFullYear()))return bad();
 let genres,similar;
 try{genres=list(q,'genres',100);similar=list(q,'similar',24);}catch{return bad();}
 if(mode==='genre'&&!genres.length)return bad();
 const tables=new Set((await rows(db,"SELECT name FROM sqlite_master WHERE type='table' AND name IN ('artist_info','hive_metadata','hive_file_album_years','telemetry_track_metadata')")).map(x=>x.name));
 const info=tables.has('artist_info'),meta=tables.has('hive_metadata'),tm=tables.has('telemetry_track_metadata'),fa=tables.has('hive_file_album_years');
 if(mode==='genres'){
   const choices=new Set();
   const queries=[];
   if(info)queries.push("SELECT DISTINCT j.value tag FROM artist_info i,json_each(CASE WHEN json_valid(i.genres) THEN i.genres ELSE '[]' END) j WHERE i.wtitle IS NOT NULL AND j.type='text'");
   if(tm)queries.push("SELECT DISTINCT genre tag FROM telemetry_track_metadata WHERE genre<>''");
   if(meta)queries.push("SELECT DISTINCT value tag FROM hive_metadata WHERE field='genre' AND title='' AND album=''");
   if(queries.length)for(const row of await rows(db,queries.join(' UNION ')+' ORDER BY tag LIMIT 4097')){
     for(const g of split(row.tag))if(g.length<=200)choices.add(g);
   }
   return send({items:[...choices].sort().slice(0,4096),truncated:choices.size>4096});
 }
 const peers=await hiveSchemaReady(db)?(await hiveState(db)).peers:[];
 const sources=new Map();
 for(const {id,url} of peers)try{const u=new URL(url);if(/^https?:$/.test(u.protocol)&&u.origin===url)sources.set(url,id);}catch{}
 const params=[];
 let eligible='';
 let catalogue='SELECT id ref,title,artist,artists,album FROM tracks';
 if(sources.size){
   catalogue+=` UNION ALL SELECT json_extract(p.value,'$.url')||'|'||t.remote_id,t.title,t.artist,t.artists,t.album
    FROM json_each(?) p JOIN v19_hive_tracks t ON t.peer_id=json_extract(p.value,'$.id')
    WHERE NOT EXISTS(SELECT 1 FROM v19_hive_tracks d WHERE d.peer_id=t.peer_id AND d.remote_id=t.remote_id AND d.shard<t.shard)`;
   params.push(JSON.stringify([...sources].map(([url,id])=>({url,id}))));
 }
 let joins='',filter='1',priority='0';
 const a='lower(trim(t.artist))',b='lower(trim(t.album))';
 const credits="json_each(CASE WHEN json_valid(t.artists) THEN t.artists ELSE '[]' END)";
 if(mode==='decade'){
   const years=[];
   if(tm){joins+=' LEFT JOIN telemetry_track_metadata m ON m.track_id=t.ref';years.push('nullif(m.release_year,0)');}
   if(fa){joins+=` LEFT JOIN hive_file_album_years f ON f.artist=${a} AND f.album=${b}`;years.push('nullif(f.year,0)');}
   if(meta){
     joins+=` LEFT JOIN hive_metadata al ON al.artist=${a} AND al.album=${b} AND al.title='' AND al.field='release_year' AND t.album<>''
      LEFT JOIN hive_metadata tr ON tr.artist=${a} AND tr.album=${b} AND tr.title=lower(trim(t.title)) AND tr.field='release_year'`;
     years.push('al.value','tr.value');
   }
   if(!years.length)return send({error:'Release years unavailable'},503);
   filter='CAST(coalesce('+years.join(',')+',0) AS INTEGER) BETWEEN ? AND ?';
   params.push(decade==='pre'?1850:+decade,decade==='pre'?1959:Math.min(+decade+9,new Date().getFullYear()+1));
 }
 if(mode==='artist'||mode==='genre'){
   const names=mode==='artist'?[artist,...similar]:[];
   if(mode==='artist'){
     priority=`CASE WHEN ${a}=lower(trim(?)) OR EXISTS(SELECT 1 FROM ${credits} c WHERE lower(trim(c.value))=lower(trim(?))) THEN 0 ELSE 1 END`;
     params.push(artist,artist);
   }
   // Derive related artists inside SQLite. Do not load the artist directory into JS.
   const opts={names,genres:mode==='genre'?genres:[],seed:mode==='artist'?artist:null};
   const tagRows="artist_info i,json_each(CASE WHEN json_valid(i.genres) THEN i.genres ELSE '[]' END) j";
   eligible=`, opts AS (SELECT ? data), wanted AS (
      SELECT lower(trim(value)) tag FROM opts,json_each(data,'$.genres')
      ${info?`UNION SELECT lower(trim(j.value)) FROM opts,${tagRows}
      WHERE i.wtitle IS NOT NULL AND lower(trim(i.name))=lower(trim(json_extract(data,'$.seed')))`:''}
    ), names AS MATERIALIZED (
      SELECT lower(trim(value)) name FROM opts,json_each(data,'$.names')
      ${info?`UNION SELECT lower(trim(i.name)) FROM ${tagRows} WHERE i.wtitle IS NOT NULL
       AND lower(trim(j.value)) IN (SELECT tag FROM wanted)`:''}
    )`;
   params.splice(sources.size?1:0,0,JSON.stringify(opts));
   filter=`(${a} IN (SELECT name FROM names) OR EXISTS(SELECT 1 FROM ${credits} c WHERE lower(trim(c.value)) IN (SELECT name FROM names)))`;
   if(mode==='genre'){
     const fields=[];
     if(tm){joins+=' LEFT JOIN telemetry_track_metadata m ON m.track_id=t.ref';fields.push("nullif(m.genre,'')");}
     if(meta){joins+=` LEFT JOIN hive_metadata g ON g.artist=${a} AND g.title='' AND g.album='' AND g.field='genre'`;fields.push('g.value');}
     if(fields.length){
       const raw="coalesce("+fields.join(',')+",'')";
       filter+=` OR EXISTS(SELECT 1 FROM json_each('['||replace(replace(replace(json_quote(${raw}),';',','),'|',','),',','","')||']') z WHERE lower(trim(z.value)) IN (SELECT value FROM json_each(?)))`;
       params.push(JSON.stringify(genres));
     }
   }
 }
 if(mode==='top'){
   const chart=await top();
   if(!Array.isArray(chart))return send({error:'Radio chart unavailable'},503);
   const pairs=chart.slice(0,100).map(r=>[norm(String(r.name||r.title||'')),norm(String(r.artist||''))]);
   joins=" JOIN json_each(?) hit ON lower(trim(t.title))=json_extract(hit.value,'$[0]') AND ("+a+"=json_extract(hit.value,'$[1]') OR EXISTS(SELECT 1 FROM "+credits+" c WHERE lower(trim(c.value))=json_extract(hit.value,'$[1]')))";
   priority='hit.key';
   filter="lower(trim(t.title)) IN (SELECT json_extract(value,'$[0]') FROM json_each(?))";
   params.push(JSON.stringify(pairs),JSON.stringify(pairs));
 }
 const sql=`WITH catalogue AS (${catalogue})${eligible} SELECT t.ref,${priority} AS priority FROM catalogue t ${joins}
    WHERE ${filter} ORDER BY priority,random() LIMIT ?`;
 const refs=await rows(db,sql,...params,Math.max(100,count*3));
 const found=await resolve(db,refs.map(r=>r.ref),sources,policy,null);
 const chosen=new Map(),ranks=new Set();
 for(const {ref,priority} of refs){
   const t=found.get(ref);
   if(!t||t.delisted||mode==='top'&&ranks.has(priority))continue;
   ranks.add(priority);chosen.set(t.id,t);
   if(chosen.size===count)break;
 }
 return send({items:[...chosen.values()],requested:count,limited:chosen.size<count,indexedPeers:sources.size});
}
