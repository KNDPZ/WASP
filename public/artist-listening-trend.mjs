// WASP v18.9.4a — transparent artist-hero listening chart, lazily loaded.
import {trendGeometry} from './artist-trend-geometry.mjs?v=18.9.4a';

const NS='http://www.w3.org/2000/svg';
const root=document.getElementById('list');
let activeRequest=null;
let scheduled=false;
function svgEl(tag,attributes={}){
  const el=document.createElementNS(NS,tag);
  for(const [key,value] of Object.entries(attributes))el.setAttribute(key,String(value));
  return el;
}
function showMessage(panel,message){
  const area=panel.querySelector('.artist-trend-plot');
  area.replaceChildren();
  const p=document.createElement('p');p.className='artist-trend-empty';p.textContent=message;
  area.append(p);
}
function paint(panel,model){
  if(!panel.isConnected||panel.dataset.artist!==model.artist)return;
  const area=panel.querySelector('.artist-trend-plot');area.replaceChildren();
  if(!Array.isArray(model.months)||model.months.length!==12||!Array.isArray(model.days)){
    showMessage(panel,'Listening data is unavailable.');return;
  }
  const months=panel.querySelector('.artist-trend-months');months.replaceChildren();
  for(const month of model.months){
    const span=document.createElement('span');span.textContent=month.label;
    span.title=`${month.label} ${month.year}`;months.append(span);
  }
  const caption=panel.querySelector('.artist-trend-summary');
  caption.textContent=`${Number(model.totalPlays||0).toLocaleString()} confirmed HIVE plays · last 12 months`;
  const svg=svgEl('svg',{viewBox:'0 0 1200 185',preserveAspectRatio:'none','aria-hidden':'true'});
  const defs=svgEl('defs');const grad=svgEl('linearGradient',{id:'wasp-artist-trend-shade',x1:'0',y1:'0',x2:'0',y2:'1'});
  grad.append(svgEl('stop',{offset:'0%','stop-color':'#ff7481','stop-opacity':'0.39'}));
  grad.append(svgEl('stop',{offset:'100%','stop-color':'#ff7481','stop-opacity':'0'}));
  defs.append(grad);svg.append(defs);
  for(let i=0;i<12;i++){
    const x=i*100;
    if(i%2===1)svg.append(svgEl('rect',{x,y:0,width:100,height:185,fill:'rgba(255,255,255,.055)'}));
    svg.append(svgEl('line',{x1:x,y1:0,x2:x,y2:185,stroke:'rgba(255,255,255,.15)','stroke-width':1}));
  }
  svg.append(svgEl('line',{x1:1200,y1:0,x2:1200,y2:185,stroke:'rgba(255,255,255,.15)'}));
  const geo=trendGeometry(model);
  if(geo.line && Number(model.totalPlays)>0){
    svg.append(svgEl('path',{d:geo.area,fill:'url(#wasp-artist-trend-shade)'}));
    svg.append(svgEl('path',{d:geo.line,fill:'none',stroke:'#ff7481','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round','vector-effect':'non-scaling-stroke'}));
  }else{
    svg.append(svgEl('line',{x1:0,x2:1200,y1:170,y2:170,stroke:'rgba(255,255,255,.25)','stroke-width':1}));
    caption.textContent='No confirmed HIVE listening events in the last 12 months';
  }
  area.append(svg);
}
function currentArtist(){
  if(!location.hash.startsWith('#artist/'))return null;
  const hero=root?.querySelector('.artist-hero-expanded .artist-banner-content');
  if(!hero||!hero.querySelector('#atabs'))return null;
  const name=hero.querySelector('h1')?.textContent?.trim();
  const counts=hero.querySelector('.artist-banner-counts');
  return name&&counts?{hero,name,counts}:null;
}
function update(){
  scheduled=false;
  const info=currentArtist();if(!info)return;
  const {hero,name,counts}=info;
  const already=hero.querySelector('.artist-listening-trend');
  if(already&&already.dataset.artist===name)return;
  if(activeRequest)activeRequest.abort();
  const panel=document.createElement('section');panel.className='artist-listening-trend';
  panel.dataset.artist=name;panel.setAttribute('aria-label',`Recent Listening Trend for ${name}`);
  panel.innerHTML='<div class="artist-trend-heading">Recent Listening Trend</div><div class="artist-trend-scroll"><div class="artist-trend-inner"><div class="artist-trend-plot" aria-label="Loading listening activity"></div><div class="artist-trend-months" aria-label="Last twelve months"></div></div></div><div class="artist-trend-summary" aria-live="polite">Loading confirmed HIVE listening history…</div>';
  counts.insertAdjacentElement('afterend',panel);
  const controller=new AbortController();activeRequest=controller;
  fetch('/api/telemetry?artist='+encodeURIComponent(name),{signal:controller.signal,cache:'no-store'})
    .then(async r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json();})
    .then(model=>{
      if(model?.ok!==true||model?.period!=='12-calendar-months')throw Error('Artist telemetry API is unavailable');
      paint(panel,model);
    })
    .catch(error=>{if(controller.signal.aborted)return;
      if(!panel.isConnected)return;
      showMessage(panel,'Listening trend temporarily unavailable.');
      panel.querySelector('.artist-trend-summary').textContent='Confirmed HIVE history only · no estimates';
    })
    .finally(()=>{if(activeRequest===controller)activeRequest=null;});
}
function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(update);}}
if(root){new MutationObserver(schedule).observe(root,{childList:true,subtree:true});}
addEventListener('hashchange',schedule);
if(document.readyState==='loading')addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();
