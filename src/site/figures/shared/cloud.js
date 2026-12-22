// A cloud of colored points of light in space: the colors of a picture, of a look, of every film.
// Points can move from one place (and color) to another. Its own small WebGL canvas.
//
//   const cloud = createCloud(canvas, { from, to, color, colorTo, signal })   Float32Arrays, 3 numbers a point
//   cloud.draw({ turn, tilt, morph, size, power, zoom, x, y })                morph 0: from, 1: to
//   cloud.place(x, y, z, options)  -> [px, py, depth]                         where a point lands, for labels
import { programs } from '../../gl'

const VERTEX = `#version 300 es
layout(location=0) in vec3 aFrom;layout(location=1) in vec3 aTo;layout(location=2) in vec3 aColor;layout(location=3) in vec3 aColorTo;layout(location=4) in float aSize;
uniform vec4 uTurn;uniform vec4 uView;uniform vec4 uMorph;uniform vec2 uMove;out vec3 vColor;out float vNear;
void main(){
  float n=fract(sin(float(gl_VertexID)*12.9898)*43758.5453);
  float m=smoothstep(0.0,1.0,clamp(uMorph.x*(1.0+uMorph.y)-n*uMorph.y,0.0,1.0));
  vec3 p=mix(aFrom,aTo,m);
  p.xz=mat2(uTurn.x,-uTurn.y,uTurn.y,uTurn.x)*p.xz;p.yz=mat2(uTurn.z,-uTurn.w,uTurn.w,uTurn.z)*p.yz;
  float d=3.2/(3.2-p.z);
  gl_Position=vec4(p.xy*d*uView.xy+uMove,0,1);
  gl_PointSize=uView.z*d*aSize;vNear=clamp(d*0.75,0.25,1.4);
  vColor=mix(aColor,aColorTo,m);
}`
const FRAGMENT = `#version 300 es
precision highp float;in vec3 vColor;in float vNear;uniform float uPower;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.0-1.0;float d=dot(q,q);if(d>1.0)discard;
  float a=(exp(-d*14.0)+0.16*exp(-d*3.2)*(1.0-d))*vNear*uPower;o=vec4(vColor*a,a*0.4);}`

export function createCloud(canvas, { from, to = from, color, colorTo = color, sizes = null, signal }) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  // drawn from the moment the card is ready; what was asked for before that is drawn then
  let at = null
  let asked = null
  programs(gl, { dots: [VERTEX, FRAGMENT] }, signal).then((kit) => {
    if (!kit) return
    gl.useProgram(kit.dots.p)
    at = kit.dots.at
    if (asked) draw(asked)
  })
  const count = from.length / 3
  const buffers = []
  const put = (i, data, n) => {
    buffers[i] ||= gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i])
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0)
  }
  put(0, from, 3); put(1, to, 3); put(2, color, 3); put(3, colorTo, 3); put(4, sizes || new Float32Array(count).fill(1), 1)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  let w = 1
  let h = 1
  let dpr = 1
  const size = new ResizeObserver(([e]) => {
    dpr = Math.min(devicePixelRatio || 1, 2)
    w = e.contentRect.width || 1
    h = e.contentRect.height || 1
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  })
  size.observe(canvas)
  signal?.addEventListener('abort', () => { size.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext() })
  const view = (o) => { const k = Math.min(w, h) * (o.zoom ?? 0.8); return [k / w, k / h] }
  function draw(o = {}) {
    asked = o
    if (!at) return
    const { turn = 0, tilt = 0.35, morph = 0, spread = 0.6, size: big = 14, power = 1, x = 0, y = 0, zoom } = o
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const [kx, ky] = view({ zoom })
    gl.uniform4f(at.uTurn, Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt))
    gl.uniform4f(at.uView, kx * 2, ky * 2, big * dpr, 0)
    gl.uniform4f(at.uMorph, morph, spread, 0, 0)
    gl.uniform2f(at.uMove, x, y)
    gl.uniform1f(at.uPower, power)
    gl.drawArrays(gl.POINTS, 0, count)
  }
  return {
    count,
    set(name, data) { put({ from: 0, to: 1, color: 2, colorTo: 3, sizes: 4 }[name], data, name === 'sizes' ? 1 : 3) },
    draw,
    place(px, py, pz, { turn = 0, tilt = 0.35, x = 0, y = 0, zoom } = {}) {
      const [c, s, ct, st] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)]
      const X = c * px + s * pz
      let Z = -s * px + c * pz
      const Y = ct * py + st * Z
      Z = -st * py + ct * Z
      const d = 3.2 / (3.2 - Z)
      const [kx, ky] = view({ zoom })
      return [((X * d * kx * 2 + x) * 0.5 + 0.5) * w, (0.5 - (Y * d * ky * 2 + y) * 0.5) * h, Z]
    },
  }
}
