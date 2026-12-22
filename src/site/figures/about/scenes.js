// What the About page's canvas shows at each point of the page: which print, where it lies, how much of it is out of the
// dark and how much of it is in color. A scene is what print.js draws; every number in it comes from the scrolling.
import { clamp, ease, span } from '../shared/fig'

export const LEN = { top: 3.2, same: 3.6, eye: 3.8, measure: 3, unlit: 2.8 }      // as in about/index.html
const screen = (id) => 1 / (LEN[id] - 1)              // one screen of scrolling, as a share of a section
const HALF = 0.45                                     // screens before a section fills the window, its print begins

// On a wide screen a print fills the window, and `x` and `y` say what may be cut off. On a tall one it is an upright
// print that thins out into black above the words, which take the last `under` pixels (or that share) of the screen.
// `most`: how much wider than the screen it may get, so that what matters at both its sides stays in view
const WIDE = 16 / 9
const TALL = 4 / 5
const LIES = {
  studio: { x: 1, y: 0.1, tall: { x: 1, under: 0.18 } },
  tram: { x: 0.35, y: 0.3, tall: { x: 0.4, under: 190 } },
  desk: { x: 0.5, y: 0.3, tall: { x: 0.62, top: 0.055, under: 190, most: 1.1 } },
  neon: { x: 0.5, y: 0.5, right: 0.2, tall: { x: 0.5, under: 355 } },
}
const endOf = ({ under }, high) => high - (under < 1 ? under * high : under)
function boxOf(name, { w, h, high, narrow }, closer = 1) {
  const { x, y, right = 0, tall } = LIES[name]
  if (narrow) {
    const top = high * (tall.top || 0)
    const wide = Math.min(Math.max(w, (endOf(tall, high) - top) * TALL), w * (tall.most || 9)) * closer
    return [(w - wide) * tall.x, top, wide, wide / TALL]
  }
  const wide = Math.max(w, h * WIDE) * closer
  return [(w - wide) * x + w * right, (h - wide / WIDE) * y, wide, wide / WIDE]
}
// the lamp on the roof of the tram; in the upright print, its near headlight
export function lampOf(size) {
  const [x, y, w, h] = boxOf('tram', size)
  return size.narrow ? { x: x + w * 0.722, y: y + h * 0.608, r: w * 0.05 } : { x: x + w * 0.566, y: y + h * 0.09, r: w * 0.03 }
}
// where the drawing of the light stands, and how many points it is made of
const drawing = ({ w, h, high, narrow }) => (narrow
  ? { place: [w * 0.05, high * 0.13, w * 0.9, high * 0.47], many: [240, 300] }
  : { place: [w * 0.35, h * 0.13, w * 0.63, h * 0.76], many: [640, 360] })

const PLAIN = { fade: [0, 0, 0, 0], dark: [0, 0, 0, 1], darkness: 0, globe: [0, 0, 1, 0], open: 1, there: 1, color: 0, soft: 0.1, even: 0, light: null, hand: true }

//   sceneAt(p, size, state, { shown, calm })     p: how far through each section    size: { w, h, high, narrow }
//                                                shown: how far the first print has come up by itself
export function sceneAt(p, size, state, { shown, calm }) {
  // each print comes a very little closer while it is looked at
  const lie = (name, along) => {
    const box = boxOf(name, size, calm ? 1 : 1 + 0.05 * clamp(along))
    const end = Math.min(endOf(LIES[name].tall, size.high), box[1] + box[3])
    return { ...PLAIN, name, box, fade: size.narrow ? [0, 0, end - size.high * 0.24, end] : PLAIN.fade }
  }
  const shade = (dark, darkness) => (size.narrow ? {} : { dark, darkness })
  const comes = (id, by = 0.1) => ease(span(p[id], -HALF * screen(id), by))
  const goes = (id, from = 0.1) => 1 - ease(span(p[id], 1 - from * screen(id), 1 + HALF * screen(id)))
  const before = (id) => p[id] < -HALF * screen(id)
  const globe = (much) => [state.x, state.y, state.r, clamp(much)]

  if (before('same')) {
    return {
      ...lie('studio', p.top), dark: [0.42, 0.5, 0.86, 0.5], darkness: 0.35, globe: globe(1),
      open: clamp(shown) * goes('top'),
      color: 0.055 + 0.945 * span(p.top, 0.1, 0.8), soft: 0.07,           // the first lamp is warm from the start
    }
  }
  if (before('eye')) {
    return {
      ...lie('tram', p.same), ...shade([0.9, 1, 0.58, 0.42], 0.94), globe: globe(state.lit),
      open: comes('same') * goes('same'),
      even: ease(span(p.same, 0.2, 0.34)) * (1 - ease(span(p.same, 0.5, 0.6))),
      color: span(p.same, 0.6, 0.9), soft: 0.3,
    }
  }
  if (before('unlit')) {
    const m = p.measure
    const near = screen('measure')
    return {
      ...lie('desk', p.eye), ...shade([0.3, 1, 0.42, 0.5], 0.92 * (1 - span(m, -0.5, 0))),
      open: comes('eye'),
      // the color goes again before the measuring, and then the print itself, into its points
      color: span(p.eye, 0.38, 0.9) * (1 - span(m, -0.9 * near, -0.1 * near)), soft: 0.22,
      there: 1 - ease(span(m, -0.04, 0.16)),
      hand: m < -0.2,
      light: m > -0.08 ? { on: span(m, -0.08, 0) * goes('measure', 0), rise: span(m, -0.04, 0.34), climb: span(m, 0.46, 0.86), ...drawing(size) } : null,
    }
  }
  return {
    ...lie('neon', p.unlit), globe: globe(state.lit),
    ...(size.narrow ? {} : { fade: [size.w * 0.34, size.w * 0.5, 0, 0] }),
    open: comes('unlit', 0.06) * goes('unlit', 0.15),
    color: 0.66 * span(p.unlit, 0, 0.8), soft: 0.2,                       // some of the tubes stay silver
  }
}
