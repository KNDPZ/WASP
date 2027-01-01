// WASP v19.1.0: opt-in, read-only query/search contracts. No changes to /api/tracks.
// Grouping remains opt-in and shadow-only even after indexes are applied.
import {hiddenByDelist,markDelisted} from './delists.js';
import {inspectV19Indexes} from './v19-indexes.js';
import {inspectV19Search,v19SearchPage,v19SearchTerms} from './v19-search.js';

import {hiveSchemaReady,hiveState,hiveSearchPage} from './v19-hive.js';

const PREFIX='/api/v19/';
const PAGE_LIMITS=Object.freeze({bootstrap:12,tracks:100,playlists:50,'playlist-tracks':50,'artist-tracks':25,'album-tracks':50,artists:25,albums:25,search:50});
const textEncoder=new TextEncoder();
const textDecoder=new TextDecoder('utf-8',{fatal:true});
const error=(status,message,extra={})=>response({error:message,...extra},status);
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{
  'content-type':'application/json; charset=utf-8','cache-control':'private, no-store',
  'x-content-type-options':'nosniff'
}});
const encoded=value=>btoa(Array.from(textEncoder.encode(value),c=>String.fromCharCode(c)).join('')).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decoded=value=>textDecoder.decode(Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),c=>c.charCodeAt(0)));
const normalized=value=>String(value||'').normalize('NFKC').toLocaleLowerCase('en').trim();
export const v19Resources=Object.freeze(['bootstrap','tracks','playlists','playlist-tracks','artist-tracks','album-tracks','artists','albums','search','resolve','capabilities']);

export function v19PageLimit(raw,kind){
  if(raw===null)return kind==='bootstrap'?12:Math.min(25,PAGE_LIMITS[kind]||25);
  if(!/^[1-9]\d{0,2}$/.test(raw))throw new RangeError('Invalid page limit');
  const limit=Number(raw),maximum=PAGE_LIMITS[kind]||25;
  if(limit>maximum)throw new RangeError('Page limit exceeds '+maximum);
  return limit;
}
export function encodeV19Cursor({kind,revision,policy,after}){
  return encoded(JSON.stringify({v:1,k:kind,r:revision,p:policy,a:after}));
}
export function decodeV19Cursor(raw,{kind,revision,policy}){
  if(!raw)return null;
  if(raw.length>1600 || !/^[A-Za-z0-9_-]+$/.test(raw))throw new RangeError('Invalid cursor');
  let value;
  try{value=JSON.parse(decoded(raw));}catch{throw new RangeError('Invalid cursor');}
  if(value?.v!==1||value.k!==kind||typeof value.r!=='string'||typeof value.p!=='string'||
     !Array.isArray(value.a)||value.a.length<1||value.a.length>2||
     value.a.some(x=>typeof x!=='string'&&(!Number.isSafeInteger(x)||x<0))||
     value.a.some(x=>typeof x==='string'&&x.length>300))throw new RangeError('Invalid cursor');
  const numericPage=['tracks','playlists','artist-tracks','album-tracks'].includes(kind);
  const typesMatch=numericPage
    ? value.a.length===2&&Number.isSafeInteger(value.a[0])&&value.a[0]>=0&&typeof value.a[1]==='string'&&!!value.a[1]
    : kind==='search'
      ? value.a.length===1&&Number.isSafeInteger(value.a[0])&&value.a[0]>=0&&value.a[0]<500
    : kind==='artists'
      ? value.a.length===1&&typeof value.a[0]==='string'
      : value.a.length===2&&value.a.every(x=>typeof x==='string');
  if(!typesMatch)throw new RangeError('Invalid cursor');
  if(value.r!==revision||value.p!==policy)throw new Error('CATALOG_CHANGED');
  return value.a;
}
export async function policyFingerprint(policy){
  // The token never exposes rule names or credentials. It changes on visibility edits.
  const input=JSON.stringify((policy.rules||[]).map(r=>[r.kind,r.key_artist,r.key_title,Number(r.hide_search)||0]));
  const bits=await crypto.subtle.digest('SHA-256',textEncoder.encode(input));
  return [...new Uint8Array(bits)].map(n=>n.toString(16).padStart(2,'0')).join('').slice(0,24);
}

function projectTrack(row,policy){
  let artists;
  try{artists=Array.isArray(row.artists)?row.artists:JSON.parse(row.artists||'null');}catch{}
  if(!Array.isArray(artists)||!artists.length)artists=[row.artist||'Unknown Artist'];
  const track={...row,artists};
  return hiddenByDelist(track,policy)?null:markDelisted(track,policy);
}
const trackColumns='id,title,artist,artists,album,track_no,duration,plays,created_at';
async function tracksPage(DB,{limit,after,policy}){
  const sql=`SELECT ${trackColumns} FROM tracks
    ${after?'WHERE created_at < ? OR (created_at = ? AND id < ?)':''}
    ORDER BY created_at DESC,id DESC LIMIT ?`;
  const args=after?[after[0],after[0],after[1],limit+1]:[limit+1];
  const rows=(await DB.prepare(sql).bind(...args).all()).results||[];
  // Advance by fetched rows, not visible ones. A page containing only hidden
  // tracks must not loop forever or reveal hidden metadata in the cursor.
  const hasMore=rows.length>limit,scan=rows.slice(0,limit);
  const items=scan.map(row=>projectTrack(row,policy)).filter(Boolean);
  const last=scan.at(-1);
  return {items,hasMore,after:hasMore&&last?[Number(last.created_at),String(last.id)]:null};
}
async function playlistsPage(DB,{limit,after}){
  const sql=`SELECT p.id,p.name,p.created_at,COALESCE(p.cover_v,0) AS cover_v,
     (SELECT COUNT(*) FROM playlist_tracks l WHERE l.playlist_id=p.id) AS track_count
     FROM playlists p ${after?'WHERE p.created_at < ? OR (p.created_at = ? AND p.id < ?)':''}
     ORDER BY p.created_at DESC,p.id DESC LIMIT ?`;
  const args=after?[after[0],after[0],after[1],limit+1]:[limit+1];
  const rows=(await DB.prepare(sql).bind(...args).all()).results||[];
  const scan=rows.slice(0,limit),last=scan.at(-1),hasMore=rows.length>limit;
  return {items:scan,hasMore,after:hasMore&&last?[Number(last.created_at),String(last.id)]:null};
}

// v19.2.0 phase 1: server playlist details without downloading every track.
// Fail over to the pre-existing full library when a playlist references missing
// or federated tracks. Never present a truncated playlist as a complete queue.
async function playlistTracksPage(DB,{id,limit,after,policy}){
  const playlist=await DB.prepare(`SELECT id,name,created_at,COALESCE(cover_v,0) AS cover_v,
    (SELECT COUNT(*) FROM playlist_tracks WHERE playlist_id=?) AS track_count
    FROM playlists WHERE id=?`).bind(id,id).first();
  if(!playlist)return null;
  // At this stage the progressive player is local-only. Old peer refs and
  // unreconciled track IDs require existing federation/queue restoration.
  const unsafe=await DB.prepare(`SELECT 1 AS found FROM playlist_tracks l
    LEFT JOIN tracks t ON t.id=l.track_id
    WHERE l.playlist_id=? AND t.id IS NULL LIMIT 1`).bind(id).first();
  if(unsafe)return {playlist,items:[],hasMore:false,after:null,requiresLegacy:true};
  const args=after?[id,Number(after[0]),Number(after[0]),Number(after[1]),limit+1]:[id,limit+1];
  const rows=(await DB.prepare(`SELECT l.track_id,l.added_at,l.rowid AS link_rowid,
    t.id,t.title,t.artist,t.artists,t.album,t.track_no,t.duration,t.plays,t.created_at
    FROM playlist_tracks l JOIN tracks t ON t.id=l.track_id
    WHERE l.playlist_id=? ${after?'AND (l.added_at>? OR (l.added_at=? AND l.rowid>?))':''}
    ORDER BY l.added_at,l.rowid LIMIT ?`).bind(...args).all()).results||[];
  const scan=rows.slice(0,limit),last=scan.at(-1),hasMore=rows.length>limit;
  const items=scan.map(({track_id,added_at,link_rowid,...track})=>projectTrack(track,policy)).filter(Boolean);
  return {playlist,items,hasMore,requiresLegacy:false,
    after:hasMore&&last?[String(last.added_at),String(last.link_rowid)]:null};
}

// Stage 3: bounded local-only detail previews. These are NOT full HIVE
// artist identity merges or soundtrack/various-artist album aggregations.
// UI must disclose this limitation and offer a full-library fallback.
async function detailTracksPage(DB,{kind,artist,album,limit,after,policy}){
  const albumMode=kind==='album-tracks';
  const condition=albumMode?'LOWER(TRIM(artist))=LOWER(TRIM(?)) AND LOWER(TRIM(album))=LOWER(TRIM(?))':'LOWER(TRIM(artist))=LOWER(TRIM(?))';
  const order=albumMode?'COALESCE(track_no,0) ASC,id ASC':'created_at DESC,id DESC';
  const offset=after?(albumMode
    ?' AND (COALESCE(track_no,0)>? OR (COALESCE(track_no,0)=? AND id>?))'
    :' AND (created_at<? OR (created_at=? AND id<?))'):'';
  const args=[artist,...(albumMode?[album]:[]),...(after?[after[0],after[0],after[1]]:[]),limit+1];
  const rows=(await DB.prepare(`SELECT ${trackColumns} FROM tracks WHERE ${condition}${offset} ORDER BY ${order} LIMIT ?`).bind(...args).all()).results||[];
  const scan=rows.slice(0,limit),last=scan.at(-1),hasMore=rows.length>limit;
  return {items:scan.map(row=>projectTrack(row,policy)).filter(Boolean),hasMore,
    after:hasMore&&last?[Number(albumMode?(last.track_no??0):last.created_at),String(last.id)]:null};
}

// Grouped browsing remains shadow-only as established in v19.0.2. Index DDL is an explicit,
// separately validated operator action; no runtime migration or scanning.
async function groupsPage(DB,{kind,limit,after,policy}){
  const albums=kind==='albums';
  const key1='LOWER(TRIM(t.artist))',key2='LOWER(TRIM(t.album))';
  const where=after ? (albums?
    `WHERE (${key1}>? OR (${key1}=? AND ${key2}>?))`:`WHERE ${key1}>?`) : '';
  const args=after?(albums?[after[0],after[0],after[1]]:[after[0]]):[];
  const sql=albums?`SELECT MIN(t.artist) AS artist, MIN(t.album) AS album,
       ${key1} AS ka,${key2} AS kb,COUNT(*) AS track_count
       FROM tracks t ${where} GROUP BY ${key1},${key2} ORDER BY ka,kb LIMIT ?`
    :`SELECT MIN(t.artist) AS artist,${key1} AS ka,COUNT(*) AS track_count
       FROM tracks t ${where} GROUP BY ${key1} ORDER BY ka LIMIT ?`;
  const rows=(await DB.prepare(sql).bind(...args,limit+1).all()).results||[];
  const scan=rows.slice(0,limit),hasMore=rows.length>limit,last=scan.at(-1);
  // A hidden song/artist must not be leaked as a discovered artist/album.
  // Verify whether each returned group has a non-hidden member. Limit work to
  // 128 candidate tracks; fail closed for groups with no visible proof.
  const hasHidden=policy.rules?.some(r=>Number(r.hide_search));
  const items=[];
  for(const row of scan){
    if(hasHidden){
      const check=albums?
        `SELECT title,artist,artists FROM tracks WHERE LOWER(TRIM(artist))=? AND LOWER(TRIM(album))=? ORDER BY id LIMIT 128`:
        `SELECT title,artist,artists FROM tracks WHERE LOWER(TRIM(artist))=? ORDER BY id LIMIT 128`;
      const inputs=albums?[row.ka,row.kb]:[row.ka];
      const candidates=(await DB.prepare(check).bind(...inputs).all()).results||[];
      if(!candidates.some(t=>!hiddenByDelist(t,policy))){
        // Do not guess whether a large group is hidden when the bounded policy
        // verification reaches its cap. Stop safely; v19.0.2 will index this.
        if(candidates.length===128)throw new Error('GROUP_POLICY_UNVERIFIED');
        continue;
      }
    }
    const id=albums?'album:'+encoded(row.ka+'\u0000'+row.kb):'artist:'+encoded(row.ka);
    items.push(albums?
      {id,artist:row.artist,album:row.album,track_count:hasHidden?null:Number(row.track_count)}:
      {id,name:row.artist,track_count:hasHidden?null:Number(row.track_count)});
  }
  return {items,hasMore,after:hasMore&&last?(albums?[last.ka,last.kb]:[last.ka]):null};
}

// call after the main Worker has already initialized the existing database;
// this module creates no schema and cannot trigger scanning.
export async function v19CatalogueResponse(url,DB,{readPolicy,revision,radioEnabled=false,richEnabled=false,collectionsEnabled=false,groupedEnabled=false,searchEnabled=false,fastHomeEnabled=false,progressiveBrowseEnabled=false,progressiveGroupsEnabled=false,progressiveDetailsEnabled=false,hiveEnabled=false,deltaEnabled=false}={}){
  const kind=url.pathname.slice(PREFIX.length);
  if(kind==='hive-search'){
    if(!hiveEnabled||!searchEnabled)return error(404,'HIVE search disabled');
    if(!await inspectV19Search(DB).then(s=>s.ready)||!await hiveSchemaReady(DB))return error(503,'HIVE search indexes not installed');
    if([...url.searchParams.keys()].some(k=>!['q','limit','cursor'].includes(k)||url.searchParams.getAll(k).length!==1))
      return error(400,'Invalid HIVE search parameter');
    const query=url.searchParams.get('q')||'';
    let limit;try{v19SearchTerms(query);limit=v19PageLimit(url.searchParams.get('limit'),'search');}catch(e){return error(400,e.message);}
    const policy=await readPolicy(DB),state=await hiveState(DB);
    const fingerprint=await policyFingerprint({rules:[{kind:'hive',key_artist:JSON.stringify([state.revision,state.peers.map(p=>[p.id,p.url]),limit,query]),key_title:'',hide_search:0}]});
    const rev=await revision(DB),policyToken=await policyFingerprint(policy),cursorRevision=rev+':'+fingerprint;
    let after;
    try{after=decodeV19Cursor(url.searchParams.get('cursor'),{kind:'search',revision:cursorRevision,policy:policyToken});}
    catch(e){return e.message==='CATALOG_CHANGED'?error(409,'HIVE catalogue or policy changed; restart search',{reset:true}):error(400,'Invalid cursor');}
    const page=await hiveSearchPage(DB,{query,limit,offset:after?.[0]||0,policy,state});
    const current=await hiveState(DB);
    if(current.revision!==state.revision||JSON.stringify(current.peers.map(p=>[p.id,p.url]))!==JSON.stringify(state.peers.map(p=>[p.id,p.url]))||
       await revision(DB)!==rev||await policyFingerprint(await readPolicy(DB))!==policyToken)
      return error(409,'HIVE catalogue or policy changed; restart search',{reset:true});
    return response({version:1,resource:kind,scope:'local-and-saved-peers',indexedPeers:state.peers.length,peerLimitReached:state.capped,
      coverage:'partial-cached-snapshots',revision:rev,policy:policyToken,items:page.items,limit,hasMore:page.hasMore,
      nextCursor:page.after?encodeV19Cursor({kind:'search',revision:cursorRevision,policy:policyToken,after:page.after}):null});
  }
  if(!v19Resources.includes(kind))return error(404,'Not found');
  if(kind==='capabilities'){
    const groupIndex=(groupedEnabled||fastHomeEnabled)?await inspectV19Indexes(DB):{ready:false};
    const searchIndex=searchEnabled?await inspectV19Search(DB):{ready:false};
    const groupsReady=groupedEnabled&&groupIndex.ready;
    // Stage 2 lists are explicitly available under progressive browsing even
    // while the separate exploratory GROUP_APIS switch stays OFF. Index and
    // search readiness remain mandatory; neither flag causes a migration.
    const progressiveGroupsReady=progressiveGroupsEnabled&&progressiveBrowseEnabled&&fastHomeEnabled&&searchEnabled&&groupIndex.ready&&searchIndex.ready;
    const progressiveDetailsReady=progressiveDetailsEnabled&&progressiveGroupsReady;
    const hiveReady=hiveEnabled&&searchIndex.ready&&await hiveSchemaReady(DB);
    return response({version:1,shadow:true,clientDefault:'legacy',
      resources:{...(radioEnabled&&hiveReady&&progressiveDetailsReady?{radio:true}:{}),...(richEnabled&&progressiveDetailsReady?{richDetails:true}:{}),...(collectionsEnabled&&progressiveBrowseEnabled&&fastHomeEnabled&&groupIndex.ready&&searchEnabled&&searchIndex.ready?{collections:true}:{}),browserDeltaCache:!!(deltaEnabled&&fastHomeEnabled&&groupIndex.ready&&searchIndex.ready),hiveSearch:!!hiveReady,bootstrap:true,tracks:true,playlists:true,resolve:true,fastHome:fastHomeEnabled&&groupIndex.ready&&searchEnabled&&searchIndex.ready,progressiveBrowse:progressiveBrowseEnabled&&fastHomeEnabled&&groupIndex.ready&&searchEnabled&&searchIndex.ready,progressiveDetails:progressiveDetailsReady,artistTracks:progressiveDetailsReady,albumTracks:progressiveDetailsReady,artists:groupsReady||progressiveGroupsReady,albums:groupsReady||progressiveGroupsReady,search:searchEnabled&&searchIndex.ready},
      grouping:{enabled:groupsReady,indexReady:groupIndex.ready},
      search:{available:true,enabled:searchEnabled&&searchIndex.ready,indexReady:searchIndex.ready,scope:'local-tracks',pagination:'bounded-cursor'},
      pagination:'keyset',maxPageSizes:PAGE_LIMITS});
  }
  if(kind==='playlist-tracks'){
    if(!progressiveBrowseEnabled||!fastHomeEnabled||!searchEnabled)
      return error(404,'Progressive playlist browsing is disabled');
    if([...url.searchParams.keys()].some(k=>!['id','limit','cursor'].includes(k)))
      return error(400,'Unsupported playlist parameter');
    const id=url.searchParams.get('id');
    if(!id||id.length>256||url.searchParams.getAll('id').length!==1)
      return error(400,'Invalid playlist ID');
    let limit;
    try{limit=v19PageLimit(url.searchParams.get('limit'),kind);}catch(e){return error(400,e.message);}
    const policy=await readPolicy(DB);
    const [rev,policyToken]=await Promise.all([revision(DB),policyFingerprint(policy)]);
    let after;
    try{after=decodeV19Cursor(url.searchParams.get('cursor'),{kind,revision:rev+':'+id,policy:policyToken});}
    catch(e){return e.message==='CATALOG_CHANGED'?error(409,'Catalogue or delist policy changed; restart pagination',{reset:true}):error(400,'Invalid cursor');}
    if(after&&(!after.every(v=>/^\d{1,18}$/.test(v))||after.some(v=>!Number.isSafeInteger(Number(v)))))
      return error(400,'Invalid playlist cursor');
    const page=await playlistTracksPage(DB,{id,limit,after,policy});
    if(!page)return error(404,'Playlist not found');
    return response({version:1,resource:kind,revision:rev,policy:policyToken,
      playlist:page.playlist,items:page.items,limit,requiresLegacy:page.requiresLegacy,
      hasMore:page.hasMore,nextCursor:page.after?encodeV19Cursor({kind,revision:rev+':'+id,policy:policyToken,after:page.after}):null});
  }
  if(kind==='artist-tracks'||kind==='album-tracks'){
    if(!progressiveDetailsEnabled||!progressiveGroupsEnabled||!progressiveBrowseEnabled||!fastHomeEnabled||!searchEnabled)
      return error(404,'Progressive detail browsing is disabled');
    if(!(await inspectV19Indexes(DB)).ready||!(await inspectV19Search(DB)).ready)
      return error(503,'Progressive detail indexes are not ready');
    const allowed=kind==='album-tracks'?['artist','album','limit','cursor']:['artist','limit','cursor'];
    if([...url.searchParams.keys()].some(k=>!allowed.includes(k)))return error(400,'Unsupported detail parameter');
    const artist=url.searchParams.get('artist');
    const album=kind==='album-tracks'?url.searchParams.get('album'):null;
    if(!artist||!artist.trim()||artist.length>200||url.searchParams.getAll('artist').length!==1||
       (kind==='album-tracks'&&(!album||!album.trim()||album.length>200||url.searchParams.getAll('album').length!==1))||
       url.searchParams.getAll('limit').length>1||url.searchParams.getAll('cursor').length>1)
      return error(400,'Invalid detail identifier');
    let limit;
    try{limit=v19PageLimit(url.searchParams.get('limit'),kind);}catch(e){return error(400,e.message);}
    const policy=await readPolicy(DB);
    const [rev,policyToken,scope]=await Promise.all([revision(DB),policyFingerprint(policy),
      policyFingerprint({rules:[{kind,key_artist:normalized(artist),key_title:normalized(album),hide_search:0}]})]);
    const cursorRevision=rev+':'+scope;
    let after;
    try{after=decodeV19Cursor(url.searchParams.get('cursor'),{kind,revision:cursorRevision,policy:policyToken});}
    catch(e){return e.message==='CATALOG_CHANGED'?error(409,'Catalogue or policy changed; restart pagination',{reset:true}):error(400,'Invalid detail cursor');}
    const page=await detailTracksPage(DB,{kind,artist,album,limit,after,policy});
    return response({version:1,resource:kind,revision:rev,policy:policyToken,
      localOnly:true,items:page.items,limit,hasMore:page.hasMore,
      nextCursor:page.after?encodeV19Cursor({kind,revision:cursorRevision,policy:policyToken,after:page.after}):null});
  }
  if(kind==='search'){
    if(!searchEnabled)return error(404,'Search API is disabled');
    const state=await inspectV19Search(DB);
    if(!state.ready)return error(503,'Search index not initialized');
    if([...url.searchParams.keys()].some(k=>!['q','limit','cursor'].includes(k)))return error(400,'Unsupported search parameter');
  }
  if(kind==='artists'||kind==='albums'){
    const progressiveGroups=progressiveGroupsEnabled&&progressiveBrowseEnabled&&fastHomeEnabled&&searchEnabled;
    if(!groupedEnabled&&!progressiveGroups)return error(404,'Grouped catalogue queries are disabled');
    const state=await inspectV19Indexes(DB);
    if(!state.ready)return error(503,'Grouped catalogue indexes are not installed');
    if(!groupedEnabled&&!(await inspectV19Search(DB)).ready)
      return error(503,'Search index not initialized');
  }
  if(kind==='resolve'){
    // A bounded lookup for restoring a short player queue independently of
    // the full catalogue. Query is intentionally read-only and policy-aware.
    const keys=[...url.searchParams.keys()];
    const ids=url.searchParams.getAll('id');
    if(keys.some(key=>key!=='id')||ids.length<1||ids.length>12||
      ids.some(id=>!id||id.length>256)||new Set(ids).size!==ids.length)
      return error(400,'Specify between 1 and 12 distinct track IDs');
    const policy=await readPolicy(DB);
    const found=(await DB.prepare(`SELECT ${trackColumns} FROM tracks WHERE id IN (${ids.map(()=>'?').join(',')})`)
      .bind(...ids).all()).results||[];
    const lookup=new Map(found.map(row=>[row.id,projectTrack(row,policy)]));
    return response({version:1,resource:'resolve',items:ids.map(id=>lookup.get(id)).filter(Boolean)});
  }
  if(url.searchParams.has('offset')||url.searchParams.has('sort')||url.searchParams.has('filter'))
    return error(400,'Unsupported pagination parameter');
  let limit;
  try{limit=v19PageLimit(url.searchParams.get('limit'),kind);}catch(e){return error(400,e.message);}
  let searchQuery='';
  if(kind==='search'){
    searchQuery=url.searchParams.get('q')||'';
    try{v19SearchTerms(searchQuery);}catch(e){return error(400,e.message);}
  }
  const policy=await readPolicy(DB);
  const [rev,policyToken]=await Promise.all([revision(DB),policyFingerprint(policy)]);
  // Bind search cursors to the exact query without exposing search terms.
  const queryHash=kind==='search'?await policyFingerprint({rules:[{kind:'search',key_artist:searchQuery.normalize('NFKC'),key_title:'',hide_search:0}]}):'';
  const cursorRevision=kind==='search'?rev+':'+queryHash:rev;
  let after;
  try{after=decodeV19Cursor(url.searchParams.get('cursor'),{kind,revision:cursorRevision,policy:policyToken});}
  catch(e){return e.message==='CATALOG_CHANGED'?error(409,'Catalogue or delist policy changed; restart pagination',{reset:true}):error(400,'Invalid cursor');}
  if(kind==='bootstrap'&&url.searchParams.has('cursor'))return error(400,'Bootstrap does not accept a cursor');
  if(kind==='bootstrap'){
    const [tracks,playlists]=await Promise.all([
      tracksPage(DB,{limit,after:null,policy}),
      playlistsPage(DB,{limit:8,after:null})
    ]);
    return response({version:1,revision:rev,policy:policyToken,
      tracks:tracks.items,playlists:playlists.items,
      moreTracks:tracks.hasMore,morePlaylists:playlists.hasMore,
      fullCatalogueLoaded:false,searchReady:false});
  }
  const page=kind==='search'?await v19SearchPage(DB,{query:searchQuery,limit,offset:after?.[0]||0,policy}):
    kind==='tracks'?await tracksPage(DB,{limit,after,policy}):
    kind==='playlists'?await playlistsPage(DB,{limit,after}):
    await groupsPage(DB,{kind,limit,after,policy});
  return response({version:1,resource:kind,revision:rev,policy:policyToken,
    items:page.items,limit,hasMore:page.hasMore,
    nextCursor:page.after?encodeV19Cursor({kind,revision:cursorRevision,policy:policyToken,after:page.after}):null});
}
