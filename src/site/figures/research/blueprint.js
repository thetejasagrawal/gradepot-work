// What the drawings on the Research page are drawn with: lines of light that draw themselves, dimension lines with
// their number, arcs, ticks and sheets seen at an angle. Every helper takes `t`, 0 to 1: how much of it is drawn.
// `pen` is the board's own: { ink, glow }, white and lit on a dark ground, dark and unlit on a pale one.
import { glow, line, write, clamp, mix, ease, span } from '../shared/fig'

// The part of a line from its start to the share t of its points
export function part(points, t) {
  const n = (points.length - 1) * clamp(t), i = Math.floor(n)
  if (i >= points.length - 1) return points
  const a = points[i], b = points[i + 1], m = n - i
  return [...points.slice(0, i + 1), [mix(a[0], b[0], m), mix(a[1], b[1], m)]]
}
// Points round a circle. Angles run clockwise from the top
export const around = (x, y, r, from = 0, to = Math.PI * 2, n = 64) => Array.from({ length: n + 1 }, (_, i) => {
  const a = mix(from, to, i / n)
  return [x + Math.sin(a) * r, y - Math.cos(a) * r]
})

// A line that draws itself, lit or in ink
export function trace(c, points, t, { color, wide = 1.3, power = 0.7, alpha = 1, pen }) {
  if (t <= 0.002 || alpha <= 0.004) return
  const path = line(part(points, t))
  if (pen.glow && power > 0) { c.save(); c.globalAlpha = alpha; glowing(c, path, color ?? pen.ink, wide, power * alpha); c.restore(); return }
  c.save()
  c.globalAlpha *= alpha
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = color ?? pen.ink
  c.lineWidth = wide
  c.stroke(path)
  c.restore()
}
// the kit's glow, with its core at the given strength too
function glowing(c, path, color, wide, power) {
  if (power >= 0.7) return glow(c, path, color, wide, power)
  c.globalCompositeOperation = 'lighter'
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = color
  c.lineWidth = wide * 5
  c.globalAlpha = 0.10 * power
  c.stroke(path)
  c.lineWidth = wide
  c.globalAlpha = Math.min(1, power * 1.4)
  c.stroke(path)
}
// What is there but not in front: a broken line
export function dashed(c, points, t, { color, alpha = 0.4, wide = 1, gap = [5, 6], pen }) {
  if (t <= 0.002 || alpha <= 0.004) return
  c.save()
  c.globalAlpha *= alpha
  c.strokeStyle = color ?? pen.ink
  c.lineWidth = wide
  c.setLineDash(gap)
  c.stroke(line(part(points, t)))
  c.restore()
}

// A measured distance between two points. It opens from its middle, a slanted stroke closes each end, and the number
// stands in a gap in the line, or beside it when the line is too short to hold it.
//   side: the number stands off the line by so many pixels (minus: above or left of it)
export function dimension(c, a, b, t, { say = '', size = 16, side = 0, align = 'center', color, wide = 1.2, alpha = 1, pen, end = 5 }) {
  if (t <= 0.002 || alpha <= 0.004) return
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]], long = Math.hypot(dx, dy) || 1
  const [ux, uy] = [dx / long, dy / long], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const k = ease(clamp(t))
  c.save()
  c.globalAlpha *= alpha
  c.font = `450 ${size}px 'Host Grotesk', system-ui, sans-serif`
  const room = say && !side ? (Math.abs(ux) > 0.7 ? c.measureText(say).width / 2 + 9 : size * 0.85) : 0
  c.strokeStyle = color ?? pen.ink
  c.lineWidth = wide
  c.lineCap = 'round'
  c.beginPath()
  for (const s of [-1, 1]) {
    const far = (long / 2) * k
    if (far <= room) continue
    c.moveTo(mid[0] + ux * room * s, mid[1] + uy * room * s)
    c.lineTo(mid[0] + ux * far * s, mid[1] + uy * far * s)
    // the stroke across each end leans to the right, whichever way the line runs
    const [ex, ey] = [mid[0] + ux * far * s, mid[1] + uy * far * s]
    c.moveTo(ex - (ux - uy) * end * 0.7, ey - (uy + ux) * end * 0.7)
    c.lineTo(ex + (ux - uy) * end * 0.7, ey + (uy + ux) * end * 0.7)
  }
  c.stroke()
  c.restore()
  if (!say) return
  const show = ease(span(t, 0.45, 1)) * alpha
  c.save()
  c.globalAlpha *= show
  write(c, say, mid[0] - uy * side, mid[1] + ux * side, { size, align, base: 'middle', alpha: 1, color: color ?? pen.ink })
  c.restore()
}

// Small strokes along a line or an arc. `at(v)` gives [x, y, nx, ny]: a place, and the way out from it
export function ticks(c, list, at, t, { size = 7, alpha = 0.5, wide = 1, color, pen }) {
  if (t <= 0.002) return
  c.save()
  c.globalAlpha *= alpha
  c.strokeStyle = color ?? pen.ink
  c.lineWidth = wide
  c.beginPath()
  list.forEach((v, i) => {
    if (i / list.length > t) return
    const [value, k = 1] = Array.isArray(v) ? v : [v]
    const [x, y, nx, ny] = at(value)
    c.moveTo(x, y)
    c.lineTo(x + nx * size * k, y + ny * size * k)
  })
  c.stroke()
  c.restore()
}

// A flat picture seen at an angle, the way an engineer draws one: nothing gets smaller with distance, so it is one
// slant of the picture. at: its middle. u, v: from the middle to its right side, and to its foot
export function sheet(c, picture, [sx, sy, sw, sh], at, u, v, alpha = 1) {
  c.save()
  c.globalAlpha *= alpha
  c.transform((u[0] * 2) / sw, (u[1] * 2) / sw, (v[0] * 2) / sh, (v[1] * 2) / sh, at[0] - u[0] - v[0], at[1] - u[1] - v[1])
  c.drawImage(picture, sx, sy, sw, sh, 0, 0, sw, sh)
  c.restore()
}
// A place on a sheet: x and y from -1 to 1
export const on = (at, u, v, x, y) => [at[0] + u[0] * x + v[0] * y, at[1] + u[1] * x + v[1] * y]
export const between = (a, b, t) => a.map((q, i) => mix(q, b[i], t))
