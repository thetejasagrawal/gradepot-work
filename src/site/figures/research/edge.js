// The edge of the hair, cut through and laid out: how bright the sky is at each pixel outward from the hair, read off
// the engine on a test shape. The shared line is that brightness. With a rough mask it stands up in a step beside the
// hair, which is the halo; with a mask that follows the hair it lies flat.
import { clamp, mix, ease, span, write, line as path } from '../shared/fig'
import { dashed, dimension, ticks, trace } from './blueprint'
import { headAt, rough } from './hair'
import { LINE } from './board'

const LOW = 0.45, HIGH = 0.84                            // the stretch of brightness that is shown
const places = ({ w, h, narrow, room }) => (narrow
  ? { x: 22, w: w - 44, y: room.hair[0] + 20, h: clamp(h * 0.93 - Math.min(h * 0.17, w * 0.30) - room.hair[0] - 56, 50, h * 0.22) }
  : { x: w * 0.52, w: w * 0.40, y: h * 0.17, h: h * 0.27 })

export function edgeFigure(edge, { calm }) {
  const n = edge.length
  let fine = 0, to = 0
  const value = (k, column) => { const i = Math.min(n - 2, Math.floor(k)), m = ease(k - i); return mix(edge[i][column], edge[i + 1][column], m) }
  const curve = (g, m) => Array.from({ length: LINE + 1 }, (_, i) => {
    const k = (i / LINE) * (n - 1), v = mix(value(k, 1), value(k, 2), m)
    return [g.x + (k / (n - 1)) * g.w, g.y + g.h * (1 - (v - LOW) / (HIGH - LOW))]
  })
  return {
    pick(v) { to = v },
    drawing: {
      id: 'hair',
      pen: [[0.98, 0.01, 0.05], [0.90, 0.04, 0.09], 2, 0.9, 1],
      line: (v) => curve(places(v), fine),
      draw(c, b, v) {
        fine = calm ? to : fine + (to - fine) * (1 - Math.exp(-b.dt * 4.5))
        if (Math.abs(to - fine) < 0.002) fine = to
        const g = places(v), head = headAt(v), small = v.narrow, size = small ? 14 : 16, pen = b.pen
        const Y = (q) => g.y + g.h * (1 - (q - LOW) / (HIGH - LOW)), t = ease(span(b.on, 0.35, 1))
        c.globalAlpha = b.on
        // the light under the curve
        const pts = curve(g, fine), fill = c.createLinearGradient(0, g.y, 0, g.y + g.h)
        fill.addColorStop(0, 'rgb(255 224 180 / 0.34)'); fill.addColorStop(1, 'rgb(255 224 180 / 0)')
        c.fillStyle = fill
        c.fill(path([...pts, [g.x + g.w, g.y + g.h], [g.x, g.y + g.h]], true))
        // where it is cut: a line out from the edge of the hair, and the same stretch drawn large above it
        const cut = head.y - head.r * 0.52, a = Math.atan2(cut - head.y, Math.sqrt(head.r ** 2 - (head.r * 0.52) ** 2))
        const x0 = head.x + Math.cos(a) * head.r * rough(a), x1 = x0 + head.step * (n - 1)
        trace(c, [[head.x - head.r * 0.2, cut], [Math.min(v.w - 8, x1 + 20), cut]], t, { wide: 1.4, power: 0.7, alpha: b.on, pen })
        const foot = g.y + g.h + (small ? 8 : 14)
        dashed(c, [[x0, cut], [g.x, foot]], t, { alpha: 0.6, pen })
        dashed(c, [[x1, cut], [g.x + g.w, foot]], t, { alpha: 0.6, pen })
        ticks(c, Array.from({ length: n }, (_, i) => [i, i % 5 ? 1 : 1.8]), (k) => [g.x + (k / (n - 1)) * g.w, foot, 0, -1], t, { size: 5, alpha: 0.7, pen })
        // the sky as it was shot, and as it should be once it has been darkened
        dashed(c, [[g.x, Y(edge[8][0])], [g.x + g.w, Y(edge[8][0])]], t, { alpha: 0.6, pen })
        write(c, 'The sky as it was shot', g.x + g.w, Y(edge[8][0]) - 9, { size, align: 'right', alpha: 0.9 * t })
        write(c, 'The sky, darkened', g.x + g.w, Y(edge[12][2]) + size + 8, { size, align: 'right', alpha: 0.9 * t })
        const left = clamp(1 - fine * 1.6) * t
        if (left > 0.01) {
          const x = g.x + (4.4 / (n - 1)) * g.w, over = x + (small ? 34 : 60)
          dashed(c, [[g.x + (4.6 / (n - 1)) * g.w, Y(edge[3][1])], [over + 6, Y(edge[3][1])]], 1, { alpha: 0.6 * left, pen })
          dimension(c, [over, Y(edge[3][1])], [over, Y(edge[8][2])], left, { say: 'The halo', size: size + 1, side: -12, align: 'left', alpha: left, pen })
        }
        return fine !== to
      },
    },
  }
}
