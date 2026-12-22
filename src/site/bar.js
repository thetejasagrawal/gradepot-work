// What the bar is told as the page is read: the name of the section, beside the pot; the light's three colors, for
// the buttons; and what lies under it, so that its words can always be read.
import { clamp, mix } from './track'

const EVERY = 160        // ms between two looks

// The ground under the bar as one color: its three washed together, and on the way to another page as much of the
// new one as has come. A dark ground is taken darker still, so that white words stand clear of it
function under({ back, spread, pale }) {
  const deep = mix(0.3, 1, clamp(pale))
  const lab = [0, 1, 2].map((c) => {
    const mean = (g) => (g[c] + g[c + 3] + g[c + 6]) / 3
    return (spread ? mix(mean(spread.from), mean(back), spread.here) : mean(back)) * deep
  })
  return `oklab(${lab.map((v) => v.toFixed(2)).join(' ')})`
}

export function createBar(root) {
  const where = document.querySelector('#where')
  const flags = {}
  const flag = (name, on) => { if (flags[name] !== on) root.classList.toggle(name, (flags[name] = on)) }
  const css = (p, i, lift = 0) => `oklab(${Math.min(1, p[i * 3] + lift).toFixed(3)} ${p[i * 3 + 1].toFixed(3)} ${p[i * 3 + 2].toFixed(3)})`
  const bar = document.querySelector('.bar')
  const tint = document.querySelector('meta[name="theme-color"]')
  let told = new Array(9).fill(9)
  let shade = ''
  let place = ''
  let at = 0

  function say(name) {
    if (name === place) return
    place = name
    const old = where.lastElementChild
    old?.classList.remove('is-on')
    if (old) setTimeout(() => old.remove(), 500)
    if (!name) return
    const el = document.createElement('span')
    el.textContent = name
    where.append(el)
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-on')))
  }
  function color(p) {
    if (!told.some((v, i) => Math.abs(v - p[i + 6]) > 0.012)) return
    told = [...p.slice(6, 15)]
    root.style.setProperty('--c1', css(p, 2, 0.12))
    root.style.setProperty('--c2', css(p, 3, 0.08))
    root.style.setProperty('--c3', css(p, 4))
  }
  return {
    // light or dark ground, and a picture under the bar: told at once
    ground(state) {
      const pale = state.pale > 0.5
      flag('pale', pale)
      // the shade behind the bar changes along with the page, not all at once
      const now = under(state)
      if (now !== shade) bar.style.setProperty('--shade', (shade = now))
      flag('is-over', state.photo > 0.5 && state.y - state.h < 40 && !pale)
    },
    tell(now, scroll, acts, spans, palette) {
      flag('is-moving', scroll > 24)         // something can pass under it
      if (now - at < EVERY) return
      at = now
      color(palette)
      if (tint.content !== shade) tint.content = shade       // for a phone's own bars
      const act = acts.findLast((a) => scroll >= spans[a.id][0] - innerHeight * 0.35)
      say(act?.where || '')
    },
  }
}
