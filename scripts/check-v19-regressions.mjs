// v19.0.0 release safety gate: run the entire native Node test suite and
// reject failures not present on the reviewed v18.10.5c baseline.
// Legacy baseline failures remain visible and cannot be mistaken for success.
import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
const root=process.cwd();
const fixtures=JSON.parse(readFileSync(resolve(root,'tests/v19_0_0_known_failures.json'),'utf8'));
const tests=readdirSync(resolve(root,'tests')).filter(x=>x.endsWith('.test.mjs')).sort().map(x=>'tests/'+x);
const res=spawnSync(process.execPath,['--test',...tests],{
  cwd:root,encoding:'utf8',maxBuffer:16*1024*1024,timeout:180000
});
const output=(res.stdout||'')+'\n'+(res.stderr||'');
const failures=[...output.matchAll(/^not ok \d+ - (.+)$/gm)].map(m=>m[1].trim());
const known=new Set(fixtures.knownFailureNames);
const unexpected=failures.filter(x=>!known.has(x));
const expectedFailures=failures.filter(x=>known.has(x));
const result=Object.fromEntries([...output.matchAll(/^# (tests|pass|fail) (\d+)$/gm)].map(x=>[x[1],Number(x[2])]));
console.log('WASP v19.0.0 test regression gate');
console.log('Source baseline:',fixtures.baseline,'| expected known failures:',known.size);
console.log('Tests:',result.tests??'unknown','passed:',result.pass??'unknown','failed:',result.fail??'unknown');
console.log('Legacy failures still present:',expectedFailures.length);
for(const x of expectedFailures)console.log('  KNOWN:',x);
if(unexpected.length){for(const x of unexpected)console.error('  NEW FAILURE:',x);}
if(!('tests' in result)||res.error||res.signal){
  console.error('Full regression test runner failed:',res.error?.message||res.signal||'summary missing');process.exit(1);
}
// All failures must have been pre-classified on the old baseline. Newly
// introduced test failures, including v19 tests, always fail the gate.
if(result.fail!==failures.length||unexpected.length){
  console.error('FAIL: unsafe or unexplained regression, do not deploy.');process.exit(1);
}
console.log('PASS (relative to baseline only). The known legacy failures are NOT resolved.');
