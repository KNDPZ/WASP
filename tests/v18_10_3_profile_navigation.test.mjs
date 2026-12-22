import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const app=file('public/app.js'), profile=file('public/social-profile.mjs'), settings=file('public/account-settings.html'), page=file('public/index.html'),style=file('public/style.css');

test('Profile is the main index route, replacing Account settings in the sidebar',()=>{
  assert.match(app,/profile: "Profile"/);assert.match(app,/if \(a === "profile"\)/);
  assert.match(app,/renderProfileWorkspace\(section,publicId\)/);
  assert.match(page,/id="accountSettingsLink" href="#profile" data-account-route="bio">Bio/);
});
test('There is no popup account settings viewer',()=>{
  assert.doesNotMatch(page,/<dialog id="accountSettingsDialog"/);
  assert.doesNotMatch(app,/\.showModal\(\).*accountSettingsDialog|openAccountSettings\(/);
});
test('Avatar editor only appears in account settings and Bio retains display avatar',()=>{
  const bio=profile.split('export async function renderBioProfile')[1].split('export async function renderSocialProfileSettings')[0];
  const account=profile.split('export async function renderSocialProfileSettings')[1].split('function publicProfileMarkup')[0];
  assert.match(bio,/social-avatar-large/);assert.doesNotMatch(bio,/socialPhotoFile|socialRemovePhoto/);
  assert.match(account,/socialPhotoFile/);assert.match(account,/socialRemovePhoto/);
  assert.match(account,/image\/jpeg/);assert.match(account,/2\*1024\*1024/);
});
test('Profile settings include section tabs and direct playlist settings route',()=>{
  for(const tab of ['bio','discover','account','connections','playlists'])assert.ok(settings.includes(`data-settings-tab="${tab}"`));
  assert.match(settings,/href="#user\/private"/);assert.match(settings,/data-profile-logout/);
});
test('Login and registration land at profile without resetting the player',()=>{
  assert.match(app,/location\.hash="#profile"/);assert.match(app,/location\.hash='#profile'/);
  assert.doesNotMatch(app,/location\.reload\(\)/);
  assert.match(app,/async function logOutWithoutReload\(/);
});
test('Public playlist owner opens Find Users within #profile route',()=>{
  assert.match(app,/return '#profile\/'\+enc\(p\.user_id\)/);
  assert.match(app,/const section=publicId\?'discover'/);
  assert.match(profile,/selectedUserId/);assert.match(profile,/location\.hash='#profile\/'/);
});
test('Private profile editing uses owner API; guest profile uses public filtered API',()=>{
  assert.match(profile,/fetch\('\/api\/social\/me'/);
  assert.match(profile,/fetch\('\/api\/social\/profiles\/'/);
  assert.match(app,/if\(!me\.authenticated\)/);
});
test('Profile preserves mounted #audio and sidebar links',()=>{
  assert.match(page,/<audio id="audio"/);assert.match(style,/social-inpage-layout/);
  assert.match(app,/mount\.replaceChildren\(accountSettingsTemplate\.cloneNode\(true\)\)/);
  assert.doesNotMatch(app,/audio\.pause\(\).*logOutWithoutReload/);
});
test('Updated featured sample is ten slides with playlists and social first',()=>{
  const admin=file('public/admin.js'),sample=admin.split('const SAMPLE_FEATURED = `')[1].split('`;')[0];
  assert.equal((sample.match(/class="slide s\d+/g)||[]).length,10);
  assert.ok(sample.indexOf('YOUR MUSIC. YOUR PLAYLISTS.')<sample.indexOf('FIND YOUR PEOPLE IN THE HIVE.'));
});
