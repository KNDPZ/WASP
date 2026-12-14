// WASP v18.9.5. Persist the optional Marque settings alongside the existing
// Featured Slides HTML via a non-executable HTML comment. This works with the
// existing admin settings API, without a Worker or database migration.
export const MARQUE_DEFAULTS = Object.freeze({
  enabled:false, position:'top', message:'MESSAGE', background:'#e9c804', foreground:'#000000'
});
const MARK='WASP_MARQUEE_V1895';
const RE=/\s*<!--\s*WASP_MARQUEE_V1895:([^\s<>]+)\s*-->\s*/g;
const color=(v,fallback)=>/^#[0-9a-fA-F]{6}$/.test(String(v))?String(v).toLowerCase():fallback;
export function normalizeMarque(value={}) {
 const a=value&&typeof value==='object'?value:{};
 const message=String(a.message??MARQUE_DEFAULTS.message).replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim().slice(0,160);
 return {enabled:a.enabled===true,position:a.position==='bottom'?'bottom':'top',
  message:message||MARQUE_DEFAULTS.message,
  background:color(a.background,MARQUE_DEFAULTS.background),
  foreground:color(a.foreground,MARQUE_DEFAULTS.foreground)};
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
export function makeMarque(config){
 const c=normalizeMarque(config);
 const el=document.createElement('div');el.className='wasp-marque';el.setAttribute('role','region');el.setAttribute('aria-label','Scrolling announcement: '+c.message);
 el.style.setProperty('--marque-bg',c.background);el.style.setProperty('--marque-ink',c.foreground);
 const track=document.createElement('div');track.className='wasp-marque-track';
 const groupText=marqueText(c.message);
 for(let n=0;n<2;n++){
  const group=document.createElement('span');group.className='wasp-marque-group';group.textContent=groupText;
  group.setAttribute('aria-hidden','true');track.append(group);
 }
 el.append(track);return el;
}
