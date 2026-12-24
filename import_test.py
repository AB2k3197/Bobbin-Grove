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
    messages=[];allow=[False];t.on("dialog",lambda d:(messages.append(d.message),d.accept() if allow[0] else d.dismiss()))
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
    t.set_viewport_size(dict(width=320 if chrome else 820,height=820))
    def pick(files):
        with t.expect_file_chooser() as picker:g('#start').tap()
        picker.value.set_files(files)
        g('#countsGrid input').first.wait_for()
        assert not g('#fields').is_visible()
        assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print(g('#map').text_content(),g('#extent').inner_text())
    def field(name):return t.get_by_label(name,exact=True)
    pick('page0.png')
    expect(field('Columns')).to_have_value('5')
    expect(field('Rows')).to_have_value('5')
    g('#build').tap()
    g('#board').wait_for()
    g('#home').tap()
    pick(['page0.png','page1.png'])
    expect(g('#extent')).to_contain_text('8 × 5')
    g('#page').select_option(index=1)
    g('#advanced summary').tap()
    expect(field('X offset')).to_have_value('3')
    field('X offset').fill('4')
    field('Left').fill('61')
    g('#page').select_option(index=0)
    g('#page').select_option(index=1)
    expect(field('Left')).to_have_value('61')
    expect(field('X offset')).to_have_value('4')
    g('#stack').tap()
    expect(field('X offset')).to_have_value('4')
    g('#name').fill('Orchid')
    g('#build').tap()
    g('#board').wait_for()
    g('#home').tap()
    expect(g('.card')).to_have_count(2)
    original=export()
    delete=t.get_by_role('button',name='Delete project Orchid',exact=True)
    delete.tap()
    assert 'Orchid' in messages[-1]
    t.reload()
    expect(g('.card')).to_have_count(2)
    allow[0]=True
    delete.tap()
    expect(g('.card')).to_have_count(1)
    t.reload()
    expect(g('.card')).to_have_count(1)
    assert export()['list']==[p for p in original['list'] if p['name']!='Orchid']
    restore(original)
    expect(g('.card')).to_have_count(3)
    expect(delete).to_have_count(1)
    print('Single page, manual overrides, named cancel, delete, reload, unaffected project and backup restore passed')
    allow[0]=False
    pick(['page0.png','page0.png'])
    expect(g('#map')).to_contain_text('no reliable match')
    g('#build').tap()
    assert 'Check page' in messages[-1]
    expect(g('#build')).to_be_visible()
    g('#home').tap()
    with tempfile.TemporaryDirectory() as tmp:
        files=[]
        for n in (0,1):
            path=Path(tmp)/f'rotated{n}.png'
            Image.open(f'page{n}.png').transpose(Image.Transpose.TRANSPOSE).save(path)
            files.append(str(path))
        pick(files)
        expect(g('#map')).to_contain_text('2 repeated rows')
        expect(g('#extent')).to_contain_text('5 × 8')
        g('#home').tap()
    pick('scanned.pdf')
    expect(g('#extent')).to_contain_text('37 × 19')
    g('#build').tap()
    expect(g('#stats')).to_contain_text('0 / 518')
    print('Uncertain placement cancelled and mixed-scale scan joined by default')
    b.close()
with sync_playwright() as p:
    for engine in sys.argv[1:]:run(p,engine)
