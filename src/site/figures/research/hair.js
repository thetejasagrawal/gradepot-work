// Hair against an evening sky, very close. The hair is drawn; how bright the sky is at each step outward from it was
// read off the engine: with a rough mask, and with one that follows the hair (public/data/research-results.json, edge).
// Three still layers (the sky with each mask, and the head), painted once, in pieces between frames. Only
// their opacity ever moves, so they cost nothing while they are on the screen. The measured section is edge.js.
import { clamp, mix, ease } from '../shared/fig'
import { pieces } from '../../later'

export const headAt = ({ w, h, narrow }) => (narrow
  ? { narrow, x: w * 0.42, y: h * 0.93, r: Math.min(h * 0.17, w * 0.30), step: w * 0.021 }
  : { narrow, x: w * 0.70, y: h * 0.89, r: h * 0.255, step: h * 0.0095 })
// never quite round: the edge of the curls, as a share of the head's size
export const rough = (a) => 1 + 0.016 * Math.sin(a * 3 + 1) + 0.007 * Math.sin(a * 7 + 2)

// box: where the layers live. Returns { pick(0 rough or 1 fine), show(0 to 1) }
export function hairLayers(box, data, { signal, calm }) {
  const [coarse, fine, head] = [0, 1, 2].map(() => box.appendChild(document.createElement('canvas')))
  fine.style.opacity = 0
  let shape = '', turn = 0, on = 0, ready = false, shown = -1

  function* paint(w, h) {
    let chance = 7
    const random = () => { chance = (chance * 16807) % 2147483647; return chance / 2147483647 }
    const { narrow, x: cx, y: cy, r: R, step: pixel } = headAt({ w, h, narrow: w / h < 0.95 })
    // a head of curls from behind, never quite round, and shoulders
    const edge = (a) => R * rough(a)
    const body = { y: h * 1.09, w: R * 2.15, h: R * 0.78 }
    const away = (x, y) => {                                    // how far a place is from the nearest of the two
      const dx = x - cx, dy = y - cy, a = Math.atan2(dy, dx)
      const u = dx / body.w, v = (y - body.y) / body.h, k = Math.hypot(u, v)
      const shoulder = k > 0 ? (Math.hypot(dx, y - body.y) * (k - 1)) / k : -9
      return Math.min(Math.hypot(dx, dy) - edge(a), shoulder)
    }
    // the two skies. Only their brightness near the hair is a measurement
    const ratio = Math.min(1, 900 / w), W = Math.round(w * ratio), H = Math.round(h * ratio)
    const step = pixel * ratio                                // one pixel of the test, on this drawing
    const far = data.edge[data.edge.length - 1][2]
    const pens = [coarse, fine].map((cv) => { cv.width = W; cv.height = H; const g = cv.getContext('2d'); return { g, img: g.createImageData(W, H) } })
    for (let y = 0; y < H; y++) {
      const t = y / H
      for (let x = 0; x < W; x++) {
        const d = away(x / ratio, y / ratio)
        const f = clamp((d * ratio) / step + 1, 1, 15), k = Math.min(14, Math.floor(f)), m = ease(f - k)
        const low = Math.exp(-((d / (h * 0.40)) ** 2))
        const r = 0.10 + 0.50 * t * t + 0.42 * low, g = 0.05 + 0.10 * t + 0.27 * low * low, b = 0.20 + 0.22 * t - 0.05 * low
        const at = (y * W + x) * 4
        // half a step of noise, so the sky does not band
        const n = random() - 0.5
        for (let q = 0; q < 2; q++) {
          const s = mix(data.edge[k][q + 1], data.edge[k + 1][q + 1], m) / far, over = Math.max(0, s - 1) * 1.5, px = pens[q].img.data
          px[at] = 255 * (r * s + over * 0.62) + n
          px[at + 1] = 255 * (g * s + over * 0.66) + n
          px[at + 2] = 255 * (b * s + over * 0.62) + n
          px[at + 3] = 255
        }
      }
      if (y % 6 === 5) yield
    }
    for (const { g, img } of pens) { g.putImageData(img, 0, 0); yield }
    // the head and its curls
    const dpr = Math.min(devicePixelRatio || 1, 2)
    head.width = Math.round(w * dpr); head.height = Math.round(h * dpr)
    const g = head.getContext('2d')
    g.scale(dpr, dpr)
    g.fillStyle = '#07040a'
    g.beginPath()
    for (let a = 0; a < Math.PI * 2; a += 0.02) g.lineTo(cx + Math.cos(a) * (edge(a) - 5), cy + Math.sin(a) * (edge(a) - 5))
    g.fill()
    g.beginPath(); g.ellipse(cx, body.y, body.w, body.h, 0, 0, 7); g.fill()
    g.fillRect(cx - R * 0.42, cy, R * 0.84, h - cy)
    g.lineCap = 'round'
    // curls: short springs of hair, most of them inside the edge, some standing out from it
    const many = narrow ? 1500 : 2600, size = narrow ? 0.62 : 1
    for (let i = 0; i < many; i++) {
      const a = random() * Math.PI * 2
      let x = cx + Math.cos(a) * (edge(a) - 13 * size + 17 * size * random() ** 2), y = cy + Math.sin(a) * (edge(a) - 13 * size + 17 * size * random() ** 2)
      let way = a + (random() - 0.5) * 2.4
      const bend = (random() < 0.5 ? -1 : 1) * (0.42 + random() * 0.5), stride = (1.5 + random() * 2.2) * size
      g.strokeStyle = random() < 0.12 ? 'rgb(120 58 48 / 0.5)' : '#07040a'
      g.lineWidth = (0.6 + random() * 0.9) * (narrow ? 0.8 : 1)
      g.beginPath(); g.moveTo(x, y)
      for (let k = 0; k < 16; k++) { way += bend; x += Math.cos(way) * stride + Math.cos(a) * 0.55 * size; y += Math.sin(way) * stride + Math.sin(a) * 0.55 * size; g.lineTo(x, y) }
      g.stroke()
      if (i % 40 === 39) yield
    }
  }

  async function start(w, h) {
    const key = `${w} ${h}`
    if (!w || !h || key === shape) return
    shape = key
    const mine = ++turn, work = paint(w, h), rest = pieces(signal)
    while ((await rest()) && mine === turn) if (work.next().done) { ready = true; return }
  }
  let wait = 0
  const seen = new ResizeObserver(([e]) => { clearTimeout(wait); wait = setTimeout(() => start(Math.round(e.contentRect.width), Math.round(e.contentRect.height)), shape ? 160 : 0) })
  seen.observe(box)
  signal.addEventListener('abort', () => seen.disconnect())
  if (calm) fine.style.transition = 'none'
  return {
    pick(v) { if (v !== on) fine.style.opacity = on = v },
    show(v) {
      const k = ready ? Math.round(v * 200) / 200 : 0
      if (k === shown) return
      shown = k
      box.style.opacity = k
      box.style.visibility = k ? 'visible' : 'hidden'
    },
  }
}
