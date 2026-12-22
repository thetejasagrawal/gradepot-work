// A look taken apart. Eleven sheets hang on one axis: a chart of colors as it was shot, and after each of Sodium Dusk's
// ten steps, exactly as the engine gave them back (scripts/learn-layers.py). The gap in front of a sheet is how far its
// step moved the colors. One sheet at a time comes forward and changes, patch by patch, as its step is told.
import { clamp, mix, ease, span, write, rgb } from '../shared/fig'
import { dimension, dashed, sheet, on, between } from './blueprint'
import { straight } from './board'

export const FIRST = 0.13, EACH = 0.069                  // when the first step is told, and how long each one lasts
const FOLD = [0, 2, 3, 4, 5, 6]                          // the steps that look at one color at a time: they fold into a table
// rays that run through all the sheets, as places on the chart: lamps, colors, skin, grays
const RAYS = [[-0.95, -0.83], [-0.15, -0.83], [0.85, -0.83], [-0.75, -0.42], [-0.35, 0.08], [0.05, -0.25], [0.35, 0.25], [0.65, -0.08], [0.95, 0.08], [-0.85, 0.67], [-0.05, 0.67], [0.45, 0.67], [0.75, 0.92]]

// Where everything hangs. o: the first sheet, a: the whole length of the axis, u and v: a sheet's half width and half height
const lying = (w, [a, z], x, wide, tip) => {               // a stack of trays that fills the room from a to z
  const u = [w * wide, (z - a) * tip], v = [-w * wide * 0.27, (z - a) * tip * 1.4], half = u[1] + v[1]
  return { o: [w * x, a + half + 6], a: [0, z - a - half * 2 - 12], u, v }
}
function places({ w, h, narrow, room }) {
  if (narrow) return {
    whole: lying(w, room.apart, 0.385, 0.28, 0.072),
    strip: lying(w, room.step, 0.5, 0.31, 0.085),
    big: { at: [w * 0.5, 80 + w * 0.267], u: [w * 0.445, 0], v: [0, w * 0.267] },     // the words lie under it (research.css)
  }
  const half = Math.min(w * 0.235, h * 0.42)
  return {
    whole: { o: [w * 0.10, h * 0.71], a: [w * 0.80, -h * 0.07], u: [w * 0.048, h * 0.055], v: [0, h * 0.165] },
    strip: { o: [w * 0.08, h * 0.835], a: [w * 0.84, -h * 0.03], u: [w * 0.026, h * 0.030], v: [0, h * 0.088] },
    big: { at: [w * 0.955 - half, h * 0.115 + half * 0.6], u: [half, 0], v: [0, half * 0.6] },
  }
}

export function layersFigure({ calm, load }) {
  let picture = null, box = [800, 480], colors = null, data = null
  const start = []                                       // how far along the axis each sheet hangs, 0 to 1
  load.then(([img, d]) => {
    picture = img; data = d
    box = [img.width, img.height / 11]
    let run = 0
    const total = d.moves.reduce((a, b) => a + b)
    start.push(0)
    for (const m of d.moves) start.push((run += m) / total)
    // the color of each ray at each sheet, read off the charts
    const small = document.createElement('canvas')
    small.width = 40; small.height = 24 * 11
    const s = small.getContext('2d', { willReadFrequently: true })
    s.drawImage(img, 0, 0, 40, 24 * 11)
    colors = d.moves.concat(0).map((_, i) => RAYS.map(([x, y]) => {
      const [r, g, b] = s.getImageData(Math.min(39, Math.floor((x + 1) * 20)), i * 24 + Math.min(23, Math.floor((y + 1) * 12)), 1, 1).data
      return rgb([r / 255, g / 255, b / 255])
    }))
  })
  const part = (i) => [0, i * box[1], box[0], box[1]]

  // how things stand at p: how far it is pulled apart, how far the sheets have stepped back, how far it has folded again
  const stand = (p, come) => ({ apart: ease(span(come, 0.3, 1)), told: ease(span(p, FIRST - 0.05, FIRST)) * (1 - ease(span(p, FIRST + EACH * 10, FIRST + EACH * 10 + 0.05))), fold: ease(span(p, FIRST + EACH * 10 + 0.045, 0.97)) })
  function hang(v, b) {
    const all = places(v), { apart, told, fold } = stand(b.p, b.come)
    const o = between(all.whole.o, all.strip.o, told), a = between(all.whole.a, all.strip.a, told)
    const u = between(all.whole.u, all.strip.u, told), w = between(all.whole.v, all.strip.v, told)
    const at = (s) => [o[0] + a[0] * s, o[1] + a[1] * s]
    // folded, six of them are one sheet in the middle, and the four that need the whole picture stand on either side
    const folded = (i) => (i === 0 ? 0.02 : i === 2 ? 0.20 : i === 8 ? 0.72 : i === 9 ? 0.85 : i === 10 ? 0.98 : 0.46)
    const spot = (i) => at(mix(mix(0.5, start[i] ?? 0.5, apart), folded(i), fold))
    return { all, u, v: w, at, spot, apart, told, fold }
  }

  return {
    id: 'apart',
    pen: [[1, 0, 0], [0.86, 0.03, 0.10], 1.6, 0.9, 1],
    line(v, b) {
      const { at } = hang(v, b)
      return straight(at(v.narrow ? -0.10 : -0.16), at(v.narrow ? 1.12 : 1.16))
    },
    draw(c, b, v) {
      if (!picture) return false
      const g = hang(v, b), { all, told, fold, spot } = g
      const f = (b.p - FIRST) / EACH, now = clamp(Math.floor(f), 0, 9)
      const small = v.narrow, size = small ? 14 : 16
      const upright = !small                             // sheets stand on the desk and lie flat on a phone
      c.globalAlpha = b.on
      // from the far sheet to the near one
      const order = Array.from({ length: 11 }, (_, i) => (upright ? i : 10 - i))
      for (const i of order) {
        const here = spot(i), k = b.on * (1 - 0.62 * told * (i === now + 1 || i === now ? 0 : 1))
        const before = upright ? i - 1 : i               // the stretch of the rays just behind this sheet
        if (before >= 0 && before < 10) rays(c, g, before, before + 1, b.on * (1 - 0.35 * told))
        c.globalAlpha = 1
        sheet(c, picture, part(i), here, g.u, g.v, k)
      }
      // the gaps, to scale
      if (told < 0.99 && fold < 0.5) gaps(c, b, g, small, size, (1 - told) * (1 - fold * 2) * b.on)
      if (told > 0.01) small ? above(c, b, f, now, all.big) : forward(c, b, g, f, now, all.big)
      if (fold > 0.4) {
        const say = ease(span(fold, 0.6, 1)) * b.on
        const name = (i, text, down = 0) => {
          const [x, y] = spot(i)
          if (small) write(c, text, x + g.u[0] - g.v[0] + 8, y + g.u[1] + 5 + down, { size, alpha: 0.9 * say })
          else write(c, text, x, y + g.v[1] + Math.abs(g.u[1]) + 38, { size, align: 'center', alpha: 0.9 * say })
        }
        for (const [i, text] of [[2, 'Halation'], [8, 'Skin'], [9, 'Background'], [10, 'Grain']]) name(i, text)
        if (small) { name(4, 'Six steps,', -9); name(4, 'one table', 9) } else name(4, 'Six steps, one table')
      }
      return !calm && b.t > 0 && b.t < 2.4                  // until the last gap has been measured
    },
  }

  function rays(c, g, i, j, alpha) {
    const a = g.spot(i), z = g.spot(j)
    if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 5) return
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.lineWidth = 1.3
    RAYS.forEach(([x, y], n) => {
      const [p, q] = [on(a, g.u, g.v, x, y), on(z, g.u, g.v, x, y)]
      c.strokeStyle = colors[j][n]
      c.globalAlpha = 0.75 * alpha
      c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke()
    })
    c.restore()
  }

  function gaps(c, b, g, small, size, alpha) {
    data.moves.forEach((m, i) => {
      if (m < (small ? 1.7 : 1.4)) return
      const t = calm ? 1 : span(b.t, 0.6 + i * 0.07, 1.4 + i * 0.07)
      const [a, z] = [g.spot(i), g.spot(i + 1)]
      if (small) {
        const x = a[0] + g.u[0] - g.v[0] + 8
        dimension(c, [x, a[1] + g.u[1]], [x, z[1] + g.u[1]], t, { say: m.toFixed(1), size, side: -11, align: 'left', alpha: alpha * 0.9, pen: b.pen })
      } else {
        const low = g.v[1] + g.u[1] + 30
        dimension(c, [a[0] + g.u[0], a[1] + low], [z[0] + g.u[0], z[1] + low], t, { say: m.toFixed(1), size, side: 20, alpha: alpha * 0.9, pen: b.pen })
      }
    })
  }

  // the step being told: its sheet comes out of the row, tied to its place by its corners, and its colors change
  function forward(c, b, g, f, now, big) {
    for (const i of [now, now - 1]) {
      const q = i < 0 ? 0 : ease(span(f - i, i === 0 ? -0.35 : 0, 0.20)) * (1 - ease(span(f - i, i === 9 ? 1.25 : 0.94, i === 9 ? 1.7 : 1.12))) * g.told
      if (q <= 0.004) continue
      const home = g.spot(i + 1)
      const at = between(home, big.at, q), u = between(g.u, big.u, q), v = between(g.v, big.v, q)
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) dashed(c, [on(home, g.u, g.v, x, y), on(at, u, v, x, y)], 1, { alpha: 0.28 * q * b.on, pen: b.pen })
      changing(c, f, i, at, u, v, b.on)
      c.globalAlpha = b.on
      // how far apart the two are, on the row below
      const m = data.moves[i], [a, z] = [g.spot(i), home], low = g.v[1] + g.u[1] + 20
      dimension(c, [a[0] + g.u[0], a[1] + low], [z[0] + g.u[0], z[1] + low], q, { say: m.toFixed(1), size: 16, side: 18, alpha: q * b.on, pen: b.pen, end: m < 0.5 ? 3 : 5 })
    }
  }
  // on a phone the words lie between the row and that place, so one sheet stays up there, and changes step after step
  function above(c, b, f, now, big) {
    const last = FIRST + EACH * 10, q = ease(span(b.p, FIRST - 0.012, FIRST + 0.006)) * (1 - ease(span(b.p, last + 0.005, last + 0.035)))
    if (q > 0.004) changing(c, f, now, [big.at[0], big.at[1] + 20 * (1 - q)], big.u, big.v, q * b.on)
  }
  function changing(c, f, i, at, u, v, alpha) {
    const change = clamp(span(f - i, 0.24, 0.62))
    c.globalAlpha = 1
    sheet(c, picture, part(change >= 1 ? i + 1 : i), at, u, v, alpha)
    c.globalAlpha = alpha
    if (change > 0 && change < 1) patches(c, i + 1, at, u, v, change)
  }
  // the chart changes patch by patch, from one corner to the other
  function patches(c, i, at, u, v, t) {
    const [w, h] = [box[0] / data.wide, box[1] / data.tall]
    c.save()
    c.transform((u[0] * 2) / box[0], (u[1] * 2) / box[0], (v[0] * 2) / box[1], (v[1] * 2) / box[1], at[0] - u[0] - v[0], at[1] - u[1] - v[1])
    const strength = c.globalAlpha
    for (let y = 0; y < data.tall; y++) for (let x = 0; x < data.wide; x++) {
      const k = clamp(t * 2.2 - (x / data.wide) * 0.8 - (y / data.tall) * 0.4)
      if (!k) continue
      c.globalAlpha = strength * k
      c.drawImage(picture, x * w, (i * data.tall + y) * h, w, h, x * w, y * h, w, h)
    }
    c.restore()
  }
}
