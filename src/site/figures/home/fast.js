// Three lengths of time on one scale: a whole look (the light's beam, which this line takes over), one frame at 120 a second,
// and carrying the picture in and out of memory fourteen times. A point runs along each at the same speed, slowed down.
import { figure, write, line, clamp, mix, ease } from '../shared/fig'
import { spark, lit, WIDE } from './glow'
import { room } from './room'

export const LOOK = 6.7
const FRAME = 1000 / 120
const PASSES = 12.4

// Where 0 and one millisecond are, in pixels, and the heights of the look, the frame and the passes.
// On a wide screen the frame is a line down through the other two; on a phone it is a row of its own
export function rows() {
  const { w, h, narrow } = room
  if (!narrow) return { zero: w * 0.09, ms: (w * 0.80) / PASSES, y: [h * 0.60, 0, h * 0.77] }
  const top = room.of('fast')[1] + 76
  const gap = Math.min((h * 0.87 - top) / 2, w * 0.25)
  return { zero: w * 0.055, ms: (w * 0.89) / PASSES, y: [top, top + gap, top + gap * 2] }
}

export function fastFigure(canvas, { signal, calm }) {
  const at = { p: -1 }
  return Object.assign(figure(canvas, (c, f) => {
    const show = ease(clamp((at.p - 0.20) / 0.16)) * (1 - ease(clamp((at.p - 0.97) / 0.08)))
    if (show <= 0) return false
    const { zero, ms, y: [look, frame, passes] } = rows()
    const now = calm ? PASSES : (f.t % 4.6) * (PASSES / 2.9)              // milliseconds, about 230 times slower than life
    c.lineCap = 'round'
    // the look: as long as it takes
    const end = zero + LOOK * ms
    const body = c.createLinearGradient(zero, 0, end, 0)
    body.addColorStop(0, 'rgb(255 104 176)')
    body.addColorStop(1, 'rgb(255 190 214)')
    lit(c, line([[zero, look], [end, look]]), body, 4.5, show, WIDE)

    // one frame
    c.strokeStyle = '#fff'
    if (room.narrow) lit(c, line([[zero, frame], [zero + FRAME * ms, frame]]), 'rgb(196 190 214)', 3, show * 0.9, WIDE)
    else {
      const [x, top, foot] = [zero + FRAME * ms, look - f.h * 0.07, passes + f.h * 0.05]
      const g = c.createLinearGradient(0, top, 0, foot)
      for (const [s, a] of [[0, 0], [0.3, 0.75], [0.8, 0.75], [1, 0]]) g.addColorStop(s, `rgb(255 255 255 / ${a})`)
      c.strokeStyle = g
      c.lineWidth = 1.2
      c.globalAlpha = show
      c.stroke(line([[x, top], [x, foot]]))
    }

    // fourteen passes: fourteen short lengths, one after another
    const each = PASSES / 14
    c.strokeStyle = '#fff'
    c.lineWidth = 3
    for (let i = 0; i < 14; i++) {
      const a = zero + i * each * ms + (i ? 3 : 0)
      const z = zero + (i + 1) * each * ms - 3
      const done = clamp((now - i * each) / each)
      c.globalAlpha = show * 0.22
      c.stroke(line([[a, passes], [z, passes]]))
      c.globalAlpha = show * 0.92
      if (done > 0) c.stroke(line([[a, passes], [mix(a, z, done), passes]]))
    }
    c.globalAlpha = show
    if (now < PASSES) spark(c, zero + now * ms, passes, 4, '#fff', 1.4)
    if (room.narrow) spark(c, zero + Math.min(now, FRAME) * ms, frame, 4, '#fff', now < FRAME ? 1.6 : 1)
    spark(c, zero + Math.min(now, LOOK) * ms, look, 5, '#fff', now < LOOK ? 2 : 1.2)

    const say = (text, x, y, o) => write(c, text, x, y, { size: room.narrow ? 16 : 17, weight: 450, alpha: 0.88, ...o })
    if (room.narrow) {
      const far = zero + PASSES * ms
      for (const [name, time, y, weight, alpha] of [['A whole look, on a 4K frame', '6.7 ms', look, 550, 1], ['One frame at 120 a second', '8.3 ms', frame, 450, 0.88], ['Fourteen trips to memory', '12.4 ms', passes, 450, 0.88]]) {
        say(name, zero, y - 19, { weight, alpha })
        say(time, far, y - 19, { weight, alpha, align: 'right' })
      }
    } else {
      say('A whole look on a 4K frame, 6.7 ms', zero, look - 30, { weight: 550, alpha: 1 })
      say('Only carrying the picture in and out of memory fourteen times, 12.4 ms', zero, passes + 36)
      say('One frame at 120 a second, 8.3 ms', zero + FRAME * ms + 16, look + f.h * 0.085 + 5, { alpha: 0.8 })
    }
  }, { signal, calm, arrive: 0.1 }), { read: (p) => (at.p = p) })
}
