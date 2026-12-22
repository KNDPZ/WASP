// WASP v18.10.2 — account-scoped, consent-first social listening snapshots.
// No historic anonymous/HIVE events are attributed to an individual account.
const seen = new WeakSet();
const DAY = 86_400_000;
const WINDOW_DAYS = 30;
const RETENTION_DAYS = 90;
export const TELEMETRY_KEYS = Object.freeze(['top_artists','top_albums','top_tracks','recent_tracks','top_genres','listening_clock','hearted','starred']);
export const DEFAULT_TELEMETRY_SECTIONS = Object.freeze({
  top_artists:true,top_albums:true,top_tracks:true,recent_tracks:true,
  top_genres:true,listening_clock:true,hearted:false,starred:false
});
export function telemetrySections(value) {
  const input=value && typeof value==='object' && !Array.isArray(value) ? value : {};
  return Object.fromEntries(TELEMETRY_KEYS.map(key=>[key,typeof input[key]==='boolean'?input[key]:DEFAULT_TELEMETRY_SECTIONS[key]]));
}
export function parseSections(value){
  try{return telemetrySections(typeof value==='string'?JSON.parse(value):value);}catch{return telemetrySections({});}
}
export async function ensureUserListenSchema(DB){
  if(seen.has(DB))return;
  await DB.prepare(`CREATE TABLE IF NOT EXISTS user_listen_events (
    event_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, played_at INTEGER NOT NULL,
    track_id TEXT NOT NULL DEFAULT '', origin TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL DEFAULT '', artist TEXT NOT NULL DEFAULT '',
    album TEXT NOT NULL DEFAULT '', cover_url TEXT NOT NULL DEFAULT '',
    tz_offset INTEGER NOT NULL DEFAULT 0
  )`).run();
  await DB.prepare('CREATE INDEX IF NOT EXISTS idx_user_listen_user_time ON user_listen_events(user_id,played_at DESC)').run();
  seen.add(DB);
}
const clampText=(x,n=220)=>String(x??'').slice(0,n);
export async function recordUserListen(DB,{event_id,user_id,track_id='',origin='',title='',artist='',album='',cover_url='',tz_offset=0,played_at=Date.now()}){
  if(!/^[0-9a-f-]{36}$/i.test(String(event_id)) || !/^[0-9a-f-]{36}$/i.test(String(user_id)))return;
  await ensureUserListenSchema(DB);
  const offset=Math.max(-840,Math.min(840,Math.trunc(Number(tz_offset)||0)));
  await DB.prepare(`INSERT OR IGNORE INTO user_listen_events
    (event_id,user_id,played_at,track_id,origin,title,artist,album,cover_url,tz_offset)
    VALUES(?,?,?,?,?,?,?,?,?,?)`)
    .bind(event_id,user_id,played_at,clampText(track_id,180),clampText(origin,300),
      clampText(title),clampText(artist),clampText(album),clampText(cover_url,500),offset).run();
  // Bound personal event storage. No deletes affect the global HIVE ledger.
  if(Math.random()<0.03)await DB.prepare('DELETE FROM user_listen_events WHERE played_at<?').bind(Date.now()-RETENTION_DAYS*DAY).run();
}
const rows=async (db,sql,...params)=>((await db.prepare(sql).bind(...params).all()).results||[]);
const number=x=>Number(x)||0;
function photo(row,kind){
  if(kind==='artist')return '/art/artist?name='+encodeURIComponent(row.name);
  if(kind==='album')return '/art/album?artist='+encodeURIComponent(row.artist)+'&album='+encodeURIComponent(row.name);
  const custom=String(row.cover_url||'');
  if(/^https?:\/\//i.test(custom) || custom.startsWith('/art/'))return custom;
  if(!row.origin && row.track_id)return '/art/track?id='+encodeURIComponent(row.track_id);
  return null;
}
export async function userListeningSnapshot(DB,userId,sections,now=Date.now()){
  const enabled=telemetrySections(sections);
  const fields=TELEMETRY_KEYS.filter(k=>enabled[k]);
  if(!fields.length)return {};
  await ensureUserListenSchema(DB);
  const since=now-WINDOW_DAYS*DAY;
  const result={period_days:WINDOW_DAYS,source:'Confirmed plays while signed in on this WASP server'};
  const key=()=>[userId,since];
  if(fields.some(x=>['top_artists','top_albums','top_tracks','recent_tracks','top_genres','listening_clock'].includes(x))){
    const total=await DB.prepare('SELECT COUNT(*) AS total FROM user_listen_events WHERE user_id=? AND played_at>=?').bind(...key()).first();
    result.listens=number(total?.total);
  }
  if(enabled.top_artists){
    const data=await rows(DB,`SELECT artist AS name,COUNT(*) AS plays FROM user_listen_events
      WHERE user_id=? AND played_at>=? AND artist<>'' GROUP BY lower(artist)
      ORDER BY plays DESC,name LIMIT 13`,...key());
    result.top_artists=data.map(x=>({...x,plays:number(x.plays),cover_url:photo(x,'artist')}));
  }
  if(enabled.top_albums){
    const data=await rows(DB,`SELECT album AS name,artist,COUNT(*) AS plays FROM user_listen_events
      WHERE user_id=? AND played_at>=? AND album<>'' GROUP BY lower(album),lower(artist)
      ORDER BY plays DESC,name LIMIT 13`,...key());
    result.top_albums=data.map(x=>({...x,plays:number(x.plays),cover_url:photo(x,'album')}));
  }
  if(enabled.top_tracks){
    const data=await rows(DB,`SELECT title,artist,album,MIN(track_id) AS track_id,
      MIN(origin) AS origin,MIN(cover_url) AS cover_url,COUNT(*) AS plays FROM user_listen_events
      WHERE user_id=? AND played_at>=? AND title<>'' GROUP BY lower(title),lower(artist)
      ORDER BY plays DESC,title LIMIT 20`,...key());
    result.top_tracks=data.map(x=>({...x,plays:number(x.plays),cover_url:photo(x,'track')}));
  }
  if(enabled.recent_tracks){
    const data=await rows(DB,`SELECT title,artist,album,track_id,origin,cover_url,played_at
      FROM user_listen_events WHERE user_id=? AND played_at>=? ORDER BY played_at DESC LIMIT 20`,...key());
    result.recent_tracks=data.map(x=>({...x,cover_url:photo(x,'track')}));
  }
  if(enabled.top_genres){
    // Use existing verified per-track metadata; never infer genres from a title.
    let data=[];
    try{data=await rows(DB,`SELECT tm.genre AS name,COUNT(*) AS plays
      FROM user_listen_events e JOIN telemetry_track_metadata tm ON tm.track_id=e.track_id
      WHERE e.user_id=? AND e.played_at>=? AND e.origin='' AND trim(tm.genre)<>''
      GROUP BY lower(trim(tm.genre)) ORDER BY plays DESC,name LIMIT 200`,...key());}
    catch(error){if(!/no such table/i.test(String(error?.message)))throw error;}
    const genreCounts=new Map();
    for(const item of data){
      const tags=new Set(String(item.name||'').split(/[,;|]/).map(tag=>tag.trim().toLowerCase()).filter(Boolean));
      for(const tag of tags)genreCounts.set(tag,(genreCounts.get(tag)||0)+number(item.plays));
    }
    result.top_genres=[...genreCounts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,5)
      .map(([name,plays])=>({name,plays}));
  }
  if(enabled.listening_clock){
    const data=await rows(DB,`SELECT CAST(strftime('%H',played_at/1000-tz_offset*60,'unixepoch') AS INTEGER) AS hour,
      COUNT(*) AS plays FROM user_listen_events WHERE user_id=? AND played_at>=?
      GROUP BY hour ORDER BY hour`,...key());
    const hours=Array.from({length:24},()=>0);
    for(const x of data)if(x.hour>=0&&x.hour<24)hours[x.hour]=number(x.plays);
    result.listening_clock=hours;
  }
  if(enabled.hearted){
    const data=await rows(DB,`SELECT r.track_id,COALESCE(t.title,p.title,'') AS title,
      COALESCE(t.artist,p.artist,'') AS artist,COALESCE(t.album,p.album,'') AS album,
      COALESCE(p.cover_url,'') AS cover_url,CASE WHEN t.id IS NULL THEN 'peer' ELSE '' END AS origin
      FROM user_song_reactions r LEFT JOIN tracks t ON t.id=r.track_id
      LEFT JOIN peer_reaction_tracks p ON p.id=r.track_id
      WHERE r.user_id=? AND r.kind='heart' AND (t.id IS NOT NULL OR p.id IS NOT NULL)
      ORDER BY r.track_id LIMIT 10`,userId);
    result.hearted=data.map(x=>({...x,cover_url:photo(x,'track')}));
  }
  if(enabled.starred){
    let data=[];
    try{data=await rows(DB,`SELECT s.target_type AS type,s.target_key AS key,s.stars,
      COALESCE(t.title,p.title,sp.name,up.name,'') AS title,COALESCE(t.artist,p.artist,'') AS artist,
      COALESCE(p.cover_url,'') AS cover_url,CASE WHEN t.id IS NULL THEN 'peer' ELSE '' END AS origin,
      s.updated_at FROM star_votes s LEFT JOIN tracks t ON s.target_type='track' AND t.id=s.target_key
      LEFT JOIN peer_reaction_tracks p ON s.target_type='track' AND p.id=s.target_key
      LEFT JOIN playlists sp ON s.target_type='playlist' AND sp.id=s.target_key
      LEFT JOIN user_playlists up ON s.target_type='playlist' AND up.id=s.target_key
      WHERE s.voter=? AND s.stars>0 AND (s.target_type<>'playlist'
      OR sp.id IS NOT NULL OR (up.id IS NOT NULL AND up.is_public=1))
      ORDER BY s.updated_at DESC LIMIT 10`,'account:'+userId);}
    catch(error){if(!/no such table/i.test(String(error?.message)))throw error;}
    result.starred=data.map(x=>({...x,title:x.title||x.key,cover_url:photo({...x,track_id:x.key},'track')}));
  }
  return result;
}
