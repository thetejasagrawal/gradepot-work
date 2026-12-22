// From one page to another without a seam. The light never stops and never goes out: it glides from where it was to
// where the next page wants it, in color all the way. What was drawn on it goes first, what is new comes after; a new
// ground spreads out from it as light does. Meanwhile the old words lift away and the new ones come in.
//
// The old page is not taken down at once: it stays, held still where it was, until its words have gone.
import { PAGES } from './pages'
import { NUMBERS, clamp, ease, glide, mix, placeNow } from './track'

const LONG = 1150         // ms, the light's way
const GONE = 400          // the old words
const WORDS = 0.32        // how far along the light is when the new words come, unless the page says otherwise (`comes`)

// What lies on the light, or takes its place. It goes to nothing before anything new comes, so that at most one
// kind of drawing is ever on the graphics card, and in between there is only the light
const ON_IT = new Set(['photo', 'table', 'graded', 'rgb', 'grain', 'plate', 'turn', 'keep', 'dim', 'shade', 'word', 'flood', 'water', 'neon', 'pastel', 'print', 'pixels', 'film', 'whirl', 'wall'])
// What those need to be drawn: the old page's until they are gone, then the new one's
const WITH = ['reel', 'wallDim', 'grainSize', 'band', 'wordX', 'wordY', 'wordW', 'wordH']
const LISTS = ['pics', 'words', 'looks', 'tint']
const copy = (list) => (list.slice ? list.slice() : [...list])
// The part of the light nearest the middle of the screen, and how it hangs from there, in its own sizes. Led by that
// part, the light stays in view the whole way, however much it grows or shrinks
const nearest = (p, n, size, view) => {
  const middle = view[size] / 2
  const half = p[size] ?? p.r
  const at = clamp(middle, p[n] - half, p[n] + half)
  return [at, (p[n] - at) / half]
}
const smooth = (t) => t ** 3 * (t * (t * 6 - 15) + 10)

// How much of the ground behind the bar is the new one: ground() in globe.frag, asked at the middle of the bar
function reached({ x, y, r, spread }, view) {
  const far = Math.max(0, Math.hypot(view.w / 2 - x, 36 - y) - r) / Math.hypot(view.w, view.h)
  const t = clamp((far - spread.t * 1.55 + 0.55) / 0.55)
  const near = 1 - t * t * (3 - 2 * t)
  return spread.closing ? 1 - near : near
}
function remember(s, view) {
  const was = { place: placeNow(s, view), mood: copy(s.mood), light: copy(s.light), palette: copy(s.palette), back: copy(s.back) }
  for (const n of [...NUMBERS, ...WITH]) was[n] = s[n]
  for (const n of LISTS) was[n] = copy(s[n])
  return was
}
// Two palettes meet without going through gray: each color keeps the strength the two have between them
function blendPalette(from, to, t, out) {
  for (let i = 0; i < 18; i += 3) {
    const a = mix(from[i + 1], to[i + 1], t)
    const b = mix(from[i + 2], to[i + 2], t)
    const want = mix(Math.hypot(from[i + 1], from[i + 2]), Math.hypot(to[i + 1], to[i + 2]), t)
    const lift = Math.min(2.2, want / Math.max(0.001, Math.hypot(a, b)))
    out[i] = mix(from[i], to[i], t)
    out[i + 1] = a * lift
    out[i + 2] = b * lift
  }
}

export function createTravel({ state, view, calm, photos, current, open, arrive, scroll }) {
  const $ = (q, el = document) => el.querySelector(q)

  // ---- The pages' words, fetched ahead: when a link is pointed at, and the rest once all is quiet
  const parser = new DOMParser()
  const texts = new Map()
  function fetchPage(path) {
    if (!texts.has(path)) {
      const words = fetch(path).then((r) => { if (!r.ok) throw new Error(r.status); return r.text() })
      const page = Promise.all([words, PAGES[path]()])
      page.catch(() => texts.delete(path))
      texts.set(path, page)
    }
    return texts.get(path)
  }
  const linkOf = (e) => {
    const a = e.target.closest?.('a[href]')
    return a && !a.target && a.origin === location.origin && PAGES[a.pathname] ? a : null
  }
  for (const type of ['pointerover', 'pointerdown', 'focusin']) document.addEventListener(type, (e) => { const a = linkOf(e); if (a) fetchPage(a.pathname) }, { passive: true })
  if (!navigator.connection?.saveData) {
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200))
    setTimeout(() => { for (const a of document.querySelectorAll('.bar a[href]')) if (PAGES[a.pathname]) idle(() => fetchPage(a.pathname)) }, 3500)
  }

  // ---- The light's way
  let was = null          // how the light stood when it set out
  let u = 1               // how far along, 0 to 1
  let first = false
  let quiet = false       // the new page's words are still waiting
  let settled = Promise.resolve()      // kept when the light has arrived; a page left on the way never hears of it
  let settle = null
  let cut = 0.42          // where the old drawing is gone and the new one begins
  // A page that covers the light with a picture of its own can say what in it the light turns into (`door`): a place,
  // and how the light stands there. It is only used on the way, when the picture is not over it yet, or no more
  function setOut(door) {
    was = calm ? null : remember(state, view)
    if (was && door) Object.assign(was, door)
    u = calm ? 1 : 0
    first = true
    quiet = !calm
    if (!calm) settled = new Promise((r) => { settle = r })
    const picture = state.photo > 0.01 || state.film > 0.01
    cut = picture ? 0.52 : 0.4
    photos.keep(calm ? 0 : LONG * cut)
  }
  // Letters come and go one at a time, and on a dark ground a wide glow round half a word would show where each letter
  // ends. So the glow is taken down for as long as a word is on its way
  function hush(left, come, says) {
    const soon = 0.14
    let h = 0
    if (was.word > 0 && was.pale < 0.5) h = u < cut ? (1 - left) * 9 : 1 - (u - cut) / soon
    if (says) h = Math.max(h, u < cut ? 1 - (cut - u) / soon : (1 - come) * 9)
    return clamp(h)
  }
  function blend(ms, { comes = WORDS, door } = {}) {
    if (!was) return false
    // the first frame waits for the new page to be laid out; a late one slows the light down and does not make it jump
    if (first) first = false
    else u = Math.min(1, u + Math.min(ms, 34) / LONG)
    if (u === 1) { was = state.spread = null; quiet = false; settle(); return false }
    quiet = u < comes
    if (!quiet) $('main').classList.remove('is-coming')
    const t = smooth(u)
    const early = u < cut
    const left = early ? 1 - ease(clamp(u / cut)) : 0
    const come = early ? 0 : ease((u - cut) / (1 - cut))
    const says = state.word > 0
    const into = door?.()
    if (into) { const { place, palette, ...rest } = into; Object.assign(state, rest); state.palette.set(palette) }
    const to = { place: into?.place || placeNow(state, view), back: copy(state.back), pale: state.pale }

    for (const n of NUMBERS) state[n] = ON_IT.has(n) ? (early ? was[n] * left : state[n] * come) : mix(was[n], state[n], t)
    state.dye = early ? mix(3, was.dye, left) : mix(3, state.dye, come)
    // a picture stays while the light closes round it
    if (early && was.photo) state.photo = was.photo * (1 - ease(clamp((u / cut - 0.4) / 0.6)))
    if (early) {
      for (const n of WITH) state[n] = was[n]
      for (const n of LISTS) for (let i = 0; i < was[n].length; i++) state[n][i] = was[n][i]
    }
    for (let i = 0; i < 2; i++) state.mood[i] = early ? was.mood[i] * left : state.mood[i] * come
    for (let i = 0; i < 3; i++) state.light[i] = mix(was.light[i], state.light[i], t)
    blendPalette(was.palette, state.palette, t, state.palette)
    glide(was.place, to.place, t, view, state)
    if (!state.iris) {
      for (const [n, size] of [['x', 'w'], ['y', 'h']]) {
        const [a, hangA] = nearest(was.place, n, size, view)
        const [b, hangB] = nearest(to.place, n, size, view)
        state[n] = mix(a, b, t) + mix(hangA, hangB, t) * state[size]
      }
    }

    // it turns faster on the way, and shines a little more
    const rush = Math.sin(Math.PI * u) ** 2
    state.swirl += rush * 0.9
    state.air *= 1 + rush * 0.3
    state.air *= 1 - ease(hush(left, come, says && to.pale < 0.5))
    // a globe that closes to nothing, behind letters, takes its glow with it
    if (state.iris && !state.hid && (was.place.hidden || to.place.hidden)) state.air *= clamp(state.iris / (view.h * 0.07))

    // the new ground: light spreads out from the edge of the globe, dark closes in on it
    const wide = ease(clamp((u - 0.06) / 0.72))
    if (to.back.some((v, i) => Math.abs(v - was.back[i]) > 0.004)) {
      const darker = to.back[0] < was.back[0]
      state.spread = { from: was.back, pale: [was.pale, to.pale], t: darker ? 1 - wide : wide, closing: darker }
      state.spread.here = reached(state, view)       // how much of it the bar stands on
      state.pale = mix(was.pale, to.pale, state.spread.here)
    } else state.spread = null
    return true
  }

  // ---- The pages
  let asked = 0
  let old = null           // the page being left, and how to end it
  const finish = () => { old?.(); old = null }
  async function go(url, { push = true, at = 0 } = {}) {
    const mine = ++asked
    const leaving = performance.now()
    let text = ''
    let module = null
    try {
      const page = fetchPage(url.pathname)
      // not here yet: the words go while we wait
      const late = setTimeout(() => { if (mine === asked) $('main').classList.add('is-going') }, 90)
      ;[text, module] = await page
      clearTimeout(late)
    } catch {
      location.href = url.href
      return
    }
    if (mine !== asked) return
    finish()
    const next = parser.parseFromString(text, 'text/html')
    const main = $('main')
    const y = scroll()
    places.set(here, y)
    if (push) history.pushState({ id: (here = ++ids) }, '', url.pathname + url.hash)
    document.title = next.title
    $('meta[name="description"]').content = $('meta[name="description"]', next).content
    setOut(current()?.door?.())

    // the old page stays where it is, as a window that is scrolled to the same place
    main.id = ''
    main.inert = true
    main.ariaHidden = 'true'
    main.classList.add('is-held')
    const coming = document.adoptNode($('main', next))
    if (!calm) coming.classList.add('is-coming')
    main.before(coming)
    main.scrollTop = y
    const end = open(url.pathname, module)
    getComputedStyle(main).opacity
    main.classList.add('is-going')
    let done = 0
    old = () => { clearTimeout(done); main.remove(); end() }
    done = setTimeout(finish, Math.max(0, (calm ? 200 : GONE) - Math.max(0, performance.now() - leaving - 200)))
    arrive(url.hash.slice(1), at)
    $('main').tabIndex = -1
    $('main').focus({ preventScroll: true })
  }

  // ---- Where each page in the history was scrolled to
  let ids = history.state?.id || 0
  let here = ids
  const places = new Map()
  history.replaceState({ id: here }, '')
  addEventListener('popstate', (e) => {
    const id = e.state?.id ?? 0
    if (!PAGES[location.pathname]) return
    go(new URL(location.href), { push: false, at: places.get(id) || 0 }).then(() => { here = id })
  })
  return { go, blend, linkOf, quiet: () => quiet, settled: () => settled }
}
