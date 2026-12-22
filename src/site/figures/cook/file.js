// The opening of the .cook page. First a piece of a .cube: a wall of its numbers, each row in the color it gives.
// Behind it is the whole Sodium Dusk file, word for word, set as one sheet; its letters take their color from the shot,
// so together they are the picture it makes. Then a few of its lines come forward to be read, and what they say happens.
import raw from '../../looks/sodium-dusk-2383.cook?raw'
import { loadPhoto } from '../../photos'
import { SHOTS } from '../../pictures'
import { createLetters } from './letters'
import { solid, sheet, columns, placed } from './text'
import { mix, span, ease } from '../shared/fig'

// The lines that come forward: the step they are in, by its name in the file, and which of its settings
const LINES = [
  { of: 'node_primary_anchor', keys: ['type', 'exposure_ev', 'contrast'] },
  { of: 'node_split_tone', keys: ['type', 'rationale'] },
  { of: 'node_skin_corridor', keys: ['mask_ref', 'rationale'] },
  { of: 'node_primary_anchor', keys: ['param_path', 'solver_signal', 'clamp'] },
]
const KEY = [0.60, 0.57, 0.66]
const VALUE = [1, 0.95, 0.89]
const NUMBER = [1, 0.66, 0.30]
const TINTS = [['248 degrees, slate', [0.46, 0.68, 1]], ['84 degrees, sodium amber', [1, 0.66, 0.24]], ['"mask_skin"', [1, 0.62, 0.45]]]

const text = solid(raw)
// Where a setting stands in the file, from its name to the end of its value
function find({ of, keys }) {
  const from = text.indexOf(`"id": "${of}"`)
  return keys.map((key) => {
    const at = text.indexOf(`"${key}": `, from)
    const value = at + key.length + 4
    const first = text[value]
    const end = first === '"' ? text.indexOf('"', value + 1) + 1 : first === '[' ? text.indexOf(']', value) + 1 : value + text.slice(value).search(/[ ,}]/)
    return { at, value, end }
  })
}
const FOUND = LINES.map(find)
const said = FOUND.map((list) => list.map(({ at, end }) => text.slice(at, end)).join('\n'))

// The color each letter of a group is read in
function inks(list) {
  const ink = new Map()
  for (const { at, value, end } of list) {
    const words = text[value] === '"'
    for (let i = at; i < end; i++) ink.set(i, i < value ? KEY : words ? VALUE : NUMBER)
    for (const [say, color] of TINTS) {
      const from = text.indexOf(say, value)
      if (from >= 0 && from < end) for (let i = from; i < from + say.length; i++) ink.set(i, color)
    }
  }
  return ink
}
const chance = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v) }

// When each thing happens, as progress through the section
const FLY = [0.125, 0.215]                                   // through the numbers
const COME = [0.17, 0.272]                                   // the file arrives
const OUT = [[0.38, 0.49], [0.518, 0.64], [0.657, 0.773], [0.796, 0.907]]      // each group: starts to come forward, starts back
const WAY = 0.046                                            // how long the way is
const STEP = [[0.362, 0.392, 6, 0], [0.424, 0.468, 0, 1], [0.495, 0.553, 1, 5], [0.563, 0.612, 5, 6]]
const FACE = [0.692, 0.722, 0.77, 0.796]
const WORDS = [[-0.04, 0, 0.105, 0.135], [0.262, 0.292, 0.355, 0.385], [0.93, 0.955, 3, 4]]     // the page's own words, low on it
const READ = [0.372, 0.412, 0.91, 0.945]                     // the file's lines
const between = (p, [a, b, c, d]) => ease(span(p, a, b)) * (1 - ease(span(p, c, d)))

export function openFile({ $, $$, view, through, calm, soon, signal }) {
  const canvas = $('#cook-letters')
  const lines = $$('.cook-lines')
  lines.forEach((el, i) => { el.textContent = said[i] })
  let type = null
  const plain = () => {                                      // no letters of light: the shot itself, and the lines as text
    canvas.replaceWith(Object.assign(new Image(), { className: 'cook-over', src: SHOTS.sodium.graded, alt: 'A shot graded with Sodium Dusk' }))
    $('#file-words').textContent = 'This is the shot Sodium Dusk makes. Here are some lines from its file.'
  }
  let file = null
  let wall = null
  let rows = ''

  // Both are set again whenever the screen changes size, one to a frame
  let setting = 0
  async function set() {
    const mine = ++setting
    const { width: w, height: h } = canvas.getBoundingClientRect()
    if (!w) return
    const edge = $('#intro-title').getBoundingClientRect().left        // the page's own margin
    const top = view.narrow ? 74 : 84
    const box = { x: edge, y: top, w: w - edge * 2, h: h - top - (view.narrow ? 14 : 26) }
    const to = new Map()
    FOUND.forEach((list, group) => {
      const ink = inks(list)
      const index = list.flatMap(({ at, end }) => [...Array.from({ length: end - at }, (_, i) => at + i), -1])
      placed(lines[group], canvas).forEach((l, i) => { if (index[i] >= 0) to.set(index[i], { ...l, group, ink: ink.get(index[i]) }) })
    })
    const letters = sheet(text, box, type.wide)
    for (const l of letters) Object.assign(l, { seed: chance(l.index), to: to.get(l.index), ink: to.get(l.index)?.ink ?? VALUE })
    file?.end()
    file = type.lot(letters)
    await soon()
    if (mine !== setting) return
    const size = Math.min((box.h / 33) * 0.74, 21)
    const numbers = columns(rows, { y: box.y, h: box.h, size, gap: size * 1.9, chance }, type.wide)
    wall?.end()
    wall = Object.assign(type.lot(numbers.letters), { wide: numbers.wide })
  }
  async function make() {
    const all = Promise.all([fetch('/data/cook-cube.txt').then((r) => r.text()), loadPhoto('/data/cook-file.webp'), document.fonts.load('560 40px "Host Grotesk"')])
    await soon()
    type = await createLetters(canvas, { signal, calm })
    if (signal.aborted) return
    if (!type) return plain()
    const [cube, image] = await all
    rows = cube
    await soon()
    type.pictures(image, 8)
    const large = parseFloat(getComputedStyle(lines[0]).fontSize) * Math.min(2, devicePixelRatio) * 1.1
    await type.face([...new Set(text.replace(/ /g, '') + '0123456789.')], Math.min(100, Math.max(40, large)), soon)
    await soon()
    let later = 0
    const again = new ResizeObserver(() => { clearTimeout(later); later = setTimeout(set, file ? 140 : 0) })
    again.observe(canvas)
    signal.addEventListener('abort', () => { again.disconnect(); clearTimeout(later) })
  }
  make()

  // a pointer is a lamp held over the sheet
  const hand = { x: 0, y: 0, tx: 0, ty: 0, on: 0, over: false }
  if (matchMedia('(hover: hover)').matches) {
    const pin = canvas.parentElement
    pin.addEventListener('pointermove', (e) => { hand.tx = e.clientX; hand.ty = e.clientY - canvas.getBoundingClientRect().top; hand.over = true }, { signal, passive: true })
    pin.addEventListener('pointerleave', () => { hand.over = false }, { signal })
  }
  function follow(ms) {
    const k = Math.min(1, ms / 160)
    hand.x += (hand.tx - hand.x) * k
    hand.y += (hand.ty - hand.y) * k
    hand.on += ((hand.over ? 1 : 0) - hand.on) * k * 0.6
    return [hand.x, hand.y, Math.min(view.w, view.h) * 0.13, hand.on * 0.8]
  }

  let shown = false
  return (now, ms) => {
    const p = through('intro')
    const live = p > -0.16 && p < 1.16
    if (!wall || (!live && !shown)) return
    shown = live
    type.begin()
    if (!live) return
    const { w, narrow } = view
    const h = canvas.clientHeight
    // the picture covers the screen, with the man in view on a tall one
    const cover = Math.max(w / 16, h / 9)
    const words = Math.max(...WORDS.map((at) => between(p, at)))
    const read = between(p, READ)
    let step = 6
    for (const [a, b, from, to] of STEP) if (p >= a) step = mix(from, to, span(p, a, b))
    const look = {
      time: now / 1000, step,
      picture: [(w - cover * 16) * (narrow ? 0.67 : 0.5), (h - cover * 9) / 2, cover * 16, cover * 9],
      face: between(p, FACE),
      out: OUT.map(([a, b]) => ease(span(p, a, a + WAY)) * (1 - ease(span(p, b, b + WAY * 0.62)))),
      // it is dark where words are: low, and on a wide screen on the left too
      side: narrow ? [0, 1, 0] : [0.34, 0.62, read * 0.95],
      foot: narrow ? [mix(0.44, 0.40, read), mix(0.65, 0.62, read), Math.max(words, read) * 0.993, 0] : [0.36, 0.60, words * 0.97, 0.80],
      hand: follow(ms),
    }
    // how much light there is: the last lines say how far it may go, and it goes there
    const swing = Math.sin(span(p, 0.848, 0.902) * Math.PI * 2)
    const light = 2 ** (-1.7 * Math.max(0, swing) - 0.75 * Math.min(0, swing))
    const come = span(p, ...COME)
    if (come > 0) {
      type.glow(look, 0.5 * ease(come) * light)
      type.draw(file, { ...look, come: [come, w / 2, h * 0.45, light], move: [0, 0, mix(0.66, 1, 1 - (1 - come) ** 3), 0] })
    }
    const fly = span(p, ...FLY)
    if (fly < 1) {
      const pan = mix(w * 0.06, w - wall.wide * 0.62, span(p, -0.16, 0.24))
      type.draw(wall, { ...look, hand: [0, 0, 1, 0], out: [0, 0, 0, 0], come: [span(p, -0.13, 0.03), w / 2, h * 0.42, 1 - ease(span(fly, 0.45, 1))], move: [pan, 0, 1 + 7 * fly ** 2.6, 1] })
    }
  }
}
