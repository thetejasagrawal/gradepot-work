// Skin, on ten plumb lines. Each hangs straight down at the hue its tone began with, and swings by exactly the angle
// Sodium Dusk turned it, to the red side or the yellow (scripts/learn-skin.py). The faint fan is our limit, 8 degrees each
// way, at its true angle. A hand that passes sets them swinging, and they come back to what was measured.
import { clamp, ease, span, rgb, write } from '../shared/fig'
import { around, dashed, trace } from './blueprint'
import { orb } from '../shared/light'
import { straight } from './board'

const D = Math.PI / 180, LIMIT = 8
const MONK = ['f6ede4', 'f3e7db', 'f7ead0', 'eadaba', 'd7bd96', 'a07e56', '825c43', '604134', '3a312a', '292420'].map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255))
// on a phone they hang in two rows of five
const phone = (w, [a, z]) => { const row = Math.min(w * 0.72, (z - a - 8) / 2), r = Math.min(w * 0.034, row * 0.09); return { x: 14, w: w - 28, per: 5, rail: a + 8, drop: row - r * 1.5 - 42, row, r } }
const places = ({ w, h, narrow, room }) => (narrow ? phone(w, room.skin) : { x: w * 0.045, w: w * 0.91, per: 10, rail: h * 0.375, drop: h * 0.42, row: 0 })

export function skinFigure(turned, { calm }) {
  const swing = turned.map(() => ({ a: 0, by: 0 }))
  return {
    id: 'skin',
    pen: [[0.90, 0.02, 0.06], [0.84, 0.06, 0.10], 1.8, 0.9, 1],
    line: (v) => { const g = places(v); return straight([v.narrow ? 14 : v.w * 0.028, g.rail], [v.narrow ? v.w - 14 : v.w * 0.972, g.rail]) },
    draw(c, b, v) {
      const g = places(v), small = v.narrow, pen = b.pen, step = g.w / g.per
      const r = g.r || Math.min(step * 0.17, v.h * 0.030)
      let busy = false
      if (small) trace(c, straight([14, g.rail + g.row], [v.w - 14, g.rail + g.row]), b.on, { color: '#ffd9ad', wide: 1.4, power: 0.6, alpha: b.on, pen })
      turned.forEach((deg, i) => {
        const row = Math.floor(i / g.per), x = g.x + step * ((i % g.per) + 0.5), y = g.rail + row * g.row
        const k = ease(clamp(b.on * 1.8 - (i / turned.length) * 0.8)), s = swing[i], tone = MONK[i]
        const aim = b.on > 0.5 ? deg : 0
        if (calm) s.a = deg
        else for (let n = 0; n < 2; n++) {                // a pendulum, in two small steps a frame
          s.by += ((aim - s.a) * 26 - s.by * 1.9) * b.dt * 0.5
          s.a += s.by * b.dt * 0.5
        }
        if (Math.abs(aim - s.a) + Math.abs(s.by) > 0.02) busy = true
        const at = (a, long = g.drop) => [x + Math.sin(a * D) * long, y + Math.cos(a * D) * long]
        const [bx, by] = at(s.a, g.drop * k)
        // a hand going past pushes it along
        if (b.hand.moved && !calm && Math.abs(b.hand.x - bx) < r * 1.6 + Math.abs(b.hand.vx) && b.hand.y > y && b.hand.y < by + r * 2) { s.by += clamp(b.hand.vx * 1.4, -46, 46); busy = true }
        // where it began, and how far it may go
        c.globalAlpha = 1
        for (const side of [-LIMIT, LIMIT]) dashed(c, [[x, y], at(side, g.drop + r * 1.5)], k, { alpha: 0.26 * b.on, color: '#ffd9ad', pen })
        dashed(c, [[x, y], at(0, g.drop + r * 1.5)], k, { alpha: 0.5 * b.on, pen })
        trace(c, around(x, y, g.drop + r * 1.5, Math.PI - LIMIT * D, Math.PI + LIMIT * D, 12), k, { color: '#ffd9ad', wide: 1.2, power: 0.6, alpha: 0.8 * b.on, pen })
        const lift = tone.map((q) => q * 0.72 + 0.28)
        trace(c, [[x, y], [bx, by]], 1, { color: rgb(lift), wide: 1.5, power: 0.8, alpha: k * b.on, pen })
        // the tone itself, a ball lit from above
        orb(c, bx, by, r * 0.7, rgb(lift), 0.55 * k * b.on)
        const ball = c.createRadialGradient(bx - r * 0.2, by - r * 0.6, r * 0.1, bx, by, r * 1.05)
        ball.addColorStop(0, rgb(tone.map((q) => q * 0.9 + 0.1))); ball.addColorStop(0.6, rgb(tone)); ball.addColorStop(1, rgb(tone.map((q) => q * 0.5)))
        c.globalAlpha = k * b.on
        c.fillStyle = ball
        c.beginPath(); c.arc(bx, by, r, 0, 7); c.fill()
        c.strokeStyle = 'rgb(255 226 184 / 0.5)'; c.lineWidth = 1; c.stroke()
        write(c, `${Math.abs(deg).toFixed(1)}\u00b0`, x, y + g.drop + r * 1.5 + (small ? 18 : 32), { size: small ? 16 : 21, weight: 440, align: 'center', alpha: ease(span(b.on, 0.6, 1)) })
      })
      return busy && b.on > 0.02
    },
  }
}
