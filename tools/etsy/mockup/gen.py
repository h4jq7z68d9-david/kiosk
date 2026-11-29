"""Etsy wall mockups: place each catalog painting in David's real 12x16 mat photo for its shape.

Usage: python3 gen.py <catalog_dir> <out_dir>
Shape rules: vertical ~3:4, square, horizontal ~4:3. A painting whose shape needs more than
MAX_CROP of either side trimmed to fit its mat opening is skipped and reported, not forced.
"""
import glob
import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
NOTE = "Frame not included."
MAX_CROP = 0.15  # fraction the mat may hide; real prints are cut the same way (David, Nov 29)

# Each background: photo, mat opening (TL, TR, BR, BL), box inside the frame (for lighting),
# the 4:3 crop that leaves out the door, and where the note sits on the full photo.
BACKGROUNDS = {
    "vertical": dict(photo="bg-vertical.jpg", quad=[(1512, 618), (2048, 610), (2047, 1325), (1515, 1321)],
                     matbox=(1430, 490, 2145, 1445), crop=(1010, 393, 2576, 1567), note=(2190, 1540)),
    "square": dict(photo="bg-square.jpg", quad=[(905, 703), (1456, 699), (1450, 1250), (907, 1250)],
                   matbox=(875, 690, 1485, 1500), crop=(540, 581, 1932, 1625), note=(1540, 1610)),
    "horizontal": dict(photo="bg-horizontal-level.jpg", quad=[(937, 881), (1537, 881), (1537, 1325), (937, 1325)],
                       matbox=(840, 810, 1640, 1405), crop=(705, 714, 1805, 1539), note=(1680, 1500)),
}
FONT_PATH = glob.glob("/usr/share/fonts/**/DejaVuSans.ttf", recursive=True)[0]


def opening_size(quad):
    w = ((quad[1][0] - quad[0][0]) + (quad[2][0] - quad[3][0])) / 2
    h = ((quad[3][1] - quad[0][1]) + (quad[2][1] - quad[1][1])) / 2
    return round(w), round(h)


def pick(art):
    """Return (background name, crop fraction) for the mat whose opening shape fits best."""
    r = art.width / art.height
    best = None
    for name, bg in BACKGROUNDS.items():
        qw, qh = opening_size(bg["quad"])
        q = qw / qh
        crop = 1 - min(r, q) / max(r, q)
        if best is None or crop < best[1]:
            best = (name, crop)
    return best


def coeffs(src, dst):
    m = []
    for (x, y), (u, v) in zip(dst, src):
        m.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        m.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    b = np.array([c for p in src for c in p], dtype=float)
    return np.linalg.solve(np.array(m, dtype=float), b)


_cache = {}


def background(name):
    """Photo, anti-aliased opening mask, and lighting plane, computed once per background."""
    if name in _cache:
        return _cache[name]
    bg = BACKGROUNDS[name]
    photo = Image.open(os.path.join(HERE, bg["photo"])).convert("RGB")
    quad = bg["quad"]
    big = Image.new("L", (photo.width * 4, photo.height * 4), 0)
    ImageDraw.Draw(big).polygon([(x * 4, y * 4) for x, y in quad], fill=255)
    mask = big.resize(photo.size, Image.LANCZOS)
    g = np.array(photo.convert("L"), dtype=float)
    yy, xx = np.mgrid[0:g.shape[0], 0:g.shape[1]]
    near = np.array(mask.filter(ImageFilter.MaxFilter(31))) > 0
    x0, y0, x1, y1 = bg["matbox"]
    strip = (xx > x0) & (xx < x1) & (yy > y0) & (yy < y1) & ~near
    A = np.c_[xx[strip], yy[strip], np.ones(strip.sum())]
    coef, *_ = np.linalg.lstsq(A, g[strip], rcond=None)
    plane = coef[0] * xx + coef[1] * yy + coef[2]
    light = np.clip(plane / np.percentile(g[strip], 90), 0.7, 1.05)[..., None]
    sh = Image.new("L", photo.size, 0)
    d = ImageDraw.Draw(sh)
    d.line([quad[0], quad[1]], fill=70, width=4)  # mat bevel shadow, top and left
    d.line([quad[0], quad[3]], fill=55, width=4)
    shadow = ImageChops.multiply(sh.filter(ImageFilter.GaussianBlur(2)), mask)
    _cache[name] = (photo, mask, light, shadow)
    return _cache[name]


def render(art, name):
    bg = BACKGROUNDS[name]
    photo, mask, light, shadow = background(name)
    quad = bg["quad"]
    qw, qh = opening_size(quad)
    s = max(qw / art.width, qh / art.height)  # fill the opening; the mat covers the edges
    a = art.resize((round(art.width * s), round(art.height * s)), Image.LANCZOS)
    l, t = (a.width - qw) // 2, (a.height - qh) // 2
    flat = a.crop((l, t, l + qw, t + qh))
    src = [(0, 0), (qw, 0), (qw, qh), (0, qh)]
    warped = flat.transform(photo.size, Image.PERSPECTIVE, coeffs(src, quad), Image.BICUBIC)
    warped = Image.fromarray(np.clip(np.array(warped, dtype=float) * light, 0, 255).astype("uint8"))
    out = photo.copy()
    out.paste(warped, (0, 0), mask)
    out.paste(Image.new("RGB", photo.size, (50, 46, 42)), (0, 0), shadow)
    # Full photo (door and wall), note under the frame.
    full = out.copy()
    d = ImageDraw.Draw(full)
    rx, ty = bg["note"]
    f38 = ImageFont.truetype(FONT_PATH, 38)
    d.text((rx - d.textlength(NOTE, font=f38), ty), NOTE, font=f38, fill=(200, 198, 193))
    # 4:3 crop, frame centred, no door (David, Nov 29): the listing's first image.
    crop = out.crop(bg["crop"])
    font = ImageFont.truetype(FONT_PATH, max(24, round(crop.height * 0.03)))
    d = ImageDraw.Draw(crop)
    d.text((crop.width * 0.96 - d.textlength(NOTE, font=font), crop.height * 0.955 - font.size), NOTE, font=font, fill=(200, 198, 193))
    return full, crop


def main(cat_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    done, skipped = [], []
    for f in sorted(glob.glob(os.path.join(cat_dir, "*.jpg"))):
        title = os.path.splitext(os.path.basename(f))[0]
        art = Image.open(f).convert("RGB")
        name, crop = pick(art)
        if crop > MAX_CROP:
            skipped.append((title, art.width / art.height, crop))
            continue
        full_img, crop_img = render(art, name)
        full_img.save(os.path.join(out_dir, f"{title}.jpg"), quality=88)
        crop_img.save(os.path.join(out_dir, f"{title}-crop.jpg"), quality=88)
        done.append((title, name, crop))
    for t, n, c in done:
        print(f"OK   {n:10s} crop {c:5.1%}  {t}")
    for t, r, c in skipped:
        print(f"SKIP ratio {r:.3f} would crop {c:5.1%}  {t}")
    return done, skipped


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
