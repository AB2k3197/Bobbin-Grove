"""Regenerate a small synthetic key and matching chart without touching other fixtures."""
from reportlab.pdfgen.canvas import Canvas
c=Canvas('legend.pdf',pagesize=(360,360),invariant=True)
for i,text in enumerate(['Thread key','A  DMC 310','B  Anchor 0046','C DMC B5200','D','2026','DMC 12345','DMC 14 count','DMC 12/17']):
    c.drawString(20,330-24*i,text)
c.drawString(42,234,'DMC')
c.drawString(80,234,'666')
c.showPage()
for i in range(6):
    a=30+i*60
    c.line(a,30,a,330)
    c.line(30,a,330,a)
c.setFont('Helvetica',36)
for y in range(5):
    for x in range(5):
        c.drawCentredString(60+60*x,288-60*y,'ABCD'[(x+y)%4])
c.save()
