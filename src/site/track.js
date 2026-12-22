import { known } from './words'

// Reads what the globe is doing at a point of a page. A page lists keys: each names a section,
// how far through it the page is (0: it has just filled the screen, 1: it is about to leave),
// and the state the globe is in there. Between keys the state blends.

// Palettes run from shadow to highlight, as [lightness, chroma, hue] in OKLCH
const PALETTES = {
  dusk: [[0.1, 0.05, 280], [0.31, 0.16, 285], [0.5, 0.23, 318], [0.64, 0.23, 20], [0.78, 0.165, 58], [0.95, 0.075, 92]],
  ice: [[0.1, 0.04, 262], [0.34, 0.16, 264], [0.54, 0.18, 252], [0.71, 0.13, 218], [0.85, 0.09, 178], [0.96, 0.05, 105]],
  bloom: [[0.13, 0.06, 268], [0.4, 0.19, 274], [0.58, 0.21, 325], [0.71, 0.18, 22], [0.84, 0.13, 72], [0.96, 0.05, 98]],
  meadow: [[0.1, 0.035, 235], [0.33, 0.09, 215], [0.52, 0.13, 160], [0.7, 0.18, 135], [0.84, 0.17, 118], [0.95, 0.08, 105]],
  dye: [[0.12, 0.05, 280], [0.36, 0.17, 268], [0.54, 0.23, 350], [0.64, 0.24, 25], [0.84, 0.17, 88], [0.96, 0.07, 100]],
  plate: [[0.1, 0.03, 260], [0.34, 0.1, 250], [0.52, 0.12, 330], [0.68, 0.13, 40], [0.82, 0.11, 80], [0.95, 0.05, 95]],
  rose: [[0.12, 0.06, 285], [0.36, 0.2, 295], [0.55, 0.27, 328], [0.68, 0.24, 345], [0.82, 0.13, 350], [0.96, 0.04, 20]],
  jade: [[0.1, 0.04, 240], [0.3, 0.09, 220], [0.5, 0.12, 185], [0.7, 0.14, 165], [0.85, 0.12, 125], [0.96, 0.06, 100]],
  corona: [[0.05, 0.02, 280], [0.26, 0.13, 290], [0.52, 0.22, 345], [0.69, 0.2, 38], [0.85, 0.14, 76], [0.98, 0.03, 95]],
  prism: [[0.42, 0.2, 292], [0.55, 0.19, 258], [0.72, 0.15, 190], [0.8, 0.19, 138], [0.86, 0.17, 92], [0.72, 0.21, 40]],
  candy: [[0.62, 0.2, 300], [0.7, 0.2, 340], [0.76, 0.17, 15], [0.84, 0.13, 70], [0.88, 0.12, 120], [0.9, 0.09, 190]],
  night: [[0.09, 0.04, 285], [0.45, 0.26, 285], [0.62, 0.28, 330], [0.7, 0.25, 5], [0.8, 0.17, 200], [0.93, 0.15, 125]],
  dawn: [[0.13, 0.07, 282], [0.42, 0.21, 276], [0.6, 0.24, 335], [0.72, 0.19, 35], [0.86, 0.15, 82], [0.97, 0.045, 105]],
}
// The ground behind everything: three colors that wash into one another
const GROUNDS = {
  night: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
  paper: [[0.965, 0.012, 85], [0.94, 0.028, 70], [0.95, 0.022, 240]],
  club: [[0.13, 0.07, 295], [0.10, 0.05, 265], [0.19, 0.11, 340]],
  sherbet: [[0.90, 0.06, 25], [0.91, 0.055, 330], [0.92, 0.055, 95]],
  mint: [[0.92, 0.06, 165], [0.93, 0.05, 210], [0.94, 0.06, 110]],
  poster: [[0.86, 0.17, 88], [0.83, 0.17, 70], [0.88, 0.17, 100]],
  machine: [[0.11, 0.05, 262], [0.17, 0.09, 255], [0.09, 0.03, 240]],
  ember: [[0.14, 0.05, 30], [0.22, 0.09, 40], [0.11, 0.04, 10]],
  sea: [[0.17, 0.05, 235], [0.24, 0.07, 215], [0.13, 0.05, 262]],
  gold: [[0.90, 0.07, 78], [0.88, 0.08, 62], [0.93, 0.05, 95]],
  smoke: [[0.20, 0.004, 260], [0.28, 0.005, 260], [0.14, 0.003, 260]],
  stone: [[0.93, 0.006, 90], [0.90, 0.008, 80], [0.95, 0.005, 230]],
  jade: [[0.17, 0.06, 165], [0.24, 0.08, 155], [0.14, 0.05, 200]],
}
export const oklab = ([l, c, h]) => [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)]
export const P = Object.fromEntries(Object.entries(PALETTES).map(([k, v]) => [k, new Float32Array(v.flatMap(oklab))]))

export const G = Object.fromEntries(Object.entries(GROUNDS).map(([k, v]) => [k, new Float32Array(v.flatMap(oklab))]))

const REST = {
  lit: 1, air: 1.15, swirl: 0.5, table: 0, held: 0, ev: 0, photo: 0, eclipse: 0, dim: 0, shade: 0,
  color: 1, rgb: 0, grain: 0, grainSize: 12, plate: 0, dye: 3, turn: 0, graded: 0, keep: 0, band: 0.5,
  pale: 0, word: 0, flood: 0, water: 0, neon: 0, pastel: 0, print: 0, pixels: 0, film: 0, whirl: 0, heal: 0.75,
  wall: 0, wallDim: 0, reel: 0,   // the wall of film frames behind the light, how dark it is behind words, and the same wall inside `film`
}
export const NUMBERS = Object.keys(REST)

// Places for the globe, in pixels. A horizon shows only the top of it.
export const horizon = (top, size) => ({ w, h, narrow }) => {
  const r = narrow ? Math.max(w * size * 1.25, h * 0.42) : w * size
  return { x: w / 2, y: h * top + r, r }
}
export const disc = (wide, tall) => ({ w, h, narrow }) => {
  const [x, y, r] = narrow ? tall : wide
  return { x: w * x, y: h * y, r: narrow ? w * r : Math.min(h * r, w * 0.4) }
}
// The light can also lie flat: round the edge of the whole screen, in a frame, or as a thin beam.
// `r` is then only the length its glow is measured in.
export const corners = ({ w, h }) => ({ x: w / 2, y: h / 2, w: w / 2, h: h / 2, c: Math.min(w, h) * 0.035, r: Math.min(w, h) * 0.62, square: 1, screen: true })
export const frame = (inset, corner = 22) => ({ w, h, narrow }) => {
  const [l, t, r, b] = (typeof inset === 'function' ? inset({ w, h, narrow }) : [inset, inset, inset, inset])
  return { x: (l + w - r) / 2, y: (t + h - b) / 2, w: (w - l - r) / 2, h: (h - t - b) / 2, c: corner, r: Math.min(w, h) * 0.42, square: 1 }
}
export const beam = (y, wide = 0.47, thick = 2) => ({ w, h }) => ({ x: w / 2, y: h * y, w: w * wide, h: thick, c: thick, r: h * 0.34, square: 1 })
// The screen opening like an iris: always a perfect circle, until it is larger than the screen and what is
// left is the screen's own rounded corners. iris(0.1) is a small round window in the middle, iris(1) is
// exactly the same as `corners`. What is inside (photo, film) lies still at the size of the screen, and the
// circle is a window onto it, with a crisp rim of light.
//   { in: 'recipe', at: 0.02, place: dot },         the dot alone, once the letters have gone dark (word: 0)
//   { in: 'recipe', at: 0.05, place: iris(0.12) },  it has glided to the middle
//   { in: 'recipe', at: 0.12, place: iris(1) },     and opened
// A round place (disc, horizon, dotOf) next to iris or corners always goes by way of this circle, and so does
// a frame next to an iris: the circle opens onto the frame.
export const iris = (size = 1) => (view) => {
  const all = corners(view)
  if (size >= 1) return all
  const open = Math.hypot(view.w, view.h) * 0.5 * size
  return { ...all, r: mix(open, all.r, size), iris: open, screen: false }
}
// Letters, as large as fit; and the globe as the dot in front of them
export const lettersAt = (y, wide = 0.9, tall = 0.5) => ({ w, h, narrow }) => ({ x: w / 2, y: h * (narrow ? y - 0.075 : y), w: w * wide, h: h * tall })
export const dotOf = (text, letters) => (view) => {
  const m = known[text] || { tall: 0.3, dot: { x: 0, y: 0, r: 0.02 } }
  const at = letters(view)
  const wide = Math.min(at.w, at.h / m.tall)
  // a word with no dot in front keeps the globe out of sight; what comes next opens from the middle
  return { x: at.x + m.dot.x * wide, y: at.y + m.dot.y * wide, r: m.dot.r * wide, hidden: text[0] !== '.' }
}

export const keys = (list) => list.map((k) => ({ ...REST, palette: P.dusk, light: [0, 0.82, -0.5], back: G.night, say: '', letters: lettersAt(0.5), ...k }))

export const ease = (t) => t * t * (3 - 2 * t)
export const mix = (a, b, t) => a + (b - a) * t
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

// The paints cover each other in this order. When one gives way to another, the one on top does all
// the moving and the one under it waits, so what is under both never shows
const PAINTS = ['water', 'neon', 'pastel', 'print', 'pixels', 'film']
const FILL = [...PAINTS, 'photo', 'reel', 'eclipse']
export function dress(a, b, t, out) {
  for (const n of NUMBERS) out[n] = mix(a[n], b[n], t)
  let coming = false
  let going = false
  for (let i = PAINTS.length - 1; i >= 0; i--) {
    const n = PAINTS[i]
    if (a[n] > b[n]) { if (coming && t < 1) out[n] = a[n]; else going = true }
    else if (b[n] > a[n]) { if (going && t > 0) out[n] = b[n]; else coming = true }
  }
  for (let j = 0; j < 3; j++) out.light[j] = mix(a.light[j], b.light[j], t)
  for (let j = 0; j < 18; j++) out.palette[j] = mix(a.palette[j], b.palette[j], t)
  for (let j = 0; j < 9; j++) out.back[j] = mix(a.back[j], b.back[j], t)
  return out
}
// A key that changes by itself: it goes round a list of states, resting on each
export function round(list, ats, rest = 3.2, change = 1.6) {
  const held = ats.map((at) => ({ ...list[0], at, light: [...list[0].light], palette: list[0].palette.slice(), back: list[0].back.slice() }))
  return {
    keys: held,
    turn(s) {
      const f = (s / (rest + change)) % list.length
      const i = Math.floor(f)
      const t = ease(clamp(((f - i) * (rest + change) - rest) / change))
      for (const key of held) dress(list[i], list[(i + 1) % list.length], t, key)
      return i
    },
  }
}

// Which of a list of things is showing at p, and how far the next has come in, written into out as
// [from, to, how far]. The list is [first], then [starts, ends, thing] for each that follows.
export function sweep(out, p, [first], ...rest) {
  out[0] = out[1] = first
  out[2] = 0
  for (const [a, z, thing] of rest) {
    if (p < a) break
    out[0] = out[1]
    out[1] = thing
    out[2] = clamp((p - a) / (z - a))
  }
}

// The list being read now, so that globe/ can make ready what it is going to need
export const ahead = { list: null }

// Every place as a round opening onto the screen: where, how wide, and how much of a globe it still is
const opening = (p, view) => {
  const [x, y] = [view.w / 2, view.h / 2]
  if (p.iris) return { x: p.irisX ?? x, y: p.irisY ?? y, open: p.iris, r: p.r, square: 1 }
  if (p.screen) return { x, y, open: Math.hypot(x, y) * 1.01, r: p.r, square: 1 }
  // what is hidden in a word opens from nothing, in the middle
  if (p.hidden) return { x, y, open: 0, r: corners(view).r, square: 1 }
  if (p.square) return { x: p.x, y: p.y, open: Math.hypot(p.w, p.h) * 1.01, r: p.r, square: 1 }
  return { x: p.x, y: p.y, open: p.r, r: p.r, square: 0 }
}
const globeLike = (p) => p.w === undefined && !p.square
// a frame, but not a beam: the round opening can open into it
const framed = (p, view) => p.square && p.w !== undefined && p.h > view.h * 0.08
const hole = (p) => p.iris || p.screen

// Takes the light from one place to another, written into out. True if one of them is an opening that is still an opening
export function glide(pa, pb, t, view, out) {
  out.iris = 0
  out.hid = pa.hidden && pb.hidden ? 1 : 0
  const small = Boolean(pa.iris || pa.hidden || pb.iris || pb.hidden)
  const round = (p) => hole(p) || globeLike(p) || (small && framed(p, view))
  if ((hole(pa) || hole(pb) || (small && !out.hid)) && round(pa) && round(pb) && !(pa.screen && pb.screen)) {
    const [oa, ob, all] = [opening(pa, view), opening(pb, view), corners(view)]
    // what it opens onto: the whole screen, or the frame it ends in
    const [ba, bb] = [pa, pb].map((p) => (framed(p, view) ? p : all))
    for (const n of ['x', 'y']) out[n] = mix(ba[n], bb[n], t)
    for (const n of ['w', 'h', 'c']) out[n] = ba[n] * (bb[n] / ba[n]) ** t
    out.r = oa.r * (ob.r / oa.r) ** t
    out.square = mix(oa.square, ob.square, t)
    out.irisX = mix(oa.x, ob.x, t)
    out.irisY = mix(oa.y, ob.y, t)
    out.iris = Math.max(0.5, mix(Math.sqrt(oa.open), Math.sqrt(ob.open), t) ** 2)
    // once it is wider than the screen there is no opening left to see
    if (out.square === 1 && out.iris >= Math.hypot(out.w, out.h)) out.iris = 0
  } else {
    // next to anything else a round opening is a box as round as it is wide
    ;[pa, pb] = [pa, pb].map((p) => (p.iris ? { ...p, w: p.iris, h: p.iris, c: p.iris } : p))
    out.x = mix(pa.x, pb.x, t)
    out.y = mix(pa.y, pb.y, t)
    // sizes grow by the same share each step, so nothing rushes at the start or the end
    for (const n of ['r', 'w', 'h', 'c']) {
      const from = pa[n] ?? pa.r
      out[n] = from * ((pb[n] ?? pb.r) / from) ** t
    }
    out.square = mix(pa.square || 0, pb.square || 0, t)
  }
  return small
}
// Where the light is now, as a place that glide() can start from
export function placeNow(s, view) {
  const { x, y, r, w, h, c, square } = s
  if (s.iris) return { x, y, r, w, h, c, square, iris: s.iris, irisX: s.irisX, irisY: s.irisY }
  if (square < 0.01) return { x, y, r, hidden: Boolean(s.hid) }
  return { x, y, r, w, h, c, square, screen: square > 0.99 && w > view.w * 0.49 && h > view.h * 0.49 }
}

// `spans` gives each section's first and last scroll position; `out` is reused every frame
export function readTrack(list, scroll, spans, view, out) {
  ahead.list = list
  const pos = (k) => mix(spans[k.in][0], spans[k.in][1], k.at)
  let i = 0
  while (i < list.length - 1 && pos(list[i + 1]) <= scroll) i++
  const a = list[i]
  const b = list[Math.min(i + 1, list.length - 1)]
  const from = pos(a)
  const t = a === b ? 0 : ease(clamp((scroll - from) / Math.max(1, pos(b) - from)))
  const [pa, pb] = [a.place(view), b.place(view)]
  const small = glide(pa, pb, t, view, out)
  const la = a.letters(view)
  const lb = b.letters(view)
  out.wordX = mix(la.x, lb.x, t)
  out.wordY = mix(la.y, lb.y, t)
  out.wordW = mix(la.w, lb.w, t)
  out.wordH = mix(la.h, lb.h, t)
  out.words[0] = a.say || b.say
  out.words[1] = b.say || a.say
  out.words[2] = t
  dress(a, b, t, out)
  if (out.hid && a.word !== b.word) {
    // letters go dark, or light up, one by one, with what fills them left as it is
    const full = a.word > b.word ? a : b
    for (const n of FILL) out[n] = full[n]
  }
  // the picture is there almost as soon as the opening is, and stays until it has nearly closed
  if (small && out.square === 1 && a.photo !== b.photo) out.photo = mix(a.photo, b.photo, ease(clamp(b.photo > a.photo ? t * 5 : (t - 0.8) * 5)))
  // an opening that starts from nothing brings its glow with it
  if (out.iris && !out.hid && (pa.hidden || pb.hidden)) out.air *= clamp(out.iris / (view.h * 0.07))
  return out
}

export const newState = () => ({
  ...REST, x: 0, y: 0, r: 1, w: 1, h: 1, c: 1, square: 0, iris: 0, hid: 0, irisX: 0, irisY: 0, wordX: 0, wordY: 0, wordW: 1, wordH: 1, words: ['', '', 0], pics: [0, 0, 0], back: new Float32Array(9), light: [0, 1, 0], palette: new Float32Array(18), mood: [0, 0], looks: [-1, 0, 0], tint: [0.7, 0, 0], flow: 0,
})
