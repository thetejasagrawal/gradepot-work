// A full screen of one picture, seen through a camera that can go up to any point of it, and a fine line of light
// that runs from the words to that point. The picture moves by transform only; the dark round the point is one
// soft gradient that is moved, never redrawn.
import { figure, glow, lamp, clamp, mix, ease } from '../shared/fig'

// where: { u, v } the point in the picture (0 to 1), zoom, and x, y where on the screen it should come to rest
export function shot(img, view, { u, v, zoom = 1, x = 0.5, y = 0.5 }, out = {}) {
  const W = +img.getAttribute('width'), H = +img.getAttribute('height')
  const k = Math.max(view.w / W, view.h / H) * zoom
  const w = W * k, h = H * k
  out.k = k
  out.x = clamp(x * view.w - u * w, view.w - w, 0)
  out.y = clamp(y * view.h - v * h, view.h - h, 0)
  return out
}
export const point = (img, cam, u, v) => [cam.x + u * img.getAttribute('width') * cam.k, cam.y + v * img.getAttribute('height') * cam.k]
export const put = (el, cam) => { el.style.transform = `translate3d(${cam.x.toFixed(2)}px, ${cam.y.toFixed(2)}px, 0) scale(${cam.k.toFixed(5)})` }

// The line. to(x, y, tx, ty): from the words to the point. It draws itself on; the one before goes out.
export function ray(canvas, { signal, calm }) {
  const lines = []
  const fig = figure(canvas, (c, f) => {
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i], live = l === lines[lines.length - 1] && !l.off
      l.k = calm ? 1 : Math.min(1, l.k + f.dt / 0.9)
      l.a = calm ? (live ? 1 : 0) : clamp(l.a + (live ? f.dt / 0.2 : -f.dt / 0.35))
      if (!live && l.a <= 0) { lines.splice(i, 1); continue }
      const k = ease(l.k), [x0, y0, x1, y1] = l.at
      const mx = mix(x0, x1, 0.62), my = y0
      const p = new Path2D(), n = 40
      p.moveTo(x0, y0)
      let x = x0, y = y0
      for (let j = 1; j <= n; j++) { const t = (j / n) * k, s = 1 - t; x = s * s * x0 + 2 * s * t * mx + t * t * x1; y = s * s * y0 + 2 * s * t * my + t * t * y1; p.lineTo(x, y) }
      c.globalAlpha = l.a
      glow(c, p, 'rgb(255 232 205)', 1.25, 0.8 * l.a)
      const beat = calm ? 1 : 1 + Math.sin(f.t * 2.4) * 0.12
      c.globalAlpha = 1
      if (l.a > 0.02) lamp(c, x, y, mix(2.2, 4.4, k) * beat * l.a, 'rgb(255 240 222)', l.a)
    }
    return lines.length > 0
  }, { signal, calm, arrive: 0.1 })
  return {
    to(...at) { const l = lines[lines.length - 1]; if (l && !l.off) l.off = true; lines.push({ at, k: 0, a: 0 }); fig.wake() },
    move(...at) { const l = lines[lines.length - 1]; if (l && !l.off) { l.at = at; fig.wake() } },
    off() { const l = lines[lines.length - 1]; if (l) { l.off = true; fig.wake() } },
  }
}
