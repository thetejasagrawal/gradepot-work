// Strokes and lights shared by the five drawings (curves.js, rounds.js). Each drawing is made from the look's own data and
// drawn at `g`, how much of the look is on: 0 is the picture as shot, 1 is graded. So it always says the same as the picture
// beside it.
//   draw(c, f, data, g, on)     on: 0 to 1, how far the drawing has arrived. It arrives as shot, and then the look
//                               does to it what it did to the picture
import { clamp, ease, span, toOklab, fromOklab, rgb } from '../figures/shared/fig'

export const SHOWN = 5                           // in looks.bin: a color shown with no steps at all

// what the look has done by the time the drawing is `on`
export const told = (g, on) => g * ease(span(on, 0.42, 1))
export const come = (on) => ease(span(on, 0, 0.36))
// a line of light whose glow has no edges in it
export function glow(c, path, color, wide = 2, power = 1) {
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = color
  c.globalCompositeOperation = 'lighter'
  const alpha = c.globalAlpha
  for (let i = 9; i > 0; i--) {
    c.lineWidth = wide * (1 + (i / 9) ** 1.7 * 13)
    c.globalAlpha = alpha * power * 0.028
    c.stroke(path)
  }
  c.globalAlpha = alpha
  c.globalCompositeOperation = 'source-over'
  c.lineWidth = wide
  c.stroke(path)
  c.restore()
}
// a round light with a soft edge that ends in nothing
export function light(c, x, y, r, color, reach = 3.4, power = 0.5) {
  const [cr, cg, cb] = color.map((v) => Math.round(clamp(v) * 255))
  const far = r * reach
  const halo = c.createRadialGradient(x, y, r * 0.6, x, y, far)
  for (let i = 0; i <= 5; i++) halo.addColorStop(i / 5, `rgb(${cr} ${cg} ${cb} / ${(power * (1 - i / 5) ** 2.6).toFixed(3)})`)
  c.fillStyle = halo
  c.beginPath(); c.arc(x, y, far, 0, 7); c.fill()
  c.fillStyle = `rgb(${cr} ${cg} ${cb})`
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
}
// a color as a light on black: its own hue, never too dark to see
export const lit = (c, least = 0.6) => { const [L, a, b] = toOklab(...c); return rgb(fromOklab(Math.max(L, least), a * 1.25, b * 1.25)) }
