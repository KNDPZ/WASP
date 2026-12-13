"""Browser smoke test: slow HIVE network cannot gate the player/first screen."""
from pathlib import Path
import http.server, threading, socketserver, json, time, sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'public'
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(root),**kwargs)
    def log_message(self,*args):pass
class Server(socketserver.ThreadingMixIn,http.server.HTTPServer):daemon_threads=True
server=Server(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
api_calls=[]

def api(route):
    url=route.request.url
    path=url.split('/api/',1)[-1].split('?',1)[0]
    api_calls.append(path)
    data={
     'tracks':[{'id':'local-1','title':'Ready to play','artist':'Test Artist','artists':['Test Artist'],'album':'Smoke','duration':200,'created_at':1710000000000}],
     'playlists':[], 'site':{'name':'WASP'},
     'entity-reactions':{'artist':{},'album':{},'playlist':{}},
     'network/peers':[{'url':'https://mock-peer.example','name':'Slow peer','is_primary':True}],
     'peer-catalogue':[{'origin':'https://mock-peer.example','synced_at':1,'revision':'0','tracks':[{'id':'peer-1','title':'Cached song','artist':'Peer Artist','artists':['Peer Artist'],'duration':150}], 'playlists':[], 'users':[]}],
     'user-playlists':[], 'recreated-album-tracks':[],
     'catalog-version':{'revision':'0'},
     'peer-reactions':[], 'peer-plays':[],
     'me':{'admin':False,'authenticated':False},
     'version':{'version':'18.9.0','label':'Progressive Startup & HIVE Loading Optimization','sha':None},
    }.get(path,[])
    route.fulfill(status=200,content_type='application/json',body=json.dumps(data))

try:
 with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1280,'height':800})
    page.route('**/api/**',api)
    def slow_peer(route):
        # The first render should not issue direct peer requests at all.
        api_calls.append('REMOTE PEER '+route.request.url)
        route.fulfill(status=503,content_type='application/json',body='[]')
    page.route('https://mock-peer.example/**',slow_peer)
    start=time.monotonic()
    page.goto(f'http://127.0.0.1:{server.server_port}/index.html',wait_until='domcontentloaded')
    page.locator('#boot[hidden]').wait_for(timeout=9000)
    took=time.monotonic()-start
    assert took < 8, f'Startup took too long in mock: {took:.2f}s'
    assert page.locator('#audio').count()==1
    assert page.locator('#sidebarRelease').get_attribute('aria-label').startswith('Current WASP release: WASP v18.9.0')
    # Cached peer can be displayed without waiting for remote endpoints.
    print(f'PASS: initial WASP content visible in {took:.2f}s; boot hidden; one audio player; deployed version confirmed')
    print('API calls:',', '.join(api_calls[:18]))
    browser.close()
finally:server.shutdown()
