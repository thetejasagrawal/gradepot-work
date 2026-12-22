// What is in the pan: the pinches that fell in, oldest first, how far each has spread, and how the pan turns.
// It only keeps count. kitchen.frag paints it, working backwards through every pinch and turn.
import { clamp, mix } from '../shared/fig'

export const INKS = 7                       // pinches the pan remembers, as in the shader
const cover = (s, r = s.r) => Math.min(0.94, r * r)      // how much of the pan a pinch of this size covers

export function createPan(calm) {
  let inks = []
  let ground = [0.02, 0.02, 0.025]          // what is under them all
  let turning = 0
  const pan = {
    turned: 0,
    get ground() { return ground },
    get inks() { return inks },
    // a pinch lands: { ink: [r, g, b] in linear light, bowl, size, at: [x, y] }
    land({ ink, bowl, size, at }, spread = calm) {
      if (inks.length === INKS) {
        const old = inks.shift()
        ground = ground.map((v, j) => mix(v, old.ink[j], cover(old)))
      }
      inks.push({ x: at[0], y: at[1], r: spread ? size : 0.02, size, ink, bowl, turn: 0, age: 0 })
      turning = calm ? 0 : Math.min(4.2, turning + 2.1)
    },
    fill(list) {
      inks = []
      for (const pinch of list) {
        pan.land(pinch, true)
        for (const s of inks) s.turn += 1.7
      }
      turning = calm ? 0 : 0.35
    },
    // it turns quickly after a pinch, then slows down and settles. False once nothing in it is moving
    advance(dt) {
      turning *= Math.exp(-dt * 0.55)
      const step = turning * dt
      pan.turned = (pan.turned + step) % 6.28318
      for (const s of inks) {
        s.turn += step
        s.age += dt
        s.r += (s.size - s.r) * (1 - Math.exp(-dt * 2.1))
      }
      return Math.abs(turning) > 0.004 || inks.some((s) => s.size - s.r > 0.002)
    },
    // how much of what can be seen is each pinch, from the top down: [pinch, share], then what is left of the ground
    shares(size) {
      let left = 1
      const list = []
      for (let i = inks.length - 1; i >= 0; i--) {
        const part = left * cover(inks[i], inks[i][size])
        list.push([inks[i], part])
        left -= part
      }
      return { list, left }
    },
    // the color of it all together: the light it throws on the copper
    mean() {
      const { list, left } = pan.shares('r')
      return ground.map((v, j) => clamp(list.reduce((sum, [s, part]) => sum + part * s.ink[j], left * v)))
    },
    // how much of each of the bowls is in it
    weights(bowls) {
      const out = new Array(bowls).fill(0)
      for (const [s, part] of pan.shares('size').list) out[s.bowl] += part
      return out
    },
  }
  return pan
}
