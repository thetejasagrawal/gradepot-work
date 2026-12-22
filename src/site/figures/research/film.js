// One film's colors, drawn the way a machine part is: the view from above, which says what hue each color leans to and
// how strongly, and under it the view from the side, dark at the foot and light at the top. Broken lines tie each color
// in one view to itself in the other. The size of a dot is how much of the film it fills.
import { write, clamp, mix, ease, span, rgb, encode } from '../shared/fig'
import { around, dashed, dimension, ticks } from './blueprint'
import { LINE } from './board'

const WIDEST = 0.20                                      // how strong a color is at the rim, in OKLab
const phone = (w, [a, z]) => { const r = Math.min(w * 0.30, (z - a - 78) * 0.30), tall = Math.min(r * 1.7, z - a - 2 * r - 78), y = (a + z - 2 * r - tall - 78) / 2 + 24 + r; return { x: w * 0.5, y, r, top: y + r + 38, tall } }
const places = ({ w, h, narrow, room }) => (narrow
  ? phone(w, room.plan)
  : { x: w * 0.735, y: h * 0.335, r: h * 0.215, top: h * 0.60, tall: h * 0.315 })

export function filmPlan({ calm }) {
  let shown = null, dots = []
  const rim = (v) => { const g = places(v); return around(g.x, g.y, g.r, -Math.PI, Math.PI, LINE) }
  return {
    rim,
    // k: how far it has been drawn
    draw(c, b, v, film, k) {
      const g = places(v), small = v.narrow, size = small ? 13 : 16
      const most = small ? g.r * 0.34 : 46
      // changing film, every dot travels from its old place to its new one
      if (film !== shown) {
        const fresh = film.parts.map((q) => ({ L: q.L, a: q.a, b: q.b, s: q.share, light: q.light }))
        dots = fresh.map((to, i) => ({ to, now: dots[i]?.now ?? { ...to, s: 0 } }))
        shown = film
      }
      let moving = false
      const quick = calm ? 1 : 1 - Math.exp(-b.dt * 5)
      for (const d of dots) for (const n of ['L', 'a', 'b', 's']) { const by = (d.to[n] - d.now[n]) * quick; d.now[n] += by; if (Math.abs(by) > 1e-4) moving = true }
      const seen = ease(clamp(k * 1.6)), pen = b.pen
      c.globalAlpha = 1

      // from above: a cross of the four plain hues, a ring at half strength
      const cross = ease(span(k, 0.1, 0.6))
      dashed(c, [[g.x - g.r * cross, g.y], [g.x + g.r * cross, g.y]], 1, { alpha: 0.3, pen })
      dashed(c, [[g.x, g.y - g.r * cross], [g.x, g.y + g.r * cross]], 1, { alpha: 0.3, pen })
      dashed(c, around(g.x, g.y, g.r / 2), cross, { alpha: 0.25, pen })
      ticks(c, Array.from({ length: 72 }, (_, i) => [i * 5, i % 6 ? 1 : 2]), (d) => { const s = Math.sin(d * Math.PI / 180), q = -Math.cos(d * Math.PI / 180); return [g.x + s * g.r, g.y + q * g.r, -s, -q] }, seen, { size: small ? 3 : 5, alpha: 0.5, pen })
      const word = ease(span(k, 0.4, 0.8)), far = g.r + (small ? 10 : 16)
      write(c, 'Yellow', g.x + far, g.y, { size, base: 'middle', alpha: 0.8 * word })
      write(c, 'Blue', g.x - far, g.y, { size, base: 'middle', align: 'right', alpha: 0.8 * word })
      write(c, 'Red', g.x, g.y - g.r - (small ? 8 : 16), { size, align: 'center', alpha: 0.8 * word })
      write(c, 'Green', g.x + (small ? 8 : 10), g.y + g.r + (small ? 16 : 20), { size, alpha: 0.8 * word })

      // from the side: the same width, and how light each color is
      const Y = (L) => g.top + (1 - L) * g.tall, left = g.x - g.r, right = g.x + g.r
      dashed(c, [[left, Y(0)], [mix(left, right, seen), Y(0)]], 1, { alpha: 0.45, pen })
      ticks(c, Array.from({ length: 11 }, (_, i) => [i / 10, i % 5 ? 1 : 2]), (L) => [left - 12, Y(L), -1, 0], seen, { size: small ? 3 : 5, alpha: 0.55, pen })
      write(c, 'Light', left - (small ? 24 : 32), Y(1), { size, base: 'middle', align: 'right', alpha: 0.8 * word })
      write(c, 'Dark', left - (small ? 24 : 32), Y(0), { size, base: 'middle', align: 'right', alpha: 0.8 * word })

      const X = (q) => g.x + (clamp(q.b / WIDEST, -1, 1)) * g.r
      const tie = ease(span(k, 0.35, 0.95)), pop = ease(span(k, 0.25, 0.7))
      for (const { now } of dots) dashed(c, [[X(now), g.y - (now.a / WIDEST) * g.r], [X(now), Y(now.L)]], tie, { alpha: 0.3 * clamp(now.s * 30), pen })
      // large ones first, so a small one is never hidden
      let biggest = null
      for (const { now, to } of [...dots].sort((p, q) => q.now.s - p.now.s)) {
        const r = Math.sqrt(Math.max(0, now.s)) * most * pop
        if (r < 0.3) continue
        biggest ||= { now, r }
        const ink = rgb(to.light.map(encode))
        for (const [x, y] of [[X(now), g.y - (now.a / WIDEST) * g.r], [X(now), Y(now.L)]]) {
          const lit = c.createRadialGradient(x, y, r * 0.6, x, y, r * 2.6)
          lit.addColorStop(0, rgb(to.light.map(encode), 0.4)); lit.addColorStop(1, rgb(to.light.map(encode), 0))
          c.fillStyle = lit
          c.beginPath(); c.arc(x, y, r * 2.6, 0, 7); c.fill()
          c.fillStyle = ink
          c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
          c.strokeStyle = 'rgb(255 255 255 / 0.35)'; c.lineWidth = 1; c.stroke()
        }
      }
      // how much of the film its largest color fills, measured across the dot
      if (biggest) {
        const { now, r } = biggest, x = X(now), y = Y(now.L), over = right + (small ? 16 : 34)
        dashed(c, [[x + r, y - r], [over, y - r]], span(k, 0.6, 1), { alpha: 0.35, pen })
        dashed(c, [[x + r, y + r], [over, y + r]], span(k, 0.6, 1), { alpha: 0.35, pen })
        dimension(c, [over, y - r], [over, y + r], span(k, 0.6, 1), { say: `${Math.round(now.s * 100)}%${small ? '' : ' of the film'}`, size, side: -(small ? 10 : 14), align: 'left', pen })
      }
      return moving || k < 1
    },
  }
}
