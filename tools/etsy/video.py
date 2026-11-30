"""Version B (David, Nov 29): start close on detail b, glide to detail a, pull back to the whole painting, hold. 12 s, silent."""
import subprocess, json, sys, os
from PIL import Image
FPS = 30

def ease(t): return t * t * (3 - 2 * t)

def size_for(img):
    r = img.width / img.height
    if r < 0.9: return 1080, 1440
    if r > 1.1: return 1440, 1080
    return 1080, 1080

def render(img, a, b, out, z=2.2):
    W, H = size_for(img)
    iw, ih = img.size
    base = min(iw / W, ih / H)
    def frame(cx, cy, zz):
        cw, ch = W * base / zz, H * base / zz
        x = min(max(cx * iw - cw / 2, 0), iw - cw); y = min(max(cy * ih - ch / 2, 0), ih - ch)
        return img.resize((W, H), Image.LANCZOS, box=(x, y, x + cw, y + ch))
    keys = [(0, b[0], b[1], z), (1, b[0], b[1], z), (5, a[0], a[1], z), (9.5, .5, .5, 1), (12, .5, .5, 1)]
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', out], stdin=subprocess.PIPE)
    for (t0, x0, y0, z0), (t1, x1, y1, z1) in zip(keys, keys[1:]):
        n = round((t1 - t0) * FPS)
        for i in range(n):
            e = ease(i / n)
            p.stdin.write(frame(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e, z0 + (z1 - z0) * e).tobytes())
    p.stdin.close(); p.wait()

if __name__ == '__main__':
    src, pts, outdir = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
    only = set(sys.argv[4:])
    for name, v in pts.items():
        if only and name not in only: continue
        img = Image.open(os.path.join(src, v['file'])).convert('RGB')
        render(img, v['a'], v['b'], os.path.join(outdir, v['slug'] + '.mp4'), v.get('z', 2.2))
        print('ok', name, flush=True)
