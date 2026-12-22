// The .cook page's one drawing in space: 33 x 33 x 33 colors, which is every point of a common .cube file.
// It is two things in turn, and the points never leave the screen between them:
//   the cloud     each color stands where it is in Oklab, and travels to where each step of Sodium Dusk sends it
//   the lattice   each color stands where a table keeps it: in line, with the answer written on it
// Places and colors are read from the tables on the graphics card, so a frame costs the page almost nothing.
//
//   const sky = await createSky(canvas, bytes, { signal })        null without WebGL 2
//   sky.draw({ step, table, turn, tilt, zoom, x, y, size, power }, dt)
//     step 0 to 6: how many steps have been taken      table 0 to 1: cloud to lattice
import { programs, textures } from '../../gl'
import { SIZE } from '../../tables'

const FIRST = 5            // looks.bin: tables 5 to 11 are Sodium Dusk after 0 to 6 steps
const KEPT = 7
const SIDE = 33
export const POINTS = SIDE ** 3

const SHARED = `#version 300 es
precision highp float;precision highp sampler3D;
uniform sampler3D uTables;
uniform vec4 uTurn;            // of the cloud: cos, sin, and of its tilt
uniform vec4 uView;            // half sizes across and down, point size, light
uniform vec3 uMove;            // where the cloud stands, and the shape of the screen
uniform vec2 uNow,uWas;        // step, table
float hash(float n){return fract(sin(n*12.9898)*43758.5453);}
vec3 told(float t,vec3 c){const float N=${SIZE}.0;vec3 p=(c*(N-1.0)+0.5)/vec3(N,N,N*${KEPT}.0);p.z+=t/${KEPT}.0;return texture(uTables,p).rgb;}
vec3 lab(vec3 c){
  c=mix(c/12.92,pow((c+0.055)/1.055,vec3(2.4)),step(0.04045,c));
  vec3 l=pow(max(mat3(0.4122214708,0.2119034982,0.0883024619,0.5363325363,0.6806995451,0.2817188376,0.0514459929,0.1073969566,0.6299787005)*c,0.0),vec3(1.0/3.0));
  return mat3(0.2104542553,1.9779984951,0.0259040371,0.793617785,-2.428592205,0.7827717662,-0.0040720468,0.4505937099,-0.808675766)*l;
}
// across: green to red. down to up: dark to light. toward you: blue to yellow
vec3 stand(vec3 c){vec3 o=lab(c);return vec3(o.y*3.7,(o.x-0.52)*1.86,o.z*3.7);}
float soft(float t){t=clamp(t,0.0,1.0);return t*t*(3.0-2.0*t);}
// where point n is, and its color, at a moment of the story
vec4 place(float n,vec2 at,out vec3 color,out float near){
  const float S=${SIDE}.0;
  vec3 own=vec3(mod(n,S),mod(floor(n/S),S),floor(n/(S*S)))/(S-1.0);
  float h=hash(n);
  float from=min(floor(at.x),${KEPT - 2}.0);
  float m=soft((at.x-from)*1.7-h*0.7);
  vec3 a=told(from,own),b=told(from+1.0,own);
  color=mix(a,b,m);
  vec3 p=mix(stand(a),stand(b),m);
  float t=soft(at.y*1.8-h*0.8);
  p=mix(p,(own-0.5)*1.32,t);
  p.xz=mat2(uTurn.x,-uTurn.y,uTurn.y,uTurn.x)*p.xz;
  p.yz=mat2(uTurn.z,-uTurn.w,uTurn.w,uTurn.z)*p.yz;
  float d=3.4/(3.4-p.z);
  near=d;
  return vec4(p.xy*d*uView.xy+uMove.xy,0,1);
}`
const POINT = `${SHARED}
out vec3 vColor;out float vNear;
void main(){
  float near;gl_Position=place(float(gl_VertexID),uNow,vColor,near);
  vColor=mix(vColor,vec3(1),0.03)+0.015;
  gl_PointSize=uView.z*near*near*mix(0.75+0.5*hash(float(gl_VertexID)+3.1),0.82,uNow.y);
  vNear=clamp(near*near*0.8,0.2,1.3)*uView.w;
}`
const DOT = `#version 300 es
precision highp float;in vec3 vColor;in float vNear;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.0-1.0;float d=dot(q,q);if(d>1.0)discard;
  float a=(min(1.0,1.5*exp(-d*13.0))+0.10*exp(-d*3.0)*(1.0-d))*vNear;o=vec4(vColor*a,a*0.8);}`
// the streak a point leaves while it moves: a line from where it was a moment ago
const STREAK = `${SHARED}
out vec4 vStreak;
void main(){
  float n=float(gl_VertexID>>1),near;vec3 c,d;
  vec4 a=place(n,uNow,c,near),b=place(n,uWas,d,near);
  float far=length((a.xy-b.xy)*vec2(uMove.z,1.0)),head=float(gl_VertexID&1);
  gl_Position=head>0.5?a:b;
  vStreak=vec4(c,1)*head*smoothstep(0.004,0.05,far)*0.30*uView.w*clamp(near*near*0.8,0.2,1.4);
}`
const LINE = `#version 300 es
precision highp float;in vec4 vStreak;out vec4 o;void main(){o=vec4(vStreak.rgb*vStreak.a,vStreak.a*0.3);}`

export async function createSky(canvas, bytes, { signal }) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' })
  if (!gl) return null
  signal.addEventListener('abort', () => gl.getExtension('WEBGL_lose_context')?.loseContext())
  const kit = await programs(gl, { streaks: [STREAK, LINE], points: [POINT, DOT] }, signal)
  if (!kit) return null
  gl.bindVertexArray(gl.createVertexArray())
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  const one = SIZE ** 3 * 3
  textures(gl)(0, gl.TEXTURE_3D, () => gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, SIZE, SIZE, SIZE * KEPT, 0, gl.RGB, gl.UNSIGNED_BYTE, bytes.subarray(FIRST * one, (FIRST + KEPT) * one)))
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let w = 1
  let h = 1
  let dpr = 1
  const fit = new ResizeObserver(([e]) => {
    w = e.contentRect.width || 1
    h = e.contentRect.height || 1
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (w * h)))
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  })
  fit.observe(canvas)
  signal.addEventListener('abort', () => fit.disconnect())

  const now = new Float32Array(2)
  const was = new Float32Array(2)
  let begun = false
  return {
    // s: the story, dt: seconds since the last frame
    draw(s, dt) {
      now.set([s.step, s.table])
      if (!begun) { was.set(now); begun = true }
      const lag = 1 - Math.exp(-dt * 7)
      for (let i = 0; i < 2; i++) was[i] += (now[i] - was[i]) * lag
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      if (s.power < 0.004) return
      const k = Math.min(w, h) * s.zoom
      const moving = Math.abs(now[0] - was[0]) + Math.abs(now[1] - was[1])
      for (const [it, what, n] of [[kit.streaks, gl.LINES, POINTS * 2], [kit.points, gl.POINTS, POINTS]]) {
        if (it === kit.streaks && moving < 0.004) continue
        gl.useProgram(it.p)
        gl.uniform4f(it.at.uTurn, Math.cos(s.turn), Math.sin(s.turn), Math.cos(s.tilt), Math.sin(s.tilt))
        gl.uniform4f(it.at.uView, (k / w) * 2, (k / h) * 2, s.size * dpr, s.power)
        gl.uniform3f(it.at.uMove, s.x, s.y, h / w)
        gl.uniform2fv(it.at.uNow, now)
        gl.uniform2fv(it.at.uWas, was)
        gl.drawArrays(what, 0, n)
      }
    },
  }
}
