import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const js = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
test('only full catalogue receives 240-second ceiling', () => {
  assert.match(js, /fullCatalogue\s*=\s*\/\^\\\/api\\\/tracks/);
  assert.match(js, /timeoutMs\s*=\s*fullCatalogue\s*\?\s*240000\s*:\s*20000/);
  assert.match(js, /setTimeout\(\(\) => ctrl\.abort\(\), timeoutMs\)/);
});
test('release label and browser version are synchronized', () => {
  assert.match(pkg.waspVersion, /^\d+\.\d+\.\d+(?:[a-z][0-9]*)?$/);
  assert.equal(pkg.version, pkg.waspVersion);
  assert.ok(html.includes('WASP v'+pkg.waspVersion));
  assert.ok(html.includes('app.js?v='+pkg.waspVersion));
});
test('artist sorter remains installed', () => {
  assert.match(js, /WASP_ARTIST_SORT_V1895B/);
  assert.ok(js.includes('artists-sort.mjs?v='+pkg.waspVersion));
});
