// Optional read-only console probe. Records counts and timings, never names, identifiers or URLs.
(()=>{
 window.waspLibraryProbe?.stop();
 const audio=document.querySelector('audio'),controller=new AbortController();
 if(!audio)throw Error('Open the WASP player first.');
 const opts={capture:true,signal:controller.signal};
 const now=()=>performance.now();
 let click,source;
 document.addEventListener('click',event=>{
   if(!event.target.closest('[data-rail-play],[data-rail-server-play],[data-rail-track],[data-collection-play],[data-owned-play],[data-playpl],[data-id],[data-act="play"]'))return;
   click=now();source=null;
 },opts);
 audio.addEventListener('loadstart',()=>{if(click)source=now();},opts);
 const report=()=>{
  const paths=performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname);
  const count=p=>paths.filter(path=>p===path).length;
  const trace=window.__waspStartupTrace?.()||[];
  console.table({home_ready_ms:trace.find(x=>x.outcome==='bootstrap-ready')?.ms,
   full_tracks:count('/api/tracks'),full_playlists:count('/api/playlists'),
   full_user_playlists:count('/api/user-playlists'),library_pages:count('/api/v19/library'),
   collection_pages:count('/api/v19/collection'),manual_prompt:!!document.querySelector('[data-v19-full]')});
  console.table(trace);
 };
 audio.addEventListener('playing',()=>{
  if(!click||!source)return;
  console.table({click_to_loadstart_ms:Math.round(source-click),click_to_playing_ms:Math.round(now()-click)});
  source=click=null;report();
 },opts);
 window.waspLibraryProbe={report,stop:()=>controller.abort()};
 report();
})();
