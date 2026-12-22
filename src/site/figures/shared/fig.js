// The drawings on the pages: graphs, scopes, dials. A figure is a canvas that draws itself only
// while it can be seen, on one shared clock, and stops when nothing in it is moving.
//
//   figure(canvas, (c, f) => { ... }, { signal, calm })
//     c        the 2D context, already scaled, so everything is in CSS pixels
//     f.w f.h  its size        f.t   seconds it has been on screen       f.dt  seconds since the last frame
//     f.seen   0 to 1, once, as it arrives (eased)
//     f.hand   { x, y, on }    the pointer over it, in pixels; `on` eases between 0 and 1
//     f.of     anything the page wants to keep on it
//   Return false from the drawing to let it rest: it wakes by itself on resize, arrival or the pointer,
//   or when the page calls the returned wake().
const awake = new Set()
let running = false
let last = 0
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
  last = now
  for (const f of awake) f.run(dt)
  if (awake.size) requestAnimationFrame(tick)
  else running = false
}
const start = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick) } }

export const ease = (t) => t * t * (3 - 2 * t)
export const out = (t) => 1 - (1 - t) ** 4
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a, b, t) => a + (b - a) * t
export const span = (v, a, b) => clamp((v - a) / (b - a))      // how far v is from a to b
export const scale = (a, b, c, d) => (v) => c + ((v - a) / (b - a)) * (d - c)

export function figure(canvas, draw, { signal, calm = false, arrive = 1.5 } = {}) {
  const c = canvas.getContext('2d')
  const f = { w: 0, h: 0, t: 0, dt: 0, seen: 0, hand: { x: 0, y: 0, on: 0 }, of: {}, canvas, calm }
  let visible = false
  let come = 0
  let over = false
  let dpr = 1
  const wake = () => { if (visible && f.w) { awake.add(f); start() } }
  f.run = (dt) => {
    f.dt = dt
    f.t += calm ? 0 : dt
    come = calm ? 1 : Math.min(1, come + dt / arrive)
    f.seen = out(come)
    f.hand.on += ((over ? 1 : 0) - f.hand.on) * Math.min(1, dt * 9)
    if (Math.abs((over ? 1 : 0) - f.hand.on) < 0.004) f.hand.on = over ? 1 : 0
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, f.w, f.h)
    const more = draw(c, f)
    if ((more === false || calm) && come >= 1 && (f.hand.on === 0 || f.hand.on === 1)) awake.delete(f)
  }
  const size = new ResizeObserver(([e]) => {
    const { width, height } = e.contentRect
    dpr = Math.min(devicePixelRatio || 1, 2)
    f.w = width
    f.h = height
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    wake()
  })
  const look = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    visible ? wake() : awake.delete(f)
  }, { rootMargin: '-6% 0px' })
  size.observe(canvas)
  look.observe(canvas)
  const on = { signal, passive: true }
  canvas.addEventListener('pointermove', (e) => { f.hand.x = e.offsetX; f.hand.y = e.offsetY; over = true; wake() }, on)
  canvas.addEventListener('pointerdown', (e) => { f.hand.x = e.offsetX; f.hand.y = e.offsetY; over = true; wake() }, on)
  for (const n of ['pointerleave', 'pointercancel']) canvas.addEventListener(n, () => { over = false; wake() }, on)
  signal?.addEventListener('abort', () => { size.disconnect(); look.disconnect(); awake.delete(f) })
  document.fonts?.ready.then(wake)
  return { wake, f }
}

// ---- Light. Never use shadowBlur or ctx.filter: they are slow. A glow is the same line laid three times.
export function glow(c, path, color, wide = 2, power = 1) {
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = color
  c.globalCompositeOperation = 'lighter'
  for (const [w, a] of [[wide * 9, 0.045], [wide * 4.5, 0.10], [wide * 2.2, 0.20]]) {
    c.lineWidth = w
    c.globalAlpha = a * power
    c.stroke(path)
  }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.lineWidth = wide
  c.stroke(path)
  c.restore()
}
// A point of light
export function lamp(c, x, y, r, color, power = 1) {
  c.save()
  c.fillStyle = color
  c.globalCompositeOperation = 'lighter'
  for (const [k, a] of [[4.2, 0.06], [2.6, 0.12], [1.6, 0.25]]) { c.globalAlpha = a * power; c.beginPath(); c.arc(x, y, r * k, 0, 7); c.fill() }
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
  c.restore()
}
export function line(points, closed = false) {
  const p = new Path2D()
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)))
  if (closed) p.closePath()
  return p
}
// Words on a figure: the page's own face, in sentence case, few of them
export function write(c, text, x, y, { size = 15, align = 'left', base = 'alphabetic', alpha = 0.72, weight = 450, color = '#fff' } = {}) {
  c.save()
  c.font = `${weight} ${size}px 'Host Grotesk', system-ui, sans-serif`
  c.textAlign = align
  c.textBaseline = base
  c.globalAlpha *= alpha
  c.fillStyle = color
  c.letterSpacing = '-0.01em'
  c.fillText(text, x, y)
  c.restore()
}

// ---- Color
export const decode = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
export const encode = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
export function toOklab(r, g, b) {           // display rgb 0-1 in, [L, a, b] out
  r = decode(r); g = decode(g); b = decode(b)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
export function fromOklab(L, a, b) {         // [L, a, b] in, display rgb 0-1 out (not clipped)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [encode(Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)), encode(Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)), encode(Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s))]
}
export const oklch = (l, ch, h, a = 1) => `oklch(${l} ${ch} ${h} / ${a})`
export const rgb = ([r, g, b], a = 1) => `rgb(${clamp(r) * 255} ${clamp(g) * 255} ${clamp(b) * 255} / ${a})`
