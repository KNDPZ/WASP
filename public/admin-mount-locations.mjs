// WASP v18.9.4 — host source labels beside the existing scanner rows.
// This is an admin-page enhancement; the authenticated Worker route proxies
// the gateway mountSources field and the browser never reads Docker credentials.
const list=document.getElementById('dockerMusicRoots');
if (list) {
  let sources=Object.create(null),fetching=false,loaded=false;
  const rootName=(row)=>row.querySelector('code')?.textContent?.trim()||'';
  function paint(){
    for(const row of list.querySelectorAll('.docker-folder-row')) {
      // Rows are recreated by the existing admin.js on every refresh.
      if(row.querySelector('.wasp-mount-location'))continue;
      const nameNode=row.querySelector(':scope > code');
      if(!nameNode)continue;
      const name=nameNode.textContent.trim();
      const wrapper=document.createElement('div');wrapper.className='wasp-mount-location';
      nameNode.replaceWith(wrapper);wrapper.append(nameNode);
      const host=document.createElement('span');host.className='wasp-mount-host';
      if(Object.hasOwn(sources,name)){
        const prefix=document.createTextNode('Host: ');
        const value=document.createElement('code');value.textContent=sources[name];
        host.append(prefix,value);
      } else {
        host.textContent='Host path not configured in Portainer';
        host.title='Set WASP_MUSIC_HOST_PATHS in the container environment';
      }
      wrapper.append(host);
    }
  }
  async function load(){
    if(fetching)return;
    fetching=true;
    try{
      const response=await fetch('/api/admin/music-folders',{credentials:'same-origin',cache:'no-store'});
      if(!response.ok)return;
      const data=await response.json();
      const next=data.mountSources;
      if(next && !Array.isArray(next) && typeof next==='object'){
        sources=Object.assign(Object.create(null),next);
      }
      loaded=true;
      for(const row of list.querySelectorAll('.docker-folder-row')){
        row.querySelector('.wasp-mount-location')?.replaceWith(row.querySelector('.wasp-mount-location > code')||row.querySelector('code'));
      }
      paint();
    }catch{/* The existing admin page continues to work if the gateway is offline. */}
    finally{fetching=false;}
  }
  const observer=new MutationObserver((records)=>{
    if(!list.querySelector('.docker-folder-row'))return;
    if(!loaded && !fetching){void load();return;}
    // Ignore mutations produced by our own wrapper to avoid repeated API calls.
    if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1 && n.matches?.('.docker-folder-row')))){
      // Root registration may have changed; retrieve the new mapping once.
      void load();
    } else paint();
  });
  observer.observe(list,{childList:true,subtree:true});
  if(list.querySelector('.docker-folder-row'))void load();
}
