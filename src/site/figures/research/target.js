// Learning a look, as a target. The middle is the look itself, the globe at its smallest. Each of twenty looks has a ray
// of its own, and its end stands as far from the middle as its colors were off, in Delta E 2000: worked out from one
// frame, from 15 scenes and from 35. The shared line runs through all twenty ends, and closes in as scenes are added.
import { clamp, mix, ease, span, fromOklab, rgb, write } from '../shared/fig'
import { around, dashed, dimension, trace, ticks } from './blueprint'
import { LINE } from './board'

const FAR = 24                                           // Delta E at the outer ring
const phone = (w, [a, z]) => { const r = Math.min(w * 0.43, (z - a - 50) / 2); return { x: w * 0.5, y: a + (z - a - 50) / 2, r } }
export const target = ({ w, h, narrow, room }) => (narrow ? phone(w, room.scenes) : { x: w * 0.70, y: h * 0.515, r: Math.min(h * 0.385, w * 0.25) })

export function targetFigure({ looks, medians }, { calm }) {
  const angle = (i) => (i / looks.length) * Math.PI * 2 + 0.16
  const ink = looks.map((_, i) => rgb(fromOklab(0.78, 0.15 * Math.cos(angle(i)), 0.15 * Math.sin(angle(i)))))
  // 0: one frame, 1: 15 scenes, 2: 35
  const along = (p) => ease(span(p, 0.22, 0.60)) + ease(span(p, 0.74, 0.92))
  const off = (look, s) => (s < 1 ? mix(look[0], look[1], s) : mix(look[1], look[2], s - 1))
  // a closed line from end to end
  const shape = (g, s) => Array.from({ length: LINE + 1 }, (_, k) => {
    const f = (k / LINE) * looks.length, i = Math.floor(f) % looks.length, m = f - Math.floor(f)
    const [p, q] = [i, i + 1].map((j) => { const r = (off(looks[j % looks.length], s) / FAR) * g.r; return [g.x + Math.sin(angle(j)) * r, g.y - Math.cos(angle(j)) * r] })
    return [mix(p[0], q[0], m), mix(p[1], q[1], m)]
  })
  return {
    id: 'scenes',
    pen: [[0.92, 0.02, 0.05], [0.90, -0.05, -0.03], 1.3, 0.6, 0.9],
    line: (v, b) => shape(target(v), along(b.p)),
    draw(c, b, v) {
      const g = target(v), s = along(b.p), small = v.narrow, size = small ? 13 : 16, pen = b.pen
      const t = calm ? 1 : clamp(b.t / 1.8), unit = g.r / FAR
      c.globalAlpha = b.on
      for (const e of [5, 10, 15, 20]) dashed(c, around(g.x, g.y, e * unit), ease(span(t, e * 0.015, 0.6 + e * 0.015)), { alpha: 0.22, pen })
      ticks(c, Array.from({ length: 25 }, (_, i) => [i, i % 5 ? 1 : 2]), (e) => [g.x + e * unit, g.y, 0, 1], t, { size: small ? 3 : 4, alpha: 0.5, pen })
      // where each look stood after one frame stays behind as a faint line
      if (s > 0.02) { const first = shape(g, 0); trace(c, first, 1, { alpha: 0.30 * clamp(s * 2) * b.on, power: 0, wide: 1, pen: { ink: '#fff', glow: false } }) }
      looks.forEach((look, i) => {
        const a = angle(i), [dx, dy] = [Math.sin(a), -Math.cos(a)], k = ease(span(t, i * 0.02, 0.5 + i * 0.02))
        const r0 = look[0] * unit, r = off(look, s) * unit
        const p = (q) => [g.x + dx * q, g.y + dy * q]
        dashed(c, [p(g.r * 0.05), p(g.r * 1.04)], k, { alpha: 0.13, pen })
        // how far off it is, in light, and behind it how far off it was
        if (r0 > r + 1) trace(c, [p(r0), p(r)], 1, { color: ink[i], power: 0, alpha: 0.34, wide: 1, pen: b.pen })
        trace(c, [p(g.r * 0.05), p(Math.max(g.r * 0.05, r))], k, { color: ink[i], wide: small ? 1.6 : 2.2, power: 1, alpha: b.on, pen })
        const [x, y] = p(r), dot = small ? 2.6 : 3.8
        c.fillStyle = ink[i]
        c.beginPath(); c.arc(x, y, dot * k, 0, 7); c.fill()
      })
      // the middle one of the twenty, measured from the center
      const middle = s < 1 ? mix(medians[0], medians[1], s) : mix(medians[1], medians[2], s - 1)
      const y = g.y + g.r + (small ? 20 : 34), x1 = g.x + middle * unit
      dashed(c, [[g.x, g.y], [g.x, y + 6]], t, { alpha: 0.4, pen })
      dashed(c, [[x1, g.y], [x1, y + 6]], t, { alpha: 0.4, pen })
      dimension(c, [g.x, y], [x1, y], ease(span(t, 0.4, 1)), { pen, end: 5 })
      // said only where it was measured, and not on the way from one to the next
      const at = Math.round(s), still = ease(1 - clamp(Math.abs(s - at) * 6))
      if (still > 0.01) write(c, `${['One frame', '15 scenes', '35 scenes'][at]}, ${medians[at].toFixed(1)} off`, g.x, y + (small ? 21 : 28), { size: small ? 15 : 18, alpha: still * ease(span(t, 0.5, 1)) })
      return t < 1
    },
  }
}
