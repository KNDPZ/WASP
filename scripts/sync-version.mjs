// WASP release-version synchronizer. Run during both source build and after
// Docker copies /public. Does not change any application routes or data.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';

const root=process.cwd();
const metadata=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8'));
const version=String(metadata.waspVersion||metadata.version||'');
const label=String(metadata.waspReleaseLabel||'');
if(!/^\d+\.\d+\.\d+(?:[a-z][0-9]*)?$/.test(version)||!label||/['"<>\r\n]/.test(label)){
 throw Error('Invalid package.json version / waspReleaseLabel; build stopped');
}

function update(file,replace,labelForCheck){
 const path=resolve(root,file);
 if(!existsSync(path)){console.log('Version sync deferred (file not copied yet):',file);return;}
 const before=readFileSync(path,'utf8');
 const after=replace(before);
 if(after===null)throw Error('Version sync could not find expected anchors in '+file);
 if(after!==before)writeFileSync(path,after);
 console.log('WASP v'+version+' version synced:',file);
}

update('src/index.js',(before)=>{
 const pattern=/^const BUILD_VERSION\s*=\s*['"][^'"\r\n]*['"];?\r?\nconst BUILD_LABEL\s*=\s*['"][^'"\r\n]*['"];?/m;
 if(!pattern.test(before))return null;
 return before.replace(pattern,`const BUILD_VERSION = "${version}";\nconst BUILD_LABEL = "${label}";`);
});

update('src/v19-performance.js',(before)=>{
 const pattern=/release: '[0-9]+\.[0-9]+\.[0-9]+(?:[a-z][0-9]*)?'/;
 return pattern.test(before)?before.replace(pattern,`release: '${version}'`):null;
});
update('src/v19-activation.js',(before)=>{
 const pattern=/release:'[0-9]+\.[0-9]+\.[0-9]+(?:[a-z][0-9]*)?'/;
 return pattern.test(before)?before.replace(pattern,`release:'${version}'`):null;
});

update('src/mobile-bridge.js',(before)=>{
 const pattern=/^const WASP_VERSION = ['"][^'"\r\n]+['"];?/m;
 if(!pattern.test(before))return null;
 return before.replace(pattern,`const WASP_VERSION = '${version}';`);
});

update('public/index.html',(before)=>{
 const start=before.indexOf('id="sidebarRelease"');
 const stop=before.indexOf('id="sidebarCredits"',start);
 if(start<0||stop<start)return null;
 const first=before.slice(0,start);
 const section=before.slice(start,stop);
 const last=before.slice(stop);
 const release=/WASP v\d+\.\d+\.\d+(?:[a-z][0-9]*)?(?:\s*[·—-]\s*[^<"\r\n]*)?/g;
 if(!release.test(section))return null;
 const updated=section.replace(release,'WASP v'+version+' — '+label);
 return bumpAssetVersion(first+updated+last);
});

update('public/admin.html',(before)=>{
 if(!before.includes('id="adminBuild"'))return null;
 return bumpAssetVersion(before);
});

update('public/telemetry.html',(before)=>bumpAssetVersion(before));

update('public/app.js',(before)=>{
 // Keep the browser version validator compatible with letter-suffixed hotfixes.
 const old="if(!/^\\d+\\.\\d+\\.\\d+$/.test(String(build.version||'')))return;";
 const replacement="if(!/^\\d+\\.\\d+\\.\\d+(?:[a-z][0-9]*)?$/.test(String(build.version||'')))return;";
 let after=before.includes(old)?before.replace(old,replacement):before;
 // The artist merge and sort browser modules are imported with explicit URLs.
 // Bump all of them so no stale cached script survives an upgrade.
 after=after.replace(/(from\s+['"]\/(?:artists-sort|artist-merges|artist-name|playlist-rail)\.mjs\?v=)[^'"\s]+/g,(_,prefix)=>prefix+version);
 // Bump the Fast Home and performance helper modules with the same build.
 after=after.replace(/(from\s+['"]\/(?:v19-collections|v19-network|v19-resilience|v19-fast-home|v19-delta|wasp-startup-performance)\.mjs\?v=)[^'"\s]+/g,(_,prefix)=>prefix+version);
 // The social UI loads lazily, so keep its URL synchronized too.
 after=after.replace(/(import\(['"]\/social-profile\.mjs\?v=)[^'"\s]+/g,(_,prefix)=>prefix+version);
 return after;
});

update('public/v19-fast-home.mjs',before=>before.replace(/(v19-delta\.mjs\?v=)[^'"]+/g,(_,prefix)=>prefix+version));
function bumpAssetVersion(input){
 // Only top-level HTML asset URLs. Never rewrite music or external URLs.
 return input.replace(/((?:href|src)="\/(?:style\.css|app\.js|admin\.js|wasp-marque(?:-home|-admin|-config)?\.(?:mjs|css)|artist-listening-trend\.(?:css|mjs)|telemetry\.css|telemetry-view\.js|admin-mount-locations\.mjs)\?v=)[^"&]+/g,(_,prefix)=>prefix+version);
}

update('public/wasp-marque-home.mjs',before=>before.replace(/((?:v19-network|v19-fast-home)\.mjs\?v=)[^'"]+/g,(_,prefix)=>prefix+version));
