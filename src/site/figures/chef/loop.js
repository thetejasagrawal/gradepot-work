// A line of light that goes round and round: a closed curve through a few points, and where something is on it.
import { mix } from '../shared/fig'

const EACH = 24                             // points between one point and the next
let kept = [], keptFor = ''

// A smooth closed curve through all the points. The last one is kept: it only changes with the size of the screen
export function curveThrough(points) {
  const key = points.map((p) => p.map(Math.round)).join()
  if (key === keptFor) return kept
  keptFor = key
  kept = points.flatMap((b, i) => {
    const [a, c, d] = [-1, 1, 2].map((k) => points[(i + k + points.length) % points.length])
    return Array.from({ length: EACH }, (_, j) => {
      const t = j / EACH
      return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t ** 2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3))
    })
  })
  return kept
}
// Where a point is that has gone `s` of the way round (1 is once)
export function along(curve, s) {
  const v = (((s % 1) + 1) % 1) * curve.length
  const i = Math.floor(v)
  const a = curve[i], b = curve[(i + 1) % curve.length]
  return [mix(a[0], b[0], v - i), mix(a[1], b[1], v - i)]
}
// Once round the edge of a picture, from the middle of its top
export function around([x, y], w, h, s) {
  let left = s * 2 * (w + h)
  const sides = [[0, -h / 2, 1, 0, w / 2], [w / 2, -h / 2, 0, 1, h], [w / 2, h / 2, -1, 0, w], [-w / 2, h / 2, 0, -1, h], [-w / 2, -h / 2, 1, 0, w / 2]]
  for (const [sx, sy, dx, dy, long] of sides) {
    if (left <= long) return [x + sx + dx * left, y + sy + dy * left]
    left -= long
  }
  return [x, y - h / 2]
}
