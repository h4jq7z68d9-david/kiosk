"""Instagram Reel copies of the Etsy painting videos (David, Dec 4 2026).

etsy-videos/<slug>.mp4 -> reel-videos/<slug>.mp4: 9:16, 1080 x 1920, with a silent AAC track:
portrait and square paintings center-cropped, landscape paintings whole on a blurred copy. The Etsy videos are left as they are. Run after video.py whenever a painting video is added
or remade:  python3 tools/etsy/reels.py [slug ...]   (no slugs = every video missing or older than its source)
"""
import os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC, DST = os.path.join(ROOT, 'etsy-videos'), os.path.join(ROOT, 'reel-videos')

CROP = 'crop=trunc(ih*9/16/2)*2:ih,scale=1080:1920:flags=lanczos,setsar=1'
# Landscape paintings would lose most of their width to the crop, so they sit whole on a blurred, enlarged copy.
BLUR = ('split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=40:2,eq=brightness=-0.08[bg];'
        '[b]scale=1080:-2:flags=lanczos[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1')

def landscape(src):
    w, h = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', src],
                          capture_output=True, text=True, check=True).stdout.strip().split(',')
    return int(w) > int(h)

def make(src, out):
    # portrait and square: crop the widest 9:16 window from the middle; landscape: whole painting on a blurred copy
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
                    '-vf', BLUR if landscape(src) else CROP,
                    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
                    '-c:a', 'aac', '-b:a', '64k', '-shortest', '-movflags', '+faststart', out], check=True)

def main(slugs):
    os.makedirs(DST, exist_ok=True)
    names = [s + '.mp4' for s in slugs] or sorted(f for f in os.listdir(SRC) if f.endswith('.mp4'))
    made = 0
    for n in names:
        src, out = os.path.join(SRC, n), os.path.join(DST, n)
        if not slugs and os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(src):
            continue
        make(src, out); made += 1
    print(f'{made} reel video(s) written to reel-videos/')

if __name__ == '__main__':
    main(sys.argv[1:])
