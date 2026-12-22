// A real picture and its own pixels as points of light: first each under its own column, as high as it is bright
// (a waveform), then all of them on a wheel of colors. The numbers in the words are worked out here, from the picture.
import { createCloud } from '../shared/cloud'
import { figure, glow, write, clamp, mix, ease, decode, toOklab, fromOklab, rgb, line } from '../shared/fig'
import { readPicture } from '../shared/scopes'
import { orb } from '../shared/light'
import { nearing, pieces } from '../../later'

// Ten skin tones, from the Monk Skin Tone Scale (Dr. Ellis Monk, with Google, 2022)
const TONES = ['f6ede4', 'f3e7db', 'f7ead0', 'eadaba', 'd7bd96', 'a07e56', '825c43', '604134', '3a312a', '292420'].map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255))
const WIDE = 172
const RIM = 0.088                // the edge of the wheel, in Oklab colorfulness
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => decode(i / 255))      // a picture's bytes as light
const BRIGHT = LINEAR.map((v) => v ** 0.55)                                          // and as light for the points
const FACE = [0.655, 0.27, 0.062, 0.175]      // where his face is in the shot, as shares of it

// `view` is the size of the section, and the room its words leave (figures/shared/room.js)
export function readsFigure({ points, scope, shot }, { signal, calm, settled, view, tell }) {
  let cloud = null
  let read = null
  let step = 0
  let want = 0
  let along = 1                  // 0 to 1: the picture stepping aside for the wheel
  let flown = 1
  let pair = [0, 0]

  // where the picture is, and where its points go
  const places = (v) => {
    const E = clamp(v.w * 0.028, 20, 44)
    if (v.narrow) return upright(v, E)
    const top = v.h * 0.135
    const W = Math.min(v.w * 0.455, (v.h * 0.42 * 16) / 9)
    const H = (W * 9) / 16
    const wave = { x: E, y: top + H + v.h * 0.045, w: W, h: v.h * 0.285 }
    return { E, top, W, H, wave, wheel: { x: E + W * 0.64, y: v.h * 0.605, r: Math.min(v.h * 0.30, v.w * 0.19) } }
  }
  // on a phone the picture is as wide as the screen, with its points under it; then it makes way for a wheel as wide as that
  function upright(v, E) {
    const [top, foot] = v.room.reads, W = Math.min(v.w - E * 2, ((foot - top) * 0.62 * 16) / 9), H = (W * 9) / 16
    const y = top + H + 12, r = Math.min(v.w * 0.37, (foot - top) / 2 - 27)
    return { E, top, W, H, wave: { x: E, y, w: W, h: Math.min(foot - y, H * 1.3) }, wheel: { x: v.w - r - 33, y: (top + foot) / 2, r } }
  }
  // how small the picture gets: on a phone, as large as the room over the wheel lets it stay
  const least = (v, p) => (v.narrow ? clamp((p.wheel.y - p.wheel.r - 44 - p.top) / p.H, 0.26, 0.5) : 0.40)
  const shotAt = (v) => { const p = places(v), k = mix(1, least(v, p), ease(along)); return { x: p.E, y: p.top, w: p.W * k, h: p.H * k, k } }

  const N = () => read.length / 6
  function lay(kind) {
    const out = new Float32Array(N() * 3)
    const p = places(view)
    const unit = Math.min(view.w, view.h) * ZOOM
    const put = (i, x, y, z) => { out[i * 3] = (x - view.w / 2) / unit; out[i * 3 + 1] = (view.h / 2 - y) / unit; out[i * 3 + 2] = z }
    for (let i = 0, k = 0; i < N(); i++, k += 6) {
      if (kind === 0) put(i, p.wave.x + read[k] * p.wave.w, p.wave.y + (1 - read[k + 2]) * p.wave.h, 0)
      else put(i, p.wheel.x + clamp(read[k + 3] / RIM, -1, 1) * p.wheel.r, p.wheel.y - clamp(read[k + 4] / RIM, -1, 1) * p.wheel.r, 0)
    }
    return out
  }
  const ZOOM = 0.8
  const colors = [null, null, null]
  let sized = ''
  function layout() {
    const key = `${view.w} ${view.h} ${view.room.reads}`
    if (!read || key === sized) return
    sized = key
    const a = lay(0), b = lay(1)
    read.at = [a, b, b]
    if (!cloud) cloud = createCloud(points, { from: read.at[pair[0]], to: read.at[pair[1]], color: colors[pair[0]], colorTo: colors[pair[1]], signal })
    else { cloud.set('from', read.at[pair[0]]); cloud.set('to', read.at[pair[1]]) }
    const p = places(view)
    shot.style.width = `${p.W}px`
    shot.style.height = `${p.H}px`
  }
  const kindOf = (i) => (i < 1 ? 0 : i < 3 ? 1 : 2)

  // Reads the picture, once the page has come near it
  const told = {}
  async function prepare() {
    shot.loading = 'eager'
    await shot.decode().catch(() => {})
    if (signal.aborted || !shot.naturalWidth) return
    // The browser makes two small copies on its own time. The points are the smooth one. The numbers are measured on
    // single pixels taken evenly from the whole picture, because in a smooth copy neighbors have been mixed
    const copy = (resizeQuality) => createImageBitmap(shot, { resizeWidth: WIDE, resizeHeight: Math.round((WIDE * shot.naturalHeight) / shot.naturalWidth), resizeQuality }).catch(() => shot)
    const [smooth, single] = await Promise.all([copy('high'), copy('pixelated')])
    const rest = pieces(signal)
    if (!(await rest())) return
    const s = readPicture(smooth, WIDE), own = readPicture(single, WIDE).data
    const n = s.w * s.h
    const it = new Float32Array(n * 6)
    it.s = s
    const levels = new Float32Array(n)
    const sum = [0, 0, 0]
    let warm = 0, cool = 0
    const lights = [[0, 0, 0], [0, 0, 0]]
    for (let i = 0; i < n; i++) {
      const c = [s.data[i * 4] / 255, s.data[i * 4 + 1] / 255, s.data[i * 4 + 2] / 255]
      const [, ca, cb] = toOklab(...c)
      it.set([((i % s.w) + 0.5) / s.w, (Math.floor(i / s.w) + 0.5) / s.h, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], ca, cb, 0], i * 6)
      const [, a, b] = toOklab(own[i * 4] / 255, own[i * 4 + 1] / 255, own[i * 4 + 2] / 255)
      const l = [LINEAR[own[i * 4]], LINEAR[own[i * 4 + 1]], LINEAR[own[i * 4 + 2]]]
      const y = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]
      levels[i] = y
      l.forEach((v, k) => (sum[k] += v))
      if (Math.hypot(a, b) > 0.012) {
        const hue = (Math.atan2(b, a) * 180) / Math.PI
        const w = hue > -30 && hue < 105 ? 0 : 1
        w ? cool++ : warm++
        lights[w][0] += a; lights[w][1] += b; lights[w][2]++
      }
      if (i % 64 === 63 && !(await rest())) return
    }
    told.middle = levels.slice().sort()[n >> 1]
    told.stops = Math.log2(told.middle / 0.18)
    // one number for the color of all of it together: its nearest color temperature (McCamy, 1992)
    const X = 0.4124 * sum[0] + 0.3576 * sum[1] + 0.1805 * sum[2], Y = 0.2126 * sum[0] + 0.7152 * sum[1] + 0.0722 * sum[2], Z = 0.0193 * sum[0] + 0.1192 * sum[1] + 0.9505 * sum[2]
    const q = (X / (X + Y + Z) - 0.332) / (0.1858 - Y / (X + Y + Z))
    told.kelvin = Math.round((449 * q ** 3 + 3525 * q ** 2 + 6823.3 * q + 5520.33) / 50) * 50
    const all = sum.map((v) => v / n)
    told.mean = [toOklab(...all.map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)))].map(([, a, b]) => [a, b])[0]
    told.warm = Math.round((100 * warm) / Math.max(1, warm + cool))
    told.lights = lights.map(([a, b, k]) => [a / Math.max(1, k), b / Math.max(1, k)])
    for (const k of [0, 1, 2]) colors[k] = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const u = (it[i * 6] - FACE[0]) / FACE[2], v = (it[i * 6 + 1] - FACE[1]) / FACE[3]
      const face = u * u + v * v < 1
      for (let k = 0; k < 3; k++) {
        const q = BRIGHT[s.data[i * 4 + k]]
        colors[0][i * 3 + k] = q * 0.8 + 0.05                         // under the picture: its own color
        colors[1][i * 3 + k] = q * 0.9 + 0.10                         // on the wheel, a little lifted, so the dark ones are seen too
        colors[2][i * 3 + k] = face ? q * 1.5 + 0.22 : (q + 0.05) * 0.13
      }
      if (i % 64 === 63 && !(await rest())) return
    }
    read = it
    layout()
    tell(told)
    pen.wake()
  }
  nearing(shot.closest('.act'), { settled, signal }).then(prepare)

  // ---- the lines and lamps over the points
  const pen = figure(scope, (c, f) => {
    if (!read) return
    const p = places(view)
    const big = view.narrow ? 15 : 17
    const wave = 1 - ease(clamp(along * 2)), wheel = ease(clamp(along * 2 - 1))
    if (wave > 0.01) {
      const y = p.wave.y + (1 - 0.461) * p.wave.h            // 18% light is 46.1% on this scale
      const m = p.wave.y + (1 - (told.middle <= 0.0031308 ? told.middle * 12.92 : 1.055 * told.middle ** (1 / 2.4) - 0.055)) * p.wave.h
      const end = p.wave.x + p.wave.w * f.seen
      c.globalAlpha = wave
      glow(c, line([[p.wave.x, y], [end, y]]), 'rgb(255 255 255 / 0.5)', 1, 0.6)
      glow(c, line([[p.wave.x, m], [end, m]]), '#ffc46b', 2, 1.2)
      write(c, 'Middle gray', p.wave.x + p.wave.w, y - 10, { size: big, align: 'right', alpha: 0.9 })
      write(c, 'The middle of this picture', p.wave.x + p.wave.w, m + big + 8, { size: big, align: 'right', alpha: 1 })
      c.globalAlpha = 1
    }
    if (wheel > 0.01) {
      const { x, y, r } = p.wheel
      const at = (a, b) => [x + (a / RIM) * r, y - (b / RIM) * r]
      c.save()
      c.globalAlpha = wheel
      ring(c, x, y, r)
      if (step === 1) {
        const w = at(...told.mean)
        orb(c, ...w, 13, rgb(fromOklab(0.88, told.mean[0] * 2.2, told.mean[1] * 2.2)), 1.6)
        glow(c, line([[w[0], w[1] + 24], [w[0], y + r * 0.42 - 26]]), 'rgb(255 255 255 / 0.6)', 1.2, 0.6)
        write(c, 'All of its light together', w[0], y + r * 0.42, { size: big, alpha: 1, align: 'center' })
      }
      if (step === 2) told.lights.forEach(([a, b], i) => {
        const w = at(a, b)
        orb(c, ...w, 8 + (i ? 100 - told.warm : told.warm) / 14, rgb(fromOklab(0.80, a * 2.4, b * 2.4)), 0.9)
        // on a phone the wheel's edge is close, and the lamp's name stands under it
        const under = view.narrow && !i
        write(c, i ? 'Daylight' : 'The lamp', w[0] + (under ? 12 : i ? -34 : 34), w[1] + (under ? 32 : 6), { size: big + 2, alpha: 1, align: i ? 'right' : 'left' })
      })
      if (step === 3) {
        TONES.forEach((t) => { const [, a, b] = toOklab(...t); orb(c, ...at(a, b), 6.5, rgb(t.map((v) => mix(v, 1, 0.06))), 0.75) })
        const w = view.narrow ? [x, y + r * 0.5] : at(0, 0.066)
        write(c, 'Ten skin tones', w[0] - (view.narrow ? 0 : 12), w[1], { size: big + 1, alpha: 1, align: view.narrow ? 'center' : 'right' })
      }
      c.restore()
    }
    // the point under the hand: where it is among the others
    if (f.hand.on > 0.02) {
      const s = shotAt(view)
      const u = (f.hand.x - s.x) / s.w, v = (f.hand.y - s.y) / s.h
      if (u >= 0 && u < 1 && v >= 0 && v < 1) {
        const i = Math.floor(v * read.s.h) * read.s.w + Math.floor(u * read.s.w)
        const ink = [0, 1, 2].map((k) => read.s.data[i * 4 + k] / 255)
        const [, , level, a, b] = read.subarray(i * 6, i * 6 + 6)
        const w = along > 0.5 ? [p.wheel.x + clamp(a / RIM, -1, 1) * p.wheel.r, p.wheel.y - clamp(b / RIM, -1, 1) * p.wheel.r] : [p.wave.x + u * p.wave.w, p.wave.y + (1 - level) * p.wave.h]
        orb(c, f.hand.x, f.hand.y, 5, '#fff', 0.8 * f.hand.on)
        orb(c, ...w, 8, rgb(ink.map((q) => q * 0.7 + 0.3)), 1.3 * f.hand.on)
      }
    }
    return moving() || step === 2
  }, { signal, calm, arrive: 1.8 })
  const moving = () => along > 0.001 && along < 0.999
  function ring(c, x, y, r) {
    const n = 72
    c.save()
    for (const [w, a, m] of [[22, 0.05, 'lighter'], [10, 0.12, 'lighter'], [2, 0.9, 'source-over']]) {
      c.lineWidth = w; c.globalAlpha = a * c.globalAlpha; c.globalCompositeOperation = m
      const g = c.createConicGradient(0, x, y)
      for (let i = 0; i <= 12; i++) { const h = (-i / 12) * Math.PI * 2; g.addColorStop(i / 12, rgb(fromOklab(0.74, Math.cos(h) * 0.13, Math.sin(h) * 0.13))) }
      c.strokeStyle = g
      c.beginPath(); c.arc(x, y, r + 14, 0, n); c.stroke()
      c.globalAlpha = 1
    }
    c.restore()
  }

  let first = true
  return {
    box: () => shotAt(view),
    // i: the row being read. Called every frame the section can be seen
    draw(i, dt) {
      layout()
      want = Math.max(0, i)
      if (want !== step) {
        const a = kindOf(step), b = kindOf(want)
        if (!cloud) pair = [b, b]
        else if (a !== b) {
          const from = flown > 0.5 ? pair[1] : pair[0]
          pair = [from, b]
          cloud.set('from', read.at[from]); cloud.set('color', colors[from]); cloud.set('to', read.at[b]); cloud.set('colorTo', colors[b])
          flown = 0
        }
        step = want
        pen.wake()
      }
      const to = want > 0 ? 1 : 0
      if (sized && first) { first = false; along = to }
      if (along !== to) { along = calm ? to : clamp(along + Math.sign(to - along) * dt * 0.8); pen.wake() }
      flown = calm ? 1 : Math.min(1, flown + dt / 1.7)
      const s = shotAt(view)
      shot.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) scale(${s.k.toFixed(4)})`
      cloud?.draw({ turn: 0, tilt: 0, morph: flown, spread: 0.5, size: Math.min(9, view.h / 105), power: step === 1 ? 0.34 : step ? 0.75 : 0.62, zoom: ZOOM })
    },
  }
}
