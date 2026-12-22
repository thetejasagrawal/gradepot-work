// 122 films as strands of their own light. The points begin as the pixels of the globe, lift off it, and settle:
// left to right by the year a film came out, higher the more of its color is warm, dark colors at the foot of a strand
// and light ones at its head. One of them can be opened (film.js). Data: public/data/research-films.json
// (scripts/learn-research.py). No titles, no stills.
import { createCloud } from '../shared/cloud'
import { glow, write, clamp, mix, ease, span, line, decode, fromOklab, rgb } from '../shared/fig'
import { straight } from './board'
import { filmPlan } from './film'
import { pieces } from '../../later'

const MANY = 140, FEW = 84     // points to a strand, on a desk and on a phone
const ZOOM = 0.8
export const LIFT = 2           // shown one stop brighter than they are: film frames are mostly dark
export const OPENS = 0.46       // how far through the section one film is opened
const noise = (n, k) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v) }

// the light of each strand, once
const strandsOf = (films) => {
  const strands = films.map(([year, warmth, , chroma, colors]) => {
    const total = colors.reduce((a, q) => a + q[3], 0)
    let run = 0
    const parts = colors.map(([L, a, b, share]) => {
      const lin = fromOklab(L, a, b).map((v) => decode(clamp(v)) * LIFT)
      const top = Math.max(1, ...lin)
      const it = { L, a, b, share: share / total, from: run / total, light: lin.map((v) => v / top) }
      run += share
      it.to = run / total
      return it
    })
    return { year, warmth, chroma, parts }
  })
  // films of one year stand side by side
  const inYear = {}
  for (const s of strands) (inYear[s.year] ||= []).push(s)
  for (const list of Object.values(inYear)) list.forEach((s, i) => (s.off = i - (list.length - 1) / 2))
  return strands
}

const phone = (w, [a, z]) => { const tall = clamp((z - a) * 0.17, 44, 110); return { x: 24, w: w - 48, y: a + 24 + tall / 2, h: z - a - tall - 74, tall, step: w / 350 } }
const area = (v) => (v.narrow
  ? phone(v.w, v.room.films)
  : { x: v.w * 0.055, w: v.w * 0.89, y: v.h * 0.40, h: v.h * 0.40, tall: v.h * 0.15, step: Math.min(5.4, v.w / 280) })
const X = (r, s) => r.x + ((s.year - 1950) / 74) * r.w + s.off * r.step
const Y = (r, s) => r.y + (1 - (s.warmth + 1) / 2) * r.h
const foot = (v) => { const r = area(v); return r.y + r.h + r.tall * 0.5 + 12 }

// home: the place of the whole globe, as the page's keys have it
export function filmsFigure(points, films, home, { signal, calm, view, tell }) {
  const strands = strandsOf(films)
  const EACH = view.narrow ? FEW : MANY
  const N = strands.length * EACH
  const best = (of) => strands.reduce((a, s, i) => (of(s) > of(strands[a]) ? i : a), 0)
  const picks = [best((s) => s.chroma), best((s) => s.warmth), best((s) => -s.warmth)]     // most colorful, warmest, coolest
  let cloud = null, sized = '', open = picks[0], near = -1, warm = 0

  // one strand's points: their colors on the globe and in the graph, and how large each is
  function color([color, colorTo, sizes], s, j) {
    for (let i = 0; i < EACH; i++) {
      const n = j * EACH + i, t = (i + 0.5) / EACH
      const it = s.parts.find((q) => t <= q.to) || s.parts[s.parts.length - 1]
      it.light.forEach((v, k) => (colorTo[n * 3 + k] = v * 0.95 + 0.03))
      sizes[n] = 0.7 + noise(n, 3) * 0.7
      // on the globe they are its own colors: pale at the rim, blue further in
      const deep = noise(n, 1)
      fromOklab(mix(0.92, 0.40, deep), mix(-0.03, 0, deep), mix(-0.01, -0.17, deep)).forEach((v, k) => (color[n * 3 + k] = decode(clamp(v))))
    }
  }
  const flat = () => new Float32Array(N * 3)
  function places() {
    const from = flat(), to = flat(), r = area(view), g = home(view), unit = Math.min(view.w, view.h) * ZOOM
    strands.forEach((s, j) => {
      const x = X(r, s), y = Y(r, s)
      for (let i = 0; i < EACH; i++) {
        const n = j * EACH + i, t = (i + 0.5) / EACH
        const wide = Math.sin(Math.PI * t) ** 0.6 * (view.narrow ? 2 : 4.2)
        to[n * 3] = (x + (noise(n, 5) - 0.5) * 2 * wide - view.w / 2) / unit
        to[n * 3 + 1] = (view.h / 2 - (y + (0.5 - t) * r.tall)) / unit
        // where it was: anywhere on the side of the globe that faces us, closer together towards its rim
        const a = noise(n, 7) * Math.PI * 2, far = Math.sin(Math.acos(1 - noise(n, 9)) ) * g.r
        from[n * 3] = (g.x + Math.cos(a) * far - view.w / 2) / unit
        from[n * 3 + 1] = (view.h / 2 - g.y + Math.sin(a) * far) / unit
      }
    })
    sized = `${view.w} ${view.h}`
    return { from, to }
  }
  // Made before they are needed, a little at a time
  async function prepare() {
    const rest = pieces(signal), colors = [flat(), flat(), new Float32Array(N)]
    for (let j = 0; j < strands.length; j++) { color(colors, strands[j], j); if (!(await rest())) return }
    const at = places()
    if (await rest()) cloud = createCloud(points, { ...at, color: colors[0], colorTo: colors[1], sizes: colors[2], signal })
  }

  // lift: the skin of the globe coming off it, fly: 0 round the globe, 1 the graph, away: one film is open and the rest step back
  function sky(lift, fly, away, s) {
    const shown = lift > 0.01 && away < 0.99
    points.style.visibility = shown ? 'visible' : 'hidden'
    if (!shown || !cloud) return
    if (sized !== `${view.w} ${view.h}`) { const { from, to } = places(); cloud.set('from', from); cloud.set('to', to) }
    const g = home(view), k = 1 + 0.14 * ease(lift) * (1 - ease(clamp(fly * 1.5)))
    cloud.draw({
      turn: 0, tilt: 0, morph: fly, spread: 1.4, zoom: ZOOM * k,
      x: (g.x / view.w * 2 - 1) * (1 - k), y: (1 - (g.y / view.h) * 2) * (1 - k),
      size: (view.narrow ? 9 : 11) * Math.min(1.3, view.h / 900) * (calm ? 1 : 1 + 0.06 * Math.sin(s * 1.3) * (1 - fly)),
      power: lift * mix(mix(mix(0.6, 0.22, lift), 0.95, ease(clamp(fly * 2))), 0.05, ease(away)),
    })
  }

  // the strand at a place on the screen. Under a hand it lights up and says its year, and a click opens it
  function find(x, y) {
    const r = area(view)
    let found = -1, close = 60 * 60
    strands.forEach((s, i) => {
      const dx = X(r, s) - x, dy = Math.max(0, Math.abs(Y(r, s) - y) - r.tall * 0.4), d = dx * dx * 2 + dy * dy
      if (d < close) { close = d; found = i }
    })
    return found
  }
  const strand = (c, r, s, power) => {
    const x = X(r, s), y = Y(r, s), ink = c.createLinearGradient(0, y + r.tall * 0.5, 0, y - r.tall * 0.5)
    for (const q of s.parts) ink.addColorStop((q.from + q.to) / 2, rgb(q.light.map((v) => clamp(v * 1.5) ** 0.45)))
    glow(c, line([[x, y + r.tall * 0.5], [x, y - r.tall * 0.5]]), ink, view.narrow ? 3 : 5, power)
  }

  const plan = filmPlan({ calm })
  return {
    prepare,
    sky,
    picks,
    find,
    get open() { return open },
    get near() { return near },
    show(i) { if (i !== open) { open = i; tell(strands[i]) } },
    first() { tell(strands[open]) },
    drawing: {
      id: 'films',
      pen: [[0.72, -0.04, -0.12], [0.86, 0.05, 0.12], 1.4, 0.8, 1],
      line(v, b) {
        const q = ease(span(b.p, OPENS - 0.08, OPENS + 0.06)), r = area(v), base = straight([r.x, foot(v)], [r.x + r.w, foot(v)])
        if (!q) return base
        const ring = plan.rim(v)
        return base.map(([x, y], i) => { const m = ease(clamp(q * 1.4 - 0.4 * (i / base.length))); return [mix(x, ring[i][0], m), mix(y, ring[i][1], m)] })
      },
      draw(c, b, v) {
        const r = area(v), away = ease(span(b.p, OPENS - 0.08, OPENS)), show = ease(span(b.come, 0.72, 1)) * (1 - away) * (1 - ease(b.go))
        const size = v.narrow ? 14 : 17
        if (show > 0.01) {
          c.globalAlpha = show
          for (const y of v.narrow ? [1950, 1980, 2020] : [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]) write(c, String(y), r.x + ((y - 1950) / 74) * r.w, foot(v) + 24, { size, align: y === 1950 ? 'left' : 'center', alpha: 0.75 })
          write(c, 'All warm', r.x, r.y - r.tall * 0.5 - 8, { size, alpha: 0.75 })
          write(c, 'All cool', r.x + r.w * 0.06, r.y + r.h + 6, { size, alpha: 0.75 })
          if (!cloud) for (const s of strands) strand(c, r, s, 0.6)            // no graphics card: the same strands as plain lines
          const i = b.hand.on && b.p < OPENS - 0.03 ? find(b.hand.x, b.hand.y) : -1
          if (i !== near) { near = i; warm = 0 }
          if (near >= 0) {
            warm = Math.min(1, warm + b.dt * 6)
            const s = strands[near], x = X(r, s), left = x > v.w * 0.8
            strand(c, r, s, 1.5 * warm)
            c.globalAlpha = show * warm
            write(c, `A film from ${s.year}`, x + (left ? -20 : 20), Y(r, s) + 5, { size: v.narrow ? 16 : 20, alpha: 1, align: left ? 'right' : 'left' })
          }
          c.globalAlpha = 1
        } else near = -1
        // one film, taken apart
        const k = span(b.p, OPENS, OPENS + 0.14) * (1 - ease(b.go))
        return (k > 0.002 && plan.draw(c, b, v, strands[open], k)) || (near >= 0 && warm < 1)
      },
    },
  }
}
