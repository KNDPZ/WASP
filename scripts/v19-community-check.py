"""Read-only guest acceptance probe for WASP 19.3.1h3."""
import argparse
import hashlib
import json
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import urlopen

parser = argparse.ArgumentParser()
parser.add_argument('--base', default='http://127.0.0.1:80')
parser.add_argument('--expect-push',action='store_true')
args=parser.parse_args()
base=args.base.rstrip('/')
def get(path):
    with urlopen(base + path, timeout=30) as response:
        return json.load(response)
if not __debug__:
    raise RuntimeError('Run without -O')
assert get('/api/version')['version'] == '19.3.1h3'
ads = get('/api/ads/guest')
print('Guest ad delivery enabled', ads['enabled'], 'placements', ads['slots'])
with urlopen(base+'/sw.js',timeout=30) as r:
    assert 'javascript' in r.headers.get('Content-Type','')
    assert 'no-store' in r.headers.get('Cache-Control','')
    active=r.headers.get('X-WASP-Worker')=='provider'
    assert active==ads['worker']
    raw=r.read()
    print('Provider worker active',active,'bytes',len(raw),'SHA256',hashlib.sha256(raw).hexdigest())
with urlopen(base+'/',timeout=30) as r:
    html=r.read()
    head=b'<meta name="wasp-guest-head" content="active">' in html
    assert head==(ads['headSlot']>=0)
    print('Guest head placement',head)
if args.expect_push:
    assert active and head and b'<head><script ' in html, 'Enable guest ads, upload sw.js and select Guest page head on Push'
try:
    get('/api/admin/ads')
except HTTPError as error:
    assert error.code in (401, 403)
else:
    raise RuntimeError('Anonymous admin settings request succeeded')
top = get('/api/social/contributors')['users']
counts = [row['public_playlists'] for row in top]
assert len(top)<=30 and counts==sorted(counts, reverse=True) and all(n>0 for n in counts)
print('Ranked contributors', len(top))
if top and len(top[0]['username'])>=2:
    matches = get('/api/social/users?'+urlencode({'query': top[0]['username']}))['users']
    if not any(row['id']==top[0]['id'] for row in matches):
        print('Check contributor search manually, including the 25-result limit')
page = get('/api/v19/collection?scope=server')
cards = list(page['items'])
if page['hasMore']:
    cards += get('/api/v19/collection?' + urlencode({'scope':'server','offset':page['next'],'token':page['token']}))['items']
dates = [int(row.get('created_at') or 0) for row in cards]
assert dates == sorted(dates, reverse=True)
print('Chronologically ordered cards',len(cards),'user cards',sum(p.get('kind')=='user' for p in cards))
print('PASS 19.3.1h3 guest endpoints')
