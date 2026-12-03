"""Browser smoke: python tests/ui_v18_5_search.py (requires playwright/chromium).
Uses a temporary local static/mock API; never contacts a live WASP server.
"""
import json
import os
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]/'public'
TRACKS=[{
 'id':str(i),'title':f'Track {i:04d} Nightfall',
 'artist':f'Performer {i%200}', 'artists':[f'Performer {i%200}'],
 'album':f'Album {i//8}', 'created_at':1700000000+i,
 'duration':125, 'plays':i%25,
} for i in range(2800)]

class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kw):super().__init__(*args,directory=str(ROOT),**kw)
 def do_GET(self):
  pathname=self.path.split('?')[0]
  fixtures={
   '/api/tracks':TRACKS, '/api/playlists':[], '/api/site':{'name':'WASP'},
   '/api/entity-reactions':{'artist':{},'album':{},'playlist':{}},
   '/api/user-playlists':[], '/api/peer-catalogue':[],
   '/api/network/peers':[], '/api/peer-plays':[], '/api/user/peer-tracks':[],
   '/api/delists':{'rules':[], 'searchable':True},'/api/catalog-version':{'revision':'0'},
   '/api/me':{'authenticated':False},'/api/account':{'authenticated':False},
  }
  if pathname in fixtures:
   payload=json.dumps(fixtures[pathname]).encode()
   self.send_response(200)
   self.send_header('Content-Type','application/json')
   self.send_header('Content-Length',str(len(payload)))
   self.end_headers();self.wfile.write(payload);return
  if pathname.startswith('/api/'):
   payload=b'{}';self.send_response(404);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(payload)));self.end_headers();self.wfile.write(payload);return
  return super().do_GET()
 def log_message(self,*args):pass

if __name__=='__main__':
 from playwright.sync_api import sync_playwright
 server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_address[1]}/'
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
   page=browser.new_page()
   console=[]
   page.on('pageerror',lambda err:console.append(str(err)))
   page.goto(url,wait_until='domcontentloaded')
   page.wait_for_function('document.querySelectorAll("#list .hsec").length>=3',timeout=25000)
   assert not console,console
   page.evaluate('''() => {
     window.__playerNode = document.querySelector('#audio');
     window.__changes = 0;
     new MutationObserver(events=>window.__changes+=events.filter(e=>e.type==='childList').length)
       .observe(document.querySelector('#list'), {childList:true});
   }''')
   q=page.locator('#q')
   q.click();q.type('Performer 12',delay=12)
   page.wait_for_timeout(550)
   changes=page.evaluate('window.__changes')
   assert changes<=3, f'Expected a single batched redraw, saw {changes} mutations'
   assert page.evaluate('window.__playerNode===document.querySelector("#audio")'),'Player remounted during search'
   assert page.locator('#list').locator('.hsec').count()>=3
   assert page.locator('#list').inner_text().lower().find('performer 12')>=0
   q.fill(''); page.wait_for_timeout(150)
   page.goto(url+'#recent')
   page.wait_for_function('document.querySelectorAll("#list .browse-recent-grid .tile").length>0')
   assert page.locator('#list .browse-recent-grid .tile').count()<=20,'Recent songs must start with 20'
   page.goto(url+'#artists')
   page.wait_for_function('document.querySelectorAll("#list .artist-progressive-grid .tile").length>0')
   assert page.locator('#list .artist-progressive-grid .tile').count()<=48
   page.goto(url+'#recent/albums')
   page.wait_for_function('document.querySelectorAll("#list .browse-recent-grid .tile").length>0')
   assert not console,console
   print('PASS: Browser search, batched redraw, unchanged player, progressive recent/artist/album views')
   browser.close()
 finally:server.shutdown()
