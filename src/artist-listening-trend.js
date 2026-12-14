// WASP v18.9.4a — per-artist, 12-month confirmed listening trend.
// Read-only, scope is the existing deduplicated HIVE telemetry ledger.
const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAY = 86_400_000;
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}
});

export function artistTrendPeriod(at = Date.now()) {
  const date = new Date(at);
  const first = Date.UTC(date.getUTCFullYear(),date.getUTCMonth()-11,1);
  const next = Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1);
  const months = Array.from({length:12},(_,i)=>{
    const d = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()-11+i,1));
    const key = d.toISOString().slice(0,7);
    return {key,label:MONTH_NAMES[d.getUTCMonth()],year:d.getUTCFullYear()};
  });
  return {first,next,months,today:Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())};
}

export function assembleArtistTrend(artist,rows,at = Date.now()) {
  const {first,next,months,today} = artistTrendPeriod(at);
  const playMap = new Map();
  for (const row of rows ?? []) {
    const date = String(row.day || '');
    const plays = Math.max(0, Math.trunc(Number(row.plays)||0));
    if(/^\d{4}-\d{2}-\d{2}$/.test(date))playMap.set(date,plays);
  }
  const days = [];
  for(let ts=first;ts<=today&&ts<next;ts+=DAY){
    const date = new Date(ts).toISOString().slice(0,10);
    days.push({date,plays:playMap.get(date)||0});
  }
  return {ok:true,artist,scope:'hive',period:'12-calendar-months',timezone:'UTC',months,days,
    totalPlays:days.reduce((sum,x)=>sum+x.plays,0),generatedAt:at,
    coverage:'Confirmed WASP HIVE plays retained since telemetry collection started; not external Last.fm listener counts.'};
}

export async function artistListeningTrend(env,url,{now=Date.now()}={}) {
  const artist=String(url.searchParams.get('artist')||'').trim();
  if(!artist||artist.length>160||/[\x00-\x1f]/.test(artist))return json({error:'Invalid artist name'},400);
  const {first,next}=artistTrendPeriod(now);
  const key='artist-trend-v1894a:'+artist.toLocaleLowerCase('en-US')+':'+first;
  const db=env.DB;
  try{
    const cached=await db.prepare('SELECT body FROM telemetry_summary_cache WHERE key=? AND expires_at>?').bind(key,now).first();
    if(cached?.body) return json(JSON.parse(cached.body));
  }catch{/* Continue without cache; reads must still work on older databases. */}
  try{
    // Limited to the last 12 calendar months; groups in SQLite before reading results.
    // Existing deduplicated telemetry_events has an index on played_at.
    const query=`SELECT strftime('%Y-%m-%d', played_at/1000, 'unixepoch') AS day,
      COUNT(*) AS plays FROM telemetry_events
      WHERE played_at>=? AND played_at<? AND artist=? COLLATE NOCASE
      GROUP BY day ORDER BY day`;
    const response=await db.prepare(query).bind(first,Math.min(next,now+1),artist).all();
    const model=assembleArtistTrend(artist,response.results||[],now);
    try{
      await db.prepare(`INSERT INTO telemetry_summary_cache(key,body,expires_at) VALUES(?,?,?)
        ON CONFLICT(key) DO UPDATE SET body=excluded.body,expires_at=excluded.expires_at`)
        .bind(key,JSON.stringify(model),now+60*60_000).run();
    }catch{/* Cache writes must not break the artist page. */}
    return json(model);
  }catch(error){
    console.warn('Artist listening trend unavailable:',String(error?.message||error).slice(0,160));
    return json({error:'Listening trend temporarily unavailable'},503);
  }
}
