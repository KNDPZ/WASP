import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountedMergerfs,checkMusicPool} from '../docker/music-pool.mjs';
const mountinfo=`101 32 0:123 / /music rw,relatime - fuse.mergerfs /DATA/AppData/wasp/music-merged rw,user_id=0\n`;
const regular={isFile:()=>true,isSymbolicLink:()=>false};
function mockFs({mount=mountinfo,original='WASP_POOL_ORIGINAL_v1\n',archive='WASP_POOL_ARCHIVE_v1\n'}={}){
 return {
  async readFile(p){
   if(p==='/proc/self/mountinfo')return mount;
   if(p==='/music/.wasp-pool-original')return original;
   if(p==='/music/.wasp-pool-archive')return archive;
   throw Error('No such file');
  },
  async lstat(){return regular;}
 };
}
test('mergerfs mountinfo recognizes an exact /music mount and refuses ordinary bind mounts',()=>{
 assert.equal(mountedMergerfs(mountinfo),true);
 assert.equal(mountedMergerfs(mountinfo.replace('fuse.mergerfs','ext4')),false);
 assert.equal(mountedMergerfs(mountinfo.replace(' /music ',' /music2 ')),false);
 assert.equal(mountedMergerfs('invalid'),false);
});
test('safety check defaults off for existing WASP deployments',async()=>{
 const ok=await checkMusicPool({enabled:false,fsApi:{readFile(){throw Error('should not read');}}});
 assert.deepEqual(ok,{ok:true,enabled:false});
});
test('opt-in guard permits scanning only when mergerfs and both branch markers are present',async()=>{
 assert.equal((await checkMusicPool({enabled:true,fsApi:mockFs()})).ok,true);
 assert.equal((await checkMusicPool({enabled:true,fsApi:mockFs({mount:mountinfo.replace('fuse.mergerfs','btrfs')})})).ok,false);
 assert.equal((await checkMusicPool({enabled:true,fsApi:mockFs({archive:'not mounted'})})).ok,false);
 assert.equal((await checkMusicPool({enabled:true,fsApi:{...mockFs(),lstat(){throw Error('ENOENT');}}})).ok,false);
});
test('scanner rejects missing pool before baselining or pruning and hash scan aborts',()=>{
 const gateway=readFileSync(new URL('../docker/gateway.mjs',import.meta.url),'utf8');
 const compose=readFileSync(new URL('../docker-compose.yml',import.meta.url),'utf8');
 assert.match(gateway,/if\(!pool\.ok\)\{[\s\S]*?scanning=false;[\s\S]*?return false;/);
 assert.ok(gateway.indexOf('const pool=await checkMusicPool()')<gateway.indexOf('const found=scanBaseline'));
 assert.match(gateway,/if\(!await scan\(\)\)throw Error\('Folder scan blocked by missing music storage/);
 assert.match(compose,/WASP_MUSIC_POOL_REQUIRED: \$\{WASP_MUSIC_POOL_REQUIRED:-0\}/);
 assert.match(compose,/\$\{MUSIC4_FOLDER:-wasp-v16-empty-music4\}:\/music4/);
});
