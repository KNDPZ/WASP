// A catalogue-scoped index. Artist pages and badges share one identity map.
// Keep raw tags intact; group display variants without duplicating song counts.
import {artistIdentity,artistKeyForTrack,preferredArtistName,acDcAlbumEvidence} from './artist-name.mjs';
export function buildArtistIndex(catalogue, peerTracks, artistsOf, normalize, options={}) {
  const hasAcDc=options.hasAcDc??catalogue.some(t=>artistsOf(t).some(n=>['ac dc','acdc'].includes(artistIdentity(n))));
  const acdcAlbums=options.acdcAlbums??acDcAlbumEvidence(catalogue,artistsOf);
  const grouped=new Map(),sources=new Map(),coverKeys=new Map(),tracksByNormalized=new Map();
  const keyOf=(name,track)=>artistKeyForTrack(name,track,hasAcDc,acdcAlbums);
  const markSource=(name,track)=>{
    const key=keyOf(name,track);if(!key)return;
    let s=sources.get(key);if(!s){s={local:false,peer:false};sources.set(key,s);}
    const alternatives=Array.isArray(track.alternates)?track.alternates:[];
    const origins=[track.origin||'',...alternatives.map(a=>a.origin||'')];
    if(origins.includes(''))s.local=true;
    if(origins.some(Boolean))s.peer=true;
  };
  for(const track of catalogue){
    const names=[...new Set(artistsOf(track).filter(Boolean))];
    const seen=new Set();
    for(const name of names){
      const key=keyOf(name,track);if(!key||seen.has(key))continue;seen.add(key);
      let item=grouped.get(key);
      if(!item){item={id:name,name,songs:0,created:0,plays:0,tracks:[]};grouped.set(key,item);}
      item.name=preferredArtistName(item.name,name,key);item.id=item.name;
      item.songs++;item.tracks.push(track);
      item.created=Math.max(item.created,Number(track.created_at)||0);
      item.plays+=Number(track.plays)||0;
      markSource(name,track);
      if(track.origin&&!coverKeys.has(key))coverKeys.set(key,track.origin);
      if(!tracksByNormalized.has(key))tracksByNormalized.set(key,[]);
      tracksByNormalized.get(key).push(track);
    }
  }
  for(const track of peerTracks)for(const name of new Set(artistsOf(track).filter(Boolean)))markSource(name,track);
  const byName=new Map(),coverOrigin=new Map(),displayByKey=new Map();
  for(const [key,item] of grouped){
    byName.set(item.name,item);displayByKey.set(key,item.name);
    if(coverKeys.has(key))coverOrigin.set(item.name,coverKeys.get(key));
  }
  const alphabetical=[...byName.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const newest=[...byName.values()].sort((a,b)=>b.created-a.created||a.name.localeCompare(b.name));
  return {byName,sources,coverOrigin,tracksByNormalized,alphabetical,newest,hasAcDc,acdcAlbums,displayByKey,keyOf};
}
