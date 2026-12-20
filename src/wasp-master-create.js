// Add a persistent WASP-owned master without changing songs or requiring PollenForager.
import {aliasKey,normalizePollenGroups} from './pollen-merge.js';

const nameOK=value=>typeof value==='string'&&!!value.trim()&&value.trim().length<=200&&!/[\x00-\x1f\x7f]/.test(value);
export function prepareWaspMaster(current,body,id){
  if(!body||!nameOK(body.name))throw Error('Valid master artist name is required');
  const name=body.name.normalize('NFC').trim();
  const source=body.source_artist===undefined?name:body.source_artist;
  if(!nameOK(source))throw Error('Valid catalogue artist credit is required');
  const sourceArtist=source.normalize('NFC').trim();
  if(!/^wasp_[a-zA-Z0-9_-]{10,80}$/.test(id))throw Error('Invalid new master ID');
  if(current.some(g=>aliasKey(g.master_name)===aliasKey(name)))throw Error('A master with that name already exists');
  const item={master_artist_id:id,master_name:name,primary_wasp_name:sourceArtist,wasp_aliases:[sourceArtist],manual:true};
  const items=normalizePollenGroups([...current,item],{allowCustom:true});
  return {item,items};
}
