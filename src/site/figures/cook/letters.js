// Tens of thousands of letters as points of light, drawn in one go by the graphics card. Each stands somewhere on a
// sheet, in the color a picture has there, and some have a second place, large, where they come forward to be read.
// What the letters say and where they stand is worked out in text.js; what they do is told by file.js.
//
//   const type = await createLetters(canvas, { signal })  null without WebGL 2
//   await type.face(chars, px, soon)                     the letters there are, made one sheet to a frame (later.js)
//   const lot = type.lot(letters)                        letters: { char, x, y, size, seed, to: { x, y, size, group }, ink: [r, g, b] }
//   type.pictures(image, count)                          small pictures one under the other: what colors them
//   type.begin(view)   type.glow(look)   type.draw(lot, look)
import { programs, textures } from '../../gl'

const CELL = 2.1           // a letter's place on the sheet of type, in its own size: itself and room for its light
const FACE = '560 {}px "Host Grotesk", system-ui, sans-serif'
const LOTS = 14            // floats kept for each letter

const SHARED = `#version 300 es
precision highp float;precision highp sampler2DArray;
uniform vec4 uScreen;          // wide, tall, sharpness, seconds
uniform vec4 uPicture;         // where the picture lies: left, top, wide, tall
uniform vec4 uStep;            // which picture, the next, how far, how much of the light is on what the last one shows
uniform vec4 uSide;            // where it is dark for words, on the left: from, to, how dark
uniform vec4 uFoot;            // and low down: from, to, how dark, how far to the right (0: all the way)
uniform vec4 uHand;            // a light held over it: x, y, how wide, how bright
uniform sampler2DArray uPictures;
float soft(float t){t=clamp(t,0.0,1.0);return t*t*(3.0-2.0*t);}
vec3 picture(vec2 at,float blur){
  vec2 uv=(at-uPicture.xy)/uPicture.zw;
  // a step begins at the lamp on the desk and spreads from there
  float t=soft(uStep.z*2.0-distance(uv*vec2(1.6,0.9),vec2(0.51,0.46)));
  vec3 c=mix(textureLod(uPictures,vec3(uv,uStep.x),blur).rgb,textureLod(uPictures,vec3(uv,uStep.y),blur).rgb,t);
  return c*mix(1.0,mix(0.22,1.9,textureLod(uPictures,vec3(uv,7.0),blur).r),uStep.w);
}
float room(vec2 at){
  vec2 s=at/uScreen.xy;
  float low=smoothstep(uFoot.x,uFoot.y,s.y)*(uFoot.w>0.0?1.0-smoothstep(uFoot.w*0.5,uFoot.w,s.x):1.0);
  // and nothing shines behind the bar
  return (1.0-uSide.z*(1.0-smoothstep(uSide.x,uSide.y,s.x)))*(1.0-uFoot.z*low)*smoothstep(26.0,82.0,at.y);
}
float held(vec2 at){vec2 d=(at-uHand.xy)/uHand.z;return uHand.w*exp(-dot(d,d));}`
const LETTER = `${SHARED}
layout(location=0) in vec4 aAt;      // x, y, size, a number of its own
layout(location=1) in vec4 aTo;      // the same, forward, and its group (below 0: it has none)
layout(location=2) in vec3 aCell;    // where on the sheet of type, and how wide the letter is
layout(location=3) in vec3 aInk;
uniform vec4 uCome;                  // how far in, from where (x, y), how bright
uniform vec4 uMove;                  // pushed across, down, how close, how much of its own ink it wears at home
uniform vec4 uOut;                   // how far each group has come forward
uniform vec2 uSheet;                 // the sheet of type, in letters
out vec2 vUv;out vec3 vColor;out float vHalo;
void main(){
  float out_=aTo.w<0.0?0.0:uOut[int(aTo.w)],seed=aAt.w;
  float t=soft(out_*1.7-seed*0.7);
  vec2 middle=uScreen.xy*0.5;
  float close=pow(uMove.z,1.0+(seed-0.5)*0.7);
  vec2 home=(aAt.xy+uMove.xy-middle)*close+middle;
  float size=aAt.z*close;
  vec2 at=mix(home,aTo.xy,t);
  at.y-=sin(3.14159*t)*uScreen.y*0.05*(seed-0.2);
  size*=pow(max(aTo.z,1.0)/max(size,0.1),t);
  // letters light up outward from one place
  float come=soft(uCome.x*2.0-0.55*distance(home/uScreen.y,uCome.yz/uScreen.y)-0.35*seed);
  vec3 ink=picture(at,0.0);
  ink=ink*1.45+vec3(0.030,0.032,0.046);
  ink+=held(at)*(0.35+ink);
  ink*=1.0+0.10*sin(uScreen.w*(0.8+seed)+seed*40.0);
  ink=mix(ink,aInk,max(t,uMove.w));
  ink*=mix(come*uCome.w*room(at),1.0,t);
  vColor=ink;
  float real=size*uScreen.z;
  float pad=mix(0.03,0.5,smoothstep(18.0,46.0,real));
  vHalo=smoothstep(18.0,60.0,real);
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  vec2 q=vec2(mix(-pad,aCell.z+pad,corner.x),mix(-0.55-pad,0.55+pad,corner.y));
  vUv=(aCell.xy*${CELL}+vec2(0.52,${CELL / 2})+q)/uSheet;
  vec2 p=(at+q*size)/uScreen.xy*2.0-1.0;
  gl_Position=max(max(ink.r,ink.g),ink.b)<0.004?vec4(2,2,2,1):vec4(p.x,-p.y,0,1);
}`
const LIT = `#version 300 es
precision highp float;in vec2 vUv;in vec3 vColor;in float vHalo;
uniform sampler2D uType,uGlow;out vec4 o;
void main(){
  float a=texture(uType,vUv).r,h=texture(uGlow,vUv).r;
  float most=max(vColor.r,max(vColor.g,vColor.b));
  vec3 c=mix(vColor,vec3(most),0.30*vHalo*a)*a+vColor*h*sqrt(h)*vHalo*0.72;
  o=vec4(c,clamp(max(a,h*0.2*vHalo),0.0,1.0)*most);
}`
// the picture itself, out of focus: what lights the letters from behind
const BEHIND = `${SHARED}
out vec2 vAt;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);vAt=c*uScreen.xy;gl_Position=vec4(c.x*2.0-1.0,1.0-c.y*2.0,0,1);}`
const BLUR = `${SHARED}
in vec2 vAt;uniform float uPower;out vec4 o;
void main(){vec3 c=picture(vAt,1.6);
  c*=uPower*room(vAt);
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;o=vec4(max(c,0.0),1.0);}`

export async function createLetters(canvas, { signal, calm = false }) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' })
  if (!gl) return null
  signal.addEventListener('abort', () => gl.getExtension('WEBGL_lose_context')?.loseContext())
  const kit = await programs(gl, { letter: [LETTER, LIT], behind: [BEHIND, BLUR] }, signal)
  if (!kit) return null
  const { letter, behind } = kit
  const none = gl.createVertexArray()
  gl.enable(gl.BLEND)

  // each is read small as well as large, so it is kept at every size
  const texture = (unit, kind, put) => textures(gl)(unit, kind, () => { put(); gl.generateMipmap(kind) }, { min: gl.LINEAR_MIPMAP_LINEAR })
  let ready = false
  let sheet = [1, 1]
  let cells = null
  // The sheet of type: every letter there is, once sharp and once as nothing but its glow
  async function face(chars, px, soon) {
    const across = Math.ceil(Math.sqrt(chars.length))
    const down = Math.ceil(chars.length / across)
    cells = new Map()
    sheet = [across * CELL, down * CELL]
    for (const [unit, size, glow] of [[1, px, 0], [2, px / 2, 1]]) {
      await soon()
      const c = document.createElement('canvas')
      c.width = Math.ceil(across * CELL * size)
      c.height = Math.ceil(down * CELL * size)
      const x = c.getContext('2d', { willReadFrequently: true })
      x.fillRect(0, 0, c.width, c.height)              // on black: what is see-through would come out white on the card
      x.font = FACE.replace('{}', size)
      x.textBaseline = 'middle'
      x.fillStyle = '#fff'
      // the letter itself is drawn off the sheet, so that only its shadow falls on it
      if (glow) { x.shadowColor = '#fff'; x.shadowBlur = size * 0.5; x.shadowOffsetX = 1e4 }
      chars.forEach((char, i) => {
        const [cx, cy] = [i % across, Math.floor(i / across)]
        cells.set(char, [cx, cy, x.measureText(char).width / size])
        x.fillText(char, (cx * CELL + 0.52) * size - glow * 1e4, (cy + 0.5) * CELL * size)
      })
      texture(unit, gl.TEXTURE_2D, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c))
    }
  }

  const view = { w: 1, h: 1, dpr: 1 }
  const fit = new ResizeObserver(([e]) => {
    view.w = e.contentRect.width || 1
    view.h = e.contentRect.height || 1
    view.dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(7e6 / (view.w * view.h)))
    canvas.width = Math.round(view.w * view.dpr)
    canvas.height = Math.round(view.h * view.dpr)
  })
  fit.observe(canvas)
  signal.addEventListener('abort', () => fit.disconnect())

  const tell = (it, look) => {
    gl.useProgram(it.p)
    gl.uniform4f(it.at.uScreen, view.w, view.h, view.dpr, calm ? 0 : look.time)
    gl.uniform4fv(it.at.uPicture, look.picture)
    gl.uniform4f(it.at.uStep, Math.min(6, Math.floor(look.step)), Math.min(6, Math.floor(look.step) + 1), look.step % 1, look.face)
    gl.uniform4f(it.at.uSide, ...look.side, 0)
    gl.uniform4fv(it.at.uFoot, look.foot)
    gl.uniform4fv(it.at.uHand, look.hand)
    gl.uniform1i(it.at.uPictures, 0)
  }
  return {
    face,
    wide: (char) => cells.get(char)?.[2] ?? 0.5,
    // letters that stay as they are, kept on the card
    lot(list) {
      const data = new Float32Array(list.length * LOTS)
      list.forEach((l, i) => data.set([l.x, l.y, l.size, l.seed, l.to?.x ?? 0, l.to?.y ?? 0, l.to?.size ?? 0, l.to?.group ?? -1, ...cells.get(l.char), ...l.ink], i * LOTS))
      const all = gl.createVertexArray()
      const buffer = gl.createBuffer()
      gl.bindVertexArray(all)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
      for (const [i, size, from] of [[0, 4, 0], [1, 4, 4], [2, 3, 8], [3, 3, 11]]) {
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i, size, gl.FLOAT, false, LOTS * 4, from * 4)
        gl.vertexAttribDivisor(i, 1)
      }
      gl.bindVertexArray(null)
      return { all, count: list.length, end() { gl.deleteBuffer(buffer); gl.deleteVertexArray(all) } }
    },
    pictures(image, count) {
      const { width, height } = image
      const c = document.createElement('canvas')
      c.width = width
      c.height = height
      const x = c.getContext('2d', { willReadFrequently: true })
      x.drawImage(image, 0, 0)
      texture(0, gl.TEXTURE_2D_ARRAY, () => gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, width, height / count, count, 0, gl.RGBA, gl.UNSIGNED_BYTE, x.getImageData(0, 0, width, height).data))
      ready = true
    },
    begin() {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
    },
    glow(look, power) {
      if (!ready || power < 0.004) return
      tell(behind, look)
      gl.uniform1f(behind.at.uPower, power)
      gl.bindVertexArray(none)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    },
    // look: { ..., come: [how far, x, y, bright], move: [x, y, close, own ink], out: [four groups] }
    draw(lot, look) {
      if (!ready || look.come[3] < 0.004) return
      tell(letter, look)
      gl.uniform4fv(letter.at.uCome, look.come)
      gl.uniform4fv(letter.at.uMove, look.move)
      gl.uniform4fv(letter.at.uOut, look.out)
      gl.uniform2fv(letter.at.uSheet, sheet)
      gl.uniform1i(letter.at.uType, 1)
      gl.uniform1i(letter.at.uGlow, 2)
      gl.bindVertexArray(lot.all)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lot.count)
      gl.bindVertexArray(null)
    },
  }
}
