import { P, keys, horizon, iris, lettersAt, dotOf, clamp, oklab } from '../track'
import { tables } from '../tables'
import { SHOTS, small, tall } from '../pictures'
import { COOKS, saveCook } from '../looks'
import { figure, ease, span } from '../figures/shared/fig'
import { readPicture } from '../figures/shared/scopes'
import { grays, drawGrays, tones, drawTones } from '../looks/curves'
import { cloudOf, drawCloud, wheelOf, drawWheel, moonsOf, drawMoons } from '../looks/rounds'

// Each look opens out of the light as it was shot, is graded as you scroll, and then draws back a little to make
// room for one drawing of what the look does. The canvas moves the picture; once it lies still, the same picture as
// an <img> takes over at full sharpness, in exactly the same place.
const LEN = { wide: 3.7, tall: 3 }                            // screens a section takes: the same as in looks.css
const GRADE = [0.08, 0.32]                                   // where the look comes in
const BACK = [0.49, 0.61]                                    // where the picture draws back
const FIG = [0.575, 0.985]                                   // while the drawing is there

// The picture's box: `s` of its full size, with its middle at x, y (shares of the screen).
// On a tall screen it is an upright picture at the top, as tall as the name under it leaves room for, and draws back to
// less than a third of the screen, under the bar. There everything goes by `screen`: the screen while the phone's own bars are out
let screen = 1
const high = ({ w }) => Math.min(w * 1.45, screen - Math.max(200, screen * 0.21))
const BAR = 80
const full = ({ w, h, narrow }) => (narrow
  ? { x: w / 2, y: high({ w }) / 2, w: w / 2, h: high({ w }) / 2, c: w * 0.05, r: w * 0.5, square: 1 }
  : { x: w / 2, y: h / 2, w: w / 2, h: h / 2, c: Math.min(w, h) * 0.035, r: Math.min(w, h) * 0.62, square: 1 })
const back = (x, y, s) => (view) => {
  const f = full(view)
  const k = view.narrow ? (screen * 0.3) / high(view) : s
  return { ...f, x: view.w * (view.narrow ? 0.5 : x), y: view.narrow ? BAR + f.h * k : view.h * y, w: f.w * k, h: f.h * k, c: f.c * k, r: f.r * (0.35 + 0.65 * k) }
}
// The light round each picture is made of that picture's own colors, shadow to highlight, as [lightness, chroma, hue]
const paints = (...list) => new Float32Array(list.flatMap(oklab))
const LOOKS = [
  { id: 'sodium', rest: back(0.695, 0.385, 0.54), palette: paints([0.10, 0.03, 240], [0.32, 0.07, 236], [0.50, 0.09, 230], [0.70, 0.14, 60], [0.83, 0.13, 74], [0.96, 0.05, 88]) },
  { id: 'golden', rest: back(0.5, 0.5, 1), palette: paints([0.12, 0.03, 60], [0.36, 0.07, 55], [0.58, 0.11, 60], [0.76, 0.12, 68], [0.88, 0.08, 80], [0.97, 0.03, 92]) },
  { id: 'silver', rest: back(0.5, 0.5, 1), palette: paints([0.10, 0.004, 240], [0.34, 0.008, 240], [0.54, 0.010, 240], [0.72, 0.010, 235], [0.86, 0.008, 230], [0.97, 0.003, 230]) },
  { id: 'editorial', rest: back(0.67, 0.5, 0.6), palette: paints([0.12, 0.01, 200], [0.40, 0.03, 210], [0.62, 0.035, 205], [0.80, 0.03, 190], [0.92, 0.015, 170], [0.98, 0.005, 120]) },
  { id: 'emerald', rest: back(0.33, 0.5, 0.6), palette: paints([0.10, 0.04, 175], [0.32, 0.09, 168], [0.52, 0.13, 162], [0.70, 0.15, 158], [0.82, 0.14, 78], [0.96, 0.07, 88]) },
]
// on a tall screen the word stands higher, and the five names are under it
const wide = lettersAt(0.455, 0.91, 0.56)
const letters = (view) => (view.narrow ? { ...wide(view), y: screen * 0.265 } : wide(view))
const WORD = { place: dotOf('looks', letters), letters, say: 'looks', word: 1, photo: 1, palette: P.bloom, air: 0.9 }
// between two pictures there is only this: the dark, and a ring of light round it
const ring = (palette) => ({ place: iris(0.17), palette, eclipse: 1, air: 1.6 })
const between = (len) => -0.5 / (len - 1)                    // half a screen before a section fills it
const FIRST = 0.35                                            // the first ring comes a little sooner, in screens after the word

const keysFor = (len) => keys([
  { in: 'top', at: 0, ...WORD },
  { in: 'top', at: 0.45, ...WORD },
  // the letters go dark and only the dot is left, which comes to the middle as a ring
  { in: 'top', at: 0.95, letters, say: 'looks', ...ring(P.bloom), place: dotOf('looks', letters) },
  { in: 'top', at: 1 + FIRST, letters, say: 'looks', ...ring(LOOKS[0].palette) },
  ...LOOKS.flatMap(({ id, palette, rest }, i) => [
    ...(i ? [{ in: id, at: between(len), ...ring(palette) }] : []),
    { in: id, at: 0, place: full, palette, photo: 1, air: 0.5 },
    { in: id, at: BACK[0], place: full, palette, photo: 1, air: 0.5 },
    { in: id, at: BACK[1], place: rest, palette, photo: 1, air: 0.9 },
    { in: id, at: 1, place: rest, palette, photo: 1, air: 0.9 },
  ]),
  { in: 'end', at: 0, place: horizon(0.60, 0.72), palette: P.bloom, light: [0, 0.82, -0.42], air: 1.2 },
])
const KEYS = { wide: keysFor(LEN.wide), tall: keysFor(LEN.tall) }

export default function looks(ctx) {
  const { $, $$, state, globe, view, through, usePhotos, loadPhoto, calm, settled, signal } = ctx
  globe?.setWord('looks')
  const shots = LOOKS.map(({ id }) => SHOTS[id])

  // For the canvas: 0 to 4 are the graded pictures, 5 to 9 the same as shot. Each is fetched when it is about to be needed
  let upright = null
  let there = []
  const main = $('#main')
  function bring(n) {
    if (there[n] !== undefined) return
    const now = there
    const { graded, shot } = shots[n % 5]
    now[n] = false
    const list = []
    // at full size only for the letters, and only where the screen has the points to show it
    const sharp = n < 5 && view.w * devicePixelRatio > 1500 ? graded : small(n < 5 ? graded : shot)
    list[n] = upright ? tall(n < 5 ? graded : shot) : sharp
    usePhotos(list)[n].then(() => { now[n] = true }, () => { now[n] = undefined })
  }
  function choose() {
    upright = view.narrow
    there = []
    bring(0)
  }
  choose()
  // on the way here only the picture in the letters is needed: the rest waits until the light has arrived
  let arrived = false
  settled.then(() => { arrived = true })
  // in the letters the graded pictures follow one another, each once the next has come
  const turn = { k: 0, since: 0 }
  const names = $$('.looks-five a')
  names[0].classList.add('is-shown')
  function inLetters(now) {
    if (!arrived || !turn.since) turn.since = now
    const next = (turn.k + 1) % 5
    const t = calm ? 0 : (now - turn.since - 1700) / 1700
    if (t > -0.5) bring(next)
    if (t > 0 && !there[next]) turn.since = now - 1700
    state.pics[0] = turn.k
    state.pics[1] = next
    state.pics[2] = clamp(t)
    if (t >= 1) {
      Object.assign(turn, { k: next, since: now })
      names.forEach((a, i) => a.classList.toggle('is-shown', i === next))
    }
  }

  const stage = LOOKS.map(({ id }) => {
    const box = $(`#looks-${id}`)
    const [shot, graded] = $$('img', box)
    return { box, graded, dark: $('i', box), pictures: $$('picture', box), there: [shot, graded], loaded: false, seen: -1, g: -1, dim: -1 }
  })
  function load(it) {
    it.loaded = true
    for (const p of it.pictures) for (const el of p.children) el.srcset = el.dataset.srcset
  }

  // ---- The drawings
  const read = async (i) => Promise.all([shots[i].shot, shots[i].graded].map((path, k) => loadPhoto(upright ? tall(path) : k ? path : small(path)).then((b) => readPicture(b, i === 2 ? 132 : 96))))
  const DRAW = [
    [async () => grays(await tables(), 0), drawGrays],
    [async () => tones(...await read(1)), drawTones],
    [async () => cloudOf(...await read(2)), drawCloud],
    [async () => wheelOf(await tables(), 3), drawWheel],
    [async () => moonsOf(shots[4].five), drawMoons],
  ]
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 60))
  const figs = $$('.looks-fig canvas').map((canvas, i) => {
    const it = { on: 0, want: 0, g: 1, data: null, asked: false }
    const { wake } = figure(canvas, (c, f) => {
      if (!it.data) return false
      it.on = calm ? it.want : clamp(it.on + (it.want ? f.dt / 2.6 : -f.dt / 0.4))
      if (it.on > 0) DRAW[i][1](c, f, it.data, it.g, it.on)
      return (i === 4 && it.on > 0) || it.on !== it.want
    }, { signal, calm, arrive: 0.01 })
    it.wake = wake
    it.ask = () => {
      it.asked = true
      idle(() => DRAW[i][0]().then((d) => { it.data = d; wake() }, () => { it.asked = false }))
    }
    return it
  })

  // ---- Seeing it as it was shot, for as long as you hold: the button, its keys, or the picture itself
  const raw = LOOKS.map(() => ({ on: false, shown: 0 }))
  const hold = (i, on) => { raw[i].on = on; $$('[data-raw]')[i].setAttribute('aria-pressed', String(on)) }
  const letGo = () => { byKey = false; raw.forEach((r, i) => r.on && hold(i, false)) }
  let byKey = false
  $$('[data-raw]').forEach((b, i) => {
    b.addEventListener('pointerdown', () => hold(i, true), { signal })
    b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); byKey = true; hold(i, true) } }, { signal })
    b.addEventListener('keyup', letGo, { signal })
    // leaving the button lets go of a held key, but not of the picture: pressing that is what took the focus away
    b.addEventListener('blur', () => byKey && letGo(), { signal })
    b.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    // a click that comes with no pointer and no key (a switch, or speech) turns it on, and off again
    b.addEventListener('click', (e) => { if (!e.detail && !raw[i].on) { hold(i, true); setTimeout(() => hold(i, false), 2600) } }, { signal })
  })
  $$('.looks-pin').forEach((pin, i) => pin.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && !e.button && !e.target.closest('button, a')) hold(i, true)
  }, { signal }))
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, letGo, { signal })
  $$('[data-get]').forEach((b, i) => b.addEventListener('click', () => saveCook(i), { signal }))

  // An <img> lies over the canvas's picture. Only transform and opacity change, and only when they have to
  function place(it, show, g, dim) {
    const seen = show > 0 ? show : 0
    if (seen !== it.seen) {
      it.box.style.opacity = seen
      if (!seen !== !it.seen || it.seen < 0) it.box.style.visibility = seen ? 'visible' : 'hidden'
      it.seen = seen
    }
    if (!seen) return
    const f = full(view)
    const k = state.w / f.w
    const at = `translate3d(${(state.x - state.w).toFixed(2)}px, ${(state.y - state.h).toFixed(2)}px, 0) scale(${k.toFixed(5)})`
    if (at !== it.at) it.box.style.transform = it.at = at
    if (g !== it.g) it.graded.style.opacity = it.g = g
    if (dim !== it.dim) it.dark.style.opacity = it.dim = dim
  }

  let size = 0
  return {
    get keys() { return view.narrow ? KEYS.tall : KEYS.wide },
    frame(now, ms) {
      if (view.narrow !== upright) { choose(); figs.forEach((f) => { f.asked = false }) }
      if (view.w + view.h !== size) {
        size = view.w + view.h
        screen = $('.looks-pin').offsetHeight
        // the words under an upright picture have to know how tall it is
        if (view.narrow) main.style.setProperty('--looks-h', `${high(view)}px`)
      }
      const len = view.narrow ? LEN.tall : LEN.wide
      state.looks[0] = state.looks[1] = -1
      state.looks[2] = 0

      const p = LOOKS.map(({ id }) => through(id))
      // half a screen before a look begins, the light is only a ring: that is when the pictures change
      let i = p.findLastIndex((v, k) => v >= (k ? between(len) : -(1 - FIRST) / (len - 1)))
      const top = through('top')
      LOOKS.forEach((_, k) => {
        const it = stage[k]
        const near = arrived && p[k] > -1.2 && p[k] < 1.5
        if (near) { bring(k); bring(5 + k) }
        if (near && !it.loaded && (k || top > 0.12 || now - turn.since > 1200)) load(it)
        if (near && !figs[k].asked && p[k] > -0.5) figs[k].ask()
        const r = raw[k]
        if (calm) r.shown = r.on ? 1 : 0
        else r.shown = clamp(r.shown + (r.on ? ms / 260 : -ms / 480))
        const g = ease(span(p[k], ...GRADE)) * (1 - ease(r.shown))
        const ready = it.there.every((img) => img.complete && img.naturalWidth)
        const show = ready && k === i ? Math.min(span(p[k], 0, 0.02), 1 - span(p[k], 0.985, 1)) : 0
        const side = !view.narrow && (k === 1 || k === 2)        // here the drawing lies on the picture itself
        const dim = span(p[k], 0, 0.05) * (1 - (side ? span(p[k], 0.95, 0.985) : span(p[k], 0.47, 0.55)))
        place(it, show, g, dim)
        const fig = figs[k]
        const want = p[k] > FIG[0] && p[k] < FIG[1] ? 1 : 0
        if (want !== fig.want || (g !== fig.g && fig.on > 0)) { fig.want = want; fig.g = g; fig.wake() }
        if (k === i) {
          state.pics[0] = 5 + k
          state.pics[1] = k
          state.pics[2] = g
        }
      })
      if (i < 0) inLetters(now)
    },
  }
}
