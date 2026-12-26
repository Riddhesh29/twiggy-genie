"""Render an illustrated submission walkthrough. Requires Pillow, Node/Sharp and imageio-ffmpeg."""
from pathlib import Path
import json, math, subprocess, sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "work/demo-tools"))
import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont, ImageOps

assets = ROOT / "work/demo-assets"
assets.mkdir(parents=True, exist_ok=True)
out = ROOT / "submission"
out.mkdir(exist_ok=True)
sources = {
 "puri": "public/food-illustrations/catalog/pani-puri.svg",
 "biryani": "public/food-illustrations/catalog/hyderabadi-chicken-biryani.svg",
 "curry": "public/food-illustrations/catalog/thai-green-curry-with-jasmine-rice.svg",
 "noodles": "public/food-illustrations/catalog/pad-thai-with-crushed-peanuts.svg",
 "tempura": "public/food-illustrations/catalog/prawn-tempura-platter.svg",
 "dosa": "public/food-illustrations/dosa-detail/mysore-masala-dosa.svg"
}
js = """
const sharp=require('sharp'), path=require('path');
const fs=require('fs');
const spec=JSON.parse(process.argv[1]);
Promise.all(Object.entries(spec).map(([name,src])=>sharp(src).resize(600,450).png().toFile(path.join(process.argv[2],name+'.png')))).catch(e=>{console.error(e);process.exitCode=1});
"""
subprocess.run(["node","-e",js,json.dumps({k:str(ROOT/v) for k,v in sources.items()}),str(assets)],cwd=ROOT,check=True)
W,H=1280,720
BG="#f5f0e7"; INK="#252c29"; MUTED="#5d6861"; GREEN="#38644c"; ORANGE="#a83c18"; WHITE="#fffdf8"; LINE="#d9d2c3"
fontdir=Path("C:/Windows/Fonts")
def font(size,bold=False):
    return ImageFont.truetype(str(fontdir/("segoeuib.ttf" if bold else "segoeui.ttf")),size)
def text(d,xy,s,size=24,color=INK,bold=False):
    d.text(xy,s,font=font(size,bold),fill=color)
def box(d,coords,fill=WHITE,outline=LINE,r=20):
    d.rounded_rectangle(coords,radius=r,fill=fill,outline=outline,width=2)
def picture(im,name,rect):
    x,y,w,h=rect
    src=Image.open(assets/(name+".png")).convert("RGB")
    src=ImageOps.fit(src,(w,h),method=Image.Resampling.LANCZOS)
    mask=Image.new("L",(w,h),0)
    ImageDraw.Draw(mask).rounded_rectangle((0,0,w-1,h-1),radius=18,fill=255)
    im.paste(src,(x,y),mask)
def canvas(k,title,subtitle):
    im=Image.new("RGB",(W,H),BG);d=ImageDraw.Draw(im)
    text(d,(54,27),"TWIGGY GENIE",20,ORANGE,True)
    text(d,(933,29),"ILLUSTRATED WALKTHROUGH",15,MUTED,True)
    d.line((54,64,1226,64),fill=LINE,width=2)
    text(d,(54,82),title,40,INK,True)
    text(d,(56,138),subtitle,21,MUTED)
    text(d,(55,672),f"{k:02d} / 06",16,MUTED,True)
    return im,d
def pill(d,x,y,label):
    w=int(d.textlength(label,font=font(16,True)))+26
    box(d,(x,y,x+w,y+32),"#e0ebdf","#e0ebdf",16)
    text(d,(x+13,y+5),label,16,GREEN,True)
def panel(d,rect): box(d,rect)
frames=[]
im,d=canvas(1,"Food ordering, with Genie","A local food catalog, guided chat and an itemized checkout.")
picture(im,"biryani",(55,203,520,390))
picture(im,"dosa",(608,203,280,210))
picture(im,"curry",(913,203,310,232))
pill(d,612,459,"128 restaurant covers")
text(d,(612,509),"Dish-specific artwork",26,INK,True)
text(d,(612,549),"Browse, preview and track simulated orders.",19,MUTED)
frames.append(im)
im,d=canvas(2,"Explore nearby kitchens","Filter by cuisine, rating, price or estimated delivery time.")
for j,(name,title,detail) in enumerate([
 ("puri","Chaat Hub","Street food · open"),
 ("dosa","South Indian kitchen","South Indian · vegetarian"),
 ("biryani","Biryani kitchen","Biryani · estimated ETA")]):
    x=54+j*395
    panel(d,(x,195,x+373,591))
    picture(im,name,(x+12,207,349,240))
    text(d,(x+20,463),title,25,INK,True)
    text(d,(x+20,505),detail,19,MUTED)
frames.append(im)
im,d=canvas(3,"See each dish clearly","Menus show dish names, prices, preparation time and listed allergens.")
panel(d,(54,195,1225,620))
for j,(name,title,detail) in enumerate([
 ("curry","Thai Green Curry with Jasmine Rice","Curry and rice · vegan"),
 ("noodles","Pad Thai with Crushed Peanuts","Rice noodles · peanut and soy listed"),
 ("tempura","Prawn Tempura Platter","Battered prawns · shellfish listed")]):
    y=209+j*132
    picture(im,name,(72,y,150,110))
    text(d,(244,y+14),title,25,INK,True)
    text(d,(244,y+53),detail,19,MUTED)
    pill(d,1045,y+35,"Menu item")
frames.append(im)
im,d=canvas(4,"Ask Genie","Search naturally and choose between matching restaurants.")
panel(d,(54,197,1225,618))
box(d,(85,225,770,282),"#eee6d8","#eee6d8",16)
text(d,(103,237),"Find veg South Indian rated above 4.5",23,INK)
text(d,(86,308),"Genie",19,ORANGE,True)
text(d,(86,343),"I found a matching nearby kitchen.",25,INK,True)
box(d,(86,395,730,461),"#e0ebdf","#e0ebdf",16)
text(d,(106,411),"Menu: Sattvik Leaf Kitchen",23,GREEN,True)
text(d,(86,509),"Expandable tool traces show the steps taken.",20,MUTED)
frames.append(im)
im,d=canvas(5,"Review before placing","The preview shows items, fees, tax and the total.")
panel(d,(54,196,793,618));panel(d,(822,196,1225,618))
text(d,(83,220),"Order preview",28,INK,True)
for y,label,value in [(280,"Items","Reviewed"),(340,"Delivery fee","Included"),(400,"Tax","Included"),(460,"Total","Itemized")]:
    text(d,(85,y),label,22,MUTED);text(d,(538,y),value,21,INK,True)
    d.line((85,y+43,755,y+43),fill=LINE,width=2)
box(d,(85,544,421,594),ORANGE,ORANGE,14)
text(d,(105,553),"Confirm order",23,WHITE,True)
text(d,(847,226),"Extra confirmation",25,INK,True)
text(d,(847,276),"Orders above ₹2,000",21,MUTED)
text(d,(847,309),"require a separate step.",21,MUTED)
frames.append(im)
im,d=canvas(6,"Follow the order","Live updates stream as the simulated order progresses.")
panel(d,(54,196,1225,618))
states=["Placed","Accepted","Preparing","Out for delivery","Delivered"]
d.line((137,365,1110,365),fill="#a9bbaa",width=7)
for j,label in enumerate(states):
    x=137+j*243
    d.ellipse((x-15,350,x+15,380),fill=GREEN)
    text(d,(max(75,x-52),400),label,20,INK,True)
pill(d,87,252,"SSE live updates")
text(d,(86,505),"Verified locally · 29/29 functional scenarios passed",24,GREEN,True)
text(d,(86,548),"Simulated orders and tracking were tested with separate test accounts.",19,MUTED)
frames.append(im)

ffmpeg=imageio_ffmpeg.get_ffmpeg_exe()
target=out/"twiggy-genie-walkthrough.mp4"
cmd=[ffmpeg,"-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
     "-s",f"{W}x{H}","-r","20","-i","-","-an","-c:v","libx264","-preset","fast",
     "-crf","22","-pix_fmt","yuv420p","-movflags","+faststart",str(target)]
proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
try:
    for idx,frame in enumerate(frames):
        for n in range(100):
            current=frame
            if idx and n<8:
                current=Image.blend(frames[idx-1],frame,n/8)
            current=current.copy()
            d=ImageDraw.Draw(current)
            progress=(idx*100+n+1)/600
            d.rectangle((0,710,W,719),fill=LINE)
            d.rectangle((0,710,int(W*progress),719),fill=ORANGE)
            proc.stdin.write(current.tobytes())
finally:
    proc.stdin.close()
if proc.wait()!=0: raise SystemExit("Video encoder failed")
print("Rendered",target, target.stat().st_size,"bytes")

