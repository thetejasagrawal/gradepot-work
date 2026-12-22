// Colors as places. The same 17,161 points of light are first a disc of HSL color, each as high as it looks light,
// then a disc of Oklab color measured the same way, then every color a screen can show, then what a look does to them.
import { createCloud } from '../shared/cloud'
import { clamp, ease, mix, fromOklab, toOklab, decode } from '../shared/fig'
import { lightness } from '../shared/light'
import { pieces } from '../../later'
import { through } from '../../tables'

const N = 17161
const HIGH = 0.95            // how tall 100 stands
const DISC = 0.60

const hsl = (h, s, l) => { const f = (n) => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; return [f(0), f(8), f(4)] }
export const light = (c) => lightness(...c.map(decode))
export const inHsl = (hue, s = 1) => hsl(((hue % 360) + 360) % 360, s, 0.5)
export const inOklab = (hue, s = 1) => { const a = ((hue + 29) * Math.PI) / 180; return fromOklab(0.74, 0.125 * s * Math.cos(a), 0.125 * s * Math.sin(a)).map((v) => clamp(v)) }
const up = (c) => (light(c) / 100 - 0.62) * HIGH
export const spotOf = (color, hue, s = 1) => { const a = (hue * Math.PI) / 180; return [Math.cos(a) * s * DISC, up(color), Math.sin(a) * s * DISC] }

// Null where there is no graphics card for it
export async function solidFigure(canvas, bytes, { signal }) {
  const rest = pieces(signal)
  const disc = { hsl: [new Float32Array(N * 3), new Float32Array(N * 3)], oklab: [new Float32Array(N * 3), new Float32Array(N * 3)] }
  const all = [new Float32Array(N * 3), new Float32Array(N * 3)]
  const raw = new Float32Array(N * 3)
  const put = (list, i, v) => { list[i * 3] = v[0]; list[i * 3 + 1] = v[1]; list[i * 3 + 2] = v[2] }
  const lit = (c) => c.map((v) => decode(clamp(v)) ** 0.62)          // light adds up, so colors are given to the cloud as light
  const spot = ([L, a, b]) => [a * 1.75, (L - 0.52) * 1.12, b * 1.75]
  for (let i = 0; i < N; i++) {
    // seeds of a sunflower: even all over the disc
    const s = Math.sqrt((i + 0.5) / N), hue = (i * 137.50776) % 360
    const a = inHsl(hue, s), b = inOklab(hue, s)
    put(disc.hsl[0], i, spotOf(a, hue, s)); put(disc.hsl[1], i, lit(a))
    put(disc.oklab[0], i, spotOf(b, hue, s)); put(disc.oklab[1], i, lit(b))
    if (i % 64 === 63 && !(await rest())) return null
  }
  // the outside of the cube of screen colors and a little of what is inside it, spread evenly without a grid
  // (Roberts' R2 sequence, shaken a little), in an order that has nothing to do with the disc
  const OUT = 13800
  const odd = (n, g) => (0.5 + n / g) % 1
  const shake = (n, k) => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v) - 0.5 }
  for (let n = 0; n < N; n++) {
    const k = (n * 7919) % N
    if (n < OUT) {
      const f = n % 6, m = Math.floor(n / 6)
      const c = [clamp(odd(m, 1.32471795724) + shake(n, 1) * 0.022), clamp(odd(m, 1.75487766625) + shake(n, 2) * 0.022)]
      c.splice(f >> 1, 0, f & 1)
      put(raw, k, c)
    } else put(raw, k, [shake(n, 3) + 0.5, shake(n, 4) + 0.5, shake(n, 5) + 0.5])
    if (n % 64 === 63 && !(await rest())) return null
  }
  for (let i = 0; i < N; i++) {
    const c = [raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]]
    put(all[0], i, spot(toOklab(...c))); put(all[1], i, lit(c))
    if (i % 64 === 63 && !(await rest())) return null
  }
  const looks = { [-1]: all }
  all.kept = 1
  const asked = {}
  async function make(id) {
    const l = [new Float32Array(N * 3), new Float32Array(N * 3)], rest = pieces(signal)
    let before = 0, after = 0
    for (let i = 0; i < N; i++) {
      const c = [raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]]
      const d = through(bytes, id, ...c)
      const p = toOklab(...c), q = toOklab(...d)
      before += Math.hypot(p[1], p[2]); after += Math.hypot(q[1], q[2])
      put(l[0], i, spot(q)); put(l[1], i, lit(d))
      if (i % 64 === 63 && !(await rest())) return
    }
    l.kept = after / before
    looks[id] = l
  }

  const cloud = createCloud(canvas, { from: disc.hsl[0], to: disc.oklab[0], color: disc.hsl[1], colorTo: disc.oklab[1], signal })
  if (!cloud) return null
  let pair = [disc.hsl, disc.oklab]
  const show = (a, b) => {
    if (pair[0] !== a) { cloud.set('from', a[0]); cloud.set('color', a[1]) }
    if (pair[1] !== b) { cloud.set('to', b[0]); cloud.set('colorTo', b[1]) }
    pair = [a, b]
  }
  let look = -1
  let was = -1
  let along = 1
  return {
    pick(id) { if (id === look) return; was = look; look = id; along = 0 },
    kept: (id) => looks[id].kept,
    // a look has to be made before it is picked: ready(id) is kept when it is
    ready: (id) => (asked[id] ||= looks[id] ? Promise.resolve() : make(id)),
    place: cloud.place,
    // even: the HSL disc has become the Oklab one. whole: the disc has become the solid
    draw({ even = 0, whole = 0, dt = 0.016, calm = false, ...view }) {
      along = calm ? 1 : Math.min(1, along + dt / 1.9)
      let morph
      if (whole < 1) {
        if (even < 1 && whole <= 0) { show(disc.hsl, disc.oklab); morph = even } else { show(disc.oklab, looks[look]); morph = whole }
      } else { show(looks[was], looks[look]); morph = along }
      cloud.draw({ ...view, morph })
      return along < 1
    },
  }
}
