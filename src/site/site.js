// Runs every page: one globe that lives through page changes, the scroll, the bar and the buttons.
// A page is an index.html (its words) and a module in ./pages (what the globe does there).
import Lenis from 'lenis'
import './site.css'
import { createGlobe } from './globe'
import { readTrack, newState, clamp, mix, P } from './track'
import { PAGES } from './pages'
import { loadPhoto, createPlaces } from './photos'
import { createHand } from './hand'
import { createBar } from './bar'
import { createTravel } from './travel'
import { startButtons } from './buttons'
import { startMenu } from './menu'
import { tables } from './tables'

const $ = (q, el = document) => el.querySelector(q)
const $$ = (q, el = document) => [...el.querySelectorAll(q)]
const root = document.documentElement
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const globe = createGlobe($('#globe'))
if (!globe) root.classList.add('no-globe')
const lenis = calm ? null : new Lenis({ lerp: 0.09 })
if (import.meta.env.MODE !== 'production') window.__lenis = lenis      // for the checks in scripts
history.scrollRestoration = 'manual'

const state = newState()
state.palette.set(P.dusk)
const view = { w: 1, h: 1, narrow: false }

// ---- The page on screen --------------------------------------------------------------------
let page = null          // { keys, frame }
let acts = []
let spans = {}
let life = null          // aborted when the page is left, which removes its listeners

let unseen = []          // what comes in when it is first scrolled to
let resting = 0          // frames the light has had nothing to show

function measure() {
  globe?.resize()
  resting = 0
  view.w = innerWidth
  view.h = $('#globe').clientHeight || innerHeight
  view.narrow = view.w / view.h < 0.95
  for (const act of acts) {
    const top = act.el.getBoundingClientRect().top + scrollY
    const tall = act.el.offsetHeight
    // a pinned section runs while it holds the screen (one that is a single screen, over the height of it);
    // a flowing one from halfway in to halfway out
    const held = tall - act.pin.offsetHeight
    spans[act.id] = act.pinned ? [top, top + (held > 8 ? held : innerHeight)] : [top - innerHeight * 0.55, top + Math.max(1, tall - innerHeight * 0.55)]
  }
}
const through = (id) => (scroll() - spans[id][0]) / (spans[id][1] - spans[id][0])
const scroll = () => (lenis ? lenis.scroll : scrollY)

function goTo(y, now = false) {
  if (lenis) lenis.scrollTo(y, now ? { immediate: true, force: true } : { duration: 1.4 })
  else scrollTo(0, y)
}

const seen = new IntersectionObserver((list) => {
  for (const it of list) if (it.isIntersecting) { it.target.classList.add('is-on'); seen.unobserve(it.target) }
}, { rootMargin: '0px 0px -14% 0px' })

// Starts a page whose words are in the document. Gives back a way to end the one before it
function open(path, module) {
  const end = life
  life = new AbortController()
  hand.reset()
  state.pics = [0, 0, 0]
  state.looks = [-1, 0, 0]
  state.mood = [0, 0]
  acts = $$('main:not(.is-held) .act').map((el) => ({
    el,
    id: el.id,
    pinned: !el.classList.contains('flow'),
    pin: $('.pin', el) || el,
    where: el.dataset.where || '',
    parts: $$('[data-on]', el).map((part) => ({ part, on: part.dataset.on.split(' ').map(Number), shown: false })),
  }))
  spans = {}
  measure()
  const main = $('main')
  page = module.default({ $, $$: (q, el = main) => $$(q, el), state, view, spans, globe, calm, spoon: hand.spoon, through, goTo, loadPhoto, usePhotos: photos.use, showPhoto: photos.show, signal: life.signal, arriving: Boolean(end), settled: travel.settled() })
  root.dataset.page = path.replace(/\//g, '') || 'home'
  unseen = $$('main:not(.is-held) [data-see]')
  menu.here(path)
  measure()
  return () => end?.abort()
}

// ---- What works on it -----------------------------------------------------------------------
const photos = createPlaces(globe)
const hand = createHand(view, calm)
const bar = createBar(root)
let held = false          // true while the menu covers the page: the light comes to rest, and costs nothing
const menu = startMenu({ root, calm, stop: () => lenis?.stop(), start: () => lenis?.start(), hold: (on) => { held = on } })
startButtons()

// A section's start, or the top, or where the page was when it was left
function arrive(id, at = 0) {
  goTo(spans[id] ? spans[id][0] + 2 : at, true)
  last.scroll = scroll()
}
const travel = createTravel({ state, view, calm, photos, current: () => page, open, arrive, scroll })
document.addEventListener('click', (e) => {
  const a = travel.linkOf(e)
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  const id = a.hash.slice(1)
  if (a.pathname !== location.pathname) {
    e.preventDefault()
    travel.go(new URL(a.href))
  } else if (!id || spans[id]) {
    e.preventDefault()
    goTo(!id || id === 'top' ? 0 : spans[id][0] + 2)
  }
})

// Tab to a link whose words are not showing yet, and the page goes to where they are
document.addEventListener('focusin', ({ target }) => {
  const part = target.closest?.('main [data-on]')
  const span = part && !part.classList.contains('is-on') && !travel.quiet() && spans[part.closest('.act').id]
  if (!span) return
  const [on, off] = part.dataset.on.split(' ').map((p) => clamp(+p))
  goTo(mix(...span, (on + off) / 2), calm)
})

// ---- Every frame ---------------------------------------------------------------------------
const RISE = 2600         // ms, the light's first rising
const last = { now: 0, scroll: 0 }
const ground = new Float32Array(9)
let clock = 0             // seconds the light has been moving
let pace = 1              // 1: moving, 0: at rest under the menu
let born = 0
let rush = 0

// Words come and go with the scroll; right after a page change they wait for the light
function showWords() {
  if (travel.quiet()) return
  for (const el of unseen) seen.observe(el)
  unseen.length = 0
  for (const act of acts) {
    const p = through(act.id)
    for (const it of act.parts) {
      const show = p >= it.on[0] && p <= it.on[1]
      if (show !== it.shown) it.part.classList.toggle('is-on', (it.shown = show))
    }
  }
}
// It is never still: the colors travel, the light goes round, the whole globe breathes.
// Scrolling pushes the colors along, and a fast scroll folds them more.
function live(s, y, ms) {
  const speed = Math.abs(y - last.scroll) / ms
  last.scroll = y
  rush += (clamp(speed * 0.16, 0, 0.7) - rush) * 0.06
  state.swirl += calm ? 0 : rush + Math.sin(s * 0.23) * 0.12
  state.flow = s * 0.2 + (y / view.h) * 0.42
  state.light[0] += Math.sin(s * 0.42) * 0.34
  state.light[1] += Math.cos(s * 0.31) * 0.10
  hand.lean(state.light)
  const breath = 1 + Math.sin(s * 0.55) * 0.006 * (1 - state.square)
  for (const n of ['r', 'w', 'h', 'c']) state[n] *= breath
}
// The first time: light on the horizon, a silver globe, and at once its color
function rise(now, y) {
  born ||= now
  const t = calm ? 1 : clamp((now - born) / RISE)
  if (t === 1 || y >= view.h) return
  state.y += (1 - t) ** 4 * view.h * 0.30
  state.lit *= clamp(t / 0.30) ** 1.4
  state.air *= clamp(t / 0.12)
  state.color *= clamp((t - 0.24) / 0.52)
  state.word *= clamp((t - 0.18) / 0.5)
}
// No light on this part of the page: the last frame, an even ground, stays where it is and costs nothing
function idle() {
  const out = state.lit < 0.002 && state.air < 0.002 && !state.word && !state.photo && !state.wall && !state.film
  resting = out && state.back.every((v, i) => Math.abs(v - ground[i]) < 0.001) ? resting + 1 : 0
  ground.set(state.back)
  return resting >= 3
}

function frame(now) {
  requestAnimationFrame(frame)
  lenis?.raf(now)
  if (!page) return
  const ms = Math.min(100, now - last.now || 16)
  if (last.now) globe?.pace(now - last.now)
  last.now = now
  const y = scroll()
  showWords()
  pace = clamp(pace + (held ? -ms / 260 : ms / 420))
  if (!held || pace > 0) {
    clock += (calm ? 0 : ms / 1000) * pace
    page.before?.(clock * 1000, ms)
    readTrack(page.keys, y, spans, view, state)
    live(clock, y, ms)
    page.frame?.(clock * 1000, ms)
    rise(now, y)
    const moving = travel.blend(ms, page)
    if (!idle() || moving) globe?.draw(state, page.stir ? hand.stir(ms, clock, state) : null)
    bar.ground(state)
  }
  bar.tell(now, y, acts, spans, state.palette)
}

async function start() {
  const module = await (PAGES[location.pathname] || PAGES['/'])()
  open(location.pathname, module)
  root.classList.add('ready')
  if (location.hash) arrive(location.hash.slice(1))
}
tables().then((b) => globe?.setTables(b))
addEventListener('resize', measure)
document.fonts?.ready.then(measure)
start()
requestAnimationFrame(frame)
