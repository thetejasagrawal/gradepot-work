// How Chef-1 is planned to learn, as a drawing that runs: a good picture is spoiled in a way we know, a fix is
// written, cooked, compared and written again. Nothing here is a result: the spoiling and the three tries are set below.
import { along, around, curveThrough } from './loop'
import { figure, glow, lamp, write, clamp, mix, ease, span } from '../shared/fig'

// tint: what the light is multiplied by to spoil it; fix: what would have to be written
const ROUNDS = [
  { src: '/pictures/golden-graded-1280.webp', tint: [0.46, 0.70, 1], fix: ['Less blue', 'Warmer light', 'Leave the shadows'] },
  { src: '/pictures/emerald-graded-1280.webp', tint: [1, 0.62, 0.58], fix: ['Less red', 'Greener night', 'Keep the lamps'] },
  { src: '/pictures/editorial-graded-1280.webp', tint: [0.42, 0.42, 0.46], fix: ['More light', 'Hold the white sky', 'Keep the sparks'] },
]
const TRIES = [0.52, 0.84, 1]               // how near each try comes
const TOLD = ['Its fix, cooked and compared', 'First try', 'Second try', 'Third try, and it matches']
const LONG = 13.5                           // seconds for one round
const LINE = '#ff8a5c', TRAIL = '#ffcf9a', BULB = 'rgb(255 238 214)'

// Where everything stands. Wide: three pictures over one long loop, the fix beside the last of them.
function wide(w, h) {
  const pw = Math.min(w * 0.30, h * 0.74)
  const at = [[w * 0.15, h * 0.235], [w * 0.47, h * 0.53], [w * 0.85, h * 0.235]]
  return {
    pw, at, first: 0, lamp: 5.5,
    loop: [...at, [w * 0.95, h * 0.74], [w * 0.5, h * 0.955], [w * 0.05, h * 0.74]],
    words: { size: clamp(w / 78, 15, 20), align: 'center', dx: 0, dy: 34 },
    fix: { size: clamp(w / 50, 18, 32), align: 'center', x: w * 0.80, y: h * 0.60, step: clamp(w / 40, 26, 44), until: LONG - 0.7 },
    cooked: 6.4, tries: [7.0, 8.5, 10.0], leaves: 11.4,
  }
}
// Tall: one under another, and the light runs down behind them and back up the side. The fix is written
// where the last picture will be, and turns into it.
function tall(w) {
  const pw = w * 0.78, ph = pw * 0.5625, step = ph + 46
  const at = [0, 1, 2].map((i) => [pw / 2 + (i % 2) * w * 0.12, 10 + ph / 2 + step * i])
  return {
    pw, at, first: 1, lamp: 4,
    loop: [[w * 0.68, 5], ...at.map(([, y]) => [w * 0.745, y]), [w * 0.83, 10 + step * 3 - 20], [w * 0.975, step * 2.5], [w * 0.975, step * 0.4]],
    words: { size: 16, align: 'left', dx: -pw / 2, dy: 25 },
    fix: { size: 21, align: 'left', x: at[2][0] - pw / 2 + 18, y: at[2][1] - 21, step: 28, until: 7.3 },
    cooked: 7.3, tries: [7.9, 9.2, 10.5], leaves: 11.7,
  }
}

export function learning(canvas, { signal, calm, loadPhoto }) {
  const pics = ROUNDS.map(() => null)
  const fig = figure(canvas, (c, f) => {
    const { w, h, seen } = f
    const T = calm ? LONG * 0.86 : f.t + 0.8, t = T % LONG
    const turn = Math.floor(T / LONG) % ROUNDS.length, before = (turn + ROUNDS.length - 1) % ROUNDS.length
    const { pw, at, first, loop, words, fix, cooked, tries, leaves, lamp: bulb } = h > w ? tall(w) : wide(w, h)
    const ph = pw * 0.5625

    // the light: at the good picture, to the spoiled one, to the last, and on round to the next good one
    const curve = curveThrough(loop)
    const [A, B, C] = at.map((_, i) => (i + first) / loop.length)
    const go = (from, to, t0, t1) => mix(from, to, ease(span(t, t0, t1)))
    const s = t < 3.4 ? go(A, B, 1.6, 3.4) : t < leaves ? go(B, C, 5, 7) : go(C, A + 1, leaves, LONG)
    const near = [A, B, C].map((p) => clamp(1 - Math.abs((((s - p) % 1) + 1.5) % 1 - 0.5) * 9))
    line(c, curve, s, seen)
    lamp(c, ...along(curve, s), bulb, BULB, seen)      // behind the pictures: one lights up as it passes

    const picture = (place, light, spoiled, which = turn) => {
      const img = pics[which], [x, y] = at[place], left = x - pw / 2, top = y - ph / 2
      if (!img || light <= 0) return
      c.save()
      c.beginPath()
      c.roundRect(left, top, pw, ph, 4)
      c.clip()
      c.globalAlpha = Math.min(1, light * 2.2) * seen
      c.fillStyle = '#000'
      c.fillRect(left, top, pw, ph)
      c.globalAlpha = light * seen
      c.drawImage(img, left, top, pw, ph)
      if (spoiled > 0) {
        c.globalCompositeOperation = 'multiply'
        c.fillStyle = `rgb(${ROUNDS[which].tint.map((v) => 255 * mix(1, v, spoiled)).join(' ')})`
        c.fillRect(left, top, pw, ph)
      }
      c.restore()
    }
    const says = (place, text) => write(c, text, at[place][0] + words.dx, at[place][1] + ph / 2 + words.dy, { size: words.size, align: words.align, alpha: 0.92 * seen * mix(0.62, 1, near[place]) })

    // each place keeps the round before until the light comes by again
    picture(0, 0.5, 0, before)
    picture(0, span(t, 0, 0.7) * mix(0.5, 1, near[0]), 0)
    says(0, 'A picture graded well')

    if (t < 3.4) picture(1, 0.5, 1, before)
    picture(1, span(t, 2.8, 3.4) * mix(0.5, 1, near[1]), ease(span(t, 3.3, 4.4)))
    says(1, 'Spoiled, in a way we know')

    const cook = span(t, cooked, cooked + 0.6)
    const inside = first && t > 4                // written where the picture will be: what is there makes room for it
    if (cook < 1) picture(2, inside ? mix(0.5, 0.10, span(t, 4.3, 5)) : 0.5, 0, before)
    const wrong = tries.reduce((left, t0, i) => mix(left, 1 - TRIES[i], ease(span(t, t0, t0 + 0.8))), 1)
    picture(2, cook * mix(0.5, 1, near[2]), wrong)
    says(2, TOLD[tries.filter((t0) => t >= t0).length])
    ROUNDS[turn].fix.forEach((text, i) => {
      const alpha = 0.92 * seen * span(t, 5 + i * 0.55, 5.5 + i * 0.55) * (1 - span(t, fix.until, fix.until + 0.6))
      if (alpha > 0) write(c, text, fix.x, fix.y + i * fix.step, { size: fix.size, align: fix.align, weight: 400, alpha })
    })

    // and at the last one the light goes round it once for every try
    const trying = tries.findLast((t0) => t >= t0) ?? t
    const round = ease(span(t - trying, 0.65, 1.3))
    if (round > 0 && round < 1) lamp(c, ...around(at[2], pw, ph, round), bulb, BULB, seen * Math.min(1, round * 8, (1 - round) * 8))
    return true
  }, { signal, calm })

  const soon = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return
    soon.disconnect()
    ROUNDS.forEach((r, i) => loadPhoto(r.src).then((img) => { pics[i] = img; fig.wake() }, () => {}))
  }, { rootMargin: '60% 0px' })
  soon.observe(canvas)
  signal.addEventListener('abort', () => soon.disconnect())
}

// The whole loop, faint, and the part the light has just come along
function line(c, curve, s, seen) {
  const path = new Path2D()
  curve.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)))
  path.closePath()
  c.globalAlpha = 0.30 * seen
  glow(c, path, LINE, 1.2, 0.5 * seen)
  const PARTS = 26
  for (let i = 0; i < PARTS; i++) {
    const part = new Path2D()
    part.moveTo(...along(curve, s - i * 0.0075))
    part.lineTo(...along(curve, s - i * 0.0075 - 0.0085))
    const power = (1 - i / PARTS) ** 2 * seen
    c.globalAlpha = power
    glow(c, part, TRAIL, 2.4, power)
  }
  c.globalAlpha = 1
}
