import { P, keys, horizon, clamp } from '../track'
import { cooking } from '../figures/chef/cooking'
import { shot, point, put, ray } from '../figures/chef/look'
import { learning } from '../figures/chef/learn'
import { curves } from '../figures/chef/curves'
import { sheet, framesIn } from '../figures/chef/frames'

const low = (top) => horizon(top, 0.7)
const NONE = { lit: 0, air: 0, color: 0, palette: P.dusk }
const KEYS = keys([
  { in: 'top', at: 0, place: low(1.3), ...NONE },
  { in: 'fault', at: 1, place: low(1.3), ...NONE },
  { in: 'learn', at: 0.2, place: low(1.12), palette: P.dusk, light: [0, 0.8, -0.4] },
  { in: 'learn', at: 0.85, place: low(1.10), palette: P.bloom, light: [0, 0.8, -0.4] },
  { in: 'cameras', at: 0.2, place: low(1.3), ...NONE },
  { in: 'cameras', at: 0.9, place: low(1.3), ...NONE },
  { in: 'sizes', at: 0.2, place: low(1.2), palette: P.dusk, light: [0, 0.8, -0.4], lit: 0.5, air: 0.4 },
  { in: 'sizes', at: 0.9, place: low(1.04), palette: P.ice, light: [0, 0.8, -0.4] },
  { in: 'end', at: 0, place: horizon(0.56, 0.72), palette: P.ice, light: [0, 0.82, -0.42], air: 1.2 },
])

export default function models(ctx) {
  const kitchen = cooking(ctx)
  const parts = [kitchen.frame, questions(ctx), fault(ctx)]
  learning(ctx.$('#chef-learn'), ctx)
  curves(ctx.$('#chef-curves'), ctx.$('#chef-stops'), ctx)
  sizes(ctx)
  return {
    keys: KEYS,
    door: kitchen.door,
    comes: 0.5,                       // the words; the table follows when the light is as good as at rest in the pan
    frame: (now, ms) => { for (const p of parts) p(now, ms) },
  }
}

// ---- Ten questions: one picture at a time, and a line of light to the place each question is about --------------
// which picture, where in it (0 to 1), how close the camera goes
const PLACES = [
  [0, 0.686, 0.335, 1.5], [0, 0.325, 0.50, 1.18], [0, 0.865, 0.50, 1.25], [0, 0.522, 0.60, 1.22], [0, 0.628, 0.115, 1.7],
  [1, 0.565, 0.44, 1.35], [2, 0.36, 0.17, 1.12], [2, 0.80, 0.42, 1.0], [3, 0.44, 0.60, 1.05], [3, 0.115, 0.66, 1.25],
]
const REST = 0.10, LAST = 0.985
function questions({ $, $$, view, through, calm, signal }) {
  const pin = $('#ten .pin'), pics = $$('#ten img'), dark = $('#ten .chef-dark')
  const line = ray($('#ten-ray'), { signal, calm })
  const words = $$('#ten [data-on]')
  const cams = pics.map(() => ({ x: 0, y: 0, k: 0 })), goal = {}
  let at = -2, tops = [], laid = '', shown = -1, spot = null, w = 0
  const measure = () => { tops = words.map((el) => el.offsetHeight); laid = '' }
  const look = new ResizeObserver(measure)
  look.observe(pin)
  for (const el of words) look.observe(el)
  signal.addEventListener('abort', () => look.disconnect())
  const from = (n) => { const e = Math.max(20, Math.min(44, view.w * 0.028)); return [e, view.h - view.h * (view.narrow ? 0.10 : 0.09) - (tops[n + 1] || 80) - (view.narrow ? 22 : 34)] }
  return (now, ms) => {
    const p = through('ten')
    if (p < -0.6 || p > 1.4) return
    const n = p < REST ? -1 : Math.min(9, Math.floor(((p - REST) / (LAST - REST)) * 10))
    const q = PLACES[Math.max(0, n)], [pic, u, v, zoom] = q
    const wide = !view.narrow
    const fresh = n !== at || w !== view.w + view.h
    if (pic !== shown) { shown = pic; pics.forEach((el, i) => el.classList.toggle('is-on', i === pic)) }
    // each picture has its own camera; the ones out of sight wait where they will be needed
    const e = calm || w !== view.w + view.h ? 1 : 1 - Math.exp(-ms / 420)
    const cam = cams[pic]
    shot(pics[pic], view, n < 0 ? { u: wide ? 0.5 : 0.62, v: 0.45, zoom: 1 } : { u, v, zoom: wide ? zoom : Math.max(1, zoom * 0.86), x: wide ? 0.66 : 0.56, y: wide ? 0.38 : 0.36 }, goal)
    const jump = !cam.k ? 1 : e
    for (const c of ['x', 'y', 'k']) cam[c] += (goal[c] - cam[c]) * jump
    const key = `${pic},${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.k.toFixed(4)}`
    if (key !== laid || fresh) {
      laid = key
      put(pics[pic], cam)
      if (n >= 0) {
        spot = point(pics[pic], cam, u, v)
        dark.style.transform = `translate3d(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px, 0)`
        if (!fresh) line.move(...from(n), ...spot)
      }
    }
    if (fresh) {
      w = view.w + view.h
      at = n
      pin.classList.toggle('is-asking', n >= 0)
      if (n >= 0) line.to(...from(n), ...spot)
      else line.off()
    }
  }
}

// ---- Fault or choice: close on the face, then back to see the room ------------------------------------------------
function fault({ $, $$, view, through, calm, signal }) {
  const room = $('#chef-room'), pic = $('#chef-room img'), pin = $('#fault .pin')
  const [dark, lift] = $$('#chef-choice button')
  const choose = (up) => { pin.classList.toggle('is-lifted', up); lift.setAttribute('aria-pressed', up); dark.setAttribute('aria-pressed', !up) }
  dark.addEventListener('click', () => choose(false), { signal })
  lift.addEventListener('click', () => choose(true), { signal })
  const near = {}, far = {}, cam = { x: 0, y: 0, k: 0 }
  let laid = '', mended = null
  return () => {
    const p = through('fault')
    if (p < -0.6 || p > 1.6) return
    const narrow = view.narrow
    shot(pic, view, { u: 0.655, v: 0.27, zoom: narrow ? 1.35 : 2.15, x: narrow ? 0.5 : 0.69, y: narrow ? 0.36 : 0.47 }, near)
    shot(pic, view, { u: 0.60, v: 0.5, zoom: narrow ? 1 : 1.02, x: narrow ? 0.5 : 0.62, y: 0.5 }, far)
    let t = clamp((p - 0.42) / 0.20)
    t = t * t * (3 - 2 * t)
    const drift = 1 + 0.03 * clamp(p / 0.42) * (1 - t)
    cam.k = near.k * (far.k / near.k) ** t * drift            // a zoom is even when its steps are equal ratios
    const s = near.k === far.k ? t : (cam.k / drift - near.k) / (far.k - near.k)
    cam.x = near.x + (far.x - near.x) * s - view.w * 0.66 * (drift - 1)
    cam.y = near.y + (far.y - near.y) * s - view.h * 0.45 * (drift - 1)
    const key = `${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.k.toFixed(4)}`
    if (key !== laid) { laid = key; put(room, cam) }
    const now = p > 0.25
    if (now !== mended) pin.classList.toggle('is-mended', (mended = now))
  }
}

// ---- Sizes: the frames light up for whichever size is being read --------------------------------------------------
function sizes({ $, $$, calm, signal, loadPhoto }) {
  const frames = sheet($('#chef-frames'), { signal, calm, loadPhoto })
  const buttons = $$('#chef-sizes button'), gb = [0.6, 1.4, 2.7]
  let own = false
  const pick = (i) => { buttons.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); frames.show(framesIn(gb[i])) }
  buttons.forEach((b, i) => {
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { own = true; pick(i) } }, { signal })
    b.addEventListener('focus', () => { own = true; pick(i) }, { signal })
    b.addEventListener('click', () => { own = true; pick(i) }, { signal })
  })
  // left alone, it counts up once: the smallest, the middle one, the largest
  let timers = []
  const look = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return
    look.disconnect()
    timers = calm ? [setTimeout(() => pick(2), 0)] : [1, 2].map((i) => setTimeout(() => own || pick(i), 1200 + i * 1700))
  }, { threshold: 0.35 })
  look.observe($('#chef-frames'))
  signal.addEventListener('abort', () => { look.disconnect(); timers.forEach(clearTimeout) })
}
