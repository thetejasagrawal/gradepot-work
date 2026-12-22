// Rays through glass, on a flat page with y pointing down.
const hit = (o, d, a, b) => {            // where the ray o + t d crosses the line from a to b
  const ex = b[0] - a[0], ey = b[1] - a[1], k = d[0] * ey - d[1] * ex
  if (Math.abs(k) < 1e-9) return null
  const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / k
  const s = ((a[0] - o[0]) * d[1] - (a[1] - o[1]) * d[0]) / k
  return t > 1e-4 && s >= -0.0001 && s <= 1.0001 ? t : null
}
const refract = (d, nx, ny, ratio) => {  // n points against d
  const cos = -(d[0] * nx + d[1] * ny)
  const k = 1 - ratio * ratio * (1 - cos * cos)
  if (k < 0) return null
  const m = ratio * cos - Math.sqrt(k)
  return [ratio * d[0] + m * nx, ratio * d[1] + m * ny]
}
// the points a ray goes through on its way through the glass, and the way it leaves
export function trace(o, d, tri, glassy) {
  const points = []
  let at = o
  let way = d
  let inside = false
  for (let step = 0; step < 5; step++) {
    let best = null
    let face = -1
    for (let i = 0; i < 3; i++) {
      const t = hit(at, way, tri[i], tri[(i + 1) % 3])
      if (t !== null && (best === null || t < best)) { best = t; face = i }
    }
    if (best === null) break
    const a = tri[face], b = tri[(face + 1) % 3]
    at = [at[0] + way[0] * best, at[1] + way[1] * best]
    points.push(at, face)
    let nx = b[1] - a[1], ny = a[0] - b[0]
    const l = Math.hypot(nx, ny)
    nx /= l; ny /= l
    if (nx * way[0] + ny * way[1] > 0) { nx = -nx; ny = -ny }
    const through = refract(way, nx, ny, inside ? glassy : 1 / glassy)
    if (through) { way = through; inside = !inside; if (!inside) break } else { const k = 2 * (way[0] * nx + way[1] * ny); way = [way[0] - k * nx, way[1] - k * ny] }
  }
  return { points, way, out: !inside && points.length > 0 }
}
