// How five cameras store the same light, from six stops under a gray card to six over: published curves, drawn
// as lines that glow. The slider, or a hand on the graph, says how bright the light is.
import { figure, glow, lamp, write, clamp, mix, encode, ease } from '../shared/fig'

const CAMERAS = [
  ['ARRI LogC4', '#8f7bff', (x) => ((Math.log2(2231.8263090676883 * x + 64) - 6) / 14) * (928 / 1023) + 95 / 1023],
  ['RED Log3G10', '#ff5a4d', (x) => 0.224282 * Math.log10((x + 0.01) * 155.975327 + 1)],
  ['Sony S-Log3', '#ffb14a', (x) => (x >= 0.01125 ? (420 + 261.5 * Math.log10((x + 0.01) / 0.19)) / 1023 : ((x * 76.2102946929) / 0.01125 + 95) / 1023)],
  ['ACEScct', '#5fe0a8', (x) => (x > 0.0078125 ? (Math.log2(x) + 9.72) / 17.52 : 10.5402377416545 * x + 0.0729055341958355)],
  ['Apple Log', '#ff6fc4', (x) => (x >= 0.01 ? 0.08550479 * Math.log2(x + 0.00964052) + 0.69336945 : 47.28711236 * (x + 0.05641088) ** 2)],
].map(([name, ink, curve]) => ({ name, ink, stored: (stops) => curve(0.18 * 2 ** stops) }))      // a gray card is 0.18
const FROM = -6, TO = 6
const POINTS = 90

export function curves(canvas, slider, { signal, calm }) {
  let at = 0, want = 0, byHand = false
  const tell = () => {
    const stops = Number(slider.value)
    const numbers = CAMERAS.map((cam) => `${cam.name} ${Math.round(cam.stored(stops) * 100)}%`).join(', ')
    slider.setAttribute('aria-valuetext', `${Math.abs(stops).toFixed(1)} stops ${stops < 0 ? 'darker' : 'brighter'} than a gray card. ${numbers}`)
  }
  const set = (stops) => { want = stops; byHand = true; tell() }

  const fig = figure(canvas, (c, f) => {
    const { w, h, seen, hand } = f, slim = w < 720
    const end = slim ? w - 118 : w - clamp(w * 0.15, 192, 260)
    const X = (stops) => mix(0, end, (stops - FROM) / (TO - FROM))
    const Y = (v) => mix(h * 0.93, h * (slim ? 0.05 : 0.06), (v - 0.02) / 0.99)
    if (hand.on > 0.5 && hand.x !== f.of.x) {
      f.of.x = hand.x
      slider.value = clamp(mix(FROM, TO, hand.x / end), FROM, TO)
      set(Number(slider.value))
    }
    if (!byHand && !calm) want = Math.sin(f.t * 0.42 - 0.4) * 3.6
    at += (want - at) * (calm ? 1 : Math.min(1, f.dt * 7))

    // the light itself, in the air above the foot of the graph
    const x = X(at)
    const bright = 0.06 + clamp(encode(Math.min(1, 0.18 * 2 ** at))) * 0.62
    const air = c.createRadialGradient(x, h, 0, x, h, h * 0.98)
    for (const [stop, power] of [[0, 1], [0.35, 0.42], [1, 0]]) air.addColorStop(stop, `rgb(255 240 222 / ${bright * power * seen})`)
    c.fillStyle = air
    c.fillRect(x - h, 0, h * 2, h)

    // each line stands in its own light, which falls away below it
    const reach = mix(FROM, TO, seen)
    const paths = CAMERAS.map((cam) => {
      const path = new Path2D()
      for (let j = 0; j <= POINTS; j++) { const stops = mix(FROM, reach, j / POINTS); path[j ? 'lineTo' : 'moveTo'](X(stops), Y(cam.stored(stops))) }
      const under = new Path2D(path)
      under.lineTo(X(reach), h)
      under.lineTo(0, h)
      const fall = c.createLinearGradient(0, Y(cam.stored(TO)), 0, h)
      for (const [stop, power] of [[0, '3d'], [0.45, '16'], [1, '00']]) fall.addColorStop(stop, cam.ink + power)
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = fall
      c.fill(under)
      return path
    })
    // all of it thins out toward the right and the foot, so it has no edge
    c.globalCompositeOperation = 'destination-out'
    fadeOut(c, [end * 0.30, 0, end, 0], [end * 0.30, 0, w, h])
    fadeOut(c, [0, h * 0.45, 0, h], [0, h * 0.45, w, h])
    c.globalCompositeOperation = 'source-over'

    CAMERAS.forEach((cam, i) => glow(c, paths[i], cam.ink, slim ? 1.8 : 3))
    for (const cam of CAMERAS) lamp(c, x, Y(cam.stored(at)), slim ? 3.6 : 5, cam.ink, seen)
    names(c, { at, w, end, slim, seen, Y })
    return !byHand || Math.abs(want - at) > 0.002 || hand.on > 0
  }, { signal, calm, arrive: 2.2 })
  slider.addEventListener('input', () => { set(Number(slider.value)); fig.wake() }, { signal })
  tell()
}

// Takes away what is drawn, gently: nothing at the start of the line (x0, y0, x1, y1), all of it at its end
function fadeOut(c, [x0, y0, x1, y1], [left, top, right, foot]) {
  const out = c.createLinearGradient(x0, y0, x1, y1)
  for (let i = 0; i <= 6; i++) out.addColorStop(i / 6, `rgb(0 0 0 / ${ease(i / 6)})`)
  c.fillStyle = out
  c.fillRect(left, top, right - left, foot - top)
}
// The names stand at the ends of the lines, kept a line apart
function names(c, { at, w, end, slim, seen, Y }) {
  const gap = slim ? 38 : 30
  let y = -Infinity
  for (const cam of [...CAMERAS].sort((p, q) => q.stored(TO) - p.stored(TO))) {
    y = Math.max(Y(cam.stored(TO)), y + gap)
    const number = `${Math.round(cam.stored(at) * 100)}%`, style = { size: slim ? 14.5 : 17, base: 'middle', weight: 500 }
    write(c, cam.name, end + (slim ? 10 : 18), y, { ...style, alpha: 0.95 * seen, color: cam.ink })
    if (slim) write(c, number, end + 10, y + 16, { ...style, alpha: 0.8 * seen })
    else write(c, number, w - 2, y, { ...style, alpha: 0.95 * seen, align: 'right' })
  }
}
