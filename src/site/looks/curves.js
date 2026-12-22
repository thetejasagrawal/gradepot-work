// The two looks drawn as a line: what Sodium Dusk does to gray, and what Golden Daylight does to every tone.
import { clamp, mix, toOklab, fromOklab, rgb, line, write } from '../figures/shared/fig'
import { through } from '../tables'
import { SHOWN, told, come, glow, light, lit } from './pen'

const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b

// ---- Sodium Dusk: a plain gray, from black to white, sent through the look
const TILT = [Math.cos((70 * Math.PI) / 180), Math.sin((70 * Math.PI) / 180)]      // toward amber; the other way is slate
export function grays(bytes, look) {
  const n = 96
  const list = Array.from({ length: n + 1 }, (_, i) => {
    const v = i / n
    const from = through(bytes, SHOWN, v, v, v)
    const to = through(bytes, look, v, v, v)
    const [, a, b] = toOklab(...to)
    return { v, from, to, warm: a * TILT[0] + b * TILT[1] }
  })
  // the table holds whole steps of 1 in 255: smooth those out, and nothing more
  for (let pass = 0; pass < 14; pass++) {
    const old = list.map((d) => d.warm)
    for (let i = 1; i < n; i++) list[i].warm = (old[i - 1] + 2 * old[i] + old[i + 1]) / 4
  }
  return list
}
export function drawGrays(c, f, data, g, on) {
  const { w, h } = f
  g = told(g, on)
  const small = w < 520
  const mid = h * 0.47
  const tall = h * 0.27 / Math.max(...data.map((d) => Math.abs(d.warm)))
  const at = (d) => [d.v * w, mid - d.warm * g * tall]
  const points = data.map(at)
  // under the line: the grays themselves, as they come out
  const most = Math.max(...data.map((d) => Math.abs(d.warm)))
  const paint = c.createLinearGradient(0, 0, w, 0)
  const stroke = c.createLinearGradient(0, 0, w, 0)
  for (let i = 0; i < data.length; i += 4) {
    const now = data[i].to.map((v, k) => mix(data[i].from[k], v, g))
    paint.addColorStop(data[i].v, rgb(now))
    // the line is colored by where it leans, slate or amber, and as strongly as it leans
    const lean = (data[i].warm / most) * g
    const hue = ((lean > 0 ? 74 : 235) * Math.PI) / 180
    const much = Math.abs(lean) ** 0.7 * 0.125
    stroke.addColorStop(data[i].v, rgb(fromOklab(0.80, much * Math.cos(hue), much * Math.sin(hue))))
  }
  c.globalAlpha = come(on)
  c.fillStyle = paint
  c.fill(line([...points, [w, h], [0, h]], true))
  // it goes out toward the bottom and both ends
  c.globalCompositeOperation = 'destination-out'
  c.globalAlpha = 1
  const fade = c.createLinearGradient(0, mid - h * 0.32, 0, h - 3)
  for (const [t, v] of [[0, 0], [0.35, 0.18], [0.7, 0.62], [1, 1]]) fade.addColorStop(t, `rgb(0 0 0 / ${v})`)
  c.fillStyle = fade
  c.fillRect(-1, -1, w + 2, h + 2)
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = 0.3 * come(on)
  c.strokeStyle = '#fff'
  c.lineWidth = 1
  c.stroke(line([[0, mid], [w, mid]]))
  c.globalAlpha = come(on)
  glow(c, line(points), stroke, small ? 2.5 : 3, 1.2)
  c.globalAlpha = g
  const low = data.reduce((a, d) => (d.warm < a.warm ? d : a))
  const high = data.reduce((a, d) => (d.warm > a.warm ? d : a))
  write(c, 'Slate', at(low)[0], Math.min(at(low)[1] + (small ? 28 : 40), h - 22), { size: small ? 16 : 20, align: 'center', alpha: 1 })
  write(c, 'Amber', Math.min(at(high)[0], w - 34), at(high)[1] - (small ? 14 : 20), { size: small ? 16 : 20, align: 'center', alpha: 1 })
  c.globalAlpha = 1
}

// ---- Golden Daylight: what happened to every tone in this very picture
export function tones(shot, graded) {
  const bins = 36
  const got = Array.from({ length: bins }, () => [])
  for (let k = 0; k < shot.data.length; k += 4) {
    const [a, b] = [shot, graded].map((s) => [s.data[k] / 255, s.data[k + 1] / 255, s.data[k + 2] / 255])
    const x = luma(...a)
    got[Math.min(bins - 1, Math.floor(x * bins))].push([x, luma(...b), ...a, ...b])
  }
  let curve = got.filter((l) => l.length > 12).map((l) => l.reduce((s, p) => s.map((v, i) => v + p[i]), new Array(8).fill(0)).map((v) => v / l.length))
  for (let pass = 0; pass < 2; pass++) curve = curve.map((p, i) => (i && i < curve.length - 1 ? p.map((v, k) => (curve[i - 1][k] + 2 * v + curve[i + 1][k]) / 4) : p))
  return curve
}
export function drawTones(c, f, data, g, on) {
  const { w, h } = f
  g = told(g, on)
  const pad = 26
  const X = (v) => pad + v * (w - pad * 2)
  const Y = (v) => h - pad - v * (h - pad * 2)
  const a = data[0][0]
  const z = data.at(-1)[0]
  // as shot: what goes in comes out
  c.globalAlpha = 0.4 * come(on)
  c.strokeStyle = '#fff'
  c.lineWidth = 1.25
  c.stroke(line([[X(a), Y(a)], [X(z), Y(z)]]))
  c.globalAlpha = come(on)
  const y = (p) => mix(p[0], p[1], g)
  const now = (p) => [0, 1, 2].map((k) => mix(p[2 + k], p[5 + k], g))
  const paint = c.createLinearGradient(X(a), 0, X(z), 0)
  data.forEach((p, i) => { if (i % 3 === 0) paint.addColorStop(clamp((p[0] - a) / (z - a)), lit(now(p), 0.74)) })
  glow(c, smooth(data.map((p) => [X(p[0]), Y(y(p))])), paint, w < 520 ? 3 : 4, 1.2)
  // seven tones on it, in their own colors, each rising from where it was
  const many = w < 520 ? 5 : 7
  for (let i = 0; i < many; i++) {
    const p = data[Math.round((0.06 + 0.92 * (i / (many - 1))) * (data.length - 1))]
    const from = Y(p[0])
    const to = Y(y(p))
    const color = now(p)
    c.globalAlpha = 0.5 * come(on)
    const rise = c.createLinearGradient(0, from, 0, to - 0.01)
    rise.addColorStop(0, rgb(color, 0))
    rise.addColorStop(1, lit(color, 0.7))
    c.strokeStyle = rise
    c.lineWidth = 1.5
    c.stroke(line([[X(p[0]), from], [X(p[0]), to]]))
    c.globalAlpha = come(on)
    light(c, X(p[0]), to, w < 520 ? 7 : 10, color, 3, 0.4)
    c.strokeStyle = lit(color, 0.8)
    c.lineWidth = 1.5
    c.beginPath(); c.arc(X(p[0]), to, w < 520 ? 7 : 10, 0, 7); c.stroke()
  }
  c.globalAlpha = 1
}
function smooth(p) {
  const path = new Path2D()
  path.moveTo(...p[0])
  for (let i = 1; i < p.length - 1; i++) path.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2)
  path.lineTo(...p.at(-1))
  return path
}
