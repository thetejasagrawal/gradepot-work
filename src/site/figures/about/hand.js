// Where a hand or a finger rests, warmth gathers, and once it has gone the warmth goes too. It is kept as a small gray
// picture of the whole screen, which print.frag reads as "how much color may come up here".
//
//   const hand = createWarmth(view, signal)
//   hand.step(ms) -> true while anything is changing        hand.wide, hand.high, hand.bytes: the picture
const WIDE = 72
const HIGH = 72

export function createWarmth(view, signal) {
  const heat = new Float32Array(WIDE * HIGH)
  const bytes = new Uint8Array(WIDE * HIGH)
  const at = { x: 0, y: 0, tx: 0, ty: 0, on: false }
  let any = false
  const move = (e) => {
    at.tx = e.clientX
    at.ty = e.clientY
    // the first touch lights the place it lands on, not the way there
    if (!at.on) { at.x = at.tx; at.y = at.ty }
    at.on = true
  }
  const leave = () => { at.on = false }
  const on = { signal, passive: true }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || at.on) move(e) }, on)
  addEventListener('pointerdown', move, on)
  addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave() }, on)
  addEventListener('pointercancel', leave, on)
  document.documentElement.addEventListener('pointerleave', leave, on)

  return {
    wide: WIDE,
    high: HIGH,
    bytes,
    step(ms) {
      if (!any && !at.on) return false
      const dt = Math.min(0.05, ms / 1000)
      const follow = 1 - Math.exp(-dt * 9)
      at.x += (at.tx - at.x) * follow
      at.y += (at.ty - at.y) * follow
      const wide = Math.min(view.w, view.h) * 0.23
      const [cx, cy] = [(at.x / view.w) * WIDE - 0.5, (at.y / view.h) * HIGH - 0.5]
      const [sx, sy] = [view.w / WIDE / wide, view.h / HIGH / wide]
      const cool = Math.exp(-dt / 1.5)
      const give = at.on ? 1 - Math.exp(-dt / 0.45) : 0
      let moved = 0
      any = false
      for (let y = 0, i = 0; y < HIGH; y++) {
        const dy = ((y - cy) * sy) ** 2
        for (let x = 0; x < WIDE; x++, i++) {
          const near = give && Math.exp(-(((x - cx) * sx) ** 2 + dy))
          const was = bytes[i]
          // it warms toward the hand, and cools wherever the hand is not
          heat[i] = Math.max(heat[i] * cool, heat[i] + (near - heat[i]) * give * near)
          bytes[i] = heat[i] * 255
          if (bytes[i]) any = true
          moved += Math.abs(bytes[i] - was)
        }
      }
      return moved > 0
    },
  }
}
