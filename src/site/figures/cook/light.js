// "It fits itself to the shot": one frame at three exposures, through a fixed table and through the recipe, and under each
// row a line of light: how bright the picture comes out at every half stop between. Numbers: scripts/cook-light.py.
import { figure, line, write, clamp, span } from '../shared/fig'
import { lamp, thread } from './soft'

const TOP = 0.46                                                    // the brightness that reaches the top of a row
export function lightRow(canvas, stops, values, color, options) {
  figure(canvas, (c, f) => {
    const third = f.w / 3
    const X = (ev) => third * (ev / 2.5 + 1.25)
    const size = f.w < 600 ? 15 : 18
    const Y = (v) => f.h - 9 - (v / TOP) * (f.h - 21 - size)
    const at = (ev) => { const i = clamp((ev - stops[0]) * 2, 0, stops.length - 1); const k = Math.min(stops.length - 2, Math.floor(i)); return values[k] + (values[k + 1] - values[k]) * (i - k) }
    const end = -3 + 6 * f.seen
    const path = []
    for (let ev = -3; ev < end; ev += 0.05) path.push([X(ev), Y(at(ev))])
    path.push([X(end), Y(at(end))])
    if (path.length > 1) thread(c, line(path), color, 2.6)
    for (const ev of [-2.5, 0, 2.5]) {
      const k = span(end, ev, ev + 0.5)
      if (!k) continue
      lamp(c, X(ev), Y(at(ev)), 5.5 * k, color)
      write(c, `${Math.round(at(ev) * 100)}%`, X(ev), Y(at(ev)) - 13, { size, align: 'center', alpha: k, weight: 500 })
    }
    return f.seen < 1
  }, { ...options, arrive: 2.6 })
}
