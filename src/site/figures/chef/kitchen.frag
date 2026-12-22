#version 300 es
precision highp float;
precision highp int;
// The kitchen table, relit. Each picture is one group of lights; they are added here in linear light.
const int INKS = 7;                                                                 // pinches in the pan, as in pan.js
uniform sampler2D uWindow, uSun, uRoom, uPan, uFire, uInfo, uNoise, uSpread;
uniform vec2 uRes, uAim, uLook, uShade;
uniform vec4 uView, uPan_, uMotion, uTouch;
uniform vec4 uOps[INKS], uInk[INKS];
uniform vec3 uLight[5], uGround, uMean;
uniform float uMode, uTall;
uniform int uCount;
out vec4 o;

const float SHAPE = 1.6;
vec3 open(vec3 s) { vec3 t = pow(s, vec3(2.4)); return t / (1.0 - min(t, 0.985)); }     // as pack.py stored it
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

// What is in the pan. Paint marbling, worked backwards: each pinch pushed the ones before it aside, and the pan
// has turned since, faster in the middle than at the wall. Because the point is carried back through every turn,
// anything looked up at the end (streaks of pigment, thick and thin) has been stirred along with it.
vec4 pan(vec2 p, bool fine) {
  vec2 n = texture(uNoise, p * 0.17 + 0.13).rg - 0.5;
  p += n * 0.22;
  if (fine) p += (texture(uNoise, p * 0.47 + 0.4).gr - 0.5) * 0.055;
  vec3 c = vec3(0); float left = 1.0, last = 0.0, edge = 0.0;
  for (int i = uCount - 1; i >= 0; i--) {
    vec4 q = uOps[i];
    float r = length(p), turn = q.w - last;
    p = spin(turn * (0.22 + 1.25 * exp(-r * r * 3.0))) * p;
    // the spoon: a second, smaller turn, off to one side of where the pinch fell
    vec2 e = vec2(-q.y, q.x) * 0.55 - q.xy * 0.75, w = p - e;
    p = e + spin(-min(turn, 5.0) * 0.62 * exp(-dot(w, w) * 9.0)) * w;
    last = q.w;
    vec2 d = p - q.xy; float d2 = dot(d, d), R2 = q.z * q.z;
    float young = 1.0 - uInk[i].a, soft = 0.10 + 0.20 * uInk[i].a + 0.03 * float(uCount - 1 - i), rag = 0.0, body = 0.5;
    if (fine) {
      vec2 k = texture(uNoise, d * 0.62 + float(i) * 0.37).rg;                          // pigment that has not quite dissolved
      rag = (k.r - 0.5) * 0.30; body = k.g;
      // a fresh pinch is still powder: its edge is grains, which melt as the pan turns
      float dust = texture(uNoise, d * 1.9 + float(i) * 0.21).b - 0.5, crumb = texture(uNoise, d * 2.3 + 0.5).g - 0.5;
      rag += (dust * 1.5 + crumb * 1.1) * young * young; soft += 0.10 * young;
    }
    float in_ = smoothstep(R2 * (1.0 + soft), R2 * (1.0 - soft), d2 * (1.0 + rag));
    edge += left * in_ * (1.0 - in_) * 4.0;
    float thick = smoothstep(0.28, 0.72, body);
    vec3 ink = uInk[i].rgb; ink = mix(ink * ink * 0.72 + ink * 0.10, ink * 1.06 + 0.012, thick);  // thin paint is deeper, thick paint is chalkier
    c += left * in_ * ink; left *= 1.0 - in_;
    if (left < 0.01) break;
    p = q.xy + d * sqrt(max(0.0004, 1.0 - R2 / max(d2, R2 * 1.0001)));
  }
  return vec4(c + left * uGround, edge);
}

void main() {
  vec2 s = gl_FragCoord.xy / uRes; s.y = 1.0 - s.y;
  vec2 q = uTall > 0.5 ? vec2(s.y, 1.0 - s.x) : s;
  vec2 uv = uView.xy + (q - 0.5) * uView.zw;
  vec2 aim = uTall > 0.5 ? vec2(uAim.y, -uAim.x) : uAim;

  // things nearer the lens move more: height is looked up twice, so edges stay clean
  float tall = texture(uInfo, uv).r;
  vec2 move = aim * vec2(0.0052, 0.0083);
  tall = texture(uInfo, uv - move * (tall - 0.25)).r;
  uv -= move * (tall - 0.25);

  vec3 info = texture(uInfo, uv).rgb;
  vec3 W = open(texture(uWindow, uv).rgb), S = open(texture(uSun, uv).rgb), A = open(texture(uRoom, uv).rgb), P = open(texture(uPan, uv).rgb), F = open(texture(uFire, uv).rgb);

  // the bowl being pointed at comes a little further into the light
  vec2 b = (uv - uTouch.xy) * vec2(1.0, 1.0 / SHAPE);
  float near = uTouch.w * smoothstep(uTouch.z * 1.5, uTouch.z * 0.55, length(b));

  // the light falls off to the left (or the top of a phone), where the words are
  float dark = 1.0 - uShade.x * (uTall > 0.5 ? smoothstep(0.52, 0.26, uv.x) : smoothstep(0.62, 0.10, uv.x - 0.10 * (uv.y - 0.5))) * mix(1.0, smoothstep(0.95, 0.35, abs(uv.y - 0.5) * 2.0), 0.35);
  float steamy = uMotion.y;

  vec3 lit = (W * uLight[0] + S * uLight[1] + A * uLight[2]);
  vec3 col = lit + F * uLight[4];

  // the pan
  vec2 pp = (uv - uPan_.xy) / uPan_.z; pp.y /= SHAPE;
  float r = length(pp);
  float wet_ = smoothstep(0.06, 0.94, info.b);                                          // the mask is a small, squeezed picture: its faintest values are noise
  if (wet_ > 0.0) {
    vec4 ink = pan(pp, true);
    // the surface is wet and moves a little: its slope decides where the window and the lamp are seen in it
    vec2 t = vec2(uMotion.x * 0.006, -uMotion.x * 0.004);
    vec2 slope = (texture(uNoise, spin(uMotion.z * 0.25) * pp * 0.20 + t).rg - 0.5) * 0.9 + (texture(uNoise, spin(uMotion.z * 0.5) * pp * 0.46 - t).gr - 0.5) * 0.35;
    slope += pp * smoothstep(0.90, 1.0, r) * 0.9;
    vec2 eye = pp * 0.55 + slope;
    vec2 g = (eye - vec2(-0.42, -0.36)) * spin(0.22) / vec2(0.30, 0.20);
    float glass = smoothstep(1.06, 0.86, abs(g.x)) * smoothstep(1.06, 0.86, abs(g.y)) * smoothstep(0.03, 0.10, abs(g.y)) * smoothstep(0.03, 0.10, abs(abs(g.x) - 0.34));
    float lamp = exp(-dot(eye - vec2(0.52, -0.20), eye - vec2(0.52, -0.20)) * 34.0);
    float fres = 0.35 + 0.65 * r * r;
    vec3 wet = (lit + F * uLight[4]) / 0.35;                                          // the light on it, as if it were white
    float shine = max(0.0, max(wet.r, max(wet.g, wet.b)) - 0.9);
    vec3 paint = ink.rgb * min(wet, vec3(1.4)) * (0.92 + 0.5 * (slope.x + slope.y)) + ink.rgb * uPan_.w * (1.05 - 0.55 * r * r) + vec3(shine) * 0.18 * normalize(wet + 0.05);
    paint += (uLight[0] * glass * 0.105 + uLight[1] * lamp * 0.20 + uLight[2] * 0.05 * r * r * r) * fres;
    paint += ink.a * 0.05 * wet * (0.3 + ink.rgb);                                      // a thin lip where two colors meet
    col = mix(col + P * uLight[3] * uMean, paint, wet_);
  } else if (r < 1.5) {
    // the hammered wall is a mirror: each point of it shows the paint a little way in, broken up by the dents
    vec2 d = texture(uNoise, uv * vec2(1.15, 0.72)).rg - 0.5;
    float dent = dot(P, vec3(0.4)) ;                                                    // the render's own dents carry the picture along
    vec2 q = pp / r * (1.0 - 1.47 * min(r - 1.0, 0.36) + d.x * 0.30) + vec2(-pp.y, pp.x) * d.y * 0.36;
    vec3 seen = mix(pan(q, false).rgb, uMean, 0.35);
    col += P * uLight[3] * (seen * 1.05 + uMean * 0.30) * (0.55 + 0.75 * dent) + P * seen * min(lit + F * uLight[4], vec3(0.5)) * 2.2;
  }
  col *= 1.0 + near * 0.9;
  col *= dark;

  // steam, thin, drifting off the pan
  if (steamy > 0.004) {
    vec2 d = pp - vec2(0.18, -0.12) ; float far = exp(-dot(d, d) * 0.55);
    vec2 t = vec2(uMotion.x * 0.010, uMotion.x * 0.017);
    vec2 w1 = texture(uNoise, pp * 0.11 + t * 0.6).rg - 0.5;
    float a = texture(uNoise, pp * vec2(0.17, 0.13) + w1 * 0.55 - t).r, e = texture(uNoise, pp * 0.34 + w1 * 0.9 - t * 1.7).g;
    float puff = smoothstep(0.42, 0.80, a * 0.62 + e * 0.42) * far * steamy;
    vec3 air = (uLight[0] * 0.55 + uLight[1] * 0.4 + uLight[2] * 0.6) * 0.30 + uLight[3] * 0.10;
    col = col * (1.0 - 0.28 * puff) + air * puff * 0.55 * dark;
  }

  col *= uShade.y * uShade.y;

  if (uMode > 0.5) {                                                                    // the small copy that is blurred: only what is bright
    float m = max(col.r, max(col.g, col.b)); col *= smoothstep(0.25, 1.3, m); o = vec4(sqrt(clamp(col * 0.35, 0.0, 1.0)), 1); return;
  }
  vec3 glow = texture(uSpread, gl_FragCoord.xy / uRes).rgb; glow = glow * glow / 0.35;
  col += glow * vec3(0.30, 0.115, 0.055) + glow * 0.055;                                    // halation is red, bloom has no color
  col = mix(col, vec3(0.055, 0.06, 0.07) * (uLight[0] + uLight[2]) + col * 0.92, uLook.y);   // a veil of haze lifts the darks

  // film: a soft shoulder, darks that hold, color that thins out as it gets bright
  float y = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(vec3(0), mix(vec3(y), col, uLook.x));
  vec3 z = col * 0.92; z = (z * (2.51 * z + 0.03)) / (z * (2.43 * z + 0.59) + 0.14);
  float yt = y * 0.92; yt = (yt * (2.51 * yt + 0.03)) / (yt * (2.43 * yt + 0.59) + 0.14);
  z = mix(z, vec3(yt), 0.12 * smoothstep(0.4, 1.0, yt));
  vec3 d = pow(clamp(z, 0.0, 1.0), vec3(1.0 / 2.2));

  vec2 c = s - 0.5; d *= 1.0 - 0.42 * smoothstep(0.25, 0.95, dot(c, c) * 1.9);
  float g = texture(uNoise, gl_FragCoord.xy / 256.0 / max(1.0, uRes.y / 1100.0) + fract(vec2(floor(uMotion.x * 16.0) * 0.754877, floor(uMotion.x * 16.0) * 0.569840))).b - 0.5;
  float ly = dot(d, vec3(0.299, 0.587, 0.114));
  d += g * (0.055 + 0.20 * sqrt(max(ly, 0.0)) * (1.0 - ly)) * uMotion.w;
  o = vec4(d, 1);
}
