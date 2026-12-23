from PIL import Image, ImageDraw
for size in [192,512]:
 im=Image.new('RGB',(512,512),'#173f37')
 d=ImageDraw.Draw(im)
 for x,y,c in [(256,137,'#f8ba75'),(137,256,'#fef5db'),(375,256,'#fef5db'),(256,375,'#f0805c')]:
  for i in [-1,1]:d.line((x-39,y-i*39,x+39,y+i*39),c,30)
 im.resize((size,size)).save('dist/%s.png'%size)
im=Image.new('RGB',(600,600),'#e6ebd7')
d=ImageDraw.Draw(im)
for y,row in enumerate(['   rr','  rrrr   yy',' rrYYrr yyyy',' rrYYrr yrry','  rrrr   yy','   gg    g','    g   gg','ggg g  g  ggg',' gggg  g ggg','    ggggg','     gg','  oooooooo','   oooooo','   oooooo','    oooo']):
 for x,t in enumerate(row):
  if t==' ':continue
  a,b=x*40+48,y*40+20
  for i in [-1,1]:d.line((a-14,b-i*14,a+14,b+i*14),dict(r='#ca5138',Y='#ffce62',g='#226353',y='#e99526',o='#a85b41')[t],9)
im.save('dist/garden.png')
