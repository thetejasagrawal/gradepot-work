// The three looks drawn in the round: a cloud of colors, a wheel of them, and five moons.
import { clamp, ease, span, mix, toOklab, fromOklab, rgb, line } from '../figures/shared/fig'
import { through } from '../tables'
import { SHOWN, told, come, light } from './pen'

// ---- Silver Noir: the colors of this picture round their middle
export function cloudOf(shot, graded) {
  const n = shot.data.length / 4
  const read = (s, k) => { const r = s.data[k * 4] / 255, g = s.data[k * 4 + 1] / 255, b = s.data[k * 4 + 2] / 255; return [r, g, b] }
  const points = new Float32Array(n * 10)
  for (let i = 0; i < n; i++) {
    [shot, graded].forEach((s, j) => {
      const c = read(s, i)
      const [L, a, b] = toOklab(...c)
      // light enough to see, in its own hue
      const v = fromOklab(clamp(L, 0.5, 0.86), a * 1.6, b * 1.6)
      points.set([a, b, ...v.map((x) => clamp(x))], i * 10 + j * 5)
    })
  }
  const size = 300
  const face = new OffscreenCanvas(size, size)
  const at = face.getContext('2d')
  // the edge of the drawing is as much color as there is in the picture as shot, all but the last half percent
  const far = Float32Array.from({ length: n }, (_, i) => Math.hypot(points[i * 10], points[i * 10 + 1])).sort()
  const data = { points, n, size, at, face, reach: far[Math.floor(n * 0.995)] * 1.08, image: at.createImageData(size, size), sum: new Float32Array(size * size * 3), last: -1 }
  splat(data, 0)
  data.ghost = new OffscreenCanvas(size, size)
  data.ghost.getContext('2d').drawImage(face, 0, 0)
  return data
}
function splat(data, g) {
  const { points, n, size, sum, image, reach } = data
  if (data.last === g) return
  data.last = g
  sum.fill(0)
  const half = size / 2
  const k_ = (half * 0.96) / reach
  for (let i = 0; i < n; i++) {
    const o = i * 10
    const x = half + (points[o] + (points[o + 5] - points[o]) * g) * k_
    const y = half - (points[o + 1] + (points[o + 6] - points[o + 1]) * g) * k_
    const xi = x | 0
    const yi = y | 0
    if (xi < 1 || yi < 1 || xi > size - 3 || yi > size - 3) continue
    for (let k = 0; k < 3; k++) {
      const v = (points[o + 2 + k] + (points[o + 7 + k] - points[o + 2 + k]) * g) * 58
      const at = (yi * size + xi) * 3 + k
      sum[at] += v; sum[at + 3] += v * 0.6; sum[at - 3] += v * 0.6; sum[at + size * 3] += v * 0.6; sum[at - size * 3] += v * 0.6
    }
  }
  const px = image.data
  for (let i = 0, k = 0; i < sum.length; i += 3, k += 4) {
    const top = Math.max(sum[i], sum[i + 1], sum[i + 2])
    if (!top) { px[k + 3] = 0; continue }
    const s = 255 / Math.max(top, 1)                // full color, and as solid as there are points in it
    px[k] = sum[i] * s; px[k + 1] = sum[i + 1] * s; px[k + 2] = sum[i + 2] * s; px[k + 3] = 255 * (1 - Math.exp(-top / 95))
  }
  data.at.putImageData(image, 0, 0)
}
export function drawCloud(c, f, data, g, on) {
  const { w, h } = f
  g = told(g, on)
  const R = Math.min(w, h) / 2 - 2
  splat(data, g)
  c.save()
  c.translate(w / 2, h / 2)
  c.imageSmoothingQuality = 'high'
  // where the colors were, and where they are
  c.globalAlpha = 0.24 * g * come(on)
  c.drawImage(data.ghost, -R, -R, R * 2, R * 2)
  c.globalAlpha = come(on)
  c.drawImage(data.face, -R, -R, R * 2, R * 2)
  // round it, faint: every hue there is
  c.globalAlpha = 0.6 * come(on)
  const ring = c.createConicGradient(0, 0, 0)
  for (let i = 0; i <= 12; i++) { const t = (-i / 12) * Math.PI * 2; ring.addColorStop(i / 12, rgb(fromOklab(0.7, 0.1 * Math.cos(t), 0.1 * Math.sin(t)))) }
  c.strokeStyle = ring
  c.lineWidth = 1.5
  c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke()
  c.restore()
}

// ---- Editorial Clean: twenty-four colors, and where each one goes
export function wheelOf(bytes, look) {
  const list = Array.from({ length: 24 }, (_, i) => {
    const t = (i / 24) * Math.PI * 2
    const put = fromOklab(0.68, 0.11 * Math.cos(t), 0.11 * Math.sin(t)).map((v) => clamp(v))
    return [SHOWN, look].map((id) => { const c = through(bytes, id, ...put); const [, a, b] = toOklab(...c); return { c, a, b } })
  })
  const gray = [SHOWN, look].map((id) => { const c = through(bytes, id, 0.6, 0.6, 0.6); const [, a, b] = toOklab(...c); return { c, a, b } })
  return { list, gray, most: Math.max(...list.map(([, to]) => Math.hypot(to.a, to.b))) }
}
export function drawWheel(c, f, data, g, on) {
  const { w, h } = f
  g = told(g, on)
  const R = Math.min(w, h) / 2 - 26
  const k = R / data.most
  const put = (p) => [w / 2 + p.a * k, h / 2 - p.b * k]
  // the ring as shot
  c.globalAlpha = 0.34 * come(on)
  c.strokeStyle = '#fff'
  c.lineWidth = 1
  c.stroke(line(data.list.map(([a]) => put(a)), true))
  c.globalAlpha = 1
  const size = clamp(R * 0.036, 5, 9)
  data.list.forEach(([a, b], i) => {
    const here = ease(span(on, i * 0.008, i * 0.008 + 0.25))
    if (here <= 0) return
    const color = a.c.map((v, j) => mix(v, b.c[j], g))
    const [x0, y0] = put(a)
    const [x, y] = put({ a: mix(a.a, b.a, g), b: mix(a.b, b.b, g) })
    const trail = c.createLinearGradient(x0, y0, x + 0.01, y)
    trail.addColorStop(0, rgb(color, 0))
    trail.addColorStop(1, rgb(color))
    c.strokeStyle = trail
    c.lineWidth = size * 1.6
    c.lineCap = 'round'
    c.globalAlpha = 0.75 * here
    c.stroke(line([[x0, y0], [x, y]]))
    c.globalAlpha = here
    light(c, x, y, size, color, 4, 0.42)
  })
  const [x, y] = put({ a: mix(data.gray[0].a, data.gray[1].a, g), b: mix(data.gray[0].b, data.gray[1].b, g) })
  c.globalAlpha = come(on)
  light(c, x, y, size, data.gray[1].c, 4, 0.3)
  c.globalAlpha = 1
}

// ---- Neon Emerald: the five colors in the picture, each as large as its share of it
export function moonsOf(five) {
  const [deep, ...rest] = [...five].sort((a, b) => b.share - a.share)
  return { deep, rest }
}
export function drawMoons(c, f, data, g, on) {
  const { w, h } = f
  g = told(g, on)
  const R = Math.min(w * 0.27, h * 0.30)
  const unit = R / Math.sqrt(data.deep.share)
  const cx = w * 0.47
  const cy = h * 0.58
  const now = (d) => d.shot.map((v, k) => mix(v, d.graded[k], g))
  const deep = now(data.deep)
  // the large one is almost black: it is seen by the light behind it, in its own hue
  const [, a, b] = toOklab(...deep)
  const size = Math.hypot(a, b) || 1
  const rim = fromOklab(0.74, (a / size) * 0.13, (b / size) * 0.13).map((v) => clamp(v))
  c.globalAlpha = come(on)
  const x = cx + R * 0.05
  const y = cy - R * 0.05
  const far = Math.min(R * 1.75, w - x, x, h - y, y)
  const back = c.createRadialGradient(x, y, R * 0.92, x, y, far)
  for (let i = 0; i <= 8; i++) back.addColorStop(i / 8, rgb(rim, 0.95 * (1 - i / 8) ** 4.2))
  c.fillStyle = back
  c.beginPath(); c.arc(x, y, far, 0, 7); c.fill()
  c.fillStyle = rgb(deep)
  c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill()
  // the other four stand round it, largest to smallest, with the same room between them
  const gap = R * 0.20
  let turn = -0.12 + Math.sin(f.t * 0.22) * 0.02
  let before = 0
  data.rest.forEach((d, i) => {
    const r = Math.max(4, unit * Math.sqrt(d.share))
    const D = R * 1.5
    if (i) turn -= (before + r + gap) / D
    before = r
    const t = ease(span(on, 0.08 + i * 0.05, 0.34 + i * 0.05))
    c.globalAlpha = t
    light(c, cx + Math.cos(turn) * D, cy + Math.sin(turn) * D, r, now(d), 2.4, 0.42)
  })
  c.globalAlpha = 1
}
