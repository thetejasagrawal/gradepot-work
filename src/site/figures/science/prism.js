// White light and what it is made of. 72 wavelengths of daylight, each a strip of its own color laid over the
// others: lying apart they are a rainbow, lying on one another they are white, because their colors add up to it.
// First a curtain across the whole screen, then one beam, then the beam through a glass prism, then a lens.
import { clamp, ease, mix } from '../shared/fig'
import { xyz, toScreen, glass } from '../shared/light'
import { programs } from '../../gl'
import { PRISM } from './prism-gl'
import { trace } from './rays'

const COUNT = 72
const FIRST = 396
const LAST = 712
const waves = Array.from({ length: COUNT }, (_, i) => mix(LAST, FIRST, i / (COUNT - 1)))       // red first, violet last
const index = waves.map(glass)

// Null where there is no graphics card for it
export async function createPrism(canvas, day, { signal }) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null
  signal.addEventListener('abort', () => gl.getExtension('WEBGL_lose_context')?.loseContext())
  const made = await programs(gl, PRISM, signal)
  if (!made) return null
  const { strips, screen } = made

  // each wavelength's share of white daylight, in linear screen color: together they come to 1, 1, 1
  const share = waves.map((w) => toScreen(xyz(w)).map((v) => v * day(w)))
  const sum = [0, 1, 2].map((k) => share.reduce((a, c) => a + c[k], 0))
  for (const c of share) for (let k = 0; k < 3; k++) c[k] /= sum[k]

  const target = () => ({ tex: gl.createTexture(), fbo: gl.createFramebuffer(), w: 0, h: 0 })
  const sharp = target()
  const glow = target()
  const fit = (t, w, h) => {
    t.w = w; t.h = h
    gl.bindTexture(gl.TEXTURE_2D, t.tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0)
  }
  let w = 0
  let h = 0
  const size = new ResizeObserver(([e]) => {
    w = e.contentRect.width
    h = e.contentRect.height
    if (!w || !h) return
    const dpr = Math.min(devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    fit(sharp, canvas.width, canvas.height)
    const less = clamp(w / 240, 1.6, 6)
    fit(glow, Math.round(w / less), Math.round(h / less))
    drawn = ''
  })
  size.observe(canvas)
  signal.addEventListener('abort', () => size.disconnect())

  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  const PER = 8
  const data = new Float32Array(COUNT * 6 * 6 * PER)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, PER * 4, 0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, PER * 4, 16)
  let n = 0
  const put = (x, y, t, v, c, k) => { data[n] = x; data[n + 1] = y; data[n + 2] = t; data[n + 3] = v; data[n + 4] = c[0] * k; data[n + 5] = c[1] * k; data[n + 6] = c[2] * k; n += PER }
  // one strip: from the pair a (left, right) to the pair b. Light that is squeezed is brighter
  const quad = (a, b, c, k0, k1) => {
    put(a[0], a[1], -1, 0, c, k0); put(a[2], a[3], 1, 0, c, k0); put(b[0], b[1], -1, 1, c, k1)
    put(b[0], b[1], -1, 1, c, k1); put(a[2], a[3], 1, 0, c, k0); put(b[2], b[3], 1, 1, c, k1)
  }
  const wide = (p) => Math.hypot(p[0] - p[2], p[1] - p[3])


  let drawn = ''
  const o_ = { tri: [[0, 0], [1, 0], [0, 1]], lens: [0, 0, 0, 1], ends: null }
  return {
    // spread 1: a curtain, 0: one beam. lean 0: standing up, 1: on its way into the glass. prism, lens: 0 to 1.
    // into: the angle the light meets the glass at. rim: the edge of the world the curtain stands on
    draw({ time = 0, spread = 0, lean = 1, prism = 1, lens = 0, into = 63, power = 1, rim, x = 0.36, y = 0.56, tall = 0.44, slope = 50, stand = 0.5, half = 11, still = false }) {
      if (!w || !sharp.w) return null
      const key = still && [spread, lean, prism, lens, into, power, x, y, w, h, rim?.y || 0].map((v) => v.toFixed(4)).join()
      if (key && key === drawn) return o_.ends
      drawn = key
      n = 0
      const D = Math.PI / 180
      const side = Math.min(h * tall, w * 0.5)
      const P = [w * x, h * y]
      // the prism is turned so that the beam, which stays where it is, meets its left face at `into`
      const face = (slope + 180 - into) * D
      const corner = (a) => [P[0] + Math.cos(a) * side * 0.57735, P[1] - Math.sin(a) * side * 0.57735]
      const tri = (o_.tri = [corner(face - 60 * D), corner(face - 180 * D), corner(face + 60 * D)])
      const way = [Math.cos(slope * D), -Math.sin(slope * D)]
      const aim = [P[0] + Math.cos(face) * side * 0.2887, P[1] - Math.sin(face) * side * 0.2887]
      const far = Math.hypot(w, h) * 1.3
      const lean_ = ease(clamp(lean))
      // the standing beam and the leaning one
      const start = [mix(w * stand, aim[0] - way[0] * far * 0.6, lean_), mix(h * 1.02, aim[1] - way[1] * far * 0.6, lean_)]
      const end = [mix(w * stand, aim[0] + way[0] * far * 0.6, lean_), mix(-h * 0.1, aim[1] + way[1] * far * 0.6, lean_)]
      const dir = [end[0] - start[0], end[1] - start[1]]
      const len = Math.hypot(...dir)
      dir[0] /= len; dir[1] /= len
      const nor = [dir[1], -dir[0]]        // to the left of the way it goes
      const L = [start[0] + nor[0] * half, start[1] + nor[1] * half]
      const R = [start[0] - nor[0] * half, start[1] - nor[1] * half]
      const bright = 2.4 * power
      const through = prism > 0.001 && lean_ > 0.999
      let red = null
      let violet = null
      let mid = null
      let last_ = null
      // the middle color says where the lens stands
      if (through && lens > 0.001) {
        const m = trace(start, dir, tri, glass(545))
        const from = m.points[m.points.length - 2]
        // light that goes steeply down the screen has the way to its foot; any other has the way to its side
        const steep = m.way[1] > 0.6, free = steep ? Math.min((w - from[0]) / m.way[0], (h - from[1]) / m.way[1]) : w - from[0]
        mid = { from, way: m.way, at: Math.min(steep ? h : w * 0.30, free * 0.46), angle: Math.atan2(m.way[1], m.way[0]) }
        mid.focus = Math.min(steep ? h : w * 0.25, free * 0.36)
        mid.p = [from[0] + m.way[0] * mid.at, from[1] + m.way[1] * mid.at]
        o_.lens = [mid.p[0], mid.p[1], mid.angle, Math.max(54, mid.at * 0.20)]
      }
      for (let i = 0; i < COUNT; i++) {
        const c = share[i]
        if (spread > 0.0005) {
          // the curtain: red on the left. It stands on the edge of the globe
          const s = ease(clamp(spread))
          const u = i / (COUNT - 1)
          const cx = mix(w * stand, w * (-0.04 + 1.08 * u), s)
          const hw = mix(half, ((w * 1.08) / COUNT) * 2.1, s)
          // laid side by side they are dimmer than laid on one another; the eye opens up a little for them
          const k = bright * mix(1, 3.7, s ** 1.5)
          quad([cx - hw, h * 1.02, cx + hw, h * 1.02], [cx - hw, -h * 0.1, cx + hw, -h * 0.1], c, k, k)
          continue
        }
        if (!through) { quad([...L, ...R], [L[0] + dir[0] * len, L[1] + dir[1] * len, R[0] + dir[0] * len, R[1] + dir[1] * len], c, bright, bright); continue }
        const a = trace(L, dir, tri, index[i])
        const b = trace(R, dir, tri, index[i])
        if (a.points.length !== b.points.length || !a.points.length) continue
        let from = [...L, ...R]
        const one = wide(from)
        for (let j = 0; j < a.points.length; j += 2) {
          const to = [...a.points[j], ...b.points[j]]
          const k = j ? prism : 1
          const dim = j > 2 ? 0.55 : 1
          quad(from, to, c, (bright * k * dim * one) / Math.max(wide(from), j ? 6 : one), (bright * k * dim * one) / Math.max(wide(to), 6))
          from = to
        }
        if (prism < 0.999) quad([...a.points[0], ...b.points[0]], [L[0] + dir[0] * len, L[1] + dir[1] * len, R[0] + dir[0] * len, R[1] + dir[1] * len], c, bright * (1 - prism), bright * (1 - prism))
        if (!a.out || !b.out) continue
        const main = a.points.length === 4
        const run = (p, d, t) => [p[0] + d[0] * t, p[1] + d[1] * t]
        const pa = a.points[a.points.length - 2]
        const pb = b.points[b.points.length - 2]
        const kept = main ? 1 : 0.5
        // spread out it would be faint: it is shown about as bright as an eye that has got used to it would see it
        const gain = bright * prism * kept
        const cross = (p, d) => { const t = ((mid.p[0] - p[0]) * mid.way[0] + (mid.p[1] - p[1]) * mid.way[1]) / (d[0] * mid.way[0] + d[1] * mid.way[1]); return run(p, d, t) }
        if (mid && main) {
          const la = cross(pa, a.way)
          const lb = cross(pb, b.way)
          const u = lens
          quad([...pa, ...pb], [...la, ...lb], c, (gain * one) / Math.max(wide([...pa, ...pb]), 5), (gain * 2.2 * one) / Math.max(wide([...la, ...lb]), 5))
          // a thin lens: the further from its middle light goes through, the more it is turned back
          const up = [mid.way[1], -mid.way[0]]
          const m = [(la[0] + lb[0]) / 2, (la[1] + lb[1]) / 2]
          const off = (m[0] - mid.p[0]) * up[0] + (m[1] - mid.p[1]) * up[1]
          const slope_ = (a.way[0] * up[0] + a.way[1] * up[1]) / (a.way[0] * mid.way[0] + a.way[1] * mid.way[1])
          const f = 1 / (1 / mid.at + 1 / mid.focus)
          const turned = slope_ - (off / f) * u
          const hw0 = wide([...la, ...lb]) / 2
          const place = (t, hw) => { const q = [mid.p[0] + mid.way[0] * t + up[0] * (off + turned * t), mid.p[1] + mid.way[1] * t + up[1] * (off + turned * t)]; return [q[0] + up[0] * hw, q[1] + up[1] * hw, q[0] - up[0] * hw, q[1] - up[1] * hw] }
          const widthAt = (t) => Math.max(2.2, Math.abs(hw0 * (1 - (t / f) * u)))
          let t0 = 0
          for (const t1 of f < mid.focus ? [f, mid.focus] : [mid.focus]) {
            const w0 = widthAt(t0), w1 = widthAt(t1)
            quad(place(t0, w0), place(t1, w1), c, (gain * 2.2 * half) / Math.max(w0, 5), (gain * 2.2 * half) / Math.max(w1, 5))
            t0 = t1
          }
          o_.focus = [mid.p[0] + mid.way[0] * mid.focus, mid.p[1] + mid.way[1] * mid.focus]
        } else {
          const ea = run(pa, a.way, far)
          const eb = run(pb, b.way, far)
          // far out, neighbors would part and show as lines: each is made wide enough to reach the next
          const m = [(ea[0] + eb[0]) / 2, (ea[1] + eb[1]) / 2], own = Math.hypot(ea[0] - eb[0], ea[1] - eb[1]) / 2 || 1
          const reach = main && last_ ? Math.max(1, (Math.hypot(m[0] - last_[0], m[1] - last_[1]) * 1.25) / own) : 1
          if (main) last_ = m
          for (const e of [ea, eb]) { e[0] = m[0] + (e[0] - m[0]) * reach; e[1] = m[1] + (e[1] - m[1]) * reach }
          quad([...pa, ...pb], [...ea, ...eb], c, (gain * one) / Math.max(wide([...pa, ...pb]), 5), (gain * 5.5 * one) / Math.max(wide([...ea, ...eb]), 5))
          if (main && i < 6 && !red) red = [pa, a.way]
          if (main) violet = [pa, a.way]
        }
      }
      o_.ends = red && violet ? { red, violet } : null

      const count = n / PER
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n)
      gl.useProgram(strips.p)
      gl.uniform2f(strips.at.uSize, w, h)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.clearColor(0, 0, 0, 0)
      for (const [t, soft] of [[sharp, 3.2], [glow, 5.0]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
        gl.viewport(0, 0, t.w, t.h)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.uniform1f(strips.at.uSoft, soft)
        if (t === glow) widen(count, spread > 0.0005 ? mix(11, 1.6, clamp(spread * 3)) : 11)
        gl.drawArrays(gl.TRIANGLES, 0, count)
      }
      gl.disable(gl.BLEND)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(screen.p)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, sharp.tex)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, glow.tex)
      gl.uniform1i(screen.at.uSharp, 0)
      gl.uniform1i(screen.at.uGlow, 1)
      gl.uniform2f(screen.at.uRes, canvas.width, canvas.height)
      gl.uniform2f(screen.at.uSize, w, h)
      // the corners are rounded by 7 pixels, so the glass is drawn that much smaller first
      const inner = tri.map(([X, Y]) => [mix(X, P[0], 14 / (side * 0.57735)), mix(Y, P[1], 14 / (side * 0.57735))])
      gl.uniform2fv(screen.at.uA, inner[0])
      gl.uniform2fv(screen.at.uB, inner[1])
      gl.uniform2fv(screen.at.uC, inner[2])
      gl.uniform4fv(screen.at.uLens, o_.lens)
      gl.uniform3f(screen.at.uShow, 1, prism, lens)
      gl.uniform1f(screen.at.uStand, rim ? 1 - lean_ : 0)
      gl.uniform4f(screen.at.uVeil, rim ? clamp(spread * 1.6) : 0, rim?.x || 0, rim?.y || 0, rim?.r || 1)
      gl.uniform4f(screen.at.uSpot, ...(o_.focus || [0, 0]), Math.min(h * 0.11, 100), mid ? lens ** 2 * power : 0)
      gl.uniform1f(screen.at.uTime, time)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return o_
    },
  }
  // the same strips again, wider and fainter, for the glow around them
  function widen(count, by) {
    for (let q = 0; q < count; q += 6) {
      const v = (i) => (q + i) * PER
      for (const [i, j] of [[0, 1], [2, 5]]) {
        const a = v(i), b = v(j)
        const cx = (data[a] + data[b]) / 2, cy = (data[a + 1] + data[b + 1]) / 2
        const hw = Math.hypot(data[a] - data[b], data[a + 1] - data[b + 1]) / 2 || 1
        const k = Math.min(by, 1 + (13 * (by - 1)) / hw)
        for (const s of [a, b]) { data[s] = cx + (data[s] - cx) * k; data[s + 1] = cy + (data[s + 1] - cy) * k; for (let e = 4; e < 7; e++) data[s + e] *= 1.1 / k }
      }
      for (const [to, from] of [[3, 2], [4, 1]]) data.copyWithin(v(to), v(from), v(from) + PER)
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n)
  }
}
