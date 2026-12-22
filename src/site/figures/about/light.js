// The light of a print, as a drawing. The print comes apart into its points, and each one goes up to where its own
// lightness is: left to right as in the picture, black at the bottom, white at the top. Then color climbs into it from
// below, and every point moves to the lightness it has in color. All of it is read from the two prints.
//
//   const light = createLight(gl, kit.light)      its program, made from LIGHT by programs() in gl.js
//   light.draw([w, h], dpr, { on, rise, climb, place: [left, top, width, height], fine }, box)
//     on 0 to 1: the points are there     rise 0 to 1: from the picture to the drawing     climb 0 to 1: color
const VERTEX = `#version 300 es
precision highp float;
uniform vec2 uRes;uniform vec4 uBox;uniform vec4 uPlace;uniform vec4 uHow;uniform ivec2 uMany;uniform vec2 uSize;
uniform sampler2D uSilver,uColored;
out vec3 vColor;
void main(){
  vec2 cell=vec2(gl_VertexID%uMany.x,gl_VertexID/uMany.x),at=(cell+0.5)/vec2(uMany);
  float chance=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
  float lod=log2(float(textureSize(uSilver,0).x)/float(uMany.x));
  float gray=textureLod(uSilver,at,max(lod-0.5,0.0)).r;
  vec3 color=textureLod(uColored,at,max(lod-0.5,0.0)).rgb;
  float tone=dot(color,vec3(0.2126,0.7152,0.0722));
  // color has come as far as this point once it has climbed to where the point is
  float has=smoothstep(-0.10,0.02,uHow.z*1.14-gray-0.02);
  float high=mix(gray,tone,has);
  float t=smoothstep(0.0,1.0,clamp(uHow.y*1.7-chance*0.35-(1.0-gray)*0.35,0.0,1.0));
  if(uHow.w>0.0)chance=0.5;
  vec2 from=uBox.xy+at*uBox.zw,to=uPlace.xy+vec2(at.x+(chance-0.5)/float(uMany.x),1.0-high)*uPlace.zw;
  // it lifts off softly, and leans a little on the way
  vec2 p=mix(from,to,t)+vec2(sin(chance*6.283),cos(chance*6.283))*sin(t*3.14159)*uPlace.w*0.035;
  gl_Position=vec4(p.x/uRes.x*2.0-1.0,1.0-p.y/uRes.y*2.0,0,1);
  gl_PointSize=uSize.x;
  // a point is its own color, made stronger and never so dark that it cannot be seen
  vec3 c=max(mix(vec3(gray),vec3(tone)+(color-tone)*2.4,has),0.0);
  vColor=(c*0.85+0.15*c/max(max(c.r,max(c.g,c.b)),0.06))*uSize.y*uHow.x*smoothstep(0.0,0.35,t);
}`
const FRAGMENT = `#version 300 es
precision mediump float;in vec3 vColor;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.0-1.0;float d=max(1.0-dot(q,q),0.0);o=vec4(vColor*d*d,0.0);}`

export const LIGHT = [VERTEX, FRAGMENT]

export function createLight(gl, { p: program, at }) {
  gl.useProgram(program)
  gl.uniform1i(at.uSilver, 0)
  gl.uniform1i(at.uColored, 1)
  return {
    draw(size, dpr, { on, rise, climb, place, many }, box) {
      gl.useProgram(program)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.uniform2f(at.uRes, ...size)
      gl.uniform4fv(at.uBox, box)
      gl.uniform4fv(at.uPlace, place.map((v) => v * dpr))
      // the points, and then a few of them again, large and faint, as the glow round where many lie close
      for (const [i, [share, wide, power]] of [[1, 2.6, 0.62], [0.2, 44, 0.02]].entries()) {
        const [x, y] = many.map((n) => Math.round(n * share))
        gl.uniform4f(at.uHow, on, rise, climb, i)
        gl.uniform2i(at.uMany, x, y)
        gl.uniform2f(at.uSize, wide * dpr, power)
        gl.drawArrays(gl.POINTS, 0, x * y)
      }
    },
  }
}
