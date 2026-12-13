"""Browser regression for independent Quick facts time-range controls."""
from pathlib import Path
from playwright.sync_api import sync_playwright

PUBLIC=Path(__file__).resolve().parents[1]/'public'
js=(PUBLIC/'telemetry-view.js').read_text()
css=(PUBLIC/'telemetry.css').read_text()
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1280,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('about:blank')
    page.set_content('<!doctype html><html><head><style>'+css+'</style></head><body><main id="telemetryRoot">Loading</main></body></html>')
    page.evaluate('''() => {
        const facts = {
          week: {longestStreak:7, mostActiveDay:'2026-12-11', mostActiveDayPlays:10, busiestHour:7, busiestHourPlays:4, activeDays:7},
          month:{longestStreak:15,mostActiveDay:'2026-12-03',mostActiveDayPlays:35,busiestHour:8,busiestHourPlays:11,activeDays:23},
          year: {longestStreak:24,mostActiveDay:'2026-07-17',mostActiveDayPlays:60,busiestHour:9,busiestHourPlays:21,activeDays:112},
          all:  {longestStreak:31,mostActiveDay:'2025-10-22',mostActiveDayPlays:99,busiestHour:10,busiestHourPlays:33,activeDays:190}
        };
        window.fetch=async url=>{
           const target=String(url);
           if(!target.startsWith('/api/telemetry?')) return Response.json({days:[],startDate:'2025-01-01',endDate:'2026-12-13',plays:0});
           const p=new URL('https://local.test'+target).searchParams.get('period')||'week';
           return Response.json({
             ...facts[p],plays:21,previousPlays:10,artists:8,albums:11,tracks:20,
             topArtists:[],topAlbums:[],topTracks:[],series:[],weekdays:[],hours:[],
             topTags:[],decades:[],countries:[],artworkOrigins:[],historicalCoverage:'',
             repeatRate:0.2,concentration:0.3,consistency:0.5,refreshMs:300000
           });
        };
    }''')
    page.evaluate('(js)=>(0,eval)(js)',js)
    page.evaluate("()=>window.postMessage({type:'wasp:telemetry-data',mode:'top',sub:'telemetry',items:[]},'*')")
    facts=page.locator('[data-tile-card="facts"]')
    facts.wait_for(timeout=12000)
    assert facts.locator('.fact-grid').inner_text().find('7 days')>=0
    assert facts.locator('[data-tile-period="week"].active').count()==1
    facts.locator('[data-tile-period="month"]').click()
    page.wait_for_function("document.querySelector('[data-tile-card=facts] .fact-grid').innerText.includes('15 days')")
    assert '2026-12-03' in facts.locator('.fact-grid').inner_text()
    assert '08:00' in facts.locator('.fact-grid').inner_text()
    assert '23' in facts.locator('.fact-grid').inner_text()
    assert page.locator('[data-tile-card="fingerprint"] [data-tile-period="week"].active').count()==1
    assert page.locator('.controls [data-period="week"].active').count()==1
    facts.locator('[data-tile-period="year"]').click()
    page.wait_for_function("document.querySelector('[data-tile-card=facts] .fact-grid').innerText.includes('24 days')")
    facts.locator('[data-tile-period="all"]').click()
    page.wait_for_function("document.querySelector('[data-tile-card=facts] .fact-grid').innerText.includes('31 days')")
    assert '190' in facts.locator('.fact-grid').inner_text()
    facts.locator('[data-tile-period="year"]').click()
    page.wait_for_function("document.querySelector('[data-tile-card=facts] .fact-grid').innerText.includes('24 days')")
    page.locator('[data-tile-card="fingerprint"] [data-tile-period="month"]').click()
    page.wait_for_function("document.querySelector('[data-tile-card=fingerprint] [data-tile-period=month].active') !== null")
    assert facts.locator('[data-tile-period="year"].active').count()==1
    page.locator('.controls [data-period="month"]').click()
    page.wait_for_function("document.querySelector('[data-tile-card=facts] [data-tile-period=month].active') !== null")
    assert '15 days' in facts.locator('.fact-grid').inner_text()
    assert not errors, errors
    page.set_viewport_size({'width':390,'height':844})
    assert facts.locator('[data-tile-period="month"]').is_visible()
    # CSS shape should match the other tiles and never change the four fact cards.
    assert facts.locator('.fact-grid>div').count()==4
    browser.close()
print('PASS: Quick facts independent Week/Month/Year/All time, correct data, global reset and mobile layout')
