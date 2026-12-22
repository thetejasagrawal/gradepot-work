// The small drawing beside each step of Sodium Dusk: what that one step does, before (faint) and after (bright).
// Everything is read from the look's own tables (tables.js, 5 to 11), so it is what the engine does and not a sketch.
import { figure, line, mix, clamp, toOklab, fromOklab, rgb, oklch } from '../shared/fig'
import { lamp, thread } from './soft'
import { through } from '../../tables'

const FIRST = 5
const KIND = ['tone', 'tone', 'tone', 'tone', 'hue', 'depth', 'tint']
const RAMP = 40
const HUES = 24

// Sums done once: a ramp of grays, a ring of hues, and six colors growing stronger, after each step
function measure(bytes) {
  const through7 = (list) => Array.from({ length: 7 }, (_, s) => list.map((c) => through(bytes, FIRST + s, ...c)))
  const grays = through7(Array.from({ length: RAMP }, (_, i) => Array(3).fill(i / (RAMP - 1))))
  const wheel = (i, strong, light = 0.62) => {
    const h = (i / HUES) * Math.PI * 2
    return fromOklab(light, strong * Math.cos(h), strong * Math.sin(h)).map((v) => clamp(v))
  }
  const ring = through7(Array.from({ length: HUES }, (_, i) => wheel(i, 0.115)))
  // two rings of ordinary colors, for the step that makes color stronger
  const deep = [0.042, 0.088].flatMap((strong) => Array.from({ length: HUES }, (_, i) => wheel(i, strong, 0.5)))
  return { grays, ring: ring.map((l) => l.map((c) => ({ c, lab: toOklab(...c) }))), deep: through7(deep).map((l) => l.map((c) => ({ c, lab: toOklab(...c) }))), tint: grays.map((l) => soften(l.map((c) => toOklab(...c)))) }
}

// the tables hold whole steps of 256, which shows in something as small as the tint of a gray: take five at a time
const soften = (list) => list.map((o, i) => {
  const near = list.slice(Math.max(0, i - 2), i + 3)
  return o.map((_, j) => near.reduce((sum, p) => sum + p[j], 0) / near.length)
})

export function drawSteps(canvas, bytes, options) {
  const m = measure(bytes)
  const at = { step: 0, along: 0 }
  function sent(c, w, h, was, now, t, seen) {
    const wide = Math.max(...was.concat(now).map((o) => Math.hypot(o.lab[1], o.lab[2])))
    const k = (Math.min(w, h) / 2 - Math.min(22, h * 0.09)) / wide
    const P = (o) => [w / 2 + o[1] * k, h / 2 - o[2] * k]
    c.lineCap = 'round'
    now.forEach((to, i) => {
      const from = was[i]
      const [x0, y0] = P(from.lab)
      const [x1, y1] = P(to.lab)
      const x = mix(x0, x1, t)
      const y = mix(y0, y1, t)
      const color = rgb(from.c.map((v, j) => mix(v, to.c[j], t)))
      c.strokeStyle = c.fillStyle = color
      for (const [thick, a] of [[9, 0.12], [2.4, 0.75]]) { c.globalAlpha = a * seen; c.lineWidth = thick; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke() }
      c.globalAlpha = 0.5 * seen; c.beginPath(); c.arc(x0, y0, 2, 0, 7); c.fill()
      lamp(c, x, y, Math.min(5.2, w / 60, h / 34) * seen, color)
    })
  }
  const DRAW = {
    // from dark to light: how light each of red, green and blue comes out. Together they make white
    tone(c, w, h, s, t, seen) {
      const pad = 14
      const X = (i) => pad + (i / (RAMP - 1)) * (w - pad * 2)
      const Y = (v) => h - pad - v * (h - pad * 2 - 6)
      const was = m.grays[Math.max(0, s - 1)]
      const now = m.grays[s]
      const n = Math.max(2, Math.round(RAMP * seen))
      if (s) { c.globalAlpha = 0.34; c.strokeStyle = '#fff'; c.lineWidth = 1.25; c.stroke(line(was.slice(0, n).map((p, i) => [X(i), Y((p[0] + p[1] + p[2]) / 3)]))); c.globalAlpha = 1 }
      ;['#ff4a3d', '#35e06a', '#3f7bff'].forEach((color, k) => thread(c, line(now.slice(0, n).map((p, i) => [X(i), Y(mix(was[i][k], p[k], t))])), color, 2.6))
    },
    // looking down on the colors: each hue, and where it is sent
    hue: (c, w, h, s, t, seen) => sent(c, w, h, m.ring[s - 1], m.ring[s], t, seen),
    // the same, for two rings: how far out from gray each color goes
    depth: (c, w, h, s, t, seen) => sent(c, w, h, m.deep[s - 1], m.deep[s], t, seen),
    // grays from black to white, seen from above: the shadows leave one way and the highlights the other
    tint(c, w, h, s, t, seen) {
      // as large as the drawing allows, whatever the look: found from where the grays go
      const all = [...m.tint[s - 1], ...m.tint[s]].slice(0, -1)
      const [a0, a1, b0, b1] = [1, 2].flatMap((j) => [Math.min(...all.map((o) => o[j])), Math.max(...all.map((o) => o[j]))])
      const pad = Math.min(72, h * 0.28)
      const k = Math.min((w - pad) / (a1 - a0), (h - pad) / (b1 - b0))
      const P = (o) => [w / 2 + (o[1] - (a0 + a1) / 2) * k, h / 2 - (o[2] - (b0 + b1) / 2) * k]
      const from = m.tint[s - 1].slice(1, -1).map(P)
      const to = m.tint[s].slice(1, -1).map(P)
      const at = from.map(([x, y], i) => [mix(x, to[i][0], t), mix(y, to[i][1], t)])
      const last = at.length - 1
      const color = (i) => {
        const o = m.tint[s][i + 1].map((v, j) => mix(m.tint[s - 1][i + 1][j], v, t))
        return oklch(0.42 + 0.5 * (i / last), Math.min(0.15, Math.hypot(o[1], o[2]) * 3.4), (Math.atan2(o[2], o[1]) * 180) / Math.PI)
      }
      c.lineCap = c.lineJoin = 'round'
      // where they were, and a hair from there to where they went
      c.strokeStyle = '#fff'; c.globalAlpha = 0.34 * seen; c.lineWidth = 1.25; c.stroke(line(from))
      c.globalAlpha = 0.2 * seen; c.lineWidth = 1
      for (let i = 2; i < last; i += 4) { c.beginPath(); c.moveTo(...from[i]); c.lineTo(...at[i]); c.stroke() }
      // one thread of light, thin and dark in the shadows, wide and bright in the highlights
      const n = Math.max(1, Math.round(last * seen))
      for (const [wide, a] of [[18, 0.05], [10, 0.08], [1, 1]]) {
        c.globalAlpha = a
        for (let i = 0; i < n; i++) {
          c.strokeStyle = color(i)
          c.lineWidth = wide === 1 ? 2 + 2.6 * (i / last) : wide
          c.lineCap = wide === 1 ? 'round' : 'butt'
          c.beginPath(); c.moveTo(...at[i]); c.lineTo(...at[i + 1]); c.stroke()
        }
      }
      c.globalAlpha = 1
      lamp(c, ...at[0], 4.5 * seen, color(0))
      lamp(c, ...at[last], 6.5 * seen, color(last))
    },
  }
  const { wake } = figure(canvas, (c, f) => {
    const s = Math.round(at.step)
    DRAW[KIND[s]](c, f.w, f.h, s, at.along, f.seen)
    return false
  }, options)
  return (step, along) => {
    if (step === at.step && Math.abs(along - at.along) < 0.002) return
    at.step = step
    at.along = along
    wake()
  }
}
