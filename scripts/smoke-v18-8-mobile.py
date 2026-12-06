"""Offline visual smoke test (Chromium set_content; does not contact production)."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from base64 import b64encode
from html import escape
import re
import os, tempfile
ROOT=Path(__file__).resolve().parents[1]
OUTPUT=Path(os.environ.get('WASP_SMOKE_OUT',tempfile.gettempdir()))
OUTPUT.mkdir(parents=True,exist_ok=True)
html=(ROOT/'public/index.html').read_text()
css=(ROOT/'public/style.css').read_text()
js=(ROOT/'public/app.js').read_text()
html=re.sub(r'<link rel="stylesheet"[^>]*>',lambda m:f'<style>{css}</style>',html,count=1)
html=re.sub(r'<script src="/app.js\?v=[^"]+" type="module"></script>', '',html)
html=html.replace('<div id="boot" class="boot"', '<div id="boot" class="boot hidden"')
entries=[('recent','Recently added'),('top','Most listened'),('listened','Recently listened'),('artists','Artists'),('playlists','Playlists'),('radio','Radio'),('hearts','Most hearted'),('stars','Most starred'),('user','My playlists'),('settings','Account settings'),('request','Request')]
nav=[]
for key,title in entries:
 icon=ROOT/'public/nav-icons'/f'{key}.png'
 if key=='stars':icon=ROOT/'public/star.png'
 src=f'data:image/png;base64,{b64encode(icon.read_bytes()).decode()}'
 nav.append(f'<a class="nav-item" href="#{key}" {"aria-current=page" if key=="recent" else ""}><span class="nav-icon-frame"><img class="nav-icon" src="{src}"></span><span class="nav-label">{title}</span></a>')
# Use only the actual menu logic, not mock event handlers.
start=js.index('// WASP v18.8 — separate mobile menu state;')
end=js.index("$('#nav').addEventListener('pointerover'",start)
menu_script="const $ = (s) => document.querySelector(s);\n"+js[start:end]
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for w in (360,393,760,761):
  page=browser.new_page(viewport={'width':w,'height':780},device_scale_factor=1)
  page.set_content(html,wait_until='domcontentloaded')
  page.locator('#nav').evaluate('(el,content)=>el.innerHTML=content',''.join(nav))
  page.evaluate(menu_script)
  visible=page.locator('#mobileNavToggle').is_visible()
  print('width',w,'toggle visible',visible,'menu initially hidden',not page.locator('#mobileNav').is_visible())
  assert visible==(w<=760)
  if w<=760:
   page.locator('#mobileNavToggle').click()
   assert page.locator('#mobileNav').is_visible()
   assert page.locator('#mobileNavToggle').get_attribute('aria-expanded')=='true'
   cols=page.locator('#nav').evaluate('(el)=>getComputedStyle(el).gridTemplateColumns.split(" ").length')
   assert cols==3, cols
   print('menu columns',cols,'menu bottom',round(page.locator('#mobileNav').bounding_box()['y']+page.locator('#mobileNav').bounding_box()['height']),'player top',round(page.locator('#player').bounding_box()['y']))
   if w==393:page.screenshot(path=str(OUTPUT/'WASP-v18.8-mobile-menu-browser-smoke.png'))
   page.keyboard.press('Escape')
   assert not page.locator('#mobileNav').is_visible()
   assert page.locator('#mobileNavToggle').get_attribute('aria-expanded')=='false'
   page.locator('#list').evaluate('''el => { el.innerHTML='<div class="grid artist-progressive-grid">'+Array.from({length:6},(_,i)=>'<a class="tile"><span class="art"></span><b>Artist '+i+'</b></a>').join('')+'</div>'; }''')
   boxes=[page.locator('#list .artist-progressive-grid>.tile').nth(i).bounding_box() for i in range(3)]
   assert len({round(b['y']) for b in boxes})==1,boxes
   assert len({round(b['x']) for b in boxes})==3,boxes
   assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Horizontal page overflow'
   print('artist grid 3 columns',list(map(lambda b:round(b['x']),boxes)))
   if w==393:page.screenshot(path=str(OUTPUT/'WASP-v18.8-mobile-grid-browser-smoke.png'))
  else:assert page.locator('#mobileNav').is_visible()
  page.close()
 browser.close()
print('Offline Chromium visual smoke: PASS')
