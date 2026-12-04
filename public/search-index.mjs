// WASP v18.5: DOM-free search helpers. The index belongs to one catalogue
// revision and is discarded whenever tracks or delist visibility change.
// Keep the original case-insensitive substring matching semantics: no token,
// accent, or fuzzy matching changes are introduced by this optimization.
export function createCatalogueSearchIndex(tracks,{artistsOf,artistLine,albumName,artistKey,canonicalArtistLine}) {
  const searchableText=new WeakMap();
  const visibleArtistKeys=new Set();
  const makeText=t=>`${t.title} ${artistLine(t)} ${albumName(t)} ${canonicalArtistLine?.(t)||""}`.toLowerCase();
  for(const t of tracks){
    searchableText.set(t,makeText(t));
    if(!t.delist_hidden){
      for(const artist of artistsOf(t))visibleArtistKeys.add(artistKey(artist,t));
    }
  }
  // Stable sorting matches Array.sort's original behavior for equal dates.
  const recentTracks=[...tracks].sort((a,b)=>b.created_at-a.created_at);
  function matchesTrack(t,needle){
    if(!needle)return true; // keep pre-v18.5 behavior for delisted-but-visible cards
    if(t.delist_hidden)return false;
    let text=searchableText.get(t);
    if(text===undefined){ // reaction and playlist tracks outside the main catalogue
      text=makeText(t);
      searchableText.set(t,text);
    }
    return text.includes(needle);
  }
  function recentMatches(needle,limit){
    const result=[];
    for(const track of recentTracks){
      if(matchesTrack(track,needle)){
        result.push(track);
        if(result.length>=limit)break;
      }
    }
    return result;
  }
  return {matchesTrack,visibleArtistKeys,recentTracks,recentMatches};
}

// Select top 5 fresh + 5 popular in O(N * 5) instead of sorting every album,
// artist, song and playlist twice for each search. Stable ordering on ties
// preserves the original Array.sort/take behavior. 'shuffle' stays injected
// so the home page retains its existing randomized mix and layout.
export function selectMixedItems(items,newer,hotter,shuffle){
  const used=new Set();
  const top=(rank,count)=>{
    // Hold score next to each shortlisted candidate so each item's ranking
    // expression runs once, even in a catalogue with thousands of entries.
    const selected=[];
    for(const item of items){
      if(used.has(item.id))continue;
      const score=Number(rank(item))||0;
      let insertion=0;
      while(insertion<selected.length && score<=selected[insertion].score)insertion++;
      if(insertion<count){
        selected.splice(insertion,0,{item,score});
        if(selected.length>count)selected.pop();
      }
    }
    const result=selected.map(entry=>entry.item);
    for(const item of result)used.add(item.id);
    return result;
  };
  const fresh=top(newer,5);
  const hot=top(hotter,5);
  const rest=shuffle(items.filter(item=>!used.has(item.id)));
  const others=[];
  for(const item of rest){
    if(used.has(item.id))continue;
    used.add(item.id);others.push(item);
    if(others.length===10)break;
  }
  return shuffle([...fresh,...hot,...others]);
}
