// The kitchen on the graphics card: its programs, and how one picture of the table is drawn. It is made in pieces, a
// little in each frame, so that a page on its way here never stands still for it.
import SCENE from './kitchen.frag?raw'
import { programs } from '../../gl'
import { BLUR, NOISE, blank, noise, spreading } from './gl'
import { GROUPS, PICTURES } from './pictures'
import { SPECKS, createSpecks } from './powder'
import { INKS } from './pan'
import { clamp, ease } from '../shared/fig'

const TILE = 6, SPREAD = 7                  // where the noise and the blurred copy are kept, after the pictures
const ON_POWDER = [0.9, 0.7, 0.6, 0.12, 0.05]      // how much each group of lamps lights powder in the air

// Null if there is no WebGL here, or if the page has been left meanwhile
export async function createPainter(canvas, { table, most, screen, signal }) {
  let dpr = 1, tall = 1, drawn = 0
  const fit = ([w, h]) => {
    tall = h
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / (w * h)))
    const wide = Math.round(w * dpr), high = Math.round(h * dpr)
    if (canvas.width !== wide) canvas.width = wide
    if (canvas.height !== high) canvas.height = high
  }
  await new Promise(requestAnimationFrame)
  if (signal.aborted) return null
  fit(screen)               // before it has a context: later, the page would have to wait for the card to do it
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) return null
  signal.addEventListener('abort', () => gl.getExtension('WEBGL_lose_context')?.loseContext())
  const kit = await programs(gl, { scene: SCENE, blur: BLUR, noise: NOISE, specks: SPECKS }, signal)
  if (!kit) return null
  const { p, at } = kit.scene
  PICTURES.forEach((n, i) => blank(gl, i))
  noise(gl, kit.noise, TILE)
  const spread = spreading(gl, kit.blur, SPREAD)
  const specks = createSpecks(gl, kit.specks)

  const inks = new Float32Array(INKS * 4), places = new Float32Array(INKS * 4)
  function settings(s, v) {
    const { now, risen, pan, bowls, hand } = s
    const k = 2 ** now.ev
    const lights = GROUPS.flatMap((n) => now[n].map((x) => x * k * ease(risen[n])))
    PICTURES.forEach((n, i) => gl.uniform1i(at[`u${n[0].toUpperCase()}${n.slice(1)}`], i))
    gl.uniform1i(at.uNoise, TILE)
    gl.uniform1i(at.uSpread, SPREAD)
    gl.uniform3fv(at.uLight, lights)
    pan.inks.forEach((q, i) => { places.set([q.x, q.y, q.r, q.turn], i * 4); inks.set([...q.ink, Math.min(1, q.age / 16)], i * 4) })
    gl.uniform4fv(at.uInk, inks)
    gl.uniform4fv(at.uOps, places)
    gl.uniform1i(at.uCount, pan.inks.length)
    gl.uniform3fv(at.uGround, pan.ground)
    gl.uniform3fv(at.uMean, pan.mean())
    gl.uniform4f(at.uPan_, ...table.pan.at, table.pan.r, now.glow * k * ease(risen.pan))
    gl.uniform4f(at.uMotion, s.clock % 1000, s.steam * now.haze, pan.turned, s.grain)
    gl.uniform2f(at.uAim, s.aimed.x, s.aimed.y)
    gl.uniform2f(at.uLook, now.sat, now.veil)
    gl.uniform2f(at.uShade, ...s.shade)
    gl.uniform4f(at.uTouch, ...bowls[hand.last].at, bowls[hand.last].r, hand.touch)
    gl.uniform4f(at.uView, v.cx, v.cy, v.spanX, v.spanY)
    gl.uniform1f(at.uTall, v.tall ? 1 : 0)
    return lights
  }
  const paint = (mode, width, height) => {
    gl.viewport(0, 0, width, height)
    gl.uniform1f(at.uMode, mode)
    gl.uniform2f(at.uRes, width, height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  return {
    gl,
    size(now) {
      fit(now)
      spread.size(canvas.width, canvas.height)
      drawn = 0
    },
    // s: everything the kitchen keeps count of (kitchen.js)
    draw(s) {
      const { camera, bowls, falling } = s
      const v = camera.view()
      gl.useProgram(p)
      const lights = settings(s, v)
      // light spreading in the film: every third frame is enough, it is a blur and changes slowly
      if (drawn++ % 3 === 0) spread.make((width, height) => paint(1, width, height))
      spread.use()
      gl.useProgram(p)
      paint(0, canvas.width, canvas.height)
      specks(falling, {
        from: (f) => camera.place(bowls[f.bowl].at, bowls[f.bowl].r, v),
        to: (f) => camera.place(camera.inPan(f.at), table.pan.r * 0.27, v),
        light: [0, 1, 2].map((j) => ON_POWDER.reduce((sum, much, i) => sum + much * lights[i * 3 + j], 0)),
        size: dpr * clamp(tall / 900, 0.8, 1.6),
        drop: [v.tall ? -0.02 : 0.016, 0.03],
      })
    },
  }
}
