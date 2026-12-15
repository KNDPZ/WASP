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
  assert.equal(pkg.waspVersion, '18.9.5c');
  assert.equal(pkg.version, '18.9.5-c.0');
  assert.match(html, /WASP v18\.9\.5c/);
  assert.match(html, /app\.js\?v=18\.9\.5c/);
});
test('artist sorter remains installed', () => {
  assert.match(js, /WASP_ARTIST_SORT_V1895B/);
  assert.match(js, /artists-sort\.mjs\?v=18\.9\.5c/);
});
