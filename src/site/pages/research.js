// Research: one drawing board. What we took apart (films, a look) and what we measured, each drawn to scale in light.
// The drawings are in figures/research/*.js, what they are drawn with in figures/research/blueprint.js.
import { P, G, keys, horizon, oklab, clamp, mix } from '../track'
import { rows } from '../rows'
import { ease, span } from '../figures/shared/fig'
import { around } from '../figures/research/blueprint'
import { board, LINE } from '../figures/research/board'
import { openingFigure, plannedFigure } from '../figures/research/globe'
import { filmsFigure, OPENS } from '../figures/research/films'
import { layersFigure } from '../figures/research/layers'
import { targetFigure, target } from '../figures/research/target'
import { speedFigure } from '../figures/research/speed'
import { lightFigure, lampAt, CASES } from '../figures/research/light'
import { skinFigure } from '../figures/research/skin'
import { hairLayers } from '../figures/research/hair'
import { edgeFigure } from '../figures/research/edge'
import { blindFigure } from '../figures/research/blind'
import { newDesk, keepRoom, inRoom } from '../figures/shared/room'
import { nearing } from '../later'

const cap = ({ w, h, narrow }) => { const r = narrow ? w * 0.66 : Math.min(w * 0.42, h * 0.72); return { x: w / 2, y: h * (narrow ? 0.60 : 0.57) + r, r } }
// on a phone a drawing takes the room its words leave: `room` has the first and the last pixel of it, by drawing
const whole = ({ w, h, narrow, room }) => (narrow ? inRoom(desk, room.top, w * 0.40, 1.24) : { x: w * 0.71, y: h * 0.53, r: Math.min(h * 0.33, w * 0.23) })
const core = (view) => { const g = target(view); return { x: g.x, y: g.y, r: Math.max(7, g.r * 0.036) } }
const planned = ({ w, h, narrow, room }) => (narrow ? inRoom(desk, room.not, w * 0.34, 1.16) : { x: w * 0.25, y: h * 0.53, r: Math.min(h * 0.32, w * 0.2) })
const gone = horizon(1.4, 0.62)
// The globe is placed by the size of the board and not of its own screen, so it stays on the drawing when a phone's bars go
const desk = newDesk()
const at = (place) => () => place(desk)
const speck = (place) => () => ({ ...place(desk), r: 0.1 })
const dark = { lit: 0, air: 0, light: [0, 0.8, -0.2] }
const KEYS = keys([
  // the pixel globe inside its construction. Further down its skin comes off, and becomes films
  { in: 'top', at: 0, place: at(cap), palette: P.ice, light: [0, 0.82, -0.2], pixels: 1, back: G.machine },
  { in: 'top', at: 0.24, place: at(cap), palette: P.ice, light: [0, 0.82, -0.2], pixels: 1, back: G.machine },
  { in: 'top', at: 0.52, place: at(whole), palette: P.ice, light: [0, 0.8, 0.1], pixels: 1, back: G.machine },
  { in: 'top', at: 0.72, place: at(whole), palette: P.ice, pixels: 1, ...dark, back: G.machine },
  { in: 'top', at: 1, place: at(whole), palette: P.ice, pixels: 1, ...dark, back: G.machine },
  { in: 'films', at: 0, place: at(whole), palette: P.ice, ...dark },
  { in: 'films', at: 1, place: gone, palette: P.ice, ...dark },
  { in: 'apart', at: 0, place: gone, palette: P.dusk, ...dark },
  { in: 'apart', at: 1, place: at(core), palette: P.dusk, ...dark },
  // the look itself, small, in the middle of the target
  { in: 'scenes', at: 0, place: at(core), palette: P.dusk, light: [0, 0.8, 0.2], air: 0.8, back: G.sea },
  { in: 'scenes', at: 1, place: at(core), palette: P.dusk, light: [0, 0.8, 0.2], air: 0.8, back: G.sea },
  // a ground of color needs `lit`: it is lit by the same light
  { in: 'speed', at: 0, place: speck(core), palette: P.dusk, air: 0, back: G.poster, pale: 1 },
  { in: 'speed', at: 1, place: speck(lampAt), palette: P.dusk, air: 0, back: G.poster, pale: 1 },
  { in: 'light', at: 0, place: at(lampAt), palette: P.dusk, light: [0, 0.8, 0.1] },
  { in: 'light', at: 1, place: at(lampAt), palette: P.dusk, light: [0, 0.8, 0.1] },
  { in: 'skin', at: 0, place: horizon(1.03, 0.9), palette: P.dawn, light: [0, 0.8, -0.4], eclipse: 1, air: 0.9, back: G.ember },
  { in: 'skin', at: 1, place: horizon(1.03, 0.9), palette: P.dawn, light: [0, 0.8, -0.4], eclipse: 1, air: 0.9, back: G.ember },
  { in: 'hair', at: 0, place: gone, palette: P.dawn, ...dark },
  { in: 'hair', at: 1, place: gone, palette: P.dawn, ...dark },
  { in: 'blind', at: 0, place: gone, palette: P.dawn, air: 0, back: G.club },
  { in: 'blind', at: 1, place: gone, palette: P.dusk, air: 0, back: G.club },
  { in: 'not', at: 0, place: at(planned), palette: P.dusk, light: [0, 0.8, -0.4], color: 0, eclipse: 1, air: 0.7 },
  { in: 'not', at: 1, place: at(planned), palette: P.dusk, light: [0, 0.8, -0.4], color: 0, eclipse: 1, air: 0.7 },
  { in: 'end', at: 0, place: horizon(0.56, 0.72), palette: P.corona, light: [0, 0.82, -0.42], air: 1.2 },
])

// what each test picture was like, for the globe and the ground behind it: a sunset, a warm cast, a dark night, a dark shot
const flat = (list) => list.flatMap(oklab)
const SCENES = [
  { palette: [[0.10, 0.05, 268], [0.30, 0.12, 262], [0.46, 0.11, 255], [0.66, 0.17, 42], [0.80, 0.16, 62], [0.95, 0.09, 88]], back: [[0.20, 0.08, 32], [0.13, 0.06, 285], [0.12, 0.05, 262]] },
  { palette: [[0.12, 0.015, 270], [0.34, 0.03, 250], [0.52, 0.035, 240], [0.68, 0.05, 72], [0.82, 0.045, 80], [0.95, 0.02, 90]], back: [[0.17, 0.05, 62], [0.13, 0.04, 50], [0.20, 0.06, 72]] },
  { palette: [[0.05, 0.02, 280], [0.13, 0.05, 275], [0.20, 0.06, 268], [0.28, 0.06, 262], [0.46, 0.05, 255], [0.90, 0.03, 90]], back: [[0.07, 0.03, 275], [0.09, 0.04, 262], [0.06, 0.02, 290]] },
  { palette: [[0.12, 0.04, 250], [0.32, 0.08, 225], [0.50, 0.09, 160], [0.68, 0.12, 70], [0.82, 0.11, 78], [0.95, 0.05, 95]], back: [[0.12, 0.03, 200], [0.16, 0.04, 170], [0.10, 0.03, 230]] },
].map((it) => ({ palette: flat(it.palette), back: flat(it.back) }))

const json = (name) => fetch(`/data/${name}.json`).then((r) => r.json())
const press = (list, i) => list.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)))

export default function research(ctx) {
  const { $, $$, state, view, spans, through, goTo, calm, signal, settled } = ctx
  const more = { signal, calm }
  const globe = state
  const sheet = $('#board')
  let table = null
  keepRoom(desk, { $$, sheet, view, signal, changed: () => table?.wake() })
  const small = Math.min(view.w, view.h) < 700
  // what is heavy waits until the page has arrived and its section is near (later.js)
  const later = (id, screens) => nearing($(id), { settled, signal, screens })
  const moves = json('research-layers')
  const chart = later('#apart', 3).then(() => fetch(`/data/research-layers${small ? '-small' : ''}.webp`)).then((r) => r.blob()).then((b) => createImageBitmap(b))
  const light = lightFigure(more)
  const end = { id: 'end', pen: [[0.95, 0.03, 0.06], [0.95, 0.03, 0.06], 1.4, 0, 0], line: () => around(globe.x, globe.y, globe.r, -Math.PI, Math.PI, LINE), draw: () => false }

  let films = null, hair = null, edge = null
  Promise.all([json('research-films'), json('research-results')]).then(([list, d]) => {
    if (signal.aborted) return
    films = filmsFigure($('#films-points'), list.films, whole, { ...more, view: desk, tell: (f) => { $('#film-says').textContent = `It is from ${f.year}, and ${Math.round((f.warmth + 1) * 50)}% of its color is warm.` } })
    films.first()
    settled.then(films.prepare)
    later('#hair').then(() => { hair = hairLayers($('#hair-layers'), d, more) })
    edge = edgeFigure(d.edge, more)
    const drawings = [
      openingFigure({ globe, calm }), films.drawing, layersFigure({ calm, load: Promise.all([chart, moves]).then((got) => { queueMicrotask(() => table?.wake()); return got }) }),
      targetFigure(d, more), speedFigure(more), light.drawing, skinFigure(d.turned, more), edge.drawing, blindFigure(more), plannedFigure({ globe, calm }), end,
    ]
    table = board(sheet, { drawings, state, spans, view: desk, ...more })
  })
  moves.then((d) => $$('#apart [data-move]').forEach((el) => { el.textContent = d.moves[el.dataset.move].toFixed(1) }))

  // one film, opened: by its name, or by the strand itself
  const field = $('#strands'), picks = $$('#picks button')
  const [opened, masks] = [() => { const [a, z] = spans.films; goTo(a + (z - a) * (OPENS + 0.24)) }, $$('#masks button')]
  picks.forEach((b, i) => b.addEventListener('click', () => { films?.show(films.picks[i]); table?.wake() }, { signal }))
  field.addEventListener('click', (e) => { const i = films ? films.find(e.clientX, e.clientY) : -1; if (i >= 0) { films.show(i); opened() } }, { signal })
  let chosen = -1, was = -2
  masks.forEach((b, i) => b.addEventListener('click', () => { chosen = i; table?.wake() }, { signal }))

  const read = rows(ctx, 'light', $$('#cases button'), ...(view.narrow ? [-0.1, 0.27] : [0.04, 0.24]))
  const now = { palette: [...SCENES[0].palette], back: [...SCENES[0].back], warm: 0, ev: 0 }
  // how much of the screen a section holds, 0 to 1
  const held = (id) => { const p = through(id), k = view.h / Math.max(1, spans[id][1] - spans[id][0]); return clamp(Math.min(p / k + 1, (1 - p) / k + 1)) }
  let since = 0

  function lamp(dt) {
    const k = ease(held('light'))
    if (!k) { state.mood[0] = state.mood[1] = 0; return }
    const i = Math.max(0, read()[0]), it = CASES[i], go = ease(span(light.along, 0.30, 0.85)), quick = calm ? 1 : 1 - Math.exp(-dt * 5)
    light.pick(i)
    for (const n of ['palette', 'back']) for (let q = 0; q < now[n].length; q++) {
      now[n][q] += (SCENES[i][n][q] - now[n][q]) * quick
      state[n][q] = mix(state[n][q], now[n][q], k)
    }
    now.warm += ((i === 1 ? mix(0.95, 0.09, go) : 0) - now.warm) * quick
    now.ev += ((i === 3 ? (mix(it.before, it.after, go) * 0.95) / 2.35 : 0) - now.ev) * quick
    ;[now.warm, now.ev].forEach((v, n) => { state.mood[n] = Math.abs(v * k) < 0.002 ? 0 : v * k })
  }

  // Yellow does not mix with the dark: it opens out from the middle of the target, and closes again round the next globe
  const YELLOW = [{ from: 'scenes', to: 'speed', was: G.sea, pale: [0, 1] }, { from: 'speed', to: 'light', was: G.poster, pale: [1, 0] }]
  function spreads() {
    state.spread = null
    for (const { from, to, was, pale } of YELLOW) {
      const g = 1 + (through(to) * (spans[to][1] - spans[to][0])) / (spans[to][0] - spans[from][1])
      if (g <= 0 || g >= 1) continue
      const wide = ease(span(g, 0.12, 0.88)), closing = pale[1] < pale[0]
      state.spread = { from: was, pale, t: closing ? 1 - wide : wide, closing }
      state.back.set(closing ? now.back : G.poster)
      state.pale = wide > (closing ? 0.45 : 0.55) ? pale[1] : pale[0]
    }
  }

  return {
    keys: KEYS,
    comes: 0.6,          // the drawing over the globe waits until the globe is nearly there
    frame(ms, dtms) {
      const dt = Math.min(0.05, dtms / 1000)
      since += dt
      // the opening: first the construction, then its color
      if (!calm && !ctx.arriving && since < 3.4) { const fill = ease(span(since, 1.3, 3.2)); state.lit *= fill; state.air *= mix(0.2, 1, fill) }
      if (films) {
        const p = through('films'), gap = view.h / Math.max(1, spans.films[1] - spans.films[0])
        films.sky(ease(span(through('top'), 0.54, 0.76)), ease(clamp((p + gap * 0.8) / (gap * 0.8 + 0.10))), span(p, OPENS - 0.08, OPENS), calm ? 0 : ms / 1000)
        if (films.near !== was) { was = films.near; field.style.cursor = was >= 0 ? 'pointer' : '' }
        const i = films.picks.indexOf(films.open)
        if (picks[Math.max(0, i)].getAttribute('aria-pressed') !== String(i >= 0)) press(picks, i)
      }
      if (hair) {
        const k = held('hair'), i = chosen < 0 ? (through('hair') > 0.46 ? 1 : 0) : chosen
        hair.show(ease(span(k, 0.35, 1)))
        hair.pick(i)
        edge.pick(i)
        if (masks[i].getAttribute('aria-pressed') !== 'true') { press(masks, i); table?.wake() }
        if (!k) chosen = -1
      }
      lamp(dt)
      spreads()
    },
  }
}
