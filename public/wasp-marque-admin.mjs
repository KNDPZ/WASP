import {normalizeMarque,mergeMarqueHtml,splitMarqueHtml,makeMarque} from '/wasp-marque-config.mjs?v=18.9.5a';
const byId=id=>document.getElementById(id);
const fieldIds=['marqueEnabled','marqueText','marqueBackground','marqueForeground','marqueSpeed'];
const form=byId('waspMarqueSettings');
if(form){
 // Previous admin.html versions declare maxlength=160. Remove that limit at runtime
 // so we can ship a safe two-file update without replacing the entire admin page.
 byId('marqueText')?.removeAttribute('maxlength');
 // Inject this field next to Text color. No admin.html replacement is needed.
 const colors=byId('marqueForeground')?.closest('.wasp-marque-colors');
 if(colors&&!byId('marqueSpeed')){
  const label=document.createElement('label');label.htmlFor='marqueSpeed';label.className='wasp-marque-speed';
  const name=document.createElement('span');name.textContent='Speed';
  const input=document.createElement('input');input.type='range';input.id='marqueSpeed';
  input.min='20';input.max='200';input.step='5';input.value='55';
  input.setAttribute('aria-label','Marque scrolling speed in pixels per second');
  const value=document.createElement('output');value.id='marqueSpeedValue';value.htmlFor='marqueSpeed';value.textContent='55 px/s';
  label.append(name,input,value);colors.append(label);
 }
 let ready=false;
 let config=normalizeMarque();
 const message=byId('marqueStatus');
 const code=byId('spCode');
 function readForm(){return normalizeMarque({enabled:byId('marqueEnabled').checked,
   position:document.querySelector('input[name="marquePosition"]:checked')?.value,
   message:byId('marqueText').value,background:byId('marqueBackground').value,
   foreground:byId('marqueForeground').value,speed:byId('marqueSpeed').value});}
 function setForm(c){config=normalizeMarque(c);
  byId('marqueEnabled').checked=config.enabled;
  byId('marqueText').value=config.message;
  byId('marqueBackground').value=config.background;
  byId('marqueForeground').value=config.foreground;
  byId('marqueSpeed').value=String(config.speed);
  byId('marqueSpeedValue').textContent=config.speed+' px/s';
  (document.querySelector(`input[name="marquePosition"][value="${config.position}"]`)||document.querySelector('input[name="marquePosition"]')).checked=true;
  preview();}
 function preview(){const target=byId('marquePreview');target.querySelector('.wasp-marque')?._waspMarqueCleanup?.();byId('marqueSpeedValue').textContent=readForm().speed+' px/s';target.replaceChildren(makeMarque(readForm()));}
 function removeMarkerFromEditor(){if(code&&code.value.includes('WASP_MARQUEE_V1895'))code.value=splitMarqueHtml(code.value).html;}
 function status(text,bad=false){message.textContent=text;message.classList.toggle('err',bad);}
 async function load(){
  try {const res=await fetch('/api/site',{cache:'no-store',credentials:'same-origin'});
    if(!res.ok)throw Error('Site settings unavailable');
    const site=await res.json();setForm(splitMarqueHtml(site.ad?.html).config);ready=true;
    removeMarkerFromEditor();
    // Existing admin.js may finish its own async site load after this module.
    setTimeout(removeMarkerFromEditor,400);
  }catch(e){status('Could not load saved marque settings. '+e.message,true);}
 }
 byId('marqueSave').addEventListener('click',async()=>{
  const btn=byId('marqueSave');btn.disabled=true;status('Saving…');
  try {
   const siteResponse=await fetch('/api/site',{cache:'no-store',credentials:'same-origin'});
   if(!siteResponse.ok)throw Error('Site settings unavailable');
   const site=await siteResponse.json();const next=readForm();
   const html=mergeMarqueHtml(site.ad?.html,next);
   if(html.length>100000)throw Error('Featured Slides setting exceeds 100,000 characters');
   const response=await fetch('/api/admin/settings',{method:'PUT',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({ad_html:html})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw Error(data.error||'Save failed');
   config=next;ready=true;status('Marque saved. Refresh Home to see the change.');removeMarkerFromEditor();
  }catch(e){status(e.message,true);}finally{btn.disabled=false;}
 });
 // Keep the Marque metadata when the existing Featured Slides Save button is used.
 // The existing handler reads the textarea synchronously before any await.
 byId('spSave')?.addEventListener('click',()=>{
  if(!ready)return;
  const previous=code.value;
  code.value=mergeMarqueHtml(previous,readForm());
  queueMicrotask(()=>{code.value=previous;});
 },true);
 for(const id of fieldIds)byId(id).addEventListener('input',preview);
 for(const radio of form.querySelectorAll('input[name="marquePosition"]'))radio.addEventListener('change',preview);
 code?.addEventListener('focus',removeMarkerFromEditor);
 window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#settings')){removeMarkerFromEditor();void load();}});
 preview();void load();
}
