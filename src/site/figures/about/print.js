// The prints on the About page: black-and-white frames that color comes into light by light, or where a hand rests.
// One canvas, lying over the globe's. It is drawn only when the page asks.
//
//   const print = await createPrint(canvas, signal)          null without WebGL, or once the page has been left
//   print.load(name, { silver, color, order, table })        addresses, fetched once, put on the card one a frame
//   print.draw(name, dpr, scene, hand)                       a scene is the uniforms in print.frag, in CSS pixels
import code from './print.frag?raw'
import { programs, textures } from '../../gl'
import { loadPhoto } from '../../photos'
import { LIGHT, createLight } from './light'

const PARTS = ['silver', 'color', 'order', 'table']
const WARM = 4

export async function createPrint(canvas, signal) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false })
  if (!gl) return null
  const end = () => gl.getExtension('WEBGL_lose_context')?.loseContext()
  const kit = await programs(gl, { print: code, light: LIGHT }, signal)
  if (!kit) { end(); return null }
  const { p: program, at } = kit.print
  const texture = textures(gl)
  const light = createLight(gl, kit.light)
  const frames = new Map()
  let last = Promise.resolve()
  const nextFrame = () => (last = last.then(() => new Promise(requestAnimationFrame)))
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.bindVertexArray(gl.createVertexArray())
  gl.useProgram(program)
  for (const [i, n] of ['uSilver', 'uColored', 'uOrder', 'uTable', 'uWarm'].entries()) gl.uniform1i(at[n], i)
  const warmth = (hand) => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, hand?.wide || 1, hand?.high || 1, 0, gl.RED, gl.UNSIGNED_BYTE, hand?.bytes || new Uint8Array(1))
  const warm = texture(WARM, gl.TEXTURE_2D, warmth)

  // the two gray ones keep one channel; all but the order also keep smaller copies of themselves, for small screens
  function put(unit, image) {
    const gray = unit === 0 || unit === 2
    return texture(unit, gl.TEXTURE_2D, () => {
      gl.texImage2D(gl.TEXTURE_2D, 0, gray ? gl.R8 : gl.RGB8, gray ? gl.RED : gl.RGB, gl.UNSIGNED_BYTE, image)
      if (unit !== 2) gl.generateMipmap(gl.TEXTURE_2D)
    }, { min: unit === 2 ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR })
  }

  return {
    size(w, h, dpr) {
      const [x, y] = [Math.round(w * dpr), Math.round(h * dpr)]
      if (canvas.width !== x) canvas.width = x
      if (canvas.height !== y) canvas.height = y
    },
    load(name, from, then) {
      if (frames.has(name)) return
      const frame = {}
      frames.set(name, frame)
      const all = PARTS.map(async (n, unit) => {
        if (!from[n]) return
        const image = await loadPhoto(from[n])
        await nextFrame()
        if (frames.get(name) === frame) frame[n] = put(unit, image)
      })
      Promise.all(all).then(() => { frame.ready = true; then() }, () => frames.delete(name))
    },
    ready: (name) => Boolean(frames.get(name)?.ready),
    // the screen has been turned: the same names are other pictures now
    forget() {
      for (const frame of frames.values()) for (const n of PARTS) if (frame[n]) gl.deleteTexture(frame[n])
      frames.clear()
    },
    draw(name, dpr, s, hand) {
      const frame = frames.get(name)
      const ready = frame?.ready
      const px = (list) => list.map((v) => v * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.disable(gl.BLEND)
      gl.useProgram(program)
      for (const [i, n] of PARTS.entries()) {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, (ready && (frame[n] || frame.silver)) || warm)
      }
      gl.activeTexture(gl.TEXTURE0 + WARM)
      gl.bindTexture(gl.TEXTURE_2D, warm)
      if (hand) warmth(hand)
      gl.uniform2f(at.uRes, canvas.width, canvas.height)
      gl.uniform4fv(at.uBox, px(s.box))
      gl.uniform4fv(at.uFade, px(s.fade))
      gl.uniform4fv(at.uDark, s.dark)
      gl.uniform1f(at.uDarkness, s.darkness)
      gl.uniform4f(at.uGlobe, ...px(s.globe.slice(0, 3)), s.globe[3])
      gl.uniform1f(at.uThere, s.there)
      gl.uniform1f(at.uOpen, ready ? s.open : 0)
      gl.uniform1f(at.uColor, s.color)
      gl.uniform1f(at.uSoft, s.soft)
      gl.uniform1f(at.uEven, s.even)
      gl.uniform1f(at.uHand, hand ? 1 : 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (ready && s.light?.on > 0) light.draw([canvas.width, canvas.height], dpr, s.light, px(s.box))
    },
    end,
  }
}
