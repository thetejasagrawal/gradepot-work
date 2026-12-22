"""Mixes the groups of light from scene.py's EXR into one picture, to judge a render the way the page will show it.
  Blender -b -P look.py -- <in.exr> <out.png> window=1.0,0.95,0.9 sun=... [exposure]"""
import sys, numpy as np, OpenImageIO as oiio
a = sys.argv[sys.argv.index('--') + 1:]; src, out = a[0], a[1]
MIX = {k: [float(x) for x in v.split(',')] for k, v in (q.split('=') for q in a[2:] if '=' in q)} or {'window': [1.0, 0.93, 0.84], 'room': [0.35, 0.42, 0.55], 'pan': [0.5, 0.12, 0.05], 'fire': [1.0, 0.35, 0.08], 'sun': [0, 0, 0]}
def load(path):
    """Every picture in the file, by name: {'window': {'R': ..., 'G': ..., 'B': ...}, ...}"""
    f = oiio.ImageInput.open(path); got = {}; i = 0
    while f.seek_subimage(i, 0):
        s = f.spec(); px = f.read_image(i, 0, 0, s.nchannels, oiio.FLOAT); part = s.getattribute('oiio:subimagename') or s.getattribute('name') or ''
        for c, n in enumerate(s.channelnames): bits = n.split('.'); got.setdefault(bits[0] if len(bits) > 1 else part.split('.')[0] or n, {})[bits[-1]] = px[..., c]
        i += 1
    f.close(); return got
if __name__ == '__main__':
    g = load(src); print({k: (list(v), next(iter(v.values())).shape) for k, v in g.items()})
    im = sum(np.stack([g[k][c] for c in 'RGB'], -1) * np.array(v) for k, v in MIX.items() if k in g)
    for k in ('window', 'sun', 'room', 'pan', 'fire'):
        if k in g: q = np.stack([g[k][c] for c in 'RGB'], -1); print(k, 'median', np.median(q).round(4), 'p90', np.percentile(q, 90).round(3), 'p99', np.percentile(q, 99).round(3), 'max', q.max().round(1))
    x = np.maximum(0, im); x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); x = np.clip(x, 0, 1) ** (1 / 2.2)
    b = oiio.ImageBuf(oiio.ImageSpec(x.shape[1], x.shape[0], 3, oiio.UINT8)); b.set_pixels(oiio.ROI(), x.astype(np.float32)); b.write(out)
