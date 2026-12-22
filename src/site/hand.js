// The pointer, as the light feels it: where it is, and the spoon that stirs the color, which follows it a little late.
// Places are in screen heights. While the pointer rests, a page may move the spoon itself (`own`).
import { clamp, mix } from './track'

const PLAIN = { strength: 0.6, wide: 0.11, far: 0.3, own: null }

export function createHand(view, calm) {
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, px: 0, py: 0, seen: false }
  const spoon = { dt: 0.016, x: 0.5, y: 0.5, vx: 0, vy: 0, heal: 0.75, whirl: 0, cx: 0.5, cy: 0.5, reach: 0.4, ...PLAIN }
  let hand = null
  addEventListener('pointermove', (e) => {
    pointer.px = e.clientX
    pointer.py = e.clientY
    pointer.seen = true
    if (e.pointerType === 'touch') return
    pointer.tx = (e.clientX / view.w) * 2 - 1
    pointer.ty = 1 - (e.clientY / view.h) * 2
  }, { passive: true })

  return {
    spoon,
    reset: () => Object.assign(spoon, PLAIN),
    // the light leans after the pointer
    lean(light) {
      pointer.x += (pointer.tx - pointer.x) * 0.05
      pointer.y += (pointer.ty - pointer.y) * 0.05
      light[0] += pointer.x * 0.22
      light[1] += pointer.y * 0.12
    },
    stir(ms, s, state) {
      const dt = Math.min(0.034, ms / 1000)
      spoon.dt = dt
      spoon.heal = state.heal
      spoon.whirl = state.whirl
      if (state.whirl > 0.05) spoon.far = 1.5
      else if (spoon.far === 1.5) spoon.far = PLAIN.far
      spoon.cx = state.x / view.h
      spoon.cy = state.y / view.h
      spoon.reach = state.square > 0.5 ? 0.5 : clamp((state.r / view.h) * 0.62, 0.1, 0.62)
      const x = pointer.px / view.h
      const y = pointer.py / view.h
      if (!hand || !pointer.seen) hand = [x, y]
      // followed a little late, which rounds its corners off
      const next = [mix(hand[0], x, 0.45), mix(hand[1], y, 0.45)]
      spoon.vx = clamp((next[0] - hand[0]) / dt, -2.4, 2.4) * 0.9 * spoon.strength
      spoon.vy = clamp((next[1] - hand[1]) / dt, -2.4, 2.4) * 0.9 * spoon.strength
      hand = next
      spoon.x = next[0]
      spoon.y = next[1]
      if (spoon.own && !calm && Math.hypot(spoon.vx, spoon.vy) < 0.02) spoon.own(spoon, s)
      return spoon
    },
  }
}
