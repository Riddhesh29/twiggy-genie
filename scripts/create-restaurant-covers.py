"""Create distinct, menu-based restaurant cover illustrations from local dish art."""
import hashlib
import json
import random
import re
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path.cwd()
catalog = json.loads((root / 'data/assignment-v1/dataset.json').read_text(encoding='utf-8-sig'))
art = json.loads((root / 'src/components/dish-illustrations.json').read_text(encoding='utf-8-sig'))
art.update(json.loads((root / 'src/components/catalog-food-art.json').read_text(encoding='utf-8-sig')))
dosa_art = json.loads((root / 'src/components/dosa-dish-illustrations.json').read_text(encoding='utf-8-sig'))
catalog['restaurants'] += json.loads((root / 'data/sample-dataset.json').read_text(encoding='utf-8-sig'))['restaurants']
photos = json.loads((root / 'src/components/dosa-covers.json').read_text(encoding='utf-8-sig'))
dest = root / 'public/food-covers/restaurants'
dest.mkdir(parents=True, exist_ok=True)
ET.register_namespace('', 'http://www.w3.org/2000/svg')
palettes = [('#31453a', '#172b24', '#b49b69'), ('#805641', '#513628', '#dbc29b'),
            ('#485667', '#252f3e', '#b6a480'), ('#846d48', '#50412e', '#d3b684'),
            ('#6d4846', '#382b30', '#c9a785'), ('#4b625d', '#293d3a', '#b7ad87')]

def key(s):
    return re.sub(r'[^a-z0-9]+', ' ', re.sub(r'\s*\([^)]*\)', '', s).lower()).strip()

def dosa_plate(src, x, y, size, angle):
    seed = int(hashlib.sha256((src + str(angle)).encode()).hexdigest()[:12], 16)
    rng = random.Random(seed)
    dark = 'ragi' in src
    green = 'pesarattu' in src
    colors = ('#75462f', '#b87845', '#d6a066') if dark else (
        ('#58612c', '#87944b', '#bbc16a') if green else ('#9c501b', '#d78b32', '#f2bd65'))
    ident = 'd' + format(seed, 'x')
    shape = ('M-91 -27 Q-103 -19 -96 12 Q-92 25 -80 27 L83 20 Q99 15 97 -2 Q95 -17 83 -22 Z'
             if seed % 2 else 'M-95 20 Q-72 -58 -12 -65 Q51 -59 94 12 Q30 31 -95 20 Z')
    parts = [f'<g transform="translate({x} {y}) rotate({angle}) scale({size/300})">',
        f'<defs><radialGradient id="{ident}p"><stop stop-color="#fffdf2"/><stop offset=".78" stop-color="#e6dfca"/><stop offset="1" stop-color="#a9a18d"/></radialGradient>',
        f'<linearGradient id="{ident}g" x2="0.2" y2="1"><stop stop-color="{colors[2]}"/><stop offset=".5" stop-color="{colors[1]}"/><stop offset="1" stop-color="{colors[0]}"/></linearGradient>',
        f'<clipPath id="{ident}c"><path d="{shape}"/></clipPath></defs>',
        '<ellipse cx="4" cy="8" rx="142" ry="130" fill="#1b160f" opacity=".30"/>',
        f'<ellipse rx="140" ry="130" fill="url(#{ident}p)"/>',
        '<ellipse rx="125" ry="115" fill="none" stroke="#b6aa90" stroke-width="2"/>',
        '<path d="M-109 -66 Q-22 -95 102 -57 L110 62 Q5 87 -111 57Z" fill="#688044"/>']
    for v in range(-95, 100, 12):
        parts.append(f'<path d="M{v} -68 l8 128" stroke="#a8ad61" opacity=".48" stroke-width="1.5"/>')
    parts += [f'<g transform="translate(0 -12) rotate(-12)"><path d="{shape}" fill="url(#{ident}g)" stroke="{colors[0]}" stroke-width="2"/>',
              f'<g clip-path="url(#{ident}c)">']
    for _ in range(480):
        px, py = rng.uniform(-100, 100), rng.uniform(-65, 30)
        parts.append(f'<ellipse cx="{px:.1f}" cy="{py:.1f}" rx="{rng.uniform(.4,2.4):.1f}" ry="{rng.uniform(.3,1.2):.1f}" fill="{rng.choice([colors[0], colors[2], "#a45f24"])}" opacity=".65"/>')
    parts += ['</g></g>']
    for bx, by, fill in [(-66, 68, '#ece1bd'), (0, 83, '#c87932'), (66, 65, '#72894c')]:
        parts += [f'<circle cx="{bx}" cy="{by}" r="23" fill="#a49b83"/>',
                  f'<circle cx="{bx}" cy="{by-2}" r="20" fill="{fill}"/>']
        for _ in range(20):
            a, rad = rng.random()*6.283, rng.random()*16
            parts.append(f'<circle cx="{bx+rad*__import__("math").cos(a):.1f}" cy="{by-2+rad*__import__("math").sin(a):.1f}" r="1.2" fill="#65562f" opacity=".55"/>')
    return ''.join(parts) + '</g>'

def plate(src, x, y, size, angle):
    svg = ET.parse(root / 'public' / src.lstrip('/')).getroot()
    children = list(svg)
    # Keep the illustrated plate and food, removing its original tabletop.
    first_plate = next((i for i, c in enumerate(children) if c.tag.endswith('ellipse') and c.get('filter')), 0)
    for child in children[:first_plate]:
        if not (child.tag.endswith('defs') or child.tag.endswith('title')):
            svg.remove(child)
    svg.set('x', str(-size / 2)); svg.set('y', str(-size * .375))
    svg.set('width', str(size)); svg.set('height', str(size * .75))
    return f'<g transform="translate({x} {y}) rotate({angle})">{ET.tostring(svg, encoding="unicode")}</g>'

result = {}
cover_dishes = {}
for r in catalog['restaurants']:
    slug = r['slug']
    seed = int(hashlib.sha256(slug.encode()).hexdigest()[:16], 16)
    rng = random.Random(seed)
    candidates = list(dict.fromkeys(dosa_art.get(re.sub(r'[^a-z0-9]+', ' ', d['name'].lower()).strip(), art.get(key(d['name']))) for d in r['menu'] if key(d['name']) in art or re.sub(r'[^a-z0-9]+', ' ', d['name'].lower()).strip() in dosa_art))
    if not candidates:
        continue
    hero = candidates[0]
    cover_dishes[slug] = next(d['name'] for d in r['menu'] if
        dosa_art.get(re.sub(r'[^a-z0-9]+', ' ', d['name'].lower()).strip(), art.get(key(d['name']))) == hero)
    bg, dark, accent = palettes[seed % len(palettes)]
    x = rng.choice([310, 355, 405, 455, 490])
    angle = rng.choice([-14, -8, 0, 9, 15])
    side_x = 655 if x < 410 else 145
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 440" role="img">',
             '<title>Illustrated restaurant food spread</title>',
             f'<defs><linearGradient id="table" x2="1" y2="1"><stop stop-color="{bg}"/><stop offset="1" stop-color="{dark}"/></linearGradient></defs>',
             '<path fill="url(#table)" d="M0 0h800v440H0z"/>']
    for y in range(0, 460, 17):
        parts.append(f'<path d="M0 {y} Q210 {y-9} 420 {y+2} T800 {y}" fill="none" stroke="{accent}" opacity=".09"/>')
    parts.append(f'<path d="M{side_x-65} 0 l105 0 -80 440 -105 0z" fill="{accent}" opacity=".36"/>')
    parts.append(plate(hero, x, 220, 535, angle))
    if len(candidates) > 1:
        parts.append(plate(candidates[1], side_x, 265 if seed % 2 else 155, 215, -angle))
    parts.append('</svg>')
    filename = slug + '.svg'
    (dest / filename).write_text(''.join(parts), encoding='utf-8')
    result[slug] = '/food-covers/restaurants/' + filename

(root / 'src/components/restaurant-covers.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
(root / 'src/components/restaurant-cover-dishes.json').write_text(json.dumps(cover_dishes, indent=2) + '\n', encoding='utf-8')
print('Created', len(result), 'menu-based restaurant covers')
