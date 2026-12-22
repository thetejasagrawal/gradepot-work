// The globe as it is constructed: great circles for the hues, rings for how light a color is, an axis from black to
// white, and inside it the real solid of every color a screen can show, in OKLab. Drawn in light over the globe.
import { fromOklab, line, clamp, mix, ease, span, rgb, encode, toOklab, write } from '../shared/fig'
import { around, part, dashed, trace } from './blueprint'
import { LINE } from './board'

const D = Math.PI / 180
const HUES = Array.from({ length: 12 }, (_, i) => i * 30 * D)
const RINGS = [-54, -27, 0, 27, 54].map((v) => v * D)
const GRID = 11

// The solid of screen colors: every corner of a small grid over the six faces of the cube of screen colors, put where
// OKLab sees it. Black is the globe's foot and white its top.
const spot = (q) => { const [L, a, b] = toOklab(...q.map(encode)); return [a * 2, L * 2 - 1, -b * 2] }
const faces = [0, 1, 2].flatMap((axis) => [0, 1].map((side) => {
  const place = (u, v) => { const q = [0, 0, 0]; q[axis] = side; q[(axis + 1) % 3] = u; q[(axis + 2) % 3] = v; return q }
  const step = (i) => (i / GRID) ** 2.2                    // even steps to the eye
  const at = Array.from({ length: (GRID + 1) ** 2 }, (_, n) => spot(place(step(n % (GRID + 1)), step(Math.floor(n / (GRID + 1))))))
  const color = Array.from({ length: GRID ** 2 }, (_, n) => rgb(place(step(n % GRID + 0.5), step(Math.floor(n / GRID) + 0.5)).map(encode)))
  return { at, color, out: side ? 1 : -1 }
}))

// turns a point of the unit globe, and tips the top of it towards us
export const turned = (g, turn, tilt) => {
  const [cs, sn, ct, st] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)]
  return ([x, y, z]) => {
    const X = cs * x + sn * z, Z = -sn * x + cs * z
    return [g.x + X * g.r, g.y - (ct * y - st * Z) * g.r, st * y + ct * Z]
  }
}
const ball = (hue, up) => [Math.cos(hue) * Math.cos(up), Math.sin(up), -Math.sin(hue) * Math.cos(up)]

// t: how much of the construction is drawn. inside: how clearly the solid shows. unfilled: everything as broken lines
export function construct(c, g, { t, turn, tilt = 0.42, inside = 0, strength = 1, unfilled = false, words = 0, small = false, pen }) {
  const at = turned(g, turn, tilt)
  const thin = clamp(g.r / 420, 0.8, 1.3)
  // rings of one lightness
  RINGS.forEach((up, i) => {
    const pts = Array.from({ length: 73 }, (_, k) => at(ball(k * 5 * D - turn, up)))
    const k = ease(span(t, 0.30 + Math.abs(i - 2) * 0.08, 0.72 + Math.abs(i - 2) * 0.09))
    halves(pts).forEach(([front, run]) => (unfilled || !front ? dashed : trace)(c, run, k, { alpha: (front ? 0.34 : 0.13) * strength, wide: thin, power: 0, gap: [4, 7], pen }))
  })
  // circles of one hue, from black at the foot to white at the top
  HUES.forEach((hue, i) => {
    const pts = Array.from({ length: 41 }, (_, k) => at(ball(hue, (k * 4.5 - 90) * D)))
    const k = ease(span(t, 0.10 + (i % 6) * 0.07, 0.62 + (i % 6) * 0.07))
    const [a, b] = [pts[0], pts[40]]
    const ink = c.createLinearGradient(a[0], a[1], b[0], b[1])
    ink.addColorStop(0.04, rgb(fromOklab(0.30, 0.06 * Math.cos(hue), 0.06 * Math.sin(hue))))
    ink.addColorStop(0.5, rgb(fromOklab(0.74, 0.17 * Math.cos(hue), 0.17 * Math.sin(hue))))
    ink.addColorStop(0.97, '#fff')
    halves(pts).forEach(([front, run]) => (unfilled
      ? dashed(c, run, k, { alpha: (front ? 0.5 : 0.16) * strength, wide: thin, gap: [4, 7], pen })
      : front ? trace(c, run, k, { color: ink, wide: thin * 1.15, power: 0.9 * strength, alpha: strength, pen }) : dashed(c, run, k, { color: ink, alpha: 0.4 * strength, wide: thin, gap: [3, 6], pen })))
  })
  // the axis
  const k = ease(span(t, 0, 0.5)), [foot, top] = [at([0, -1.14, 0]), at([0, 1.14, 0])]
  dashed(c, [foot, top], k, { alpha: 0.55 * strength, wide: thin, gap: [10, 5, 2, 5], pen })
  if (words > 0.004) {
    const size = small ? 14 : 16
    write(c, 'White', top[0] + 12, top[1] + 4, { size, alpha: 0.85 * words })
    write(c, 'Black', foot[0] + 12, foot[1] + 4, { size, alpha: 0.85 * words })
  }
  if (inside > 0.004) solidOf(c, at, inside, thin)
}

// The solid itself, filling with color from its foot to its top. Its edges are drawn first, in light
function solidOf(c, at, show, thin) {
  const N = GRID + 1, edge = ease(clamp(show * 2)), fill = clamp(show * 1.7 - 0.7)
  c.save()
  c.lineJoin = 'round'
  for (const front of [false, true]) for (const face of faces) {
    const seen = face.at.map(at)
    const [a, b, d] = [seen[0], seen[N - 1], seen[N * GRID]]
    if (((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])) * face.out < 0 !== front) continue
    if (front && fill > 0) for (let n = 0; n < face.color.length; n++) {
      const i = (n % GRID) + Math.floor(n / GRID) * N
      const k = clamp(fill * 3.4 - (face.at[i][1] + 1) * 1.2)
      if (!k) continue
      c.globalAlpha = k
      c.fillStyle = c.strokeStyle = face.color[n]
      c.lineWidth = 0.8
      const path = line([seen[i], seen[i + 1], seen[i + 1 + N], seen[i + N]], true)
      c.fill(path); c.stroke(path)
    }
    const rim = []
    for (let i = 0; i < GRID; i++) rim.push(seen[i])
    for (let i = 0; i < GRID; i++) rim.push(seen[i * N + GRID])
    for (let i = GRID; i > 0; i--) rim.push(seen[GRID * N + i])
    for (let i = GRID; i > 0; i--) rim.push(seen[i * N])
    c.globalAlpha = edge * (front ? 0.85 : 0.4 * (1 - fill))
    c.strokeStyle = '#fff'
    c.lineWidth = thin * 0.9
    c.stroke(line(part([...rim, rim[0]], edge)))
  }
  c.restore()
}

// cuts a line on the globe where it goes round the back
function halves(pts) {
  const out = []
  let run = [pts[0]], front = pts[0][2] >= 0
  for (const p of pts.slice(1)) {
    if ((p[2] >= 0) !== front) { run.push(p); out.push([front, run]); front = !front; run = [] }
    run.push(p)
  }
  out.push([front, run])
  return out.filter(([, r]) => r.length > 1)
}

const rim = (g) => around(g.x, g.y, g.r, -Math.PI, Math.PI, LINE)

// The opening: the construction draws itself, the light comes in, and further down the globe stands whole with the solid in it
export const openingFigure = ({ globe, calm }) => ({
  id: 'top',
  pen: [[0.75, -0.06, -0.14], [0.96, -0.02, -0.02], 1.5, 0.9, 1],
  line: () => part(rim(globe), 1),
  draw(c, b, v) {
    const t = calm ? 1 : clamp(b.t / 2.6)
    const open = ease(span(b.p, 0.34, 0.60))
    construct(c, globe, {
      t, pen: b.pen, small: v.narrow, turn: b.t * 0.05 * (calm ? 0 : 1) + b.p * 1.1 + 0.2, tilt: mix(0.42, 0.30, open),
      inside: span(b.p, 0.56, 0.94) * b.on, words: open * b.on, strength: b.on * mix(0.85, 0.5, open),
    })
    return !calm
  },
})

// What is not done yet: the same globe, only planned
export const plannedFigure = ({ globe, calm }) => ({
  id: 'not',
  pen: [[0.9, 0, -0.02], [1, 0, 0], 1.4, 0.7, 1],
  line: () => rim(globe),
  draw(c, b) {
    construct(c, globe, { t: calm ? 1 : clamp(b.t / 2.6), pen: b.pen, turn: calm ? 0.4 : 0.4 + b.t * 0.03, tilt: 0.36, strength: b.on, unfilled: true })
    return !calm
  },
})
