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
    def restore(data):
        with t.expect_file_chooser() as picker:g('#load').tap()
        picker.value.set_files(dict(name='transfer.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    def export():
        with t.expect_download() as out:g('#backup').tap()
        return json.loads(out.value.path().read_text())
    def tap(x,y):
        board=g('#board')
        board.scroll_into_view_if_needed()
        box=board.bounding_box()
        size=min((box['width']-24)/5,(box['height']-24)/5,68)
        t.touchscreen.tap(round(box['x']+box['width']/2+(x-2.5)*size),round(box['y']+box['height']/2+(y-2.5)*size))
    def choose(op):g('#operation').select_option(op)
    def mode(label):t.get_by_text(label,exact=True).tap()
    original={'id':'1','name':'Rose','cols':5,'rows':5,'threads':[{'id':1,'name':'Thread 1','color':'#c75132'}],'cells':{'2,2':1,'1,1':1},'done':{'2,2':True}}
    restore({'grove':1,'list':[original]})
    g('.card').first.tap()
    expect(g('#stats')).to_contain_text('1 / 2')
    expect(g('#unmapped')).to_be_visible()
    g('#threads button').nth(1).tap()
    g('#edit').tap()
    g('#code').fill('DMC 310')
    g('#symbol').fill('✿')
    g('#apply').tap()
    expect(g('#unmapped')).not_to_be_visible()
    mode('Special')
    choose('rise');tap(.5,.5)
    choose('quarter');tap(1.2,.2)
    choose('knot');tap(2.5,2.5)
    choose('back');tap(1,4);tap(4,4)
    expect(g('#stats')).to_contain_text('1 / 6')
    tap(4,4);tap(1,4)
    expect(g('#feedback')).to_contain_text('Already')
    choose('mark')
    for i,(x,y) in enumerate([(.5,.5),(1.25,.25),(2.5,2.5),(2.5,4)]):
        tap(x,y)
        expect(g('#stats')).to_contain_text(f'{i+2} / 6')
    choose('erase');tap(2.5,2.5)
    expect(g('#stats')).to_contain_text('4 / 5')
    mode('Undo')
    expect(g('#stats')).to_contain_text('5 / 6')
    g('#journal').tap()
    expect(g('#today')).to_contain_text('4 stitched today')
    for k in ['Half cross','Quarter cross','Backstitch','Knot']:expect(g('#typeReport')).to_contain_text(k+' 1/1')
    g('#stashBtn').tap()
    g('#fabric').fill('10')
    g('#margin').fill('2')
    expect(g('#sizing')).to_contain_text('4.50 × 4.50')
    g('#closeLog').tap()
    g('#home').tap()
    g('#inventoryOpen').tap()
    expect(g('#shopping')).to_contain_text('DMC 310 × 1')
    g('#spares input').first.fill('1')
    expect(g('#shopping')).to_contain_text('No extra')
    g('#stockClose').tap()
    data=export()
    chart=data['list'][0]
    assert chart['done']=={'2,2':True} and len(chart['special'])==4 and all(r['done'] for r in chart['special'])
    assert chart['threads'][0]['symbol']=='✿'
    assert data['shared']==[['DMC 310',1]]
    data['shared'][0][1]=99
    restore(data)
    expect(g('.card')).to_have_count(2)
    data=export()
    assert data['shared']==[['DMC 310',1]]
    assert {p['name'] for p in data['list']}=={'Rose','Rose (restored 1)'}
    t.reload()
    g('.card').filter(has_text='restored').tap()
    expect(g('#stats')).to_contain_text('5 / 6')
    print('Legacy migration, thread key, 4 detail types, duplicates, marking, erase/undo, dimensions, stock and conflict-safe restore passed')
    b.close()
with sync_playwright() as p:
    for name in sys.argv[1:] or ['webkit','chromium']:run(p,name)
