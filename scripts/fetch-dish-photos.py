"""Download matching Commons-hosted Wikipedia thumbnails for the catalog.

Run from the project root. Missing or ambiguous matches are left out.
"""
import concurrent.futures
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path.cwd()
DEST = ROOT / "public" / "food-photos"
DEST.mkdir(parents=True, exist_ok=True)
HEADERS = {"User-Agent": "TwiggyGenieCatalog/1.0 (local food catalog demo)"}

ALIASES = {
    "Pani Puri": "Pani puri", "Mysore Masala Dosa": "Masala dosa",
    "Ragi Dosa": "Ragi dosa", "Onion Uttapam": "Uttapam",
    "Idli Sambar": "Idli", "Medu Vada": "Medu vada",
    "Pesarattu Dosa": "Pesarattu", "Rava Dosa": "Rava dosa",
    "Set Dosa": "Set dosa", "Rava Upma": "Upma",
    "Ven Pongal": "Ven pongal",
    "Vada Pav": "Vada pav", "Pav Bhaji": "Pav bhaji",
    "Aloo Paratha": "Aloo paratha", "Chole Bhature": "Chole bhature",
    "Dal Makhani": "Dal makhani", "Palak Paneer": "Palak paneer",
    "Paneer Tikka Masala": "Paneer tikka masala",
    "Tandoori Chicken": "Tandoori chicken", "Butter Chicken": "Butter chicken",
    "Hyderabadi Chicken Biryani": "Hyderabadi biryani",
    "Mutton Dum Biryani": "Mutton biryani", "Egg Biryani": "Egg biryani",
    "Paneer Biryani": "Paneer biryani", "Veg Dum Biryani": "Vegetable biryani",
    "Chicken Chow Mein": "Chow mein", "Veg Hakka Noodles": "Hakka noodles",
    "Veg Spring Rolls": "Spring roll", "Veg Manchurian": "Vegetable Manchurian",
    "Schezwan Fried Rice": "Schezwan fried rice",
    "Mangalorean Fish Curry": "Mangalorean fish curry",
    "Prawn Ghee Roast": "Prawn ghee roast", "Fish Moilee": "Fish molee",
    "Gulab Jamun": "Gulab jamun",
}

def key(name):
    return re.sub(r"[^a-z0-9]+", " ", re.sub(r"\s*\([^)]*\)", "", name).lower()).strip()

def request(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=18) as response:
        return response.read(), response.headers.get_content_type()

def fetch(name):
    title = ALIASES.get(name, name)
    url = "https://en.wikipedia.org/api/rest_v1/page/summary/" + urllib.parse.quote(title.replace(" ", "_"), safe="")
    try:
        raw, _ = request(url)
        data = json.loads(raw)
        actual = data.get("title", "")
        if key(actual) != key(title):
            return name, None
        image = data.get("originalimage", {}).get("source", "")
        thumb = data.get("thumbnail", {}).get("source", "")
        if "/wikipedia/commons/" not in image or not thumb:
            return name, None
        content, mime = request(thumb)
        ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}.get(mime)
        if not ext or len(content) < 1500:
            return name, None
        filename = key(name).replace(" ", "-") + "." + ext
        (DEST / filename).write_bytes(content)
        filename_original = urllib.parse.unquote(urllib.parse.urlparse(image).path.split("/")[-1])
        credit = "https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(filename_original)
        return name, {"src": "/food-photos/" + filename, "credit": credit, "title": actual}
    except Exception as exc:
        print("Skipped", name, str(exc)[:90], flush=True)
        return name, None

catalog = json.loads((ROOT / "data/assignment-v1/dataset.json").read_text(encoding="utf-8-sig"))
names = sorted({re.sub(r"\s*\([^)]*\)", "", item["name"]).strip()
                for restaurant in catalog["restaurants"] for item in restaurant["menu"]})
names += ["Mediterranean Chickpea Bowl", "Classic Egg & Avocado Toast", "Peanut Sesame Crunch Salad",
          "Margherita Pizza", "Thai Green Curry", "Ginger Masala Chai", "Pad Thai"]
photos = {}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
    for name, photo in executor.map(fetch, names):
        if photo:
            photos[key(name)] = photo
            print("Saved", name, flush=True)
(ROOT / "src/components/dish-photos.json").write_text(json.dumps(photos, indent=2) + "\n", encoding="utf-8")
print("Saved", len(photos), "of", len(names), "dish photos")
