// Run with node tests/v19_3_1_tile_server.mjs and open the printed loopback URL.
// Uses the shipped renderer and CSS, and local delayed images. No live server.
import http from 'node:http';
import {readFileSync} from 'node:fs';
const source=f=>readFileSync(new URL('../public/'+f,import.meta.url),'utf8');
const app=source('app.js');
const functions=['playlistTile','albumCollage9','ownedPlaylistCover','imageSource','mosaic','playlistCoverUrl'].map(name=>{
 const start=app.indexOf('function '+name+'(');
 if(start<0)throw Error(name);
 return app.slice(start,app.indexOf('\n}',start)+2);
}).join('\n');
const html=`<!DOCTYPE html><link rel="stylesheet" href="/style.css">
<style>body{display:block;overflow:auto}.pltile{width:195px}.covwrap{height:160px}.fab{height:40px}
#list{display:flex;position:static;gap:10px;height:250px}pre{color:white}</style>
<div id="list"></div><pre id="out"></pre>
<script type="module">
import {installArt,configureNetwork,deferArt,localRevision} from '/v19-network.mjs';
const esc=String,enc=encodeURIComponent,arr=x=>x,plural=String,userProfileHref=()=>'',
 byId={},peerTrackLookup=new Map(),albumName=x=>x.title,albumArt=x=>x.url,fastHomeData={revision:'r1'};
${functions}
const result=s=>{out.textContent+=s+'\\n';fetch('/result?'+encodeURIComponent(s))};
window.onunhandledrejection=e=>result(String(e.reason));
window.onerror=s=>result(s);
configureNetwork({features:{networkPolish:{enabled:true}}},location.search);
const stats=installArt();
const tracks=Array.from({length:9},(_,i)=>String(i));
tracks.forEach(id=>byId[id]={title:id,url:'/art/track?id='+id});
const tile=(id,url)=>playlistTile({id,name:id,username:'user',cover_url:url,tracks},'',{showOwner:true});
const root=document.querySelector('#list');
root.innerHTML=tile('mosaic','')+tile('custom','/art/test');
const clicks=[];
root.onclick=e=>{const el=e.target.closest('[data-playpl]');if(el)clicks.push(el.dataset.playpl)};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function probe(){
 for(const el of root.querySelectorAll('.fab')){
  el.focus();await wait(220);
  const r=el.getBoundingClientRect();
  const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  if(!hit||hit.closest('.fab')!==el||getComputedStyle(el).opacity!=='1')throw Error('covered '+el.dataset.playpl+' '+[innerWidth,innerHeight,r.x,r.y,r.width,r.height,getComputedStyle(el).opacity,hit&&hit.tagName,hit&&hit.className]);
  hit.dispatchEvent(new MouseEvent('click',{bubbles:true}));
 }
}
(async()=>{
 await probe();
 const loaded=()=>[...root.querySelectorAll('.covlink>span:not([hidden]) img')].filter(i=>i.naturalWidth).length;
 for(let i=0;i<80&&loaded()<10;i++)await wait(100);
 if(loaded()!==10)throw Error('loaded '+loaded());
 await probe();
 if(clicks.join()!=='mosaic,custom,mosaic,custom')throw Error('click');
 result('PASS loaded='+loaded()+' clicks='+clicks+' '+JSON.stringify(stats&&stats()));
})();
</script>`;
let peak=0,active=0;
const server=http.createServer((req,res)=>{
 const path=req.url.split('?')[0];
 if(path==='/result'){console.log(decodeURIComponent(req.url),'peak',peak);return res.end();}
 if(path==='/style.css'||path==='/v19-network.mjs'){
  res.setHeader('Content-Type',path.endsWith('css')?'text/css':'text/javascript');return res.end(source(path.slice(1)));
 }
 if(path.startsWith('/art/')){
  if(path==='/art/track')peak=Math.max(peak,++active);
  res.setHeader('Content-Type','image/svg+xml');
  return setTimeout(()=>{if(path==='/art/track')active--;
   res.end('<svg xmlns="http://www.w3.org/2000/svg" width="250" height="250"><rect width="250" height="250" fill="teal"/></svg>');},650);
 }
 res.setHeader('Content-Type','text/html');res.end(html);
});
server.listen(19687,'127.0.0.1',()=>console.log('http://127.0.0.1:19687/'));
