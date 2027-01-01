"""Public Radio staging probe. Top songs may refresh the aggregate cache."""
import argparse
import json
from urllib.request import build_opener, HTTPRedirectHandler

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

if not __debug__:
    raise RuntimeError('Run without -O')
parser = argparse.ArgumentParser()
parser.add_argument('mode', choices=['off','on'])
parser.add_argument('--base', default='http://127.0.0.1:80')
args=parser.parse_args()
base=args.base.rstrip('/')
client=build_opener(NoRedirect)
def get(path):
    with client.open(base+path,timeout=30) as r:
        assert r.status==200, (path,r.status)
        return json.load(r)

status=get('/api/v19/status')
assert status['release']==get('/api/version')['version']=='19.3.1i'
from urllib.error import HTTPError
on=args.mode=='on'
from urllib.parse import urlencode
from time import perf_counter
assert status['features']['radio']['enabled'] is on
assert bool(get('/api/v19/capabilities')['resources'].get('radio')) is on
def station(**params):
    start=perf_counter()
    data=get('/api/v19/radio?'+urlencode(params))
    items=data['items']
    print(params['mode'],len(items),'visible',round((perf_counter()-start)*1000,1),'ms')
    if params['mode']!='genres':
        ids=[item['id'] for item in items]
        assert len(ids)==len(set(ids))<=params.get('count',20)
        assert all(not t.get('delisted') and not t.get('peer_offline') for t in items)
        for t in items:
            if t.get('origin'):
                assert t['id']==t['origin']+'|'+t['remote_id']
    return items
if on:
    rows=station(mode='random',count=20)
    assert rows,'No eligible tracks'
    assert station(mode='artist',artist=rows[0]['artist'],count=10)
    tags=station(mode='genres')
    if tags:
        station(mode='genre',genres=json.dumps(tags[:1]),count=20)
    else:
        print('SKIP genre selection, no tag data')
    station(mode='decade',decade=1980,count=20)
    station(mode='top',count=20)
try:
    get('/api/v19/radio?mode=random&count=101')
except HTTPError as error:
    assert error.code==(400 if on else 404),error.code
else:
    raise AssertionError('Invalid or disabled request accepted')
print('PASS 19.3.1i radio',args.mode)
