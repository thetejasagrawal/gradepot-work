// Speed, to scale: one frame of a 120 frames a second video is 8.3 milliseconds, and it is drawn as a length. Every bar
// is a time measured on the graphics chip of one Apple M1 Pro, and grows at the pace it was measured at, 300 times slower.
import { clamp, ease, span, write } from '../shared/fig'
import { dimension, dashed, ticks } from './blueprint'
import { straight } from './board'

const FRAME = 1000 / 120
const RUNS = [
  { ms: 12.4, say: 'Just carrying a 4K picture in and out fourteen times', short: '4K picture in and out, 14 times', ink: ['#e8313f', '#ff7a4d'] },
  { ms: 6.661, say: 'A full film look, folded into one pass', short: 'A full film look in one pass', ink: ['#4a1fd1', '#b43cc8'] },
  { ms: 2.536, say: 'Silver Noir', short: 'Silver Noir', ink: ['#0d2d8f', '#1c7bea'] },
  { ms: 2.401, say: 'Editorial Clean', short: 'Editorial Clean', ink: ['#04614f', '#16a87c'] },
]
const phone = (w, [a, z]) => { const step = Math.min(w * 0.34, (z - a - 78) / 4); return { x: 20, end: w - 20, top: a + 58, step, tall: step * 0.50 } }
const places = ({ w, h, narrow, room }) => (narrow
  ? phone(w, room.speed)
  : { x: w * 0.055, end: w * 0.945, top: h * 0.475, step: h * 0.122, tall: h * 0.058 })

export const speedFigure = ({ calm }) => ({
  id: 'speed',
  pen: [[0.20, 0.03, -0.05], [0.20, 0.03, -0.05], 1.4, 0, 1],
  line(v) { const g = places(v), y = g.top - (v.narrow ? 24 : 40); return straight([g.x, y], [g.x + (FRAME / 12.4) * (g.end - g.x), y]) },
  draw(c, b, v) {
    const g = places(v), unit = (g.end - g.x) / 12.4, small = v.narrow, size = small ? 14 : 18, pen = b.pen
    const line = g.top - (small ? 24 : 40), foot = g.top + g.step * 3 + g.tall + (small ? 28 : 44), due = g.x + FRAME * unit
    const ms = calm ? 99 : Math.max(0, (b.t - 0.5) * 3.35)      // 300 times slower than it was
    c.globalAlpha = b.on
    RUNS.forEach((run, i) => {
      const y = g.top + i * g.step, long = Math.min(run.ms, ms) * unit
      const ink = c.createLinearGradient(g.x, 0, g.x + run.ms * unit, 0)
      ink.addColorStop(0, run.ink[0]); ink.addColorStop(1, run.ink[1])
      c.fillStyle = ink
      c.beginPath(); c.roundRect(g.x, y, Math.max(0.01, long), g.tall, 4); c.fill()
      const done = ease(span(ms, run.ms, run.ms + 1.4)), end = g.x + run.ms * unit
      const under = y + g.tall + (small ? 17 : 24)
      write(c, small ? run.short : run.say, g.x, under, { size, alpha: 0.85 * ease(span(b.t, 0.2 + i * 0.1, 0.8 + i * 0.1)), color: pen.ink })
      const inside = run.ms > 12 || (small && run.ms > 6)
      write(c, `${run.ms.toFixed(1)} ms`, end + (inside ? -14 : 12), y + g.tall / 2 + 1, { size: small ? 18 : 28, weight: 420, base: 'middle', align: inside ? 'right' : 'left', alpha: done, color: inside ? '#fff' : pen.ink })
    })
    // one frame, from the moment it starts to the moment the next one is due
    const k = ease(span(b.on, 0.4, 1))
    for (const x of [g.x, due]) dashed(c, [[x, line - 10], [x, x === due ? foot : g.top]], k, { alpha: x === due ? 0.95 : 0.4, wide: x === due ? 1.6 : 1, gap: [7, 5], pen })
    ticks(c, Array.from({ length: 13 }, (_, i) => [i, 1]), (n) => [g.x + n * unit, foot, 0, -1], k, { size: 8, alpha: 0.55, pen })
    dimension(c, [g.x, line], [due, line], k, { say: '', wide: 1.4, pen, end: 7 })
    write(c, small ? 'One frame, 8.3 ms' : 'One frame at 120 a second, 8.3 ms', (g.x + due) / 2, line - 14, { size: small ? 15 : 20, align: 'center', alpha: k, color: pen.ink })
    return ms < 14
  },
})
