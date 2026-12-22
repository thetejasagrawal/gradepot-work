// The kitchen table on the Chef-1 page. The table was rendered once, with every group of lamps kept apart
// (art/kitchen). Here the groups are added up again, in linear light, in any color and strength: the photograph
// is relit while you look at it. The pan is painted here too, so color can be dropped in and stirred.
// This file keeps count of everything on the table; paint.js draws it, as soon as the graphics card is ready.
//
//   const k = createKitchen(canvas, { base: '/kitchen/', table, signal, calm, settled, fail })
//   k.light({ window: [r, g, b], sun, room, pan, fire, ev, sat, veil }, now)   where the light should go
//   k.pinch(i, { size, at, wait })                                          a pinch of bowl i falls in the pan
//   k.fill([[i, size, [x, y]], ...])                                        what is in the pan at the start
//   k.look(x, y, zoom, now)                                                 where the camera is over the table
//   k.frame(ms)                                                             draws, only if something is changing
//   k.spot(x, y) -> [px, py], k.size(r) -> px                               the table, on the screen
import { createCamera } from './camera'
import { createPainter } from './paint'
import { createPan } from './pan'
import { FIRST, GROUPS, PICTURES, ask, bring } from './pictures'
import { createPowder } from './powder'
import { decode } from '../shared/fig'

// From the dark: first the fire and the pan, then the room, then the window opens. Seconds: when, and how long
const RISE = { pan: [0, 1.0], fire: [0, 0.9], room: [0.5, 1.4], sun: [1.0, 1.6], window: [1.0, 1.6] }
const linear = (hex) => [1, 3, 5].map((i) => decode(parseInt(hex.slice(i, i + 2), 16) / 255))
const copy = (v) => (Array.isArray(v) ? [...v] : v)

export function createKitchen(canvas, { base, table, signal, calm, settled, fail }) {
  const bowls = table.bowls.map((b) => ({ ...b, ink: linear(b.color) }))
  const camera = createCamera(table)
  const pan = createPan(calm)
  const powder = createPowder((f) => pan.land(f))
  const now = { window: [0, 0, 0], sun: [0, 0, 0], room: [0, 0, 0], pan: [0, 0, 0], fire: [0, 0, 0], ev: 0, sat: 1, veil: 0, glow: 0.3, haze: 0.3 }
  const risen = Object.fromEntries(GROUPS.map((n) => [n, calm ? 1 : 0]))
  const aimed = { x: 0, y: 0 }
  const hand = { last: 0, touch: 0 }        // the bowl it was over last, and how far that bowl is lit up
  const s = { bowls, camera, pan, falling: powder.falling, now, risen, aimed, hand, shade: [0, 1], steam: 0, clock: 0, grain: 1 }
  // where all of it is going
  const goal = structuredClone(now), aim = { ...aimed }, camTo = { ...camera.at }
  let over = -1
  let awake = true, quiet = 0               // quiet: seconds since anything was asked of it
  const wake = () => { awake = true; quiet = 0 }

  // ---- The card, and the pictures. A phone gets smaller ones, and fewer pixels to fill
  const phone = Math.min(innerWidth, innerHeight) < 600
  const have = new Set()
  const ready = () => FIRST.every((n) => have.has(n))
  let painter = null, screen = null
  const resize = new ResizeObserver(([e]) => {
    const first = !screen
    screen = [e.contentRect.width || 1, e.contentRect.height || 1]
    camera.screen(...screen)
    painter?.size(screen)
    wake()
    if (first) start()
  })
  resize.observe(canvas)
  signal.addEventListener('abort', () => resize.disconnect())
  const coming = ask(base, phone, signal)
  async function start() {
    painter = await createPainter(canvas, { table, most: phone ? 1.4e6 : 2.7e6, screen, signal })
    painter?.size(screen)
    const came = painter && await bring(painter.gl, coming, { signal, settled, got: (n) => { have.add(n); wake() } })
    if (!came && !signal.aborted) fail()
  }

  // ---- One step in time. Goes to sleep when nothing has moved
  function advance(dt) {
    let far = 0
    const go = (o, k, to, pace) => { const d = to - o[k]; far = Math.max(far, Math.abs(d)); o[k] += d * (1 - Math.exp(-dt * pace)) }
    for (const n in goal) {
      if (n in risen) for (let j = 0; j < 3; j++) go(now[n], j, goal[n][j], 1.6)
      else go(now, n, goal[n], 1.6)
    }
    for (const k in aimed) go(aimed, k, aim[k], 3)
    for (const k in camTo) go(camera.at, k, camTo[k], 4)
    go(hand, 'touch', over >= 0 ? 1 : 0, 8)
    s.clock += dt
    let rising = false
    for (const n of GROUPS) if (have.has(n) && s.clock > RISE[n][0]) { risen[n] = Math.min(1, risen[n] + dt / RISE[n][1]); rising ||= risen[n] < 1 }
    quiet += dt
    s.steam += ((quiet < 14 && !calm ? 1 : 0) - s.steam) * (1 - Math.exp(-dt * 0.5))
    const moving = [pan.advance(dt), powder.advance(dt), rising, have.size < PICTURES.length, s.clock < 1.2]
    if (far < 0.0006 && s.steam < 0.01 && !moving.some(Boolean)) awake = false
  }

  return {
    bowls, wake, ready, spot: camera.spot, size: camera.size, where: camera.where,
    set grain(v) { s.grain = v },
    // `at`: at once. The pan and the fire are lit from the start, and the other lamps rise as their pictures come
    light(to, at) {
      for (const n in to) {
        goal[n] = copy(to[n])
        if (at || calm) now[n] = copy(to[n])
      }
      if (at) { risen.pan = risen.fire = 1; s.clock = RISE.window[0] }
      wake()
    },
    pinch(i, { size = 0.52, at, wait = 0 } = {}) {
      const a = Math.random() * 6.28, r = Math.random() * 0.38
      const pinch = { bowl: i, ink: bowls[i].ink, size, at: at || [Math.cos(a) * r, Math.sin(a) * r] }
      if (calm) pan.land(pinch)
      else powder.fall(pinch, wait)
      wake()
    },
    fill(list) { pan.fill(list.map(([i, size, at]) => ({ bowl: i, ink: bowls[i].ink, size, at }))); wake() },
    weights: () => pan.weights(bowls.length),
    aim(x, y) { if (aim.x !== x || aim.y !== y) { Object.assign(aim, { x, y }); wake() } },
    look(x, y, zoom, at) {
      if (camTo.x === x && camTo.y === y && camTo.zoom === zoom) return
      Object.assign(camTo, { x, y, zoom })
      if (at || calm) Object.assign(camera.at, camTo)
      wake()
    },
    shade(a, b) { if (s.shade[0] !== a || s.shade[1] !== b) { s.shade = [a, b]; awake = true } },
    over(i) { if (i !== over) { over = i; if (i >= 0) hand.last = i; wake() } },
    frame(ms) {
      if (!awake || !ready()) return
      advance(Math.min(0.05, ms / 1000))
      painter.draw(s)
    },
  }
}
