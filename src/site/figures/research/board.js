// The drawing board: one canvas that stays behind the words of the whole Research page. Each section has a drawing on
// it, which draws itself as the section arrives and goes as it leaves. One line belongs to all of them: it is the
// globe's rim, then the ground the films stand on, then the axis of the exploded look, and so on to the last globe.
//
//   drawing = {
//     id,                         the section
//     line(v, b) -> [[x, y] ...]  the shared line in this section, LINE points of it
//     pen: [color, color, wide, glow, alpha]    the line's two colors in OKLab, how wide it is, how lit, how strong
//     draw(c, b, v) -> true       everything else; true while something in it is still moving by itself
//   }
//   b: { p, come, go, on, t, dt, hand, pen }  p: how far through the section. come, go: how far it has drawn itself,
//      and how far it has gone. on: the two together. t: seconds since it arrived
import { figure, clamp, mix, ease, span, rgb, fromOklab } from '../shared/fig'

export const LINE = 180
export const straight = (a, b) => Array.from({ length: LINE + 1 }, (_, i) => [mix(a[0], b[0], i / LINE), mix(a[1], b[1], i / LINE)])

// `view` is the size of the board: { w, h, narrow }
export function board(canvas, { drawings, state, spans, view, signal, calm }) {
  const main = canvas.closest('main')
  const hand = { x: -1e4, y: -1e4, vx: 0, moved: false, on: false }
  const each = drawings.map(() => ({ t: 0, p: 0, come: 0, go: 0, on: 0, hand, dt: 0, state, pen: { ink: '#fff', glow: true } }))
  let was = -1

  const pinned = figure(canvas, (c, f) => {
    const y = main.inert ? was : scrollY                  // the page is being left: it stays as it was
    const pale = state.pale > 0.5
    let busy = y !== was
    was = y
    // the section being read, and how far the page has gone from it towards the next
    let i = 0
    while (i < drawings.length - 1 && y >= spans[drawings[i + 1].id][0]) i++
    const last = i === drawings.length - 1
    const gap = last ? 0 : clamp((y - spans[drawings[i].id][1]) / Math.max(1, spans[drawings[i + 1].id][0] - spans[drawings[i].id][1]))

    each.forEach((b, k) => {
      const [a, z] = spans[drawings[k].id]
      b.p = clamp((y - a) / (z - a))
      b.come = k < i || k === i ? 1 : k === i + 1 ? span(gap, 0.42, 1) : 0
      b.go = k === i ? span(gap, 0, 0.5) : k < i ? 1 : 0
      b.on = ease(b.come) * (1 - ease(b.go))
      b.dt = f.dt
      b.t = b.on > 0.02 ? (calm ? 99 : b.t + f.dt) : 0
      b.pen.ink = pale ? '#17111f' : '#fff'
      b.pen.glow = !pale
    })

    thread(c, i, gap)
    for (let k = i; k <= Math.min(i + 1, drawings.length - 1); k++) if (each[k].on > 0.002) {
      c.save()
      if (drawings[k].draw(c, each[k], view)) busy = true
      c.restore()
    }
    hand.moved = false
    return busy
  }, { signal, calm: false, arrive: 0.1 })

  // the line itself: from one drawing's shape to the next one's, its start leading and its end following
  function thread(c, i, gap) {
    const a = drawings[i], next = drawings[i + 1]
    const from = a.line(view, each[i])
    const to = gap > 0 && next ? next.line(view, each[i + 1]) : null
    const g = span(gap, 0.06, 0.94)
    const path = new Path2D()
    let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9]
    for (let k = 0; k <= LINE; k++) {
      let [x, y] = from[k]
      if (to) {
        const m = ease(clamp(g * 1.45 - 0.45 * (k / LINE)))
        x = mix(x, to[k][0], m); y = mix(y, to[k][1], m)
      }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
      k ? path.lineTo(x, y) : path.moveTo(x, y)
    }
    const m = ease(g), q = to ? next.pen : a.pen
    const tint = (n) => rgb(fromOklab(...a.pen[n].map((v, j) => mix(v, q[n][j], m))))
    const ink = c.createLinearGradient(x0, y1, Math.max(x1, x0 + 1), y0)
    ink.addColorStop(0, tint(0)); ink.addColorStop(1, tint(1))
    const [wide, glow, alpha] = [2, 3, 4].map((n) => mix(a.pen[n], q[n], m))
    if (alpha < 0.004) return
    c.save()
    c.lineCap = c.lineJoin = 'round'
    c.strokeStyle = ink
    if (glow > 0.01) {
      c.globalCompositeOperation = 'lighter'
      for (const [w, s] of [[12, 0.05], [6, 0.10], [2.6, 0.22]]) { c.lineWidth = wide * w; c.globalAlpha = s * glow * alpha; c.stroke(path) }
      c.globalCompositeOperation = 'source-over'
    }
    c.globalAlpha = alpha
    c.lineWidth = wide
    c.stroke(path)
    c.restore()
  }

  const on = { signal, passive: true }
  addEventListener('scroll', pinned.wake, on)
  addEventListener('pointermove', (e) => { hand.vx = e.clientX - hand.x; hand.x = e.clientX; hand.y = e.clientY; hand.moved = hand.on = true; pinned.wake() }, on)
  addEventListener('pointerdown', (e) => { hand.vx = 0; hand.x = e.clientX; hand.y = e.clientY; hand.moved = hand.on = true; pinned.wake() }, on)
  const off = () => { hand.on = false; hand.x = hand.y = -1e4; pinned.wake() }
  document.addEventListener('pointerleave', off, on)
  // a finger that has lifted, or has begun to scroll, points at nothing
  addEventListener('pointercancel', off, on)
  addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') setTimeout(off, 500) }, on)
  return { wake: pinned.wake, hand, at: (id) => each[drawings.findIndex((d) => d.id === id)] }
}
