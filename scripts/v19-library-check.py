"""Read-only staging checks for WASP v19.3.1h1. No credentials or writes."""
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
assert status['release']==get('/api/version')['version']=='19.3.1h1'
from urllib.error import HTTPError
on=args.mode=='on'
assert status['features']['instantLibrary']['enabled'] is on, status['features']['instantLibrary']
def rejected(path):
    try:
        get(path)
    except HTTPError as e:
        assert e.code==404, e.code
        return
    raise RuntimeError('Expected unavailable resource')
rejected('/api/v19/collection?scope=mine&id=anonymous-check')
from urllib.parse import urlencode
for kind in ['artists','albums','hive']:
    path='/api/v19/library?kind='+kind
    if not on:
        rejected(path)
        continue
    seen=set()
    for page in range(2):
        data=get(path)
        assert len(data['items'])<=25
        for item in data['items']:
            assert item['id'] not in seen
            seen.add(item['id'])
        if not data['hasMore']:
            break
        assert data['nextCursor']
        path='/api/v19/library?'+urlencode(dict(kind=kind,cursor=data['nextCursor']))
    print(kind,len(seen),'visible' if seen else 'EMPTY — verify source availability separately')
print('PASS 19.3.1h1 library',args.mode)
