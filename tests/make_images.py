import os, struct, math, sys
from PIL import Image, ImageDraw, ImageFilter
SD = sys.argv[1]
os.makedirs(SD+"/.sleep", exist_ok=True); os.makedirs(SD+"/sleep", exist_ok=True)
def scene(w,h):
    im = Image.new("RGB",(w,h))
    d = ImageDraw.Draw(im)
    for y in range(h):
        c = int(120+100*y/h); d.line([(0,y),(w,y)], fill=(c, c-20, 200-c//3))
    d.ellipse([w*0.2,h*0.15,w*0.8,h*0.45], fill=(250,220,120))
    d.polygon([(0,h*0.8),(w*0.35,h*0.45),(w*0.7,h*0.75),(w,h*0.55),(w,h),(0,h)], fill=(40,70,50))
    d.rectangle([w*0.45,h*0.6,w*0.55,h*0.9], fill=(90,50,30))
    return im
# /sleep.bmp : 24 bits, plus grand que l'écran
scene(1200,1800).save(SD+"/sleep.bmp")
# /.sleep/a.bmp : 8 bits palette, taille écran X3
scene(528,792).convert("L").convert("P").save(SD+"/.sleep/a.bmp")
# /.sleep/b.bmp : 1 bit, plus petit que l'écran
scene(400,600).convert("L").convert("1").save(SD+"/.sleep/b.bmp")
# /sleep/c.bmp : 32 bits
scene(528,792).convert("RGBA").save(SD+"/sleep/c.bmp")
# /sleep/d.bmp : 2 bits natif CrossPoint (écrit à la main)
im = scene(528,792).convert("L"); w,h = im.size; px = im.load()
rowb = ((w*2+31)//32)*4; pal = b"".join(bytes([v,v,v,0]) for v in (0,85,170,255))
data = bytearray()
for y in range(h-1,-1,-1):
    row = bytearray(rowb)
    for x in range(w):
        v = px[x,y]*4//256; row[x//4] |= v << (6-2*(x%4))
    data += row
off = 14+40+len(pal)
hdr = b"BM"+struct.pack("<IHHI", off+len(data),0,0,off)+struct.pack("<IiiHHIIiiII",40,w,h,1,2,0,len(data),2835,2835,4,0)
open(SD+"/sleep/d.bmp","wb").write(hdr+pal+data)
# fichier non-BMP à ignorer
open(SD+"/.sleep/notes.txt","w").write("x")
