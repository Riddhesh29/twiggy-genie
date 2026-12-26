"""Create local, deterministic food illustrations for dishes without a photo."""
import hashlib
import html
import json
import math
import random
import re
from pathlib import Path

root = Path.cwd()
out = root / "public" / "food-illustrations"
out.mkdir(parents=True, exist_ok=True)
catalog = json.loads((root / "data/assignment-v1/dataset.json").read_text(encoding="utf-8-sig"))
names = sorted({re.sub(r"\s*\([^)]*\)", "", d["name"]).strip()
                for r in catalog["restaurants"] for d in r["menu"]})
names += ["Mediterranean Chickpea Bowl", "Classic Egg & Avocado Toast", "Peanut Sesame Crunch Salad",
          "Margherita DOP Pizza", "Vegan Marinara Sourdough", "Pad Thai with Crushed Peanuts",
          "Thai Green Curry with Jasmine Rice", "Prawn Tempura Platter", "Charred Corn Chaat",
          "Peanut Satay Platter", "Royal Family Biryani Feast", "Mirchi Ka Salan",
          "Truffle Mushroom Party Pack", "Aloo Paratha Platter", "Ginger Masala Chai",
          "Jain Paneer Ghee Roast Bowl", "Jain Raw Banana Kofta Curry",
          "Filter Coffee Flask", "Chilli Garlic Chicken Hakka Noodles",
          "Hyderabadi Chicken Dum Biryani", "Subz Nizami Dum Biryani", "Vegan Jackfruit Biryani",
          "Margherita DOP Pizza", "Mutton Zafrani Biryani", "Paneer Tikka Biryani"]

def key(s):
    return re.sub(r"[^a-z0-9]+", " ", re.sub(r"\s*\([^)]*\)", "", s).lower()).strip()

def draw(name):
    k = key(name)
    rng = random.Random(int(hashlib.sha256(k.encode()).hexdigest()[:16], 16))
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" role="img">',
             '<title>'+html.escape(name)+' — food illustration</title>',
             '<defs><radialGradient id="plate"><stop stop-color="#fffdf4"/><stop offset=".78" stop-color="#ede7d7"/><stop offset="1" stop-color="#c9c5b6"/></radialGradient>',
             '<linearGradient id="bg" x2="1" y2="1"><stop stop-color="#d8c7a9"/><stop offset="1" stop-color="#a8977f"/></linearGradient>',
             '<filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter></defs>',
             '<path fill="url(#bg)" d="M0 0h400v300H0z"/>']
    for y in range(12,300,16):
        parts.append(f'<path d="M0 {y} Q110 {y-8} 230 {y+3} T400 {y}" fill="none" stroke="#806e55" opacity=".10"/>')
    parts += ['<ellipse cx="205" cy="160" rx="137" ry="125" fill="#574c3d" opacity=".4" filter="url(#shadow)"/>',
              '<circle cx="200" cy="148" r="126" fill="url(#plate)"/>',
              '<circle cx="200" cy="148" r="108" fill="none" stroke="#b3ac98" stroke-width="2"/>']
    def ellipse(x,y,rx,ry,color,rot=0):
        parts.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx}" ry="{ry}" fill="{color}" transform="rotate({rot:.1f} {x:.1f} {y:.1f})"/>')
    def rect(x,y,w,h,c,rot=0):
        parts.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w}" height="{h}" rx="3" fill="{c}" transform="rotate({rot:.1f} {x:.1f} {y:.1f})"/>')
    def point(rad=86):
        a=rng.random()*math.tau; r=rad*math.sqrt(rng.random())
        return 200+r*math.cos(a),148+r*math.sin(a)
    def has(*words): return any(w in k for w in words)
    if has("dosa", "uttapam", "appam", "paratha", "kulcha", "naan", "pav bhaji", "pizza", "toast"):
        if has("dosa") and "bowl" not in k:
            parts.append('<path d="M111 190 Q130 118 228 81 Q270 104 289 166 Q220 202 111 190Z" fill="#c47b29" stroke="#9b561d" stroke-width="3"/>')
            parts.append('<path d="M111 190 Q169 136 228 81 Q269 105 289 166 Q203 163 111 190Z" fill="#e7a94c"/>')
            for _ in range(95):
                x=rng.uniform(139,258); y=rng.uniform(118,173)
                ellipse(x,y,rng.uniform(1,4),rng.uniform(1,2),rng.choice(["#b76f25","#d18a32","#f0bc66"]))
        else:
            for x,y in [(167,126),(226,153),(169,180)]:
                ellipse(x,y,50,38,"#c08739",rng.randint(-30,30))
                ellipse(x-2,y-3,46,34,"#e1a755",rng.randint(-30,30))
            for _ in range(65):
                x,y=point(72);ellipse(x,y,2,1,"#aa6a2b")
        ellipse(273,207,23,21,"#64854d");ellipse(273,207,18,16,"#769755")
    elif has("biryani", "rice", "khichdi", "pongal", "upma", "chawal"):
        ellipse(200,148,91,88,"#d3a04a")
        for _ in range(420):
            x,y=point(85);ellipse(x,y,4.2,1.3,rng.choice(["#f6d789","#e7b85e","#fff0bd","#c68430"]),rng.randrange(180))
        if has("chicken","mutton","keema","paneer","prawn","fish","jackfruit","mushroom","soya"):
            for _ in range(13):
                x,y=point(65);rect(x,y,13,9,rng.choice(["#9c542b","#c77737","#eee1a5"]),rng.randrange(180))
        for _ in range(17):
            x,y=point(74);ellipse(x,y,4,2,"#477942",rng.randrange(180))
    elif has("noodle","chow mein","momos","spring rolls","manchurian"):
        ellipse(200,148,91,87,"#b66d2d")
        if has("momos","spring rolls","manchurian"):
            for i in range(12):
                a=i*math.tau/12;x=200+63*math.cos(a);y=148+61*math.sin(a)
                ellipse(x,y,17,12,"#e9c88c",i*30)
        else:
            for _ in range(135):
                x,y=point(66);parts.append(f'<path d="M{x:.0f} {y:.0f} q18 -14 29 1 t-10 12" fill="none" stroke="{rng.choice(["#eab65e","#f8d787","#b97b30"])}" stroke-width="3" stroke-linecap="round"/>')
    elif has("salad","bowl","sprout"):
        ellipse(200,148,92,88,"#d9d1ad")
        for _ in range(165):
            x,y=point(86);ellipse(x,y,rng.randint(3,10),rng.randint(2,6),rng.choice(["#5b8845","#92ad58","#d3b55e","#b7533e","#e9d8a3","#694c81"]),rng.randrange(180))
    elif has("ladoo","kulfi","jamun","jalebi","halwa","rasmalai","custard","brownie","cake","chikki","tukda"):
        for _ in range(8):
            x,y=point(61)
            if has("cake","brownie","chikki","halwa"): rect(x,y,27,23,"#88512e",rng.randrange(90))
            else:
                ellipse(x,y,17,15,"#9f562c");ellipse(x-3,y-4,11,8,"#c97f3e")
    elif has("idli","vada","pongal","upma","puri","chaat","pav","dabeli","kathi roll","frankie","kachori","misal"):
        for i in range(10):
            a=i*math.tau/10;x=200+65*math.cos(a);y=148+61*math.sin(a)
            ellipse(x,y,21,17,"#bb7830",i*28);ellipse(x-2,y-3,17,13,"#e5ac50",i*28)
        ellipse(200,148,30,29,"#b3682c")
        for _ in range(22):
            x,y=point(24);ellipse(x,y,3,2,rng.choice(["#6a8b46","#f1cd73","#b64932"]))
    else:
        green=has("palak","green curry","saag")
        ellipse(200,148,94,90,"#85867b")
        ellipse(200,148,87,83,"#52733d" if green else "#bd642c")
        for _ in range(135):
            x,y=point(80);ellipse(x,y,4,2,rng.choice(["#66854a","#79934e","#3b6134"] if green else ["#d87b34","#e49648","#a84d27"]),rng.randrange(180))
        for _ in range(18):
            x,y=point(69)
            rect(x,y,15,12,"#efd59b" if has("paneer","kofta") else "#9b512d",rng.randrange(180))
    return "".join(parts)+"</svg>\n"

for name in sorted(set(names)):
    filename = key(name).replace(" ", "-") + ".svg"
    (out / filename).write_text(draw(name), encoding="utf-8")
manifest = {key(name): "/food-illustrations/" + key(name).replace(" ", "-") + ".svg" for name in names}
(root / "src/components/dish-illustrations.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
print("Created", len(list(out.glob("*.svg"))), "local food illustrations")
