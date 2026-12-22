import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const html=read('public/index.html'), js=read('public/app.js'), css=read('public/style.css'), profile=read('public/social-profile.mjs');

test('six menu controls use in-page profile routes and live user playlist management',()=>{
 const nav=html.match(/<nav class="account-drop hidden" id="accountDrop"[\s\S]*?<\/nav>/)?.[0];
 assert.ok(nav);
 const links=[...nav.matchAll(/href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(m=>[m[1],m[2]]);
 assert.deepEqual(links,[
 ['#profile','Bio'],['#profile/discover','Find users'],['#profile/account','Account settings'],
 ['#profile/connections','Publish &amp; connection'],['#user/private','Playlist settings']
 ]);
 assert.match(nav,/id="userLogout">Log Out<\/button>/);
 assert.doesNotMatch(nav,/\b(?:My playlists|Public playlists)<\/a>/);
});
test('top-right account control uses the active profile avatar, with guest fallback',()=>{
 assert.match(html,/id="accountAvatarImage" alt="" hidden/);
 assert.match(html,/id="accountAvatarFallback"/);
 assert.match(css,/\.account-avatar img\{[^}]*object-fit:cover/);
 assert.match(js,/fetch\('\/api\/social\/me',\{cache:'no-store'\}\)/);
 assert.match(js,/headerAvatarOwner===owner/);
 assert.match(js,/headerAvatarRequest/);
 assert.match(js,/\^\\\/social\\\/avatar/);
});
test('a successful picture upload or delete refreshes the header thumbnail',()=>{
 const events=profile.match(/new Event\('wasp:profile-photo-changed'\)/g)||[];
 assert.equal(events.length,2);
 assert.match(js,/window\.addEventListener\('wasp:profile-photo-changed',\(\)=>void refreshAccountAvatar\(true\)\)/);
});
test('desktop hover, keyboard focus, and touch clicks open accessible account dropdown',()=>{
 assert.match(js,/addEventListener\('mouseenter'/);
 assert.match(js,/addEventListener\('focusin'/);
 assert.match(js,/addEventListener\('focusout'/);
 assert.match(js,/addEventListener\('keydown',e=>\{if\(e\.key==='Escape'\)closeAccountMenu\(\);\}\)/);
 assert.match(html,/aria-expanded="false" aria-controls="accountDrop"/);
 assert.match(js,/matchMedia\('\(hover:hover\) and \(pointer:fine\)'\)/);
 assert.match(js,/setAccountMenuOpen\(\$\("#accountDrop"\)\.classList\.contains\('hidden'\)\)/);
});
test('menu highlights the active route and navigates without full-page reload',()=>{
 assert.match(css,/\.account-drop a\[aria-current="page"\]/);
 assert.match(js,/function syncAccountMenuRoute\(/);
 assert.match(js,/location\.hash='#profile'/);
 assert.doesNotMatch(js,/location\.reload\(\)/);
 assert.match(js,/\$\("#userLogout"\)\.onclick=\(\)=>void logOutWithoutReload\(\)/);
});
