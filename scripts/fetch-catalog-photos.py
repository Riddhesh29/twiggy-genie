"""Fetch exact-match, freely licensed catalog photos without replacing existing assets."""
import ast
import concurrent.futures
import html
import json
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path.cwd()
DEST = ROOT / "public/food-photos/catalog"
DEST.mkdir(parents=True, exist_ok=True)
manifest_path = ROOT / "src/components/dish-photos.json"
photos = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
tree = ast.parse((ROOT / "scripts/fetch-dish-photos.py").read_text(encoding="utf-8-sig"))
aliases = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign)
               and any(isinstance(t, ast.Name) and t.id == "ALIASES" for t in n.targets))
# These broader aliases do not reliably depict the named dish.
for name in ["Idli Sambar", "Onion Uttapam", "Chicken Chow Mein", "Veg Spring Rolls",
             "Veg Hakka Noodles", "Rava Upma", "Hyderabadi Chicken Biryani"]:
    aliases.pop(name, None)

def key(s):
    return re.sub(r"[^a-z0-9]+", " ", re.sub(r"\s*\([^)]*\)", "", s).lower()).strip()

def request(url):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "TwiggyGenieCatalog/1.0 (local educational food catalog)"})
            with urllib.request.urlopen(req, timeout=20) as res:
                return res.read(), res.headers.get_content_type()
        except Exception as exc:
            if attempt == 2 or getattr(exc, "code", 0) not in (429, 500, 502, 503, 504):
                raise
            time.sleep(2 ** attempt)

def clean(value):
    return html.unescape(re.sub(r"<[^>]+>", "", value or "")).strip()

def fetch(name):
    title = aliases.get(name, name)
    try:
        raw, _ = request("https://en.wikipedia.org/api/rest_v1/page/summary/" +
                         urllib.parse.quote(title.replace(" ", "_"), safe=""))
        page = json.loads(raw)
        if key(page.get("title", "")) != key(title):
            return name, None
        original = page.get("originalimage", {}).get("source", "")
        thumb = page.get("thumbnail", {}).get("source", "")
        if "/wikipedia/commons/" not in original or not thumb:
            return name, None
        filename = urllib.parse.unquote(urllib.parse.urlparse(original).path.split("/")[-1])
        query = urllib.parse.urlencode({"action": "query", "format": "json", "titles": "File:" + filename,
                                        "prop": "imageinfo", "iiprop": "extmetadata|url"})
        raw, _ = request("https://commons.wikimedia.org/w/api.php?" + query)
        pages = json.loads(raw)["query"]["pages"]
        info = next(iter(pages.values())).get("imageinfo", [])
        if not info:
            return name, None
        meta = info[0].get("extmetadata", {})
        field = lambda n: clean(meta.get(n, {}).get("value", ""))
        license_name = field("LicenseShortName")
        if not (re.fullmatch(r"CC BY(?:-SA)? [\d.]+", license_name, re.I) or
                license_name.lower() in ("public domain", "cc0", "cc0 1.0", "public domain mark")):
            return name, None
        data, mime = request(thumb)
        ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}.get(mime)
        if not ext or len(data) < 1500:
            return name, None
        local = key(name).replace(" ", "-") + "." + ext
        (DEST / local).write_bytes(data)
        return name, {"src": "/food-photos/catalog/" + local,
                      "credit": "https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(filename),
                      "title": title, "author": field("Artist"), "license": license_name,
                      "licenseUrl": field("LicenseUrl")}
    except Exception as exc:
        print("Skipped", name, type(exc).__name__, flush=True)
        return name, None

catalog = json.loads((ROOT / "data/assignment-v1/dataset.json").read_text(encoding="utf-8-sig"))
names = sorted({re.sub(r"\s*\([^)]*\)", "", item["name"]).strip()
                for r in catalog["restaurants"] for item in r["menu"]})
names = [n for n in names if key(n) not in photos and "dosa" not in key(n)]
saved = 0
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    for name, photo in pool.map(fetch, names):
        if photo:
            photos[key(name)] = photo
            saved += 1
            print("Saved", name, flush=True)
        manifest_path.write_text(json.dumps(photos, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("Added", saved, "photos", flush=True)

