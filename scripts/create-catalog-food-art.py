"""Render catalog-specific food illustrations using local, deterministic SVG artwork."""
from pathlib import Path
import json, math, random, re, html

ROOT = Path.cwd()
OUT = ROOT / "public/food-illustrations/catalog"
OUT.mkdir(parents=True, exist_ok=True)
def key(s):
    return re.sub(r"[^a-z0-9]+", " ", re.sub(r"\s*\([^)]*\)", "", s).lower()).strip()

# Each recipe specifies the presentation, main color and visible ingredient.
RECIPES = """
Aloo Paratha|flatbread|gold|potato
Aloo Tikki Chaat|chaat|gold|potato
Ambur Chicken Biryani|biryani|saffron|chicken
Amritsari Kulcha|flatbread|cream|onion
Appam with Vegetable Stew|appam|cream|vegetable
Avocado Quinoa Bowl|salad|green|avocado
Besan Ladoo|balls|gold|nut
Bhel Puri|chaat|gold|puffed
Brown Rice Buddha Bowl|salad|brown|grain
Butter Chicken|curry|orange|chicken
Caramel Custard|custard|cream|caramel
Chicken 65 Biryani|biryani|red|chicken
Chicken Chow Mein|noodles|gold|chicken
Chicken Fried Rice|rice|cream|chicken
Chicken Kathi Roll|roll|gold|chicken
Chicken Momos|dumplings|cream|chicken
Chickpea Protein Bowl|salad|gold|chickpea
Chilli Chicken|stirfry|red|chicken
Chilli Garlic Prawns|stirfry|red|prawn
Chilli Paneer|stirfry|red|paneer
Chocolate Brownie|cake|chocolate|chocolate
Chocolate Fudge Cake|cake|chocolate|cream
Chole Bhature|bread_dip|brown|chickpea
Coastal Fish Thali|thali|orange|fish
Corn Chaat|chaat|gold|corn
Crab Masala|curry|red|crab
Crab Pepper Fry|seafood|brown|crab
Curd Rice|rice|cream|yogurt
Dabeli|sandwich|gold|potato
Dahi Puri Chaat|puri|cream|yogurt
Dahi Vada|dumplings|cream|yogurt
Dal Makhani|curry|brown|lentil
Dal Tadka|curry|gold|lentil
Donne Chicken Biryani|biryani|green|chicken
Egg Biryani|biryani|saffron|egg
Egg Fried Rice|rice|gold|egg
Fish Biryani|biryani|saffron|fish
Fish Fry|seafood|gold|fish
Fish Moilee|curry|cream|fish
Fruit Custard|custard|cream|fruit
Gajar Halwa|halwa|orange|nut
Garlic Naan|flatbread|cream|garlic
Garlic Noodles|noodles|gold|garlic
Grilled Chicken Bowl|salad|green|chicken
Grilled Paneer Bowl|salad|green|paneer
Grilled Tofu Bowl|salad|green|tofu
Gulab Jamun|balls|brown|syrup
Hot Garlic Noodles|noodles|red|garlic
Hyderabadi Chicken Dum Biryani|biryani|saffron|chicken
Idli Sambar|idli|cream|lentil
Jackfruit Biryani|biryani|saffron|jackfruit
Jalebi|spiral|orange|syrup
Kachori Chaat|chaat|gold|lentil
Kadai Paneer|curry|red|paneer
Kanchipuram Idli|idli|gold|lentil
Keema Biryani|biryani|saffron|mince
Kesar Kulfi|kulfi|cream|saffron
Kolkata Chicken Biryani|biryani|saffron|potato
Kung Pao Chicken|stirfry|brown|chicken
Kulfi|kulfi|cream|nut
Lemon Rice|rice|gold|lemon
Lentil Salad|salad|brown|lentil
Lucknowi Chicken Biryani|biryani|cream|chicken
Malai Kofta|curry|cream|kofta
Malai Kulfi|kulfi|cream|cream
Mangalorean Fish Curry|curry|red|fish
Medu Vada|vada|gold|lentil
Millet Khichdi|rice|gold|lentil
Misal Pav|bread_dip|red|sprouts
Moong Dal Halwa|halwa|gold|nut
Motichoor Ladoo|balls|orange|grain
Mushroom Biryani|biryani|saffron|mushroom
Mutton Dum Biryani|biryani|saffron|mutton
Oats Vegetable Bowl|salad|cream|vegetable
Onion Uttapam|uttapam|gold|onion
Palak Paneer|curry|green|paneer
Paneer Biryani|biryani|saffron|paneer
Paneer Frankie Roll|roll|gold|paneer
Paneer Manchurian|stirfry|brown|paneer
Paneer Tikka Masala|curry|orange|paneer
Paneer Tikka Salad|salad|green|paneer
Pani Puri|puri|gold|potato
Pav Bhaji|bread_dip|orange|vegetable
Peanut Chikki|brittle|gold|nut
Prawn Biryani|biryani|saffron|prawn
Prawn Curry|curry|orange|prawn
Prawn Ghee Roast|seafood|red|prawn
Prawn Masala|curry|red|prawn
Puttu Kadala Curry|puttu|cream|chickpea
Quinoa Salad|salad|cream|grain
Ragda Pattice Chaat|chaat|gold|potato
Rajma Chawal|thali|red|bean
Rasmalai|rasmalai|cream|saffron
Rava Upma|upma|cream|vegetable
Rogan Josh|curry|red|mutton
Salmon Tikka|kebab|orange|fish
Sambar Vada|vada|gold|lentil
Samosa Chaat|samosa|gold|potato
Schezwan Fried Rice|rice|red|vegetable
Schezwan Noodles|noodles|red|vegetable
Shahi Paneer|curry|cream|paneer
Shahi Tukda|toast|gold|cream
Soya Chaap Biryani|biryani|saffron|tofu
Sprouted Moong Salad|salad|green|sprouts
Sprouts Chaat|chaat|green|sprouts
Squid Fry|seafood|gold|squid
Tandoori Chicken|whole_chicken|red|chicken
Tandoori Chicken Tikka|kebab|red|chicken
Tandoori Fish Tikka|kebab|orange|fish
Thalassery Chicken Biryani|biryani|saffron|chicken
Tofu Protein Salad|salad|green|tofu
Vada Pav|sandwich|gold|potato
Veg Dum Biryani|biryani|saffron|vegetable
Veg Hakka Noodles|noodles|gold|vegetable
Veg Manchurian|stirfry|brown|vegetable
Veg Momos|dumplings|cream|vegetable
Veg Spring Rolls|springroll|gold|vegetable
Veg Thali Coastal|thali|gold|vegetable
Vegetable Oats Khichdi|rice|gold|vegetable
Ven Pongal|upma|cream|lentil
Hyderabadi Chicken Biryani|biryani|saffron|chicken
Sev Puri Chaat|puri|gold|potato
Aloo Paratha Platter|flatbread|gold|potato
Charred Corn Chaat|chaat|gold|corn
Chilli Garlic Chicken Hakka Noodles|noodles|red|chicken
Classic Egg & Avocado Toast|toast|gold|egg
Filter Coffee Flask|drink|brown|cream
Ginger Masala Chai|drink|brown|cream
Jain Paneer Ghee Roast Bowl|curry|red|paneer
Jain Raw Banana Kofta Curry|curry|orange|kofta
Margherita DOP Pizza|pizza|gold|paneer
Masala Dosa|dosa|gold|potato
Mediterranean Chickpea Bowl|salad|gold|chickpea
Mirchi Ka Salan|curry|brown|vegetable
Mutton Zafrani Biryani|biryani|saffron|mutton
Pad Thai with Crushed Peanuts|pad_thai|gold|nut
Paneer Tikka Biryani|biryani|saffron|paneer
Peanut Satay Platter|satay|gold|nut
Peanut Sesame Crunch Salad|salad|green|nut
Prawn Tempura Platter|tempura|gold|prawn
Royal Family Biryani Feast|biryani|saffron|chicken
Subz Nizami Dum Biryani|biryani|saffron|vegetable
Thai Green Curry with Jasmine Rice|thai_curry|green|vegetable
Truffle Mushroom Party Pack|party_pizza|brown|mushroom
Vegan Jackfruit Biryani|biryani|saffron|jackfruit
Vegan Marinara Sourdough|pizza|red|vegetable
"""

PALETTES = {
 "gold":("#d79737","#f0c76a","#a86724"), "saffron":("#e5b84c","#fff0b2","#b37a28"),
 "cream":("#e3cf9b","#fff1c8","#b49b66"), "orange":("#c66a2c","#ed994b","#95431f"),
 "red":("#a7472a","#d77941","#71351f"), "brown":("#805333","#b38350","#503724"),
 "green":("#5e873f","#a8ba62","#3d5d30"), "chocolate":("#62402d","#986044","#38251d")
}
def render(name, form, palette, ingredient):
    rng=random.Random(key(name)); base,light,dark=PALETTES[palette]
    p=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" role="img">',
       '<title>'+html.escape(name)+'</title>',
       '<defs><radialGradient id="plate"><stop stop-color="#fffaf0"/><stop offset=".8" stop-color="#e9dfc9"/><stop offset="1" stop-color="#b7ad99"/></radialGradient>',
       '<linearGradient id="table" x2="1" y2="1"><stop stop-color="#cbb593"/><stop offset="1" stop-color="#927b60"/></linearGradient>',
       '<filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter></defs>',
       '<path fill="url(#table)" d="M0 0h400v300H0z"/>']
    for y in range(4,300,14):
        p.append(f'<path d="M0 {y} Q100 {y-5} 230 {y+3} T400 {y}" fill="none" stroke="#6c573e" opacity=".12"/>')
    def el(x,y,rx,ry,c,a=0,op=1):
        p.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" fill="{c}" opacity="{op}" transform="rotate({a:.1f} {x:.1f} {y:.1f})"/>')
    def rect(x,y,w,h,c,a=0):
        p.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="3" fill="{c}" transform="rotate({a:.1f} {x:.1f} {y:.1f})"/>')
    def pt(x,y,rx,ry):
        a=rng.random()*math.tau; r=math.sqrt(rng.random())
        return x+rx*r*math.cos(a), y+ry*r*math.sin(a)
    def plate(x,y,rx,ry):
        p.append(f'<ellipse cx="{x+4}" cy="{y+9}" rx="{rx}" ry="{ry}" fill="#554632" opacity=".45" filter="url(#shadow)"/>')
        el(x,y,rx,ry,"url(#plate)")
        p.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx*.88}" ry="{ry*.87}" fill="none" stroke="#b6aa91" stroke-width="1.7"/>')
    def garnish(x,y,rx,ry):
        for _ in range(12):
            a,b=pt(x,y,rx,ry); el(a,b,3.8,1.5,"#47713a",rng.randrange(180))
    def bowl(x,y,rx,ry,c):
        el(x+2,y+5,rx+1,ry+1,"#776952")
        el(x,y,rx,ry,"#c7b99d")
        el(x,y-1,rx-3,ry-3,c)
    def pieces(x,y,rx,ry,kind,n=16):
        for _ in range(n):
            a,b=pt(x,y,rx,ry); rot=rng.randrange(180)
            if kind in ("paneer","tofu","potato","jackfruit"):
                rect(a,b,11,9,{"paneer":"#f0d594","tofu":"#e8d6a6","potato":"#e8b74c","jackfruit":"#d6ad60"}[kind],rot)
            elif kind in ("prawn","squid"):
                p.append(f'<path d="M{a:.1f} {b:.1f} q-9 -7 -12 1 q-2 9 9 9" fill="none" stroke="#e49a6b" stroke-width="5" stroke-linecap="round"/>')
            elif kind in ("chickpea","lentil","bean","corn","grain","sprouts","puffed"):
                el(a,b,4 if kind in ("chickpea","bean") else 3,3,
                   {"bean":"#83362c","corn":"#e8b938","lentil":"#b48642","sprouts":"#7a9a45","puffed":"#eee0a7","grain":"#e5c58b","chickpea":"#d6a958"}[kind],rot)
            elif kind=="egg":
                el(a,b,8,6,"#f5e9c8",rot);el(a,b,3,3,"#e5aa30")
            elif kind=="fruit":
                rect(a,b,8,7,rng.choice(["#b34b36","#df9e36","#6d8040"]),rot)
            elif kind=="avocado":
                el(a,b,10,3.5,"#91b654",rot)
            elif kind in ("fish","crab"):
                rect(a,b,15,8,rng.choice(["#d89956","#b96839","#e0a96e"]),rot)
            else:
                el(a,b,7,5,rng.choice([dark,"#ab6638","#d48b4d"]),rot)
    def texture(x,y,rx,ry,colors,n=180):
        for _ in range(n):
            a,b=pt(x,y,rx,ry); el(a,b,rng.uniform(.8,2.8),rng.uniform(.6,1.4),rng.choice(colors),rng.randrange(180),.8)
    def grains(x,y,rx,ry):
        el(x,y,rx,ry,base)
        for _ in range(520):
            a,b=pt(x,y,rx-1,ry-1)
            el(a,b,3.8,1.15,rng.choice([light,light,base,dark]),rng.randrange(180))
    plate(191,148,153,128)
    if form=="thai_curry":
        el(190,145,107,87,"#eee2c6")
        el(147,144,64,69,"#658742");texture(147,144,58,61,["#78994c","#a1b466","#506e34"],140)
        for _ in range(17):
            x,y=pt(145,143,45,50);rect(x,y,13,5,"#d5c68a",rng.randrange(180))
        garnish(145,144,44,51)
        el(235,150,47,62,"#e9ddbb")
        for _ in range(370):
            x,y=pt(235,150,44,58);el(x,y,3.5,1.1,rng.choice(["#f6eccf","#fff3d7","#d9c99f"]),rng.randrange(180))
    elif form=="pad_thai":
        el(190,145,104,82,"#a8662d")
        for _ in range(180):
            x,y=pt(190,145,73,53)
            p.append(f'<path d="M{x:.1f} {y:.1f} q-14 -9 -24 2 t18 12 q16 7 24 -3" fill="none" stroke="{rng.choice(["#d58b38","#efb957","#ba712d"])}" stroke-width="2.8" stroke-linecap="round"/>')
        for _ in range(32):
            x,y=pt(190,145,78,60);el(x,y,4,2,"#d0a36b",rng.randrange(180))
        for _ in range(12):
            x,y=pt(190,145,72,55);rect(x,y,17,1.8,"#79a451",rng.randrange(180))
        p.append('<path d="M265 190 l28 -13 q-1 25 -28 13Z" fill="#90aa43" stroke="#547936" stroke-width="2"/>')
    elif form=="tempura":
        for j in range(5):
            x=108+j*27; y=102+(j%2)*28
            p.append(f'<path d="M{x} {y} q-16 14 -8 35 q9 22 27 15 l10 -14 q-14 6 -19 -10 q-6 -13 5 -22Z" fill="#e1a743" stroke="#a9712a" stroke-width="3"/>')
            texture(x+2,y+23,10,19,["#f6cf70","#bb8132"],26)
            p.append(f'<path d="M{x+15} {y+150} l-2 10 12 -7 -3 -8Z" fill="#cb7344"/>')
        bowl(271,198,27,23,"#b94d2e")
    elif form=="satay":
        bowl(264,181,37,31,"#9b6534")
        texture(264,181,30,24,["#bd8346","#80532c"],90)
        for j in range(4):
            y=88+j*27
            p.append(f'<path d="M85 {y+17} l145 -18" stroke="#997046" stroke-width="4"/>')
            for t in range(5):
                x=101+t*22
                rect(x,y-t*2.7,19,13,"#b87b37",-10)
                p.append(f'<path d="M{x+4} {y-t*2.7+2} l10 8" stroke="#744421" stroke-width="2"/>')
    elif form=="party_pizza":
        for x,y in [(143,109),(225,164)]:
            el(x,y+4,59,45,"#935425");el(x,y,58,44,"#d3943f")
            el(x,y,49,36,"#a85f35")
            for _ in range(13):
                a,b=pt(x,y,39,27);el(a,b,8,4,"#795844",rng.randrange(180))
                rect(a,b,3,5,"#bd9a6e")
        bowl(278,204,21,18,"#ad4c2c")
    elif form=="rice":
        grains(188,145,101,84);pieces(188,145,74,59,ingredient,20);garnish(188,145,75,60)
        if ingredient=="lemon": el(276,200,19,13,"#edce45",30)
    elif form=="biryani":
        # A deep serving handi with handles and a layered rice surface.
        for x in (83,297):
            el(x,147,20,17,dark);el(x,145,13,10,"#c2a371")
        el(192,161,108,90,"#80603d")
        el(190,144,108,88,"#b28b53")
        el(190,141,100,80,"#754d2b")
        grains(190,138,96,75)
        pieces(190,138,73,55,ingredient,19)
        if "kolkata" in key(name):
            for x,y in [(144,115),(227,160)]:
                el(x,y,15,11,"#dcad56",25)
        if ingredient=="chicken":
            for x,y in [(151,143),(217,113)]:
                el(x,y,17,10,"#a75d2e",25);el(x-3,y-3,12,6,"#ce8742",25)
        garnish(190,138,75,56)
    elif form=="whole_chicken":
        for x,y,a in [(145,117,-25),(224,123,22),(169,174,-15)]:
            el(x,y+5,38,25,dark,a);el(x,y,38,25,base,a)
            texture(x,y,28,16,[light,dark],65)
            p.append(f'<path d="M{x-20} {y-9} l32 12 M{x-15} {y-15} l31 12" stroke="{dark}" stroke-width="3" opacity=".7"/>')
        garnish(190,145,75,55);el(277,194,16,11,"#e6c84f",25)
    elif form=="upma":
        bowl(190,145,103,84,base)
        texture(190,145,95,74,[light,base,dark],550)
        pieces(190,145,76,56,ingredient,16)
        for _ in range(12):
            x,y=pt(190,145,77,56)
            el(x,y,7,3,"#d8b577",rng.randrange(180))
        garnish(190,145,70,50)
    elif form=="pizza":
        el(190,145,105,88,dark);el(190,142,100,83,base)
        el(190,142,88,71,"#b94e32" if ingredient=="vegetable" else "#d6a34d")
        texture(190,142,81,63,[light,base,dark],130)
        if ingredient=="mushroom":
            for _ in range(19):
                x,y=pt(190,142,73,56)
                el(x,y,10,6,"#85654b",rng.randrange(180));rect(x-2,y,4,8,"#c3ab86")
        elif ingredient=="paneer":
            for _ in range(22):
                x,y=pt(190,142,74,58);el(x,y,9,7,"#f0dfaf")
        else: garnish(190,142,70,55)
        for a in range(0,360,60):
            x=190+86*math.cos(math.radians(a));y=142+70*math.sin(math.radians(a))
            p.append(f'<path d="M190 142 L{x:.1f} {y:.1f}" stroke="#8b572d" opacity=".55" stroke-width="1.5"/>')
    elif form=="drink":
        el(192,193,78,28,dark);el(190,187,76,28,"#dfd1b5")
        el(247,130,25,22,"#a99272");el(247,130,15,13,"#d5c4a6")
        p.append('<path d="M125 113 Q128 184 151 191 Q192 207 226 184 L247 111Z" fill="#d3c0a0" stroke="#a39072" stroke-width="2"/>')
        el(186,111,61,27,"#e7d8bb");el(186,110,54,22,base)
        texture(186,110,46,16,[light,dark],60)
    elif form=="dosa":
        p.append('<path d="M75 169 Q105 91 202 79 Q256 96 277 153 Q190 199 75 169Z" fill="#d38e35" stroke="#a46427" stroke-width="3"/>')
        texture(181,145,64,28,["#e4a54b","#a46427"],100)
        bowl(279,193,24,20,"#789346")
    elif form in ("curry","stirfry"):
        bowl(190,146,108,91,base)
        texture(190,145,100,82,[light,base,dark],250)
        pieces(190,145,75,59,ingredient,22);garnish(190,145,75,60)
        if form=="stirfry":
            for _ in range(18):
                x,y=pt(190,145,83,65);rect(x,y,13,2,rng.choice(["#649243","#cc5331"]),rng.randrange(180))
    elif form=="noodles":
        el(188,145,103,82,base)
        for _ in range(115):
            x,y=pt(185,140,73,52)
            p.append(f'<path d="M{x:.1f} {y:.1f} q-13 -12 -22 1 t18 13 q18 8 25 -3" fill="none" stroke="{rng.choice([light,base,dark])}" stroke-width="2.5" stroke-linecap="round"/>')
        if ingredient in ("chicken","vegetable"): pieces(190,145,66,51,ingredient,12)
        garnish(190,145,75,58)
    elif form in ("flatbread","toast"):
        for j in range(2):
            x=154+j*48;y=132+j*35
            el(x+2,y+4,68,44,dark,j*22-20)
            el(x,y,68,44,base,j*22-20)
            texture(x,y,56,34,[light,dark],90)
        if ingredient in ("garlic","onion"): garnish(180,145,60,45)
        if form=="toast": el(270,195,22,18,"#e8d4a0")
    elif form in ("salad","chaat"):
        bowl(190,146,108,91,base)
        if form=="salad":
            for _ in range(110):
                x,y=pt(190,145,93,74);el(x,y,8,3.2,rng.choice(["#50743a","#83a54e","#b0b96b"]),rng.randrange(180))
        else:
            for _ in range(32):
                x,y=pt(190,145,85,69);el(x,y,8,5,rng.choice([base,light,dark]),rng.randrange(180))
        pieces(190,145,83,65,ingredient,40)
        for _ in range(15):
            x,y=pt(190,145,80,65);rect(x,y,5,4,rng.choice(["#b24e35","#d7bb79","#a2738c"]),rng.randrange(180))
        garnish(190,145,75,60)
    elif form=="puri":
        for j in range(7):
            a=j*math.tau/7;x=190+66*math.cos(a);y=145+51*math.sin(a)
            el(x+2,y+3,24,21,dark);el(x,y,24,21,base);el(x,y-4,11,9,dark)
            pieces(x,y-4,8,6,ingredient,4)
        bowl(190,145,24,21,"#718b46")
    elif form in ("dumplings","idli","vada","balls","rasmalai","uttapam","appam"):
        count=3 if form in ("uttapam","appam","rasmalai") else 5
        positions=[(142,109),(212,105),(169,158),(239,165),(132,191)]
        for j,(x,y) in enumerate(positions[:count]):
            if form=="appam":
                el(x,y,43,30,dark);el(x,y-2,39,26,light);el(x,y-2,24,17,"#f5e8c9")
            elif form=="vada":
                el(x,y+3,28,24,dark);el(x,y,28,24,base);el(x,y,10,8,"#e4d7b9")
                texture(x,y,23,18,[light,dark],35)
            elif form=="dumplings":
                el(x,y+3,26,20,dark);el(x,y,26,20,light)
                for t in range(-2,3):
                    p.append(f'<path d="M{x+t*7} {y+8} q{-t*3} -15 {-t*5} -24" fill="none" stroke="{base}" stroke-width="2"/>')
            elif form=="uttapam":
                el(x,y+3,38,28,dark);el(x,y,38,28,base);texture(x,y,32,23,[light,dark],45)
                pieces(x,y,27,19,"vegetable",6);garnish(x,y,25,18)
            elif form=="idli":
                el(x,y+4,29,23,"#c8b78f");el(x,y,29,23,light);texture(x,y,22,17,[base,light],22)
            else:
                el(x+2,y+3,23,20,dark);el(x,y,23,20,base);texture(x,y,18,15,[light,dark],55)
        if form in ("idli","vada","appam","uttapam","dumplings"):
            bowl(284,193,23,19,"#c77b34" if form!="dumplings" else "#a2492e")
    elif form=="bread_dip":
        bowl(231,155,66,57,base);texture(231,155,59,49,[light,dark,base],120);garnish(231,155,50,42)
        for x,y in [(118,109),(121,160)]:
            el(x+2,y+4,43,32,dark);el(x,y,43,32,light);texture(x,y,34,23,[base,dark],40)
    elif form in ("roll","springroll","kebab","sandwich","samosa","puttu"):
        if form in ("roll","springroll"):
            for j in range(3 if form=="springroll" else 2):
                x=105+j*30;y=105+j*35
                rect(x+2,y+4,139,32,dark,-12);rect(x,y,139,32,base,-12)
                el(x+4,y+16,10,15,light,-12);el(x+4,y+16,6,10,dark,-12)
                pieces(x+4,y+16,5,8,ingredient,4)
        elif form=="kebab":
            for j in range(3):
                x=112+j*20;y=106+j*34
                p.append(f'<path d="M{x-15} {y+13} l155 -25" stroke="#795636" stroke-width="4"/>')
                for t in range(5):
                    rect(x+t*24,y-t*4,21,19,base,-8);texture(x+t*24+9,y-t*4+8,8,6,[light,dark],8)
        elif form=="samosa":
            for x,y in [(145,110),(220,116),(180,175)]:
                p.append(f'<path d="M{x-31} {y+23} l29 -58 35 55Z" fill="{base}" stroke="{dark}" stroke-width="2"/>')
                texture(x,y+8,17,12,[light,dark],30)
            bowl(275,193,23,19,"#788b42")
        elif form=="puttu":
            for j in range(2):
                x=115+j*60
                rect(x,85,42,95,light,-8)
                for t in range(5):rect(x+3,96+t*16,35,3,base,-8)
            bowl(255,178,45,35,"#9c5930");pieces(255,178,35,25,"chickpea",16)
        else:
            for x,y in [(146,116),(220,167)]:
                el(x,y+6,49,34,dark);el(x,y,49,34,base)
                el(x,y-5,40,24,light);texture(x,y-8,33,17,[base,dark],35)
    elif form in ("seafood","thali"):
        if form=="thali":
            grains(151,142,52,48)
            for x,y,c in [(237,98,base),(260,161,"#c58a3c"),(212,207,"#73914d")]:
                bowl(x,y,32,25,c);pieces(x,y,21,15,ingredient,8)
        else:
            el(187,145,98,75,base);texture(187,145,89,65,[light,dark,base],110)
            if ingredient=="fish":
                p.append(f'<path d="M92 155 Q145 77 253 111 L276 92 271 133 285 156 Q190 215 92 155Z" fill="{base}" stroke="{dark}" stroke-width="3"/>')
                for x in range(133,244,19):
                    p.append(f'<path d="M{x} 122 l-13 44" stroke="{light}" stroke-width="4" opacity=".7"/>')
            else: pieces(187,145,76,54,ingredient,25)
            garnish(187,145,70,50)
    elif form=="kulfi":
        for x,y in [(141,104),(196,125),(242,153)]:
            rect(x,y+47,8,25,"#aa8253",10)
            rect(x,y-26,35,85,base,10);texture(x+16,y+12,12,29,[light,dark],24)
    elif form=="spiral":
        for x,y in [(145,112),(218,145),(151,187)]:
            pts=[]
            for i in range(110):
                a=i*.23;r=i*.29
                pts.append(f'{x+r*math.cos(a):.1f},{y+r*math.sin(a):.1f}')
            p.append(f'<polyline points="{" ".join(pts)}" fill="none" stroke="{dark}" stroke-width="7" stroke-linecap="round"/>')
            p.append(f'<polyline points="{" ".join(pts)}" fill="none" stroke="{light}" stroke-width="3" stroke-linecap="round"/>')
    elif form in ("cake","brittle"):
        for x,y in [(123,106),(181,133),(137,167)]:
            rect(x+2,y+5,62,42,dark,-12);rect(x,y,62,42,base,-12)
            texture(x+27,y+14,24,14,[light,dark],30)
    elif form in ("custard","rasmalai"):
        if form=="custard":
            bowl(190,145,89,72,light);el(190,137,61,43,"#c58a45")
            el(190,132,55,36,base);texture(190,132,47,29,[light,base],55)
        else:
            bowl(190,145,100,80,light)
            for x,y in [(145,112),(217,120),(178,172)]:
                el(x,y+3,34,23,base);el(x,y,34,23,"#f3dfaa");garnish(x,y,18,12)
    else:
        bowl(190,145,100,80,base);texture(190,145,91,70,[light,dark,base],230)
        pieces(190,145,68,53,ingredient,14)
    p.append('</svg>')
    return ''.join(p)+'\n'

recipes={}
for line in RECIPES.strip().splitlines():
    name,form,palette,ingredient=line.split("|")
    recipes[key(name)]=(name,form,palette,ingredient)
catalog=json.loads((ROOT/"data/assignment-v1/dataset.json").read_text(encoding="utf-8-sig"))
names={key(item["name"]) for r in catalog["restaurants"] for item in r["menu"]}
missing=sorted(n for n in names if "dosa" not in n and n not in recipes)
if missing: raise SystemExit("Missing recipes: "+", ".join(missing))
manifest={}
for k,(name,form,palette,ingredient) in recipes.items():
    filename=k.replace(" ","-")+".svg"
    (OUT/filename).write_text(render(name,form,palette,ingredient),encoding="utf-8")
    manifest[k]="/food-illustrations/catalog/"+filename
(ROOT/"src/components/catalog-food-art.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
print("Rendered",len(manifest),"catalog dishes")

