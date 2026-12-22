// The menu. Pointing at a word in the bar brings a globe down from the top of the screen, its lower
// edge alight, and the pages are written on it. Each page is another face of that globe: pointing at
// a page turns it there. Every face is a still picture made ahead of time (scripts/bake-menu.mjs),
// loaded while nothing else is going on, and everything that moves is a transform or an opacity in
// css/bar.css, so the graphics card does it alone and the page never has to keep up.
const REST = 25       // how long the pointer has to stay on a word before it counts, in ms
const LEAVE = 140

export function startMenu({ root, calm, stop, start, hold = () => {} }) {
  const bar = document.querySelector('.bar')
  const sky = document.querySelector('#sky')
  const button = document.querySelector('#menu')
  const groups = [...bar.querySelectorAll('.group')].map((el) => ({ el, button: el.querySelector('button'), list: el.querySelector('ul'), first: el.querySelector('a') }))
  const nav = bar.querySelector('nav')
  const links = [...nav.querySelectorAll('a')]
  const solo = bar.querySelector('.solo a')              // a word in the bar on a desktop, a page like the others on a phone
  const tall = matchMedia('(max-aspect-ratio: 95/100)')
  const names = links.map((l) => l.pathname.replace(/\//g, ''))
  const faces = []
  const onGlobe = (link) => tall.matches || link !== solo

  // ---- The light: fetched and decoded in idle time, the first of each group before the rest. Each
  // face is a canvas, which is one texture on the graphics card: there is nothing left to paint or
  // decode when it is first seen, and a face that is not showing costs nothing.
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 60))
  let loading = null
  async function load() {
    const kind = tall.matches ? '-tall' : ''
    if (loading === kind) return
    loading = kind
    sky.classList.remove('is-lit')
    sky.firstElementChild.replaceChildren()
    faces.length = 0
    const wanted = [...links.keys()].filter((i) => onGlobe(links[i]))
    for (const i of wanted.sort((a, b) => (links[b] === at) - (links[a] === at) || (a % 2) - (b % 2))) {
      try {
        const r = await fetch(`/menu/${names[i]}${kind}.avif`)
        if (!r.ok) throw new Error(r.status)
        const picture = await createImageBitmap(await r.blob())
        if (!open) await new Promise((done) => idle(done, { timeout: 500 }))
        if (loading !== kind) return
        const face = document.createElement('canvas')
        face.width = picture.width
        face.height = picture.height
        face.getContext('2d').drawImage(picture, 0, 0)
        picture.close()
        // they lie in the order of the pages, which is what the crossfade counts on
        sky.firstElementChild.insertBefore(face, faces.slice(i + 1).find(Boolean) || null)
        faces[i] = face
        if (open) getComputedStyle(face).opacity         // so that it fades in, if it comes late
        place(i)
      } catch { /* without it the plain globe underneath shows */ }
    }
    sky.classList.toggle('is-lit', faces.filter(Boolean).length === wanted.length)
  }
  const soon = () => idle(load, { timeout: 1800 })
  document.readyState === 'complete' ? setTimeout(soon, 900) : addEventListener('load', () => setTimeout(soon, 900))

  // ---- Which face is turned to us. The others wait a few degrees round, on the side they come from
  let at = links[0]
  let before = -1
  function place(i) {
    const now = links.indexOf(at)
    if (!faces[i]) return
    faces[i].className = i === now ? (before > now ? 'is-at is-under' : 'is-at') : `${i < now ? 'is-left' : 'is-right'}${i < now && i === before ? ' is-under' : ''}`
  }
  function use(link) {
    if (link === at) return
    before = links.indexOf(at)
    at = link
    for (let i = 0; i < links.length; i++) place(i)
  }
  function point(link) {
    for (const l of links) l.classList.toggle('is-at', l === link)
    nav.classList.toggle('is-picked', Boolean(link))
    if (link) use(link)
  }

  // ---- Opening and closing
  let open = null          // the group that is open, or 'all' on a phone
  let coming = 0
  let going = 0
  let from = 0             // where the page was when it opened
  let edge = [0, 0, 0]     // the globe's middle and its radius, squared: to tell when the pointer has left it

  function show(what) {
    clearTimeout(coming)
    clearTimeout(going)
    going = 0
    if (open === what) return
    const fresh = !open
    open = what
    if (fresh) {
      load()
      from = scrollY
      const wide = Math.max(innerWidth, 1160)              // the same sums as in bar.css
      const deep = Math.min(wide * 0.325, innerHeight * 0.66)
      edge = [innerWidth / 2, deep - wide * 0.76, (wide * 0.76 + 26) ** 2]
      hold(true)
      stop()
    }
    if (what) {
      const next = what === 'all' ? links.find((l) => l.hasAttribute('aria-current')) || links[0] : what.list.contains(at) ? at : what.first
      // while it is out of sight a face is changed at once, not turned
      if (next !== at) { use(next); if (fresh) getComputedStyle(sky.firstElementChild.lastElementChild || sky).opacity }
      point(null)
    }
    bar.classList.toggle('is-fresh', fresh)                // the words wait for the light only the first time
    root.classList.toggle('is-menu', Boolean(what))
    for (const g of groups) {
      const on = what === 'all' || what === g
      g.el.classList.toggle('is-open', on)
      g.list.inert = !on
      g.button.setAttribute('aria-expanded', String(on))
    }
    button.setAttribute('aria-expanded', String(what === 'all'))
    button.querySelector('span').lastChild.data = what === 'all' ? 'Close' : 'Menu'
    if (!what) { hold(false); start() }
  }

  for (const g of groups) {
    g.button.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || tall.matches || open === g) return
      if (!open) use(g.first)
      clearTimeout(coming)
      coming = setTimeout(() => show(g), REST)
    })
    g.button.addEventListener('pointerleave', () => clearTimeout(coming))
    // a mouse has already opened it by pointing; a click then keeps it open
    g.button.addEventListener('click', (e) => (open !== g ? show(g) : e.pointerType !== 'mouse' && show(null)))
  }
  for (const l of links) for (const type of ['pointerenter', 'pointerdown', 'focus']) l.addEventListener(type, () => open && onGlobe(l) && point(l))
  // a finger can slide down the pages and watch the globe turn; lifting it goes nowhere, a tap does
  nav.addEventListener('pointermove', (e) => {
    if (open !== 'all' || e.pointerType !== 'touch') return
    const under = document.elementFromPoint(e.clientX, e.clientY)
    const link = links.find((l) => l.contains(under))
    if (link && link !== at) point(link)
  }, { passive: true })

  // it stays while the pointer is on a word, a page or the globe itself, and goes once it is off the
  // edge, or on the word that has no pages under it
  const leave = (e) => { if (e.pointerType === 'mouse' && open && open !== 'all' && !going) going = setTimeout(() => show(null), LEAVE) }
  bar.addEventListener('pointerleave', leave)
  bar.addEventListener('pointermove', (e) => {
    if (!open) return
    const on = e.target.closest('.group a, .group button') || (!solo.contains(e.target) && (e.clientX - edge[0]) ** 2 + (e.clientY - edge[1]) ** 2 < edge[2])
    if (!on) leave(e)
    else if (going) { clearTimeout(going); going = 0 }
  }, { passive: true })
  document.addEventListener('focusin', (e) => { if (open && !e.target.closest(open === 'all' ? '.bar' : '.group')) show(null) })
  bar.addEventListener('click', (e) => { if (e.target.closest('a')) show(null) }, true)
  button.addEventListener('click', () => show(open === 'all' ? null : 'all'))
  document.addEventListener('pointerdown', (e) => { if (open && !bar.contains(e.target)) show(null) })
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !open) return
    const back = open === 'all' ? button : open.button
    show(null)
    back.focus()
  })
  addEventListener('wheel', () => { if (open && open !== 'all') show(null) }, { passive: true })
  addEventListener('scroll', () => { if (open && open !== 'all' && Math.abs(scrollY - from) > 40) show(null) }, { passive: true })
  tall.addEventListener('change', () => { show(null); if (loading !== null) load() })

  return {
    here(path) {
      for (const l of links) l.pathname === path ? l.setAttribute('aria-current', 'page') : l.removeAttribute('aria-current')
      for (const g of groups) g.button.toggleAttribute('data-here', [...g.list.querySelectorAll('a')].some((a) => a.pathname === path))
    },
  }
}
