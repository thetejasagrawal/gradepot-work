// The painting, read while it is being stirred. A few times a second the graphics card copies the
// screen into 48 x 30 dots and hands them over when it is ready: nothing ever waits for it. From them:
//   a vectorscope: every dot where its color is, gray in the middle, stronger colors further out
//   the five colors in the painting now, and how much of it each one covers (k-means in Oklab)
import { toOklab, clamp } from '../shared/fig'

const W = 48
const H = 30
const N = W * H
const SIDE = 112          // the scope's own pixels: it is soft light, so few are enough
const REACH = 0.25        // how strong a color the rim stands for, in Oklab; the few stronger ones sit on the rim

function reader(gl) {
  const small = gl.createRenderbuffer()
  const fbo = gl.createFramebuffer()
  const pack = gl.createBuffer()
  const bytes = new Uint8Array(N * 4)
  gl.bindRenderbuffer(gl.RENDERBUFFER, small)
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, H)
  gl.bindRenderbuffer(gl.RENDERBUFFER, null)
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, small)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  let fence = null
  return {
    // right after the painting has been drawn, in the same turn
    ask() {
      if (fence || gl.isContextLost()) return
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo)
      gl.blitFramebuffer(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.LINEAR)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack)
      gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes.length, gl.STREAM_READ)     // fresh each time: Chrome warns about one that is used again
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    },
    // the dots, once they are here; until then nothing
    take() {
      if (!fence || gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return null
      gl.deleteSync(fence)
      fence = null
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack)
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      return bytes
    },
    end() {
      if (fence) gl.deleteSync(fence)
      gl.deleteBuffer(pack); gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(small)
    },
  }
}

const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')

// soon: work that can wait (later.js)
export async function mixing(globe, scope, five, { soon, signal }) {
  await soon()
  const read = reader(globe.canvas.getContext('webgl2'))
  signal.addEventListener('abort', () => read.end())
  await soon()
  const c = scope.getContext('2d')
  scope.width = scope.height = SIDE
  const image = c.createImageData(SIDE, SIDE)
  const light = new Float32Array(SIDE * SIDE * 3)
  // each dot: color now and color going to (r g b 0..1, place x y), so that the light glides
  const now = new Float32Array(N * 5)
  const to = new Float32Array(N * 5)
  const lab = new Float32Array(N * 3)
  const heart = Array.from({ length: 5 }, () => ({ lab: [0, 0, 0], rgb: [0, 0, 0], part: 0.2 }))
  // what the band shows of them, darkest first, always gliding
  const shown = five.map(() => ({ rgb: [0, 0, 0], part: 0.2, hex: '' }))
  let first = true
  let since = 1e3
  let turn = 0

  function sort() {
    if (first) heart.forEach((h, i) => { const k = Math.floor(((i + 0.5) / 5) * N); h.lab = [lab[k * 3], lab[k * 3 + 1], lab[k * 3 + 2]] })
    const sum = heart.map(() => new Float64Array(7))
    let lone = 0
    let far = -1
    for (let round = first ? 5 : 1; round > 0; round--) {
      for (const s of sum) s.fill(0)
      for (let i = 0; i < N; i++) {
        let best = 9
        let who = 0
        for (let k = 0; k < 5; k++) {
          const m = heart[k].lab
          const d = (lab[i * 3] - m[0]) ** 2 + (lab[i * 3 + 1] - m[1]) ** 2 + (lab[i * 3 + 2] - m[2]) ** 2
          if (d < best) { best = d; who = k }
        }
        if (best > far) { far = best; lone = i }
        const s = sum[who]
        s[0]++
        for (let j = 0; j < 3; j++) { s[1 + j] += lab[i * 3 + j]; s[4 + j] += to[i * 5 + j] }
      }
      heart.forEach((h, k) => {
        const s = sum[k]
        h.part = s[0] / N
        // a color that has been stirred away makes room for one nobody stands for yet
        if (s[0] < N * 0.012) { h.lab = [lab[lone * 3], lab[lone * 3 + 1], lab[lone * 3 + 2]]; far = -1; return }
        h.lab = [s[1] / s[0], s[2] / s[0], s[3] / s[0]]
        h.rgb = [s[4] / s[0], s[5] / s[0], s[6] / s[0]]
      })
    }
    heart.sort((a, b) => a.lab[0] - b.lab[0])
  }

  function learn(bytes) {
    for (let i = 0; i < N; i++) {
      const r = bytes[i * 4] / 255
      const g = bytes[i * 4 + 1] / 255
      const b = bytes[i * 4 + 2] / 255
      const [L, A, B] = toOklab(r, g, b)
      lab[i * 3] = L; lab[i * 3 + 1] = A; lab[i * 3 + 2] = B
      to[i * 5] = r; to[i * 5 + 1] = g; to[i * 5 + 2] = b
      const k = (0.47 * SIDE) / Math.max(REACH, Math.hypot(A, B))
      to[i * 5 + 3] = SIDE / 2 + A * k
      to[i * 5 + 4] = SIDE / 2 - B * k
    }
    sort()
    if (first) { now.set(to); first = false }
  }

  function draw(ms) {
    const k = 1 - Math.exp(-ms / 130)
    const keep = Math.exp(-ms / 170)
    for (let i = 0; i < light.length; i++) light[i] *= keep
    for (let i = 0; i < N; i++) {
      const o = i * 5
      for (let j = 0; j < 5; j++) now[o + j] += (to[o + j] - now[o + j]) * k
      const x = clamp(now[o + 3], 2, SIDE - 3)
      const y = clamp(now[o + 4], 2, SIDE - 3)
      const x0 = x | 0
      const y0 = y | 0
      const fx = x - x0
      const fy = y - y0
      for (let q = 0; q < 4; q++) {
        const p = ((y0 + (q >> 1)) * SIDE + x0 + (q & 1)) * 3
        const w = (q & 1 ? fx : 1 - fx) * (q >> 1 ? fy : 1 - fy) * (1 - keep) * 3.2
        light[p] += (now[o] + 0.04) * w; light[p + 1] += (now[o + 1] + 0.04) * w; light[p + 2] += (now[o + 2] + 0.04) * w
      }
    }
    const d = image.data
    for (let i = 0; i < SIDE * SIDE; i++) {
      const r = light[i * 3]
      const g = light[i * 3 + 1]
      const b = light[i * 3 + 2]
      const most = Math.max(r, g, b)
      if (most < 0.002) { d[i * 4 + 3] = 0; continue }
      const up = 255 / Math.max(most, 1e-4)
      d[i * 4] = r * up; d[i * 4 + 1] = g * up; d[i * 4 + 2] = b * up
      d[i * 4 + 3] = 255 * (1 - Math.exp(-most * 2.6)) ** 0.7
    }
    c.putImageData(image, 0, 0)
  }

  // the five, as one band: each lies over the one before it, so that sliding is all they do. The first time they are
  // simply there, and fade in
  function tell(ms) {
    const k = shown[0].hex ? 1 - Math.exp(-ms / 240) : 1
    let x = 0
    shown.forEach((v, i) => {
      const h = heart[i]
      v.part += (h.part - v.part) * k
      for (let j = 0; j < 3; j++) v.rgb[j] += (h.rgb[j] - v.rgb[j]) * k
      const next = hex(...v.rgb.map((c) => c * 255))
      const own = five[i].style
      own.transform = `translateX(${(x * 100).toFixed(2)}%)`
      x += v.part
      if (next === v.hex) return
      own.backgroundColor = v.hex = next
      own.opacity = 1
      own.color = v.rgb[0] * 0.3 + v.rgb[1] * 0.59 + v.rgb[2] * 0.11 > 0.55 ? '#000' : '#fff'
    })
  }

  return {
    hex: (i) => shown[i].hex,
    // each frame; `after` runs something once the painting has been drawn
    frame(ms) {
      const got = read.take()
      if (got) learn(got)
      since += ms
      if (since > 110) { since = 0; queueMicrotask(read.ask) }
      if (first) return
      turn += ms
      if (turn < 30) return                 // thirty times a second is plenty for a small light
      draw(Math.min(turn, 100))
      tell(turn)
      turn = 0
    },
  }
}
