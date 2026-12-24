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
    t.on('dialog',lambda d:d.accept() if d.message.startswith("Move ") else d.dismiss())
    t.set_default_timeout(25000)
    g=t.locator
    assert t.goto(url,timeout=60000).ok

    assert t.evaluate('isSecureContext && !!navigator.serviceWorker')
    assert t.evaluate("document.querySelector('link[rel=manifest]').href")==url+'manifest.webmanifest'
    from scans import design
    g('#sample').tap()
    expect(g('#coach')).to_contain_text('1 of 3')
    t.get_by_text('Poppy',exact=True).tap()
    expect(g('#coach')).to_contain_text('2 of 3')
    a=g('#board')
    a.scroll_into_view_if_needed()
    box=a.bounding_box()
    s=min((box['width']-24)/15,(box['height']-24)/15,68)
    t.touchscreen.tap(round(box['x']+box['width']/2-3*s),round(box['y']+box['height']/2-7*s))
    expect(g('#coach')).to_contain_text('3 of 3')
    t.get_by_text('Undo',exact=True).tap()
    expect(g('#stats')).to_contain_text('0 / 87')
    g('#home').tap()
    g('#sample').wait_for()
    expect(g('.card')).to_have_count(0)
    print('sample and isolation passed')
    with t.expect_file_chooser() as picker:g('#start').tap()
    picker.value.set_files('scanned.pdf')
    g('#build').wait_for()
    expect(t.get_by_label('Columns',exact=True)).to_have_value('23')
    g('#page').select_option(index=1)
    expect(t.get_by_label('Columns',exact=True)).to_have_value('17')
    expect(g('#extent')).to_contain_text('37 × 19')
    expect(g('#map')).to_contain_text('3 repeated columns')
    g('#advanced summary').tap()
    g('#overlap').fill('3')
    g('#right').tap()
    expect(g('#extent')).to_contain_text('37 × 19')
    g('#build').tap()
    expect(g('#stats')).to_contain_text('0 / 518')
    expect(g('#threads button')).to_have_count(6)
    g('#threads button').nth(1).tap()
    g('#edit').tap()
    g('#target').select_option('2')
    g('#move').tap()
    expect(g('#counts div').nth(1)).to_contain_text('0 / 221')
    t.get_by_text('Undo',exact=True).tap()
    expect(g('#counts div').nth(1)).to_contain_text('0 / 111')
    t.get_by_text('Project details & backup',exact=True).tap()
    with t.expect_download() as event:g('#export').tap()
    q=json.loads(event.value.path().read_text())['list'][0]
    assert q['cols']==37 and q['rows']==19
    groups={}
    for y,row in enumerate(design):
        for x,v in enumerate(row):
            cell=q['cells'].get(f'{x},{y}')
            if v=='.':assert cell is None
            else:assert cell and groups.setdefault(v,cell)==cell
    assert len(set(groups.values()))==5
    print('all 703 cells, alignment, reassign and undo passed')
    b.close()
with sync_playwright() as p:
    for name in sys.argv[1:] or ['webkit','chromium']:run(p,name)
