// WASP v19.0.0 — bounded, user-local startup timing for technical diagnosis.
// Off by default. Enable for ONE page load using ?wasp_perf=1.
// Never sends telemetry, stores identifiers, or copies URL query parameters.
const LABELS = new Set(['Songs','Playlists','Site','Reactions']);
const max = (value,limit=300000) => Number.isFinite(value) ? Math.max(0,Math.min(limit,Math.round(value))) : 0;
export function createStartupPerformance({enabled=false,now=()=>performance.now(),startAt=null}={}) {
  const began=Number.isFinite(startAt)?startAt:now(), requests=[], milestones=[];
  let readyMs=null;
  const noop=Object.freeze({headers(){},bodyDone(){},finish(){}});
  return {
    enabled:Boolean(enabled),
    mark(stage){
      if(enabled&&['policy-checked','revision-checked','index-start','index-ready','render-start','render-ready'].includes(stage))
        milestones.push({stage,elapsedMs:max(now()-began)});
    },
    startRequest(label) {
      if(!enabled||!LABELS.has(label)||requests.length>=8)return noop;
      const started=now();
      const record={stage:label,startMs:max(started-began),headersMs:null,bodyMs:null,totalMs:null,
        decodedBytes:null,wireBytes:null,backendMs:null,status:null,outcome:'pending',edgeCache:'unknown'};
      requests.push(record);
      let finished=false;
      return {
        headers(status,headers){
          if(finished)return;
          record.headersMs=max(now()-started);
          record.status=Number.isInteger(status)&&status>=100&&status<=599?status:null;
          const length=Number(headers?.get?.('content-length'));
          if(Number.isFinite(length)&&length>0)record.wireBytes=max(length,1e9);
          const serverTiming=String(headers?.get?.('server-timing')||'');
          const match=serverTiming.match(/(?:^|,)\s*wasp_backend;dur=([\d.]+)/);
          if(match)record.backendMs=max(Number(match[1]));
          const cache=String(headers?.get?.('x-wasp-cache')||'').toUpperCase();
          if(cache==='HIT'||cache==='MISS')record.edgeCache=cache.toLowerCase();
        },
        bodyDone(decodedBytes){
          if(finished)return;
          record.bodyMs=max(now()-started);
          if(Number.isFinite(decodedBytes)&&decodedBytes>=0)record.decodedBytes=max(decodedBytes,1e9);
        },
        finish(ok){
          if(finished)return;finished=true;
          record.totalMs=max(now()-started);
          record.outcome=ok?'ok':'error';
        }
      };
    },
    ready(){if(enabled&&readyMs===null)readyMs=max(now()-began);},
    snapshot(){
      if(!enabled)return {enabled:false};
      // Return snapshots, never references to internal mutable state.
      return {enabled:true,readyMs,milestones:milestones.map(x=>({...x})),requests:requests.map(x=>({...x}))};
    },
    report(){
      if(!enabled)return 'WASP v19 performance tracing is disabled. Add ?wasp_perf=1 to the page URL to measure one startup.';
      const rows=[`WASP v19 performance baseline (local only; no URLs, user data or credentials)`,`Player ready: ${readyMs===null?'not yet':readyMs+'ms'}`];
      for(const m of milestones)rows.push('Milestone '+m.stage+': '+m.elapsedMs+'ms');
      for(const r of requests)rows.push([r.stage,`HTTP ${r.status??'-'}`,
        `headers=${r.headersMs??'-'}ms`,`stream=${r.bodyMs??'-'}ms`,`parse=${r.bodyMs===null||r.totalMs===null?'-':Math.max(0,r.totalMs-r.bodyMs)}ms`,`total=${r.totalMs??'-'}ms`,
        `decoded=${r.decodedBytes??'-'}B`,`encodedLength=${r.wireBytes??'-'}B`,
        `backend=${r.backendMs??'-'}ms`,`edge=${r.edgeCache}`,r.outcome].join(' | '));
      return rows.join('\n');
    }
  };
}
