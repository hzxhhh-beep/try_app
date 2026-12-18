"""Draw the app's original sail mark for launcher and window icons."""
from pathlib import Path
from PIL import Image, ImageDraw
root=Path(__file__).resolve().parents[1]
def mark(size,solid=False):
    img=Image.new("RGBA",(800,800),"#345ce0" if solid else (0,0,0,0))
    d=ImageDraw.Draw(img)
    d.rounded_rectangle((0,0,799,799),190,"#345ce0")
    for ps,fill in [([(6,25),(24,6),(20,23)],"white"),([(23,22),(26,10),(32,22)],"#8de3ff"),([(6,27),(34,24),(26,32),(13,32)],"white")]:
        d.polygon([(x*20,y*20) for x,y in ps],fill)
    return img.resize((size,size),Image.Resampling.LANCZOS)
(root/'windows').mkdir(exist_ok=True)
mark(256).save(root/'windows'/'app.ico',sizes=[(n,n) for n in [16,24,32,48,64,128,256]])
out=root/'android'/'res'/'drawable-nodpi'
out.mkdir(parents=True,exist_ok=True)
mark(192).save(out/'icon.png')
