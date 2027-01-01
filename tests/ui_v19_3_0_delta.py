"""Run from repository root with Playwright and Chromium installed."""
import shutil, subprocess, os
from playwright.sync_api import sync_playwright
server=subprocess.Popen(['node','tests/delta-browser-server.mjs'],stdout=subprocess.PIPE,text=True)
try:
    port=int(server.stdout.readline())
    url=f'http://127.0.0.1:{port}/'
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
        ctx=browser.new_context()
        page=ctx.new_page()
        def boot():
            page.goto(url)
            page.evaluate("""async()=>{
              const d=await import('/v19-delta.mjs?v=19.3.1h1');
              d.configureDelta(true); window.delta=d;
              const {fastJSON}=await import('/v19-fast-home.mjs?v=19.3.1h1');
              window.read=(u='/api/v19/bootstrap?limit=12')=>fastJSON(u);
              window.replies=[];
              const real=window.fetch;
              window.fetch=async(...args)=>{
               const r=await real(...args);
               if(args[0].includes('/api/v19/'))replies.push([r.headers.get('X-WASP-Cache'),(await r.clone().text()).length]);
               return r;
              };
            }""")
        def read():
            data=page.evaluate('read()')
            page.wait_for_timeout(75)
            return data,page.evaluate('replies.at(-1)')
        boot()
        a,r=read();assert r[0]=='snapshot',r
        print('Cold',r)
        boot()
        b,r=read();assert a==b and r[0]=='validated',r
        print('Reload',r)
        page.evaluate("fetch('/change')")
        c,r=read();assert r[0]=='delta' and c['tracks'][0]['plays']==800 and len(c['tracks'])==12
        print('Update and delete',r)
        page.evaluate("fetch('/hide')")
        d,r=read();assert r[0]=='snapshot' and all(x['artist']!='Artist 3' for x in d['tracks'])
        ctx.set_offline(True)
        assert page.evaluate("read().then(()=>false,()=>true)")
        ctx.set_offline(False)
        page.evaluate('delta.resetDelta()')
        assert read()[1][0]=='snapshot'
        page.evaluate("""async()=>{for(let i=1;i<=35;i++)await read('/api/v19/tracks?limit='+i)}""")
        page.wait_for_timeout(150)
        count=page.evaluate("""()=>new Promise(resolve=>{
          const o=indexedDB.open('wasp-public-pages-v1');
          o.onsuccess=()=>{const q=o.result.transaction('pages').objectStore('pages').count();q.onsuccess=()=>resolve(q.result)};
        })""")
        assert count==33,count
        print('32 pages plus scope, policy reset, offline rejection and logout clear passed')
        page.evaluate("fetch('/off')")
        assert read()[1][0] is None
        browser.close()
finally:
    server.terminate()
    server.wait()
