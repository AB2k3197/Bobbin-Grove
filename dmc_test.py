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
    t.set_viewport_size(dict(width=320 if chrome else 820,height=760))
    if url!='https://grove.test/':
        expect(g('#offline')).to_have_text('Ready offline',timeout=65000)
        t.wait_for_function('!!navigator.serviceWorker.controller')
        if chrome:c.set_offline(True)
        t.reload()
    g('#dmcOpen').tap()
    expect(g('#summaryDmc')).to_contain_text('0 of 489')
    assert t.evaluate("document.querySelector('#collection').scrollWidth<=document.querySelector('#collection').clientWidth+1")
    g('#searchDmc').fill('lemon')
    g('#shadeList button').filter(has_text='444 ·').tap()
    expect(g('#summaryDmc')).to_contain_text('1 of 489')
    g('#searchDmc').fill('#056517')
    expect(g('#shadeList')).to_contain_text('699')
    g('#searchDmc').fill('310')
    g('#shadeList input').first.fill('2.5')
    g('#shadeList input').first.blur()
    g('#collection summary').tap()
    g('#pasted').fill('310,9\n99999\nAnchor 0046')
    g('#reviewDmc').tap()
    expect(g('#bulkNotice')).to_contain_text('skipped (2)')
    g('#closeDmc').tap()
    assert dict(export()['shared'])=={'DMC 444':1,'DMC 310':2.5}
    g('#dmcOpen').tap()
    g('#collection summary').tap()
    g('#dmcFile').set_input_files(dict(name='stock.csv',mimeType='text/csv',buffer=b'code,quantity\n310,1\n310,4\nBLANC\n01,0.5\nB5200,2\n444,-1\nE999,1'))
    expect(g('#pasted')).to_have_value('code,quantity\n310,1\n310,4\nBLANC\n01,0.5\nB5200,2\n444,-1\nE999,1')
    g('#reviewDmc').tap()
    expect(g('#bulkNotice')).to_contain_text('Duplicates')
    expect(g('#bulkNotice')).to_contain_text('skipped (2)')
    g('#commitDmc').tap()
    g('#onlyOwned').tap()
    expect(g('#shadeList input')).to_have_count(5)
    g('#closeDmc').tap()
    print('DMC collection, search, preview cancellation, duplicate and invalid rows passed')
    # Original portrait landscape scene with no printed grid or private content.
    from PIL import ImageDraw
    scene=Image.new('RGB',(900,1680),'#81a9ce')
    pen=ImageDraw.Draw(scene)
    pen.ellipse((450,270,630,450),fill='#ffd256')
    pen.polygon([(0,910),(370,510),(900,980),(900,1680),(0,1680)],fill='#45715c')
    buffer=io.BytesIO()
    scene.save(buffer,format='PNG')
    with t.expect_file_chooser() as picker:g('#start').tap()
    picker.value.set_files(dict(name='Sunrise.png',mimeType='image/png',buffer=buffer.getvalue()))
    expect(g('#detected')).to_contain_text('No regular grid')
    t.get_by_label('Columns',exact=True).fill('500')
    t.get_by_label('Rows',exact=True).fill('500')
    g('#build').tap()
    expect(g('#gridLimit')).to_contain_text('maximum 300 columns and 560 rows')
    expect(g('#gridLimit')).to_contain_text('1500 × 1500')
    g('#advanced summary').tap()
    t.get_by_label('Left',exact=True).fill('90')
    expect(g('#gridLimit')).to_contain_text('maximum 270 columns')
    t.get_by_label('Columns',exact=True).fill('100')
    expect(g('#extent')).to_contain_text('100 × 500')
    g('#home').tap()
    print('Portrait no-grid detection, exact limits and manual override passed')
    im=Image.open('page0.png').convert('RGB')
    for y in range(70,170):
        for x in range(70,170):
            if im.getpixel((x,y))[0]<90:im.putpixel((x,y),(227,29,66))
    buffer=io.BytesIO()
    im.save(buffer,format='PNG')
    with t.expect_file_chooser() as picker:g('#start').tap()
    picker.value.set_files(dict(name='Pines.png',mimeType='image/png',buffer=buffer.getvalue()))
    g('#build').tap()
    g('#threads button').nth(1).tap()
    g('#edit').tap()
    g('#near').tap()
    expect(g('#matches button').first).to_contain_text('666')
    g('#matches button').first.tap()
    g('#cancel').tap()
    expect(g('#threads')).not_to_contain_text('DMC 666')
    for i,code in enumerate(['444','699','444','311'],1):
        g('#threads button').nth(i).tap()
        g('#edit').tap()
        if i==1:
            g('#code').fill('Anchor 0046')
            g('#apply').tap()
            expect(g('#dialog')).to_be_visible()
        g('#code').fill(code)
        g('#matches button').first.tap()
        g('#apply').tap()
    g('#keyLegend summary').tap()
    expect(g('#keyRows')).to_contain_text('+ · DMC 444')
    expect(g('#keyRows')).to_contain_text('− · DMC 699')
    assert g('#keyRows img').count()>=4
    g('#home').tap()
    data=export()
    assert dict(data['shared'])=={'DMC 310':4,'DMC 444':1,'DMC BLANC':1,'DMC 01':.5,'DMC B5200':2}
    threads=data['list'][0]['threads']
    assert threads[0]['symbol']==threads[2]['symbol']=='+' and len(set(x['symbol'] for x in threads[:4]))==3
    assert threads[0]['thumb'] and threads[0]['ink']!=threads[0]['color']
    print('Color hint, DMC-only assignment, duplicate code symbols and source evidence passed')
    if chrome:c.set_offline(False)
    fresh=b.new_context(**options)
    if url=='https://grove.test/':fresh.route('**/*',route)
    t=fresh.new_page()
    t.on('dialog',lambda d:d.dismiss())
    t.goto(url,timeout=65000)
    g=t.locator
    data['list'].append(dict(name='Legacy',cols=2,rows=2,cells={'0,0':1},done={'0,0':True},threads=[dict(id=1,name='Anchor 0046',symbol='*',color='#228866')]))
    restore(data)
    expect(g('.card')).to_have_count(2)
    result=export()
    assert dict(result['shared'])==dict(data['shared'])
    assert next(p for p in result['list'] if p['name']=='Pines')['threads']==threads
    assert next(p for p in result['list'] if p['name']=='Legacy')['threads']==data['list'][1]['threads']
    g('#dmcOpen').tap()
    expect(g('#summaryDmc')).to_contain_text('5 of 489')
    print('Fresh profile DMC and legacy Anchor restoration passed')
    b.close()
with sync_playwright() as p:
    for engine in sys.argv[1:]:run(p,engine)
