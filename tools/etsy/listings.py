"""Build Etsy draft payloads for every catalog print (except On Main, already listed)."""
import json, re, sys

CAT = sys.argv[1]
t = open(CAT).read()
objs = json.loads(t[t.find('{'):])['objects']
MED = 'Square:6ee602fe-bc8a-4cce-960f-279402fcc774'
YEAR = 'Square:dac3ad41-1700-4ddd-8b23-e10dd8589faf'

# place for the title ('' = none) and 8 subject tags per painting (each <= 20 chars)
META = {
 'Early, Still': ('', ['neighborhood art', 'before dawn art', 'blue sky painting', 'yellow tree art', 'crimson roof art', 'street scene print', 'graphic art print', 'modern cityscape']),
 'Johnson Drive, 6:01 am': ('Kansas', ['johnson drive art', 'mission kansas art', 'kansas art print', 'street lamp art', 'dawn street scene', 'small town art', 'urban landscape', 'colorful street art']),
 'For the Next Hour': ('', ['rain painting', 'umbrella art print', 'figure in the rain', 'blue teal art', 'moody wall art', 'rainy day art', 'gestural painting', 'walking figure art']),
 'Shuttlecock No. 3': ('Kansas City', ['kansas city art', 'nelson atkins art', 'shuttlecock art', 'kc art print', 'museum lawn art', 'turquoise sky art', 'kc landmark print', 'gift for kc fan']),
 'A Walk in Blue and Green': ('', ['people walking art', 'lamp post art', 'park trail art', 'blue green art', 'flat color art', 'figurative print', 'graphic art print', 'modern wall art']),
 'Shuttlecock No. 2': ('Kansas City', ['kansas city art', 'nelson atkins art', 'shuttlecock art', 'kc art print', 'colorful trees art', 'purple orange art', 'kc landmark print', 'gift for kc fan']),
 'Untitled Turbine': ('Kansas', ['wind turbine art', 'kansas art print', 'cattle painting', 'prairie art', 'turquoise sky art', 'rural landscape', 'gestural painting', 'wind energy art']),
 'Wayside': ('Kansas', ['kansas art print', 'country road art', 'gravel road art', 'utility pole art', 'rural landscape', 'flat color art', 'roadside art', 'prairie art']),
 'Sunflower No. 2': ('Kansas', ['sunflower art', 'kansas sunflower', 'magenta art print', 'floral wall art', 'kansas art print', 'flower painting', 'bold floral print', 'graphic floral']),
 'Evening Walkers': ('', ['people walking art', 'evening city art', 'apartment building', 'urban landscape', 'figurative print', 'yellow orange art', 'city street print', 'modern cityscape']),
 'Suburbs': ('', ['suburban art', 'white houses art', 'neighborhood art', 'orange sky art', 'house painting', 'flat color art', 'suburbia print', 'street scene print']),
 'Umbrella, Lime': ('', ['umbrella art print', 'lime green art', 'red umbrella art', 'storefront art', 'couple walking art', 'figurative print', 'street scene print', 'graphic tree art']),
 'Umbrella, Reverie': ('', ['umbrella art print', 'blue umbrella art', 'couple walking art', 'whimsical trees', 'decorative trees', 'figurative print', 'colorful wall art', 'romantic art print']),
 'Umbrella Blue': ('', ['umbrella art print', 'blue umbrella art', 'whimsical trees', 'colorful circles', 'decorative trees', 'figurative print', 'black background', 'bold wall art']),
 'I-35 No. 1': ('Kansas City', ['highway art print', 'i-35 art', 'kansas city art', 'night highway art', 'overpass painting', 'magenta sky art', 'road sign art', 'urban landscape']),
 'Resurrection Lilies': ('', ['lily painting', 'resurrection lily', 'floral wall art', 'pink red flowers', 'mint green art', 'flower painting', 'bold floral print', 'garden art print']),
 'KS Wind Farm No. 2': ('Kansas', ['wind turbine art', 'kansas wind farm', 'kansas art print', 'wind energy art', 'blue sky painting', 'graphic landscape', 'prairie art', 'black white art']),
 'Waverly Church': ('Kansas', ['church painting', 'country church art', 'kansas art print', 'rural church print', 'red roof art', 'turquoise sky art', 'rural landscape', 'prairie art']),
 'Two Dogs': ('', ['cloud painting', 'abstract clouds', 'city silhouette', 'turquoise sky art', 'pink violet art', 'graphic sky art', 'skyline art', 'modern wall art']),
 'Historic Marker, Eve Ball': ('New Mexico', ['new mexico art', 'southwest art', 'desert sky art', 'cloud painting', 'purple hills art', 'southwestern print', 'big sky art', 'landscape painting']),
 'Alley, Western Auto': ('Kansas City', ['kansas city art', 'western auto sign', 'kc art print', 'neon sign art', 'red brick art', 'alley painting', 'kc landmark print', 'gift for kc fan']),
 'Utility, Pastel': ('', ['utility pole art', 'power lines art', 'pastel wall art', 'pink peach art', 'abstract poles', 'looking up art', 'graphic art print', 'modern wall art']),
 'U.S. 50 East': ('Kansas City', ['highway art print', 'kansas city art', 'dusk painting', 'interchange art', 'deep blue sky art', 'kc art print', 'night city art', 'urban landscape']),
 'I-435 Exit 81': ('Kansas City', ['highway art print', 'i-435 art', 'kansas city art', 'dawn painting', 'kc skyline art', 'kc art print', 'deep blue sky art', 'urban landscape']),
 'Side Street, Suburbs': ('', ['suburban art', 'tree lined road', 'utility pole art', 'country lane art', 'green trees art', 'painterly print', 'neighborhood art', 'road painting']),
 'Beer Drinker': ('', ['beer art print', 'people painting', 'festival art', 'color band art', 'sky blue orange', 'figurative print', 'summer event art', 'bar wall art']),
 'Birdhouse, X-Mas 24': ('', ['birdhouse painting', 'still life print', 'blue birdhouse', 'olive gold art', 'christmas art', 'cozy wall art', 'small still life', 'painterly print']),
 'Sunflower No. 1': ('Kansas', ['sunflower art', 'kansas sunflower', 'blue sky painting', 'floral wall art', 'kansas art print', 'flower painting', 'bold floral print', 'graphic floral']),
 'U.S. 380': ('New Mexico', ['new mexico art', 'route 380 art', 'desert highway art', 'southwest art', 'open road painting', 'road trip art', 'turquoise sky art', 'landscape painting']),
 'Yellow Umbrella': ('', ['cafe painting', 'outdoor cafe art', 'yellow umbrella art', 'string lights art', 'patio art print', 'restaurant art', 'street scene print', 'summer night art']),
 'Johnson Drive, 6 am': ('Kansas', ['johnson drive art', 'mission kansas art', 'kansas art print', 'street lamp art', 'dawn street scene', 'small town art', 'green yellow sky', 'expressive sky art']),
 'Strasser Hardware': ('Kansas City', ['kansas city art', 'hardware store art', 'kc art print', 'storefront art', 'utility pole art', 'vintage store art', 'kc landmark print', 'gift for kc fan']),
 'Blue Goose': ('Kansas City', ['kansas city art', 'blue goose kc', 'kc art print', 'street festival art', 'crowd painting', 'summer trees art', 'kc landmark print', 'gift for kc fan']),
 'Santa Fe Trail, Burlington KS': ('Kansas', ['santa fe trail art', 'burlington kansas', 'kansas art print', 'power tower art', 'rural road art', 'blue sky painting', 'prairie art', 'rural landscape']),
 'The Tuntre': ('', ['tree painting', 'green tree art', 'house painting', 'suburban art', 'bold outline art', 'flat color art', 'graphic tree art', 'modern wall art']),
 'U.S. 380, TX': ('Texas', ['west texas art', 'texas art print', 'route 380 art', 'telephone pole art', 'big sky art', 'open road painting', 'road trip art', 'turquoise sky art']),
 'Commuter': ('', ['commuter painting', 'car painting', 'traffic light art', 'sunset sky art', 'birds on wire art', 'urban landscape', 'street scene print', 'drive home art']),
 'I-35 No. 2': ('Kansas City', ['highway art print', 'i-35 art', 'kansas city art', 'violet sky art', 'traffic signal art', 'overpass painting', 'graphic landscape', 'urban landscape']),
 'KS Wind Farm No. 1': ('Kansas', ['wind turbine art', 'kansas wind farm', 'kansas art print', 'wind energy art', 'blue yellow art', 'graphic landscape', 'prairie art', 'minimal landscape']),
 'Junction': ('', ['utility pole art', 'power lines art', 'color field art', 'graphic art print', 'abstract wires', 'crossing wires art', 'modern wall art', 'geometric art']),
 'Terminal': ('', ['utility pole art', 'color field art', 'blue pink art', 'graphic art print', 'minimal art print', 'geometric art', 'modern wall art', 'pole painting']),
 'Outside of Town': ('', ['utility pole art', 'small house art', 'blue sky painting', 'power lines art', 'green lawn art', 'rural landscape', 'shadow painting', 'country art print']),
 'Off Maple Street': ('', ['downtown art', 'storefront art', 'dusk painting', 'main street art', 'evening city art', 'small town art', 'warm light art', 'street scene print']),
 'Errands': ('', ['traffic light art', 'power lines art', 'pink sky art', 'urban landscape', 'intersection art', 'utility pole art', 'city street print', 'modern wall art']),
 'Apparition': ('', ['dirt road art', 'rural road art', 'pink sky art', 'dusk painting', 'utility pole art', 'country road art', 'moody landscape', 'rural landscape']),
 'Coming Home': ('', ['homecoming art', 'embrace painting', 'reunion art', 'couple hugging art', 'blue green art', 'figurative print', 'emotional art', 'love wall art']),
 'Fluffy': ('', ['donut shop art', 'donuts painting', 'storefront art', 'golden hour art', 'yellow wall art', 'kitchen wall art', 'bakery art print', 'retro sign art']),
 'Shuttlecock No. 4': ('Kansas City', ['kansas city art', 'nelson atkins art', 'shuttlecock art', 'kc art print', 'museum lawn art', 'kc landmark print', 'gift for kc fan', 'sculpture painting']),
 'Old Mission United': ('Kansas', ['church painting', 'church steeple art', 'kansas art print', 'steeple painting', 'green purple art', 'summer trees art', 'architecture art', 'mission kansas art']),
 'Fast Eddy': ('', ['car wash sign art', 'vintage sign art', 'roadside sign art', 'neon sign art', 'blue sky painting', 'americana art', 'retro wall art', 'midwest roadside']),
}

def size_phrase(v):  # '9 x 12 Matted to 12 x 16 (Bottom Weighted)' -> '9 × 12 print matted to 12 × 16 (bottom-weighted mat)'
    m = re.match(r'(\d+) x (\d+) Matted to (\d+) x (\d+)(.*)', v)
    a, b, c, d, rest = m.groups()
    s = f'{a} × {b} print matted to {c} × {d}'
    return s + (' (bottom-weighted mat)' if 'Bottom' in rest else '')

def mat(v):
    m = re.match(r'\d+ x \d+ Matted to (\d+) x (\d+)', v); return f'{m.group(1)}x{m.group(2)}'

out, problems = [], []
for o in objs:
    it = o['item_data']; name = it['name']
    if not it.get('image_ids') or name == 'On Main': continue
    if name not in META: problems.append(('no tags', name)); continue
    cav = o.get('custom_attribute_values') or {}
    medium = (cav.get(MED) or {}).get('string_value')
    year = (cav.get(YEAR) or {}).get('string_value')
    if not medium: problems.append(('no medium', name)); continue
    vars_ = sorted(it['variations'], key=lambda v: -v['item_variation_data']['price_money']['amount'])
    vnames = [v['item_variation_data']['name'] for v in vars_]
    if len(vars_) != 2 or not all('Matted' in n for n in vnames): problems.append(('variations', name, vnames)); continue
    big, small = vnames
    word = medium.split(' on ')[0].split()[0].capitalize()  # Oil / Acrylic
    place, subj = META[name]
    title = f"{name} | {place + ' ' if place else ''}Art Print, Matted {mat(big)} or {mat(small)} | Original {word} Painting by David Nicholson"
    desc_main = (it.get('description_plaintext') or '').strip()
    bullets = [f"• Archival art print of an original {medium.lower()} painting" + (f" ({year})" if year else ''),
               f"• {size_phrase(big)}, or {size_phrase(small)}",
               "• Mat included. Frame not included.",
               "• Printed and packed by the artist in Kansas."]
    desc = (desc_main + "\n\n" if desc_main else '') + "\n".join(bullets)
    tags = subj + ['matted art print', ('oil painting print' if word == 'Oil' else 'acrylic art print'), f'wall art {mat(big)}', f'wall art {mat(small)}', 'midwest art']
    tags = list(dict.fromkeys(tags))[:13]
    bad = [x for x in tags if len(x) > 20 or not re.fullmatch(r"[a-z0-9 \-']+", x)]
    if bad or len(title) > 140: problems.append(('tags/title', name, bad, len(title))); continue
    out.append({'name': name, 'imageId': it['image_ids'][0], 'payload': {
        'squareItemId': o['id'], 'readinessStateId': 1406482144457,
        'listing': {'title': title, 'description': desc, 'price': 45.0, 'who_made': 'i_did', 'when_made': 'made_to_order',
                    'taxonomy_id': 119, 'shipping_profile_id': 118161763517, 'readiness_state_id': 1406482144457,
                    'tags': tags, 'is_supply': False, 'should_auto_renew': True,
                    'item_weight': 20, 'item_weight_unit': 'oz', 'item_length': 18, 'item_width': 14, 'item_height': 2, 'item_dimensions_unit': 'in'},
        'variations': [{'name': big, 'price': 45, 'sku': vars_[0]['item_variation_data'].get('sku', '')},
                       {'name': small, 'price': 30, 'sku': vars_[1]['item_variation_data'].get('sku', '')}]}})
json.dump(out, open('/home/claude/mockup/drafts.json', 'w'), ensure_ascii=False, indent=1)
print('ready', len(out)); print('problems', problems)
