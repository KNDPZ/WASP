"""Read-only rich detail staging checks on the ZimaOS instance."""
import argparse
import json
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

if not __debug__:
    raise RuntimeError('Use Python without -O')
parser = argparse.ArgumentParser()
parser.add_argument('mode', choices=['on','off'])
parser.add_argument('--base', default='http://127.0.0.1:80')
opt = parser.parse_args()
client = build_opener(NoRedirect)
def get(path, **params):
    url = opt.base.rstrip('/')+'/api/v19/'+path
    if params:
        url += '?' + urlencode(params)
    with client.open(url, timeout=25) as r:
        if path == 'rich-detail':
            assert 'no-store' in r.headers.get('Cache-Control','')
        return json.load(r)

s = get('status')
cap = get('capabilities')['resources']
on = opt.mode == 'on'
assert s['release'] == '19.3.1h1' and not s['forceLegacy']
assert s['profileRoutePatch'] == 1 and s['dockerCatalogueCacheBypass']
for name in ['fastHome','progressiveDetails','collections','hiveSearch','browserDeltaCache','frontendAssets','peerBackoff']:
    assert s['features'][name]['enabled'], name
assert s['features']['richDetails']['enabled'] is on
assert cap.get('richDetails',False) is on
if not on:
    try:
        get('rich-detail', artist='Test')
    except HTTPError as exc:
        assert exc.code == 404, exc.code
    else:
        raise AssertionError('Expected disabled endpoint')
else:
    sample = get('tracks',limit=25)['items']
    t = next(t for t in sample if t.get('artist') and t.get('album'))
    for scope in ['artist','album']:
        params = {'artist': t['artist']}
        if scope == 'album':
            params['album'] = t['album']
        seen = set()
        for page in range(2):
            start = time.perf_counter()
            result = get('rich-detail', **params)
            rows = result['items']
            assert len(rows) <= 100 and result['token']
            if page:
                assert params['token'] == result['token']
            for row in rows:
                assert row['id'] not in seen and not row.get('delist_hidden')
                seen.add(row['id'])
            print(scope, page+1, 'visible',len(rows),'indexed peers',result['indexedPeers'],
                  'ms',round((time.perf_counter()-start)*1000,1))
            if result['next'] is None:
                break
            assert result['next'] == (page+1)*100
            params.update(offset=result['next'],token=result['token'])
        assert seen, 'No visible tracks for sample'
print('PASS 19.3.1h1 rich details',opt.mode)
