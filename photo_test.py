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
    def upload(image):
        stream=io.BytesIO()
        image.save(stream,format="PNG")
        g('#fromPhoto').tap()
        g('#picture').set_input_files(dict(name='Leaf.png',mimeType='image/png',buffer=stream.getvalue()))
        expect(g('#settings')).to_be_visible()
    def fits():
        assert t.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    def preview():
        g('#generate').tap()
        expect(g('#result')).to_be_visible()
        fits()
    diagonal=Image.new('RGBA',(8,8),'white')
    for y in range(8):
        for x in range(y):diagonal.putpixel((x,y),(5,101,23,255))
    diagonal.putpixel((7,0),(0,0,0,0))
    upload(diagonal)
    g('#across').fill('8')
    expect(g('#down')).to_have_value('8')
    g('#colors').fill('2')
    g('#blank').check()
    preview()
    expect(g('#photoCount')).to_contain_text('28 stitches · 36 blank')
    g('#blank').uncheck()
    preview()
    expect(g('#photoCount')).to_contain_text('63 stitches · 1 blank')
    expect(g('#photoKey')).to_contain_text('DMC B5200')
    expect(g('#photoKey')).to_contain_text('DMC 699')
    with t.expect_download() as download:g('#saveArt').tap()
    assert Image.open(download.value.path()).convert('RGBA').tobytes()==diagonal.tobytes()
    g('#make').tap()
    expect(g('#note')).to_contain_text('Saved')
    fits()
    # Each rendered square has flat edges and a contrasting centered mark.
    board=t.evaluate("""() => {
      const c=document.querySelector('#board'),ctx=c.getContext('2d'),d=ctx.getTransform().a,
        w=c.width/d,h=c.height/d,s=Math.min((w-24)/8,(h-24)/8,68);
      return [[0,0],[0,1],[1,2],[7,0]].map(([x,y])=>{
        const left=w/2+(x-4)*s,top=h/2+(y-4)*s;
        const pix=(i,j)=>Array.from(ctx.getImageData(Math.floor((left+i*s)*d),Math.floor((top+j*s)*d),1,1).data);
        return [[.15,.15],[.85,.15],[.15,.85],[.85,.85],...Array.from({length:61},(_,i)=>[.5,.2+i*.01])].map(a=>pix(...a));
      });
    }""")
    for row,color in zip(board,[[255,255,255,255],[5,101,23,255],[5,101,23,255],[0,0,0,0]]):
        assert all(v==color for v in row[:4]),board
        if color[3]:assert any(v!=color for v in row[4:]),board
    g('#home').tap()
    data=export()
    chart=data['list'][0]
    assert {v['name']:v['symbol'] for v in chart['threads']}=={'DMC 699':'−','DMC B5200':'○'}
    for y in range(8):
        for x in range(8):
            if (x,y)==(7,0):continue
            assert chart['threads'][chart['cells'][f'{x},{y}']-1]['name']==('DMC 699' if x<y else 'DMC B5200')
    restore(data)
    expect(g('.card')).to_have_count(2)
    assert all(p['cells']==chart['cells'] and p['threads']==chart['threads'] for p in export()['list'])
    print('8×8 diagonal, blank, white, transparent, PNG, board fills, marks and restored backup passed')
    sky=Image.new('RGB',(180,270))
    sky.putdata([(min(255,40+x+y//3),min(255,100+y//2),200-x//2) for y in range(270) for x in range(180)])
    upload(sky)
    g('#across').fill('100')
    expect(g('#down')).to_have_value('150')
    g('#colors').fill('12')
    preview()
    g('#ratio').uncheck()
    g('#across').fill('501')
    g('#down').fill('500')
    expect(g('#generate')).to_be_disabled()
    g('#across').fill('500')
    preview()
    expect(g('#photoCount')).to_contain_text('250000 stitches')
    g('#art canvas').tap(position={'x':1,'y':1})
    expect(g('#positionPhoto')).to_contain_text('Columns 1–9 · Rows 1–7')
    g('#make').tap()
    expect(g('#note')).to_contain_text('Saved',timeout=60000)
    g('#home').tap()
    large=max(export()['list'],key=lambda p:p['rows'])
    assert len(large['cells'])==250000 and len(large['threads'])==len(set(v['symbol'] for v in large['threads']))==12
    print('100×150 locked and 500×500 center crop gradient, 12 threads, autosave and export passed')
    b.close()
with sync_playwright() as p:
    for engine in sys.argv[1:]:run(p,engine)
