// WASP guest advertising worker. Authorize each push using the current cookie session.
const guest = async () => {
  try {
    const response = await fetch('/api/ads/guest', {credentials:'same-origin',cache:'no-store'});
    return response.ok && (await response.json()).enabled === true;
  } catch { return false; }
};
const notify = ServiceWorkerRegistration.prototype.showNotification;
ServiceWorkerRegistration.prototype.showNotification = async function(...args) {
  if(await guest())return notify.apply(this,args);
};
// Run trusted provider push listeners only after WASP authorizes delivery. Keep the real
// event alive while asynchronous provider handlers attach their own waitUntil calls.
const providerListeners = new Map();
const listen = self.addEventListener.bind(self);
for(const type of ['push','notificationclick','notificationclose','pushsubscriptionchange']){
  providerListeners.set(type,[]);
  listen(type,event=>event.waitUntil((async()=>{
    if(!await guest())return;
    for(const callback of providerListeners.get(type)){
      if(typeof callback==='function')await callback.call(self,event);
      else await callback.handleEvent(event);
    }
  })()));
  Object.defineProperty(self,'on'+type,{set(handler){providerListeners.get(type).push(handler);},configurable:true});
}
Object.defineProperty(self,'onfetch',{set(){},configurable:false});
self.addEventListener = (type,listener,options) => {
  if(providerListeners.has(type))providerListeners.get(type).push(listener);
  else if(type!=='fetch')listen(type,listener,options);
};
try{importScripts('/api/ads/provider-worker.js');}catch{/* An empty or disabled provider has no background work. */}
