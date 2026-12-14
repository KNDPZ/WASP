// WASP v18.9.5. Persist the optional Marque settings alongside the existing
// Featured Slides HTML via a non-executable HTML comment. This works with the
// existing admin settings API, without a Worker or database migration.
export const MARQUE_DEFAULTS = Object.freeze({
  enabled:false, position:'top', message:'MESSAGE', background:'#e9c804', foreground:'#000000', speed:55
});
const MARK='WASP_MARQUEE_V1895';
const RE=/\s*<!--\s*WASP_MARQUEE_V1895:([^\s<>]+)\s*-->\s*/g;
const speedValue=(v)=>{const n=Number(v);return Number.isFinite(n)?Math.max(20,Math.min(200,Math.round(n/5)*5)):MARQUE_DEFAULTS.speed;};
const color=(v,fallback)=>/^#[0-9a-fA-F]{6}$/.test(String(v))?String(v).toLowerCase():fallback;
export function normalizeMarque(value={}) {
 const a=value&&typeof value==='object'?value:{};
 const message=String(a.message??MARQUE_DEFAULTS.message).replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim().slice(0,160);
 return {enabled:a.enabled===true,position:a.position==='bottom'?'bottom':'top',
  message:message||MARQUE_DEFAULTS.message,
  background:color(a.background,MARQUE_DEFAULTS.background),
  foreground:color(a.foreground,MARQUE_DEFAULTS.foreground),
  speed:speedValue(a.speed??MARQUE_DEFAULTS.speed)};
}
export function splitMarqueHtml(html) {
 const source=String(html||'');let found=null;
 for(const match of source.matchAll(RE)){
  try {found=normalizeMarque(JSON.parse(decodeURIComponent(match[1])));}catch{/* invalid metadata stays disabled */}
 }
 return {html:source.replace(RE,'').trimEnd(),config:found||normalizeMarque(),hasSaved:Boolean(found)};
}
export function mergeMarqueHtml(html,config) {
 const body=splitMarqueHtml(html).html;
 const value=encodeURIComponent(JSON.stringify(normalizeMarque(config)));
 return (body?body+'\n':'')+`<!-- ${MARK}:${value} -->`;
}
export function marqueText(message,repetitions=24) {
 return Array.from({length:repetitions},()=>String(message||MARQUE_DEFAULTS.message).toUpperCase()+'  -  ').join('');
}
// The travel time is proportional to the real rendered pixel distance, not to a fixed 60s loop.
// Longer announcements consequently move at the SAME readable speed as shorter ones.
export function marqueDurationSeconds(distancePx,speed=MARQUE_DEFAULTS.speed) {
 const distance=Math.max(1,Number(distancePx)||1);
 return Math.max(2,Math.round(distance/speedValue(speed)*100)/100);
}
export function makeMarque(config){
 const c=normalizeMarque(config);
 const el=document.createElement('div');el.className='wasp-marque';
 el.setAttribute('role','region');el.setAttribute('aria-label','Scrolling announcement: '+c.message);
 el.style.setProperty('--marque-bg',c.background);el.style.setProperty('--marque-ink',c.foreground);
 const track=document.createElement('div');track.className='wasp-marque-track';
 const groups=[];
 for(let n=0;n<2;n++){
  const group=document.createElement('span');group.className='wasp-marque-group';
  group.setAttribute('aria-hidden','true');track.append(group);groups.push(group);
 }
 el.append(track);
 const layout=()=>{
  if(!el.isConnected)return;
  // Measure one repetition in the actual CSS font (including letter spacing).
  const phrase=marqueText(c.message,1);
  groups[0].textContent=phrase;
  const oneWidth=Math.max(1,groups[0].getBoundingClientRect().width);
  // At least one full viewport plus overlap, so the tape loops without blank space.
  const count=Math.max(1,Math.min(48,Math.ceil((el.clientWidth*1.25+24)/oneWidth)));
  const fullText=marqueText(c.message,count);
  groups[0].textContent=fullText;groups[1].textContent=fullText;
  const distance=groups[0].getBoundingClientRect().width;
  el.style.setProperty('--marque-duration',marqueDurationSeconds(distance,c.speed)+'s');
 };
 let observer=null;
 if(typeof ResizeObserver==='function'){
  observer=new ResizeObserver(layout);observer.observe(el);
 }
 el._waspMarqueCleanup=()=>observer?.disconnect();
 requestAnimationFrame(layout);
 document.fonts?.ready?.then(()=>{if(el.isConnected)layout();});
 return el;
}
