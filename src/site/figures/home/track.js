// Where the light is and what it does, all the way down the home page: the keys the page reads as it scrolls.
import { P, G, keys, horizon, disc, iris, frame, beam, lettersAt, dotOf, oklab, clamp } from '../../track'
import { room } from './room'
import { FIRST, EACH, LAST, pictureTall } from './steps'
import { layout } from './light'
import { yearAt } from './time'
import { rows, LOOK } from './fast'

// The rim of light round a picture is quieter than round nothing
const quiet = (palette) => palette.map((v) => v * 0.74)
// A place worked out in the height of a section, not of the screen behind a phone's own bars
const inside = (place) => (view) => place({ ...view, h: room.h })

// ---- The first words, and the end
const rise = horizon(0.70, 0.62)      // the half globe under them
const back = [0, 0.82, -0.42]         // lit from behind, over the horizon
const last = ({ w, narrow }) => horizon(narrow ? Math.max(0.56, (room.of('end')[1] + 40) / room.h) : 0.56, 0.72)({ w, h: room.h, narrow })

// ---- The giant word. The globe is its dot, first of the file everybody uses, then of ours
export const letters = (view) => (view.narrow ? { x: view.w / 2, y: room.h * 0.455, w: view.w * 0.91, h: room.h * 0.5 } : lettersAt(0.485, 0.91, 0.56)(view))
const word = (say) => ({ place: dotOf(say, letters), letters, say, word: 1, light: [-0.3, 0.75, 0.35] })
const ours = word('.cook')
const C = (at, more) => ({ in: 'cook', at, ...ours, ...more })
const TABLE = { ...word('.cube'), pixels: 1, air: 0.55, palette: new Float32Array([[0.30, 0.012, 265], [0.38, 0.014, 262], [0.47, 0.016, 255], [0.57, 0.014, 250], [0.72, 0.010, 240], [0.92, 0.004, 230]].flatMap(oklab)) }

// ---- The recipe: the shot fills the screen. On a phone it stands over the first words, draws up to the top
// while the steps are done under it, and comes down again when it is finished
const upTo = (bottom) => frame(({ h }) => [0, 64, 0, h - bottom()], 18)
const over = (name) => { const low = upTo(() => Math.min(room.of(name)[0] - 22, 64 + room.w * 1.15)); return (view) => (view.narrow ? low(view) : iris(1)(view)) }
const small = upTo(() => 64 + pictureTall())
export const shot = (view) => (view.narrow ? small(view) : iris(1)(view))
const R = (at, more) => ({ in: 'recipe', at, place: shot, light: [0, 0.8, 0.3], eclipse: 1, photo: 1, air: 0.8, ...more })

// ---- The clock: the light is its rim. On a phone it moves over a little for the films, which all stand on its left
let lean = 0
export const leanFor = (p) => { lean = clamp((yearAt(clamp(p)) - 1932) / 18) ** 2 }
export const dial = ({ w, narrow }) => (narrow
  ? { x: w * (0.5 + 0.03 * lean), y: room.h * 0.415, r: Math.min(w * 0.355, room.h * 0.215) }
  : disc([0.5, 0.53, 0.32])({ w, h: room.h }))
const T = (at, more) => ({ in: 'time', at, place: dial, light: [0, 0.9, 0.2], eclipse: 0.86, ...more })

// ---- The graph: the light is a frame round the two pictures, and goes along the graph with them
const follow = ({ w, h }) => {
  const l = layout()
  return { x: l.left + l.all / 2, y: l.top + l.tall / 2, w: l.all / 2 + 1, h: l.tall / 2 + 1, c: 12, r: Math.min(w, h) * 0.34, square: 1 }
}
const L = (at, more) => ({ in: 'light', at, place: follow, light: [0, 0.8, 0.3], palette: P.ice, eclipse: 1, air: 0.9, ...more })
const shore = inside(horizon(0.93, 1.25))     // the light as a far horizon, under the drawings

// ---- Chef-1's kitchen table fills the screen; on a phone, what is left under the words
const lower = frame(() => [0, room.of('chef')[1] + 28, 0, 0], 22)
const table = (view) => (view.narrow ? lower(view) : iris(1)(view))

// ---- Speed: a beam drawn to the length of one whole look, on the scale of the drawing under it
const timed = ({ h }) => {
  const { zero, ms, y } = rows()
  return { x: zero + (LOOK * ms) / 2, y: y[0], w: (LOOK * ms) / 2, h: 2.2, c: 2.2, r: h * 0.30, square: 1 }
}
const vessel = inside(disc([0.5, 0.52, 0.38], [0.5, 0.52, 0.45]))

export const KEYS = keys([
  { in: 'top', at: 0, place: rise, palette: P.dawn, light: back, wall: 1, wallDim: 0.95 },
  { in: 'top', at: 0.42, place: rise, palette: P.dawn, light: back, wall: 1, wallDim: 0.95 },
  // the globe rolls down to be the dot, its color drains, and gray letters of fixed squares light up beside it
  { in: 'top', at: 0.95, place: disc([0.40, 1.02, 0.16], [0.4, 0.9, 0.2]), palette: P.dawn, light: [-0.2, 0.8, -0.1], wall: 0.35, wallDim: 0.7 },
  C(-0.06, { ...TABLE, word: 0 }),
  C(0.0, TABLE),
  C(0.145, TABLE),
  // the squares melt, the letters change, and the color comes
  C(0.225, { palette: P.dawn }),
  C(0.395, { palette: P.dawn }),
  C(0.46, { palette: P.bloom, back: G.paper, pale: 1, water: 1, air: 0.5 }),
  C(0.565, { palette: P.dawn, back: G.paper, pale: 1, water: 1, air: 0.5 }),
  C(0.635, { palette: P.night, back: G.club, water: 1, neon: 1, air: 1.7 }),
  C(0.755, { palette: P.night, back: G.club, neon: 1, air: 1.7 }),
  C(0.825, { palette: P.dusk, neon: 1, film: 1, reel: 1, air: 0.7 }),
  C(1.0, { palette: P.dusk, film: 1, reel: 1, air: 0.7 }),

  // the letters go dark, and the dot opens: the shot is behind it
  { in: 'recipe', at: -0.03, ...ours, word: 0, palette: P.dawn },
  R(0.012, { place: iris(0.10), palette: P.dawn, air: 1.1 }),
  R(0.075, { place: over('first'), palette: P.dawn }),
  R(FIRST - 0.03, { place: over('first'), palette: P.dawn }),
  R(FIRST + 0.01, { palette: quiet(P.dusk) }),
  R(FIRST + EACH * 3, { palette: quiet(P.dawn) }),
  R(LAST - 0.01, { palette: quiet(P.corona) }),
  R(LAST + 0.03, { place: over('done'), palette: quiet(P.dawn) }),
  R(0.995, { place: over('done'), palette: quiet(P.dawn) }),

  // the picture closes to a round window, its color goes, and the rim of light is a clock
  T(0.0, { palette: P.dawn, color: 0 }),
  T(0.045, { palette: P.dawn, color: 0 }),
  // three lamps come up round it
  T(0.075, { palette: P.plate, color: 0, rgb: 1 }),
  T(0.15, { palette: P.plate, color: 0, rgb: 1 }),
  T(0.195, { palette: P.bloom, grain: 0, grainSize: 22, rgb: 0 }),
  T(0.225, { palette: P.bloom, grain: 1, grainSize: 22 }),
  T(0.31, { palette: P.bloom, grain: 1, grainSize: 14 }),
  T(0.352, { palette: P.dye, dye: 0 }),
  T(0.45, { palette: P.dye, dye: 3 }),
  // the rim is quieter while the films stand round it: theirs are the colors to see
  T(0.51, { palette: quiet(P.dye), air: 0.4 }),
  T(0.60, { palette: quiet(P.dye), air: 0.4 }),
  T(0.66, { palette: quiet(P.meadow), turn: 0, air: 0.4 }),
  T(0.69, { palette: quiet(P.meadow), turn: 0, air: 0.4 }),
  T(0.78, { palette: quiet(P.meadow), turn: 1, air: 0.4 }),
  T(0.86, { palette: P.ice, air: 0.5 }),
  T(0.985, { palette: P.ice }),

  L(0.0, {}),
  L(0.50, {}),
  { in: 'light', at: 0.575, place: shore, light: back, palette: P.ice, air: 0.6 },
  { in: 'light', at: 0.76, place: shore, light: back, palette: P.ice, air: 0.6 },
  { in: 'light', at: 0.84, place: shore, light: back, palette: P.dawn, air: 0.6 },
  { in: 'light', at: 1, place: shore, light: back, palette: P.dawn, air: 0.6 },

  // the light comes up from the horizon with the kitchen table in it, and opens until the table is the screen
  { in: 'chef', at: -0.72, place: disc([0.5, 0.98, 0.34], [0.5, 0.90, 0.40]), palette: P.dawn, light: [0, 0.8, 0.3], eclipse: 1, photo: 1 },
  { in: 'chef', at: -0.02, place: table, palette: quiet(P.dawn), light: [0, 0.8, 0.3], eclipse: 1, photo: 1, air: 0.8 },
  { in: 'chef', at: 1, place: table, palette: quiet(P.dusk), light: [0, 0.8, 0.3], eclipse: 1, photo: 1, air: 0.8 },

  // the light is drawn out into a line, exactly as long as one look takes
  { in: 'fast', at: 0.0, place: beam(0.60, 0.6, 2.5), palette: P.night, air: 2.0 },
  { in: 'fast', at: 0.24, place: timed, palette: P.night, air: 0.5 },
  // the drawing takes the line over and the streaks go out; under it the light comes up again as a far horizon
  { in: 'fast', at: 0.36, place: timed, palette: P.night, air: 0 },
  { in: 'fast', at: 0.3601, place: inside(horizon(1.12, 1.25)), light: back, palette: quiet(P.night), air: 0 },
  { in: 'fast', at: 0.66, place: shore, light: back, palette: quiet(P.night), air: 0.6 },
  { in: 'fast', at: 0.95, place: shore, light: back, palette: quiet(P.night), air: 0.6 },

  { in: 'yours', at: 0, place: vessel, palette: P.corona, light: [0.7, 0.5, 0.1], eclipse: 1, air: 1.7 },
  { in: 'yours', at: 1, place: vessel, palette: P.corona, light: [-0.7, 0.5, 0.1], eclipse: 1, air: 1.7 },

  { in: 'end', at: 0, place: last, palette: P.dawn, light: back, air: 1.2, shade: 0.55 },
])
