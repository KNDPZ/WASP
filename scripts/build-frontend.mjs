// Deterministic linker for WASP's acyclic, flat named-import startup graph.
// Never evaluate application code during the build. Keep lazy imports lazy.
import {readFileSync as read,writeFileSync as write,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const sha=b=>createHash('sha256').update(b).digest('hex');
const files={},modules=new Map(),visiting=new Set(),parts=[];
mkdirSync('public/wasp-static',{recursive:true});
function asset(name,ext,data){
 const hash=sha(data),path='/wasp-static/'+name+'.'+hash.slice(0,24)+'.'+ext;
 files[path]=hash;
 write('public'+path,data);
 return path;
}
function media(name,path,digest){
 const raw=read('public'+path);
 return sha(raw)===digest?asset(name,'webp',read('scripts/frontend-media/'+name+'.webp')):
   asset(name,path.split('.').pop(),raw);
}
const singer=media('singer','/nav-icons/singer.gif','b52c9e161ec43b6253633921b8e9c2bb0194903f743e80afad7c2f9e0b75a738');
const logo=media('logo','/wasp-icon.png','02c673aec50d0d42578e82aa0c22fd814c63b2fa4baa97681a2d55261870e1ce');
const images=s=>s.replaceAll('/nav-icons/singer.gif',singer).replaceAll('/wasp-icon.png',logo);
const icons={};
for(const key of 'home recent top listened artists playlists radio hearts stars user profile request'.split(' ')){
 const path=key==='stars'?'star.png':key==='home'?'nav-icons/home.webp':'nav-icons/'+(key==='profile'?'settings':key)+'.png';
 icons[key]='data:image/'+path.split('.').pop()+';base64,'+read('public/'+path).toString('base64');
}
const nav=asset('navigation','js','export default '+JSON.stringify(icons)+';');
function navigation(s){
 assert(s.includes('src="${NAV_ICONS[k]}"'));
 return s.replace('src="${NAV_ICONS[k]}"','data-wasp-icon="${k}" decoding="async" src="${NAV_ICONS[k]}"')
 .replace(/^const NAV_ICONS = .*;$/m,line=>line+`
const originalIcons={...NAV_ICONS};
for(const key in NAV_ICONS) NAV_ICONS[key]='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
function showIcons(set){
 Object.assign(NAV_ICONS,originalIcons,set);
 document.querySelectorAll('img[data-wasp-icon]').forEach(el=>el.src=NAV_ICONS[el.dataset.waspIcon]);
}
import('${nav}').then(m=>showIcons(m.default),()=>showIcons({}));
`);
}
function link(file){
 assert(/^[\w-]+\.m?js$/.test(file),file);
 if(modules.has(file))return modules.get(file);
 assert(!visiting.has(file),'Import cycle '+file);
 visiting.add(file);
 let s=images(read('public/'+file,'utf8'));
 if(file==='app.js')s=navigation(s);
 // The network flag is live. Read it through its owning module on each use.
 if(file==='v19-network.mjs'){
   assert(s.includes('export let optimized=false;'));
   s=s.replace('export let optimized=false;','let optimized=false;\nexport const readNetworkFlag=()=>optimized;');
 }else if(/^import .*\boptimized\b/m.test(s)){
   s=s.split('\n').map(l=>l.replace(/\boptimized\b/g,l.startsWith('import ')?'readNetworkFlag':'readNetworkFlag()')).join('\n');
 }
 const exports=[];
 s=s.replace(/^import\s*\{([^}]+)\}\s*from\s*['"]\.?\/([\w.-]+)(?:\?[^'"]*)?['"];?/gm,(_,list,dep)=>{
   const mod=link(dep);
   const names=list.split(',').map(x=>x.trim()).filter(Boolean).map(x=>{
     const [name,alias]=x.split(/\s+as\s+/);
     assert(mod.exports.includes(name),file+' missing '+dep+' '+name);
     return alias?name+':'+alias:name;
   });
   return 'const {'+names.join(',')+'}='+mod.id+';';
 }).replace(/^export ((?:async )?function|const) (\w+)/gm,(_,type,name)=>{
   exports.push(name);return type+' '+name;
 });
 assert(!/^\s*(?:export\b|import\s*[{*])|import\.meta/m.test(s),'Unsupported syntax '+file);
 const id='WaspModule'+modules.size;
 parts.push('// '+file+'\nconst '+id+'=(()=>{\n'+s+'\nreturn {'+exports.join(',')+'};\n})();');
 visiting.delete(file);
 modules.set(file,{id,exports});
 return modules.get(file);
}
let html=images(read('public/index.html','utf8'));
const styles=[],entries=[];
html=html.replace(/<link rel="stylesheet" href="\/([\w.-]+)\?[^"]+">/g,(_,file)=>{
 styles.push(read('public/'+file,'utf8'));return '';
}).replace(/<script (?:type="module" )?src="\/([\w.-]+)\?[^"]+"(?: type="module")?><\/script>/g,(_,file)=>{
 entries.push(file);link(file);return '';
});
assert.deepEqual(entries,['app.js','artist-listening-trend.mjs','wasp-marque-home.mjs']);
assert.equal(styles.length,3);
const css=styles.join('\n').replace(/^@import url\('([^']+)'\);/gm,(_,href)=>{
 html=html.replace('</head>','<link rel="stylesheet" media="print" onload="this.media=\'all\'" href="'+href+'">\n</head>');
 return '';
});
// Older embedded Chromium parses nullish coalescing but lacks logical assignment.
const bundle=parts.join('\n')
 .replaceAll('item.type ||= releasesType(t);','if(!item.type)item.type=releasesType(t);')
 .replaceAll('partial ||= source.partial;','if(!partial)partial=source.partial;')
 .replaceAll('mine[mk] ??= {}','mine[mk] ?? (mine[mk]={})')
 .replaceAll('mine[key]??={}','mine[key] ?? (mine[key]={})');
execFileSync(process.execPath,['--input-type=module','--check'],{input:bundle});
const js=asset('startup','js',bundle),style=asset('startup','css',css);
const head=`<script>
window.__waspDelivery={mode:'bundle',modules:${modules.size}};
function waspOriginal(){
 const target=new URL(location.href);
 if(target.searchParams.get('wasp_assets')==='0')return;
 target.searchParams.set('wasp_assets','0');
 location.replace(target.href);
}
document.addEventListener('error',event=>{
 const el=event.target;
 if(el?.tagName!=='IMG')return;
 const src=el.getAttribute('src');
 if(src==='${singer}')el.src='/nav-icons/singer.gif';
 if(src==='${logo}')el.src='/wasp-icon.png';
},true);
</script>
<link rel="modulepreload" href="${js}">
<link rel="stylesheet" href="${style}" onerror="waspOriginal()">
`;
html=html.replace(/<meta name="viewport".*>/,line=>line+'\n'+head)
 .replace('</body>',`<script type="module" src="${js}" onerror="waspOriginal()"></script>\n</body>`);
assert(html.includes('src="'+js+'"'));
write('src/frontend-manifest.js','// Generated by scripts/build-frontend.mjs\nexport const files='+JSON.stringify(files,null,2)+';\nexport const shell='+JSON.stringify(html)+';\n');
console.log(modules.size,'startup modules',Object.keys(files));
