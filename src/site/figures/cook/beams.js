// "Take it with you": one light, and a beam to each of the five files. A beam is drawn as what the file really holds:
// the .cook and the .dctl keep the steps apart, one thread each; the others are a table, so one row of points.
// Where a beam lands is as wide as the file's color is off (CIEDE2000, mean of 1,000 colors, public/data/cook-files.json).
import { figure, clamp, mix, rgb, span } from '../shared/fig'

export function beams(canvas, { from, rows, threads, off, signal, calm }) {
  let ends = []
  const { wake, f: fig } = figure(canvas, (c, f) => {
    if (!ends.length) return false
    const o = from()
    c.lineCap = 'round'
    c.globalCompositeOperation = 'lighter'
    ends.forEach(([x, y], i) => {
      const own = threads[i]
      const n = own.length
      const t = clamp(span(f.seen, i * 0.06, 0.7 + i * 0.06))
      if (!t) return
      const a = Math.atan2(y - o.y, x - o.x)
      const start = [o.x + Math.cos(a) * o.r * 0.99, o.y + Math.sin(a) * o.r * 0.99]
      const bend = (x - start[0]) * 0.52
      const drop = x < o.x + o.r            // on a phone the files stand under the light: each beam falls in a lane of its own and turns in
      const lane = [o.x - o.r * 0.62 + (4 - i) * o.r * 0.2, o.y + o.r * 0.7]
      const far = drop ? y - lane[1] : x - start[0]
      const at = (u, d) => {
        if (drop) {
          const turn = 1 - 26 / far         // the last 26 pixels are the turn
          if (u <= turn) return [lane[0] + d * 0.3, lane[1] + (u / turn) * (far - 26)]
          const v = (u - turn) / (1 - turn)
          return [mix(lane[0] + d * 0.3, x, 1 - Math.cos((v * Math.PI) / 2)), y - 26 + Math.sin((v * Math.PI) / 2) * 26]
        }
        const v = 1 - u
        const [p1, p2] = [[start[0] + Math.cos(a) * bend, start[1] + Math.sin(a) * bend], [x - bend, y]]
        return [v ** 3 * start[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u ** 3 * x, v ** 3 * start[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u ** 3 * y + d * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7]
      }
      const table = i > 1
      if (table) {                                                  // a table: points, evenly spaced, one color after another
        const many = Math.round(far / 7.5)
        for (let k = 1; k < many; k++) {
          const u = k / many
          if (u > t) break
          const [px, py] = at(u, 0)
          c.fillStyle = rgb(own[Math.min(n - 1, Math.floor(u * n))])
          for (const [r, g] of [[6.5, 0.07], [3.4, 0.22], [1.5, 1]]) { c.globalAlpha = g * (0.6 + 0.4 * u); c.beginPath(); c.arc(px, py, r, 0, 7); c.fill() }
        }
      } else {
        own.forEach((color, k) => {
          const d = (k - (n - 1) / 2) * 5.4
          const p = new Path2D()
          for (let s = 0; s <= 48; s++) { const [px, py] = at((s / 48) * t, d); s ? p.lineTo(px, py) : p.moveTo(px, py) }
          c.strokeStyle = rgb(color)
          for (const [w, g] of [[11, 0.045], [5, 0.12], [1.5, 0.95]]) { c.lineWidth = w; c.globalAlpha = g; c.stroke(p) }
        })
      }
      const land = clamp((t - 0.86) / 0.14)
      if (land) {
        const wide = (5 + off[i] * 3.6) * (drop ? 0.62 : 1)
        const spot = c.createRadialGradient(x, y, 0, x, y, wide * 3.4)
        const color = own[n - 1]
        const sharp = clamp(1.25 - off[i] / 9, 0.3, 1)
        spot.addColorStop(0, '#fff'); spot.addColorStop(0.18, rgb(color)); spot.addColorStop(0.42, rgb(color, 0.22)); spot.addColorStop(1, rgb(color, 0))
        c.globalAlpha = land * sharp
        c.fillStyle = spot
        c.beginPath(); c.arc(x, y, wide * 3.4, 0, 7); c.fill()
      }
      c.globalAlpha = 1
    })
    c.globalCompositeOperation = 'source-over'
    return f.seen < 1
  }, { signal, calm, arrive: 2.4 })
  const measure = () => {
    const a = canvas.getBoundingClientRect()
    ends = rows.map((r) => { const b = r.getBoundingClientRect(); return [b.left - a.left - (a.width < 600 ? 16 : 34), b.top - a.top + b.height / 2] })
    wake()
  }
  const fit = new ResizeObserver(measure)
  for (const r of rows) fit.observe(r)
  fit.observe(canvas)
  signal.addEventListener('abort', () => fit.disconnect())
  return { wake, fig }
}
