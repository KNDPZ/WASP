// Paste into DevTools after Home is usable. No HTTP requests or persisted data.
(()=>{
 const n=performance.getEntriesByType('navigation')[0];
 const resources=performance.getEntriesByType('resource').filter(e=>new URL(e.name).origin===location.origin);
 const path=e=>new URL(e.name).pathname;
 const assets=resources.filter(e=>path(e).startsWith('/wasp-static/')||/\.(m?js|css)$/.test(path(e)));
 const ms=x=>Number.isFinite(x)?Math.round(x):null;
 console.table(assets.map(e=>({path:path(e),start:ms(e.startTime),finish:ms(e.responseEnd),bytes:e.transferSize,protocol:e.nextHopProtocol})));
 console.table({mode:window.__waspDelivery?.mode||'original',protocol:n.nextHopProtocol,htmlFirstByte:ms(n.responseStart),htmlDone:ms(n.responseEnd),
 firstPaint:ms(performance.getEntriesByName('first-contentful-paint')[0]?.startTime),
 firstAPI:ms(resources.find(e=>path(e).startsWith('/api/'))?.startTime),
 fullCatalogue:resources.some(e=>/^\/api\/(tracks|playlists)$/.test(path(e))),
 staticRequests:assets.length,staticTransfer:assets.reduce((sum,e)=>sum+e.transferSize,0)});
 console.table(window.__waspStartupTrace?.()||[]);
})();
