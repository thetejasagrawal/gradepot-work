// The color circle of the recipe: 24 colors as points of light round it. In "Hue" each leaves a trail from where it was
// to where the step takes it; in "Split tone" they stand still and quiet, behind the two colors that are pulled apart.
import { line, clamp, mix, ease, rgb, fromOklab } from '../shared/fig'
import { spark } from './glow'

export const RING = 0.4                                         // how far out, as a share of the circle's box
export const hue = (h, c = 0.14, l = 0.76) => rgb(fromOklab(l, c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180)))
const TRAIL = [[24, 0.05], [20, 0.06], [16, 0.08], [12, 0.12], [9, 0.20]]

export function createWheel(data) {
  const colors = data.map(([from, to, was, now]) => {
    const [a, z] = [from, to].map(([x, y]) => [Math.atan2(y - 0.5, x - 0.5), Math.hypot(x - 0.5, y - 0.5)])
    return { a, turn: Math.atan2(Math.sin(z[0] - a[0]), Math.cos(z[0] - a[0])), far: z[1] - a[1], was, now }
  })
  const most = Math.max(...colors.map((o) => Math.abs(o.turn)))
  for (const o of colors) o.lit = clamp((Math.abs(o.turn) / most) ** 2 * 1.2)

  // In the box b. `t`: how far each has gone, `come`: how many have lit up, `dim` 0: all alike, 1: the ones that turn stand out
  return function ring(c, b, t, come, power, dim) {
    const s = Math.min(b.h / 540, 1)
    colors.forEach((o, i) => {
      const here = ease(clamp(come * 1.6 - (i / 24) * 0.6)) * power
      if (here <= 0) return
      const strong = o.lit * dim
      const point = (m) => {
        const a = o.a[0] + o.turn * m
        const far = o.a[1] + o.far * m
        return [b.x + b.w * (0.5 + far * Math.cos(a)), b.y + b.h * (0.5 - far * Math.sin(a))]
      }
      const [x, y] = point(t)
      const color = rgb([0, 1, 2].map((n) => mix(o.was[n], o.now[n], t)))
      if (t > 0.01 && dim > 0) {
        const path = line(Array.from({ length: 9 }, (_, j) => point(t * j / 8)))
        const ink = c.createLinearGradient(...point(0), x, y)
        ink.addColorStop(0, color.replace('/ 1)', '/ 0.16)'))
        ink.addColorStop(1, color)
        c.strokeStyle = ink
        c.globalCompositeOperation = 'lighter'
        for (const [w, a] of TRAIL) { c.lineWidth = w * s; c.globalAlpha = a * strong * here; c.stroke(path) }
        c.globalCompositeOperation = 'source-over'
        c.globalAlpha = mix(0.40, 1, strong) * here
        c.lineWidth = mix(2, 5.5, strong) * s
        c.stroke(path)
      }
      c.globalAlpha = mix(0.50, 1, strong) * here
      const r = mix(3.6, 8.5, strong) * Math.max(s, 0.62)
      spark(c, x, y, r, color, mix(0.5, 1.7, strong))
      // a light is whiter in its middle
      if (strong > 0.2) {
        const core = c.createRadialGradient(x, y, 0, x, y, r)
        core.addColorStop(0, `rgb(255 255 255 / ${0.85 * strong})`)
        core.addColorStop(1, 'rgb(255 255 255 / 0)')
        c.fillStyle = core
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
      }
    })
    c.globalAlpha = 1
  }
}
