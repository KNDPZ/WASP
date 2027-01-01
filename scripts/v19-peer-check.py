"""Read-only peer registry and HIVE staging checks."""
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
assert s['release'] == '19.3.1h3' and not s['forceLegacy']
assert s['profileRoutePatch'] == 1 and s['dockerCatalogueCacheBypass']
for name in ['fastHome','progressiveDetails','collections','hiveSearch','browserDeltaCache','frontendAssets','peerBackoff']:
    assert s['features'][name]['enabled'], name
assert s['features']['richDetails']['enabled']
assert s['features']['peerRecovery']['enabled'] is on
assert cap['hiveSearch'] and cap['collections'] and cap['richDetails']
with client.open(opt.base.rstrip('/')+'/api/network/peers',timeout=25) as r:
    peers=json.load(r)
assert isinstance(peers,list)
from collections import Counter
counts=Counter()
for p in peers:
    if on:
        health=p['health']
        assert health in ('healthy','unverified','stale','unavailable')
        assert p['online'] is (health=='healthy')
        if p['online']:
            assert p['last_ok'] >= (time.time()-86460)*1000
        counts[health]+=1
    else:
        assert 'health' not in p
result=get('hive-search',q='love',limit=25)
assert 0<=len(result['items'])<=25
print('Registry',len(peers),dict(counts),'HIVE indexed',result['indexedPeers'],'results',len(result['items']))
if not peers or not result['indexedPeers']:
    print('WARNING no active peer coverage. Check connectivity before acceptance.')
print('PASS',s['release'],'peer recovery configuration',opt.mode)
