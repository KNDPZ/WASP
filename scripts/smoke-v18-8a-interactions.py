"""Offline Chromium interactions using the app's real unbundled handlers and CSS.
Only visual/static fixtures are mocked; no production or local server is contacted."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import re,os
P=Path(__file__).resolve().parents[1]
S=(P/'public/app.js').read_text();CSS=(P/'public/style.css').read_text()
html=(P/'public/index.html').read_text()
html=re.sub(r'<link rel="stylesheet"[^>]*>',lambda _:f'<style>{CSS}</style>',html,count=1)
html=re.sub(r'<script src="/app.js[^>]+></script>','',html)
html=html.replace('id="boot" class="boot"','id="boot" class="boot hidden"')

def between(a,b):return S[S.index(a):S.index(b,S.index(a))]
bootstrap='''const $=s=>document.querySelector(s);
const esc=s=>String(s).replaceAll('&','&amp;');
const store={get(k,d){return d},set(k,v){}};
const audio=$('#audio');
let currentAccount=null;
const TABS={recent:'Recently added',top:'Most listened',listened:'Recently listened',artists:'Artists',playlists:'Playlists',radio:'Radio',hearts:'Most hearted',stars:'Most starred',user:'My playlists',settings:'Account settings',request:'Request'};
const NAV_ICONS={home:'/nav-icons/home.webp',...Object.fromEntries(Object.keys(TABS).map(k=>[k,`/nav-icons/${k}.png`]))};
const parse=()=>({a:'home',arg:''});
function updatePublishNoticeBadges(){}
function hideSidebarTooltip(){}
function setTip(){}
function loadLyrics(){}
function syncLyrics(){}
'''
menu=between('// WASP v18.8 — separate mobile menu state;',"$('#nav').addEventListener('pointerover'")
nav=between('let lastNavMarkup = null;','function renderSub(')
vol=between('const volEl = $("#vol");','// Lyrics:')
panels=between('// Lyrics: 1st click','// ---------- lyrics ----------')
reactions=between('// Mobile reaction sheet:','// ---------- reactions ----------')
title=between('function updatePlayingTitleScroll(){',"if(typeof document!=='undefined'){")
scripts=bootstrap+title+menu+nav+vol+panels+reactions+"\nwindow.__waspSmokeSetAccount=auth=>{currentAccount=auth?{authenticated:true}:null;renderNav('');};window.__waspSmokeSetTitle=s=>{document.querySelector('#pt').textContent=s;updatePlayingTitleScroll();};"
out=Path(os.environ.get('WASP_SMOKE_OUT','/tmp'));out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w in (360,393,760,761):
  page=b.new_page(viewport={'width':w,'height':800},device_scale_factor=1)
  page.set_content(html,wait_until='domcontentloaded')
  page.evaluate(scripts)
  mobile=w<=760
  page.evaluate('renderNav(\'\')')
  names=page.locator('#nav .nav-label').all_text_contents()
  if mobile:
   assert names[0]=='Home' and names[1]=='Recently added',names
   assert 'My playlists' not in names and 'Account settings' not in names,names
   page.locator('#mobileNavToggle').click()
   assert page.locator('#mobileNav').is_visible()
   page.evaluate("window.__waspSmokeSetAccount(true)")
   names_auth=page.locator('#nav .nav-label').all_text_contents()
   assert 'My playlists' in names_auth and 'Account settings' in names_auth,names_auth
   page.evaluate("window.__waspSmokeSetAccount(false)")
   page.locator('#mobileNavClose').click()
   assert not page.locator('#mobileNav').is_visible()
   page.locator('#qbtn').click()
   assert page.locator('#upnext').is_visible()
   assert page.locator('#upnext').bounding_box()['x']==0
   page.locator('#qbtn').click()
   assert not page.locator('#upnext').is_visible()
   page.locator('#lybtn').click()
   assert page.locator('#lyrics.full').is_visible()
   page.locator('#lybtn').click()
   assert not page.locator('#lyrics').is_visible()
   page.locator('#mute').click()
   assert page.locator('.mobile-volume-open #vol').is_visible()
   assert page.locator('#vol').evaluate('(el)=>getComputedStyle(el).writingMode')=='vertical-lr'
   page.locator('#mute').click()
   assert not page.locator('.mobile-volume-open').count()
   page.locator('#mobileReactionHandle').click()
   assert page.locator('#playerReactions').is_visible()
   page.locator('#mobileReactionHandle').click()
   assert not page.locator('#playerReactions').is_visible()
   page.evaluate("window.__waspSmokeSetTitle('An extraordinarily long listening history track title featuring every detail of this album and all its credited artists and remix producers in a single line')")
   assert page.locator('#pt').evaluate("el=>el.classList.contains('player-title-moving')")
   page.evaluate("document.querySelector('#list').innerHTML='<div class=\"grid s\">'+Array.from({length:6},()=>'<a class=\"tile sq\"><span class=\"art\"></span><b>Song title</b></a>').join('')+'</div>'")
   boxes=[page.locator('#list .tile').nth(i).bounding_box() for i in range(3)]
   assert len({round(box['y']) for box in boxes})==1, boxes
   if w==393:
    page.screenshot(path=str(out/'WASP-v18.8.0a-mobile-cards.png'))
    page.locator('#mobileReactionHandle').click()
    page.screenshot(path=str(out/'WASP-v18.8.0a-mobile-reactions.png'))
   print('Mobile',w,'PASS: guest nav, one-tap overlays, vertical volume, pull tab, 3-column')
  else:
   assert 'Home' not in names
   page.locator('#lybtn').click()
   assert page.locator('#lyrics').is_visible() and page.locator('#lyrics.full').count()==0
   page.locator('#lybtn').click()
   assert page.locator('#lyrics.full').count()==1
   assert not page.locator('#mobileReactionHandle').is_visible()
   print('Desktop',w,'PASS: no Home; original lyrics cycle and player')
  page.close()
 b.close()
print('Offline Chromium interaction smoke: PASS')
