"""Local headless smoke test for v18.5.0c frontend; no production API calls."""
from pathlib import Path
import threading, http.server, socketserver, time
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]/'public'
PORT=18765
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
class Server(socketserver.ThreadingMixIn,socketserver.TCPServer):
    daemon_threads=True
    allow_reuse_address=True
handler=lambda *a,**kw:Quiet(*a,directory=str(ROOT),**kw)
server=Server(('127.0.0.1',PORT),handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
setup=r'''
window.__liveRequestedAt=0;window.__liveReturnedAt=0;window.__recentReturnedAt=0;
window.fetch=async (input,opts={})=>{
 const pathname=new URL(String(input),location.href).pathname;
 let payload=[];
 if(pathname==='/api/tracks')payload=[
  {id:'a',title:'Thunderstruck',artist:'AC/DC',artists:['AC/DC'],album:'The Razors Edge',duration:293,created_at:3},
  {id:'b',title:'Hells Bells',artist:'AC',artists:['AC'],album:'Bonfire',duration:330,created_at:2},
  {id:'c',title:'The Astronaut',artist:'JIN',artists:['JIN'],album:'The Astronaut',duration:220,created_at:3},
  {id:'d',title:'Kagerou Days',artist:'Jin',artists:['Jin'],album:'Mekakucitydays',duration:220,created_at:2},
  {id:'e',title:'Blind',artist:'Korn',artists:['Korn'],album:'Korn',duration:202,created_at:2},
  {id:'f',title:'Freak on a Leash',artist:'KoЯn',artists:['KoЯn'],album:'Follow the Leader',duration:240,created_at:1},
  {id:'g',title:'Pisces',artist:'Jinjer',artists:['Jinjer'],album:'King of Everything',duration:270,created_at:1}];
 else if(pathname==='/api/playlists')payload=Array.from({length:131},(_,i)=>({id:'p'+i,name:'Playlist '+(i+1),tracks:['a'],created_at:i}));
 else if(pathname==='/api/catalog-version')payload={revision:'1'};
 else if(pathname==='/api/site')payload={name:'WASP',sidebar:{enabled:false},ad:{enabled:false}};
 else if(pathname==='/api/me')payload={authenticated:false};
 else if(pathname==='/api/entity-reactions')payload={};
 else if(pathname==='/api/active-streams'){
   window.__liveRequestedAt=Date.now();await new Promise(resolve=>setTimeout(resolve,2200));window.__liveReturnedAt=Date.now();
   payload={tracks:[{origin:'',track_id:'a',started_at:Date.now()-10000,listeners:2}],listener_count:2,keys:[]};
 } else if(pathname==='/api/recent-listens'){
  window.__recentReturnedAt=Date.now();payload=[{track_id:'c',title:'The Astronaut',artist:'JIN',played_at:Date.now()-30000,plays:2},{track_id:'a',title:'Thunderstruck',artist:'AC/DC',played_at:Date.now()-100000,plays:1}];
 } else if(pathname==='/api/bio')payload={kind:'band',text:'Test biography',members:[]};
 else if(pathname==='/api/similar')payload={artists:[]};
 else if(pathname==='/api/delists')payload={rules:[],searchable:true};
 else if(pathname.startsWith('/api/'))payload=[];
 return Response.json(payload);
};
'''
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1360,'height':950})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script(setup)
 page.goto(f'http://127.0.0.1:{PORT}/#artists')
 page.locator('.artist-progressive-grid .tile').first.wait_for(timeout=15000)
 names=page.locator('.artist-progressive-grid .tile b').all_inner_texts()
 assert sum('AC/DC' in n for n in names)==1,names
 assert sum(n.endswith('Jin') for n in names)==1,names
 assert sum('Korn' in n for n in names)==1,names
 page.goto(f'http://127.0.0.1:{PORT}/#artist/Korn')
 page.locator('.artist-hero-banner').wait_for(timeout=15000)
 assert '2 available songs' in page.locator('.artist-banner-counts').inner_text(),page.locator('.artist-banner-counts').inner_text()
 page.goto(f'http://127.0.0.1:{PORT}/#playlists')
 page.locator('.browse-page-numbers').wait_for(timeout=15000)
 assert page.locator('.browse-page-grid .tile').count()==50
 assert page.locator('.browse-page-number').count()==3
 page.locator('.browse-page-number[data-page="1"]').click()
 assert '51–100 of 131' in page.locator('.browse-page-info').inner_text()
 page.locator('.browse-last').click()
 assert '101–131 of 131' in page.locator('.browse-page-info').inner_text()
 page.locator('.browse-first').click()
 assert '1–50 of 131' in page.locator('.browse-page-info').inner_text()
 page.goto(f'http://127.0.0.1:{PORT}/#listened')
 page.locator('#recentListeningMount .tile').first.wait_for(timeout=15000)
 assert page.evaluate('__recentReturnedAt>0 && __liveReturnedAt===0'), 'recent list waited for live request'
 page.locator('.live-refresh').wait_for(timeout=15000)
 page.locator('#liveListeningMount .live-track').first.wait_for(timeout=15000)
 assert page.locator('#recentListeningMount .tile').count()==2
 assert page.locator('#liveListeningMount .live-refresh').count()==1
 assert not errors,errors[:6]
 preview='/mnt/data/WASP-v18.5.0c-playlist-pagination-preview.png'
 page.goto(f'http://127.0.0.1:{PORT}/#playlists')
 page.locator('.browse-page-numbers').wait_for(timeout=15000)
 page.locator('.browse-page-nav').screenshot(path=preview)
 print('PASS chromium artists case + KoЯn + guarded AC/DC, 50/page numbered playlist navigation, recent timeline independent of delayed live API, refresh visible')
 print('Preview:',preview)
 browser.close()
server.shutdown()
