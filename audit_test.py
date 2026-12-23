"""Regression tests for Bobbin Grove. Run from repository root with Python Playwright and Pillow."""
import os, sys, io, shutil, tempfile, json
from pathlib import Path
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright, expect

url=os.getenv("GROVE_URL","https://bobbin-grove.optimisticbeach9.chatgpt.site/")
def run(p,engine):
    chrome=engine=='chromium'
    b=getattr(p,engine).launch(proxy={'server':os.environ['HTTPS_PROXY']} if url.startswith('https') and chrome and 'HTTPS_PROXY' in os.environ else None,executable_path=os.getenv('TEST_CHROMIUM') if chrome else None)
    print(engine,b.version)
    options=p.devices['Pixel 7' if chrome else 'iPad Pro 11']
    c=b.new_context(**options)
    def route(r):
        f=Path('dist')/(r.request.url.split('/')[-1] or 'index.html')
        if f.is_file():r.fulfill(path=f)
        else:r.abort()
    if url=="https://grove.test/":c.route("**/*",route)
    t=c.new_page()
    t.on('pageerror',lambda e:print('error',e))
    errors=[];t.on("dialog",lambda d:(errors.append(d.message),d.dismiss()))
    t.set_default_timeout(25000)
    g=t.locator
    assert t.goto(url,timeout=60000).ok

    assert t.evaluate('isSecureContext && !!navigator.serviceWorker')
    assert t.evaluate("document.querySelector('link[rel=manifest]').href")==url+'manifest.webmanifest'
    def restore(data):
        with t.expect_file_chooser() as picker:g('#load').tap()
        picker.value.set_files(dict(name='transfer.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    def export():
        with t.expect_download() as out:g('#backup').tap()
        return json.loads(out.value.path().read_text())
    def check(label):
        overflow=t.evaluate("""() => [document.documentElement,...document.querySelectorAll("dialog[open]")].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.tagName,e.id,e.scrollWidth,e.clientWidth])""")
        assert not overflow,(label,overflow)
        assert t.evaluate("""() => [...document.querySelectorAll('button')].every(e=>!e.offsetWidth || e.offsetHeight>=44)"""),label
    widths=[320,360,390,540,768,820]
    for width in widths:
        t.set_viewport_size(dict(width=width,height=max(640,int(width*1.35))))
        g('#sample').wait_for()
        check('home '+str(width))
        g('#sample').tap()
        expect(g('#coach')).to_contain_text('1 of 3')
        check('sample '+str(width))
        g('#threads button').nth(1).press('Enter')
        expect(g('#threads button').nth(1)).to_have_attribute('aria-pressed','true')
        board=g('#board')
        board.press("ArrowRight")
        expect(g('#stats')).to_contain_text("0 / 87")
        board.press("Enter")
        expect(g('#stats')).to_contain_text("1 / 87")
        board.press("ArrowDown")
        board.press("Escape")
        expect(g('#stats')).to_contain_text("1 / 87")
        t.get_by_text('Undo',exact=True).press('Enter')
        expect(g('#stats')).to_contain_text("0 / 87")
        g('#home').tap()
    print('Six touch widths, keyboard navigation, mark and undo passed')
    t.set_viewport_size(dict(width=320,height=640))
    original=dict(name='Original',cols=4,rows=4,threads=[dict(id=1,name='Thread 1',color='#112233')],cells={'2,2':1},done={'2,2':True})
    restore(dict(grove=1,list=[original]))
    expect(g('.card')).to_have_count(1)
    for bad in [dict(area=dict(x=1,y=1,w=4,h=1)),dict(done={'3,3':True}),dict(cells={'02,2':1}),dict(special=[{}]),dict(overlay=[{}]),dict(notes=123)]:
        with t.expect_event("dialog") as event:restore(dict(grove=1,list=[original,dict(original,**bad)]))
        assert event.value.message.startswith('Cannot restore')
        expect(g('.card')).to_have_count(1)
    with t.expect_event('dialog') as event:
        with t.expect_file_chooser() as picker:g('#start').tap()
        picker.value.set_files(dict(name='bad.pdf',mimeType='application/pdf',buffer=b'broken'))
    assert 'Could not open' in event.value.message
    expect(g('.card')).to_have_count(1)
    assert export()['list'][0]['done']=={'2,2':True}
    print('Invalid PDF recovery and atomic backup rejection passed')
    g('.card').tap()
    for width in widths:
        t.set_viewport_size(dict(width=width,height=max(640,int(width*1.35))))
        check('real chart '+str(width))
        for op,close in [('work','closeWork'),('journal','closeLog'),('unmapped button','cancel')]:
            g('#'+op).tap()
            check(op+str(width))
            g('#'+close).tap()
    print('Chart tools, journal and key dialogs passed')
    b.close()
with sync_playwright() as p:
    for engine in sys.argv[1:]:run(p,engine)
