"""Anonymous read-only staging check for the existing ZimaOS stack."""
import argparse
import json
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

if not __debug__:
    raise RuntimeError('Use normal Python mode')
args = argparse.ArgumentParser()
args.add_argument('mode', choices=('off', 'on'))
args.add_argument('--base', default='http://127.0.0.1:80')
opt = args.parse_args()
client = build_opener(NoRedirect)
def get(path, **params):
    target = opt.base.rstrip('/')+'/api/v19/'+path
    if params:
        target += '?' + urlencode(params)
    with client.open(target, timeout=30) as response:
        if path == 'collection':
            cache = response.headers.get('Cache-Control','').lower()
            assert 'private' in cache and 'no-store' in cache
        return json.load(response)

def denied(**params):
    try:
        get('collection', **params)
    except HTTPError as exc:
        assert exc.code == 404, exc.code
        return
    raise AssertionError('Unexpected access')

status = get('status')
cap = get('capabilities')['resources']
assert status['release'] == '19.3.1h3' and status['forceLegacy'] is False
assert status.get('profileRoutePatch') == 1, 'Profile patch missing'
print('Profile route patch 1')
assert status['dockerCatalogueCacheBypass'] is True
for flag in ('fastHome','indexedSearch','progressiveBrowse','progressiveGroups',
             'progressiveDetails','hiveSearch','browserDeltaCache','networkPolish',
             'fastHomeResilience','frontendAssets','peerBackoff','queryApis','searchApis'):
    assert status['features'][flag]['enabled'], flag
on = opt.mode == 'on'
assert status['features']['collections']['enabled'] is on
assert cap.get('collections',False) is on
assert all(cap[k] for k in ('hiveSearch','browserDeltaCache','fastHome'))
hive = get('hive-search', q='love', limit=25)
assert 0 < len(hive['items']) <= 25
print('HIVE indexed peers',hive['indexedPeers'])
if not on:
    denied(scope='server')
else:
    denied(scope='mine', id='anonymous-check')
    for scope in ('server','users','peer'):
        cards = get('collection',scope=scope)
        assert len(cards['items']) <= 10 and all(len(c['preview']) <= 9 for c in cards['items'])
        print(scope,'first page',len(cards['items']))
        if not cards['items']:
            assert scope != 'server'
            print('SKIP empty scope',scope)
            continue
        card = max(cards['items'], key=lambda p:p['track_count'])
        offset = 0
        token = ''
        for number in range(2):
            data = get('collection',scope='detail',id=card['id'],offset=offset,token=token)
            assert data['playlist']['id'] == card['id']
            assert not token or token == data['token']
            count = len(data['items'])+data['unavailable']
            assert count == min(50,card['track_count']-offset)
            print(scope,'page',number+1,'visible',len(data['items']),'unavailable',data['unavailable'])
            if not data['hasMore']:
                break
            assert data['next'] == offset+50
            offset,token = data['next'],data['token']
print('PASS 19.3.1h3 collections',opt.mode)
