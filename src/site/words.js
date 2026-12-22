// Turns a word into a field of distances: at every point, how far it is to the edge of the nearest letter
// (negative inside), to the line down the middle of its strokes, and to the line a neon tube takes round it.
// With that the light can become letters, letter by letter, and letters can become a sign. Lengths are in
// widths of the word. The sums are done in a worker, so the page never waits for them.
const INK = 1000    // how wide the letters are drawn, in pixels
const ROOM = 110    // space kept round them
const made = new Map()
// What is known of a word before (a guess) and after (measured) it has been drawn
export const known = {
  '.cook': { tall: 0.323, dot: { x: -0.464, y: 0.123, r: 0.036 } },
  '.cube': { tall: 0.325, dot: { x: -0.464, y: 0.124, r: 0.036 } },
}

// Runs in the worker (its own text is sent there), so it must not use anything from outside itself
function worker() {
  // Distance to the nearest marked cell, along one line at a time (Felzenszwalb and Huttenlocher)
  function spread(grid, offset, step, n, f, v, z) {
    v[0] = 0
    z[0] = -1e20
    z[1] = 1e20
    f[0] = grid[offset]
    for (let q = 1, k = 0, s = 0; q < n; q++) {
      f[q] = grid[offset + q * step]
      do {
        const r = v[k]
        s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2
      } while (s <= z[k] && --k > -1)
      k++
      v[k] = q
      z[k] = s
      z[k + 1] = 1e20
    }
    for (let q = 0, k = 0; q < n; q++) {
      while (z[k + 1] < q) k++
      const r = v[k]
      grid[offset + q * step] = f[r] + (q - r) * (q - r)
    }
  }
  function distances(grid, w, h) {
    const n = Math.max(w, h)
    const f = new Float64Array(n)
    const v = new Uint16Array(n)
    const z = new Float64Array(n + 1)
    for (let x = 0; x < w; x++) spread(grid, x, w, h, f, v, z)
    for (let y = 0; y < h; y++) spread(grid, y * w, 1, w, f, v, z)
    for (let i = 0; i < w * h; i++) grid[i] = Math.sqrt(grid[i])
    return grid
  }
  // Numbers of 16 bits, which is what the graphics card keeps
  const one = new Float32Array(1)
  const bits = new Uint32Array(one.buffer)
  function half(x) {
    one[0] = x
    const b = bits[0]
    const e = ((b >>> 23) & 255) - 112
    const sign = (b >>> 16) & 0x8000
    if (e <= 0) return e < -10 ? sign : sign | ((((b & 0x7fffff) | 0x800000) >> (1 - e)) >> 13)
    return e > 30 ? sign | 0x7bff : sign | (e << 10) | ((b & 0x7fffff) >> 13)
  }
  return function measure({ alpha, w, h, ink }) {
    const all = w * h
    const out = new Float64Array(all)
    const inn = new Float64Array(all)
    for (let i = 0; i < all; i++) {
      const a = alpha[i] / 255
      // the grey edge of a letter says how far across its pixel the edge lies
      out[i] = a === 1 ? 0 : a === 0 ? 1e20 : Math.max(0, 0.5 - a) ** 2
      inn[i] = a === 1 ? 1e20 : a === 0 ? 0 : Math.max(0, a - 0.5) ** 2
    }
    distances(out, w, h)
    distances(inn, w, h)
    let deep = 0
    let heart = 0
    for (let i = 0; i < all; i++) if (inn[i] > deep) { deep = inn[i]; heart = i }
    // the middle of a stroke is where the way to the nearest edge turns round. Where strokes meet, and at
    // their ends, that line bends off toward a corner: it is left out there, so a tube stops and the next begins
    const on = new Uint8Array(all)
    const ridge = []
    for (let y = 6; y < h - 6; y++) {
      for (let x = 6; x < w - 6; x++) {
        const i = y * w + x
        if (inn[i] < deep * 0.4) continue
        const gx = inn[i + 2] - inn[i - 2]
        const gy = inn[i + 2 * w] - inn[i - 2 * w]
        if (gx * gx + gy * gy > 4) continue
        const fx = inn[i + 6] - inn[i - 6]
        const fy = inn[i + 6 * w] - inn[i - 6 * w]
        if (fx * fx + fy * fy < 6) { ridge.push(i); on[i] = 1 }
      }
    }
    const depths = ridge.map((i) => inn[i]).sort((a, b) => a - b)
    const stroke = depths[depths.length >> 1] || deep
    // pieces too short to be a tube are dropped
    const mid0 = new Float64Array(all).fill(1e20)
    for (const from of ridge) {
      if (!on[from]) continue
      const piece = [from]
      on[from] = 0
      let [x0, x1, y0, y1] = [w, 0, h, 0]
      for (let n = 0; n < piece.length; n++) {
        const i = piece[n]
        const [x, y] = [i % w, (i / w) | 0]
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const j = i + dy * w + dx; if (on[j]) { on[j] = 0; piece.push(j) } }
      }
      if (Math.hypot(x1 - x0, y1 - y0) > stroke * 1.5) for (const i of piece) mid0[i] = 0
    }
    let mid = distances(mid0, w, h)
    // evened out a little, so the tube has no steps in it
    const R = 3
    for (const [step, line, n, m] of [[1, w, w, h], [w, 1, h, w]]) {
      const next = new Float64Array(all)
      for (let j = 0; j < m; j++) {
        let sum = 0
        const at = (k) => mid[j * line + Math.min(n - 1, Math.max(0, k)) * step]
        for (let k = -R; k <= R; k++) sum += at(k)
        for (let k = 0; k < n; k++) { next[j * line + k * step] = sum / (2 * R + 1); sum += at(k + R + 1) - at(k - R) }
      }
      mid = next
    }
    // a tube cannot turn a sharp corner: its line keeps its distance from the heart of the stroke instead
    const core = stroke * 0.52
    const lies = stroke * 0.15
    const round = new Float64Array(all)
    for (let i = 0; i < all; i++) round[i] = inn[i] > core ? 0 : inn[i] > core - 1 ? (core - inn[i]) ** 2 : 1e20
    distances(round, w, h)
    const field = new Uint16Array(all * 4)
    for (let i = 0; i < all; i++) {
      field[i * 4] = half((out[i] - inn[i]) / ink)
      field[i * 4 + 1] = half(Math.max(0, mid[i] - R * 0.45) / ink)
      field[i * 4 + 2] = half((inn[i] > core ? lies - inn[i] : round[i] - (core - lies)) / ink)
    }
    return { field, deep: deep / ink, stroke: stroke / ink, heart }
  }
}
let desk = null
const waiting = new Map()
function measure(job) {
  if (desk === null) {
    try {
      desk = new Worker(URL.createObjectURL(new Blob([`const measure=(${worker})();onmessage=(e)=>{const r=measure(e.data);postMessage({id:e.data.id,...r},[r.field.buffer])}`], { type: 'text/javascript' })))
      desk.onmessage = (e) => { waiting.get(e.data.id)?.done(e.data); waiting.delete(e.data.id) }
      desk.onerror = () => { desk = false; for (const { job, done } of waiting.values()) done(worker()(job)); waiting.clear() }
    } catch { desk = false }
  }
  if (!desk) return Promise.resolve(worker()(job))
  return new Promise((done) => {
    job.id = waiting.size + Math.random()
    waiting.set(job.id, { job, done })
    desk.postMessage(job)
  })
}

export function word(text) {
  if (!made.has(text)) made.set(text, draw(text))
  return made.get(text)
}

async function draw(text) {
  await document.fonts.load('700 100px "Host Grotesk"', text)
  const c = document.createElement('canvas')
  const x = c.getContext('2d', { willReadFrequently: true })
  // a full stop at the front is left out: the globe itself is the dot
  const dotted = text[0] === '.'
  const lines = (dotted ? text.slice(1) : text).split('\n')
  const set = (size) => {
    x.font = `700 ${size}px "Host Grotesk", system-ui, sans-serif`
    if ('letterSpacing' in x) x.letterSpacing = `${-0.045 * size}px`
    const d = x.measureText('.')
    const each = lines.map((line, i) => {
      const m = x.measureText(line)
      const start = dotted && !i ? d.width + size * 0.02 : m.actualBoundingBoxLeft
      return { line, start, base: i * size * 0.79, left: dotted && !i ? -d.actualBoundingBoxLeft : start - m.actualBoundingBoxLeft, right: start + m.actualBoundingBoxRight, up: m.actualBoundingBoxAscent, down: Math.max(m.actualBoundingBoxDescent, 0) }
    })
    const last = each.at(-1)
    return {
      size, each, left: Math.min(...each.map((e) => e.left)), right: Math.max(...each.map((e) => e.right)),
      up: each[0].up, down: last.base + last.down,
      dot: { x: (d.actualBoundingBoxRight - d.actualBoundingBoxLeft) / 2, y: (d.actualBoundingBoxDescent - d.actualBoundingBoxAscent) / 2, r: (d.actualBoundingBoxRight + d.actualBoundingBoxLeft) / 2 },
    }
  }
  let m = set(200)
  m = set((200 * INK) / (m.right - m.left))
  const inkW = m.right - m.left
  const inkH = m.up + m.down
  const w = Math.ceil(inkW + ROOM * 2)
  const h = Math.ceil(inkH + ROOM * 2)
  c.width = w
  c.height = h
  set(m.size)
  const glyphs = []
  for (const e of m.each) {
    const [ox, oy] = [ROOM - m.left + e.start, ROOM + m.up + e.base]
    x.fillText(e.line, ox, oy)
    // where each letter stands, so they can come and go one by one
    for (let i = 0; i < e.line.length; i++) {
      const g = x.measureText(e.line[i])
      const at = ox + x.measureText(e.line.slice(0, i)).width
      const [l, r, t, b] = [at - g.actualBoundingBoxLeft, at + g.actualBoundingBoxRight, oy - g.actualBoundingBoxAscent, oy + g.actualBoundingBoxDescent]
      glyphs.push([((l + r) / 2 - w / 2) / inkW, ((t + b) / 2 - h / 2) / inkW, (r - l) / 2 / inkW, (b - t) / 2 / inkW])
    }
  }
  const px = x.getImageData(0, 0, w, h).data
  const alpha = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) alpha[i] = px[i * 4 + 3]
  const { field, deep, stroke, heart } = await measure({ alpha, w, h, ink: inkW })
  const cx = m.left + inkW / 2
  const cy = (m.down - m.up) / 2
  known[text] = {
    size: [w / inkW, h / inkW],
    tall: inkH / inkW,
    deep,
    stroke,
    glyphs,
    // where the globe goes: the full stop, or else out of sight in the thickest part of a letter
    dot: dotted
      ? { x: (m.dot.x - cx) / inkW, y: (m.dot.y - cy) / inkW, r: m.dot.r / inkW }
      : { x: ((heart % w) - w / 2) / inkW, y: (Math.floor(heart / w) - h / 2) / inkW, r: deep * 0.8 },
  }
  return { field, w, h }
}
