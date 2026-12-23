from reportlab.pdfgen.canvas import Canvas
from PIL import Image,ImageDraw,ImageFont
chart=['AAB.CDBA','B.CD.ADB','CDABBC.A','.DACDBCB','BA..ACDD']
c=Canvas('overlap.pdf',pagesize=(360,360))
c.drawString(20,200,'Legend: A coral, B plum, C green, D yellow')
c.showPage()
for n,start in enumerate([0,3]):
 im=Image.new('RGB',(720,720),'white')
 d=ImageDraw.Draw(im)
 for i in range(6):
  a=30+i*60
  c.line(a,30,a,330);c.line(30,a,330,a)
  d.line((2*a,60,2*a,660),'gray',3);d.line((60,2*a,660,2*a),'gray',3)
 c.setFont('Helvetica',36)
 for y,row in enumerate(chart):
  for x,ch in enumerate(row[start:start+5]):
   if ch=='.':continue
   c.drawCentredString(60+60*x,288-60*y,ch)
   d.text((120+120*x,120+120*y),ch,font=ImageFont.truetype('DejaVuSans.ttf',72),fill='black',anchor='mm')
 im.save('page%d.png'%n)
 c.showPage()
c.save()
