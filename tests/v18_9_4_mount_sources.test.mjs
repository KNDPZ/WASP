import assert from 'node:assert/strict';
import test from 'node:test';
import {parseMountSourceMap,mountSourcesForRoots} from '../docker/mount-sources.mjs';
test('maps real sources exactly to registered roots',()=>{
 const raw=JSON.stringify({'/music':'/DATA/AppData/wasp/music-merged','/music2':'/media/faspeed120/dmx-manual','/unused':'/tmp/foo'});
 assert.deepEqual({...mountSourcesForRoots(['/music','/music2'],raw)},{'/music':'/DATA/AppData/wasp/music-merged','/music2':'/media/faspeed120/dmx-manual'});
});
test('invalid JSON and disallowed sources do not leak into response',()=>{
 assert.deepEqual({...parseMountSourceMap('not json')},{});
 const parsed=parseMountSourceMap(JSON.stringify({'/music':'relative/path','/music2':'/media/valid','/bad\n':'/valid'}));
 assert.deepEqual({...parsed},{'/music2':'/media/valid'});
});
test('unknown mounted roots are never assigned guessed paths',()=>{
 assert.deepEqual({...mountSourcesForRoots(['/music4'],'{"/music":"/somewhere"}')},{});
});
