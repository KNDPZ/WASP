// WASP v18.9.0 — bounded HIVE metadata loading. No audio or UI dependencies.
export async function fetchJsonBounded(url,ms=5000,fetchImpl=fetch){
  const ctrl=new AbortController();
  const timeout=setTimeout(()=>ctrl.abort(),Math.max(200,ms));
  try{
    const response=await fetchImpl(url,{signal:ctrl.signal,cache:'no-store'});
    if(!response.ok)return null;
    return await response.json();
  }catch{return null;}
  finally{clearTimeout(timeout);}
}
export function cachedPeerTracks(peers,snapshots){
  const tracks=[];
  for(const peer of peers){
    if(!peer?.url)continue;
    const origin=String(peer.url).replace(/\/$/,'');
    const saved=snapshots.get(origin);
    if(!saved?.synced_at||!Array.isArray(saved.tracks))continue;
    for(const item of saved.tracks){
      if(!item?.id)continue;
      tracks.push({...item,id:origin+'|'+item.id,remote_id:item.id,origin,peer_name:peer.name||peer.url,peer_offline:true,cached_peer:true});
    }
  }
  return tracks;
}
