"""Read-only GET canary. No login, redirects, cookies or config changes."""
import argparse
import hashlib
import json
import re
from urllib.request import Request, build_opener, HTTPRedirectHandler

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

args = argparse.ArgumentParser()
args.add_argument('base')
args.add_argument('mode', choices=['off', 'on'])
opt = args.parse_args()
client = build_opener(NoRedirect)
def get(path):
    with client.open(Request(opt.base.rstrip('/') + path,
                             headers={'Accept-Encoding':'identity'}), timeout=30) as r:
        assert r.status == 200, (path, r.status)
        return r.read(), r.headers

if not __debug__:
    raise RuntimeError('Run Python without -O')
s = json.loads(get('/api/v19/status')[0])
assert s['release'] == '19.3.1h3' and not s['forceLegacy'], s['release']
assert s['features']['frontendAssets']['enabled'] == (opt.mode == 'on')
for feature in ['networkPolish','fastHomeResilience','browserDeltaCache','hiveSearch','fastHome']:
    assert s['features'][feature]['enabled'], feature
for url in ['/?wasp_assets=0','/']:
    html, h = get(url)
    assert 'immutable' not in h.get('Cache-Control','').lower()
    if url != '/' or opt.mode == 'off':
        assert b'/app.js?v=19.3.1h3' in html and b'/wasp-static/' not in html
        continue
    assert h.get('X-WASP-Frontend') == 'bundle'
    paths = set(re.findall(rb'/wasp-static/[a-z]+\.[a-f0-9]{24}\.[a-z]+',html))
    pending = list(paths)
    while pending:
        path = pending.pop()
        data, headers = get(path.decode())
        assert 'immutable' in headers.get('Cache-Control','').lower()
        assert hashlib.sha256(data).hexdigest()[:24] == path.decode().split('.')[1]
        print(path.decode(), len(data), 'bytes')
        if path.endswith(b'.js'):
            for p in re.findall(rb'/wasp-static/navigation\.[a-f0-9]{24}\.js', data):
                if p not in paths:
                    paths.add(p)
                    pending.append(p)
    assert len(paths) == 5, paths
print('PASS', s['release'], opt.mode, 'delivery check')
