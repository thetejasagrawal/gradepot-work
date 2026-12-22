import { P, G, oklab, keys, horizon, disc, dotOf, round, clamp, mix, ease } from '../track'
import { tables } from '../tables'
import { span } from '../figures/shared/fig'
import { queue } from '../later'
import { openFile } from '../figures/cook/file'
import { createSky } from '../figures/cook/cloud'
import { drawSteps } from '../figures/cook/steps'
import { kitchen, lampOf, LOOKS } from '../figures/cook/kitchen'
import { lightRow } from '../figures/cook/light'
import { beams } from '../figures/cook/beams'

const source = disc([0.14, 0.72, 0.17], [0.135, 0.42, 0.075])

// Sets of colors that are dark enough all through to be read on a pale ground
const deep = (...colors) => new Float32Array(colors.flatMap(oklab))
const INKS = deep([0.46, 0.22, 285], [0.56, 0.25, 325], [0.62, 0.24, 5], [0.68, 0.21, 30], [0.70, 0.13, 210], [0.60, 0.17, 255])
const FRUIT = deep([0.2, 0.1, 282], [0.42, 0.22, 276], [0.56, 0.25, 325], [0.63, 0.24, 15], [0.70, 0.2, 40], [0.77, 0.17, 66])
const CHALK = deep([0.36, 0.18, 262], [0.48, 0.23, 285], [0.57, 0.26, 322], [0.63, 0.24, 355], [0.69, 0.2, 22], [0.75, 0.17, 48])

// The word itself, going round the paints: three on a pale ground, then three on a dark one, so that the words change from ink to light only once
const letters = ({ w, h, narrow }) => (narrow ? { x: w / 2, y: h * 0.38, w: w * 0.91, h } : { x: w / 2, y: h * 0.475, w: w * 0.84, h: h * 0.42 })
const W = (more) => ({ in: 'top', at: 0, place: dotOf('.cook', letters), letters, say: '.cook', word: 1, light: [-0.3, 0.75, 0.35], ...more })
const ROUND = round(keys([
  W({ palette: INKS, back: G.poster, pale: 1, print: 1, air: 0.2 }),
  W({ palette: FRUIT, back: G.paper, pale: 1, water: 1, air: 0.4 }),
  W({ palette: CHALK, back: G.mint, pale: 1, pastel: 1, air: 0.4 }),
  W({ palette: P.night, back: G.club, neon: 1, air: 1.7 }),
  W({ palette: P.ice, back: G.machine, pixels: 1 }),
  W({ palette: P.dawn, back: G.ember }),
]), [0, 0.56])
const KEYS = [...ROUND.keys, ...keys([
  // the letters go out, and the dot after them
  W({ at: 0.92, word: 0, palette: P.dawn, back: G.night }),
  W({ in: 'intro', at: -0.06, word: 0, palette: P.dawn, back: G.night }),
  W({ in: 'intro', at: -0.02, word: 0, palette: P.dawn, back: G.night, lit: 0, air: 0 }),
  { in: 'intro', at: 0.99, place: horizon(1.3, 0.8), palette: P.dusk, light: [-0.3, 0.8, -0.4], lit: 0, air: 0 },
  { in: 'steps', at: 0, place: horizon(1.06, 0.8), palette: P.dusk, light: [-0.3, 0.8, -0.4], air: 1.3 },
  { in: 'steps', at: 0.80, place: horizon(1.06, 0.8), palette: P.dusk, light: [0.3, 0.8, -0.4], air: 1.3 },
  { in: 'steps', at: 0.90, place: horizon(1.1, 0.8), palette: P.ice, light: [0, 0.8, -0.4], color: 0, air: 1.2 },
  { in: 'steps', at: 1, place: horizon(1.1, 0.8), palette: P.ice, light: [0, 0.8, -0.4], color: 0, air: 1.2 },
  { in: 'file', at: 0.1, place: horizon(1.36, 0.8), palette: P.night, light: [0, 0.8, -0.4], air: 0.6 },
  { in: 'file', at: 0.9, place: horizon(1.36, 0.8), palette: P.night, light: [0, 0.8, -0.4], air: 0.6 },
  { in: 'adapt', at: 0, place: horizon(1.2, 0.8), palette: P.ice, light: [0, 0.8, -0.4], color: 0, air: 0.7 },
  { in: 'adapt', at: 0.85, place: horizon(1.2, 0.8), palette: P.ice, light: [0, 0.8, -0.4], color: 0, air: 0.7 },
  { in: 'out', at: 0, place: source, palette: P.dusk, light: [0.5, 0.6, 0.55], air: 1.4 },
  { in: 'out', at: 0.85, place: source, palette: P.dusk, light: [0.5, 0.6, 0.55], air: 1.4 },
  { in: 'end', at: 0, place: horizon(0.56, 0.72), palette: P.jade, light: [0, 0.82, -0.42], air: 1.2 },
])]

// ---- Every color, step by step. Where the section is, and what the colors are doing there
const START = 0.11
const EACH = 0.118
// how the colors are looked at while each step works: from the side to see light and dark, from above to see hue
const TILT = [0.16, 0.12, 0.2, 0.1, 1.32, 0.2, 0.3]
const KEYS_SMALL = ['Dark grays to light ones, before and after', 'Red, green and blue, from dark to light', 'Both ends of the curve bend over', 'Where each hue is sent', 'Every hue moves out, away from gray', 'Shadows leave one way, highlights the other']

function everyColor({ $, view, through, calm, soon, signal }) {
  let sky = null
  let small = null
  let turn = 0.9
  let tilt = TILT[0]
  let said = -1
  tables().then(async (bytes) => {
    await soon()
    sky = await createSky($('#cook-cloud'), bytes, { signal })
    await soon()
    small = drawSteps($('#cook-small'), bytes, { signal, calm })
  })
  return (ms) => {
    const p = through('steps')
    if (!small || p < -0.15 || p > 1.15) return
    const f = (p - START) / EACH
    const i = clamp(Math.floor(f), 0, 5)
    const along = f < 0 ? 0 : ease(span(f - i, 0.05, 0.62))
    const table = ease(span(p, 0.83, 0.92))              // the cloud stands in line
    const aside = ease(span(p, 0.81, 0.90))
    const begun = ease(span(p, 0.075, 0.125))            // it makes room for the first words, then stands in the middle
    const come = ease(span(p, -0.12, 0.03)) * (1 - span(p, 1.03, 1.14))
    tilt += ((p > 0.83 ? 0.42 : TILT[f < -0.1 ? 0 : i + 1]) - tilt) * Math.min(1, ms / 420)
    turn += calm ? 0 : (ms / 1000) * mix(0.13, 0.07, table)
    const at = view.narrow
      ? { x: 0, y: mix(0.42, -0.33, aside), zoom: mix(0.45, 0.44, table), size: 5 }
      : { x: mix(mix(0.5, 0.13, begun), 0.36, aside), y: mix(-0.03, -0.07, aside), zoom: mix(0.465, 0.415, table), size: mix(7.2, 8, table) }
    sky?.draw({ ...at, zoom: at.zoom * mix(0.86, 1, come), step: f < 0 ? 0 : i + along, table, turn, tilt, power: come * 1.12 }, ms / 1000)
    small(i + 1, along)
    if (i !== said) $('#cook-key').textContent = KEYS_SMALL[(said = i)]
  }
}
// The real sizes and closeness of the files, from scripts/cook-files.py, so that a look that is tuned again stays true
async function numbers({ $$ }) {
  const all = await (await fetch('/data/cook-files.json')).json()
  const own = all.sodium
  for (const el of $$('[data-size]')) el.textContent = own[el.dataset.size].bytes.toLocaleString('en-US')
  for (const el of $$('[data-off]')) el.textContent = own[el.dataset.off].mean.toFixed(1)
  return own
}

export default function cook(page) {
  const ctx = { ...page, soon: queue(page.settled, page.signal) }
  const { $, $$, globe, view, calm, soon, signal } = ctx
  globe?.setWord('.cook')
  if (!globe) for (const k of KEYS) k.pale = 0          // no paper behind the words, so no ink either
  const file = openFile(ctx)
  const colors = everyColor(ctx)
  const bench = kitchen(ctx)
  fetch('/data/cook-light.json').then((r) => r.json()).then(async (d) => {
    await soon()
    lightRow($('#cook-line-table'), d.stops, d.table, 'rgb(255 255 255 / 1)', { signal, calm })
    lightRow($('#cook-line-cook'), d.stops, d.cook, 'rgb(255 160 77 / 1)', { signal, calm })
  })
  numbers(ctx).then(async (own) => {
    await soon()
    const all = Array.from({ length: own.cook.steps }, (_, i) => lampOf(LOOKS[0], i, own.cook.steps))
    const color = [0, 2, 3, 4, 5, 6].map((i) => all[i])            // the six steps that are only color
    beams($('#cook-beams'), { from: () => source(view), rows: $$('.cook-ways > div'), threads: [all, color, color, color, color], off: [0, own.dctl.mean, own.xmp.mean, own.clf.mean, own.cube.mean], signal, calm })
  })
  let began = 0
  return {
    keys: KEYS,
    before(now) {
      if (globe) ROUND.turn(calm ? 0 : (now - (began ||= now)) / 1000)
    },
    frame(now, ms) {
      file(now, ms)
      colors(ms)
      bench(ms)
    },
  }
}
