// Bakes the menu's light: one still picture for each page, wide for desktops and tall for phones.
//   node scripts/bake-menu.mjs [looks|paint-wide|tall ...] [--png folder]
// Every picture is the lower edge of one globe seen from above it, drawn with the site's own paints
// (src/site/globe/paint.glsl) and palettes (src/site/track.js). The menu only moves and fades them, so
// opening it costs nothing. The shape is the same in all of them and is repeated in src/site/css/bar.css.
// The words stand in the middle on a desktop and down the left side on a phone, so every face is dark
// there. Chef-1's two pictures (models*.avif) are made somewhere else, to the same shape.
import { createRequire } from 'node:module'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = createRequire(resolve(web, '../site/') + '/')('playwright')
const sharp = createRequire(resolve(web, '../../05-engine/') + '/')('sharp')
const args = process.argv.slice(2)
const png = args.includes('--png') ? args[args.indexOf('--png') + 1] : null
const only = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--png')

// In shares of the screen's width: the globe's radius, how far down it reaches in the middle, and what
// the picture covers beyond the screen, so that it can turn a few degrees without showing an end.
const SHAPES = {
  wide: { radius: 0.76, deep: 0.325, side: 0.56, top: -0.045, bottom: 0.445, width: 2400, quality: 50 },
  tall: { radius: 1.3, deep: 2.3, side: 0.56, top: -0.06, bottom: 2.4, width: 900, quality: 44 },
}
// Pictures from the looks page, each in its own look, as graded by Gradepot's engine: the point of each
// to show (shares of the picture), where on the globe that point goes and how tall the whole picture is
// (shares of the screen's width). The first three are the looks, and phones show only one of them; the
// last is About's, which only phones have.
const PICTURES = [
  { file: 'public/pictures/recipe-6.webp', wide: [0.46, 0.36, -0.385, 0.110, 0.265], tall: [0.66, 0.26, 0.29, 1.86, 1.02] },
  { file: 'public/pictures/golden-graded.webp', wide: [0.33, 0.85, -0.004, 0.314, 0.330] },
  { file: 'public/pictures/emerald-graded.webp', wide: [0.57, 0.44, 0.362, 0.112, 0.262] },
  { file: 'public/pictures/editorial-graded.webp', tall: [0.415, 0.80, 0.21, 2.20, 1.62] },
]
const PAGES = {
  looks: { world: 0, palette: 'dusk', flow: 3.1 },
  paint: { world: 1, palette: 'dawn', flow: 3.4 },
  cook: { world: 2, palette: 'candy', flow: 2.2 },
  science: { world: 3, palette: 'prism', flow: 5.0 },
  research: { world: 4, palette: 'ice', flow: 4.2 },
  about: { world: 5, palette: 'dawn', flow: 2.6, shapes: ['tall'] },
}

// The palettes, read out of track.js so there is only one copy of them
const lch = Function(`return ${readFileSync(`${web}/src/site/track.js`, 'utf8').match(/const PALETTES = (\{[\s\S]*?\n\})/)[1]}`)()
const lab = (name) => lch[name].flatMap(([l, c, h]) => [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)])

const SHADER = `#version 300 es
precision highp float;
#include paint
uniform vec2 uSize;        // the picture, in pixels
uniform vec4 uShape;       // radius, how deep, half the picture's width, its top: all in screen widths
uniform float uWorld;
uniform float uTall;       // 1: a phone
uniform sampler2D uPhotos[4];
uniform float uAspect[4];
uniform float uSpot[20];
out vec4 frag;

// One of the pictures, lying where its spot says
vec3 shot(int i,vec2 q){
  vec2 at=(q-vec2(uSpot[i*5+2],uSpot[i*5+3]))/uSpot[i*5+4];
  at=clamp(vec2(uSpot[i*5],uSpot[i*5+1])+vec2(at.x/uAspect[i],at.y),vec2(0.002),vec2(0.998));
  return decode(i==0?texture(uPhotos[0],at).rgb:i==1?texture(uPhotos[1],at).rgb:i==2?texture(uPhotos[2],at).rgb:texture(uPhotos[3],at).rgb);
}
// The color of one wavelength: the 1931 observer, as fitted by Wyman, Sloan and Shirley (2013)
float bell(float x,float m,float a,float b){float t=(x-m)*(x<m?a:b);return exp(-0.5*t*t);}
vec3 wave(float w){
  vec3 q=vec3(0.362*bell(w,442.0,0.0624,0.0374)+1.056*bell(w,599.8,0.0264,0.0323)-0.065*bell(w,501.1,0.0490,0.0382),
    0.821*bell(w,568.8,0.0213,0.0247)+0.286*bell(w,530.9,0.0613,0.0322),
    1.217*bell(w,437.0,0.0845,0.0278)+0.681*bell(w,459.0,0.0385,0.0725));
  vec3 c=vec3(3.2406*q.x-1.5372*q.y-0.4986*q.z,-0.9689*q.x+1.8758*q.y+0.0415*q.z,0.0557*q.x-0.2040*q.y+1.0570*q.z);
  c-=min(min(c.r,c.g),min(c.b,0.0));       // no screen can show a pure wavelength: white is added until it can
  return c/max(max(c.r,c.g),max(c.b,1e-3));
}

void main(){
  vec2 q=vec2(gl_FragCoord.x/uSize.x*2.0-1.0,0.0)*uShape.z;
  float one=2.0*uShape.z/uSize.x;                               // a pixel, in screen widths
  q.y=uShape.w+(uSize.y-gl_FragCoord.y)*one;
  float R=uShape.x;
  vec2 p=(q-vec2(0.0,uShape.y-R))/R;
  float r=length(p),out_=(r-1.0)*R;
  float inside=1.0-smoothstep(-0.75*one,0.75*one,out_);
  vec2 dir=p/max(r,1e-4);
  float rr=min(r,0.9999),a=asin(rr),th=atan(dir.x,dir.y);       // how far round from the front, and round the edge
  float nz=sqrt(1.0-rr*rr);
  vec2 lie=dir*a;                                               // a place on the globe, in radians, flat
  // where there are no words: 0 behind them, 1 away from them
  vec2 far=uTall>0.5?max(vec2(q.x-0.10,1.8*(out_+0.15)),0.0):max(abs(q-vec2(0.0,0.135))-vec2(uWorld<0.5?0.195:0.290,0.058),0.0);
  float clear=smoothstep(0.0,uTall>0.5?0.24:uWorld<0.5?0.055:0.075,length(far));
  // the light comes from under it: deep where the words are, bright toward the edge
  float up=mix(p.y,r,0.34);
  float lit=uTall>0.5?smoothstep(uShape.y-1.70,uShape.y-0.30,q.y)*mix(0.40,1.0,clear):smoothstep(0.735,1.0,up);
  float unit=uTall>0.5?0.62:0.36;
  vec2 u=lie*R/unit;
  vec3 c=vec3(0.0),rim=toLinear(pal(0.86));
  float g=lit*lit;

  if(uWorld<0.5){
    // pictures in their looks, melting into each other round the globe: a lamp, a dancer on its edge, a tram
    vec3 w=uTall>0.5?vec3(1.0,0.0,0.0):vec3(1.0-smoothstep(-0.215,-0.120,q.x),0.0,smoothstep(0.105,0.195,q.x));
    if(uTall<0.5)w.y=1.0-w.x-w.z;
    for(int j=0;j<3;j++)if(w[j]>0.0)c+=shot(j,q)*w[j];
    c*=1.12*mix(uTall>0.5?0.045:0.03,1.0,clear)*(uTall>0.5?smoothstep(uShape.y-1.10,uShape.y-0.45,q.y):smoothstep(-0.02,0.10,q.y)*mix(1.0,smoothstep(0.14,0.255,q.y),w.y));
    lit=max(lit,smoothstep(0.80,1.0,r)*0.75);g=lit*lit;
  }else if(uWorld<1.5){
    c=water(u*0.92+vec2(1.7,0.4),gl_FragCoord.xy*0.5);
    // away from the light the same washes are deep ink, not gray paper
    float wet=dot(c,vec3(0.30,0.45,0.25));
    vec3 ink=toLinear(pal(0.16+0.24*wet))*(0.10+0.95*wet);
    c=mix(ink,c*(0.30+0.95*g),smoothstep(0.02,0.62,g));
  }else if(uWorld<2.5){
    // a print of the globe itself: cyan, magenta, yellow and black dots on paper
    float x=noise(vec3(u*0.62,1.3)),y=noise(vec3(u*0.74+x*0.7,9.4));
    float here=g*mix(uTall>0.5?0.45:0.10,1.0,clear);
    vec3 want=toLinear(pal(0.52+0.72*y)*vec3(0.94,1.25,1.25))*(0.04+1.13*here)+vec3(1.0,0.92,0.80)*pow(g,3.0)*0.22;
    want=clamp(encode(want),0.0,1.0);
    float black=pow(1.0-max(max(want.r,want.g),want.b),1.15);
    vec3 need=clamp((1.0-want-black*0.85)/max(1.0-black*0.85,0.05),0.0,1.0);
    float size=0.0150*(uTall>0.5?2.2:1.0)/unit;
    c=vec3(0.95,0.92,0.86);
    for(int i=0;i<4;i++){
      vec2 at=rot(i==0?0.26:i==1?1.31:i==2?0.0:0.785)*u/size;
      float e=length(fwidth(at))*0.75,rad=sqrt(i<3?need[i]:black)*0.735;
      float on=smoothstep(rad+e,rad-e,length(fract(at)-0.5));
      c*=mix(vec3(1.0),i==0?vec3(0.02,0.46,0.80):i==1?vec3(0.86,0.03,0.30):i==2?vec3(1.0,0.78,0.03):vec3(0.03,0.022,0.05),on);
    }
    c*=0.10+0.95*smoothstep(0.0,0.30,here);
  }else if(uWorld<3.5){
    // white light, spread out: every wavelength in its place, from violet to red
    if(uTall>0.5)th=atan(q.x,q.y-uShape.y+2.6);
    float bend=noise(vec3(th*1.6,r*1.4,3.0)),fine=noise(vec3(th*26.0,r*0.9,8.0))*0.5+noise(vec3(th*70.0,r*0.7,2.0))*0.3+noise(vec3(th*9.0,r*1.2,5.0))*0.6;
    float w=mix(410.0,668.0,clamp((th+0.045*bend)/(uTall>0.5?0.50:1.22)+0.5,0.0,1.0));
    vec3 s=wave(w);
    s*=mix(1.0,0.80,smoothstep(0.25,0.75,luma(s)));
    c=s*(0.007+1.08*g)*(1.0+0.30*fine)+vec3(1.0)*pow(g,5.0)*0.35;
    rim=s*0.7+0.3;
  }else if(uWorld<4.5){
    float size=0.0125*(uTall>0.5?2.4:1.0)/unit;
    vec2 k=floor(u/size);
    float x=noise(vec3(k*size*0.62,1.4)),y=noise(vec3(k*size*1.05+x*0.6,4.0));
    float t=0.44+0.52*y+0.30*(g-0.4);
    t=(floor(t*8.0+(hash(k)-0.5)*0.9)+0.5)/8.0;
    c=toLinear(pal(t))*(0.75+0.5*hash(k+7.0));
    c+=toLinear(pal(0.97))*step(0.968,hash(k+3.0))*0.75*smoothstep(0.05,0.4,g);
    vec2 at=abs(fract(u/size)-0.5),e=fwidth(u/size);
    c*=1.0-0.75*smoothstep(0.455-e.x,0.455+e.x,max(at.x,at.y));
    c*=0.035+1.30*g;
  }else{
    // black-and-white film, and the color just coming into it from one side
    vec3 one=shot(3,q);
    float gone=smoothstep(0.0,0.42,q.x*0.80+(q.y-uShape.y)*0.42+0.24+0.10*noise(vec3(q*2.6,4.0)));
    c=mix(vec3(luma(one))*vec3(1.0,1.01,1.05),mix(vec3(luma(one)),one,1.25),gone);
    c*=1.15*mix(0.045,1.0,clear)*smoothstep(uShape.y-1.62,uShape.y-1.00,q.y);
    rim=mix(vec3(0.86,0.90,1.0),toLinear(pal(0.70)),gone);
  }

  // the edge catches the light, as the edge of anything round does
  float away=0.60+0.40*smoothstep(0.55,0.0,abs(th));
  float edge=pow(1.0-nz,4.0);
  c+=rim*edge*lit*0.55*away;
  c+=mix(rim,vec3(1.0),0.55)*exp(-max(-out_,0.0)/0.0022)*0.55*away*inside;
  // with one fine bright line where it turns away
  vec3 line=mix(rim/max(max(rim.r,rim.g),max(rim.b,1e-3)),vec3(1.0),0.62)*1.7;
  c=mix(c,line,exp(-pow(max(-out_,0.0)/(uTall>0.5?0.0036:0.0013),1.6))*0.88*away);

  // and the air round it glows
  float o=max(out_,0.0),room=uTall>0.5?0.10:0.12;
  float drift=noise(vec3(dir*2.2,uFlow));
  vec3 air=(uWorld>2.5&&uWorld<3.5)||uWorld>4.5?rim:toLinear(pal(0.66+0.16*drift));
  air=air*(exp(-o/0.0045)*0.62+exp(-o/0.018)*0.34+exp(-o/0.050)*0.12)*away*(0.85+0.3*drift)*pow(1.0-smoothstep(0.0,room,o),1.5);
  vec3 glow=encode(shoulder(air));
  float al=max(max(glow.r,glow.g),max(glow.b,1e-4));
  vec3 e=encode(shoulder(c));
  frag=vec4(mix(glow/al,e,inside),mix(al,1.0,inside));
}`

const main = async () => {
  mkdirSync(`${web}/public/menu`, { recursive: true })
  if (png) mkdirSync(png, { recursive: true })
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
  const page = await b.newPage()
  page.on('console', (m) => console.log(m.text()))
  await page.setContent('<canvas></canvas>')
  const photos = await Promise.all(PICTURES.map(async (f) => ({ url: `data:image/png;base64,${(await sharp(`${web}/${f.file}`).resize({ width: 1600 }).png().toBuffer()).toString('base64')}` })))
  await page.evaluate(async ({ source, photos }) => {
    const canvas = document.querySelector('canvas')
    const gl = (window.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false }))
    const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.log(gl.getShaderInfoLog(s)); return s }
    const program = (window.program = gl.createProgram())
    gl.attachShader(program, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}'))
    gl.attachShader(program, make(gl.FRAGMENT_SHADER, source))
    gl.linkProgram(program)
    gl.useProgram(program)
    gl.bindVertexArray(gl.createVertexArray())
    for (const [i, f] of photos.entries()) {
      const img = new Image(); img.src = f.url; await img.decode()
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
      gl.uniform1i(gl.getUniformLocation(program, `uPhotos[${i}]`), i)
      gl.uniform1f(gl.getUniformLocation(program, `uAspect[${i}]`), img.width / img.height)
    }
  }, { source: SHADER.replace('#include paint', () => readFileSync(`${web}/src/site/globe/paint.glsl`, 'utf8')), photos })
  for (const [name, one] of Object.entries(PAGES)) for (const [kind, s] of Object.entries(SHAPES)) {
    if (one.shapes && !one.shapes.includes(kind)) continue
    if (only.length && !only.some((o) => `${name}-${kind}`.startsWith(o) || o === kind)) continue
    const w = s.width * 2
    const h = Math.round((w * (s.bottom - s.top)) / (2 * s.side))
    const url = await page.evaluate(async ({ w, h, s, one, pal, tall, spots }) => {
      gl.canvas.width = w; gl.canvas.height = h
      gl.viewport(0, 0, w, h)
      const at = (n) => gl.getUniformLocation(program, n)
      gl.uniform3fv(at('uPal'), new Float32Array(pal))
      gl.uniform1f(at('uFlow'), one.flow)
      gl.uniform2f(at('uSize'), w, h)
      gl.uniform4f(at('uShape'), s.radius, s.deep, s.side, s.top)
      gl.uniform1f(at('uWorld'), one.world)
      gl.uniform1f(at('uTall'), tall ? 1 : 0)
      gl.uniform1fv(at('uSpot'), new Float32Array(spots))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      const blob = await new Promise((d) => gl.canvas.toBlob(d, 'image/png'))
      return new Promise((d) => { const r = new FileReader(); r.onload = () => d(r.result); r.readAsDataURL(blob) })
    }, { w, h, s, one, pal: lab(one.palette), tall: kind === 'tall', spots: PICTURES.flatMap((f) => f[kind] || f.wide || f.tall) })
    // twice as large as needed, so every edge is smooth when it is made smaller
    const small = await sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')).resize(s.width).png().toBuffer()
    if (png) writeFileSync(`${png}/${name}-${kind}.png`, small)
    const file = `${web}/public/menu/${name}${kind === 'tall' ? '-tall' : ''}.avif`
    const info = await sharp(small).avif({ quality: s.quality, effort: 6, chromaSubsampling: '4:4:4' }).toFile(file)
    console.log(name, kind, `${info.width}x${info.height}`, `${(info.size / 1024).toFixed(0)} KB`)
  }
  await b.close()
}
await main()
