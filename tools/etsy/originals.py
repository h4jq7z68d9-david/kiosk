"""Build Etsy draft payloads for available ORIGINAL paintings (Dec 3 2026).

Usage: python3 originals.py <originals.json> <out.json> [when_made]
  originals.json: the live GET /originals response (API Gateway URL).
Each entry: { name, payload (for the `original` task), video (for the `video` task), image (Square scan URL) }.
Price, quantity and box size are NOT set here: the `original` task takes them from the live site data.
David's choices (Dec 3 2026): signed originals with a certificate of authenticity; sold works never listed; scan as the only photo for now, the painting's print video reused, At Gallery
originals left out, same price as the site (Dec 5 2026: site price + $200, set by the `original` task; large originals now included). Subject tags reuse listings.py META minus print-specific ones.
"""
import ast
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, 'listings.py')).read()
_start = _src.index('META = {') + len('META = ')
META = ast.literal_eval(_src[_start:_src.index('\n}\n', _start) + 2])

SRC, OUT = sys.argv[1], sys.argv[2]
WHEN_MADE = sys.argv[3] if len(sys.argv) > 3 else '2020_2026'
TAXONOMY = {'Oil': 112, 'Acrylic': 106}   # Art & Collectibles > Painting > Oil / Acrylic (Etsy, Dec 3 2026)
SHIPPING_PROFILE = 118161763517   # David's existing "Calculated Shipping" profile (small and medium boxes)
LARGE_PROFILE = 322596723724      # "Original Paintings - Free US Shipping", fixed $0, US only (Dec 5 2026)
SECTION = 61838096                # shop section "Original Paintings"
READINESS = 1406482144457         # ready to ship, 1-3 days
BOX_FITS = [(26, 22), (34, 28), (45, 35)]  # must match ETSY_ORIG_BOXES in index.mjs


def slug(t):
    return re.sub(r'[^a-z0-9]+', '-', re.sub(r"[':]", '', t.lower())).strip('-')


def fits(w, h):
    a, b = max(w, h), min(w, h)
    return any(a + 5 <= L and b + 5 <= W for L, W in BOX_FITS)


def clean_desc(d):
    # Square descriptions end with print copy ("Signed and matted fine art prints."); drop any sentence about prints.
    parts = re.split(r'(?<=[.!?])\s+', (d or '').strip())
    return ' '.join(p for p in parts if p and not re.search(r'\bprints?\b', p, re.I))


out, skipped = [], []
for o in json.load(open(SRC))['originals']:
    name = o['title']
    if o.get('atGallery'):
        skipped.append((name, 'at gallery')); continue
    if not (o.get('width') and o.get('height') and o.get('price')):
        skipped.append((name, 'no size or price')); continue
    if not fits(o['width'], o['height']):
        skipped.append((name, 'no standard box')); continue
    a, b = max(o['width'], o['height']), min(o['width'], o['height'])
    # Large originals (45 x 35 box): Etsy's calculated USPS profile refuses the box, so they use a fixed $0 US-only
    # profile and David buys the label per sale (UPS Ground). The $200 Etsy markup covers it (David, Dec 5 2026).
    large = not (a + 5 <= 34 and b + 5 <= 28)
    medium = o.get('medium') or 'Oil on Canvas'
    word = medium.split(' on ')[0].split()[0].capitalize()   # Oil / Acrylic
    w, h = o['width'], o['height']
    size = f"{w} x {h} in"
    panel = bool(re.search(r'\bpanel\b', medium, re.I))   # wood panels sell unframed, 1.5" deep (David, Dec 12 2026)
    title = f"{name}, Original {word} Painting, {size}" if panel else f"{name}, Original {word} Painting, Framed, {size}"
    bullets = [f"• Original {medium.lower()}" + (f", {o['year']}" if o.get('year') else '') + ", signed by the artist",
               "• Certificate of authenticity included",
               # sizes match etsySizeBullet in index.mjs (David, Dec 12 2026): canvases framed (+1" per side, 2.25" deep), panels unframed
               (f"• {w} × {h} in wood panel, 1.5\" deep, unframed" if panel else
                f"• {w} × {h} in canvas, framed to {w + 1} × {h + 1} × 2.25 in" if 'canvas' in medium.lower() or ' on ' not in medium.lower() else
                f"• {w} × {h} in, framed to {w + 1} × {h + 1} in"),
               "• One of a kind, packed and shipped by the artist from Kansas",
               ("• Free shipping in the US" if large else "• Shipping calculated at checkout")]
    main = clean_desc(o.get('desc'))
    desc = (main + "\n\n" if main else '') + "\n".join(bullets)
    subj = [t for t in META.get(name, ('', []))[1] if 'print' not in t]
    tags = subj + ['original painting', f'{word.lower()} painting', 'framed wall art', 'one of a kind art', 'midwest art', 'kansas artist']
    tags = [t for t in dict.fromkeys(tags) if len(t) <= 20 and re.fullmatch(r"[a-z0-9 \-']+", t)][:13]
    listing = {'title': title, 'description': desc, 'who_made': 'i_did',
               'shipping_profile_id': LARGE_PROFILE if large else SHIPPING_PROFILE, 'readiness_state_id': READINESS,
               'shop_section_id': SECTION,
               'tags': tags, 'is_supply': False, 'should_auto_renew': True}
    listing['taxonomy_id'] = TAXONOMY.get(word, 105)   # 105 = Painting
    y = int(o['year']) if str(o.get('year') or '').isdigit() else 2026
    listing['when_made'] = WHEN_MADE if y >= 2020 else ('2010_2019' if y >= 2010 else '2000_2009')
    out.append({'name': name, 'image': o.get('rawImg') or o.get('img'),
                'payload': {'squareItemId': o['id'], 'listing': listing},
                'video': {'url': f"https://davidnicholsonart.com/etsy-videos/{slug(name)}.mp4", 'name': f"{name} video"}})
json.dump(out, open(OUT, 'w'), ensure_ascii=False, indent=1)
print('ready', len(out))
for s in skipped: print('skipped', *s)
