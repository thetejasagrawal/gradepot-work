// The .cook engine on the graphics card: grades a picture through a recipe's steps, at once, at full sharpness.
// A line-by-line port of src/vendor/cook-engine (evaluator_cpu.ts, color_math.ts) and of the glow and grain in
// engine/py/nodes.py, for the kinds of step the five looks use. Held against the engine's own pictures by
// scripts/cook-check.mjs: if a recipe ever uses something that is not here, the picture will not match and it says so.
//
// The recipe's numbers are written into the shader when a look is opened; how strong each step is stays free, so
// moving a slider costs one drawing and nothing else. bench.js runs it.

const f = (v) => { const s = Number(v).toFixed(7).replace(/0+$/, '').replace(/\.$/, '.0'); return v < 0 ? `(${s})` : s }
const v3 = (a) => `vec3(${a.map(f).join(',')})`
const m3 = (m) => `mat3(${[0, 1, 2].flatMap((c) => [0, 1, 2].map((r) => f(m[r][c]))).join(',')})`     // rows in, columns out
const even = (m) => m.map((r) => { const s = r[0] + r[1] + r[2]; return r.map((v) => v / s) })
const mul = (a, b) => a.map((r) => [0, 1, 2].map((c) => r[0] * b[0][c] + r[1] * b[1][c] + r[2] * b[2][c]))

const TO_709 = [[1.7050509927, -0.6217921207, -0.083258872], [-0.1302564175, 1.1408047366, -0.0105483191], [-0.0240033568, -0.1289689761, 1.1529723329]]
const FROM_709 = [[0.6130974024, 0.3395231462, 0.0473794514], [0.0701937225, 0.9163538791, 0.0134523985], [0.0206155929, 0.1095697729, 0.8698146342]]
const TO_CAT = [[0.4431175519, 0.4918350745, 0.0455906587], [0.1618293747, 0.778522752, 0.0719037155], [0.006635549, 0.0365894506, 0.9652849707]]
const FROM_CAT = [[2.9335723085, -1.8532731626, -0.0005037556], [-0.6100668536, 1.6744040487, -0.0959121145], [0.0029588654, -0.0507291017, 1.0396025471]]
const warmth = (mired, duv) => {
  const g = [Math.exp(0.00285 * mired - 1.2 * duv), Math.exp(-0.00025 * mired + 2.4 * duv), Math.exp(-0.00365 * mired - 1.2 * duv)]
  const k = (g[0] * g[1] * g[2]) ** (-1 / 3)
  return mul(FROM_CAT, TO_CAT.map((r, i) => r.map((v) => v * g[i] * k)))
}
const RAD = Math.PI / 180

const BASE = `
const mat3 TO709=${m3(TO_709)},FROM709=${m3(FROM_709)};
const mat3 LMS=${m3([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])};
const mat3 RGB=${m3([[4.0767416613, -3.3077115904, 0.2309699287], [-1.2684380041, 2.6097574007, -0.3413193963], [-0.0041960865, -0.7034186145, 1.7076147009]])};
const mat3 M2=${m3([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]])};
const mat3 M2I=${m3([[0.9999999985, 0.3963377922, 0.2158037581], [1.0000000089, -0.1055613423, -0.0638541748], [1.0000000547, -0.0894841821, -1.2914855379]])};
const vec3 LUMA=vec3(0.2722287168,0.6740817658,0.0536895174);
const float MID=0.4135884024924423,DMID=0.7447274949;
float luma(vec3 c){return dot(c,LUMA);}
vec3 toLog(vec3 x){return mix(10.5402377416545*x+0.0729055341958355,(log2(max(x,1e-10))+9.72)/17.52,step(0.0078125,x));}
vec3 fromLog(vec3 y){return mix((y-0.0729055341958355)/10.5402377416545,exp2(17.52*min(y,1.5)-9.72),step(0.155251141552511,y));}
vec3 srgbLab(vec3 c){vec3 l=LMS*c;return M2*(sign(l)*pow(abs(l)+1e-12,vec3(1.0/3.0)));}
vec3 labSrgb(vec3 o){vec3 l=M2I*o;return RGB*(l*l*l);}
vec3 lab(vec3 c){return srgbLab(TO709*max(c,0.0));}
vec3 unlab(vec3 o){return FROM709*labSrgb(o);}
float turn(float d){return mod(d,360.0);}
vec3 lch(vec3 o){return vec3(o.x,sqrt(o.y*o.y+o.z*o.z+1e-16),turn(atan(o.z,o.y)*57.29577951308232));}
vec3 unlch(vec3 c){float r=c.z*0.017453292519943295;return vec3(c.x,c.y*cos(r),c.y*sin(r));}
float sig(float x){return 1.0/(1.0+exp(-clamp(x,-40.0,40.0)));}
float soft1(float x){return x>30.0?x:log(1.0+exp(max(x,-30.0)));}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float normal(vec2 p){return sqrt(-2.0*log(max(hash(p),1e-5)))*cos(6.2831853*hash(p+71.7));}
vec3 guard(vec3 c,float t,float lim,float p){
  float a=max(max(c.r,c.g),max(c.b,1e-6)),s=(lim-t)/pow(max(pow((1.0-t)/(lim-t),-p)-1.0,1e-6),1.0/p);
  vec3 d=(a-c)/a,e=max(d-t,0.0)/s;
  d=mix(d,t+s*(e/pow(1.0+pow(e,vec3(p)),vec3(1.0/p))),step(t,d));
  return max(vec3(0),a*(1.0-d));
}
vec3 encode(vec3 c){c=clamp(c,0.0,1.0);return mix(c*12.92,1.055*pow(max(c,1e-12),vec3(1.0/2.4))-0.055,step(0.0031308,c));}
vec3 aces(vec3 c,float comp,float hi){
  vec3 s=guard(c,0.82,1.35,1.2),o=lch(srgbLab(max(TO709*s,-0.05)));
  float yp=pow(max(luma(s),1e-7)+1e-12,1.18),t=yp/(yp+pow(0.88,1.18)),y=clamp(t/(0.985+0.015*t),0.0,1.0),L=pow(max(y,1e-12),1.0/3.0);
  float roll=pow(max(1.0-y,0.0),0.65*max(0.1,hi)),raw=o.y/max(o.x,1e-5)*L*(0.88+0.12*roll)*roll;
  float cap=max(0.29*sin(3.14159265*clamp(L,0.0,1.0))/max(0.3,comp),1e-4);
  vec3 r=labSrgb(unlch(vec3(L,cap*tanh(raw/cap),o.z)));
  float lo=min(r.r,min(r.g,r.b)),up=max(r.r,max(r.g,r.b));
  float a=clamp(min(lo<0.0?y/max(y-lo,1e-6):1.0,up>1.0?(1.0-y)/max(up-y,1e-6):1.0),0.0,1.0);
  return encode(y+a*(r-y));
}
const mat3 IN=${m3([[0.8423641575, 0.0784229025, 0.0792129399], [0.0423298082, 0.8785011356, 0.0791690562], [0.0423776793, 0.0784373471, 0.8791849736]])};
const mat3 OUT=${m3([[1.1970422683, -0.098017255, -0.0990250133], [-0.0529040673, 1.1518605166, -0.0989564493], [-0.0529788612, -0.0980398231, 1.1510186844]])};
vec3 agx(vec3 c,bool punchy){
  vec3 x=clamp((log2(max(IN*max(TO709*c,0.0),1e-6)/0.18)+10.0)/16.5,0.0,1.0),a=pow(max(x,1e-7),vec3(2.55)),b=1.858192*pow(max(1.0-x,1e-7),vec3(1.95));
  vec3 o=clamp(OUT*(a/(a+b)),0.0,1.0);
  if(punchy){float l=dot(o,vec3(0.2126,0.7152,0.0722));o=pow(max(clamp(l+1.18*(o-l),0.0,1.0),1e-7),vec3(1.18));}
  return o;
}
vec3 open(vec3 c,float hi){
  vec3 l=max(TO709*guard(c,0.8,1.4,1.2),0.0);float n=sqrt(dot(l*l,vec3(0.2126,0.7152,0.0722))+1e-12),np=pow(n,1.22),t=np/(np+pow(0.78,1.22)),w=pow(t,1.8)*min(0.85,0.55*hi);
  return encode(l*(t/max(n,1e-6))*(1.0-w)+t*w);
}
vec3 kodak(vec3 c){
  vec3 x=clamp((toLog(max(guard(c,0.82,1.3,1.25),1e-6))-0.05)/0.88,0.0,1.0),a=pow(max(x,1e-7),vec3(2.55)),b=pow(max(1.0-x,1e-7),vec3(2.3));
  return encode(TO709*pow(a/(a+b),vec3(2.2)));
}
// the shot, unpacked: see scripts/cook-kitchen.py
vec3 unpack(vec3 v){vec3 t=min(pow(v,vec3(2.2)),0.9985);return 0.88*pow(t/(1.0-t),vec3(1.0/1.18));}
// the light that spreads: what is brighter than a limit, in its own color, held under a ceiling. Kept as a share of 0.42
vec3 source(vec3 c,float at,float most){
  vec3 p=max(c,0.0);float l=luma(p),x=max(min(soft1((l-at)*6.0)/6.0-log(1.0+exp(-at*6.0))/6.0,l),0.0);
  return p/max(max(p.r,p.g),max(p.b,1e-5))*(x/(1.0+x/most))/0.42;
}`

const hues = (name, pts) => {        // a curve round the hues, straight between its points
  const p = pts.map(([h, v]) => [((h % 360) + 360) % 360, v]).sort((a, b) => a[0] - b[0])
  const all = [[p.at(-1)[0] - 360, p.at(-1)[1]], ...p, [p[0][0] + 360, p[0][1]]]
  return along(name, all)
}
const along = (name, p) => `float ${name}(float h){${p.slice(0, -1).map(([x, y], i) => { const [x2, y2] = p[i + 1]; const s = (y2 - y) / Math.max(x2 - x, 1e-6); return `${i < p.length - 2 ? `if(h<${f(x2)})` : ''}return ${f(y)}+(h-${f(x)})*${f(s)};` }).join('')}}`

// One step as shader code: what it makes of c, left in e
const STEP = {
  primary_exposure_balance: (p) => {
    const g = (p.gamma_rgb || [1, 1, 1]).map((v) => 1 / Math.min(4, Math.max(0.2, v)))
    const m = warmth(p.temp_mired || 0, p.tint_duv || 0).map((r) => r.map((v) => v * 2 ** p.exposure_ev))
    return `vec3 v=(toLog(max(${m3(m)}*c,-0.02))-${f(p.pivot_cct)})*${f(p.contrast)}+${f(p.pivot_cct)};
      v=v*${v3(p.gain_rgb || [1, 1, 1])}+${v3(p.lift_rgb || [0, 0, 0])}*(1.0-clamp(v,0.0,1.0))+${v3(p.offset_rgb || [0, 0, 0])};
      e=fromLog(mix(v,pow(max(v,1e-5),${v3(g)}),step(1e-9,v)));`
  },
  tone_curve: (p) => {
    const knee = 0.4135884024924423 + p.shoulder_knee_ev / 17.52
    const hi = Math.max(0.08, p.white_ceiling_cct - knee)
    const sh = Math.min(0.85, 0.5 * p.shoulder_strength)
    const toe = Math.max(p.black_floor_cct + 0.04, 0.4135884024924423 - p.toe_length_ev / 17.52)
    const lo = Math.max(0.05, toe - p.black_floor_cct)
    const tb = Math.min(0.85, 0.5 * p.toe_strength)
    return `vec3 y=(toLog(max(c,-0.02))-MID)*${f(p.gamma_slope)}+MID,h=max(y-${f(knee)},0.0),l=max(${f(toe)}-y,0.0);
      y=mix(y,${f(knee)}+${f(1 - sh)}*h+${f(sh * hi)}*(h/(h+${f(hi)})),step(${f(knee)},y));
      y=mix(${f(toe)}-${f(1 - tb)}*l-${f(tb * lo)}*(l/(l+${f(lo)})),y,step(${f(toe)},y));e=fromLog(y);`
  },
  film_negative_print: (p) => {
    const iie = 1 + 0.35 * (p.interlayer_inhibition ?? 0.15)
    const slope = Math.min(2.2, Math.max(0.4, 1 + 0.22 * (p.print_gamma - 2)))
    const span = f(Math.max(p.dmax_density + Math.log10(0.18), 0.5))
    return `vec3 d=${m3(even(p.density_crosstalk_matrix))}*(-log2(max(c,1e-5))*0.30102999566-DMID);float m=(d.x+d.y+d.z)/3.0;
      d=max(vec3(-1.5),DMID+(m+${f(iie)}*(d-m))*${f(slope)}*${v3(p.dye_density_rgb || [1, 1, 1])});
      d=mix(d,DMID+${span}*tanh((d-DMID)/${span}),step(DMID,d));e=pow(vec3(10),-d)+0.002*${v3(p.dmin_base_tint_rgb || [0.005, 0.006, 0.008])};`
  },
  color_matrix_3x3: (p) => `e=${m3(p.preserve_neutral ? even(p.matrix) : p.matrix)}*c;`,
  tetrahedral_warp: (p) => `vec3 x=toLog(max(c,-0.02));const vec3 K=${v3(p.black || [0, 0, 0])},W=${v3(p.white || [1, 1, 1])},R=${v3(p.red)},Y=${v3(p.yellow)},G=${v3(p.green)},C=${v3(p.cyan)},B=${v3(p.blue)},M=${v3(p.magenta)};
      float r=x.r,g=x.g,b=x.b;
      if(r>=g&&g>=b)x=(1.0-r)*K+(r-g)*R+(g-b)*Y+b*W;else if(r>=b&&b>g)x=(1.0-r)*K+(r-b)*R+(b-g)*M+g*W;
      else if(b>r&&r>=g)x=(1.0-b)*K+(b-r)*B+(r-g)*M+g*W;else if(b>=g&&g>r)x=(1.0-b)*K+(b-g)*B+(g-r)*C+r*W;
      else if(g>b&&b>=r)x=(1.0-g)*K+(g-b)*G+(b-r)*C+r*W;else x=(1.0-g)*K+(g-r)*G+(r-b)*Y+b*W;e=fromLog(x);`,
  subtractive_saturation: (p) => {
    const w = p.hue_density_weights || {}
    return `vec3 o=lch(lab(c));float s=max(0.0,o.y*(1.0+${f(p.global_sat - 1)}*exp(${f(-4 * (p.vibrance_rolloff || 0))}*o.y))),n=0.0,k=1e-6,g;
      ${[['red', 29], ['yellow', 95], ['green', 145], ['cyan', 195], ['blue', 264], ['magenta', 328]].map(([c, h]) => `g=exp(-0.5*pow(abs(turn(o.z-${f(h)}+180.0)-180.0)/35.0,2.0));n+=g*${f(w[c] ?? 1)};k+=g;`).join('')}
      e=max(unlab(unlch(vec3(max(0.0,o.x-${f(p.density_weight * 0.35)}*(n/k)*(max(0.0,s-o.y)+0.35*s)),s,o.z))),0.0);`
  },
  split_tone: (p) => {
    const at = (h, c) => `vec2(${f(c * Math.cos(h * RAD))},${f(c * Math.sin(h * RAD))})`
    const soft = Math.max(0.05, p.crossover_softness ?? 0.3) * 0.35
    const keep = p.protect_deep_blacks ?? 0.7
    return `float l=toLog(vec3(max(luma(c),1e-6))).x,hi=sig((l-${f(p.balance_pivot_cct)})/${f(soft)}),sh=1.0-hi;vec3 o=lab(c);
      o.yz+=(sh*(${f(1 - keep)}+${f(keep)}*sig((l-0.14)/0.05))*${at(p.shadow_hue_oklch_deg, p.shadow_chroma)}+4.0*hi*sh*${at(p.midtone_hue_oklch_deg ?? 65, p.midtone_chroma ?? 0)}+hi*${at(p.highlight_hue_oklch_deg, p.highlight_chroma)})*clamp(o.x*1.4,0.0,1.0);
      e=max(unlab(o),0.0);`
  },
  hsl_qualifier_curves: (p, k, top) => {
    top.push(hues(`hh${k}`, p.hue_vs_hue_deg || [[0, 0]]), hues(`hs${k}`, p.hue_vs_sat_scale || [[0, 1]]), hues(`hl${k}`, p.hue_vs_lum_shift || [[0, 0]]))
    return `vec3 o=lch(lab(c));float g=clamp(o.y/0.025,0.0,1.0);e=max(unlab(unlch(vec3(max(0.0,o.x+hl${k}(o.z)*g),max(0.0,o.y*hs${k}(o.z)),turn(o.z+hh${k}(o.z)*g)))),0.0);`
  },
  gaussian_color_regions: (p) => `vec3 o=lab(c),d=vec3(0),q;${p.regions.map((r) => `q=(o-${v3(r.center)})/${v3(r.sigma.map((v) => Math.max(v, 1e-3)))};d+=exp(-0.5*dot(q,q))*${f(r.weight)}*${v3(r.delta)};`).join('')}
      o+=d;o.x=max(o.x,0.0);e=max(unlab(o),0.0);`,
  semantic_layer: (p) => {
    const m = warmth(p.temp_mired || 0, p.tint_duv || 0).map((r) => r.map((v) => v * 2 ** (p.exposure_ev || 0)))
    const haze = p.atmosphere_haze || 0
    return `vec3 o=lch(lab(fromLog((toLog(max(${m3(m)}*c,1e-6))-MID)*${f(Math.max(0.3, (p.contrast ?? 1) * (1 + 0.25 * (p.depth_separation_contrast || 0))))}+MID)));
      o=vec3(max(0.0,o.x+${f(p.oklch_lightness_shift || 0)}+${f((p.skin_sheen_specularity || 0) * 0.08)}*sig((o.x-0.55)/0.12)+${f(haze * 0.06)}*(1.0-o.x)),max(0.0,o.y*${f((p.oklch_chroma_scale ?? 1) * (1 - 0.25 * haze))}),turn(o.z+${f(p.oklch_hue_shift_deg || 0)}));
      e=max(unlab(unlch(o)),0.0);`
  },
  optical_halation: (p) => `e=c+${f(p.strength)}*(texture(uTight,uv).rgb*0.42*${v3(p.scatter_rgb_tint)}+${f(0.45 * (p.secondary_bloom_ratio ?? 0.2))}*texture(uWide,uv).rgb*0.42*${v3(p.scatter_rgb_tint.map((v) => 0.4 + 0.6 * v))});`,
  optical_bloom_diffusion: (p) => { const w = 0.15 * (p.warmth_shift || 0); return `e=c+${f(p.strength)}*texture(uTight,uv).rgb*0.42*${v3([1 + w, 1, 1 - w])};` },
  spectral_grain: (p) => {
    const w = p.density_response_weights
    const cr = p.chroma_noise_ratio
    return `vec3 x=toLog(max(c,1e-6));float l=(x.r+x.g+x.b)/3.0,sh=clamp(1.0-l/0.4,0.0,1.0),hi=clamp((l-0.55)/0.45,0.0,1.0);vec2 s=floor(uv*uSize);
      float n=normal(s);vec3 q=${f(1 - cr)}*n+${f(cr)}*vec3(normal(s+17.3),normal(s+59.1),normal(s+113.7));
      e=max(fromLog(x+${f(0.028 * p.amount)}*(sh*${f(w.shadows)}+clamp(1.0-sh-hi,0.0,1.0)*${f(w.midtones)}+hi*${f(w.highlights)})*q*uGrain),0.0);`
  },
  gate_weave_vignette: (p) => `vec2 q=(uv*2.0-1.0)*vec2(1.0+${f(p.vignette_roundness)}*(uSize.x/uSize.y-1.0)*0.5,1.0);
      e=c*exp2(${f(p.vignette_ev)}*smoothstep(0.0,1.0,clamp((length(q)*0.70710678-${f(p.vignette_midpoint)})/${f(Math.max(1 - p.vignette_midpoint, 0.05))},0.0,1.0)));`,
}
const BLEND = {
  normal: 'e',
  color: '(unlab(vec3(lab(c).x,lab(e).yz)))',
  luminosity: '(unlab(vec3(lab(e).x,lab(c).yz)))',
  screen: 'screen(c,e)',
}
const GLOW = ['optical_halation', 'optical_bloom_diffusion']
export const waits = (node, row) => !!node.mask && !row.mask        // a step for a face, and no face marked in this shot

export function recipeCode(row) {
  const top = ['vec3 screen(vec3 c,vec3 e){vec3 b=max(c,0.0),d=max(max(e,0.0)-b,0.0);return b+d-b*d/(1.0+max(b,d));}']
  const code = row.nodes.map((n, k) => {
    if (!STEP[n.type]) throw new Error(`No drawing for a step of the kind ${n.type}`)
    if (waits(n, row)) return ''
    const w = `uOn[${k}]${n.mask ? `*m.${n.mask === 'mask_skin' ? 'r' : 'g'}` : ''}`
    return `if(uOn[${k}]>0.0){vec3 e;${STEP[n.type](n.params, k, top)}c+=${w}*(${BLEND[n.blend] || 'e'}-c);}`
  })
  const at = row.nodes.findIndex((n) => GLOW.includes(n.type))
  const g = row.guard
  const s = row.show
  const drt = { 'ACES_2.0_CAM': `aces(c,${f(s.chroma_compression ?? 1)},${f(s.highlight_desaturation ?? 1.05)})`, AgX_Base: 'agx(c,false)', AgX_Punchy: 'agx(c,true)', 'OpenDRT_v1.1': `open(c,${f(s.highlight_desaturation ?? 1.05)})`, Kodak_2383_PFE: 'kodak(c)' }[s.drt]
  if (!drt) throw new Error(`No drawing for the output ${s.drt}`)
  const back = warmth(-row.mired, 0).map((r) => r.map((v) => v * 2 ** -row.ev))
  const head = `#version 300 es
precision highp float;precision highp int;in vec2 vUv;out vec4 o;
uniform sampler2D uPlate,uMask,uTight,uWide;uniform float uOn[12];uniform vec2 uSize;uniform float uGrain;${BASE}\n`
  return {
    glow: at < 0 ? null : row.nodes[at],
    // what shines enough to spread, as the picture stands just before that step
    bright: at < 0 ? null : `${head}${top.join('\n')}\nvec3 lit(vec2 uv){vec3 c=unpack(texture(uPlate,uv).rgb);vec2 m=texture(uMask,uv).rg;${code.slice(0, at).join('\n')}
      return source(c,${f(row.nodes[at].params.threshold_linear)},${row.nodes[at].type === 'optical_halation' ? '0.42' : '0.30'});}
void main(){vec2 s=0.25/uSize;o=vec4((lit(vUv+s)+lit(vUv-s)+lit(vUv+vec2(s.x,-s.y))+lit(vUv+vec2(-s.x,s.y)))*0.25,1);}`,
    main: `${head}${top.join('\n')}\nvec3 cooked(vec2 uv){vec3 c=unpack(texture(uPlate,uv).rgb);vec2 m=texture(uMask,uv).rg;${code.join('\n')}
      c=guard(c,${f(g.threshold_pct)},${f(g.limit_pct)},${f(g.power_p)});return clamp(${drt},0.0,1.0);}
vec3 plain(vec2 uv){vec3 c=${m3(back)}*unpack(texture(uPlate,uv).rgb);return clamp(aces(guard(c,0.82,1.25,1.2),1.0,1.05),0.0,1.0);}
uniform float uPlain;
void main(){vec3 c=uPlain<1.0?cooked(vUv):vec3(0);if(uPlain>0.0)c=mix(c,plain(vUv),uPlain);
  o=vec4(c+(hash(gl_FragCoord.xy+3.0)-0.5)/255.0,1);}`,
  }
}
