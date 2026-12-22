// What the model's planned sizes are in film: that many frames of 4K light up, out of the fifty-one of the largest.
import { figure, clamp, ease, mix, span } from '../shared/fig'

// One frame of 4K as plain numbers: 4096 by 2160 points, three colors, 16 bits each
const FRAME = 4096 * 2160 * 3 * 2           // 53,084,160 bytes
export const framesIn = (gb) => Math.round((gb * 1e9) / FRAME)
const ALL = framesIn(2.7)
// how many frames from each film
const FILMS = [['recipe-6', 11], ['emerald-graded', 11], ['golden-graded', 9], ['silver-graded', 10], ['editorial-graded', 10]]

export function sheet(canvas, { signal, calm, loadPhoto }) {
  const pics = []
  let want = framesIn(0.6), at = 0
  const fig = figure(canvas, (c, f) => {
    const { w, h, seen, dt } = f
    const upright = h > w * 0.5, cols = upright ? 6 : 13, gap = upright ? 4 : 6
    const rows = Math.ceil(ALL / cols)
    const wide = (w - gap * (cols - 1)) / cols, high = Math.min((wide * 2160) / 4096, (h - gap * (rows - 1)) / rows)
    const move = want - at
    at += calm ? move : clamp(move * dt * 3.2, -40 * dt, 40 * dt) + Math.sign(move) * Math.min(Math.abs(move), dt * 2)
    let n = 0
    FILMS.forEach(([, many], k) => {
      for (let j = 0; j < many; j++, n++) {
        const x = (n % cols) * (wide + gap), y = Math.floor(n / cols) * (high + gap), img = pics[k]
        if (!img) {
          c.globalAlpha = 0.08
          c.fillStyle = '#fff'
          c.fillRect(x, y, wide, high)
          continue
        }
        // the camera drifts a little from frame to frame, as it does in a shot
        const iw = img.width * 0.84, ih = (iw * high) / wide
        const lit = clamp(at * seen - n), fresh = lit * (1 - span(at, n + 1, n + 4))
        c.globalAlpha = seen * mix(0.2, 1, ease(lit))
        c.drawImage(img, (img.width - iw) * (j / (many - 1)), (img.height - ih) * 0.4, iw, ih, x, y, wide, high)
        if (fresh > 0.01) {
          c.globalCompositeOperation = 'lighter'
          c.globalAlpha = fresh * 0.42
          c.fillStyle = '#ffb36b'
          c.fillRect(x, y, wide, high)
          c.globalCompositeOperation = 'source-over'
        }
      }
    })
    c.globalAlpha = 1
    return Math.abs(want - at) > 0.004
  }, { signal, calm })
  const soon = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return
    soon.disconnect()
    FILMS.forEach(([name], k) => loadPhoto(`/pictures/${name}-1280.webp`).then((img) => { pics[k] = img; fig.wake() }, () => {}))
  }, { rootMargin: '60% 0px' })
  soon.observe(canvas)
  signal.addEventListener('abort', () => soon.disconnect())
  return { show(n) { want = n; fig.wake() } }
}
