// Keep the reviewed failure list fixed. Never infer success from a child exit alone.
import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
const fixtures=JSON.parse(readFileSync('tests/v19_0_0_known_failures.json','utf8'));
const tests=readdirSync('tests').filter(x=>x.endsWith('.test.mjs')).sort().map(x=>'tests/'+x);
if(!tests.length)throw Error('No test files found');
console.log('WASP v19 regression gate',process.version,tests.length,'test files');
console.log('Source baseline:',fixtures.baseline);
const run=spawnSync(process.execPath,[
 '--import','./scripts/v19-offline-test-guard.mjs','--test','--test-reporter=tap',
 '--test-timeout=30000',...tests
],{encoding:'utf8',maxBuffer:32*1024*1024,timeout:300000});
const tap=run.stdout||'';
const result=Object.fromEntries([...tap.matchAll(/^# (tests|pass|fail|cancelled|skipped|todo) (\d+)\r?$/gm)]
 .map(m=>[m[1],Number(m[2])]));
const known=new Set(fixtures.knownFailureNames);
const seen=new Set(),unexpected=[];
const failures=[...tap.matchAll(/^not ok \d+ - (.+)$/gm)];
for(const row of failures){
 const name=row[1].trim();
 if(known.has(name)&&!seen.has(name))seen.add(name);
 else unexpected.push(row);
}
console.log('Summary:',JSON.stringify(result));
console.log('Legacy failures:',seen.size,'of',known.size,'| NEW:',unexpected.length);
for(const name of seen)console.log('  KNOWN:',name);
const problems=[];
if(run.error||run.signal)problems.push(run.error?.message||run.signal);
if(!result.tests||result.tests!==result.pass+result.fail+result.skipped+result.todo||
   result.cancelled!==0||result.fail!==failures.length)
 problems.push('Incomplete TAP results or inconsistent totals. Parsed failures: '+failures.length);
if(run.status!==(result.fail?1:0))problems.push('Unexpected runner status '+run.status);
for(const row of unexpected){
 const detail=tap.slice(row.index,row.index+3000).split('\n  ...')[0];
 console.log('NEW FAILURE:',row[1]);
 // Keep output short even when an assertion includes an entire source file.
 for(const line of detail.split('\n').slice(1,17))console.log('  |',line.slice(0,250));
 problems.push(row[1]);
}
if(problems.length){
 if(!unexpected.length)console.log('Runner diagnostics:',(run.stderr||tap.slice(-900)).slice(0,900));
 console.log('FAIL: '+problems.join(' | '));
 process.exitCode=1;
}else console.log('PASS relative to baseline only. Known failures remain unresolved.');
