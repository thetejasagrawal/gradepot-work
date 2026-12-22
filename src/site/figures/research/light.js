// Bringing the light back: a protractor over the globe. It is marked in mireds, the unit of camera filters, for the two
// cases about the color of the light, and in stops for the two about how bright it is. Every test case is drawn at its
// measured place, with the way it was moved.
import { clamp, mix, ease, span, write } from '../shared/fig'
import { around, dimension, ticks, trace, dashed } from './blueprint'
import { orb } from '../shared/light'
import { LINE } from './board'

const HALF = 1.32                                        // the arc runs so far to either side, in radians
const phone = (w, [a, z]) => { const r = Math.min(w * 0.265, (z - a - 44) / 2.36); return { x: w * 0.5, y: (a + z + 40 + r * 0.36) / 2, r } }
export const lampAt = ({ w, h, narrow, room }) => (narrow ? phone(w, room.light) : { x: w * 0.735, y: h * 0.585, r: Math.min(h * 0.26, w * 0.17) })
const reach = (v) => { const g = lampAt(v); return { ...g, r: g.r * (v.narrow ? 1.22 : 1.24) } }

// before and after in the case's own unit; `full` is the end of the scale
export const CASES = [
  { full: 120, unit: 'mireds', pair: [-102.5, 102.5] },
  { full: 120, unit: 'mireds', before: 65.7, after: 6.4 },
  { full: 3, unit: 'stops', before: -1.85, after: -1.85 },
  { full: 3, unit: 'stops', before: -2.35, after: -0.45 },
]
const COOL = '#6f97ff', WARM = '#ffa24a', DIM = '#a9b3dc', LIT = '#fff1d2'

export function lightFigure({ calm }) {
  let which = 0, t = 1
  const it = () => CASES[which]
  return {
    pick(i) { if (i !== which) { which = i; t = calm ? 1 : 0 } },
    get along() { return t },
    drawing: {
      id: 'light',
      pen: [[0.72, -0.02, -0.14], [0.80, 0.07, 0.13], 1.8, 0.9, 1],
      line: (v) => { const g = reach(v); return around(g.x, g.y, g.r, -HALF, HALF, LINE) },
      draw(c, b, v) {
        const g = reach(v), small = v.narrow, size = small ? 14 : 17, pen = b.pen, now = it(), warm = now.unit === 'mireds'
        t = calm ? 1 : Math.min(1, t + b.dt / 2.4)
        const at = (q, r = g.r) => { const a = (q / now.full) * HALF; return [g.x + Math.sin(a) * r, g.y - Math.cos(a) * r] }
        const out = (q) => { const a = (q / now.full) * HALF; return [...at(q), Math.sin(a), -Math.cos(a)] }
        const arrive = ease(span(b.on, 0.4, 1)), swap = ease(clamp(t * 3))
        c.globalAlpha = b.on
        // the scale, marked every 10 mireds or third of a stop
        const marks = warm ? Array.from({ length: 25 }, (_, i) => [(i - 12) * 10, (i - 12) % 5 ? 1 : 2.2]) : Array.from({ length: 19 }, (_, i) => [(i - 9) / 3, (i - 9) % 3 ? 1 : 2.2])
        ticks(c, marks, out, arrive * swap, { size: small ? 5 : 8, alpha: 0.6, pen })
        dashed(c, [at(0, g.r * 0.0), at(0, g.r * 1.0)], arrive, { alpha: 0.22, pen })
        const color = (q) => (warm ? (q > 0 ? WARM : COOL) : q < -0.6 ? DIM : LIT)
        const label = (q, text, alpha, far = small ? 30 : 40) => {
          const [x, y] = at(q, g.r + far)
          const long = text.length * (size + 1) * 0.46, side = Math.abs(q / now.full) < 0.22 ? 'center' : q < 0 ? 'right' : 'left'
          const spot = side === 'center' ? clamp(x, long / 2 + 14, v.w - long / 2 - 14) : side === 'right' ? Math.max(x, long + 14) : Math.min(x, v.w - long - 14)
          write(c, text, spot, small && side !== 'center' ? y - 10 : y, { size: size + 1, align: side, base: 'middle', alpha: alpha * arrive })
        }
        for (const s of [-1, 1]) { const [x, y] = at(now.full * s); write(c, s < 0 ? (warm ? 'Cool' : 'Dark') : warm ? 'Warm' : 'Bright', x, y + (small ? 22 : 30), { size, align: 'center', alpha: 0.8 * arrive }) }

        const go = ease(span(t, 0.30, 0.85))
        const needle = (q, alpha) => trace(c, [at(q, g.r * 0.84), at(q, g.r * 1.09)], 1, { color: color(q), wide: 2, power: 1, alpha: alpha * b.on, pen })
        if (now.pair) {
          now.pair.forEach((q, i) => { needle(q, swap); orb(c, ...at(q), small ? 6 : 8, i ? WARM : COOL, swap * b.on); label(q, i ? 'Low sun' : 'Shade', swap) })
          // the distance between the two lights, along the arc
          const r = g.r * 1.32, y = at(0, r)[1]
          if (!small) dimension(c, [at(now.pair[0])[0], y - 16], [at(now.pair[1])[0], y - 16], swap, { say: '205 mireds apart', size: size + 1, pen, alpha: arrive })
          else write(c, '205 mireds apart', g.x, y - 4, { size: size + 1, align: 'center', alpha: arrive * swap })
        } else {
          const q = mix(now.before, now.after, go), moved = Math.abs(now.before - now.after) > 0.02
          needle(now.before, moved ? 0.5 : swap)
          if (moved) {
            const way = Array.from({ length: 33 }, (_, i) => at(mix(now.before, q, i / 32), g.r * 1.09))
            trace(c, way, 1, { color: color(now.before), wide: 2.4, power: 1, alpha: b.on, pen })
            label(now.before, warm ? '66 too warm' : small ? '2.35 under' : '2.35 stops under', mix(1, 0.6, go))
            label(now.after, warm ? '6 left' : '0.45 under', go)
          } else label(now.after, small ? 'Left alone' : 'Left where it was', swap, small ? 34 : 44)
          needle(q, 1)
          orb(c, ...at(q), small ? 7 : 9, color(q), swap * b.on)
        }
        return t < 1
      },
    },
  }
}
