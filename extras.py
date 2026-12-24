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
    def load(manual=False):
        with t.expect_file_chooser() as picker:g('#start').tap()
        picker.value.set_files('page0.png' if manual else ['page0.png','page1.png'])
        g('#advanced summary').tap()
        if not manual:
            g('#page').select_option(index=1)
            expect(t.get_by_label('X offset')).to_have_value('3')
            t.get_by_label('X offset').fill('0')
            t.get_by_label('Y offset').fill('0')
        g('#manual' if manual else '#build').tap()
        g('#board').wait_for()
    def tapcenter():
        a=g('#board')
        a.scroll_into_view_if_needed()
        box=a.bounding_box()
        t.touchscreen.tap(round(box['x']+box['width']/2),round(box['y']+box['height']/2))
    load()
    g('#inspect').tap()
    expect(g('#reason')).to_contain_text('Pages disagree')
    g('#choices button').first.tap()
    if g('#reviewBox').is_visible():g('#endCheck').tap()
    t.get_by_text('Undo',exact=True).tap()
    g('#threads button').nth(1).tap()
    g('#next').tap()
    expect(g('#hint')).to_contain_text('Thread 1')
    target=g('#hint').inner_text()
    g('#work').tap()
    g('#contrast').tap()
    g('#park').tap()
    g('#closeWork').tap()
    tapcenter()
    expect(g('#stats')).to_contain_text('1 /')
    g('#journal').tap()
    expect(g('#today')).to_have_text('1 stitched today')
    g('#stashBtn').tap()
    expect(g('#list')).to_contain_text('Thread 1')
    g('.stock input').first.fill('1')
    expect(g('#list')).not_to_contain_text('Thread 1')
    with t.expect_download() as out:g('#buy').tap()
    assert 'Thread 2' in out.value.path().read_text()
    g('#previewBtn').tap()
    with t.expect_download() as out:g('#pictureExport').tap()
    assert Image.open(out.value.path()).format=='PNG'
    g('#closeLog').tap()
    print('journal stash shopping list and preview passed')
    g('#next').tap()
    assert target!=g('#hint').inner_text()
    g('#work').tap()
    g('#resume').tap()
    assert target==g('#hint').inner_text()
    g('#work').tap()
    g('#aw').fill('1')
    g('#ah').fill('1')
    g('#focusArea').tap()
    g('#work').tap()
    g('#clearArea').tap()
    print('review navigation contrast parking area passed')
    g('#home').tap()
    load(True)
    tapcenter()
    expect(g('#stats')).to_contain_text('1 marked')
    t.get_by_text('Undo',exact=True).tap()
    expect(g('#stats')).to_contain_text('0 marked')
    tapcenter()
    expect(g('#note')).to_contain_text('Saved')
    t.reload()
    g('.card').first.tap()
    expect(g('#stats')).to_contain_text('1 marked')
    print('manual overlay persisted')
    b.close()
with sync_playwright() as p:
    for name in sys.argv[1:] or ['webkit','chromium']:run(p,name)
