// The home page: what the light does is in figures/home/track.js, the drawings are in the other figures/home/*.js.
// Here they are read against the scroll, sixty or more times a second, and drawn again only when something has moved.
import { clamp } from '../track'
import { known } from '../words'
import { STEPS, small } from '../pictures'
import { room, watchRoom } from '../figures/home/room'
import { KEYS, letters, dial, leanFor, shot } from '../figures/home/track'
import { FIRST, EACH } from '../figures/home/steps'
import { recipeFigure } from '../figures/home/recipe'
import { timeFigure, yearAt } from '../figures/home/time'
import { lightFigure } from '../figures/home/tests'
import { fastFigure } from '../figures/home/fast'

const json = (name, signal) => fetch(`/data/home-${name}.json`, { signal }).then((r) => r.json())

export default function home({ $, $$, state, view, globe, through, usePhotos, signal, calm }) {
  globe?.setWord('.cook')
  globe?.setWord('.cube')
  watchRoom($$, view, signal)

  // ---- The drawings, each made when its section is a screen or two away
  const how = { signal, calm, spot }
  const makers = {
    recipe: async () => recipeFigure($('#home-recipe'), await json('recipe', signal), how),
    time: async () => timeFigure($('#home-time'), await json('films', signal), how),
    light: async () => lightFigure($('#home-light'), await json('light', signal), how),
    fast: async () => fastFigure($('#home-fast'), how),
  }
  const drawn = {}
  const asked = {}
  function draw(id, p, place) {
    if (!asked[id] && p > -1.2 && p < 1.6) {
      asked[id] = true
      makers[id]().then((one) => { if (!signal.aborted) drawn[id] = one }).catch(() => {})
    }
    const one = drawn[id]
    if (!one) return
    const now = one.read(p, place) + room.w + room.h
    if (one.now !== now) { one.now = now; one.wake() }
  }

  // ---- The pictures: the shot after each step, sent to the graphics card a little ahead of the reader, then Chef-1's table
  const phone = innerWidth * Math.min(devicePixelRatio || 1, 2) < 1500
  const pictures = [...(phone ? STEPS.map(small) : STEPS), `/kitchen/table${phone ? '-1280' : ''}.webp`]
  const TABLE = pictures.length - 1
  let ready = 0
  function show(recipe, light) {
    const r = clamp((recipe - FIRST) / EACH, 0, 5.999)
    const k = Math.floor(r)
    const wanted = light > 0.45 ? pictures.length : recipe < -0.7 ? 0 : recipe < 0.1 ? 2 : Math.min(TABLE, k + 3)
    if (wanted > ready) usePhotos(pictures.slice(0, (ready = wanted)))
    state.pics = light < 0.6 ? [k, k + 1, recipe < FIRST ? 0 : clamp((r - k - 0.16) / 0.42)] : [TABLE, TABLE, 0]
  }
  // Where a place in the shot is on the screen: the picture covers the light's own shape, a hair larger than it
  function spot(u, v) {
    const place = shot(view)
    const shape = (place.w / place.h) / (16 / 9)
    const [wide, tall] = shape < 1 ? [shape, 1] : [1, 1 / shape]
    return [place.x + (u - 0.5) * 2 / (0.97 * wide) * place.w, place.y + (v - 0.5) * 2 / (0.97 * tall) * place.h]
  }

  // ---- Words that stand where the light is: numbers in pixels for the stylesheet, set only when they change
  const told = {}
  function tell(el, name, v) {
    if (told[name] === v) return
    told[name] = v
    el.style.setProperty(`--${name}`, `${v.toFixed(1)}px`)
  }
  const name = $('#home-name')
  function frameTheWord() {
    const { x, y, w, h } = letters(view)
    const { tall } = known['.cook']
    const wide = Math.min(w, h / tall)
    tell(name, 'wide', wide)
    tell(name, 'left', x - wide / 2)
    tell(name, 'line', y + wide * tall / 2)          // the line the letters stand on
  }
  const dialBox = $('#home-dial')
  const yearBox = $('#home-year')
  let year = 0
  function clock(p) {
    if (p < -0.3 || p > 1.3) return
    leanFor(p)
    const place = dial(view)
    const round = p > 0.01 && p < 0.985
    if (round) for (const n of ['r', 'w', 'h', 'c']) state[n] = place.r
    for (const n of ['x', 'y', 'r']) tell(dialBox, n, place[n])
    draw('time', p, round ? place : state)
    const now = Math.floor(yearAt(clamp(p)))
    if (now !== year) yearBox.textContent = year = now
  }

  return {
    keys: KEYS,
    frame() {
      const [recipe, light] = [through('recipe'), through('light')]
      show(recipe, light)
      if (recipe < 0.1) frameTheWord()
      draw('recipe', recipe)
      clock(through('time'))
      draw('light', light)
      draw('fast', through('fast'))
    },
  }
}
