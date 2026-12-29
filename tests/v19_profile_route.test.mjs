import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const part=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));
const code=part('function isGuestPublicProfileRoute(', '// Left menu')+part('function render() {','function renderPage()')+'\nrender();';
function check(arg,authenticated,ready=true){
 const calls=[];
 const state={bootPending:false,loadingCatalogue:false,fastHomeActive:true,accountStateReady:ready,
  currentAccount:{authenticated},location:{hash:'#profile/'+arg},parse:()=>({a:'profile',arg}),dec:decodeURIComponent,
  startup:{add:(step,result)=>calls.push(result)},renderPage:()=>calls.push('page'),
  renderNav(){},renderSub(){},noView(){},$:()=>({}),enableFullLibrary:()=>assert.fail('full catalogue')};
 runInNewContext(code,state);
 return [calls,state.location.hash];
}
test('signed-in profile tabs use an independent workspace',()=>{
 for(const arg of ['','bio','discover','account','connections'])
  assert.deepEqual(check(arg,true)[0],['bounded-workspace','page']);
});
test('guest discovery and public links stay bounded, private routes stay closed',()=>{
 for(const arg of ['discover','00000000-0000-0000-0000-000000000001'])
  assert.deepEqual(check(arg,false)[0],['bounded-workspace','page']);
 for(const arg of ['','account','connections']){
  assert.deepEqual(check(arg,false),[[],'#home']);
  assert.deepEqual(check(arg,false,false),[[],'#profile/'+arg]);
 }
});
