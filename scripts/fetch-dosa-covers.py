"""Fetch licensed Commons dosa photos and record attribution. Run from project root."""
import io
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image, ImageOps

TITLES = ['Rava Dosa 1.jpg', 'NeerDosa.jpg', 'Plain dosa.jpg', 'Masala Dosa.jpg', 'Dosa and ghee.jpg']
AVAILABLE_TITLES = [
    'Rava Dosa 1.jpg', 'NeerDosa.jpg', 'Set Dosa 1.jpg', 'Plain dosa.jpg',
    'Pesarettu.jpg', 'MLA Pesarattu.JPG', 'Ghee Dosa.jpg', 'OnionDosa.jpg',
    'Rameshwaram Cafe Dosa.jpg', 'Masala Dosa.jpg', 'Dosa and ghee.jpg',
    'Plain Dosa with Sambar and Chutney.jpg', 'A Crispy Dosa.jpg',
    'A crispy golden dosa.jpg', 'Astoria dosai.jpg', 'Avarebele Dose - VV Puram Food Street, Bangalore - Karnataka - PXL5960.jpg',
    'Ballonvine leaves dosai - traditional organic food of tamil nadu.jpg',
    'Cholam dosa with Mint chutney and Coconut podi.jpg', 'Delight Dosa.jpg',
    'Dosa (Plain).jpg', 'Dosa and Gravy.jpg', 'Dosa homemade.jpg',
    'Dosa Served in Handmade "Pattal".jpg', 'Dosa with Coconut Chutney.jpg',
    'Dosa with Lemon pickle.jpg', 'Dosa with sambar and chutneys on a banana leaf, Kerala.jpg',
    'Dosai.jpg', 'Home made Dosa.jpg', 'HOME MADE PAPER ROAST.jpg', 'Homely Dosa.JPG',
    'Idli Dosa with sambar.jpg', 'Indian Dosa(carrot toppings).jpg', 'Kambu Dosa.jpg',
    'Millet Dosa with peanut chutney.jpg', 'Mini dosa.jpg', 'OATS DOSA 01.JPG',
    'Podi Dosa.jpg', 'Podi Dosa From Coimbatore,TamilNadu.jpg', 'Sada dosa.jpg',
    'Sada dosa1.jpg', 'Samber Dosa Chutney.JPG', 'Sambhar Dosa.jpg',
    'South Indian Dosai.JPG', 'Special dosa.jpg', 'Tomato Dosa chutney.jpg', 'Wheat dosa.jpg',
]

def read_url(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'TwiggyGenieCatalog/1.0 (food cover demo)'})
    with urllib.request.urlopen(req, timeout=35) as response:
        return response.read()

dest = Path('public/food-covers/dosa')
dest.mkdir(parents=True, exist_ok=True)
manifest = []
for start in range(0, len(TITLES), 20):
    titles = ['File:' + t for t in TITLES[start:start + 20]]
    params = urllib.parse.urlencode({'action': 'query', 'titles': '|'.join(titles),
        'prop': 'imageinfo', 'iiprop': 'url|extmetadata', 'format': 'json'})
    data = json.loads(read_url('https://commons.wikimedia.org/w/api.php?' + params))
    pages = {p['title']: p for p in data.get('query', {}).get('pages', {}).values()}
    for title in titles:
        page = pages.get(title.replace(' ', '_')) or pages.get(title)
        try:
            info = page['imageinfo'][0]
            meta = info['extmetadata']
            license_name = meta.get('LicenseShortName', {}).get('value', '')
            license_url = meta.get('LicenseUrl', {}).get('value', '')
            if not (license_name.startswith('CC BY') or license_name in ('Public domain', 'CC0')):
                continue
            filename = f'{len(manifest) + 1:02d}.jpg'
            if not (dest / filename).exists():
                image = ImageOps.exif_transpose(Image.open(io.BytesIO(read_url(info['url'])))).convert('RGB')
                image.thumbnail((1200, 1200))
                image.save(dest / filename, quality=88, optimize=True)
            author = re.sub(r'<[^>]+>', '', meta.get('Artist', {}).get('value', 'Unknown'))
            manifest.append({'src': '/food-covers/dosa/' + filename, 'title': title[5:],
                'author': author, 'source': info['descriptionurl'], 'license': license_name,
                'licenseUrl': license_url})
            print('Saved', title, flush=True)
        except Exception as exc:
            print('Skipped', title, str(exc)[:100], flush=True)
Path('src/components/dosa-covers.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print('Saved', len(manifest), 'covers')
