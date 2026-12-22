// The bench's drawing: runs a recipe's shader (grade.js) on a shot, and shows the picture with the light it throws
// round itself and, under it, the same picture as light. Nothing is drawn while nothing changes.
import { recipeCode } from './grade'
import { programs, textures } from '../../gl'

const QUAD = `#version 300 es
uniform vec4 uRect;out vec2 vUv;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);vUv=p;gl_Position=vec4(uRect.xy+p*uRect.zw,0,1);}`
const BLUR = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uStep;uniform float uSigma;
void main(){vec4 s=texture(uTex,vUv);float w=1.0;int n=int(ceil(uSigma*2.5));for(int i=1;i<=n;i++){float g=exp(-0.5*float(i*i)/(uSigma*uSigma));vec2 d=uStep*float(i);s+=g*(texture(uTex,vUv+d)+texture(uTex,vUv-d));w+=2.0*g;}o=s/w;}`
const EASE = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uTex,uOld;uniform float uMix;void main(){o=mix(texture(uOld,vUv),texture(uTex,vUv),uMix);}`
// The picture on the page, with soft corners, over the light it throws round itself
const SHOW = `#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uNew,uOld,uLight;uniform vec2 uFull;uniform vec4 uBox;uniform float uMix,uCome,uRound,uGlow,uWave;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  vec2 p=vUv*uFull,h=uBox.zw*0.5,c=p-uBox.xy-h,q=abs(c)-h+uRound;float d=length(max(q,0.0))+min(max(q.x,q.y),0.0)-uRound;
  vec2 uv=(p-uBox.xy)/uBox.zw,e=min(vUv,1.0-vUv)*uFull/(uBox.w*0.3);
  float in1=clamp(0.5-d,0.0,1.0),far=max(d,0.0)/uBox.w;
  // the farther from the picture, the more of it a point is lit by: so no streaks
  vec2 near=clamp(0.5+(uv-0.5)/(1.0+far*2.4),0.06,0.94);
  vec3 g=vec3(0);for(int i=0;i<9;i++){float a=float(i)*0.7854+0.3;vec2 k=i<8?vec2(cos(a),sin(a)*1.5)*(0.05+far*0.5):vec2(0);g+=texture(uLight,clamp(near+k,0.03,0.97)).rgb;}
  g=pow(g/9.0,vec3(1.4))*(0.66*exp(-far*8.0)+0.26*exp(-far*3.0))*uGlow*uCome*smoothstep(0.0,1.0,e.x)*smoothstep(0.0,1.0,e.y);
  if(uWave>0.0)g*=1.0-0.72*smoothstep(0.0,0.12,uv.y-1.0)*smoothstep(-0.08,0.05,uv.x)*smoothstep(1.08,0.95,uv.x);
  g+=(hash(gl_FragCoord.xy)-0.5)/255.0*step(0.002,g.r+g.g+g.b);
  vec3 pic=mix(texture(uOld,uv).rgb,texture(uNew,uv).rgb,uMix);
  o=vec4(clamp(mix(max(g,0.0),pic*uCome,in1),0.0,1.0),0);
  o.a=max(in1*uCome,max(o.r,max(o.g,o.b)));          // as solid as it is bright: Safari drops light that has no body
}`
// The same picture as light: every point stands straight under its place in the picture, as high as it is bright
const WAVE = `#version 300 es
precision highp float;uniform sampler2D uTex;uniform vec4 uRect;uniform vec3 uDot;out vec3 vC;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){ivec2 s=textureSize(uTex,0),at=ivec2(gl_VertexID%s.x,gl_VertexID/s.x);vec3 c=texelFetch(uTex,at,0).rgb;
  float y=dot(c,vec3(0.2126,0.7152,0.0722)),x=(float(at.x)+hash(vec2(at)))/float(s.x);y+=(hash(vec2(at)+9.0)-0.5)/200.0;
  gl_Position=vec4(uRect.xy+vec2(x,y)*uRect.zw,0,1);gl_PointSize=uDot.x;float l=max(max(c.r,c.g),max(c.b,0.02));vC=(mix(vec3(l),c,1.45)*0.95+0.03)*(0.55+0.45*l)*uDot.y;}`
const DOTS = `#version 300 es
precision highp float;in vec3 vC;out vec4 o;void main(){vec2 q=gl_PointCoord*2.0-1.0;float d=dot(q,q);o=vec4(vC*max(0.0,1.0-d),0);o.a=max(o.r,max(o.g,o.b));}`

// ---- The bench, or null without WebGL 2. box(): where the picture and its light stand on the canvas, in page pixels from its top left
export async function createKitchen(canvas, { signal } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' })
  if (!gl) return null
  signal?.addEventListener('abort', () => gl.getExtension('WEBGL_lose_context')?.loseContext())
  const kit = await programs(gl, { blur: [QUAD, BLUR], ease: [QUAD, EASE], show: [QUAD, SHOW], wave: [WAVE, DOTS] }, signal)
  if (!kit) return null
  const { blur, ease, show, wave } = kit
  const deep = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
  gl.getExtension('OES_texture_float_linear')
  gl.bindVertexArray(gl.createVertexArray())
  gl.disable(gl.DITHER)
  const texture = (put) => textures(gl)(0, gl.TEXTURE_2D, put)
  const sheet = (w, h, fine = false) => {
    const t = texture(() => (fine && deep
      ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
      : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)))
    const f = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
    return { t, f, w, h, free() { gl.deleteTexture(t); gl.deleteFramebuffer(f) } }
  }
  const from = (bitmap) => {
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    return texture(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap))
  }
  const none = texture(() => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)))
  const HALF = [400, 225]
  const bright = sheet(...HALF, true)
  const side = sheet(...HALF, true)
  const tight = sheet(...HALF, true)
  const wide = sheet(...HALF, true)
  const SMALL = [384, 216]
  const small = sheet(...SMALL)
  let old = sheet(...SMALL, true)
  let eased = sheet(...SMALL, true)
  const LIGHT = [64, 36]
  const light = [sheet(...LIGHT, true), sheet(...LIGHT, true)]
  let now = null
  let before = null

  const bind = (p, name, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.at[name], unit) }
  const into = (to, p) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height); gl.useProgram(p.p) }
  const quad = (p, x = -1, y = -1, w = 2, h = 2) => { gl.uniform4f(p.at.uRect, x, y, w, h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
  const soften = (a, b, mid, sigma) => {
    for (const [src, dst, dx, dy] of [[a, mid, 1 / a.w, 0], [mid, b, 0, 1 / mid.h]]) { into(dst, blur); bind(blur, 'uTex', 0, src.t); gl.uniform2f(blur.at.uStep, dx, dy); gl.uniform1f(blur.at.uSigma, sigma); quad(blur) }
  }

  let open = null          // the look on the bench: { row, code, main, bright, plate, mask }
  let asked = 0            // of two looks picked in a hurry, the last one stays
  let box = null
  let on = new Float32Array(12)
  let plain = 0
  let stale = true         // the picture has to be graded again
  let settle = 0           // how long the light still has to follow, in ms
  let swap = 1
  let come = 0
  const grade = (to, grain) => {
    const { main, row } = open
    into(to, main)
    bind(main, 'uPlate', 0, open.plate); bind(main, 'uMask', 1, open.mask || none); bind(main, 'uTight', 2, tight.t); bind(main, 'uWide', 3, wide.t)
    gl.uniform1fv(main.at.uOn, on); gl.uniform2f(main.at.uSize, row.w, row.h); gl.uniform1f(main.at.uGrain, grain); gl.uniform1f(main.at.uPlain, plain)
    quad(main)
  }
  function cook() {
    gl.disable(gl.BLEND)
    const g = open.code.glow
    if (g) {
      const p = open.bright
      into(bright, p)
      bind(p, 'uPlate', 0, open.plate); bind(p, 'uMask', 1, open.mask || none)
      gl.uniform1fv(p.at.uOn, on); gl.uniform2f(p.at.uSize, ...HALF)
      quad(p)
      const sigma = (g.params.radius_pct_height / 100) * HALF[1] * (g.type === 'optical_halation' ? 0.65 : 0.75)
      soften(bright, tight, side, sigma)
      if (g.params.secondary_bloom_ratio) soften(bright, wide, side, sigma * 1.8)
    }
    grade(now, 1)
    grade(small, 0)
    stale = false
    settle = 900
  }
  const sizes = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const w = Math.round(box.w * dpr)
    const h = Math.round(box.h * dpr)
    canvas.width = Math.round(box.wide * dpr)
    canvas.height = Math.round(box.tall * dpr)
    if (now?.w !== w || now?.h !== h) { now?.free(); before?.free(); now = sheet(w, h); before = sheet(w, h); swap = 1 }
    stale = true
  }
  return {
    // Resolves when the look is on the bench. The picture before it stays until then
    async open(row, plate, mask, strengths) {
      const mine = ++asked
      const code = recipeCode(row)
      const own = await programs(gl, { main: [QUAD, code.main], ...(code.bright && { bright: [QUAD, code.bright] }) }, signal)
      if (!own || mine !== asked) return
      const next = { row, code, ...own }
      next.plate = from(plate); next.mask = mask && from(mask)
      const last = open
      if (now && last) { [now, before] = [before, now]; swap = 0 }
      open = next
      on.fill(0); on.set(strengths)
      stale = true
      if (now) cook()        // before it is scrolled to: the first time, the card has work to do on it
      if (last) { gl.deleteTexture(last.plate); if (last.mask) gl.deleteTexture(last.mask); gl.deleteProgram(last.main.p); if (last.bright) gl.deleteProgram(last.bright.p) }
    },
    set(k, v) { if (on[k] !== v) { on[k] = v; stale = true } },
    plain(v) { if (plain !== v) { plain = v; stale = true } },
    box(b) { box = b; sizes() },
    awake: () => stale || settle > 0 || swap < 1 || come < 1,
    frame(ms, calm = false) {
      if (!open || !box || !(stale || settle > 0 || swap < 1 || come < 1)) return
      if (stale) cook()
      swap = calm ? 1 : Math.min(1, swap + ms / 700)
      come = calm ? 1 : Math.min(1, come + ms / 900)
      settle -= ms
      gl.disable(gl.BLEND)
      ;[old, eased] = [eased, old]
      into(eased, ease); bind(ease, 'uTex', 0, small.t); bind(ease, 'uOld', 1, old.t)
      gl.uniform1f(ease.at.uMix, calm || settle <= 0 ? 1 : 1 - Math.exp(-ms / 110)); quad(ease)
      soften(eased, light[1], light[0], 4.5)
      const { wide: W, tall: T, x, y, w, h, wave: v } = box
      const dpr = canvas.width / W
      into(null, show)
      bind(show, 'uNew', 0, now.t); bind(show, 'uOld', 1, before.t); bind(show, 'uLight', 2, light[1].t)
      const s = swap * swap * (3 - 2 * swap)
      gl.uniform2f(show.at.uFull, W * dpr, T * dpr); gl.uniform4f(show.at.uBox, x * dpr, y * dpr, w * dpr, h * dpr)
      gl.uniform1f(show.at.uMix, s); gl.uniform1f(show.at.uCome, come * come * (3 - 2 * come)); gl.uniform1f(show.at.uRound, box.round * dpr); gl.uniform1f(show.at.uGlow, box.glow ?? 1); gl.uniform1f(show.at.uWave, v ? 1 : 0)
      quad(show, -1, 1, 2, -2)
      if (v) {
        gl.useProgram(wave.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
        bind(wave, 'uTex', 0, eased.t)
        gl.uniform4f(wave.at.uRect, (v.x / W) * 2 - 1, 1 - ((v.y + v.h) / T) * 2, (v.w / W) * 2, (v.h / T) * 2)
        gl.uniform3f(wave.at.uDot, Math.max(2, 1.35 * dpr), 0.52 * come, 0)
        gl.drawArrays(gl.POINTS, 0, SMALL[0] * SMALL[1])
      }
    },
    // for scripts/cook-check.mjs: the graded picture, w x h x 4, from its top left
    read(w, h) {
      const t = sheet(w, h)
      if (stale) cook()
      gl.disable(gl.BLEND)
      grade(t, 0)
      const px = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
      t.free()
      return px
    },
  }
}
