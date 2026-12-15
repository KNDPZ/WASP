/** WASP v18.9.5b - deterministic, non-mutating sort of the entire artists index. */
const compareNames = new Intl.Collator(undefined, {sensitivity:'base', numeric:true});
const nameOrder = (a,b) => {
  const left=String(a?.name??'');
  const right=String(b?.name??'');
  return compareNames.compare(left,right) || (left<right?-1:left>right?1:0);
};
const countOf = entry => {
  const count=Number(entry?.songs);
  return Number.isFinite(count) && count>=0 ? count : 0;
};
/**
 * Name: A-Z by default, Z-A reversed.
 * Songs: most-first by default; fewest-first reversed.
 * Equal song counts always tie-break by name in the SAME direction as the mode.
 */
export function sortArtistEntries(entries,{mode='name',reverse=false}={}){
  const dir=reverse?-1:1;
  return [...entries].sort((a,b)=>{
    const nameDifference=nameOrder(a,b)*dir;
    if(mode==='songs'){
      const countDifference=(countOf(b)-countOf(a))*dir;
      return countDifference||nameDifference;
    }
    return nameDifference;
  });
}
