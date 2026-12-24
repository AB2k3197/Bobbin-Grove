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
    t.on('dialog',lambda d:d.accept() if d.type=="confirm" and allow[0] else d.dismiss())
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
    allow=[True]
    with t.expect_file_chooser() as picker:g('#start').tap()
    picker.value.set_files('legend.pdf')
    expect(g('#map')).to_contain_text('Page 1 · Excluded',timeout=30000)
    g('#build').tap()
    expect(g('#stats')).to_contain_text('0 / 25')
    g('#unmapped button').tap()
    options=g('#suggest option').all_text_contents()
    print(options)
    assert len(options)==4 and not any('Anchor' in o for o in options) and all(any(s in o for o in options) for s in ['A → DMC 310','C → DMC B5200','D → DMC 666'])
    g('#suggest').select_option('DMC 310')
    expect(g('#code')).to_have_value('DMC 310')
    g('#cancel').tap()
    expect(g('#unmapped')).to_contain_text('4 unmapped')
    g('#edit').tap()
    g('#suggest').select_option('DMC 310')
    g('#code').fill('DMC 311')
    g('#apply').tap()
    expect(g('#threads')).to_contain_text('DMC 311')
    def undo():t.get_by_text('Undo',exact=True).tap()
    undo()
    expect(g('#unmapped')).to_contain_text('4 unmapped')
    g('#threads button').first.tap()
    g('#work').tap()
    g('#aw').fill('6')
    g('#checkBatch').tap()
    expect(g('#notice')).to_contain_text('within')
    g('#aw').fill('3')
    allow[0]=False
    g('#checkBatch').tap()
    expect(g('#stats')).to_contain_text('0 / 25')
    allow[0]=True
    g('#checkBatch').tap()
    expect(g('#stats')).to_contain_text('15 / 25')
    g('#journal').tap()
    expect(g('#today')).to_have_text('0 stitched today')
    expect(g('#session')).to_contain_text('0 net marks')
    g('#closeLog').tap()
    g('#work').tap()
    g('#batchAction').select_option('clear')
    g('#checkBatch').tap()
    expect(g('#stats')).to_contain_text('0 / 25')
    undo()
    expect(g('#stats')).to_contain_text('15 / 25')
    g('#threads button').nth(1).tap()
    g('#work').tap()
    g('#batchAction').select_option('replace')
    g('#checkBatch').tap()
    expect(g('#counts div').first).to_contain_text('0 / 0')
    undo()
    expect(g('#counts div').first).to_contain_text('/ 7')
    t.get_by_text('Project details & backup',exact=True).tap()
    g('#notes').fill('Needle 24')
    g('#notes').blur()
    g('#home').tap()
    data=export()
    chart=data['list'][0]
    assert chart['notes']=='Needle 24' and len(chart['done'])==15 and not chart['dates']
    restore(data)
    expect(g('.card')).to_have_count(2)
    chart['notes']='x'*4001
    restore(data)
    expect(g('.card')).to_have_count(2)
    print('Key, cancellation, edit undo, bulk history, pre-existing work and notes passed')
    large=dict(name="Large test",cols=250,rows=201,threads=[dict(id=1,name="Leaf",color="#112233")],
               cells={f"{i},{j}":1 for j in range(201) for i in range(250)},done={})
    restore(dict(grove=1,list=[large]))
    expect(g('.card')).to_have_count(3)
    g('.card').filter(has_text="Large test").tap()
    g('#work').tap()
    g('#checkBatch').tap()
    expect(g('#notice')).to_contain_text("smaller")
    g('#ah').fill('200')
    g('#batchAction').select_option('today')
    g('#checkBatch').tap()
    expect(g('#stats')).to_contain_text('50000 / 50250')
    undo()
    expect(g('#stats')).to_contain_text('0 / 50250')
    print("50,250-cell limit, 50,000 marks and Undo passed")
    b.close()
with sync_playwright() as p:
    for engine in sys.argv[1:]:run(p,engine)
