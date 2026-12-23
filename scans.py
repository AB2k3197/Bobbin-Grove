"""Generate a two-sheet, image-only PDF. No fonts are used for chart symbols."""
from PIL import Image, ImageDraw, ImageFilter
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader
import random, io
rng=random.Random(819)
design=[''.join(rng.choice('01234..') for _ in range(37)) for _ in range(19)]
def generate():
 c=Canvas('scanned.pdf',invariant=True)
 for start,cols,pitch in [(0,23,38),(20,17,52)]:
    w,h=pitch*(cols+4),pitch*24
    im=Image.new('L',(w,h),250)
    d=ImageDraw.Draw(im)
    for i in range(cols+1):
        x=(i+2)*pitch
        d.line((x,2*pitch,x,21*pitch),90 if i%10==0 else 175,2 if i%10==0 else 1)
    for j in range(20):
        y=(j+2)*pitch
        d.line((2*pitch,y,(cols+2)*pitch,y),90 if j%10==0 else 175,2 if j%10==0 else 1)
    for j,row in enumerate(design):
        for i,v in enumerate(row[start:start+cols]):
            x,y=int((i+2.5)*pitch),int((j+2.5)*pitch)
            r=round(.23*pitch)
            if v=='0':d.ellipse((x-r,y-r,x+r,y+r),fill=24)
            if v=='1':d.ellipse((x-r,y-r,x+r,y+r),outline=24,width=round(pitch*.08))
            if v=='2':d.polygon([(x-r,y+r),(x+r,y+r),(x,y-r)],fill=24)
            if v=='3':
                d.line((x-r,y,x+r,y),24,round(pitch*.1))
                d.line((x,y-r,x,y+r),24,round(pitch*.1))
            if v=='4':d.polygon([(x-r,y),(x,y+r),(x+r,y),(x,y-r)],fill=24)
    d.text((pitch*2,22*pitch),'Sheet '+str(start//20+1)+'   /   Three repeated columns',fill=25)
    out=io.BytesIO()
    im.filter(ImageFilter.GaussianBlur(.45)).save(out,format='JPEG',quality=73)
    c.setPageSize((w/2,h/2))
    c.drawImage(ImageReader(out),0,0,w/2,h/2)
    c.showPage()
 c.save()
if __name__=='__main__':generate()
