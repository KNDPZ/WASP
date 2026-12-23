import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('public/app.js'),css=read('public/style.css'),html=read('public/index.html'),profile=read('public/account-settings.html');
const routing=app.match(/function isGuestPublicProfileRoute\(route\)\{[\s\S]+?\n\}\nfunction requiresAccountSession\(route\)\{[\s\S]+?\n\}/)?.[0];
assert.ok(routing,'Guest-route implementation exists');
const ctx=vm.createContext({dec:decodeURIComponent});
vm.runInContext(routing,ctx);
const visit=(a,arg='')=>({a,arg});

test('public member profiles and Find Users are accessible to logged-out visitors',()=>{
  assert.equal(ctx.isGuestPublicProfileRoute(visit('profile','discover')),true);
  assert.equal(ctx.isGuestPublicProfileRoute(visit('profile','c303fe82-4601-45ed-968c-69ead8910f73')),true);
  assert.equal(ctx.requiresAccountSession(visit('profile','discover')),false);
  assert.equal(ctx.requiresAccountSession(visit('profile','c303fe82-4601-45ed-968c-69ead8910f73')),false);
  assert.equal(ctx.requiresAccountSession(visit('playlists')),false);
});

test('private routes and legacy personal profile require session',()=>{
  for(const route of [visit('profile'),visit('profile','account'),visit('profile','connections'),visit('profile','bio'),visit('user','private'),visit('user','public'),visit('userplaylist','123')]){
    assert.equal(ctx.requiresAccountSession(route),true,JSON.stringify(route));
  }
  assert.equal(ctx.isGuestPublicProfileRoute(visit('profile','../../../account')),false);
  assert.equal(ctx.isGuestPublicProfileRoute(visit('profile','not-a-member-id')),false);
});

test('desktop and mobile sidebar entries exclude Profile and My playlists for guests',()=>{
  assert.match(app,/entries\.filter\(\(\[k\]\) => !\['user','profile'\]\.includes\(k\) \|\| currentAccount\?\.authenticated\)/);
  assert.match(app,/if\(beforeAuth!==nowAuth\)/);
});

test('unauthenticated direct URL navigation redirects to Home with account initialization guard',()=>{
  assert.match(app,/if\(requiresAccountSession\(parse\(\)\)\)\{/);
  assert.match(app,/if\(!accountStateReady\)/);
  assert.match(app,/if\(!currentAccount\?\.authenticated\)\{\s*if\(location\.hash!=='#home'\)location\.hash='#home'/);
  assert.match(app,/accountStateReady=true/);
});

test('guest profile layout contains Find Users only and does not flash editing buttons',()=>{
  assert.match(profile,/data-settings-tab="discover"/);
  assert.match(app,/if\(tab\.dataset\.settingsTab!=='discover'\)tab\.remove\(\)/);
  assert.match(app,/if\(which!=='discover'\)\{\s*if\(location\.hash!=='#home'\)location\.hash='#home'/);
  assert.match(app,/shell\.querySelector\('\[data-profile-logout\]'\)\?\.remove\(\)/);
});

test('small-screen search input retains host width and username can truncate',()=>{
  assert.match(css, /\.app \.stick \.artist-search-host\{flex:1 1 0;min-width:clamp\(72px,28vw,140px\);max-width:none;width:auto\}/);
  assert.match(css,/\.app \.stick \.artist-search-host>#q\{[^}]*width:100%!important/);
  assert.match(css,/\.app \.stick \.account-menu\{[^}]*max-width:38vw/);
  assert.match(css,/\.app \.stick \.account-menu #gear \.whoami\{[^}]*text-overflow:ellipsis/);
  assert.match(html,/class="artist-search-host"/);
});

test('music element remains mounted when navigating in-page',()=>{
  assert.match(html,/<audio id="audio"/);
  assert.doesNotMatch(app,/location\.reload\(\)/);
  assert.match(app,/renderProfileWorkspace\(section,publicId\)/);
});
