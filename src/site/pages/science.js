import { P, keys, horizon, disc, clamp, mix } from '../track'
import { tables } from '../tables'
import { ease, span, fromOklab } from '../figures/shared/fig'
import { createPrism } from '../figures/science/prism'
import { eyeFigure } from '../figures/science/eye'
import { solidFigure, inHsl, inOklab, spotOf, light } from '../figures/science/solid'
import { readsFigure } from '../figures/science/reads'
import { STEPS } from '../pictures'
import { eye, at, bend, glass } from '../figures/shared/light'
import { newDesk, keepRoom, inRoom } from '../figures/shared/room'
import { nearing } from '../later'
import { rows } from '../rows'

// what a phone leaves the drawings, between the words (figures/shared/room.js)
const desk = newDesk()
// the globe of the memory test: beside the words, or in the room they leave, which grows once the test has begun
const beside = disc([0.73, 0.52, 0.38], [0.5, 0.83, 0.34])
let trying = 0
const right = (v) => {
  if (!v.narrow) return beside(v)
  const [a, b] = [desk.room.memory, desk.room.trying].map((room) => inRoom(desk, room, desk.w * 0.40, 1.12))
  return { x: a.x, y: mix(a.y, b.y, trying), r: mix(a.r, b.r, trying) }
}
// The glow behind the picture being read goes where the picture goes (figures/science/reads.js), and out when that gets too
// small to hold it. On a phone it then waits under the screen, for the end
let shotBox = null
const holds = (b) => clamp((b.h / 2 / desk.h - 0.066) * 60)
const under = horizon(1.12, 0.72)
const behind = (v) => { const b = shotBox?.() || { x: 40, y: v.h * 0.135, w: v.w * 0.45, h: v.w * 0.253 }; return v.narrow && !holds(b) ? under(v) : { x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w / 2 - 2, h: b.h / 2 - 2, c: 10, r: Math.min(v.w, v.h) * 0.42, square: 1 } }

const gone = (y) => horizon(y, 0.62)          // out of sight, and with `lit` and `air` at 0 the light rests and costs nothing
const KEYS = keys([
  // the edge of a dark world, and a curtain of every wavelength standing on it (figures/science/prism.js)
  { in: 'top', at: 0, place: horizon(0.80, 0.66), palette: P.prism, light: [0, 0.9, -0.3], color: 0, eclipse: 1, air: 0.8 },
  { in: 'top', at: 1, place: horizon(0.84, 0.66), palette: P.prism, light: [0, 0.9, -0.3], color: 0, eclipse: 1, air: 1 },
  { in: 'white', at: 0.16, place: horizon(0.90, 0.66), palette: P.prism, light: [0, 0.9, -0.3], color: 0, eclipse: 1, air: 1.2 },
  { in: 'white', at: 0.36, place: gone(1.16), palette: P.prism, light: [0, 0.9, -0.3], color: 0, eclipse: 1, air: 0.4 },
  { in: 'white', at: 1, place: gone(1.3), palette: P.prism, light: [0, 0.9, -0.3], color: 0, eclipse: 1, air: 0, lit: 0 },
  { in: 'eye', at: 0, place: gone(1.3), palette: P.bloom, light: [0, 0.85, -0.1], color: 0, eclipse: 1, air: 0, lit: 0 },
  { in: 'eye', at: 1, place: gone(1.3), palette: P.rose, light: [0, 0.85, -0.1], eclipse: 1, air: 0, lit: 0 },
  { in: 'ruler', at: 0, place: gone(1.3), palette: P.dye, light: [0, 0.8, -0.4], eclipse: 1, air: 0, lit: 0 },
  { in: 'every', at: 1, place: gone(1.3), palette: P.dye, light: [0, 0.8, -0.4], eclipse: 1, air: 0, lit: 0 },
  { in: 'memory', at: 0, place: right, palette: P.jade, light: [-0.5, 0.6, 0.4] },
  { in: 'memory', at: 1, place: right, palette: P.dusk, light: [0.5, 0.6, 0.4] },
  { in: 'reads', at: 0, place: behind, palette: P.plate, light: [-0.4, 0.7, 0.4], eclipse: 1, air: 0.5 },
  { in: 'reads', at: 1, place: behind, palette: P.plate, light: [0.4, 0.7, 0.4], eclipse: 1, air: 0.5 },
  { in: 'end', at: 0, place: horizon(0.56, 0.72), palette: P.dusk, light: [0, 0.82, -0.42], air: 1.2 },
])

export default function science(ctx) {
  const { $, $$, state, view, spans, through, calm, signal, settled } = ctx
  const on = { signal }
  const near = (id, slack = 0) => { const p = through(id), k = view.h / Math.max(1, spans[id][1] - spans[id][0]); return p > -k - slack && p < 1 + k + slack }
  // everything but the first drawing waits until its section is near (later.js)
  const later = (id) => nearing($(id), { settled, signal })
  let prism = null, cones = null
  const measure = keepRoom(desk, { $$, sheet: $('#white .pin'), view, signal, changed: () => cones?.wake() })
  const say = (el, text) => { if (el.textContent !== text) el.textContent = text }

  // ---- Light: a curtain of every wavelength, one beam, the prism, the lens
  const hand = { turn: 0.4, to: 0.4, touched: false }
  let glow = calm || ctx.arriving ? 1 : 0
  eye().then(async (t) => {
    if (signal.aborted) return
    prism = await createPrism($('#prism'), (w) => at(t.day, w), { signal })
    await later('#eye')
    cones = eyeFigure($('#cones'), t, { signal, calm, desk, say: (words) => say($('#eye-says'), words) })
  })
  $('#white').addEventListener('pointermove', (e) => { hand.to = clamp(e.clientX / view.w); hand.touched = true }, on)
  $('#turn').addEventListener('input', (e) => { hand.to = +e.target.value; hand.touched = true; e.target.style.setProperty('--at', `${e.target.value * 100}%`) }, on)
  const ends = [$('#red'), $('#violet')]
  const toldEnds = ['', '']
  // How the glass stands. On a phone it is high on the left, and the light comes in almost level, so that the colors have
  // the whole way down the screen to part; and the one beam before it stands beside the words
  function stands(lens) {
    if (!desk.narrow) return { x: 0.36, y: 0.60, tall: 0.42, slope: 50, half: mix(Math.max(8, view.h * 0.013), 5, lens) }
    const [a, z] = desk.room.glass, side = Math.min(desk.w * 0.5, (z - a) * 0.48)
    const spare = Math.max(0, z - a - desk.w * 1.15)        // on a tall phone the drawing hangs in the middle of its room
    return { x: 0.32, y: (a + side * 0.66 + spare * 0.5) / desk.h, tall: side / desk.h, slope: 20, stand: 0.84, half: mix(5, 3.4, lens) }
  }
  function drawLight(s, dt) {
    const p = through('white')
    const top = (through('top') * (spans.top[1] - spans.top[0])) / view.h
    hand.to = hand.touched || calm ? hand.to : 0.42 + Math.sin(s * 0.45) * 0.22
    hand.turn += (hand.to - hand.turn) * Math.min(1, dt * 6)
    // from where violet can no longer get out of the glass, to nearly along its face
    const into = mix(59.2, 75, hand.turn ** 1.15)
    const lens = span(p, 0.70, 0.84)
    const got = prism.draw({
      time: s, still: calm, spread: 1 - span(top, 0.30, 1.45), lean: span(p, 0.15, 0.34), prism: span(p, 0.33, 0.42), lens, into: mix(into, 62, lens),
      ...stands(lens), rim: state,
      power: (glow = Math.min(1, glow + dt / 1.6)) ** 1.5,
    })
    const show = p > 0.42 && p < 0.70 && got?.ends
    ;['red', 'violet'].forEach((name, i) => {
      const el = ends[i]
      if (el.hidden === !!show) el.hidden = !show
      if (!show) return
      const [from, way] = got.ends[name]
      let x = view.w * (view.narrow ? 0.94 : 0.93)
      // the red one above its light, so it is the near end of the words that has to clear it
      let y = from[1] + (way[1] * (x - from[0] - (i ? 0 : view.narrow ? 120 : 150))) / way[0]
      if (i && view.narrow) {        // and violet to the left of its own, near the foot of the screen or where the light leaves the side
        y = Math.min(desk.h - 76, from[1] + (way[1] * (view.w - 8 - from[0])) / way[0] - 30)
        x = Math.max(150, from[0] + (way[0] * (y + 30 - from[1])) / way[1] - 22)
      }
      const turned = bend(into, glass(i ? 400 : 700))
      const text = i ? (turned === null ? 'Violet cannot get out' : `Violet turns ${turned.toFixed(1)}°`) : `Red turns ${turned.toFixed(1)}°`
      if (text !== toldEnds[i]) el.textContent = toldEnds[i] = text
      el.style.transform = `translate(${x.toFixed(1)}px, ${clamp(y + (i ? 30 : -24), 60, view.h - 30).toFixed(1)}px) translate(-100%, -50%)`
    })
  }

  // ---- Measuring: discs and the solid
  let solid = null
  const picks = $$('#looks button')
  later('#ruler').then(tables).then(async (bytes) => {
    solid = await solidFigure($('#solid'), bytes, { signal })
    if (!solid) return
    await later('#every')
    for (let id = 0; id < 5; id++) await solid.ready(id)
  })
  let wanted = -1
  const choose = async (id) => {
    if (!solid) return
    wanted = id
    picks.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.look === id)))
    await solid.ready(id)
    if (signal.aborted || wanted !== id) return
    solid.pick(id)
    const k = Math.round(solid.kept(id) * 100)
    say($('#kept'), id < 0 ? 'All of the color, just as it is.' : `${k}% of all that color is left.`)
  }
  let byHand = false
  let since = 0
  let turnNo = 0
  picks.forEach((b) => b.addEventListener('click', () => { byHand = true; choose(+b.dataset.look) }, on))
  const peaks = [$('#peak0'), $('#peak1')]
  const PEAKS = [[60, 'Yellow'], [240, 'Blue']]
  peaks.forEach((el, i) => { el.innerHTML = `<b>${PEAKS[i][1]}</b><span></span>` })
  let spin = 0
  function drawSolid(s, dt) {
    const p = through('ruler'), q = through('every')
    const even = ease(span(p, 0.40, 0.62))
    const gap = view.h / Math.max(1, spans.ruler[1] - spans.ruler[0])
    const whole = ease(span(p, 1 + gap * 0.05, 1 + gap * 0.95))
    const wide = !view.narrow
    // on a phone: in the middle of the room over the words, as large as fits
    const [flat, tall] = [desk.room.disc, desk.room.solid], low = ([a, z]) => 1 - (a + z) / desk.h
    // the disc sways with yellow on the right and blue on the left; the solid goes all the way round
    if (whole > 0) spin += dt * 0.17 * whole
    else spin += (Math.round(spin / 6.2832) * 6.2832 - spin) * Math.min(1, dt * 2)
    const turn = 0.95 + (calm ? 0 : Math.sin(s * 0.24) * 0.42 * (1 - whole)) + spin
    const o = {
      even, whole, dt, calm, turn, tilt: mix(0.36, 0.12, whole), size: (view.narrow ? 10 : 15) * Math.min(1.25, view.h / 900), power: 0.62, spread: 0.45,
      x: wide ? 0.36 : 0, y: wide ? mix(0.02, 0, whole) : mix(low(flat), low(tall), whole),
      zoom: wide ? mix(0.70, 0.76, whole) : mix(Math.min(0.70, ((flat[1] - flat[0]) / desk.w) * 0.8), Math.min(0.74, ((tall[1] - tall[0]) / desk.w) * 1.02), whole),
    }
    solid.draw(o)
    peaks.forEach((el, i) => {
      const hue = PEAKS[i][0]
      const a = inHsl(hue), b = inOklab(hue)
      const A = spotOf(a, hue), B = spotOf(b, hue)
      const far = 1.02
      // each name stands outside its own edge: yellow past the right one, blue under or past the left one. On a phone over it and under it
      const [ox, oy] = view.narrow ? (i ? [mix(6, 8, even), mix(46, 60, even)] : [mix(-6, -16, even), mix(-34, -60, even)]) : i ? [mix(6, -46, even), mix(42, 8, even)] : [50, mix(34, 4, even)]
      const [x, y] = solid.place(mix(A[0], B[0], even) * far, mix(A[1], B[1], even), mix(A[2], B[2], even) * far, o)
      el.style.opacity = (clamp(1 - whole * 3) * clamp((p + 0.1) * 8)).toFixed(2)
      el.style.transform = `translate(${clamp(x + ox, 44, view.w - (view.narrow ? 34 : 44)).toFixed(1)}px, ${(y + oy).toFixed(1)}px) translate(-50%, -50%)`
      say(el.lastChild, `looks ${Math.round(mix(light(a), light(b), even))}`)
    })
    if (q > 0.1 && q < 0.98 && !byHand && !calm && whole === 1) {
      since += dt
      if (since > 4.2) { since = 0; choose([2, -1, 0, -1, 4, -1, 1, -1, 3, -1][turnNo++ % 10]) }
    }
  }

  const read = rows(ctx, 'reads', $$('#read-list button'), ...(view.narrow ? [-0.15, 0.28] : [0.1, 0.225]))
  if (!$('#shot').src.endsWith(STEPS[0])) $('#shot').src = STEPS[0]
  const reads = readsFigure({ points: $('#pixels'), scope: $('#scope'), shot: $('#shot') }, {
    signal, calm, settled, view: desk,
    tell(t) {
      const n = Math.abs(t.stops)
      $('#told0').textContent = `This one is ${n < 0.1 ? 'right on it' : `${n.toFixed(1)} stops ${t.stops < 0 ? 'under' : 'over'}`}.`
      $('#told1').textContent = `This one, all together, is about ${String(t.kelvin).replace(/(\d{3})$/, ',$1')} kelvin.`
      $('#told2').textContent = `Here ${t.warm}% of the color is warm and ${100 - t.warm}% is cool.`
    },
  })
  shotBox = reads.box

  // ---- Memory: see a color, wait, find it again
  const test = { step: 'rest', hue: 40, chroma: 0.16, light: 0.7, dh: 0, k: 1, dark: 0, glow: 0, flip: 0 }
  const shown = { hue: 40, chroma: 0.13, light: 0.7, lit: 1 }
  const tryIt = { says: $('#try-says'), go: $('#try-go'), slides: $('#try-slides'), hue: $('#try-hue'), chroma: $('#try-chroma') }
  const label = (text) => (tryIt.go.firstElementChild.textContent = text)
  let timer = 0
  signal.addEventListener('abort', () => clearTimeout(timer))
  const soon = (f, ms) => { clearTimeout(timer); timer = setTimeout(() => { f(); measure() }, ms) }
  const fill = (el) => el.style.setProperty('--at', `${((el.value - el.min) / (el.max - el.min)) * 100}%`)
  // how strong a color of this hue and lightness a screen can show
  const room = (hue, L) => { let c = 0.02; for (; c < 0.3; c += 0.004) { const a = (hue * Math.PI) / 180, q = fromOklab(L, c * Math.cos(a), c * Math.sin(a)); if (Math.max(...q) > 1.0005 || Math.min(...q) <= 0) break } return c }
  tryIt.go.addEventListener('click', () => {
    if (test.step === 'find') {
      test.step = 'told'
      const off = Math.round(Math.abs(test.dh)), more = Math.round((test.k - 1) * 100)
      const a = off < 2 ? 'the hue was right' : `you were ${off} degrees off in hue`
      const b = Math.abs(more) < 4 ? 'the strength was right' : `remembered it ${Math.abs(more)}% ${more > 0 ? 'stronger' : 'weaker'}`
      tryIt.says.textContent = off < 2 && Math.abs(more) < 4 ? 'Exactly right. That is rare.' : `${a[0].toUpperCase() + a.slice(1)}${b.startsWith('the') ? `, and ${b}` : off < 2 ? `, but you ${b}` : `, and ${b}`}. The globe shows both in turn.`
      tryIt.slides.hidden = true
      label('Try another')
      measure()
      return
    }
    if (test.step === 'see' || test.step === 'wait') return
    $('#memory').classList.add('is-trying')
    test.hue = (test.hue + 97 + Math.random() * 120) % 360
    test.light = 0.62 + Math.random() * 0.14
    test.chroma = room(test.hue, test.light) * (0.48 + Math.random() * 0.14)
    test.step = 'see'
    tryIt.slides.hidden = true
    tryIt.go.disabled = true
    tryIt.says.textContent = 'Look at this color.'
    soon(() => {
      test.step = 'wait'
      tryIt.says.textContent = 'Now hold it in your mind.'
      soon(() => {
        test.step = 'find'
        // start somewhere else, never at the answer
        tryIt.hue.value = test.dh = (Math.random() < 0.5 ? -1 : 1) * (26 + Math.random() * 28)
        tryIt.chroma.value = test.k = Math.random() < 0.5 ? 0.62 : 1.4
        fill(tryIt.hue); fill(tryIt.chroma)
        tryIt.says.textContent = 'Find it again.'
        tryIt.slides.hidden = false
        tryIt.go.disabled = false
        label('That is the one')
      }, 2600)
    }, 3200)
  }, on)
  tryIt.hue.addEventListener('input', () => { test.dh = +tryIt.hue.value; fill(tryIt.hue) }, on)
  tryIt.chroma.addEventListener('input', () => { test.k = +tryIt.chroma.value; fill(tryIt.chroma) }, on)
  const tones = new Float32Array(18)
  function drawMemory(s, dt) {
    const t = test
    let hue = t.hue, chroma = t.chroma, lit = 1
    if (t.step === 'rest') { hue = 25 + s * 9; chroma = 0.15 } else if (t.step === 'wait') lit = 0
    else if (t.step === 'find') { hue += t.dh; chroma *= t.k } else if (t.step === 'told' && (s % 3.6) > 1.8) { hue += t.dh; chroma *= t.k }
    const quick = Math.min(1, dt * (t.step === 'find' ? 14 : 5))
    const turn = ((((hue - shown.hue) % 360) + 540) % 360) - 180
    // in the dark it changes at once, so it never slides past the answer
    if (shown.lit < 0.02) { shown.hue = hue; shown.chroma = chroma } else { shown.hue += turn * quick; shown.chroma += (chroma - shown.chroma) * quick }
    shown.lit += (lit - shown.lit) * Math.min(1, dt * 5)
    const a = (shown.hue * Math.PI) / 180
    const L = t.step === 'rest' ? 0.7 : t.light
    ;[[0.42, 0.62], [0.66, 0.84], [0.86, 0.96], [1, 1], [1.08, 0.96], [1.20, 0.74]].forEach(([l, c], k) => tones.set([Math.min(0.96, L * l), shown.chroma * c * Math.cos(a), shown.chroma * c * Math.sin(a)], k * 3))
  }
  return {
    keys: KEYS,
    comes: 0.76,         // this page draws a light of its own, which waits until the globe is there
    frame(ms, dtms) {
      const dt = Math.min(0.05, dtms / 1000)
      const now = calm ? 40 : ms / 1000
      if (prism && (near('top') || near('white'))) drawLight(now, calm ? 1 : dt)
      cones?.bend(clamp((through('eye') - 0.40) / 0.24))
      if (solid && (near('ruler') || near('every'))) drawSolid(now, dt)
      const [i] = read()
      if (near('reads')) {
        reads.draw(i, dt)
        const k = mix(holds(reads.box()), 1, clamp(through('end') + 1))
        if (through('reads') > -0.02) { state.lit *= k; state.air *= k }
      }
      if (near('memory')) {
        trying += ((test.step === 'rest' ? 0 : 1) - trying) * Math.min(1, dt * 4)
        drawMemory(now, dt)
        // the globe is the color, only while this section is there
        const p = through('memory'), k = clamp(Math.min(p + 0.6, 1.5 - p) * 3)
        for (let q = 0; q < 18; q++) state.palette[q] = mix(state.palette[q], tones[q], k)
        state.lit *= mix(1, 0.04 + 0.96 * shown.lit, k)
        state.air *= mix(1, 0.10 + 0.90 * shown.lit, k)
        state.color = 1
      }
    },
  }
}
