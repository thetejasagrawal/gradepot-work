// The top of the Chef-1 page: four sentences, four dishes, and seven bowls anyone can reach into. It tells the
// kitchen what to do as the page is scrolled, keeps a button over every bowl, and lets the site's light in and out.
import { createKitchen } from './kitchen'
import { createDoor } from './door'
import { DISHES, OPENING, CLOSING, taste } from './dishes'
import { clamp } from '../shared/fig'
import { glide } from '../../track'
import table from './table.json'

const STARTS = [-9, 0.12, 0.30, 0.48, 0.66, 0.845]      // where each of the words in #top begins
// From another page the site's light stands in for the pan until the table has come in over it. Seconds: that takes so
// long, the table starts to come in when so much is left (the light is as good as at rest), and it takes this long
const WAY = 1.7, LAY = 0.85, SETTLE = 0.45

export function cooking({ $, $$, state, view, through, calm, signal, arriving, settled }) {
  const canvas = $('#kitchen')
  let still = false         // no WebGL, or no pictures: the finished still of the table shows instead
  const fail = () => { still = true; canvas.parentElement.classList.add('is-still') }
  const k = createKitchen(canvas, { base: '/kitchen/', table, signal, calm, settled, fail })
  if (import.meta.env.MODE !== 'production') window.__kitchen = k      // for art/kitchen/still.mjs
  const pan = createDoor(k, table)
  const buttons = $$('#chef-bowls button')
  let part = -1
  let byHand = 0
  const relight = () => {
    if (signal.aborted) return
    const base = part <= 0 ? OPENING : part > DISHES.length ? CLOSING : DISHES[part - 1].light
    k.light(byHand ? taste(k.weights(), base, clamp(byHand * 0.55)) : base)
  }
  const pinch = (i) => {
    const now = performance.now()
    if (now - (buttons[i].at || -1e4) < 650) return
    buttons[i].at = now
    byHand++
    k.pinch(i, { size: 0.46 + Math.random() * 0.16 })
    setTimeout(relight, calm ? 0 : 640)
  }
  buttons.forEach((b, i) => {
    const on = { signal }
    b.addEventListener('pointerenter', (e) => { k.over(i); if (e.pointerType === 'mouse') pinch(i) }, on)
    b.addEventListener('pointerleave', () => k.over(-1), on)
    b.addEventListener('focus', () => k.over(i), on)
    b.addEventListener('blur', () => k.over(-1), on)
    b.addEventListener('click', () => { buttons[i].at = Math.min(buttons[i].at || 0, performance.now() - 400); pinch(i) }, on)
  })
  k.fill([[6, 0.8, [0.1, 0.1]], [0, 0.62, [-0.35, 0.2]], [1, 0.5, [0.3, -0.25]], [2, 0.36, [-0.1, -0.3]]])
  k.look(0.5, 0.5, 1.02, true)
  // from another page the light comes to rest in the pan: only the pan is lit at first, then the rest of the table
  if (arriving) {
    k.light(CLOSING, true)
    settled.then(relight)
  } else relight()
  let bare = arriving ? WAY : 0
  const cook = (n) => {
    byHand = 0
    if (n >= 1 && n <= DISHES.length) DISHES[n - 1].pinches.forEach(([i, size, at], j) => k.pinch(i, { size, at, wait: calm ? 0 : j * 0.26 }))
    relight()
  }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') k.aim((e.clientX / view.w) * 2 - 1, (e.clientY / view.h) * 2 - 1) }, { signal, passive: true })
  let laid = ''
  const door = () => (still || through('top') > 1 ? null : pan())
  const layButtons = () => {
    const key = k.where()
    if (key === laid) return
    laid = key
    buttons.forEach((b, i) => {
      const { at, r } = k.bowls[i]
      const [x, y] = k.spot(...at), R = k.size(r)
      b.style.transform = `translate3d(${(x - 50).toFixed(1)}px, ${(y - 50).toFixed(1)}px, 0) scale(${(R / 50).toFixed(3)})`
      b.style.setProperty('--un', (50 / R).toFixed(3))
    })
  }
  const frame = (now, ms) => {
    const p = through('top')
    if (still || p > 1.3) return
    if (k.ready() && bare <= LAY) canvas.classList.add('is-laid')
    if (bare > 0 && p <= 1) {
      const { place, palette, ...rest } = pan()
      glide(place, place, 1, view, state)
      Object.assign(state, rest)
      state.palette.set(palette)
      bare = Math.max(k.ready() ? 0 : SETTLE, bare - ms / 1000)
    }
    const n = STARTS.findLastIndex((s) => p >= s)
    if (n !== part) { const first = part < 0; part = n; if (!first || n > 0) cook(n) }
    // a slow push in, and the light going out as the table is left behind
    k.look(0.5 + 0.02 * clamp(p), 0.5, 1.02 + 0.09 * clamp(p))
    k.shade(view.narrow ? 0.86 : 0.66, 1 - clamp((p - 0.965) / 0.12))
    k.frame(ms)
    layButtons()
  }
  return { frame, door }
}
