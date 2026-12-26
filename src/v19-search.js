// WASP v19.1.0: optional indexed local music search. Never invoked by the
// legacy browser; FTS5 schema/backfill are an explicit operator action.
import {hiddenByDelist,markDelisted} from './delists.js';

export const V19_SEARCH_INDEX_NAMES=Object.freeze([
  'v19_track_search','v19_track_search_ai','v19_track_search_ad','v19_track_search_au'
]);
const FTS_READY_KEY='v19_1_0_search_ready';
const MAX_WINDOW=500;

export function v19SearchTerms(raw){
  if(typeof raw!=='string'||raw.length>96)throw new RangeError('Search query must be 2-96 characters');
  const tokens=raw.normalize('NFKC').match(/[\p{L}\p{M}\p{N}]+/gu)||[];
  if(!tokens.length||tokens.length>6||tokens.some(t=>[...t].length<2||[...t].length>32))
    throw new RangeError('Search requires 1-6 words of 2-32 characters');
  // Every FTS operand is quoted and comes from Unicode letters/numbers only.
  // Bound parameter protects the SQL text; the query never interpolates input.
  return tokens.map(t=>'"'+t.replace(/"/g,'')+'"*').join(' AND ');
}

export async function inspectV19Search(DB){
  const rows=(await DB.prepare("SELECT name FROM sqlite_master WHERE name IN (?,?,?,?)")
    .bind(...V19_SEARCH_INDEX_NAMES).all()).results||[];
  const found=new Set(rows.map(r=>r.name));
  const installed=V19_SEARCH_INDEX_NAMES.every(x=>found.has(x));
  if(!installed)return {ready:false,missing:V19_SEARCH_INDEX_NAMES.filter(x=>!found.has(x))};
  const marker=await DB.prepare('SELECT value FROM settings WHERE key=?').bind(FTS_READY_KEY).first();
  return {ready:marker?.value==='1',missing:marker?.value==='1'?[]:['search backfill verification marker']};
}

function project(row,policy){
  let artists;
  try{artists=Array.isArray(row.artists)?row.artists:JSON.parse(row.artists||'null');}catch{}
  if(!Array.isArray(artists)||!artists.length)artists=[row.artist||'Unknown Artist'];
  const track={...row,artists};
  return hiddenByDelist(track,policy)?null:markDelisted(track,policy);
}

export async function v19SearchPage(DB,{query,limit,offset=0,policy}){
  if(!Number.isSafeInteger(limit)||limit<1||limit>50||!Number.isSafeInteger(offset)||offset<0||offset>=MAX_WINDOW)
    throw new RangeError('Invalid search page');
  const ftsQuery=v19SearchTerms(query);
  const size=Math.min(limit+1,MAX_WINDOW-offset);
  // The MATCH operator uses the inverted FTS index, NOT a tracks table scan.
  // bm25 ranks title > artist > album; ID breaks relevance ties.
  const sql=`SELECT t.id,t.title,t.artist,t.artists,t.album,t.track_no,t.duration,t.plays,t.created_at
    FROM v19_track_search JOIN tracks t ON t.rowid=v19_track_search.rowid
    WHERE v19_track_search MATCH ?
    ORDER BY bm25(v19_track_search,10.0,4.0,1.5),t.id DESC
    LIMIT ? OFFSET ?`;
  const rows=(await DB.prepare(sql).bind(ftsQuery,size,offset).all()).results||[];
  const scan=rows.slice(0,limit),hasMore=rows.length>limit&&offset+limit<MAX_WINDOW;
  return {items:scan.map(row=>project(row,policy)).filter(Boolean),hasMore,
    after:hasMore?[offset+limit]:null,scanned:scan.length};
}
