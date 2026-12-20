// Browser-only, reversible artist presentation. Source track tags remain untouched.
export const exactArtistKey=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
export function artistMergeLookup(groups){
  const found=new Map();
  for(const group of groups||[]){
    const master=String(group.master_name||'').trim();if(!master)continue;
    for(const label of [master,group.primary_wasp_name,...(group.wasp_aliases||[])]){
      const key=exactArtistKey(label);if(key)found.set(key,group);
    }
  }
  return found;
}
export function mergedCreditNames(track,artistsOf,lookup){
  const original=artistsOf(track),result=[];
  const add=name=>{if(name&&!result.some(n=>exactArtistKey(n)===exactArtistKey(name)))result.push(name);};
  for(const name of original)add(lookup.get(exactArtistKey(name))?.master_name||name);
  // Collaborations and album-artist credits can be kept as an exact group alias;
  // they add their master page without erasing the co-artist's original credit.
  const albumNames=Array.isArray(track?.album_artists)?track.album_artists:[];
  const joined=[];
  for(const names of [original,albumNames])if(names.length>1){
    for(const separator of [' & ', ', ', '; ', ' / '])joined.push(names.join(separator));
  }
  for(const full of [track?.artist,track?.album_artist,track?.albumArtist,track?.albumartist,
    ...albumNames,...joined]){
    const group=lookup.get(exactArtistKey(full));if(group)add(group.master_name);
  }
  return result;
}
export function groupForArtist(name,lookup){return lookup.get(exactArtistKey(name))||null;}
export function artistAliasesForGroup(group){return [...new Set([group?.primary_wasp_name,...(group?.wasp_aliases||[])].filter(Boolean))];}
