// The six steps of the recipe as drawings: when each is done, where it stands on the screen, the colors of its lines,
// where a color of the picture has its place in it, and the few words it needs.
import { write, clamp, mix, rgb, toOklab, decode } from '../shared/fig'
import { hue, RING } from './wheel'
import { room } from './room'

// Where the steps sit in the section
export const FIRST = 0.19
export const EACH = 0.115
export const LAST = FIRST + EACH * 6
export const NAMES = ['exposure', 'print', 'tone', 'hue', 'density', 'split']
export const round = (k) => k === 3 || k === 5
export const POINTS = 73                                        // in every line

// On a phone: how tall the picture across the top is, and what is left between it and the words
export const pictureTall = () => clamp(room.h * 0.345, room.w * 9 / 16, room.w * 0.75)
export function boxOf(k) {
  const { w, h, narrow } = room
  if (narrow) {
    const top = 64 + pictureTall()
    const left = room.of('step')[0] - top                       // from the picture to the words
    if (k === 5) {
      const s = Math.min((left - 24) / 0.86, w * 0.66)
      return { x: 0, y: top + (left - s) / 2, w: s, h: s }
    }
    if (k === 3) {
      const s = Math.min((left - 50) / 0.86, w * 0.86)
      return { x: w * 0.53 - s / 2, y: top + (left - s) / 2 + 10, w: s, h: s }
    }
    const tall = Math.min(left - 72, w * 0.62)
    return { x: w * 0.1, y: top + 26 + (left - 72 - tall) / 2, w: w * 0.8, h: tall }
  }
  const edge = Math.max(w * 0.045, 28)
  if (round(k)) {
    const s = Math.min(h * 0.60, 700)
    return { x: w - edge - s * 0.96, y: h * 0.955 - s, w: s, h: s }
  }
  const tall = Math.min(h * 0.32, 420)
  return { x: w - edge - tall * 1.5, y: h * 0.885 - tall, w: tall * 1.5, h: tall }
}

// ---- The color of the lines, in the box b
const LAMPS = [[1, 0.42, 0.40], [0.45, 0.95, 0.62], [0.42, 0.62, 1]].map((v) => rgb(v))
export const SLATE = [0.085, 0.68]
export const AMBER = [0.155, 0.80]
const inks = {
  hue(c, b) {
    const g = c.createConicGradient(0, b.x + b.w / 2, b.y + b.h / 2)
    for (let i = 0; i <= 24; i++) g.addColorStop(i / 24, hue(-i * 15))
    return [g, g, g]
  },
  density: (c, b) => [264, 29, 80].map((h) => {
    const g = c.createLinearGradient(b.x, 0, b.x + b.w, 0)
    g.addColorStop(0, hue(h, 0.01, 0.62))
    g.addColorStop(1, hue(h, 0.17, 0.74))
    return g
  }),
  split(c, b, { two: [cold, warm], draw }) {
    const line = draw.split[1][0]
    const [low, high] = [line[0][1], line[POINTS - 1][1]]
    const g = c.createLinearGradient(0, b.y + b.h * (1 - low), 0, b.y + b.h * (1 - high))
    g.addColorStop(0, hue(cold, ...SLATE))
    g.addColorStop((0.5 - low) / (high - low), hue(cold, 0, 0.92))
    g.addColorStop(1, hue(warm, ...AMBER))
    return [g, g, g]
  },
}
export const inkOf = (k, c, b, data) => inks[NAMES[k]]?.(c, b, data) || LAMPS

// ---- Where a color of the picture stands in drawing k. The height of a line l at x
export function near(l, x) {
  let i = 0
  while (i < POINTS - 2 && l[(i + 1) * 2] < x) i++
  const t = clamp((x - l[i * 2]) / Math.max(1e-4, l[(i + 1) * 2] - l[i * 2]))
  return mix(l[i * 2 + 1], l[(i + 1) * 2 + 1], t)
}
export function stand(k, color, lines, stops) {
  const light = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2]
  let x = light
  if (k === 1 || k === 2) x = clamp((Math.log2(Math.max(decode(light), 1e-4) / 0.18) - stops[0]) / (stops[1] - stops[0]), 0.02, 0.98)
  if (k === 4) x = Math.hypot(...toOklab(...color).slice(1)) / 0.16
  return [x, near(lines[1], x)]
}

// ---- The words, in the box b
export function words(c, k, b, [cold, warm]) {
  const under = (left, right) => {
    write(c, left, b.x, b.y + b.h + 26, { alpha: 0.86 })
    write(c, right, b.x + b.w, b.y + b.h + 26, { alpha: 0.86, align: 'right' })
  }
  if (k === 0) return under('dark', 'bright')
  if (k < 3) return under('dark', 'light in the shot')
  if (k === 4) return under('gray', 'strong color')
  const size = room.narrow ? 16 : 18
  const name = (text, h, color, align, lift = 0) => {
    const a = h * Math.PI / 180
    const far = (RING + 0.02) * b.h + (room.narrow ? 13 : 18)
    write(c, text, b.x + b.w / 2 + far * Math.cos(a), b.y + b.h / 2 - far * Math.sin(a) + 5 + lift, { align, size, alpha: 1, weight: 550, color })
  }
  const amber = hue(warm, 0.14, 0.85)
  const slate = hue(cold, 0.07, 0.80)
  if (k === 3) {
    name('yellow', 97, hue(100, 0.15, 0.88), 'center')
    name('green', 166, hue(158, 0.14, 0.82), 'right')
  } else if (room.narrow) {
    // beside the circle, each at the height of its light
    const far = { size, alpha: 1, weight: 550, align: 'right' }
    write(c, 'amber in the lights', room.w - 20, b.y + b.h * 0.19, { ...far, color: amber })
    write(c, 'slate in the shadows', room.w - 20, b.y + b.h * 0.90, { ...far, color: slate })
  } else {
    name('amber in the lights', warm, amber, 'center')
    name('slate in the shadows', cold, slate, 'center', 8)
  }
}
