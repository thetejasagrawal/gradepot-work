// Twenty hard pictures, pinned along one level line: above it the .cook looked better, below it the .cube, and on it the
// two were too close to call. First by one person's eye, then by our own measure, which was asked for 17.
import { clamp, mix, ease, span, write, rgb, fromOklab } from '../shared/fig'
import { dimension, dashed, trace } from './blueprint'
import { orb } from '../shared/light'
import { straight } from './board'

const EYE = [14, 5, 1], RULE = [15, 3, 2], ASKED = 17
const side = (tally, i) => (i < tally[0] ? 1 : i < tally[0] + tally[1] ? 0 : -1)
const phone = (w, [a, z]) => { const up = Math.min(w * 0.42, (z - a - 104) / 2); return { x: 20, w: w - 40, y: (a + z) / 2 - 8, up, r: 5.5 } }
const places = ({ w, h, narrow, room }) => (narrow ? phone(w, room.blind) : { x: w * 0.055, w: w * 0.89, y: h * 0.645, up: h * 0.205, r: 11 })

export function blindFigure({ calm }) {
  let second = 0
  return {
    id: 'blind',
    pen: [[0.95, 0.02, 0.05], [0.72, 0.0, -0.13], 1.8, 0.9, 1],
    line: (v) => { const g = places(v); return straight([g.x, g.y], [g.x + g.w, g.y]) },
    draw(c, b, v) {
      const to = b.p > 0.5 ? 1 : 0, g = places(v), small = v.narrow, size = small ? 14 : 18, pen = b.pen
      second = calm ? to : second + (to - second) * (1 - Math.exp(-b.dt * 5))
      if (Math.abs(to - second) < 0.002) second = to
      const step = g.w / 20, X = (i) => g.x + step * (i + 0.5)
      for (let i = 0; i < 20; i++) {
        const t = ease(clamp(b.on * 1.9 - (i / 20) * 0.9)), m = mix(side(EYE, i), side(RULE, i), ease(second))
        const y = g.y - m * g.up * t, warm = clamp(m), cool = clamp(-m), level = 1 - Math.abs(m)
        const ink = rgb(fromOklab(0.80 - 0.12 * cool - 0.06 * level, (0.055 + i * 0.004) * warm - 0.02 * cool + 0.01 * level, (0.12 - i * 0.004) * warm - 0.17 * cool - 0.03 * level))
        trace(c, [[X(i), g.y], [X(i), y]], 1, { color: ink, wide: small ? 1.4 : 2, power: 1, alpha: b.on, pen })
        orb(c, X(i), y, g.r * mix(1, 0.72, level), ink, b.on * mix(0.9, 0.45, level))
      }
      // the tally, measured off along the line
      const words = [[EYE, 1 - ease(clamp(second * 2))], [RULE, ease(clamp(second * 2 - 1))]]
      const foot = g.y + (small ? 40 : 58)
      for (const [tally, show] of words) {
        if (show <= 0.01) continue
        let from = 0
        tally.forEach((n, k) => {
          const [a, z] = [g.x + step * from + step * 0.14, g.x + step * (from + n) - step * 0.14], t = ease(span(b.on, 0.5, 1)) * show
          const y = k === 2 ? g.y + g.up + (small ? 26 : 40) : foot
          dimension(c, [a, y], [z, y], t, { pen, end: small ? 4 : 6 })
          const say = k === 0 ? `${n} for the .cook` : k === 1 ? (small ? `${n} level` : tally === EYE ? '5 too close to call' : `${n} ties`) : `${n} for the .cube`
          write(c, say, k === 2 ? z : (a + z) / 2, y + (small ? 21 : 30), { size, align: k === 2 ? 'right' : 'center', alpha: t })
          from += n
        })
      }
      // what we had asked our own measure for
      const asked = ease(span(second, 0.55, 1)) * b.on
      if (asked > 0.01) {
        const x = g.x + step * ASKED, y = g.y - g.up - (small ? 20 : 36)
        dashed(c, [[x, g.y], [x, y]], asked, { alpha: 0.7, pen })
        dimension(c, [g.x + step * 0.14, y], [x, y], asked, { pen, end: small ? 4 : 6 })
        write(c, 'We had asked for 17', small ? x : x + 14, y - (small ? 10 : -1), { size, base: small ? 'alphabetic' : 'middle', align: small ? 'right' : 'left', alpha: asked })
      }
      return second !== to
    },
  }
}
