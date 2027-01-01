import {optimized,siteSettings} from '/v19-network.mjs?v=19.3.1h3';
import {fastJSON} from '/v19-fast-home.mjs?v=19.3.1h3';
import {splitMarqueHtml,makeMarque} from '/wasp-marque-config.mjs?v=18.9.5a';
let config=null;
let latestFetch=0;
const list=document.getElementById('list');
const isHome=()=>!location.hash||location.hash==='#home'||location.hash==='#';
function paint(){
 if(!list)return;
 const previous=list.querySelector('.wasp-marque-home');
 if(!config?.enabled||!isHome()||document.getElementById('q')?.value?.trim()){
   previous?._waspMarqueCleanup?.();previous?.remove();return;
 }
 const slider=list.querySelector(':scope > .home-ad');
 const firstRail=list.querySelector(':scope > .hsec');
 if(!slider&&!firstRail){previous?.remove();return;}
 const anchor=slider||firstRail;
 const where=config.position==='bottom'&&slider?'after':'before';
 if(previous&&previous.dataset.signature===JSON.stringify(config)&&previous.dataset.position===config.position&&
   (where==='before'?previous.nextElementSibling===anchor:previous.previousElementSibling===anchor))return;
 previous?._waspMarqueCleanup?.();previous?.remove();
 const tape=makeMarque(config);
 tape.classList.add('wasp-marque-home');tape.dataset.position=config.position;tape.dataset.signature=JSON.stringify(config);
 if(where==='after')anchor.after(tape);else anchor.before(tape);
}
async function load(fresh=false){
 const seq=++latestFetch;
 try {
  await window.__waspNetworkReady;
  if(optimized&&!isHome())return;
  const site=await siteSettings(()=>fastJSON('/api/site',{timeout:6500}),fresh);
  if(seq!==latestFetch)return;
  config=splitMarqueHtml(site.ad?.html).config;
  paint();
 }catch {if(seq===latestFetch){config=null;paint();}}
}
if(list){
 let pending=false;
 const observer=new MutationObserver(()=>{
  if(pending)return;pending=true;
  requestAnimationFrame(()=>{pending=false;paint();});
 });
 observer.observe(list,{childList:true,subtree:false});
 window.addEventListener('hashchange',()=>{void load();paint();});
 window.addEventListener('pageshow',event=>{if(event.persisted)void load(true);});
 document.getElementById('q')?.addEventListener('input',()=>requestAnimationFrame(paint));
 void load();
}
