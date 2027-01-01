"""Read-only staging checks for WASP v19.3.1h1. No credentials or writes."""
import argparse
import json
import subprocess
import sys
from pathlib import Path
from urllib.request import build_opener, HTTPRedirectHandler

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

if not __debug__:
    raise RuntimeError('Run without -O')
parser = argparse.ArgumentParser()
parser.add_argument('mode', choices=['off','on'])
parser.add_argument('--base', default='http://127.0.0.1:80')
parser.add_argument('--suite',action='store_true')
args=parser.parse_args()
base=args.base.rstrip('/')
client=build_opener(NoRedirect)
def get(path):
    with client.open(base+path,timeout=30) as r:
        assert r.status==200, (path,r.status)
        return json.load(r)

status=get('/api/v19/status')
assert status['release']==get('/api/version')['version']=='19.3.1h1'
assert not status['forceLegacy'] and status['dockerCatalogueCacheBypass']
assert status['features']['hardening']['enabled'] is (args.mode=='on')
folder=Path(__file__).resolve().parent
def check(name,*params):
    subprocess.run([sys.executable,str(folder/('v19-'+name+'-check.py')),*params],check=True)
check('peer','on','--base',base)
if args.suite:
    check('rich','on','--base',base)
    check('collections','on','--base',base)
    check('delivery',base,'on')
print('PASS 19.3.1h1 hardening',args.mode,flush=True)
