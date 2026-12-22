// The clock in "Time": fine ticks round the light's own rim, one hand that never stops, and 122 films
// standing on it at their year, each drawn in its own main colors with the strongest at the tip
// (public/data/home-films.json).
import { figure, clamp, mix, ease, rgb, fromOklab } from '../shared/fig'
import { spark, lit } from './glow'
import { room } from './room'

const FROM = 1860
const ROUND = 170                       // years in one turn
const TODAY = 2026
const angle = (year) => ((year - FROM) / ROUND) * Math.PI * 2 - Math.PI / 2

// [how far through the section, the year]. Between two moments the hand hurries, near one it slows, and it never stops
const MOMENTS = [[0, 1860], [0.075, 1861], [0.235, 1907], [0.395, 1932], [0.70, 2000], [0.90, TODAY], [1, TODAY]]
const soft = (t) => 0.14 * t + 0.86 * (t * t * t * (t * (t * 6 - 15) + 10))
export function yearAt(p) {
  let i = 0
  while (i < MOMENTS.length - 2 && p >= MOMENTS[i + 1][0]) i++
  const [a, ya] = MOMENTS[i]
  const [z, yz] = MOMENTS[i + 1]
  return mix(ya, yz, soft(clamp((p - a) / (z - a))))
}

export function timeFigure(canvas, films, { signal, calm }) {
  const at = { p: -1, x: 0, y: 0, r: 0 }                  // where the light is, in pixels
  const long = () => (room.narrow ? [0.13, 0.33] : [0.17, 0.40])   // the shortest and the longest ray, in radii
  const count = {}
  for (const [y] of films) count[y] = (count[y] || 0) + 1
  const used = {}
  const strongest = Math.max(...films.map((f) => f[1]))
  // each film: its angle, its length (how strong its color is) and its colors, the grayest at the rim and the
  // strongest at the tip. A color that is dark in the film is shown under more light, or it could not be seen on black:
  // its hue and its purity stay. Grays are dimmer, so that the colors are what is seen
  const rays = films.map(([year, strength, colors]) => {
    const n = (used[year] = (used[year] || 0) + 1)
    const shown = colors.map(([share, L, a, b]) => {
      const lift = 0.40 + 0.60 * L
      const k = L > 0.02 ? Math.min(2.6, lift / L) : 1
      return { share, pure: Math.hypot(a, b) * k, color: rgb(fromOklab(lift, a * k * 1.15, b * k * 1.15)) }
    }).sort((x, y) => x.pure - y.pure)
    let along = 0
    const stops = shown.map(({ share, pure, color }) => [along, (along += share), color, 0.24 + 0.76 * clamp(pure / 0.09)])
    return { a: angle(year + (n - 0.5) / count[year]), year, strong: (strength / strongest) ** 0.5, stops, tip: shown.at(-1).color, room: (Math.PI * 2 / ROUND) * 1.3 / count[year] }
  })
  let ticks = null
  let crown = null
  let made = 0
  const INNER = 1.055
  const HALF = 1.62                                       // of the layer they are drawn on, in radii

  // A ray is a beam: thin at the rim, wider toward its tip, with a soft glow along its colors and a light at the end
  function ray(c, one, r, grow, power) {
    const cos = Math.cos(one.a)
    const sin = Math.sin(one.a)
    const reach = mix(...long(), one.strong) * r * grow
    const start = r * INNER
    const thick = Math.min(Math.max(2.2, r * 0.0155), Math.max(1.3, one.room * r * 1.05))   // a crowded year has less room for each
    const thin = Math.min(thick * 0.7, Math.max(1, r * 0.0048))
    const slice = (a, z, k) => {
      const [p, q] = [start + a * reach, start + z * reach + 0.4]
      const [u, v] = [mix(thin, thick, a) * k / 2, mix(thin, thick, z) * k / 2]
      c.beginPath()
      c.moveTo(cos * p - sin * u, sin * p + cos * u)
      c.lineTo(cos * q - sin * v, sin * q + cos * v)
      c.lineTo(cos * q + sin * v, sin * q - cos * v)
      c.lineTo(cos * p + sin * u, sin * p - cos * u)
      c.fill()
    }
    for (const [k, alpha] of [[5.4, 0.022], [4.6, 0.028], [3.9, 0.036], [3.2, 0.048], [2.6, 0.062], [2, 0.08], [1.5, 0.10], [1, 1]]) {
      c.globalCompositeOperation = k > 1 ? 'lighter' : 'source-over'
      for (const [a, z, color, strong] of one.stops) {
        c.globalAlpha = alpha * power * (k > 1 ? strong ** 3 : strong)           // only colors glow, grays do not
        c.fillStyle = color
        slice(a, z, k)
      }
    }
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = power
    spark(c, cos * (start + reach), sin * (start + reach), thick * 0.72, one.tip, 1.25)
  }
  // drawn once for a size: the ticks, and the films all fully grown
  function make(r) {
    made = r
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const layer = () => {
      const o = new OffscreenCanvas(Math.ceil(r * HALF * 2 * dpr), Math.ceil(r * HALF * 2 * dpr))
      const c = o.getContext('2d')
      c.scale(dpr, dpr)
      c.translate(r * HALF, r * HALF)
      return [o, c]
    }
    const [t, tc] = layer()
    tc.strokeStyle = '#fff'
    for (let y = FROM; y < FROM + ROUND; y++) {
      const ten = y % 10 === 0
      const a = angle(y)
      tc.globalAlpha = ten ? 0.62 : 0.24
      tc.lineWidth = ten ? 1.4 : 1
      tc.beginPath()
      tc.moveTo(Math.cos(a) * r * 0.965, Math.sin(a) * r * 0.965)
      tc.lineTo(Math.cos(a) * r * (ten ? 0.925 : 0.945), Math.sin(a) * r * (ten ? 0.925 : 0.945))
      tc.stroke()
    }
    ticks = t
    const [w, wc] = layer()
    for (const one of rays) ray(wc, one, r, 1, 1)
    crown = w
  }

  return Object.assign(figure(canvas, (c, f) => {
    if (at.p < -0.2 || at.p > 1.2 || !at.r) return false
    const show = ease(clamp(at.p / 0.05)) * (1 - ease(clamp((at.p - 0.975) / 0.03)))
    if (show <= 0) return false
    const r = at.r
    if (!made || Math.abs(made - r) > r * 0.02) make(r)
    const year = yearAt(at.p)
    const now = angle(year)
    c.save()
    c.translate(at.x, at.y)
    const lay = (o) => c.drawImage(o, -r * HALF, -r * HALF, r * HALF * 2, r * HALF * 2)
    c.globalAlpha = show
    // the ticks come up round the dial, from the top
    if (at.p < 0.06) {
      c.save()
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * 1.02, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * show); c.closePath(); c.clip()
      lay(ticks)
      c.restore()
    } else lay(ticks)

    // the films the hand has passed; the last few are still growing
    const tail = 0.075
    if (year > 1949) {
      c.save()
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * HALF, angle(1949), Math.max(angle(1949), now - tail)); c.closePath(); c.clip()
      lay(crown)
      c.restore()
      for (const one of rays) {
        const past = now - one.a
        if (past <= 0 || past > tail + 0.05) continue
        const g = clamp(past / tail)
        if (g >= 1) continue
        ray(c, one, r, 1 - (1 - g) ** 3, show * (0.5 + 0.5 * g))
      }
    }

    // the hand, and the light it leaves behind it on the rim
    const trail = c.createConicGradient(now - 1.1, 0, 0)
    trail.addColorStop(0, 'rgb(255 255 255 / 0)')
    trail.addColorStop(1.1 / (Math.PI * 2), 'rgb(255 255 255 / 0.85)')
    trail.addColorStop(1.1 / (Math.PI * 2) + 0.0005, 'rgb(255 255 255 / 0)')
    c.strokeStyle = trail
    c.lineWidth = 2
    c.beginPath(); c.arc(0, 0, r * 0.955, now - 1.1, now); c.stroke()
    const hand = new Path2D()
    hand.moveTo(Math.cos(now) * r * 0.80, Math.sin(now) * r * 0.80)
    hand.lineTo(Math.cos(now) * r * 1.02, Math.sin(now) * r * 1.02)
    c.lineCap = 'round'
    lit(c, hand, '#fff', 2, show)
    spark(c, Math.cos(now) * r * 0.80, Math.sin(now) * r * 0.80, 3, '#fff', 1.2)
    c.restore()
    return false
  }, { signal, calm, arrive: 0.1 }), {
    read(p, { x, y, r }) {
      Object.assign(at, { p, x, y, r })
      return p + x * 7 + y * 13 + r * 17
    },
  })
}
