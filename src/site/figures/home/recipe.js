// The drawing over the picture in "The recipe": three lines of light that turn from one step's drawing into the next
// (steps.js, wheel.js), and a fine line from a place in the picture to its place in the drawing.
// Everything it draws was worked out by scripts/home-recipe.py from the real engine and the real pictures.
import { figure, clamp, mix, ease, rgb } from '../shared/fig'
import { spark, lit } from './glow'
import { room } from './room'
import { createWheel, hue } from './wheel'
import { FIRST, EACH, LAST, NAMES, POINTS, AMBER, SLATE, boxOf, inkOf, near, round, stand, words } from './steps'

const STRONG = [1, 1, 1, 0.16, 1, 0.62]                         // the lines of each step: round a circle of lights they are quiet
const END = (POINTS - 1) * 2

export function recipeFigure(canvas, data, { signal, calm, spot }) {
  const at = { p: -1 }
  const work = Array.from({ length: 3 }, () => new Float32Array(POINTS * 2))
  const shapes = NAMES.map((n) => data.draw[n].map((lines) => lines.map((l) => Float32Array.from(l.flat()))))
  const ring = createWheel(data.wheel)

  // the picture goes darker behind the color circle, as if the room's light were turned down there
  function shade(c, b, power) {
    const [x, y, r] = [b.x + b.w / 2, b.y + b.h / 2, b.h * 0.72]
    const dark = c.createRadialGradient(x, y, 0, x, y, r)
    for (const [s, a] of [[0, 0.90], [0.52, 0.86], [0.68, 0.60], [0.85, 0.20], [1, 0]]) dark.addColorStop(s, `rgb(5 6 9 / ${a})`)
    c.globalAlpha = power
    c.fillStyle = dark
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // what the lines were before the step stays as a thin trace
  function trace(c, lines, b, power) {
    c.strokeStyle = '#fff'
    c.lineWidth = 1
    c.globalAlpha = 0.26 * power
    for (const l of lines) {
      c.beginPath()
      for (let i = 0; i < END; i += 2) c.lineTo(b.x + l[i] * b.w, b.y + (1 - l[i + 1]) * b.h)
      c.stroke()
    }
  }
  // from the place in the picture to its place in the drawing: `reach`, how much of the way
  function tie(c, [sx, sy], [tx, ty], reach) {
    const bend = room.narrow ? [sx, mix(sy, ty, 0.6), tx, mix(sy, ty, 0.4)] : [mix(sx, tx, 0.55), sy, mix(sx, tx, 0.62), ty]
    const many = Math.round(40 * reach)
    c.beginPath()
    c.moveTo(sx, sy)
    for (let s = 1; s <= many; s++) {
      const m = s / 40
      const n = 1 - m
      c.lineTo(n ** 3 * sx + 3 * n * n * m * bend[0] + 3 * n * m * m * bend[2] + m ** 3 * tx, n ** 3 * sy + 3 * n * n * m * bend[1] + 3 * n * m * m * bend[3] + m ** 3 * ty)
    }
    c.lineWidth = 1.2
    c.strokeStyle = '#fff'
    c.stroke()
  }

  return Object.assign(figure(canvas, (c) => {
    const r = (at.p - FIRST) / EACH
    const gone = 1 - clamp((at.p - LAST) / 0.018 + 1.3)          // before the picture comes down over it
    if (r < -0.05 || gone <= 0) return false
    const k = clamp(Math.floor(r), 0, 5)
    const q = r - k                                             // how far through this step
    const here = clamp(q / 0.16)                                // the drawing has come
    const t = calm ? 1 : ease(clamp((q - 0.16) / 0.42))         // the step is being done
    const next = k < 5 ? ease(clamp((q - 0.84) / 0.16)) : 0     // on the way into the next drawing
    const birth = k === 0 ? ease(here) : 1
    const b0 = boxOf(k)
    const b1 = boxOf(Math.min(5, k + 1))
    const box = { x: mix(b0.x, b1.x, next), y: mix(b0.y, b1.y, next), w: mix(b0.w, b1.w, next), h: mix(b0.h, b1.h, next) }
    const [from, to] = shapes[k]
    const after = shapes[Math.min(5, k + 1)][0]
    c.lineCap = c.lineJoin = 'round'

    const circle = (round(k) ? (1 - next) * gone : 0) + (k < 5 && round(k + 1) ? next : 0)
    if (circle > 0 && !room.narrow) shade(c, round(k) ? b0 : b1, circle)
    if (k < 5) trace(c, k < 2 ? from : [from[0]], b0, Math.min(clamp(t * 3), 1 - next))

    // the three lines, on their way from this drawing into the next
    const many = Math.max(2, Math.ceil(POINTS * birth)) * 2
    const paths = work.map((w, n) => {
      const path = new Path2D()
      for (let i = 0; i <= END; i += 2) {
        for (const j of [i, i + 1]) w[j] = mix(mix(from[n][j], to[n][j], t), after[n][j], next)
        if (i < many) path.lineTo(box.x + w[i] * box.w, box.y + (1 - w[i + 1]) * box.h)
      }
      return path
    })
    const mine = inkOf(k, c, box, data)
    const theirs = next > 0 ? inkOf(k + 1, c, box, data) : null
    paths.forEach((path, n) => {
      if (next < 1) lit(c, path, mine[n], 1.8, (1 - next) * STRONG[k] * gone)
      if (theirs) lit(c, path, theirs[n], 1.8, next * STRONG[k + 1])
    })
    if (k === 3) ring(c, b0, t, clamp(q / 0.18), 1 - clamp((q - 0.82) / 0.10), 1)
    if (k === 5) ring(c, b0, 0, clamp(q / 0.18), gone * 0.75, 0)

    const reach = (calm ? 1 : ease(clamp((q - 0.10) / 0.24))) * (k === 5 ? 1 : 1 - ease(clamp((q - 0.78) / 0.10)))
    if (reach > 0) data.places[k].forEach((o, i) => {
      // split tone: the shadow goes to one end of the line, the light to the other
      const [a, z] = [[from, o.from], [to, o.to]].map(([lines, color]) => (k === 5 ? [lines[0][i * END], lines[0][i * END + 1]] : stand(k, color, lines, data.stops)))
      let x = mix(a[0], z[0], t)
      let y = mix(a[1], z[1], t)
      // on a line of light the point runs along it until it is at its place
      if (!round(k)) {
        x = mix(k === 4 ? 0 : 0.02, x, ease(clamp((q - 0.12) / 0.26)))
        y = near(work[1], x)
      }
      const start = spot(o.u, o.v)
      const end = [b0.x + x * b0.w, b0.y + (1 - y) * b0.h]
      c.globalAlpha = 0.72 * gone
      tie(c, start, end, reach)
      c.globalAlpha = gone
      spark(c, ...start, 3.5, '#fff', 1.2)
      if (k === 5) {
        c.globalAlpha = gone * t
        spark(c, ...end, 13 * clamp(b0.h / 540, 0.62, 1), i ? hue(data.two[1], ...AMBER) : hue(data.two[0], ...SLATE), 2)
        return
      }
      c.globalAlpha = clamp((q - 0.24) / 0.10) * reach
      spark(c, ...end, 7, '#fff', 1.3)
      c.fillStyle = rgb([0, 1, 2].map((n) => mix(o.from[n], o.to[n], t)))
      c.beginPath(); c.arc(...end, 5, 0, 7); c.fill()
    })

    c.globalAlpha = clamp((q - 0.14) / 0.12) * (k === 5 ? gone : 1 - clamp((q - 0.80) / 0.06))
    words(c, k, b0, data.two)
    c.globalAlpha = 1
    return false
  }, { signal, calm, arrive: 0.1 }), { read: (p) => (at.p = p) })
}
