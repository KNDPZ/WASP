// Same-origin collection reads. Do not cache owner or queue requests across sessions.
export async function readCollection(params,timeout=8000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{
  const res=await fetch('/api/v19/collection?'+params,{signal:controller.signal,credentials:'same-origin',cache:'no-store'});
  if(!res.ok)throw Error(res.status===409?'Collection changed. Reload the list.':'Collection unavailable ('+res.status+').');
  const data=await res.json();
  if(!Array.isArray(data.items)||!data.token)throw Error('Invalid collection response.');
  return data;
 }finally{clearTimeout(timer);}
}
export async function collectionPage(scope,id,offset,token,read=readCollection,term=""){
 const params=new URLSearchParams({scope});
 if(term)params.set('q',term);
 if(id)params.set('id',id);
 if(offset){params.set('offset',offset);params.set('token',token);}
 const page=await read(params),limit=id?50:10;
 if(!page.token||(token&&page.token!==token)||page.items.length>limit||
    typeof page.hasMore!=='boolean'||(page.hasMore&&page.next!==offset+limit)||
    (id&&(page.playlist?.id!==id||!Number.isInteger(page.unavailable)||page.unavailable<0||
       page.items.length+page.unavailable!==Math.min(limit,Math.max(0,page.playlist.track_count-offset)))))
   throw Error('Playlist changed. Reload the list.');
 return page;
}
export async function collectPlaylist(scope,id,active,progress,read=readCollection,onPage=null){
 let offset=0,token='',unavailable=0,playlist;
 const items=[];
 do{
  if(!active())throw Error('Cancelled');
  const page=await collectionPage(scope,id,offset,token,read);
  if(!active())throw Error('Cancelled');
  token=page.token;playlist=page.playlist;
  if(playlist.track_count>50000)throw Error('Use the full library for playlists over 50,000 songs.');
  if(!Number.isSafeInteger(playlist.track_count)||playlist.track_count<0||
     page.hasMore!==(playlist.track_count>offset+50))throw Error('Inconsistent playlist page.');
  if(onPage)await onPage(page,offset);
  if(!active())throw Error('Cancelled');
  items.push(...page.items);unavailable+=page.unavailable;
  progress(items.length+unavailable,playlist.track_count);
  offset=page.hasMore?page.next:null;
 }while(offset!==null);
 if(items.length+unavailable!==playlist.track_count)throw Error('Incomplete playlist.');
 return {items,playlist,unavailable,token};
}
export async function resolveSavedQueue(ids,read=readCollection,active=()=>true){
 const items=[],deadline=Date.now()+20000;
 let token='';
 for(let i=0;i<ids.length;){
  const params=new URLSearchParams({scope:'resolve'});
  const start=i;
  while(i<ids.length&&i-start<50){
   if(i>start&&params.toString().length+encodeURIComponent(ids[i]).length>6000)break;
   params.append('ref',ids[i++]);
  }
  const time=deadline-Date.now();
  if(!active()||time<=0)throw Error('Queue restore cancelled');
  const page=await read(params,Math.min(8000,time));
  if(!active()||!page.token||(token&&page.token!==token)||page.items.length!==i-start||
    page.items.some((t,n)=>!t||t.id!==ids[start+n]||typeof t.title!=='string'||t.delisted))
    throw Error('Restored queue changed');
  token=page.token;
  items.push(...page.items);
 }
 return {items};
}
