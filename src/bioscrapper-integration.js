// Optional BioScrapper v0.1.8a read-only adapter. No API key is sent to browsers.
// Audio, tracks, playlists, telemetry and scanning never depend on this adapter.
export const artistNameKey = value => String(value||'').normalize('NFKC').trim().toLocaleLowerCase('en');
export function validBioBase(value){
  if(!value)return '';
  const u=new URL(String(value).trim());
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname!=='/' && u.pathname!=='')throw Error('BioScrapper URL must be a server origin without path, username or query');
  if(u.protocol==='http:'&&!(u.hostname==='localhost'||u.hostname==='127.0.0.1'||u.hostname.endsWith('.local')||/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)))throw Error('Use HTTPS for internet-accessible BioScrapper servers');
  return u.origin;
}
export async function bioRequest(base,key,path,{method='GET',body,timeout=5000}={}){
  const endpoint=new URL(path,base+'/');
  if(endpoint.origin!==base||!endpoint.pathname.startsWith('/api/v1/'))throw Error('Invalid BioScrapper API path');
  const response=await fetch(endpoint,{method,headers:{'x-api-key':key,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(timeout),redirect:'manual',cache:'no-store'});
  if(!response.ok)throw Error('BioScrapper API returned '+response.status);
  const raw=await response.text();if(raw.length>550000)throw Error('BioScrapper response exceeds size limit');
  return JSON.parse(raw);
}
const safeId=id=>/^[a-zA-Z0-9_-]{1,90}$/.test(String(id||''));
const allowedSections=['biography','popular_tracks','tags','similar_artists'];
export function asBioSections(document){
  const src=document?.sections||{},out={};
  for(const name of allowedSections){const part=src[name];if(!part||typeof part!=='object')continue;
    out[name]={data:part.data,source_url:typeof part.source_url==='string'?part.source_url.slice(0,900):'',fetched_at:part.fetched_at||null};}
  return out;
}
export function rankedHIVETracks(ts,top){
  const normalize=t=>String(t||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\([^)]*(live|remaster|version)[^)]*\)/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  if(!Array.isArray(top)||!top.length)return [];
  const seen=new Set(),ranked=[];
  for(const item of top){const title=normalize(item?.name);if(!title)continue;
    // Never list a Last.fm recording WASP cannot play. Names alone are
    // insufficient to assign an *ambiguous artist identity*; callers must
    // provide tracks already confirmed for that selected identity.
    const match=ts.find(t=>!seen.has(t.id)&&normalize(t.title)===title);
    if(match){seen.add(match.id);ranked.push(match);}}
  return ranked;
}

// Only merge saved PollenForager records for explicitly admin-approved aliases.
// Never attempt a Last.fm scrape from a viewer request. A shared or ambiguous
// provider name is excluded instead of attaching an unrelated artist's photos.
export async function linkedArtistGallery({base,key,aliases=[],primary=[],request=bioRequest,maxPhotos=150}){
  const result=[],seen=new Set(),artistIds=new Set();
  const add=(item)=>{
    const hash=String(item.source_url||item.photo_id||item.url||'');
    if(!hash||seen.has(hash)||result.length>=maxPhotos)return;
    seen.add(hash);result.push(item);
  };
  for(const item of primary||[]){if(item.artist_id)artistIds.add(item.artist_id);add(item);}
  const names=[...new Set((aliases||[]).filter(x=>typeof x==='string'&&x.trim()&&x.length<=200).map(x=>x.trim()))].slice(0,12);
  const sections=await Promise.all(names.map(async name=>{
    try{
      const list=await request(base,key,'/api/v1/artists?query='+encodeURIComponent(name)+'&limit=30');
      // The manually approved alias must exactly identify ONE saved Pollen artist.
      const exact=(list.items||[]).filter(x=>safeId(x.id)&&[x.name,x.wasp_name].some(n=>artistNameKey(n)===artistNameKey(name)));
      if(exact.length!==1)return [];
      const id=exact[0].id;
      if(artistIds.has(id))return [];
      const gallery=await request(base,key,'/api/v1/artists/'+encodeURIComponent(id)+'/gallery');
      return (gallery.items||[]).filter(x=>safeId(x.id)).slice(0,50).map((item,index)=>({
        artist_id:id,photo_id:item.id,source_url:item.source_url||'',index,
        url:'/api/bioscrapper/photo?artist_id='+encodeURIComponent(id)+'&index='+index}));
    }catch{return [];}
  }));
  for(const group of sections)for(const image of group)add(image);
  return result;
}
export async function readBioSnapshot({base,key,name,identityId='',masterArtistId='',mergeAliases=[],request=bioRequest}){
  if(masterArtistId){
    if(!safeId(masterArtistId)||!base||!key)return {status:'missing'};
    const artist=await request(base,key,'/api/v1/artists/'+encodeURIComponent(masterArtistId));
    const data=await request(base,key,'/api/v1/artists/'+encodeURIComponent(masterArtistId)+'/information?enqueue=false');
    let gallery=[];
    try{const g=await request(base,key,'/api/v1/artists/'+encodeURIComponent(masterArtistId)+'/gallery');
      gallery=(g.items||[]).filter(x=>safeId(x.id)).slice(0,50).map((item,index)=>({
        url:'/api/bioscrapper/photo?artist_id='+encodeURIComponent(masterArtistId)+'&index='+index,
        source_url:item.source_url||'',artist_id:masterArtistId,photo_id:item.id,index}));}catch{}
    if(mergeAliases.length)gallery=await linkedArtistGallery({base,key,aliases:mergeAliases,primary:gallery,request});
    return {status:'ok',merged:true,artist_id:masterArtistId,master_name:artist.display_name||artist.name||name,
      identities:[],sections:asBioSections(data),gallery,manual_biography:data?.manual_biography||'',
      manual_biography_source:data?.manual_biography_source||'',source:'PollenForager'};
  }
  if(!name||name.length>200||!base||!key)return {status:'disabled'};
  const catalogue=await request(base,key,'/api/v1/artists?query='+encodeURIComponent(name)+'&limit=20');
  const exact=(catalogue.items||[]).filter(x=>artistNameKey(x.name)===artistNameKey(name)&&safeId(x.id));
  if(exact.length!==1)return {status:exact.length?'ambiguous':'missing',identities:[]};
  const artist=exact[0];
  const options=await request(base,key,'/api/v1/artists/'+encodeURIComponent(artist.id)+'/identities');
  const identities=Array.isArray(options)?options:Array.isArray(options?.items)?options.items:[];
  const requested=identityId&&identities.find(x=>x.id===identityId);
  if(identities.length>1&&!requested){return {status:'ambiguous',artist_id:artist.id,identities:identities.map(x=>({id:x.id,label:x.label,disambiguation:x.disambiguation,recording_count:x.recording_count}))};}
  if(identityId&&!requested)return {status:'missing',identities:[]};
  // Do not attach name-only artist pages to a specific identified performer.
  const chosen=requested||(identities.length===1?identities[0]:null);
  let details=null;
  if(chosen){details=await request(base,key,'/api/v1/identities/'+encodeURIComponent(chosen.id)+'/information');}
  // The legacy artist information page may be trusted only with an explicitly
  // pinned source, or a unique exact-name source. Never override an identity-specific section.
  const safeLegacySource=identities.length<=1 && (artistNameKey(artist.source_name)===artistNameKey(name)||
    (chosen&&artistNameKey(artist.source_name)===artistNameKey(chosen.label)));
  let legacy=null;
  if(safeLegacySource){
    legacy=await request(base,key,'/api/v1/artists/'+encodeURIComponent(artist.id)+'/information?enqueue=false');}
  const sections={...asBioSections(legacy),...asBioSections(details)};
  const galleryAllowed=!!safeLegacySource;
  let gallery=[];
  if(galleryAllowed){try{const g=await request(base,key,'/api/v1/artists/'+encodeURIComponent(artist.id)+'/gallery');gallery=(g.items||[]).filter(x=>safeId(x.id)).slice(0,50).map((item,index)=>({url:'/api/bioscrapper/photo?artist_id='+encodeURIComponent(artist.id)+'&index='+index,source_url:item.source_url||'',index}));}catch{}}
  if(mergeAliases.length)gallery=await linkedArtistGallery({base,key,aliases:mergeAliases,primary:gallery,request});
  return {status:'ok',artist_id:artist.id,identity:chosen?{id:chosen.id,label:chosen.label,disambiguation:chosen.disambiguation}:null,
    identities:identities.map(x=>({id:x.id,label:x.label,disambiguation:x.disambiguation})),
    sections,gallery,manual_biography:legacy?.manual_biography||'',manual_biography_source:legacy?.manual_biography_source||'',source:'BioScrapper'};
}
export async function bioProxyPhoto({base,key,artistId,index,request=bioRequest}){
  if(!safeId(artistId)||!Number.isInteger(index)||index<0||index>49)return new Response('Invalid image',{status:400});
  const gallery=await request(base,key,'/api/v1/artists/'+encodeURIComponent(artistId)+'/gallery');
  const item=gallery?.items?.[index];if(!item||!safeId(item.id))return new Response('Image not found',{status:404});
  const url=new URL(item.url);
  if(url.origin!==base||!/^\/media\/[A-Za-z0-9_-]{1,90}$/.test(url.pathname)||!url.searchParams.get('sig')||!url.searchParams.get('expires'))return new Response('Unsafe image link',{status:502});
  if(Number(item.bytes)>10*1024*1024)return new Response('Image exceeds size limit',{status:413});
  const res=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(10000),cache:'no-store'});
  const type=(res.headers.get('content-type')||'').split(';')[0].toLowerCase();
  if(!res.ok||!['image/jpeg','image/png','image/webp','image/gif'].includes(type)||Number(res.headers.get('content-length'))>10*1024*1024)return new Response('Image unavailable',{status:502});
  return new Response(res.body,{status:200,headers:{'content-type':type,'cache-control':'public,max-age=1800','x-content-type-options':'nosniff'}});
}
