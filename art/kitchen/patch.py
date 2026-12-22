"""Puts a small new render into the big one, with a soft edge, so a changed prop doesn't need the whole table again:
  Blender ... -P scene.py -- <work> --name new --w 2880 --spp 150 --crop x0,y0,x1,y1        (0 to 1, counted from the BOTTOM left)
  Blender -b --factory-startup -P patch.py -- <work>/new.exr <work> x0,y0,x1,y1            changes the g_*.npy that pack.py open made
  python pack.py save <work> <public/kitchen>"""
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from look import load
a = sys.argv[sys.argv.index('--') + 1:]; g = load(a[0]); x0, y0, x1, y1 = [float(v) for v in a[2].split(',')]
for k in ('window', 'sun', 'room', 'pan', 'fire', 'ids'):
    old = np.load(f'{a[1]}/g_{k}.npy').astype(np.float32); new = np.stack([g[k][c] for c in 'RGB'], -1).astype(np.float32); H, W = old.shape[:2]; h, w = new.shape[:2]
    X, Y = round(x0 * W), round((1 - y1) * H); part = old[Y:Y + h, X:X + w]; new = new[:part.shape[0], :part.shape[1]]; h, w = new.shape[:2]
    y, x = np.mgrid[0:h, 0:w]; edge = lambda v, n, lo, hi: np.minimum(np.clip((v - 4) / 24, 0, 1) if lo else 1.0, np.clip((n - 5 - v) / 24, 0, 1) if hi else 1.0)
    m = (edge(x, w, X > 0, X + w < W) * edge(y, h, Y > 0, Y + h < H))[..., None]
    print('PATCH', k, new.shape, 'light', round(float(part.mean()), 4), '->', round(float(new.mean()), 4), 'median change', round(float(np.median(np.abs(new - part))), 5))
    old[Y:Y + h, X:X + w] = part * (1 - m) + new * m; np.save(f'{a[1]}/g_{k}.npy', old.astype(np.float16))
