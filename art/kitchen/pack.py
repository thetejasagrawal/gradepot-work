"""From the render to the page. Two steps, because Blender reads EXR and the other Python writes WebP:
  Blender -b --factory-startup -P pack.py -- open <work>/<name>.exr <work folder>
  python pack.py save <work folder> <public/kitchen>
Light is stored as (x / (1 + x)) ^ (1 / 2.4), so eight bits hold both the darkest wood and a window in the copper.
chef/kitchen.frag undoes it. GAIN lifts weak groups before storing; the page's strengths are set with it in."""
import sys, os, json, shutil
import numpy as np
GAIN = {'window': 1.0, 'sun': 1.0, 'room': 2.0, 'pan': 1.0, 'fire': 5.0}
WIDE = {'window': (2880, 82), 'sun': (2560, 78), 'room': (1600, 80), 'pan': (1440, 82), 'fire': (1440, 74)}
SMALL = {'window': (1440, 80), 'sun': (1280, 76), 'room': (1000, 76), 'fire': (900, 72)}     # for phones: <name>-small.webp
CAM = 17.0
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
if a[0] == 'open':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from look import load
    g = load(a[1])
    for k in GAIN: np.save(f'{a[2]}/g_{k}.npy', np.stack([g[k][c] for c in 'RGB'], -1).astype(np.float16))
    np.save(f'{a[2]}/g_ids.npy', np.stack([g['ids'][c] for c in 'RGB'], -1).astype(np.float16)); np.save(f'{a[2]}/g_depth.npy', next(iter(g['depth'].values())).astype(np.float32))
else:
    from PIL import Image, ImageFilter
    work, out = a[1], a[2]; os.makedirs(out, exist_ok=True); total = 0
    def shrink(x, w):
        """Smaller by area, in light, not in the stored curve"""
        h = round(w * x.shape[0] / x.shape[1])
        return x if w >= x.shape[1] else np.stack([np.asarray(Image.fromarray(x[..., c].astype(np.float32), 'F').resize((w, h), Image.BOX if w * 2 <= x.shape[1] else Image.LANCZOS)) for c in range(x.shape[2])], -1)
    def save(name, x, q, **kw):
        global total
        p = f'{out}/{name}.webp'; Image.fromarray((np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)).save(p, quality=q, method=6, **kw); s = os.path.getsize(p); total += s; print(name, x.shape, s // 1024, 'KB')
    ids = np.load(f'{work}/g_ids.npy').astype(np.float32)
    for k, (w, q) in WIDE.items():
        x = np.maximum(0, np.load(f'{work}/g_{k}.npy').astype(np.float32)) * GAIN[k]
        if k == 'pan': x *= (1 - np.clip(ids[..., :1] * 1.02, 0, 1))                # the liquid's own light is painted by the page
        for name, (wide, good) in {k: (w, q), **({f'{k}-small': SMALL[k]} if k in SMALL else {})}.items():
            y = np.maximum(0, shrink(x, wide)); save(name, (y / (1 + y)) ** (1 / 2.4), good)
    d = np.load(f'{work}/g_depth.npy'); tall = np.clip((CAM - d) / 1.7, 0, 1); tall = np.asarray(Image.fromarray((tall * 255).astype(np.uint8)).resize((1440, 900), Image.BOX).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(3)), np.float32) / 255
    i = shrink(ids, 1440); info = np.stack([tall, i[..., 1], i[..., 0]], -1); save('info', info, 92); save('info-small', shrink(info, 960), 90); shutil.copy(f'{work}/table.json', f'{out}/table.json'); print('total', total // 1024, 'KB')
