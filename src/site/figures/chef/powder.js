// Pinches of powder on their way from a bowl to the pan: a few hundred specks each, with a few soft puffs among
// them and a faint shadow on the table.
import { clamp } from '../shared/fig'

const GRAINS = 520
const LANDS = 0.62, GONE = 1.6              // seconds
const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;
uniform vec4 uFrom,uTo;uniform float uT,uSize,uShadow;uniform vec2 uDrop;out float vA,vSoft;
void main(){
  float t=clamp((uT-aA.x*0.62)/(0.55+0.30*aA.y),0.0,1.0),go=t*t*(3.0-2.0*t);
  float a=aB.x*6.2832,b=aB.z*6.2832,up=4.0*t*(1.0-t);
  vec2 from=uFrom.xy+vec2(cos(a),sin(a))*uFrom.zw*sqrt(aB.y)*0.42;
  vec2 to=uTo.xy+vec2(cos(b),sin(b))*uTo.zw*pow(aB.w,0.7),d=uTo.xy-uFrom.xy;
  vec2 p=mix(from,to,go)+vec2(-d.y,d.x)*(aA.z-0.5)*0.16*up+vec2(0.0,-0.035)*up+uShadow*uDrop*(0.25+up);
  bool puff=aA.w>0.93;
  gl_Position=vec4(p.x*2.0-1.0,1.0-p.y*2.0,0,1);
  gl_PointSize=uSize*(puff?7.0:0.8+1.7*aA.w*aA.w)*(1.0+0.55*up);
  vA=(t<=0.0||t>=1.0)?0.0:smoothstep(0.0,0.06,t)*(1.0-smoothstep(0.9,1.0,t))*(puff?0.10:0.95);
  vSoft=puff?1.0:0.0;
}`
const FRAGMENT = `#version 300 es
precision highp float;in float vA,vSoft;uniform vec3 uInk;uniform float uShadow;out vec4 o;
void main(){
  vec2 q=gl_PointCoord*2.0-1.0;float d=dot(q,q);if(d>1.0||vA<=0.0)discard;
  float a=vA*mix(smoothstep(1.0,0.5,d),exp(-d*3.0)*(1.0-d),vSoft);
  o=uShadow>0.5?vec4(0,0,0,a*0.35):vec4(uInk*a,a);
}`

export const SPECKS = [VERTEX, FRAGMENT]

// Which pinches are in the air. land(pinch) as each comes down
export function createPowder(land) {
  const falling = []
  return {
    falling,
    // a pinch sets out, `wait` seconds from now
    fall(pinch, wait) { falling.push({ ...pinch, t: -wait, landed: false }) },
    // false once nothing is in the air
    advance(dt) {
      for (const f of falling) {
        f.t += dt
        if (!f.landed && f.t > LANDS) { f.landed = true; land(f) }
      }
      while (falling.length && falling[0].t > GONE) falling.shift()
      return falling.length > 0
    },
  }
}

// Draws them. from(pinch) and to(pinch): where it leaves and lands, [x, y, wide, high] in shares of the screen
export function createSpecks(gl, { p, at }) {
  const specks = gl.createVertexArray()
  gl.bindVertexArray(specks)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(GRAINS * 8).map(() => Math.random()), gl.STATIC_DRAW)
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16)
  }
  gl.bindVertexArray(null)

  return (falling, { from, to, light, size, drop }) => {
    if (!falling.length) return
    gl.useProgram(p)
    gl.bindVertexArray(specks)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform1f(at.uSize, size)
    gl.uniform2f(at.uDrop, ...drop)
    for (const f of falling) {
      gl.uniform4f(at.uFrom, ...from(f))
      gl.uniform4f(at.uTo, ...to(f))
      gl.uniform1f(at.uT, f.t)
      gl.uniform3fv(at.uInk, f.ink.map((v, j) => {
        const lit = v * (0.10 + light[j] * 1.5)
        return clamp((lit / (lit + 0.45)) * 1.45) ** (1 / 2.2)
      }))
      for (const shadow of [1, 0]) {
        gl.uniform1f(at.uShadow, shadow)
        gl.drawArrays(gl.POINTS, 0, GRAINS)
      }
    }
    gl.bindVertexArray(null)
    gl.disable(gl.BLEND)
  }
}
