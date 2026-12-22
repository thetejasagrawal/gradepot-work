// Two things the kitchen makes on the graphics card for itself: a tile of noise, and a small blurred copy of the scene.
import { textures } from '../../gl'

export const BLUR = `#version 300 es
precision highp float;uniform sampler2D uA;uniform vec2 uStep;out vec4 o;
void main(){vec2 p=gl_FragCoord.xy/vec2(textureSize(uA,0));o=texture(uA,p)*0.227;
  o+=(texture(uA,p+uStep*1.385)+texture(uA,p-uStep*1.385))*0.316;
  o+=(texture(uA,p+uStep*3.231)+texture(uA,p-uStep*3.231))*0.0703;}`

// One tile, 256 a side, that repeats: smooth noise in red and green (steam, ragged edges), film grain in blue
const N = 256
export const NOISE = `#version 300 es
precision highp float;precision highp int;out vec4 o;
float chance(ivec2 p,int seed){
  uint h=uint(p.x)*0x8da6b343u^uint(p.y)*0xd8163841u^uint(seed)*0xcb1ab31fu;
  h^=h>>16;h*=0x7feb352du;h^=h>>15;h*=0x846ca68bu;h^=h>>16;return float(h>>8)/16777215.0;
}
float wave(vec2 p,int cells,int seed){
  vec2 q=p*float(cells),f=fract(q);ivec2 a=ivec2(q),b=(a+1)%cells;f=f*f*(3.0-2.0*f);
  return mix(mix(chance(a,seed),chance(ivec2(b.x,a.y),seed),f.x),mix(chance(ivec2(a.x,b.y),seed),chance(b,seed),f.x),f.y);
}
float layers(vec2 p,ivec4 n,int s){return 0.5*wave(p,n.x,s)+0.27*wave(p,n.y,s+1)+0.15*wave(p,n.z,s+2)+0.08*wave(p,n.w,s+3);}
float speck(ivec2 p){p=(p+${N})%${N};return (chance(p,90)+chance(p,91)+chance(p,92)-1.5)/1.5;}
void main(){
  ivec2 i=ivec2(gl_FragCoord.xy);vec2 p=vec2(i)/${N}.0;
  // a grain is a little larger than a pixel, and not square
  float grain=speck(i)*0.62+(speck(i+ivec2(1,0))+speck(i-ivec2(1,0))+speck(i+ivec2(0,1))+speck(i-ivec2(0,1)))*0.2;
  o=vec4(layers(p,ivec4(4,9,19,41),1),layers(p,ivec4(5,11,23,47),11),0.5+0.549*grain,1);
}`
export function noise(gl, { p }, unit) {
  const tile = textures(gl)(unit, gl.TEXTURE_2D, () => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, N, N), { wrap: gl.REPEAT })
  const onto = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, onto)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tile, 0)
  gl.viewport(0, 0, N, N)
  gl.useProgram(p)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.deleteFramebuffer(onto)
  gl.deleteProgram(p)
}

const BLACK = new Uint8Array([0, 0, 0, 255])
export const blank = (gl, unit) => textures(gl)(unit, gl.TEXTURE_2D, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, BLACK))

// Light that spreads in the film: a sixth of the scene's size, blurred. make(draw) draws the scene into it and blurs it
export function spreading(gl, { p, at }, unit) {
  const both = [0, 1].map(() => ({ t: blank(gl, unit), f: gl.createFramebuffer() }))
  let w = 1, h = 1
  const onto = (from, to) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, from.t)
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null)
  }
  return {
    size(width, height) {
      w = Math.max(2, Math.round(width / 6))
      h = Math.max(2, Math.round(height / 6))
      for (const s of both) {
        onto(s, s)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.t, 0)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    },
    make(draw) {
      const [a, b] = both
      onto(b, a)
      draw(w, h)
      gl.useProgram(p)
      gl.uniform1i(at.uA, unit)
      for (const wide of [1, 2.6]) for (const [from, to, x, y] of [[a, b, 1, 0], [b, a, 0, 1]]) {
        onto(from, to)
        gl.uniform2f(at.uStep, (x * wide) / w, (y * wide) / h)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
    },
    use: () => onto(both[0], null),
  }
}
