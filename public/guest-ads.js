(() => {
  let generation=0, status='unknown', loaded=false;
  const channel='wasp:guest-ads:session';
  function clear(){
    generation++;loaded=false;
    if(status==='guest'){
      const marker=document.head.querySelector('meta[name="wasp-guest-head"]');
      if(marker?.previousElementSibling?.tagName==='SCRIPT')marker.previousElementSibling.remove();
      marker?.remove();
    }
    document.querySelectorAll('[data-wasp-guest-ad]').forEach(node=>node.remove());
  }
  async function removeSubscription(){
    if(!navigator.serviceWorker)return;
    try{
      for(const r of await navigator.serviceWorker.getRegistrations()){
        const url=(r.active||r.waiting||r.installing)?.scriptURL;
        if(!url||new URL(url).pathname!=='/sw.js')continue;
        const sub=await r.pushManager?.getSubscription();
        if(sub)await sub.unsubscribe().catch(()=>false);
        for(const n of await (r.getNotifications?.()||Promise.resolve([])))n.close();
        await r.unregister();
      }
    }catch{/* Server checks the session on every push. */}
  }
  async function mount(){
    if(location.pathname.startsWith('/admin')||loaded||status!=='guest')return;
    loaded=true;
    const current=++generation;
    try{
      const response=await fetch('/api/ads/guest',{cache:'no-store'});
      if(!response.ok)throw Error();
      const cfg=await response.json();
      if(!cfg.enabled||current!==generation||status!=='guest')return;
      const host=document.createElement('aside');
      host.dataset.waspGuestAd='';host.className='wasp-guest-ads';host.setAttribute('aria-label','Sponsored');
      for(let i=0;i<cfg.slots;i++){
        if(i===cfg.headSlot)continue;
        const frame=document.createElement('iframe');
        frame.title='Sponsored placement';frame.src='/api/ads/frame/'+i;
        frame.sandbox='allow-scripts allow-popups allow-popups-to-escape-sandbox'+(cfg.worker&&cfg.headSlot<0?' allow-same-origin':'');
        host.append(frame);
      }
      if(host.childElementCount)document.querySelector('#list')?.before(host);
      let dismissed=false;try{dismissed=!!sessionStorage.getItem('wasp:ad-notice-dismissed');}catch{}
      if(cfg.guestNotice&&!dismissed){
        const notice=document.createElement('aside');notice.dataset.waspGuestAd='';notice.className='wasp-ad-notice';
        notice.innerHTML='<span>Register or sign in for an ad-free WASP. Registration is free. No subscription.<br>After signing in, refresh the page to clear any remaining ads.</span> <button type="button" class="btn">Register</button> <button type="button" class="btn ghost">Sign in</button> <button type="button" aria-label="Dismiss">×</button>';
        const [register,login,dismiss]=notice.querySelectorAll('button');
        register.onclick=()=>document.querySelector('#registerDlg')?.showModal();
        login.onclick=()=>document.querySelector('#dlg')?.showModal();
        dismiss.onclick=()=>{notice.remove();try{sessionStorage.setItem('wasp:ad-notice-dismissed','1');}catch{}};
        document.body.append(notice);
      }
    }catch{if(current===generation)loaded=false;}
  }
  function session(me){
    const next=me?.authenticated===false?'guest':me?.authenticated===true?'signed':'unknown';
    if(next!==status){clear();status=next;if(next==='signed')void removeSubscription();}
    if(next==='guest')void mount();
  }
  window.waspGuestAds={session,changed(signed){
    session({authenticated:signed});
    try{localStorage.setItem(channel,Date.now()+'-'+Math.random());}catch{}
  }};
  window.addEventListener('storage',event=>{if(event.key===channel){clear();status='unknown';recheck();}});
  async function recheck(){
    const id=generation;
    try{const r=await fetch('/api/me',{cache:'no-store'});if(!r.ok)throw Error();
      const me=await r.json();if(id===generation)session(me);
    }catch{if(id===generation)session(null);}
  }
  window.addEventListener('pageshow',event=>{if(event.persisted)recheck();});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')recheck();});
})();
