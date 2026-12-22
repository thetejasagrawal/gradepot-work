// What a colorist reads: histogram, waveform and vectorscope, made from a small copy of a picture.
//   const s = readPicture(image or canvas, 160)       -> { w, h, data }  (display rgb, bytes)
//   histogram(s, through)  waveform(s, through)  vectorscope(s, through)
// `through(r, g, b) -> [r, g, b]` is an optional grade, 0-1 in and out.
export function readPicture(source, wide = 160, crop = null) {
  const W = source.naturalWidth || source.videoWidth || source.width
  const H = source.naturalHeight || source.videoHeight || source.height
  const [x, y, w, h] = crop || [0, 0, W, H]
  const c = new OffscreenCanvas(wide, Math.max(1, Math.round((wide * h) / w)))
  const g = c.getContext('2d', { willReadFrequently: true })
  g.imageSmoothingQuality = 'high'
  g.drawImage(source, x, y, w, h, 0, 0, c.width, c.height)
  return { w: c.width, h: c.height, data: g.getImageData(0, 0, c.width, c.height).data }
}
const each = (s, grade, fn) => {
  for (let i = 0, k = 0; k < s.data.length; k += 4, i++) {
    let r = s.data[k] / 255, g = s.data[k + 1] / 255, b = s.data[k + 2] / 255
    if (grade) [r, g, b] = grade(r, g, b)
    fn(r, g, b, i % s.w, Math.floor(i / s.w))
  }
}
// Three curves of 64 numbers, 0 to 1, smoothed: how much of the picture is at each level
export function histogram(s, grade, bins = 64) {
  const out = [new Float32Array(bins), new Float32Array(bins), new Float32Array(bins)]
  each(s, grade, (...c) => { for (let k = 0; k < 3; k++) out[k][Math.min(bins - 1, Math.max(0, Math.floor(c[k] * bins)))]++ })
  let top = 0
  const soft = out.map((h) => h.map((_, i) => { let a = 0, n = 0; for (let d = -2; d <= 2; d++) { const v = h[i + d]; if (v !== undefined) { const w = 3 - Math.abs(d); a += v * w; n += w } } return a / n }))
  for (const h of soft) for (let i = 1; i < bins - 1; i++) top = Math.max(top, h[i])
  return soft.map((h) => h.map((v) => Math.min(1, v / (top || 1))))
}
// A picture w across and 100 high for each of red, green and blue: how many points at that level in that column
export function waveform(s, grade, levels = 100) {
  const out = [0, 1, 2].map(() => new Float32Array(s.w * levels))
  each(s, grade, (r, g, b, x) => { [r, g, b].forEach((v, k) => { out[k][x + (levels - 1 - Math.min(levels - 1, Math.max(0, Math.floor(v * levels)))) * s.w] += 1 }) })
  return { w: s.w, h: levels, planes: out }
}
// Points on the color circle: [u, v, r, g, b] for each point of the picture, u right (blue), v up (red), about -0.5 to 0.5
export function vectorscope(s, grade) {
  const out = new Float32Array((s.data.length / 4) * 5)
  let n = 0
  each(s, grade, (r, g, b) => {
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    out.set([(b - y) / 1.8556, (r - y) / 1.5748, r, g, b], n)
    n += 5
  })
  return out
}
