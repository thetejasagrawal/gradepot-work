// Stirring: a small field that remembers how far the color at each point has been pushed, and how
// fast it is still moving. The pointer is the spoon. globe.frag reads it to know where each point's
// color came from, so anything on screen, a gradient or a photograph, moves like wet paint.
import { programs, textures } from '../gl'
import { SPARE } from './units'

const TALL = 150

const STEP = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform vec2 uSize;      // of the field
uniform float uAspect,uDt,uHeal,uDamp,uFar;
uniform vec4 uSpoon;     // where it is, and how fast it moves, in screen heights
uniform float uWide;     // how wide the spoon is
uniform vec4 uWhirl;     // a slow turn round a point: where, how strong, how wide
out vec4 next;
void main(){
  vec2 uv=gl_FragCoord.xy/uSize,x=vec2(uv.x*uAspect,uv.y),cell=1.0/uSize;
  vec2 v=texture(uField,uv).zw;
  vec4 a=texture(uField,uv-v*uDt/vec2(uAspect,1.0));
  // paint is thick: every point drags its neighbours along
  vec2 round=(texture(uField,uv+vec2(cell.x,0)).zw+texture(uField,uv-vec2(cell.x,0)).zw+texture(uField,uv+vec2(0,cell.y)).zw+texture(uField,uv-vec2(0,cell.y)).zw)*0.25;
  vec2 speed=mix(a.zw,round,0.30)*exp(-uDamp*uDt);
  // the spoon pushes paint ahead of it, and the paint comes back round its sides
  vec2 r=(x-uSpoon.xy)/uWide;
  float g=exp(-dot(r,r));
  speed+=(uSpoon.zw*(1.0-dot(r,r))+r*dot(r,uSpoon.zw))*g*min(uDt*9.0,0.5);
  vec2 q=(x-uWhirl.xy)/uWhirl.w;
  speed+=(vec2(-q.y,q.x)*uWhirl.z*exp(-dot(q,q))-speed*0.35*step(1e-4,uWhirl.z))*min(uDt*2.0,0.2);
  // the further it has been pushed the faster it comes back, so it never folds over itself
  vec2 pushed=a.xy+v*uDt;
  pushed*=exp(-(uHeal+7.0*smoothstep(0.5,1.4,length(pushed)/uFar))*uDt);
  next=vec4(pushed,clamp(speed,-3.0,3.0));
}`

export function createStir(gl) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null
  // a moment later than the page: until then nothing moves under the hand
  let kit = null
  programs(gl, { step: STEP }).then((made) => { kit = made?.step })
  const texture = textures(gl)
  let sides = []
  let w = 0
  let h = 0
  let aspect = 1

  function resize(ratio) {
    aspect = ratio
    const wide = Math.max(48, Math.min(340, Math.round(TALL * ratio)))
    if (wide === w) return
    for (const s of sides) { gl.deleteTexture(s.tex); gl.deleteFramebuffer(s.fbo) }
    w = wide
    h = TALL
    sides = [0, 1].map(() => {
      const tex = texture(SPARE, gl.TEXTURE_2D, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null))
      const fbo = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      return { tex, fbo }
    })
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  // Places are in screen heights, y downward, like the page
  function step(dt, s) {
    if (!kit) return
    const { p, at } = kit
    gl.useProgram(p)
    gl.bindFramebuffer(gl.FRAMEBUFFER, sides[1].fbo)
    gl.viewport(0, 0, w, h)
    gl.activeTexture(gl.TEXTURE0 + SPARE)
    gl.bindTexture(gl.TEXTURE_2D, sides[0].tex)
    gl.uniform1i(at.uField, SPARE)
    gl.uniform2f(at.uSize, w, h)
    gl.uniform1f(at.uAspect, aspect)
    gl.uniform1f(at.uDt, dt)
    gl.uniform1f(at.uHeal, s.heal)
    gl.uniform1f(at.uDamp, 1.1)
    gl.uniform1f(at.uFar, s.far)
    gl.uniform4f(at.uSpoon, s.x, s.y, s.vx, s.vy)
    gl.uniform1f(at.uWide, s.wide)
    gl.uniform4f(at.uWhirl, s.cx, s.cy, s.whirl, s.reach)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    sides.reverse()
  }
  return { resize, step, texture: () => sides[0].tex }
}
