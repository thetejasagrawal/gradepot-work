// Every picture the pages use, in one place. Made by scripts/pictures; sources and licenses in public/pictures/CREDITS.md
import five from './looks/five.json'

// One shot after 0, 1, 2 ... 6 steps of Sodium Dusk: as shot, exposure, film print, tone, hue, density, split tone.
// The last one is the whole recipe: halation, grain and the face held apart as well.
export const STEPS = Array.from({ length: 7 }, (_, i) => `/pictures/recipe-${i}.webp`)

// The same picture at half size (1280 wide), for phones and small places
export const small = (path) => path.replace('.webp', '-1280.webp')
// The looks' pictures cut upright (4 to 5) for tall screens: only for what is in SHOTS
export const tall = (path) => path.replace('.webp', '-tall.webp')
// For an <img>: srcset
export const both = (path) => `${small(path)} 1280w, ${path} 2560w`

export const LICENSE = 'https://creativecommons.org/licenses/by/4.0/'
export const SOURCE = 'https://opencontent.netflix.com/'

const look = (name, film, width, height, alt, at = '50% 50%') => ({
  shot: name === 'sodium' ? STEPS[0] : `/pictures/${name}-shot.webp`,
  graded: name === 'sodium' ? STEPS[6] : `/pictures/${name}-graded.webp`,
  width, height, alt,
  at,                    // what to keep in view when a tall screen crops it (object-position)
  credit: `${film}, Netflix Open Content, CC BY 4.0`,
  five: five[name],      // the five colors the look leaves in this picture: { share, shot: [r, g, b], graded: [r, g, b] }, dark to light
})
// The five looks, each on the shot that suits it: as shot, and graded by the engine
export const SHOTS = {
  sodium: look('sodium', 'Meridian', 2560, 1440, 'A man in a white shirt and dark vest talks across a desk, a lamp glowing beside him and daylight in the blinds', '62% 50%'),
  golden: look('golden', 'Nocturne', 2560, 1440, 'A dancer’s feet in worn leather slippers on a stage floor', '26% 50%'),
  silver: look('silver', 'Meridian', 2560, 1440, 'A man in a pinstripe suit drives at night, looking straight ahead', '64% 50%'),
  editorial: look('editorial', 'Sparks', 2560, 1350, 'A welder at work on a building site, sparks falling to the wet concrete', '40% 50%'),
  emerald: look('emerald', 'Nocturne', 2560, 1440, 'A tram pulls in at night with its lights on, past someone with a red backpack', '30% 50%'),
}

// A print on the About page: black and white, in color, and the order color comes in (scripts/pictures/about.py),
// whole or cut upright for a tall screen. The tram in color is the one on the Looks page
export function printOf(name, upright) {
  const file = (what) => (upright ? tall : (path) => path)(`/about/${name}-${what}.webp`)
  const print = { silver: file('silver'), color: file('color'), order: file('order') }
  if (name !== 'tram') return print
  const { graded } = SHOTS.emerald
  return { ...print, color: upright ? tall(graded) : small(graded), table: file('table') }
}
