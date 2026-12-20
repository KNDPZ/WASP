// PollenForager v0.1.9 -> WASP admin-reviewed, reversible DISPLAY grouping.
// No MP3, playlist, reaction, delist or D1 music-track records are rewritten.
export const aliasKey = value => String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
const goodName = value => typeof value==='string' && !!value.trim() && value.trim().length<=200 && !/[\x00-\x1f\x7f]/.test(value);
const goodId = value => typeof value==='string' && /^[a-zA-Z0-9_-]{1,90}$/.test(value);
export const isJoinedCredit = name => /(?:\s(?:&|and|x|feat\.?|ft\.?|featuring|with)\s|\s[+×]\s|\s\/\s)/i.test(String(name||''));
export function normalizePollenGroups(items,{allowCustom=false}={}){
  if(!Array.isArray(items)||items.length>120)throw Error('Too many master artist profiles');
  const reserved=new Map(),masters=new Set(),result=[];
  for(const row of items){
    if(!row||!goodId(row.master_artist_id)||!goodName(row.master_name))throw Error('Invalid master artist profile');
    if(masters.has(row.master_artist_id))throw Error('Duplicate master artist ID');
    masters.add(row.master_artist_id);
    const seen=new Set(),aliases=[];
    const names=[row.primary_wasp_name,...(Array.isArray(row.wasp_aliases)?row.wasp_aliases:[])];
    if(names.length>70)throw Error('Too many aliases on one artist');
    for(const name of names){
      if(!goodName(name))continue;
      const key=aliasKey(name);if(!key||seen.has(key))continue;
      const current=reserved.get(key);
      if(current&&current!==row.master_artist_id&&!isJoinedCredit(name))throw Error('Artist alias belongs to multiple master profiles: '+name);
      reserved.set(key,row.master_artist_id);seen.add(key);aliases.push(name.trim());
    }
    // Reserve the master display name so the page itself cannot be claimed by another master.
    const masterKey=aliasKey(row.master_name);
    if(reserved.has(masterKey)&&reserved.get(masterKey)!==row.master_artist_id)throw Error('Master name conflicts with an existing artist alias');
    reserved.set(masterKey,row.master_artist_id);
    if(!aliases.length)throw Error('Choose at least one exact WASP artist credit for '+row.master_name);
    const group={master_artist_id:row.master_artist_id,master_name:row.master_name.trim(),
      primary_wasp_name:goodName(row.primary_wasp_name)?row.primary_wasp_name.trim():aliases[0],wasp_aliases:aliases};
    if(row.manual===true&&allowCustom)group.manual=true;
    result.push(group);
  }
  return result;
}
export function selectApprovedPollenGroups(proposed,published){
  const verified=new Map(normalizePollenGroups(published).map(g=>[g.master_artist_id,g]));
  const input=normalizePollenGroups(proposed,{allowCustom:true});
  for(const g of input){
    if(g.manual===true&&g.master_artist_id.startsWith('wasp_'))continue;
    const source=verified.get(g.master_artist_id);
    if(!source)throw Error('Selected master profile is no longer published by PollenForager');
    // WASP may include explicit manual collaboration credits, but may not rewrite
    // the PollenForager-approved master identity or remove its original names.
    if(aliasKey(source.master_name)!==aliasKey(g.master_name))throw Error('Master name changed upstream; refresh and review');
    if(!source.wasp_aliases.every(a=>g.wasp_aliases.some(b=>aliasKey(a)===aliasKey(b))))
      throw Error('Original PollenForager aliases must be retained');
  }
  return input;
}
export const findMasterGroup=(groups,name)=>groups.find(g=>aliasKey(g.master_name)===aliasKey(name)||g.wasp_aliases.some(a=>aliasKey(a)===aliasKey(name)))||null;
