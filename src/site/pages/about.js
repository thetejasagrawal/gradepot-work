import { P, keys, horizon } from '../track'
import { printOf } from '../pictures'
import { createPrint } from '../figures/about/print'
import { createFlat } from '../figures/about/flat'
import { createWarmth } from '../figures/about/hand'
import { LEN, lampOf, sceneAt } from '../figures/about/scenes'

// Black-and-white prints that color comes into. The globe stands in the first one, in front of a wall of film lamps, and
// takes their light. Everything after that is one canvas over the globe's: a print comes out of the dark with its lights
// first, is colored light by light, and goes back into the dark the same way.

// `high` is how tall the screen is while a phone's own bars are out: words are placed by it, and so are upright prints
const size = { w: 1, h: 1, high: 1, narrow: false }
const stand = (view) => horizon(view.narrow ? 0.82 : 0.66, 0.6)(view)
const lamp = () => lampOf(size)
const LAMPS = [0.86, 0.42, -0.24]                     // where the wall of lamps is, seen from the globe
const BELOW = [0, 0.82, -0.42]
const OFF = { lit: 0, air: 0 }
const KEYS = keys([
  { in: 'top', at: 0.16, place: stand, palette: P.dusk, color: 0, light: LAMPS, air: 1 },
  { in: 'top', at: 0.52, place: stand, palette: P.dusk, color: 1, light: LAMPS, air: 1.2 },
  { in: 'top', at: 0.94, place: stand, palette: P.dusk, color: 1, light: LAMPS, air: 1.2 },
  // it becomes a lamp on the tram
  { in: 'same', at: -0.2, place: lamp, palette: P.dusk, color: 0, eclipse: 1, light: LAMPS, air: 1.1 },
  { in: 'same', at: 0, place: lamp, palette: P.dusk, color: 0, eclipse: 1, ...OFF },
  { in: 'unlit', at: 0.9, place: horizon(1.06, 0.72), palette: P.corona, ...OFF },
  { in: 'end', at: -0.7, place: horizon(1.02, 0.72), palette: P.corona, light: BELOW, air: 1.2 },
  { in: 'end', at: 0, place: horizon(0.6, 0.72), palette: P.corona, light: BELOW, air: 1.3 },
])
const PRINTS = { tram: 'same', desk: 'eye', neon: 'unlit' }        // the section each one is needed in
const THREE = [0.43, 0.6, 0.8]                                     // when the lamp, the skin and the window have color

export default function about({ $, $$, globe, state, view, through, calm, settled, signal }) {
  // the prints are only begun once the light has arrived: on the way they would hold it up
  let print = null
  settled.then(async () => {
    const made = globe && await createPrint($('#about-print'), signal)
    if (!signal.aborted) print = made || createFlat($('#about-stage'))
  })
  const warmth = createWarmth(view, signal)
  const three = $$('.about-three span')
  const pin = $('.about-pin')
  signal.addEventListener('abort', () => print?.end())

  let shown = 0          // the first print comes up by itself
  let drawn = ''         // what is on the canvas now
  const load = (name) => print.load(name, printOf(name, size.narrow), () => { drawn = '' })

  function measure() {
    if (view.w === size.w && view.h === size.h && drawn) return
    if (view.narrow !== size.narrow) print?.forget()               // the other cut of every picture
    Object.assign(size, { w: view.w, h: view.h, high: pin.offsetHeight, narrow: view.narrow })
    drawn = ''
  }

  function draw(ms) {
    const p = Object.fromEntries(Object.keys(LEN).map((id) => [id, through(id)]))
    const scene = sceneAt(p, size, state, { shown, calm })
    const stirred = scene.hand && scene.open > 0 && warmth.step(ms)
    const seen = scene.open > 0 || scene.light?.on > 0
    // nothing is drawn again while nothing has changed
    const key = seen ? JSON.stringify(scene, (_, v) => (typeof v === 'number' ? Math.round(v * 2000) / 2000 : v)) : 'nothing'
    if (key === drawn && !stirred) return
    // no picture we have is wider than this: more points than that would only cost time
    const dpr = Math.min(devicePixelRatio || 1, 2, 2560 / view.w)
    print.size(view.w, view.h, dpr)
    print.draw(scene.name, dpr, scene, scene.hand ? warmth : null)
    drawn = key
  }

  return {
    keys: KEYS,
    // while a print covers the light, this is where the light comes from when another page is opened
    door: () => (state.lit < 0.5 ? { place: stand(view), palette: P.dusk, lit: 1, air: 1.2 } : null),
    frame(now, ms) {
      measure()
      const eye = through('eye')
      three.forEach((el, i) => el.classList.toggle('is-lit', eye > THREE[i]))
      if (!print) return
      load('studio')
      if (print.ready('studio')) {
        shown = calm ? 1 : Math.min(1, shown + ms / 2200)
        for (const name in PRINTS) if (through(PRINTS[name]) > -2.2) load(name)
      }
      // after the light has been given its last touch this frame, so that the globe and the hole for it are one
      queueMicrotask(() => draw(ms))
    },
  }
}
