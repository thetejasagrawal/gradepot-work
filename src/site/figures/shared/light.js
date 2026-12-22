// Light, as published formulas and tables. Nothing here is drawn by eye.
import { clamp, mix } from './fig'

// The published tables, every 5 nanometers (scripts/learn-science.py): what the three cones answer to (Stockman and
// Sharpe, 2000), what every color matches (the CIE 1931 standard observer), and average daylight (D65).
// Ask for them first: everything below that takes a wavelength reads them.
let table = null
let asked = null
export const eye = () => (asked ||= fetch('/data/science-eye.json').then((r) => r.json()).then((t) => (table = t)))
export const at = (list, w) => {
  const f = clamp((w - table.from) / table.step, 0, list.length - 1)
  const i = Math.min(list.length - 2, Math.floor(f))
  // a smooth curve through the published points
  const t = f - i, a = list[Math.max(0, i - 1)], b = list[i], c = list[i + 1], d = list[Math.min(list.length - 1, i + 2)]
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}
export const xyz = (w) => [at(table.x, w), at(table.y, w), at(table.z, w)]
// CIE XYZ to linear sRGB. A pure wavelength lies outside what a screen can show, so some of these are below zero
export const toScreen = ([x, y, z]) => [
  3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
  -0.969266 * x + 1.8760108 * y + 0.041556 * z,
  0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
]
// The nearest a screen gets to one wavelength: white is added until nothing is below zero, and it is made as bright as it can be.
// `ends` lets it fade where the eye does.
export function waveColor(w, ends = 1) {
  const c = toScreen(xyz(w))
  const low = Math.min(...c, 0)
  const lift = c.map((v) => v - low)
  const top = Math.max(...lift, 1e-6)
  const fade = mix(1, clamp((w - 380) / 45) * clamp((735 - w) / 70), ends)
  return lift.map((v) => (v / top) * fade)
}
const encode = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
export const css = (linear, a = 1) => `rgb(${linear.map((v) => (encode(clamp(v)) * 255).toFixed(1)).join(' ')} / ${a})`
// The usual names. Where one color ends and the next begins is a habit, not a measurement
export const nameOf = (w) => (w < 450 ? 'violet' : w < 485 ? 'blue' : w < 500 ? 'cyan' : w < 565 ? 'green' : w < 590 ? 'yellow' : w < 625 ? 'orange' : 'red')

// How much a dense flint glass bends each wavelength: Schott SF11, Sellmeier's formula (refractiveindex.info)
const B = [1.73848403, 0.311168974, 1.17490871]
const C = [0.0136068604, 0.0615960463, 121.922711]
export function glass(w) {
  const u = (w / 1000) ** 2
  return Math.sqrt(1 + (B[0] * u) / (u - C[0]) + (B[1] * u) / (u - C[1]) + (B[2] * u) / (u - C[2]))
}

// A ray through a prism, by Snell's law. Angles in degrees, counterclockwise, y up.
// `into` is the angle it meets the first face at. Returns how far it is turned, or null when none of it gets out that way
export function bend(into, n, corner = 60) {
  const D = Math.PI / 180
  const inside = Math.asin(Math.sin(into * D) / n)
  const s = n * Math.sin(corner * D - inside)
  return s >= 1 ? null : into + Math.asin(s) / D - corner
}

// How light a color looks, 0 to 100: the CIE's L* of 1976, from linear sRGB
export const lightness = (r, g, b) => { const y = 0.2126 * r + 0.7152 * g + 0.0722 * b; return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y }

// A soft point of light, with no edge to its glow
export function orb(c, x, y, r, color, power = 1) {
  if (power <= 0.003) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  const g = c.createRadialGradient(x, y, 0, x, y, r * 7)
  g.addColorStop(0, color)
  g.addColorStop(0.16, color)
  g.addColorStop(1, 'rgb(0 0 0 / 0)')
  c.fillStyle = g
  c.globalAlpha = clamp(0.42 * power)
  c.beginPath(); c.arc(x, y, r * 7, 0, 7); c.fill()
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = clamp(power * 1.4)
  c.fillStyle = color
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
  c.restore()
}
