// Run once per navigation after Home is usable. No new network requests.
(()=>{
 const entries=performance.getEntriesByType('resource');
 const nav=performance.getEntriesByType('navigation')[0];
 const started=performance.getEntriesByName('wasp-fast-home-frame')[0];
 const selected=entries.filter(e=>new URL(e.name).origin===location.origin);
 const groups={};
 for(const e of selected){
  const path=new URL(e.name).pathname;
  const key=path.startsWith('/art/')?'art':path.startsWith('/api/')?path.split('/').slice(0,path.startsWith('/api/v19/')?4:3).join('/'):'other';
  const row=groups[key]??={requests:0,bytes:0,slowest_ms:0};
  row.requests++;row.bytes+=e.transferSize;
  row.slowest_ms=Math.max(row.slowest_ms,Math.round(e.duration));
 }
 console.table(groups);
 console.log({load_ms:Math.round(nav.loadEventEnd),fastHomeFrame_ms:started?Math.round(started.startTime):null,
  fullTracksObserved:!!groups['/api/tracks'],artQueue:window.__waspArtworkStats?.()});
})();
