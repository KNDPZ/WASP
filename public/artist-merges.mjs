// Read-only artist display projection. Original recording credits remain unchanged.
export const exactArtistKey=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
export function artistMergeLookup(groups){
  const found=new Map();
  for(const group of groups||[]){
    const master=String(group.master_name||'').trim();if(!master)continue;
    for(const label of [master,group.primary_wasp_name,...(group.wasp_aliases||[])]){
      const key=exactArtistKey(label);if(!key)continue;
      const owners=found.get(key)||[];
      if(!owners.some(row=>row.master_artist_id===group.master_artist_id))owners.push(group);
      found.set(key,owners);
    }
  }
  return found;
}
export function groupsForArtist(name,lookup){return lookup.get(exactArtistKey(name))||[];}
export function groupForArtist(name,lookup){
  const groups=groupsForArtist(name,lookup);
  // The master's own name wins over aliases shared by collaboration tracks.
  return groups.find(g=>exactArtistKey(g.master_name)===exactArtistKey(name))||groups[0]||null;
}
export function mergedCreditNames(track,artistsOf,lookup){
  const original=artistsOf(track),result=[];
  const add=name=>{if(name&&!result.some(n=>exactArtistKey(n)===exactArtistKey(name)))result.push(name);};
  for(const name of original){
    const owners=groupsForArtist(name,lookup);
    if(owners.length)for(const owner of owners)add(owner.master_name);
    else add(name);
  }
  const albumNames=Array.isArray(track?.album_artists)?track.album_artists:[];
  const joined=[];
  for(const names of [original,albumNames])if(names.length>1){
    for(const separator of [' & ', ', ', '; ', ' / '])joined.push(names.join(separator));
  }
  for(const full of [track?.artist,track?.album_artist,track?.albumArtist,track?.albumartist,...albumNames,...joined]){
    for(const group of groupsForArtist(full,lookup))add(group.master_name);
  }
  return result;
}
export function artistAliasesForGroup(group){return [...new Set([group?.primary_wasp_name,...(group?.wasp_aliases||[])].filter(Boolean))];}
