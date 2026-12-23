import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fetchJsonBounded,cachedPeerTracks} from '../public/hive-startup.mjs';
import runningWorker from '../src/index.js';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const worker=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const admin=readFileSync(new URL('../public/admin.js',import.meta.url),'utf8');
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
test('cached HIVE catalogues use only currently registered peer origins',()=>{
 const peers=[{url:'https://a.example',name:'A',is_primary:true}];
 const snapshots=new Map([
 ['https://a.example',{synced_at:1,tracks:[{id:'one',title:'First'}]}],
 ['https://unregistered.example',{synced_at:1,tracks:[{id:'two',title:'Wrong'}]}]
 ]);
 const tracks=cachedPeerTracks(peers,snapshots);
 assert.equal(tracks.length,1);
 assert.equal(tracks[0].id,'https://a.example|one');
 assert.equal(tracks[0].remote_id,'one');
 assert.equal(tracks[0].cached_peer,true);
 assert.equal(tracks[0].peer_offline,true);
});
test('peer calls have an actual timeout and fail open when offline',async()=>{
 let signal;
 const missing=await fetchJsonBounded('https://offline.example',220,async(_url,options)=>{
  signal=options.signal;
  return await new Promise((_resolve,reject)=>{options.signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})),{once:true});});
 });
 assert.equal(missing,null);
 assert.equal(signal.aborted,true);
 const good=await fetchJsonBounded('/api/peer-catalogue',150,async()=>({ok:true,json:async()=>[{origin:'https://a.example'}]}));
 assert.equal(good.length,1);
});
test('initial loader waits for cached peer phase before revealing a ready library',()=>{
 const initial=app.slice(app.indexOf('async function load({'),app.indexOf('async function refreshRecentlyAdded'));
 assert.match(initial,/if\(background\)\{[\s\S]*?loadPeers\(localIds,peers\)/);
 assert.match(initial,/else\{[\s\S]*?cachedPeerTracks\(peers,peerSnapshots\)/);
 assert.match(initial,/window\.__waspBoot\?\.ready\(\);hideBoot\(\);schedulePostBootPeerRefresh\(\);/);
 assert.match(app,/readPeerRegistry\(1800\),readPeerSnapshots\(1800\)/);
 assert.match(app,/fetchJsonBounded\(via\+'\/api\/playlists'\+v,5000\)/);
 assert.match(app,/const \[peers\]=await Promise\.all\(/);
 assert.match(app,/Date\.now\(\)-peerRegistryReadAt<10000/);
 assert.match(app,/Date\.now\(\)-peerSnapshotsReadAt<10000/);
 assert.match(app,/restorePlaybackQueue\(\); \/\/ leaves the current playing queue intact/);
});
test('installed release comes from the running Worker and uses numeric versioning',()=>{
 assert.equal(pkg.version,'18.9.2');
 assert.match(worker,/const BUILD_VERSION = "18\.9\.2"/);
 assert.match(worker,/if\(path==='\/api\/version'&&m==='GET'\)/);
 assert.match(worker,/sha:deployedBuildSha/);
 assert.match(app,/fetch\('\/api\/version',\{cache:'no-store'\}\)/);
 assert.match(app,/node\.querySelectorAll\('\.sidebar-release-item'\)/);
 assert.match(admin,/v\.sha\?'/);
 assert.match(html,/WASP v18\.9\.2 — Persistent Playback Index/);
});

test('running Worker version endpoint works without D1 or R2 bindings',async()=>{
 const response=await runningWorker.fetch(new Request('https://local.invalid/api/version'),{},{});
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'no-store');
 const body=await response.json();
 assert.equal(body.version,'18.9.2');
 assert.match(body.label,/Persistent Playback Index/);
 assert.equal(body.sha,null);
});
