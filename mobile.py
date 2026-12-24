"""Regression tests for Bobbin Grove. Run from repository root with Python Playwright and Pillow."""
import os, sys, io, shutil, tempfile, json
from pathlib import Path
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright, expect

url=os.getenv('GROVE_URL','https://bobbin-grove.optimisticbeach9.chatgpt.site/')
def run(p,engine):
    chrome=engine=='chromium'
    b=getattr(p,engine).launch(proxy={'server':os.environ['HTTPS_PROXY']} if url.startswith('https') and chrome and 'HTTPS_PROXY' in os.environ else None,executable_path=os.getenv('TEST_CHROMIUM') if chrome else None)
    print(engine,b.version)
    options=p.devices['Pixel 7' if chrome else 'iPad Pro 11']
    c=b.new_context(**options)
    t=c.new_page()
    t.on('pageerror',lambda e:print('error',e))
    t.on('dialog',lambda d:(print('dialog',d.message),d.dismiss()))
    t.set_default_timeout(25000)
    g=t.locator
    assert t.goto(url,timeout=60000).ok
    expect(g('#offline')).to_have_text('Ready offline',timeout=50000)
    assert t.evaluate('isSecureContext && !!navigator.serviceWorker')
    assert t.evaluate("document.querySelector('link[rel=manifest]').href")==url+'manifest.webmanifest'
    if chrome:
        session=c.new_cdp_session(t)
        assert not session.send("Page.getAppManifest")["errors"]
        assert not session.send("Page.getInstallabilityErrors")["installabilityErrors"]
    print('online ready',t.url)
    t.wait_for_function('!!navigator.serviceWorker.controller')
    print('controlled',t.evaluate('async()=> (await caches.match(location.href))?.status'))
    t.reload()
    g('#start').wait_for()
    if chrome:c.set_offline(True)
    elif os.getenv('GROVE_PAUSE'):input('Disconnect the test server, then press Enter')
    else:print('WebKit online reload')
    t.reload()
    g('#start').wait_for()
    print('reload OK')
    for pdf in [True,False]:
        with t.expect_file_chooser() as picker:g('#start').tap()
        picker.value.set_files('overlap.pdf' if pdf else ['page0.png','page1.png'])
        g('#build').wait_for()
        expect(g('#extent')).to_contain_text('8 × 5',timeout=15000)
        if pdf:expect(g('#map')).to_contain_text('Page 1 · Excluded')
        expect(g('#map')).to_contain_text('2 repeated columns')
        print(g('#map').inner_text())
        g('#build').tap()
        expect(g('#stats')).to_contain_text('0 / 33')
        print(g('#counts div').all_text_contents())
        assert [x.split('/')[-1].strip() for x in g('#counts div').all_text_contents()]==['9','9','7','8']
        a=g('#board')
        a.scroll_into_view_if_needed()
        box=a.bounding_box()
        x=round(box['x']+box['width']/2)
        y=round(box['y']+box['height']/2)
        h=round(min(68,(box['width']-24)/8,(box['height']-24)/5)/2)
        if chrome and pdf:
            def touch(kind,points):
                session.send('Input.dispatchTouchEvent',{'type':'touch'+kind,'touchPoints':[dict(id=i,x=x+dx,y=y+dy) for i,(dx,dy) in enumerate(points)]})
            def bounds():
                img=Image.open(io.BytesIO(a.screenshot(scale='css'))).convert('RGB')
                return ImageChops.difference(img,Image.new('RGB',img.size,'white')).convert('L').point(lambda v:255 if v>120 else 0).getbbox()
            before=bounds()
            touch('Start',[(-60,0),(60,0)])
            for step in range(1,7):touch('Move',[(-60,step*9),(60,step*9)])
            touch('End',[])
            moved=bounds()
            touch('Start',[(-60,0),(60,0)])
            for step in range(1,6):touch('Move',[(-60-step*6,0),(60+step*6,0)])
            touch('End',[])
            after=bounds()
            print('gesture bounds',before,moved,after)
            expect(g('#stats')).to_contain_text('0 / 33')
            assert abs(moved[1]-before[1]-54)<4
            assert after[3]-after[1]>(moved[3]-moved[1])*1.3
            g('#fit').tap()
        t.touchscreen.tap(x+h,y)
        expect(g('#stats')).to_contain_text('1 / 33')
        expect(g('#hint')).to_contain_text('Row 3 · Column 5')
        for mode,total in [('Run','2 / 33'),('Fix','0 / 32')]:
            t.get_by_text(mode,exact=True).tap()
            # Toolbar interaction can scroll a small viewport. Reacquire the
            # same chart cell before tapping, independent of system font metrics.
            a.scroll_into_view_if_needed()
            current=a.bounding_box()
            t.touchscreen.tap(round(current['x']+current['width']/2)+h,
                              round(current['y']+current['height']/2))
            expect(g('#stats')).to_contain_text(total)
            t.get_by_text('Undo',exact=True).tap()
            expect(g('#stats')).to_contain_text('1 / 33')
        expect(g('#note')).to_contain_text('Saved')
        print('pdf' if pdf else 'png','passed')
        t.reload()
        expect(g('.card').first).to_contain_text('1 / 33')
    with tempfile.TemporaryDirectory() as tmp:
        with t.expect_download() as event:g('#backup').tap()
        path=Path(tmp)/'charts.json'
        event.value.save_as(path)
        assert all(q['done']=={'4,2':True} for q in json.loads(path.read_text())['list'])
        if os.getenv('GROVE_PAUSE'):input('Restore the test server, then press Enter')
        fresh=b.new_context(**options)
        page=fresh.new_page()
        page.goto(url,timeout=60000)
        with page.expect_file_chooser() as picker:page.locator('#load').tap()
        picker.value.set_files(path)
        expect(page.locator('.card')).to_have_count(2)
        expect(page.locator('.card').first).to_contain_text('1 / 33')
        print('fresh profile backup passed')
    b.close()

with sync_playwright() as p:
    for name in sys.argv[1:] or ['webkit','chromium']:run(p,name)
