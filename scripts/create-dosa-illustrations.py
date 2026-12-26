"""Generate distinct, deterministic menu illustrations for dosa varieties."""
from pathlib import Path
import html
import json
import random
import re

root = Path.cwd()
out = root / "public/food-illustrations/dosa-detail"
out.mkdir(parents=True, exist_ok=True)
catalog = json.loads((root / "data/assignment-v1/dataset.json").read_text(encoding="utf-8-sig"))
names = sorted({item["name"] for restaurant in catalog["restaurants"] for item in restaurant["menu"]
                if "dosa" in item["name"].lower()})

def key(name):
    return re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()

def render(name):
    k = key(name)
    rng = random.Random(k)
    parts = [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" role="img">',
      '<title>' + html.escape(name) + '</title>',
      '<defs><radialGradient id="plate"><stop stop-color="#fffdf3"/><stop offset=".8" stop-color="#eee5d1"/><stop offset="1" stop-color="#c4bca9"/></radialGradient>',
      '<linearGradient id="table" x2="1" y2="1"><stop stop-color="#e0ceb0"/><stop offset="1" stop-color="#a89477"/></linearGradient>',
      '<filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter></defs>',
      '<path fill="url(#table)" d="M0 0h400v300H0z"/>'
    ]
    for y in range(8, 300, 15):
        parts.append(f'<path d="M0 {y} Q110 {y-6} 230 {y+3} T400 {y}" fill="none" stroke="#79664d" opacity=".12"/>')
    parts.extend([
      '<ellipse cx="195" cy="161" rx="151" ry="126" fill="#594a35" opacity=".4" filter="url(#shadow)"/>',
      '<ellipse cx="190" cy="147" rx="151" ry="129" fill="url(#plate)"/>',
      '<ellipse cx="190" cy="147" rx="132" ry="110" fill="#f5efdf" stroke="#bdb39c" stroke-width="2"/>'
    ])
    def ellipse(x,y,rx,ry,color,angle=0):
        parts.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx}" ry="{ry}" fill="{color}" transform="rotate({angle} {x:.1f} {y:.1f})"/>')
    def textured(path, base, highlight, speck, bounds, ident):
        parts.append(f'<defs><clipPath id="{ident}"><path d="{path}"/></clipPath></defs>')
        parts.append(f'<path d="{path}" fill="{base}" stroke="{speck}" stroke-width="2"/>')
        parts.append(f'<g clip-path="url(#{ident})">')
        x0,y0,x1,y1=bounds
        for _ in range(330):
            x=rng.uniform(x0,x1); y=rng.uniform(y0,y1)
            ellipse(x,y,rng.uniform(.8,3.3),rng.uniform(.5,1.7),rng.choice([highlight,speck,base]),rng.randrange(180))
        parts.append('</g>')
    def bowl(x,y,color):
        ellipse(x+2,y+4,22,20,"#948874")
        ellipse(x,y,22,20,"#d0c7b3")
        ellipse(x,y,18,16,color)
        for _ in range(25):
            a=rng.random()*6.283; r=rng.random()*13
            ellipse(x+r*__import__('math').cos(a),y+r*__import__('math').sin(a),1.5,1,"#708043")
    if "millet dosa bowl" in k:
        ellipse(168,145,91,78,"#a69c86")
        ellipse(168,142,84,71,"#d4bf88")
        for j in range(3):
            x=103+j*36
            textured(f'M{x} 163 Q{x+5} 100 {x+45} 91 L{x+69} 148 Q{x+30} 180 {x} 163Z',
                      "#bc874b","#e6bd76","#956437",(x,90,x+69,180),f"m{j}")
        bowl(282,175,"#e3d6b3")
    elif "set dosa" in k:
        for j,(x,y) in enumerate([(142,115),(219,112),(179,180)]):
            path=f'M{x-40} {y} C{x-42} {y-42} {x+40} {y-43} {x+41} {y} C{x+42} {y+38} {x-40} {y+39} {x-40} {y}Z'
            textured(path,"#e4b86c","#f9d99a","#b17b3a",(x-42,y-42,x+42,y+40),f"s{j}")
            for _ in range(18):
                a=rng.random()*6.283; r=rng.random()*29
                ellipse(x+r*__import__('math').cos(a),y+r*__import__('math').sin(a),1.8,1.3,"#a87536")
        bowl(280,180,"#cf883d")
    elif "rava dosa" in k:
        path='M64 177 Q72 103 160 75 Q230 70 269 128 L264 176 Q180 210 64 177Z'
        textured(path,"#c78c42","#ebc478","#976231",(62,70,272,210),"rava")
        parts.append('<g clip-path="url(#rava)">')
        for _ in range(80):
            x=rng.uniform(75,265); y=rng.uniform(78,199)
            ellipse(x,y,rng.uniform(1.5,4),rng.uniform(1,2.4),"#f3e4bb",rng.randrange(180))
        parts.append('</g>')
        bowl(282,189,"#e0d2ae")
    elif "mysore masala" in k:
        parts.append('<g transform="rotate(-13 170 145)">')
        textured('M65 110 Q70 98 83 99 L263 105 Q277 115 269 144 L87 166 Q68 161 65 110Z',
                 "#c77d29","#efae50","#92511e",(60,95,279,169),"mysore")
        ellipse(78,132,13,31,"#9a4c24")
        ellipse(79,132,9,25,"#d89c3e")
        for _ in range(12):
            ellipse(rng.uniform(73,85),rng.uniform(113,151),2.8,2,"#e8bb60")
        parts.append('</g>')
        bowl(276,195,"#b54e2b")
    elif "pesarattu" in k:
        textured('M65 160 Q77 77 168 69 Q245 76 269 157 Q193 205 65 160Z',
                 "#77923e","#a6b75a","#4e662b",(62,67,272,203),"green")
        for _ in range(36):
            x=rng.uniform(112,220); y=rng.uniform(106,155)
            ellipse(x,y,3,1.8,rng.choice(["#e9d4bc","#b37c9b","#e2c3cb"]),rng.randrange(180))
        bowl(280,195,"#d4ba88")
    else:
        for j in range(2):
            parts.append(f'<g transform="translate({j*14} {j*48}) rotate(-12 160 125)">')
            textured('M66 110 Q70 97 82 98 L244 101 Q255 108 251 130 L85 147 Q66 145 66 110Z',
                     "#80513a","#b17b57","#593828",(63,96,256,150),f"ragi{j}")
            ellipse(78,122,11,23,"#593828")
            ellipse(78,122,7,17,"#a06b4d")
            parts.append('</g>')
        bowl(278,195,"#748348")
    if "combo" in k:
        bowl(306,139,"#b86631")
    elif "special" in k:
        for _ in range(8):
            ellipse(rng.uniform(228,249),rng.uniform(175,188),3,1.5,"#52743a",rng.randrange(180))
    elif "large" in k:
        parts.append('<ellipse cx="190" cy="147" rx="143" ry="121" fill="none" stroke="#c3b69c" stroke-width="1.5"/>')
    return ''.join(parts) + '</svg>\n'

manifest = {}
for name in names:
    k = key(name)
    filename = k.replace(" ", "-") + ".svg"
    (out / filename).write_text(render(name), encoding="utf-8")
    manifest[k] = "/food-illustrations/dosa-detail/" + filename
(root / "src/components/dosa-dish-illustrations.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
print(f"Generated {len(manifest)} dosa illustrations")

