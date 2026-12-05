/**
 * v18.6 — anonymous, in-process live-presence change notifications.
 * Sends only a change signal, never session IDs, account names or IP addresses.
 * Docker/native gateway owns this stream; Cloudflare clients use polling fallback.
 */
export function createLivePresenceHub({maxClients=500, ttlMs=65000, keepaliveMs=15000}={}){
  const viewers=new Set();
  const sessions=new Map();
  let revision=0;
  function notify(){
    revision++;
    const message=`event: changed\ndata: ${JSON.stringify({revision})}\n\n`;
    for(const res of viewers){if(!res.destroyed){try{res.write(message);}catch{viewers.delete(res);}}}
  }
  function prune(now=Date.now()){
    let expired=false;
    for(const [id,state] of sessions){if(state.expires<=now){sessions.delete(id);expired=true;}}
    if(expired)notify();
  }
  function observed(body,now=Date.now()){
    if(!body||typeof body.session_id!=='string'||!/^[a-f0-9-]{36}$/i.test(body.session_id))return false;
    const id=body.session_id;
    if(body.action==='stop'){
      const removed=sessions.delete(id);
      if(removed)notify();
      return removed;
    }
    if(body.action!=='playing'||typeof body.track_id!=='string')return false;
    const key=(body.origin||'')+'|'+body.track_id;
    const previous=sessions.get(id);
    sessions.set(id,{key,expires:now+ttlMs});
    // Heartbeats renew a lease; don't force all viewers to refetch.
    if(!previous||previous.key!==key){notify();return true;}
    return false;
  }
  function subscribe(req,res){
    if(viewers.size>=maxClients){res.writeHead(503,{'retry-after':'10','cache-control':'no-store'});res.end();return;}
    res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8',
      'cache-control':'no-cache, no-store, no-transform','connection':'keep-alive',
      'x-accel-buffering':'no','x-content-type-options':'nosniff'});
    res.write(`retry: 5000\nevent: ready\ndata: ${JSON.stringify({revision})}\n\n`);
    viewers.add(res);
    const release=()=>{viewers.delete(res);};
    req.on('close',release);
    res.on('close',release);
  }
  const timer=setInterval(()=>{
    prune();
    for(const res of viewers)if(!res.destroyed){try{res.write(': keepalive\n\n');}catch{viewers.delete(res);}}
  },keepaliveMs);
  timer.unref?.();
  return {subscribe,observed,prune,close:()=>{clearInterval(timer);for(const r of viewers)r.end();viewers.clear();},
    stats:()=>({viewers:viewers.size,sessions:sessions.size,revision})};
}
