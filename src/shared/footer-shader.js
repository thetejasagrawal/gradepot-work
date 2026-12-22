// Live WebGL OKLab Chromatic Film-Print Shader for the Gradepot Footer.
// - Smooth OKLab color-space interpolation (clean chromatic transitions, zero muddy grey)
// - Organic domain-warped light ribbons with subtle pointer-reactive spectral bloom
// - Non-flickering 35mm optical film grain + 6 interactive cinema stock palettes
// - Pauses automatically when scrolled out of view via IntersectionObserver

export const FOOTER_PALETTES = [
  {
    id: 'amber',
    label: '2383 Amber',
    swatch: '#d97724',
    c0: [0.04, 0.02, 0.01],
    c1: [0.46, 0.14, 0.03],
    c2: [0.85, 0.42, 0.09],
    c3: [0.10, 0.24, 0.28],
  },
  {
    id: 'teal',
    label: '500T Teal',
    swatch: '#2d8a8e',
    c0: [0.02, 0.05, 0.06],
    c1: [0.06, 0.28, 0.34],
    c2: [0.22, 0.56, 0.54],
    c3: [0.76, 0.39, 0.14],
  },
  {
    id: 'solstice',
    label: 'Solstice Gold',
    swatch: '#c8a85c',
    c0: [0.05, 0.05, 0.04],
    c1: [0.22, 0.30, 0.24],
    c2: [0.74, 0.58, 0.26],
    c3: [0.58, 0.34, 0.42],
  },
  {
    id: 'velvet',
    label: 'Velvet Neon',
    swatch: '#c92e64',
    c0: [0.05, 0.01, 0.03],
    c1: [0.44, 0.05, 0.18],
    c2: [0.76, 0.16, 0.42],
    c3: [0.14, 0.22, 0.56],
  },
  {
    id: 'cobalt',
    label: 'Berlin Cobalt',
    swatch: '#2f72c4',
    c0: [0.01, 0.03, 0.08],
    c1: [0.05, 0.18, 0.44],
    c2: [0.12, 0.48, 0.72],
    c3: [0.68, 0.36, 0.16],
  },
  {
    id: 'halide',
    label: 'Silver Halide',
    swatch: '#b8b6b0',
    c0: [0.03, 0.03, 0.03],
    c1: [0.16, 0.16, 0.17],
    c2: [0.42, 0.41, 0.39],
    c3: [0.68, 0.66, 0.62],
  },
]

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

const FRAG = `
precision highp float;
varying vec2 vUv;

uniform float uTime;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;

// Fast smooth 2D gradient noise
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(dot(hash2(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0)),
        dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
    mix(dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
        dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 1.92;
    a *= 0.5;
  }
  return v;
}

// Perceptual sRGB <-> OKLab conversion for vivid, clean blends
vec3 srgbToLin(vec3 c) {
  return pow(max(c, 0.0), vec3(2.2));
}
vec3 linToSrgb(vec3 c) {
  return pow(max(c, 0.0), vec3(1.0 / 2.2));
}

vec3 linToOklab(vec3 c) {
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  float l_ = pow(max(l, 1e-6), 1.0 / 3.0);
  float m_ = pow(max(m, 1e-6), 1.0 / 3.0);
  float s_ = pow(max(s, 1e-6), 1.0 / 3.0);
  return vec3(
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
  );
}

vec3 oklabToLin(vec3 lab) {
  float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;
  return vec3(
     4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 mixOklab(vec3 a, vec3 b, float t) {
  vec3 la = linToOklab(srgbToLin(a));
  vec3 lb = linToOklab(srgbToLin(b));
  return linToSrgb(oklabToLin(mix(la, lb, clamp(t, 0.0, 1.0))));
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float t = uTime * 0.14;

  // Gentle single-pass optical warp (fluid, clean, never noisy marbling)
  vec2 q = vec2(
    fbm(p * 1.15 + vec2(t * 0.7, -t * 0.45)),
    fbm(p * 1.15 + vec2(-t * 0.55 + 3.4, t * 0.62 - 1.8))
  );

  float fieldA = fbm(p * 1.05 + q * 0.85 + vec2(t * 0.35, t * 0.2));
  float fieldB = fbm(p * 1.35 - q * 0.65 + vec2(-t * 0.25, t * 0.32));

  // Mouse reactive chromatic bloom (gentle radial glow in OKLab)
  vec2 mp = vec2((uMouse.x - 0.5) * aspect, (1.0 - uMouse.y) - 0.5);
  float mDist = length(p - mp);
  float mGlow = exp(-mDist * mDist * 3.8);

  float w1 = smoothstep(-0.55, 0.65, fieldA + (1.0 - uv.y) * 0.38);
  float w2 = smoothstep(-0.15, 0.75, fieldB + uv.x * 0.28 + mGlow * 0.55);
  float w3 = smoothstep(0.08, 0.82, fieldA * 0.55 - fieldB * 0.55 + (1.0 - uv.x) * 0.22);

  vec3 col = mixOklab(uC0, uC1, w1);
  col = mixOklab(col, uC2, w2 * 0.78);
  col = mixOklab(col, uC3, w3 * 0.64);

  // Anamorphic light sheen sweeping gently across lower third
  float ribbon = exp(-pow((uv.y - 0.24 - 0.14 * sin(uv.x * 2.8 + t * 2.2)), 2.0) * 18.0);
  col = mixOklab(col, uC2 * 1.25, ribbon * 0.32 + mGlow * 0.22);

  // Darken edges slightly in lightness only for crisp typography contrast
  float edge = smoothstep(0.15, 1.15, length((uv - 0.5) * vec2(1.15, 1.45)));
  col *= (1.0 - edge * 0.42);
  // Subtle upper veil so top copy stays ultra-legible
  col *= mix(0.76, 1.0, smoothstep(1.0, 0.32, uv.y));

  // Fixed non-flickering 35mm optical grain
  float grain = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
  col += (grain - 0.5) * 0.042;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

export function mountFooterShader(canvas, { reducedMotion = false } = {}) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  })

  let targetIdx = Math.floor(Math.random() * FOOTER_PALETTES.length)
  // Prefer vivid cinematic Amber or Teal on first load for immediate punch
  targetIdx = 0

  if (!gl) {
    canvas.dataset.fallback = 'true'
    return {
      setPalette: () => {},
      getInitialIndex: () => targetIdx,
    }
  }

  function compile(type, src) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null
    return sh
  }

  const vs = compile(gl.VERTEX_SHADER, VERT)
  const fs = compile(gl.FRAGMENT_SHADER, FRAG)
  if (!vs || !fs) return { setPalette: () => {}, getInitialIndex: () => targetIdx }

  const prog = gl.createProgram()
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    return { setPalette: () => {}, getInitialIndex: () => targetIdx }
  }
  gl.useProgram(prog)

  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(prog, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

  const loc = {
    time: gl.getUniformLocation(prog, 'uTime'),
    res: gl.getUniformLocation(prog, 'uRes'),
    mouse: gl.getUniformLocation(prog, 'uMouse'),
    c0: gl.getUniformLocation(prog, 'uC0'),
    c1: gl.getUniformLocation(prog, 'uC1'),
    c2: gl.getUniformLocation(prog, 'uC2'),
    c3: gl.getUniformLocation(prog, 'uC3'),
  }

  const clonePal = (p) => ({
    c0: [...p.c0],
    c1: [...p.c1],
    c2: [...p.c2],
    c3: [...p.c3],
  })

  let curr = clonePal(FOOTER_PALETTES[targetIdx])
  let target = clonePal(FOOTER_PALETTES[targetIdx])
  let mouseX = 0.68
  let mouseY = 0.58
  let smoothMX = mouseX
  let smoothMY = mouseY
  let visible = false
  let rafId = 0
  let startMs = performance.now()

  function resize() {
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    const w = Math.max(2, Math.round(rect.width * dpr))
    const h = Math.max(2, Math.round(rect.height * dpr))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
    }
  }

  function lerpVec3(a, b, f) {
    a[0] += (b[0] - a[0]) * f
    a[1] += (b[1] - a[1]) * f
    a[2] += (b[2] - a[2]) * f
  }

  function drawFrame(now) {
    rafId = 0
    if (!visible && !reducedMotion) return
    resize()

    const elapsed = reducedMotion ? 14.5 : (now - startMs) * 0.001
    smoothMX += (mouseX - smoothMX) * 0.06
    smoothMY += (mouseY - smoothMY) * 0.06

    const palEase = reducedMotion ? 1 : 0.045
    lerpVec3(curr.c0, target.c0, palEase)
    lerpVec3(curr.c1, target.c1, palEase)
    lerpVec3(curr.c2, target.c2, palEase)
    lerpVec3(curr.c3, target.c3, palEase)

    gl.uniform1f(loc.time, elapsed)
    gl.uniform2f(loc.res, canvas.width, canvas.height)
    gl.uniform2f(loc.mouse, smoothMX, smoothMY)
    gl.uniform3fv(loc.c0, curr.c0)
    gl.uniform3fv(loc.c1, curr.c1)
    gl.uniform3fv(loc.c2, curr.c2)
    gl.uniform3fv(loc.c3, curr.c3)

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    if (!reducedMotion && visible && !document.hidden) {
      rafId = requestAnimationFrame(drawFrame)
    }
  }

  const host = canvas.parentElement || canvas
  host.addEventListener(
    'pointermove',
    (e) => {
      const r = host.getBoundingClientRect()
      if (!r.width || !r.height) return
      mouseX = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
      mouseY = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
    },
    { passive: true },
  )

  const obs = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting
      if (visible && !rafId) {
        rafId = requestAnimationFrame(drawFrame)
      } else if (!visible && rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
    },
    { threshold: 0.01 },
  )
  obs.observe(host)

  window.addEventListener('resize', () => {
    resize()
    if (reducedMotion || visible) drawFrame(performance.now())
  })

  // Render first frame immediately so static screenshots / reduced-motion show full gradient
  resize()
  visible = true
  drawFrame(performance.now())

  return {
    setPalette(idx) {
      const p = FOOTER_PALETTES[idx]
      if (!p) return
      target = clonePal(p)
      if (reducedMotion) drawFrame(performance.now())
    },
    getInitialIndex: () => targetIdx,
  }
}
