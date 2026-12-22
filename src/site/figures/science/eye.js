// What the eye does with light: three kinds of cone, each answering to a range of wavelengths.
// Then the same rainbow bent round into the map of every color there is, and the edge that has no wavelength.
import { figure, glow, line, write, clamp, mix, ease, span } from '../shared/fig'
import { xyz, toScreen, waveColor, css, nameOf, at, orb } from '../shared/light'
import { pieces } from '../../later'

const FROM = 395
const TO = 700
const CONES = [['l', 'Long', '#ff6a4d'], ['m', 'Middle', '#4df0a0'], ['s', 'Short', '#6f7dff']]
const waves = Array.from({ length: 184 }, (_, i) => mix(FROM, TO, i / 183))
const spotAt = (w) => { const [x, y, z] = xyz(w); const s = x + y + z; return [x / s, y / s] }
// read from the tables once they are here
let spots = []
let inks = []
let RED = [0, 0]
let VIOLET = [0, 0]
// Every color, one brightness: the nearest a screen gets to it, made as bright as it can be
function shown(x, y) {
  const c = toScreen([x / y, 1, (1 - x - y) / y])
  const low = Math.min(...c, 0)
  const top = Math.max(...c) - low
  return c.map((v) => (v - low) / top)
}
// Red and violet light together, along the straight edge: k is how much of the way to violet
const purple = (k) => [mix(RED[0], VIOLET[0], k), mix(RED[1], VIOLET[1], k)]

// The map's own colors, once, on a small canvas: wide enough to stretch without showing it
async function mapOf(rest) {
  const W = 200, H = 220
  const c = new OffscreenCanvas(W, H)
  const g = c.getContext('2d')
  const img = g.createImageData(W, H)
  const enc = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = (i / W) * 0.8, y = 0.88 - (j / H) * 0.88
      const c3 = shown(x, Math.max(y, 0.004))
      const k = (j * W + i) * 4
      for (let q = 0; q < 3; q++) img.data[k + q] = enc(c3[q])
      img.data[k + 3] = 255
    }
    if (!(await rest())) return null
  }
  g.putImageData(img, 0, 0)
  return c
}

export function eyeFigure(canvas, table, { signal, calm, say, desk }) {
  spots = waves.map(spotAt)
  inks = waves.map((w) => css(waveColor(w, 0.55)))
  VIOLET = spots[0]
  RED = spots[spots.length - 1]
  let map = null
  mapOf(pieces(signal)).then((made) => { map = made; wake() })
  let bent = 0                 // how far the rainbow has been bent into the map
  let auto = 0.42              // where the light is when nobody moves it, 0 to 1
  let where = auto
  let told = ''
  const { wake, f } = figure(canvas, (c, f) => {
    const { w, h } = f
    const narrow = w / h < 0.95
    const edge = clamp(w * 0.028, 20, 44)
    // on a phone the curves and the map have the room their own words leave
    const [a0, z0] = narrow ? desk.room.cones : [0, 0], [a1, z1] = narrow ? desk.room.map : [0, 0]
    const base = narrow ? z0 - 60 : h * 0.875
    const tall = narrow ? Math.min(w * 0.9, base - a0 - 84) : h * 0.455
    const X = (nm) => mix(edge, w - edge, (nm - FROM) / (TO - FROM))
    const size = narrow ? Math.min(w * 1.12, (z1 - a1 - 24) / 0.85) : h * 0.86
    const ox = narrow ? w * 0.5 - size * 0.37 : w * 0.70 - size * 0.40
    const oy = narrow ? (a1 + z1) / 2 + size * 0.42 : h * 0.915
    const M = ([x, y]) => [ox + x * size, oy - y * size]
    const b = bent
    // the light moves on its own until a hand comes
    if (!calm) auto = (auto + f.dt * (b > 0.5 ? 0.055 : 0.045)) % 2
    let want
    if (b < 0.5) {
      want = auto > 1 ? 2 - auto : auto
      if (f.hand.on > 0.02) want = mix(want, clamp((f.hand.x - edge) / (w - edge * 2)), f.hand.on)
    } else {
      want = auto % 1
      if (f.hand.on > 0.5) {
        let best = 1e9
        for (let i = 0; i <= 200; i++) { const p = M(round(i / 200)); const d = Math.hypot(p[0] - f.hand.x, p[1] - f.hand.y); if (d < best) { best = d; want = i / 200 } }
      }
    }
    if (b > 0.5 && Math.abs(want - where) > 0.5) where += want > where ? 1 : -1       // the short way round
    where += (want - where) * Math.min(1, f.dt * 10)

    const flat = 1 - ease(span(b, 0, 0.22))
    const seen = f.seen, late = ease(span(f.seen, 0.7, 1))
    // ---- three curves, filled with their own light
    if (flat > 0.004) {
      c.globalAlpha = flat
      const now = mix(FROM, TO, clamp(where))
      for (const [key, , ink] of CONES) {
        const upTo = mix(FROM, TO, seen)
        const pts = waves.filter((nm) => nm <= upTo).map((nm) => [X(nm), base - at(table[key], nm) * tall])
        if (pts.length < 2) continue
        const fill = line([[pts[0][0], base], ...pts, [pts[pts.length - 1][0], base]], true)
        const g = c.createLinearGradient(0, base - tall, 0, base)
        g.addColorStop(0, ink)
        g.addColorStop(1, 'rgb(0 0 0 / 0)')
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.globalAlpha = flat * 0.26
        c.fillStyle = g
        c.fill(fill)
        c.restore()
        glow(c, line(pts), ink, 2.4, flat)
      }
      const nm = now
      const x = X(nm)
      const ink = css(waveColor(nm, 0.4))
      const on = CONES.map(([key]) => at(table[key], nm))
      const top = base - tall - h * 0.045
      const g = c.createLinearGradient(0, top, 0, base)
      g.addColorStop(0, ink)
      g.addColorStop(1, ink)
      glow(c, line([[x, base], [x, top]]), ink, 1.6, 1.3 * flat * late)
      CONES.forEach(([, , tone], i) => orb(c, x, base - on[i] * tall, 4 + on[i] * 8, tone, flat * late * (0.35 + on[i])))
      // the color it makes
      orb(c, x, top - 26, narrow ? 16 : 24, ink, 1.25 * flat * late)
      const right = x < w * (narrow ? 0.5 : 0.8)
      const tx = x + (right ? 1 : -1) * (narrow ? 32 : 48)
      c.globalAlpha = flat * late
      const name = nameOf(nm)
      write(c, name[0].toUpperCase() + name.slice(1), tx, top - 28, { size: narrow ? 24 : 30, alpha: 1, weight: 420, align: right ? 'left' : 'right' })
      write(c, `${Math.round(nm)} nanometers`, tx, top - 6, { size: 15, align: right ? 'left' : 'right' })
      const names = [[604, 0.86, 'left'], [508, 0.86, 'right'], [462, 0.86, 'left']]
      CONES.forEach(([, label], i) => {
        let [px, up, align] = names[i]
        let y = base - tall * up
        px = X(px)
        // on a phone they stand in a row under the rainbow, in its order
        if (narrow) { align = ['right', 'center', 'left'][i]; px = [w - edge, w / 2, edge][i]; y = base + 38 }
        write(c, label, px, y, { size: 19, alpha: 1, weight: 480, align })
        write(c, `${Math.round(on[i] * 100)}%`, px, y + 22, { size: 17, align })
      })
      c.globalAlpha = 1
      const words = `${Math.round(nm / 5) * 5} nanometers looks ${name}`
      if (words !== told) say?.((told = words))
    }

    // ---- the rainbow itself: straight, then bent round, from its red end first
    const P = waves.map((nm, i) => {
      const t = ease(clamp(span(b, 0.12, 0.72) * 1.7 - (1 - i / 183) * 0.7))
      const to = M(spots[i])
      return [mix(X(nm), to[0], t), mix(base, to[1], t)]
    })
    const whole = ease(span(b, 0.62, 0.9))
    if (whole > 0) {
      const shape = line(P, true)
      c.save()
      c.clip(shape)
      c.globalAlpha = whole * 0.94
      c.imageSmoothingQuality = 'high'
      const [ax, ay] = M([0, 0.88])
      if (map) c.drawImage(map, ax, ay, 0.8 * size, 0.88 * size)
      c.restore()
      c.globalAlpha = 1
    }
    const upTo = Math.max(2, Math.round(P.length * seen))
    c.save()
    c.lineCap = 'butt'
    for (const [wide, a, mode] of [[26, 0.05, 'lighter'], [12, 0.13, 'lighter'], [3.2, 1, 'source-over']]) {
      c.lineWidth = wide
      c.globalAlpha = a
      c.globalCompositeOperation = mode
      for (let i = 1; i < upTo; i++) {
        c.strokeStyle = inks[i]
        c.beginPath()
        c.moveTo(P[i - 1][0], P[i - 1][1])
        const q = P[Math.min(i + 1, upTo - 1)]
        c.lineTo(mode === 'lighter' ? P[i][0] : mix(P[i][0], q[0], 0.3), mode === 'lighter' ? P[i][1] : mix(P[i][1], q[1], 0.3))
        c.stroke()
      }
    }
    c.restore()

    // ---- the straight edge that closes it
    const shut = ease(span(b, 0.78, 1))
    if (shut > 0) {
      const steps = 40
      const pts = Array.from({ length: steps + 1 }, (_, i) => M(purple((i / steps) * shut)))
      const g = c.createLinearGradient(...M(RED), ...M(VIOLET))
      for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, css(shown(...purple(i / 8))))
      glow(c, line(pts), g, 3.4, 1.5)
      const s = ((where % 1) + 1) % 1
      const spot = round(s)
      const at_ = M(spot)
      const pure = s < BEND
      const nm = pure ? mix(FROM, TO, s / BEND) : 0
      const ink = pure ? css(waveColor(nm, 0.2)) : css(shown(...spot))
      c.globalAlpha = shut
      if (!pure) {
        const k = (s - BEND) / (1 - BEND)
        orb(c, ...M(RED), 4 + 8 * (1 - k), css(waveColor(TO, 0.2)), shut)
        orb(c, ...M(VIOLET), 4 + 8 * k, css(waveColor(FROM + 25, 0.2)), shut)
      }
      orb(c, ...at_, 9, '#fff', 0.5 * shut)
      orb(c, ...at_, 7, ink, 1.4 * shut)
      const mid = M([0.31, 0.33])
      const l = Math.hypot(at_[0] - mid[0], at_[1] - mid[1]) || 1
      const ux = (at_[0] - mid[0]) / l, uy = (at_[1] - mid[1]) / l
      const align = narrow ? 'right' : ux > 0.35 ? 'left' : ux < -0.35 ? 'right' : 'center'
      // the words stay on the screen
      const long = pure ? 128 : 178
      const tx = narrow ? w - edge : align === 'left' ? Math.min(at_[0] + ux * 30, w - long - 12) : align === 'right' ? Math.max(at_[0] + ux * 30, long + 12) : clamp(at_[0] + ux * 30, long / 2 + 12, w - long / 2 - 12)
      const ty = narrow ? a1 + 32 : at_[1] + uy * 34 + (pure ? 0 : 14)     // on a phone, in the empty corner beside the map
      const name = pure ? nameOf(nm) : 'magenta'
      write(c, name[0].toUpperCase() + name.slice(1), tx, ty, { size: narrow ? 24 : 26, alpha: 1, weight: 430, align })
      write(c, pure ? `${Math.round(nm)} nanometers` : 'no wavelength of its own', tx, ty + 21, { size: 15, align })
      c.globalAlpha = 1
      const words = pure ? `${Math.round(nm / 5) * 5} nanometers looks ${name}` : 'Between the two ends of the rainbow: magenta, which has no wavelength'
      if (words !== told) say?.((told = words))
    }
    return !calm
  }, { signal, calm, arrive: 2.2 })
  return { wake, f, bend(v) { if (Math.abs(v - bent) > 0.0005) { bent = v; wake() } } }
}
// Round the edge of the map: most of the way along the rainbow, then back across the straight edge
const BEND = 0.72
function round(s) {
  if (s < BEND) {
    const f = (s / BEND) * (spots.length - 1), i = Math.min(spots.length - 2, Math.floor(f))
    return [mix(spots[i][0], spots[i + 1][0], f - i), mix(spots[i][1], spots[i + 1][1], f - i)]
  }
  return purple((s - BEND) / (1 - BEND))
}
