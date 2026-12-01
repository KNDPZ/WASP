// Public Deezer playlist metadata only. No ARL, OAuth, account credentials or audio downloads.
// All requests go to a fixed host/path, never a user-controlled URL (SSRF guard).
const ROOT = 'https://api.deezer.com';
const UA = {accept:'application/json','user-agent':'WASP/18.4.0i public-playlist-metadata'};
const trim = (v,n=200) => String(v??'').trim().slice(0,n);
const safeArt = v => typeof v==='string' && /^https:\/\/([\w-]+\.)*dzcdn\.net\//i.test(v) ? v : null;
const validId = id => /^\d{1,15}$/.test(String(id||''));
export function deezerPlaylistId(input){
  try {
    const u = new URL(String(input||'').trim());
    if(u.protocol!=='https:' || !['www.deezer.com','deezer.com','open.deezer.com'].includes(u.hostname))return null;
    const m = u.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?playlist\/(\d{1,15})\/?$/i);
    return m?m[1]:null;
  }catch{return null;}
}
const validated = (p,field) => {
  if(!p || typeof p !== 'object' || p.error)throw Error('Deezer '+field+' is unavailable or private.');
  return p;
};
async function read(endpoint, fetcher){
  const res = await fetcher(ROOT+endpoint,{headers:UA,signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw Error('Deezer request failed (HTTP '+res.status+').');
  return validated(await res.json(), 'playlist');
}
export async function deezerSearchPlaylists(q,{fetcher=fetch}={}){
  q=trim(q,80);
  if(q.length<2)return [];
  const data=await read('/search/playlist?'+new URLSearchParams({q,limit:'12'}),fetcher);
  return (Array.isArray(data.data)?data.data:[]).filter(p=>validId(p?.id) && p.public!==false && p.public!==0 && p.public!=='0').map(p=>({
    id:String(p.id), title:trim(p.title,120),
    sub:[trim(p.user?.name||p.user?.nickname||'',100),Number.isSafeInteger(Number(p.nb_tracks))?Number(p.nb_tracks)+' songs':null].filter(Boolean).join(' · '),
    image:safeArt(p.picture_medium||p.cover_medium),url:'https://www.deezer.com/playlist/'+p.id,
    provider:'deezer'
  }));
}
export async function deezerPlaylist(input,{fetcher=fetch,maxTracks=1500}={}){
  const id=deezerPlaylistId(input);
  if(!id)return {error:'Paste a public Deezer playlist URL, like https://www.deezer.com/playlist/123456789.'};
  const p=await read('/playlist/'+id,fetcher);
  if(p.public===false || p.public===0 || p.public==='0')return {error:'This Deezer playlist is private. Only public playlists can be imported.'};
  if(!p.title)return {error:'Deezer did not return this playlist.'};
  const rows=Array.isArray(p.tracks?.data)?[...p.tracks.data]:[];
  const candidates=[p.nb_tracks,p.tracks?.total].filter(x=>x!==null&&x!==undefined).map(Number).filter(x=>Number.isSafeInteger(x)&&x>=0&&x<=100000);
  const total=candidates.length?Math.max(...candidates,rows.length):null;
  const limit=Math.min(1500,Math.max(1,Number(maxTracks)||1500));
  // Use only constructed endpoint paths. Never follow third-party `next` URLs.
  let index=rows.length,pages=0,failed=false;
  while(index<limit && (total===null ? !!p.tracks?.next : index<total) && pages++<30){
    let page;
    try{ page=await read('/playlist/'+id+'/tracks?'+new URLSearchParams({index:String(index),limit:String(Math.min(100,limit-index))}),fetcher); }
    catch{ failed=true;break; }
    const batch=Array.isArray(page.data)?page.data:[];
    if(!batch.length){failed=total!==null && index<total;break;}
    rows.push(...batch.slice(0,limit-index));index=rows.length;
    if(total===null && !page.next)break;
    if(batch.length===0)break;
  }
  const tracks=rows.slice(0,limit).map(r=>({t:trim(r?.title,200),a:trim(r?.artist?.name||r?.contributors?.[0]?.name,200)})).filter(x=>x.t);
  if(!tracks.length)return {error:'Deezer returned no available songs for this public playlist. No empty request or import was created.'};
  const sourceTotal=total===null?null:total;
  const verified=sourceTotal!==null && tracks.length===sourceTotal && !failed;
  const partial=failed || sourceTotal===null || tracks.length<sourceTotal;
  return {
    kind:'playlist',title:trim(p.title,120),artist:'',album:'',image:safeArt(p.picture_medium||p.picture_big||p.cover_medium),
    url:'https://www.deezer.com/playlist/'+id,dedupe:'playlist|deezer|'+id,provider:'deezer',
    meta:{tracks,total:tracks.length,source_total:sourceTotal,source_status:verified?'verified':partial?'incomplete':'unverified',partial}
  };
}
