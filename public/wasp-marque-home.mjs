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
async function load(){
 const seq=++latestFetch;
 try {
  const response=await fetch('/api/site',{cache:'no-store',credentials:'same-origin'});
  if(!response.ok)throw Error('site unavailable');
  const site=await response.json();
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
 window.addEventListener('pageshow',()=>void load());
 document.getElementById('q')?.addEventListener('input',()=>requestAnimationFrame(paint));
 void load();
}
