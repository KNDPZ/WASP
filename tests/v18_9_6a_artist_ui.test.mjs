import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validBioBase} from '../src/bioscrapper-integration.js';
const source=rel=>readFileSync(new URL('../'+rel,import.meta.url),'utf8');
const api=source('src/index.js'),app=source('public/app.js'),css=source('public/style.css');
const admin=source('public/admin.html'),adminJS=source('public/admin.js'),index=source('public/index.html');
test('HTTPS and LAN HTTP origins remain valid, public plaintext and credentials are rejected',()=>{
 assert.equal(validBioBase('https://bio.example.com/'),'https://bio.example.com');
 assert.equal(validBioBase('http://192.168.1.38:8787/'),'http://192.168.1.38:8787');
 assert.throws(()=>validBioBase('http://public.example.com/'));
 assert.throws(()=>validBioBase('https://user:secret@bio.example.com/'));
});
test('read API key stays behind admin routes; saved key takes precedence without echoing it',()=>{
 assert.match(api,/adminRoute && \(await sessionInfo\(req,env\)\)\?\.role!=='admin'/);
 assert.match(api,/settings\.bioscrapper_read_key\|\|env\.BIOSCRAPPER_API_KEY/);
 assert.match(api,/body\.remove_api_key/);
 assert.match(api,/DELETE FROM settings WHERE key='bioscrapper_read_key'/);
 assert.match(api,/key_configured:!!key/);
 assert.doesNotMatch(api,/return json\(\{[^\n]*api_key:key/);
 assert.ok(admin.includes('id="bioReadKey"')&&admin.includes('id="bioKeyReveal"')&&admin.includes('id="bioRemoveKey"'));
 assert.match(adminJS,/api_key:\$\('#bioReadKey'\)\.value\.trim\(\)/);
});
test('artist search has actionable popover, arrow-key navigation and Enter selection',()=>{
 assert.ok(index.includes('id="artistQuickResults"'));
 for(const token of ['artistQuickContext','drawArtistQuick','chooseArtistQuick','ArrowDown','ArrowUp','artist-quick-results'])assert.ok((app+css).includes(token));
 assert.ok(app.includes("location.hash='#artist/'+enc(match.name)"));
});
test('tag tiles show nine matches and preserve paginated #tag routing',()=>{
 assert.ok(app.includes('fetchArtistsByTag(tag,{limit:9})'));
 assert.ok(app.includes('items.map(s=>simTile(s))'));
 assert.ok(app.includes('href="#tag/${enc(tag)}"'));
 assert.ok(app.includes('tagPage(el,dec(tag)'));
 assert.ok(api.includes("'&limit='+limit+'&offset='+offset"));
 assert.ok(app.includes("const maxPage=Math.max(1,Math.ceil(total/60))"));
});
test('photo viewer hides external original link, keeps constant stage and subtle sides',()=>{
 assert.doesNotMatch(app,/a\.textContent='Original image page'/);
 assert.ok(css.includes('.bioscrapper-dialog{width:min(1050px,96vw)'));
 assert.ok(css.includes('.bioscrapper-gallery-stage{flex:1 1 0'));
 assert.ok(css.includes('background:rgba(15,20,18,.12)'));
 assert.ok(css.includes('object-fit:contain'));
});
test('biography uses full-width panel and release is consistent',()=>{
 assert.ok(css.includes('.artist-hero-details .apanel>.bio{max-width:none;width:100%'));
 const pkg=JSON.parse(source('package.json'));
 assert.equal(pkg.waspVersion,pkg.version);
 assert.ok(index.includes('WASP v'+pkg.version));
 assert.ok(source('public/app.js').includes('artists-sort.mjs?v='+pkg.version));
});
