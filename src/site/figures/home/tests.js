// "Light", from the graph to the two tests, all in the same light: the graph (light.js), then twenty lights that are
// 20 pictures judged blind, and then the same twenty as 20 looks worked out again from one frame and from fifteen scenes.
import { figure, write, line, clamp, mix, ease } from '../shared/fig'
import { spark, lit } from './glow'
import { room } from './room'
import { createGraph, field, lch, now } from './light'

// Each light in turn: what it says as a vote (0 the .cook, 1 too close, 2 the table), and when it comes
const VOTES = [...Array(14).fill(0), ...Array(5).fill(1), 2].map((v, i) => ({ v, order: (i * 7) % 20 }))
const SAYS = ['14 for the .cook', '5 too close to call', '1 for the fixed table']
const TOP = 25                          // the largest color error on the scale

// Where the votes stand, a row for each answer. On a phone the fourteen take two rows, and all of them are larger
function stands() {
  const { w, h, narrow } = room
  const { l, r } = field()
  if (narrow) {
    const top = room.of('votes')[1] + 26
    const row = Math.min((h * 0.90 - top) / 5.6, w * 0.15)
    const step = (r - l) / 7
    const rows = [0.95, 3.75, 5.5].map((y) => top + y * row)
    return { rows, big: Math.min(row * 0.23, w * 0.034), x: (k) => l + step * (k % 7 + 0.32), y: (v, k) => rows[v] + (k > 6 ? row : 0), say: (v) => [l + 2, rows[v] - row * 0.5] }
  }
  const step = Math.min((r - l) * 0.62, 900) / 14
  const rows = [0.50, 0.655, 0.81].map((y) => y * h)
  return { rows, big: 9, x: (k) => w * 0.5 + step * (k - 6.5), y: (v) => rows[v], say: (v) => [w * 0.5 - step * 6.5 - 11, rows[v] - 34] }
}
// Where the looks fall: an error of 0, an error of TOP, and the two sides
function falling() {
  const { w, h, narrow } = room
  return narrow ? { zero: h * 0.81, high: room.of('falls')[1] + 20, x1: w * 0.10, x15: w * 0.90, foot: h * 0.81 + 28 } : { zero: h * 0.865, high: h * 0.42, x1: w * 0.17, x15: w * 0.83, foot: h * 0.93 }
}

export function lightFigure(canvas, data, { signal, calm }) {
  const at = { p: -1 }
  let own = null                        // where a hand has put it, until the page scrolls on
  let last = 0
  const falls = [...data.falls].sort((a, b) => a[0] - b[0])
  let graph = null

  function tests(c, p) {
    const judged = ease(clamp((p - 0.54) / 0.10))
    if (judged <= 0) return
    const gather = clamp((p - 0.765) / 0.05)                   // the lights gather on the left, as one frame
    const drop = ease(clamp((p - 0.82) / 0.10))                // and fall to what fifteen scenes give
    const stand = stands()
    const { zero, high, x1, x15, foot } = falling()
    const level = (e) => mix(zero, high, e / TOP)
    const seen = [0, 0, 0]
    VOTES.forEach(({ v, order }, i) => {
      const k = seen[v]++
      const mine = ease(clamp(judged * 1.7 - order * 0.035))
      const [one, fifteen] = falls[i]
      const m = ease(clamp(gather * 1.6 - order * 0.03))
      const vx = stand.x(k)
      const x = mix(mix(mix(room.w * 0.5, vx, 0.7), vx, mine), x1, m)
      const y = mix(mix(room.h * 1.02, stand.y(v, k), mine), level(one), m)
      const ink = lch(mix([0.86, 0.72, 0.95][v], 0.80, m), mix([0.12, 0.02, 0][v], 0.14, m), mix(178 + k * 2, 20 + one * 9, m))
      if (drop > 0) {
        const to = [mix(x1, x15, drop), mix(level(one), level(fifteen), drop)]
        const fade = c.createLinearGradient(x1, 0, x15, 0)
        fade.addColorStop(0, ink)
        fade.addColorStop(1, lch(0.86, 0.11, 178))
        lit(c, line([[x1, level(one)], to]), fade, 1.3, 0.62)
        c.globalAlpha = 1
        spark(c, ...to, 3.6, lch(mix(0.80, 0.90, drop), 0.11, mix(20 + one * 9, 178, drop)), 1)
      }
      c.globalAlpha = clamp(judged * 3) * mix([1, 0.55, 1][v], 1, m)
      spark(c, x, y, mix(stand.big, 3.6, m), ink, 1.3)
      c.globalAlpha = 1
    })
    c.globalAlpha = clamp((p - 0.60) / 0.03) * (1 - clamp((p - 0.755) / 0.02))
    if (c.globalAlpha > 0) SAYS.forEach((text, v) => write(c, text, ...stand.say(v), { size: room.narrow ? 16 : 18, alpha: 0.92 }))
    const align = room.narrow ? ['left', 'right'] : ['center', 'center']
    c.globalAlpha = clamp((p - 0.80) / 0.03)
    if (c.globalAlpha > 0) write(c, 'from one frame', x1, foot, { size: 16, alpha: 0.86, align: align[0] })
    c.globalAlpha = drop
    if (drop > 0) write(c, 'from fifteen scenes', x15, foot, { size: 16, alpha: 0.86, align: align[1] })
    c.globalAlpha = 1
  }

  const one = Object.assign(figure(canvas, (c) => {
    const p = at.p
    if (p < -0.12 || p > 1.05 || !graph) return false
    c.lineCap = c.lineJoin = 'round'
    const first = ease(clamp((p + 0.02) / 0.10))
    const power = 1 - ease(clamp((p - 0.50) / 0.07))
    if (first > 0 && power > 0) graph(c, first, ease(clamp((p - 0.04) / 0.06)) * power, power)
    tests(c, p)
    return false
  }, { signal, calm, arrive: 0.1 }), {
    // The graph follows the scroll, and the pointer whenever it moves over it
    read(p) {
      if (Math.abs(p - last) > 0.0015) own = null
      last = p
      const goal = own ?? clamp((p - 0.075) / 0.37) * 6 - 3
      now.stops = calm || Math.abs(goal - now.stops) < 0.002 ? goal : mix(now.stops, goal, 0.14)
      at.p = p
      return p + now.stops * 10
    },
  })
  graph = createGraph(data, signal, one.wake)
  canvas.addEventListener('pointermove', (e) => {
    const { l, r } = field()
    own = clamp((e.offsetX - l) / (r - l)) * 6 - 3
  }, { signal, passive: true })
  return one
}
