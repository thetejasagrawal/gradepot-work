/**
 * Gradepot `.cook` v0.1.1 — Exact CPU Reference Evaluator
 *
 * Bit-matched to `20-gradepot/engine/py/{nodes,pipeline}.py` and `src/shaders/look_nodes.wgsl`.
 * Powers:
 * 1. Deterministic Vitest CI verification & Gate `G0.1` PyTorch <-> WebGPU parity (`< 0.2 ΔE2000`)
 * 2. Automatic graceful Canvas2D fallback when WebGPU is unavailable
 * 3. Instant 114-point OKLab perceptual fingerprint & Mode B Color-DNA Card generation
 *
 * License: Apache-2.0
 */

import {
  ACESCCT_MID_GREY,
  acescctToLinear,
  ap1Luma,
  ap1ToOklab,
  applyGamutGuardrailAp1,
  applyOutputTransformPixel,
  applyWbMiredTintAp1,
  bt1886ToLinear,
  decodeIdtPixelToAp1,
  deltaE2000Display,
  getIdtInfo,
  linearSrgbToOklab,
  linearToAcescct,
  linearToAcescct1,
  modPos360,
  mstSrgbList,
  mulMat3Vec3,
  oklabToAp1,
  oklabToHex,
  oklabToOklch,
  oklchToOklab,
  rec709Luma,
  rec709ToAp1,
  sigmoid,
  srgbToLinear,
} from './color_math';
import { clamp, normalizeRows3x3 } from './morph';
import {
  analyzeFrameAp1,
  bindSolverToRecipe,
  computeSolverSignals,
  computeStage0BBalance,
  refineSemanticMaskZeroHaloCpu,
  type SolverSignals,
  type Stage0BReport,
} from './solver';
import type {
  ActiveSightTelemetry,
  CookRecipe,
  CurvePoint,
  GoldenParityVector,
  LookNode,
  Matrix3x3,
  ParityReport,
  RecommendedPlateClass,
  ThumbnailHint,
  Vec3,
} from './types';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const D_MID_18 = -Math.log10(0.18);

// ============================================================================
// 1. Exact Fritsch-Carlson PCHIP & Curve Helpers (matching nodes.py)
// ============================================================================

export function evalPchipMonotonic1D(x: number, xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return x;
  const h = new Array<number>(n - 1);
  const delta = new Array<number>(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = Math.max(xs[i + 1] - xs[i], 1e-6);
    delta[i] = (ys[i + 1] - ys[i]) / h[i];
  }
  const d = new Array<number>(n).fill(0);
  if (n === 2) {
    d[0] = delta[0];
    d[1] = delta[0];
  } else {
    for (let i = 1; i < n - 1; i++) {
      if (delta[i - 1] * delta[i] > 0) {
        const w1 = 2 * h[i] + h[i - 1];
        const w2 = h[i] + 2 * h[i - 1];
        d[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
      }
    }
    let d0 = ((2 * h[0] + h[1]) * delta[0] - h[0] * delta[1]) / (h[0] + h[1]);
    if (d0 * delta[0] <= 0) d0 = 0;
    else if (delta[0] * delta[1] < 0 && Math.abs(d0) > Math.abs(3 * delta[0])) d0 = 3 * delta[0];
    d[0] = d0;

    const last = n - 2;
    let dn = ((2 * h[last] + h[last - 1]) * delta[last] - h[last] * delta[last - 1]) / (h[last] + h[last - 1]);
    if (dn * delta[last] <= 0) dn = 0;
    else if (delta[last] * delta[last - 1] < 0 && Math.abs(dn) > Math.abs(3 * delta[last])) dn = 3 * delta[last];
    d[n - 1] = dn;
  }

  if (x < xs[0]) return ys[0] + d[0] * (x - xs[0]);
  if (x > xs[n - 1]) return ys[n - 1] + d[n - 1] * (x - xs[n - 1]);

  let k = 0;
  while (k < n - 2 && x >= xs[k + 1]) k++;
  const t = (x - xs[k]) / h[k];
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * ys[k] +
    (t3 - 2 * t2 + t) * h[k] * d[k] +
    (-2 * t3 + 3 * t2) * ys[k + 1] +
    (t3 - t2) * h[k] * d[k + 1]
  );
}

function evalPeriodicHueCurve(hDeg: number, pts: CurvePoint[] | undefined, def: number): number {
  if (!pts || pts.length === 0) return def;
  const sorted = [...pts].map(([h, v]) => [modPos360(h), v] as [number, number]).sort((a, b) => a[0] - b[0]);
  const xs = [sorted[sorted.length - 1][0] - 360, ...sorted.map((p) => p[0]), sorted[0][0] + 360];
  const ys = [sorted[sorted.length - 1][1], ...sorted.map((p) => p[1]), sorted[0][1]];
  const h = modPos360(hDeg);
  let k = 0;
  while (k < xs.length - 2 && h >= xs[k + 1]) k++;
  const t = (h - xs[k]) / Math.max(xs[k + 1] - xs[k], 1e-6);
  return ys[k] + t * (ys[k + 1] - ys[k]);
}

function evalLinear1DCurve(v: number, pts: CurvePoint[] | undefined, def: number): number {
  if (!pts || pts.length === 0) return def;
  const sorted = [...pts].sort((a, b) => a[0] - b[0]);
  const vc = clamp(v, sorted[0][0], sorted[sorted.length - 1][0]);
  let k = 0;
  while (k < sorted.length - 2 && vc >= sorted[k + 1][0]) k++;
  const t = (vc - sorted[k][0]) / Math.max(sorted[k + 1][0] - sorted[k][0], 1e-6);
  return sorted[k][1] + t * (sorted[k + 1][1] - sorted[k][1]);
}

function blendPixel(base: Vec3, edited: Vec3, opacity: number, blendMode: string, maskVal = 1.0): Vec3 {
  let blended = edited;
  if (blendMode === 'luminosity') {
    const bL = ap1ToOklab([Math.max(0, base[0]), Math.max(0, base[1]), Math.max(0, base[2])]);
    const eL = ap1ToOklab([Math.max(0, edited[0]), Math.max(0, edited[1]), Math.max(0, edited[2])]);
    blended = oklabToAp1([eL[0], bL[1], bL[2]]);
  } else if (blendMode === 'color') {
    const bL = ap1ToOklab([Math.max(0, base[0]), Math.max(0, base[1]), Math.max(0, base[2])]);
    const eL = ap1ToOklab([Math.max(0, edited[0]), Math.max(0, edited[1]), Math.max(0, edited[2])]);
    blended = oklabToAp1([bL[0], eL[1], eL[2]]);
  } else if (blendMode === 'screen') {
    // Screen ONLY positive added glow delta onto base (identity when edited == base!)
    blended = [0, 1, 2].map((c) => {
      const b0 = Math.max(0, base[c]);
      const delta = Math.max(0, Math.max(0, edited[c]) - b0);
      return b0 + delta - (b0 * delta) / (1 + Math.max(b0, delta));
    }) as Vec3;
  } else if (blendMode === 'soft_light') {
    const bc = linearToAcescct([Math.max(1e-6, base[0]), Math.max(1e-6, base[1]), Math.max(1e-6, base[2])]);
    const ec = linearToAcescct([Math.max(1e-6, edited[0]), Math.max(1e-6, edited[1]), Math.max(1e-6, edited[2])]);
    const oc = [0, 1, 2].map((c) => {
      const b = clamp(bc[c], 0, 1.2);
      const e = clamp(ec[c], 0, 1.2);
      return clamp((1 - 2 * e) * b * b + 2 * e * b, 0, 1.2);
    }) as Vec3;
    blended = acescctToLinear(oc);
  }
  const w = clamp(opacity, 0, 1) * clamp(maskVal, 0, 1);
  return [
    base[0] + w * (blended[0] - base[0]),
    base[1] + w * (blended[1] - base[1]),
    base[2] + w * (blended[2] - base[2]),
  ];
}

// ============================================================================
// 2. All 14 Node Evaluators (Exact Bit-Matched Mirror of nodes.py)
// ============================================================================

interface EvalContext {
  preGradeOklabL: number;
  lastShadowTintAB: [number, number];
  rimWrapStrength: number;
  width: number;
  height: number;
  pxX: number;
  pxY: number;
  frameIdx: number;
}

function evalNodePixel(rgb: Vec3, node: LookNode, ctx: EvalContext, masks?: Record<string, number>, rimBg = 0): Vec3 {
  if (!node.enabled || node.opacity <= 1e-6) return rgb;
  const ntype = node.type;
  const maskRef = node.mask_ref ?? (ntype === 'semantic_layer' ? node.params.target_mask_ref : null);
  let maskVal = 1.0;
  if (maskRef) {
    const inv = maskRef.startsWith('!');
    const key = inv ? maskRef.slice(1) : maskRef;
    if (masks && key in masks) {
      maskVal = inv ? 1 - masks[key] : masks[key];
    } else if (ntype === 'semantic_layer') {
      return rgb;
    }
  }

  let edited: Vec3 = rgb;

  switch (ntype) {
    case 'primary_exposure_balance': {
      const p = node.params;
      let x: Vec3 = [
        rgb[0] * Math.pow(2, p.exposure_ev),
        rgb[1] * Math.pow(2, p.exposure_ev),
        rgb[2] * Math.pow(2, p.exposure_ev),
      ];
      x = applyWbMiredTintAp1(x, p.temp_mired ?? 0, p.tint_duv ?? 0);
      const cct0 = linearToAcescct([Math.max(-0.02, x[0]), Math.max(-0.02, x[1]), Math.max(-0.02, x[2])]);
      const lift = p.lift_rgb ?? [0, 0, 0];
      const gamma = p.gamma_rgb ?? [1, 1, 1];
      const gain = p.gain_rgb ?? [1, 1, 1];
      const offset = p.offset_rgb ?? [0, 0, 0];
      const cctOut = [0, 1, 2].map((c) => {
        let v = (cct0[c] - p.pivot_cct) * p.contrast + p.pivot_cct;
        v = v * gain[c] + lift[c] * (1 - clamp(v, 0, 1)) + offset[c];
        const g = clamp(gamma[c], 0.2, 4.0);
        return v > 0 ? Math.pow(Math.max(v, 1e-5), 1 / g) : v;
      }) as Vec3;
      edited = acescctToLinear(cctOut);
      break;
    }

    case 'tone_curve': {
      const p = node.params;
      const cct = linearToAcescct([Math.max(-0.02, rgb[0]), Math.max(-0.02, rgb[1]), Math.max(-0.02, rgb[2])]);
      if (p.curve_model === 'monotonic_spline_cct') {
        let out: Vec3 = cct;
        if (p.spline_luma && p.spline_luma.length >= 2) {
          const xs = p.spline_luma.map((pt) => pt[0]);
          const ys = p.spline_luma.map((pt) => pt[1]);
          out = [
            evalPchipMonotonic1D(out[0], xs, ys),
            evalPchipMonotonic1D(out[1], xs, ys),
            evalPchipMonotonic1D(out[2], xs, ys),
          ];
        }
        const chSplines = [p.spline_r, p.spline_g, p.spline_b];
        for (let c = 0; c < 3; c++) {
          const sp = chSplines[c];
          if (sp && sp.length >= 2) {
            out[c] = evalPchipMonotonic1D(out[c], sp.map((pt) => pt[0]), sp.map((pt) => pt[1]));
          }
        }
        edited = acescctToLinear(out);
      } else {
        const toeStr = p.toe_strength ?? 0.35;
        const toeLenEv = p.toe_length_ev ?? 2.5;
        const shStr = p.shoulder_strength ?? 0.45;
        const shKneeEv = p.shoulder_knee_ev ?? 3.2;
        const slope = p.gamma_slope ?? 1.0;
        const blackFloor = p.black_floor_cct ?? 0.05;
        const whiteCeil = p.white_ceiling_cct ?? 0.98;
        const kneeCct = ACESCCT_MID_GREY + shKneeEv / 17.52;
        const hiSpan = Math.max(0.08, whiteCeil - kneeCct);
        const shBlend = Math.min(0.85, 0.5 * shStr);
        const toeCct = Math.max(blackFloor + 0.04, ACESCCT_MID_GREY - toeLenEv / 17.52);
        const loSpan = Math.max(0.05, toeCct - blackFloor);
        const toeBlend = Math.min(0.85, 0.5 * toeStr);

        const out = cct.map((ch) => {
          let y = (ch - ACESCCT_MID_GREY) * slope + ACESCCT_MID_GREY;
          if (y > kneeCct) {
            const exHi = y - kneeCct;
            y = kneeCct + (1 - shBlend) * exHi + shBlend * (hiSpan * (exHi / (exHi + hiSpan)));
          }
          if (y < toeCct) {
            const exLo = toeCct - y;
            y = toeCct - (1 - toeBlend) * exLo - toeBlend * (loSpan * (exLo / (exLo + loSpan)));
          }
          return y;
        }) as Vec3;
        edited = acescctToLinear(out);
      }
      break;
    }

    case 'film_negative_print': {
      const p = node.params;
      const M = normalizeRows3x3(p.density_crosstalk_matrix);
      const dye = p.dye_density_rgb ?? [1, 1, 1];
      const dmin = p.dmin_base_tint_rgb ?? [0.005, 0.006, 0.008];
      const iie = p.interlayer_inhibition ?? 0.15;
      const dRel: Vec3 = [
        -Math.log10(Math.max(rgb[0], 1e-5)) - D_MID_18,
        -Math.log10(Math.max(rgb[1], 1e-5)) - D_MID_18,
        -Math.log10(Math.max(rgb[2], 1e-5)) - D_MID_18,
      ];
      let dCross = mulMat3Vec3(M, dRel);
      const dMean = (dCross[0] + dCross[1] + dCross[2]) / 3;
      dCross = [
        dMean + (1 + 0.35 * iie) * (dCross[0] - dMean),
        dMean + (1 + 0.35 * iie) * (dCross[1] - dMean),
        dMean + (1 + 0.35 * iie) * (dCross[2] - dMean),
      ];
      const effSlope = clamp(1 + 0.22 * (p.print_gamma - 2), 0.4, 2.2);
      const span = Math.max(p.dmax_density - D_MID_18, 0.5);
      edited = [0, 1, 2].map((c) => {
        const dPos = Math.max(-1.5, D_MID_18 + dCross[c] * effSlope * dye[c]);
        const dOut = dPos > D_MID_18 ? D_MID_18 + span * Math.tanh((dPos - D_MID_18) / span) : dPos;
        return Math.pow(10, -dOut) + 0.002 * dmin[c];
      }) as Vec3;
      break;
    }

    case 'color_matrix_3x3': {
      const M: Matrix3x3 = node.params.preserve_neutral ? normalizeRows3x3(node.params.matrix) : node.params.matrix;
      edited = mulMat3Vec3(M, rgb);
      break;
    }

    case 'tetrahedral_warp': {
      const p = node.params;
      const [r, g, b] = linearToAcescct([Math.max(-0.02, rgb[0]), Math.max(-0.02, rgb[1]), Math.max(-0.02, rgb[2])]);
      const vK = p.black ?? [0, 0, 0];
      const vW = p.white ?? [1, 1, 1];
      const vR = p.red;
      const vY = p.yellow;
      const vG = p.green;
      const vC = p.cyan;
      const vB = p.blue;
      const vM = p.magenta;
      let o: Vec3;
      if (r >= g && g >= b) {
        o = [0, 1, 2].map((c) => (1 - r) * vK[c] + (r - g) * vR[c] + (g - b) * vY[c] + b * vW[c]) as Vec3;
      } else if (r >= b && b > g) {
        o = [0, 1, 2].map((c) => (1 - r) * vK[c] + (r - b) * vR[c] + (b - g) * vM[c] + g * vW[c]) as Vec3;
      } else if (b > r && r >= g) {
        o = [0, 1, 2].map((c) => (1 - b) * vK[c] + (b - r) * vB[c] + (r - g) * vM[c] + g * vW[c]) as Vec3;
      } else if (b >= g && g > r) {
        o = [0, 1, 2].map((c) => (1 - b) * vK[c] + (b - g) * vB[c] + (g - r) * vC[c] + r * vW[c]) as Vec3;
      } else if (g > b && b >= r) {
        o = [0, 1, 2].map((c) => (1 - g) * vK[c] + (g - b) * vG[c] + (b - r) * vC[c] + r * vW[c]) as Vec3;
      } else {
        o = [0, 1, 2].map((c) => (1 - g) * vK[c] + (g - r) * vG[c] + (r - b) * vY[c] + b * vW[c]) as Vec3;
      }
      edited = acescctToLinear(o);
      break;
    }

    case 'subtractive_saturation': {
      const p = node.params;
      const lch = oklabToOklch(ap1ToOklab([Math.max(0, rgb[0]), Math.max(0, rgb[1]), Math.max(0, rgb[2])]));
      const vib = p.vibrance_rolloff ?? 0;
      const sEff = 1 + (p.global_sat - 1) * Math.exp(-vib * 4 * lch[1]);
      const cNew = Math.max(0, lch[1] * sEff);
      const hdw = p.hue_density_weights ?? {};
      const centers = [29, 95, 145, 195, 264, 328];
      const names = ['red', 'yellow', 'green', 'cyan', 'blue', 'magenta'] as const;
      let wNum = 0;
      let wDen = 1e-6;
      for (let k = 0; k < 6; k++) {
        const wv = hdw[names[k]] ?? 1.0;
        const dh = modPos360(lch[2] - centers[k] + 180) - 180;
        const g = Math.exp(-0.5 * Math.pow(dh / 35, 2));
        wNum += g * wv;
        wDen += g;
      }
      const wH = wNum / wDen;
      const dCPos = Math.max(0, cNew - lch[1]) + 0.35 * cNew;
      const lNew = Math.max(0, lch[0] - p.density_weight * wH * 0.35 * dCPos);
      const ap1 = oklabToAp1(oklchToOklab([lNew, cNew, lch[2]]));
      edited = [Math.max(0, ap1[0]), Math.max(0, ap1[1]), Math.max(0, ap1[2])];
      break;
    }

    case 'split_tone': {
      const p = node.params;
      const shRad = p.shadow_hue_oklch_deg * DEG2RAD;
      const miRad = (p.midtone_hue_oklch_deg ?? 65) * DEG2RAD;
      const hiRad = p.highlight_hue_oklch_deg * DEG2RAD;
      const miC = p.midtone_chroma ?? 0;
      const soft = Math.max(0.05, p.crossover_softness ?? 0.3);
      const protBlack = p.protect_deep_blacks ?? 0.7;

      const lumaCct = linearToAcescct1(Math.max(ap1Luma(rgb), 1e-6));
      const wHi = sigmoid((lumaCct - p.balance_pivot_cct) / (soft * 0.35));
      const wSh = 1 - wHi;
      const wMi = 4 * wHi * wSh;
      const blackTaper = sigmoid((lumaCct - 0.14) / 0.05);
      const wShEff = wSh * (1 - protBlack + protBlack * blackTaper);

      const lab = ap1ToOklab([Math.max(0, rgb[0]), Math.max(0, rgb[1]), Math.max(0, rgb[2])]);
      const lScale = clamp(lab[0] * 1.4, 0, 1);
      const daSh = wShEff * (p.shadow_chroma * Math.cos(shRad));
      const dbSh = wShEff * (p.shadow_chroma * Math.sin(shRad));
      ctx.lastShadowTintAB = [daSh * lScale, dbSh * lScale];

      const da = daSh + wMi * (miC * Math.cos(miRad)) + wHi * (p.highlight_chroma * Math.cos(hiRad));
      const db = dbSh + wMi * (miC * Math.sin(miRad)) + wHi * (p.highlight_chroma * Math.sin(hiRad));
      const ap1 = oklabToAp1([lab[0], lab[1] + da * lScale, lab[2] + db * lScale]);
      edited = [Math.max(0, ap1[0]), Math.max(0, ap1[1]), Math.max(0, ap1[2])];
      break;
    }

    case 'hsl_qualifier_curves': {
      const p = node.params;
      const lch = oklabToOklch(ap1ToOklab([Math.max(0, rgb[0]), Math.max(0, rgb[1]), Math.max(0, rgb[2])]));
      const dh = evalPeriodicHueCurve(lch[2], p.hue_vs_hue_deg, 0);
      const sH = evalPeriodicHueCurve(lch[2], p.hue_vs_sat_scale, 1);
      const dLH = evalPeriodicHueCurve(lch[2], p.hue_vs_lum_shift, 0);
      const sL = evalLinear1DCurve(lch[0], p.lum_vs_sat_scale, 1);
      const sS = evalLinear1DCurve(lch[1], p.sat_vs_sat_scale, 1);
      const cg = clamp(lch[1] / 0.025, 0, 1);
      const ap1 = oklabToAp1(
        oklchToOklab([Math.max(0, lch[0] + dLH * cg), Math.max(0, lch[1] * sH * sL * sS), modPos360(lch[2] + dh * cg)])
      );
      edited = [Math.max(0, ap1[0]), Math.max(0, ap1[1]), Math.max(0, ap1[2])];
      break;
    }

    case 'gaussian_color_regions': {
      const { space, regions } = node.params;
      if (regions.length === 0) break;
      const lab = ap1ToOklab([Math.max(0, rgb[0]), Math.max(0, rgb[1]), Math.max(0, rgb[2])]);
      const coord = space === 'OKLCH' ? oklabToOklch(lab) : lab;
      let d0 = 0, d1 = 0, d2 = 0;
      for (const reg of regions) {
        const diff0 = coord[0] - reg.center[0];
        const diff1 = coord[1] - reg.center[1];
        const diff2 =
          space === 'OKLCH'
            ? modPos360(coord[2] - reg.center[2] + 180) - 180
            : coord[2] - reg.center[2];
        const s0 = Math.max(reg.sigma[0], 1e-3);
        const s1 = Math.max(reg.sigma[1], 1e-3);
        const s2 = Math.max(reg.sigma[2], 1e-3);
        const g = Math.exp(-0.5 * ((diff0 / s0) ** 2 + (diff1 / s1) ** 2 + (diff2 / s2) ** 2)) * reg.weight;
        d0 += g * reg.delta[0];
        d1 += g * reg.delta[1];
        d2 += g * reg.delta[2];
      }
      const outLab =
        space === 'OKLCH'
          ? oklchToOklab([Math.max(0, coord[0] + d0), Math.max(0, coord[1] + d1), modPos360(coord[2] + d2)])
          : ([Math.max(0, coord[0] + d0), coord[1] + d1, coord[2] + d2] as Vec3);
      const ap1 = oklabToAp1(outLab);
      edited = [Math.max(0, ap1[0]), Math.max(0, ap1[1]), Math.max(0, ap1[2])];
      break;
    }

    case 'semantic_layer': {
      const p = node.params;
      const ev = p.exposure_ev ?? 0;
      let x: Vec3 = [rgb[0] * Math.pow(2, ev), rgb[1] * Math.pow(2, ev), rgb[2] * Math.pow(2, ev)];
      x = applyWbMiredTintAp1(x, p.temp_mired ?? 0, p.tint_duv ?? 0);
      const effC = Math.max(0.3, (p.contrast ?? 1) * (1 + 0.25 * (p.depth_separation_contrast ?? 0)));
      if (Math.abs(effC - 1) > 1e-4) {
        const cct = linearToAcescct([Math.max(1e-6, x[0]), Math.max(1e-6, x[1]), Math.max(1e-6, x[2])]);
        x = acescctToLinear([
          (cct[0] - ACESCCT_MID_GREY) * effC + ACESCCT_MID_GREY,
          (cct[1] - ACESCCT_MID_GREY) * effC + ACESCCT_MID_GREY,
          (cct[2] - ACESCCT_MID_GREY) * effC + ACESCCT_MID_GREY,
        ]);
      }
      let lab = ap1ToOklab([Math.max(0, x[0]), Math.max(0, x[1]), Math.max(0, x[2])]);
      const shRej = p.shadow_tint_rejection ?? 0;
      if (shRej > 1e-4) {
        lab = [lab[0], lab[1] - shRej * ctx.lastShadowTintAB[0], lab[2] - shRej * ctx.lastShadowTintAB[1]];
      }
      const shLumaPres = p.shadow_luma_preserve ?? 0;
      if (shLumaPres > 1e-4) {
        const shZone = sigmoid((0.5 - ctx.preGradeOklabL) / 0.08);
        const crushed = Math.max(0, ctx.preGradeOklabL - lab[0]);
        lab = [lab[0] + shLumaPres * 0.75 * shZone * crushed, lab[1], lab[2]];
      }
      const lch = oklabToOklch(lab);
      const haze = p.atmosphere_haze ?? 0;
      const sheenLift = (p.skin_sheen_specularity ?? 0) * 0.08 * sigmoid((lch[0] - 0.55) / 0.12);
      const lNew = Math.max(0, lch[0] + (p.oklch_lightness_shift ?? 0) + sheenLift + haze * 0.06 * (1 - lch[0]));
      const cNew = Math.max(0, lch[1] * (p.oklch_chroma_scale ?? 1) * (1 - 0.25 * haze));
      const hNew = modPos360(lch[2] + (p.oklch_hue_shift_deg ?? 0));
      const ap1 = oklabToAp1(oklchToOklab([lNew, cNew, hNew]));
      edited = [Math.max(0, ap1[0]), Math.max(0, ap1[1]), Math.max(0, ap1[2])];
      break;
    }

    case 'optical_halation': {
      const p = node.params;
      if (p.strength <= 1e-5) break;
      const pos: Vec3 = [Math.max(0, rgb[0]), Math.max(0, rgb[1]), Math.max(0, rgb[2])];
      const lum = Math.max(ap1Luma(pos), 1e-5);
      const maxC = Math.max(pos[0], pos[1], pos[2], 1e-5);
      const floorH = Math.log1p(Math.exp(clamp(-p.threshold_linear * 6, -30, 30))) / 6;
      const exRaw = clamp(Math.log1p(Math.exp(clamp((lum - p.threshold_linear) * 6, -30, 30))) / 6 - floorH, 0, lum);
      const exSat = exRaw / (1 + exRaw / 0.42);
      const spec = [(pos[0] / maxC) * exSat * 0.15, (pos[1] / maxC) * exSat * 0.15, (pos[2] / maxC) * exSat * 0.15];
      edited = [
        rgb[0] + p.strength * spec[0] * p.scatter_rgb_tint[0],
        rgb[1] + p.strength * spec[1] * p.scatter_rgb_tint[1],
        rgb[2] + p.strength * spec[2] * p.scatter_rgb_tint[2],
      ];
      break;
    }

    case 'optical_bloom_diffusion': {
      const p = node.params;
      if (p.strength <= 1e-5) break;
      const pos: Vec3 = [Math.max(0, rgb[0]), Math.max(0, rgb[1]), Math.max(0, rgb[2])];
      const lum = Math.max(ap1Luma(pos), 1e-5);
      const maxC = Math.max(pos[0], pos[1], pos[2], 1e-5);
      const floorB = Math.log1p(Math.exp(clamp(-p.threshold_linear * 6, -30, 30))) / 6;
      const exRaw = clamp(Math.log1p(Math.exp(clamp((lum - p.threshold_linear) * 6, -30, 30))) / 6 - floorB, 0, lum);
      const exSat = exRaw / (1 + exRaw / 0.3);
      const warmth = p.warmth_shift ?? 0;
      const s = (exSat / maxC) * 0.1 * p.strength;
      edited = [
        rgb[0] + pos[0] * s * (1 + 0.15 * warmth),
        rgb[1] + pos[1] * s,
        rgb[2] + pos[2] * s * (1 - 0.15 * warmth),
      ];
      break;
    }

    case 'spectral_grain': {
      const p = node.params;
      if (p.amount <= 1e-5) break;
      const cct = linearToAcescct([Math.max(1e-6, rgb[0]), Math.max(1e-6, rgb[1]), Math.max(1e-6, rgb[2])]);
      const lumaC = (cct[0] + cct[1] + cct[2]) / 3;
      const wSh = clamp(1 - lumaC / 0.4, 0, 1);
      const wHi = clamp((lumaC - 0.55) / 0.45, 0, 1);
      const wMi = clamp(1 - wSh - wHi, 0, 1);
      const env =
        wSh * p.density_response_weights.shadows +
        wMi * p.density_response_weights.midtones +
        wHi * p.density_response_weights.highlights;
      // Deterministic hash matching WGSL hash13
      const h13 = (x: number, y: number, z: number) => {
        let p0 = (x * 0.1031) % 1; if (p0 < 0) p0 += 1;
        let p1 = (y * 0.1031) % 1; if (p1 < 0) p1 += 1;
        let p2 = (z * 0.1031) % 1; if (p2 < 0) p2 += 1;
        const d = p0 * (p2 + 31.32) + p1 * (p1 + 31.32) + p2 * (p0 + 31.32);
        p0 += d; p1 += d; p2 += d;
        const r = ((p0 + p1) * p2) % 1;
        return r < 0 ? r + 1 : r;
      };
      const seed = p.temporal_seed_mode === 'static_still' ? 42 : ctx.frameIdx;
      const nm = (h13(ctx.pxX, ctx.pxY, seed) - 0.5) * 2;
      const nr = (h13(ctx.pxX + 17.3, ctx.pxY + 9.1, seed) - 0.5) * 2;
      const nb = (h13(ctx.pxX + 3.7, ctx.pxY + 29.5, seed) - 0.5) * 2;
      const cr = p.chroma_noise_ratio;
      const amp = 0.028 * p.amount * env;
      const ap1 = acescctToLinear([
        cct[0] + (nm * (1 - cr) + nr * cr) * amp,
        cct[1] + nm * amp,
        cct[2] + (nm * (1 - cr) + nb * cr) * amp,
      ]);
      edited = [Math.max(0, ap1[0]), Math.max(0, ap1[1]), Math.max(0, ap1[2])];
      break;
    }

    case 'gate_weave_vignette': {
      const p = node.params;
      if (Math.abs(p.vignette_ev) <= 1e-5 || (ctx.width <= 1 && ctx.height <= 1)) break;
      const aspect = ctx.width / Math.max(ctx.height, 1);
      const u = ctx.pxX / Math.max(ctx.width - 1, 1);
      const v = ctx.pxY / Math.max(ctx.height - 1, 1);
      const xs = (u * 2 - 1) * (1 + p.vignette_roundness * (aspect - 1) * 0.5);
      const ys = v * 2 - 1;
      const r = Math.hypot(xs, ys) / Math.SQRT2;
      const f0 = clamp((r - p.vignette_midpoint) / Math.max(1 - p.vignette_midpoint, 0.05), 0, 1);
      const falloff = f0 * f0 * (3 - 2 * f0);
      const gain = Math.pow(2, p.vignette_ev * falloff);
      edited = [rgb[0] * gain, rgb[1] * gain, rgb[2] * gain];
      break;
    }
  }

  let out = blendPixel(rgb, edited, node.opacity, node.blend_mode ?? 'normal', maskVal);
  if (ntype === 'semantic_layer' && maskRef && rimBg > 1e-4) {
    const key = maskRef.startsWith('!') ? maskRef.slice(1) : maskRef;
    if (key === 'mask_background') {
      const rw = ctx.rimWrapStrength * rimBg;
      out = [out[0] + rw * (edited[0] - rgb[0]), out[1] + rw * (edited[1] - rgb[1]), out[2] + rw * (edited[2] - rgb[2])];
    }
  }
  return out;
}

// ============================================================================
// 3. End-to-End CPU `.cook v0.1.1` Evaluator (Batch Patches & 2D Images)
// ============================================================================

export interface EvalCookCpuOptions {
  inputSpace?: string;
  width?: number;
  height?: number;
  masks?: Record<string, Float32Array | number[]>;
  playValues?: Record<string, number>;
  applyStage0B?: boolean;
  applySolver?: boolean;
  refineMasks?: boolean;
  pointColorOnly?: boolean;
  frameIdx?: number;
  sunsetLockOverride?: number;
  skinMagnetOverride?: number;
}

export interface EvalCookCpuResult {
  pixelsDisplay: Vec3[];
  sightStats: ActiveSightTelemetry;
  stage0bReport: Stage0BReport;
  solverSignals: Partial<SolverSignals>;
  adaptedCook: CookRecipe;
}

export function evalCookCpu(
  pixelsIn: Vec3[],
  cook: CookRecipe,
  opts: EvalCookCpuOptions = {}
): EvalCookCpuResult {
  const N = pixelsIn.length;
  const width = opts.width ?? N;
  const height = opts.height ?? 1;
  const idtSpace = opts.inputSpace ?? cook.normalization.default_idt;
  const idtInfo = getIdtInfo(idtSpace);
  const maxLift = cook.normalization.display_referred_fallback.max_inverse_lift_ev ?? 1.5;

  // Stage 0A: IDT -> Linear AP1
  const ap1 = new Array<Vec3>(N);
  for (let i = 0; i < N; i++) {
    ap1[i] = decodeIdtPixelToAp1(pixelsIn[i], idtSpace, maxLift);
  }

  // Optional Stage 1 Fast Guided Filter mask refinement on 2D images
  const effMasks: Record<string, ArrayLike<number>> = {};
  const rimBands: Record<string, Float32Array> = {};
  const maskSpecs = new Map(cook.sight_requirements.semantic_masks.map((m) => [m.id, m]));
  if (opts.masks) {
    const flatAp1 =
      opts.refineMasks && width >= 8 && height >= 8
        ? (() => {
            const f = new Float32Array(N * 3);
            for (let i = 0; i < N; i++) {
              f[i * 3] = ap1[i][0];
              f[i * 3 + 1] = ap1[i][1];
              f[i * 3 + 2] = ap1[i][2];
            }
            return f;
          })()
        : null;

    for (const [mid, arr] of Object.entries(opts.masks)) {
      const spec = maskSpecs.get(mid);
      if (flatAp1 && (spec?.matting_mode ?? 'fast_guided_filter') === 'fast_guided_filter') {
        const coarse = arr instanceof Float32Array ? arr : Float32Array.from(arr);
        const { refined, rimBand } = refineSemanticMaskZeroHaloCpu(
          flatAp1,
          coarse,
          width,
          height,
          spec?.guided_radius_px_at_4k ?? 16,
          spec?.guided_eps ?? 1e-3,
          spec?.color_spill_sigma_oklab ?? 0.085,
          spec?.rim_wrap_px ?? 6.0
        );
        effMasks[mid] = refined;
        rimBands[mid] = rimBand;
      } else {
        effMasks[mid] = arr;
      }
    }
  }

  // Stage 1: Active Color Sight
  const sightStats = analyzeFrameAp1(ap1, {
    width,
    height,
    skinMask: effMasks.mask_skin,
    bgMask: effMasks.mask_background,
    subjectMask: effMasks.mask_subject_foreground,
    isDisplayReferred: idtInfo.is_display_referred,
  });

  // Stage 0B: Sunset Lock & Bounded Scene Balance
  const stage0bReport: Stage0BReport =
    opts.applyStage0B !== false
      ? computeStage0BBalance(cook, sightStats, idtInfo, opts.sunsetLockOverride)
      : {
          enabled: false,
          detected_regime: idtInfo.detected_regime,
          preserve_original_lighting_eff: 1,
          bimodality_mired: sightStats.illuminant_bimodality_mired,
          g_intent: 1,
          wb_lock: 1,
          noir_protected: false,
          raw_ev_err: 0,
          applied_ev: 0,
          raw_mired_err: 0,
          applied_mired: 0,
        };

  // Stage 3: Closed-form solver
  const solverSignals: Partial<SolverSignals> =
    opts.applySolver !== false
      ? computeSolverSignals(cook, sightStats, stage0bReport, undefined, opts.skinMagnetOverride ?? 1.0)
      : {};
  const adaptedCook =
    opts.applySolver !== false || opts.playValues
      ? bindSolverToRecipe(cook, solverSignals, opts.playValues)
      : cook;

  // Stage 2 + Gamut Guardrail + DRT
  const outDisplay = new Array<Vec3>(N);
  const s0bGain = Math.pow(2, stage0bReport.applied_ev);
  const gg = adaptedCook.adaptation.gamut_guardrail;
  const ot = adaptedCook.pipeline.output_transform;
  const rimStr = maskSpecs.get('mask_background')?.rim_wrap_strength ?? 0.15;
  const maskKeys = Object.keys(effMasks);

  for (let i = 0; i < N; i++) {
    let x: Vec3 = [ap1[i][0] * s0bGain, ap1[i][1] * s0bGain, ap1[i][2] * s0bGain];
    if (Math.abs(stage0bReport.applied_mired) > 1e-3) {
      x = applyWbMiredTintAp1(x, stage0bReport.applied_mired, 0);
    }

    const preL = ap1ToOklab([Math.max(0, x[0]), Math.max(0, x[1]), Math.max(0, x[2])])[0];
    const ctx: EvalContext = {
      preGradeOklabL: preL,
      lastShadowTintAB: [0, 0],
      rimWrapStrength: rimStr,
      width,
      height,
      pxX: i % width,
      pxY: Math.floor(i / width),
      frameIdx: opts.frameIdx ?? 0,
    };

    const pxMasks =
      maskKeys.length > 0
        ? Object.fromEntries(maskKeys.map((k) => [k, effMasks[k][i]]))
        : undefined;
    const rimBg = rimBands.mask_background ? rimBands.mask_background[i] : 0;

    for (const node of adaptedCook.graph.nodes) {
      if (
        opts.pointColorOnly &&
        (node.operator_class === 'semantic_mask' ||
          node.operator_class === 'spatial_optical' ||
          node.type === 'semantic_layer' ||
          node.type === 'optical_halation' ||
          node.type === 'optical_bloom_diffusion' ||
          node.type === 'spectral_grain' ||
          node.type === 'gate_weave_vignette')
      ) {
        continue;
      }
      x = evalNodePixel(x, node, ctx, pxMasks, rimBg);
    }

    const xGuard = applyGamutGuardrailAp1(x, gg.threshold_pct, gg.limit_pct, gg.power_p);
    outDisplay[i] = applyOutputTransformPixel(
      xGuard,
      ot.drt,
      ot.target_display,
      ot.chroma_compression ?? 1.0,
      ot.highlight_desaturation ?? 1.05
    );
  }

  return {
    pixelsDisplay: outDisplay,
    sightStats,
    stage0bReport,
    solverSignals,
    adaptedCook,
  };
}

// ============================================================================
// 4. 114-Point Fingerprint & Mode B Color-DNA Card (`generateThumbnailHint`)
// ============================================================================

export function build114ProbePatchesAp1(): Vec3[] {
  const patches: Vec3[] = [];
  for (let i = 0; i < 16; i++) {
    const ev = -8 + (15 * i) / 15;
    const v = 0.18 * Math.pow(2, ev);
    patches.push([v, v, v]);
  }
  const lumas = [0.3, 0.5, 0.68, 0.84];
  const chromas = [0.06, 0.14];
  for (let hi = 0; hi < 11; hi++) {
    const h = (330 * hi) / 10;
    for (const L of lumas) {
      for (const C of chromas) {
        const ap1 = oklabToAp1(oklchToOklab([L, C, h]));
        patches.push([Math.max(1e-4, ap1[0]), Math.max(1e-4, ap1[1]), Math.max(1e-4, ap1[2])]);
      }
    }
  }
  for (const srgb of mstSrgbList()) {
    patches.push(rec709ToAp1(srgbToLinear(srgb)));
  }
  return patches;
}

export function generateThumbnailHintCpu(cook: CookRecipe): ThumbnailHint {
  const probeAp1 = build114ProbePatchesAp1();
  const res = evalCookCpu(probeAp1, cook, {
    inputSpace: 'AP1_linear',
    applyStage0B: false,
    applySolver: false,
    pointColorOnly: true,
  });
  const target = cook.pipeline.output_transform.target_display;
  const oklab114 = res.pixelsDisplay.map((d) =>
    linearSrgbToOklab(target.includes('sRGB') ? srgbToLinear(d) : bt1886ToLinear(d, 2.4))
  );
  const rampLuma = res.pixelsDisplay.slice(0, 16).map((d) => clamp(rec709Luma(d), 0, 1));
  const chromLch = oklab114.slice(16, 104).map((l) => oklabToOklch(l));
  const meanChroma = chromLch.reduce((s, x) => s + x[1], 0) / chromLch.length;

  let ma = 0;
  let mb = 0;
  for (const lch of chromLch) {
    ma += lch[1] * Math.cos(lch[2] * DEG2RAD);
    mb += lch[1] * Math.sin(lch[2] * DEG2RAD);
  }
  const midHue = Math.abs(ma) + Math.abs(mb) > 1e-6 ? modPos360(Math.atan2(mb, ma) * RAD2DEG) : 0;
  const emo = cook.intent.emotional_profile;

  let plateClass: RecommendedPlateClass = 'studio_editorial';
  if (meanChroma < 0.014 || cook.malleability_profile?.morph_compatibility_class === 'monochrome_bw') {
    plateClass = 'monochrome_contrast';
  } else if (emo.temperature_feel === 'split_warm_cool' || emo.temperature_feel === 'frigid') {
    plateClass = 'nocturnal_neon';
  } else if (emo.valence <= -0.2) {
    plateClass = 'chiaroscuro_noir';
  } else if (emo.temperature_feel === 'warm' || emo.temperature_feel === 'scorched' || (midHue >= 42 && midHue <= 82)) {
    plateClass = 'golden_portrait';
  } else {
    plateClass = 'high_dr_daylight';
  }

  const picks = [2, 56, 8, 108, 13];
  const swatches = picks.map((i) => oklab114[i]) as [Vec3, Vec3, Vec3, Vec3, Vec3];
  const hexes = swatches.map((s) => oklabToHex(s)) as [string, string, string, string, string];

  return {
    recommended_plate_class: plateClass,
    palette_oklab_5: swatches,
    palette_hex_5: hexes,
    palette_weights_5: [0.24, 0.18, 0.22, 0.2, 0.16],
    tone_sparkline_16: rampLuma,
    skin_safe_badge: cook.adaptation.skin_protection.enabled && cook.adaptation.skin_protection.mode !== 'creative_override_allowed',
    physical_tag: cook.pipeline.output_transform.drt.replace(/_/g, ' ').slice(0, 24),
  };
}

// ============================================================================
// 5. Gate G0.1 Golden Parity Runner (supports flexible golden_parity_1000.json shapes)
// ============================================================================

export function runGoldenParityCpu(
  golden: GoldenParityVector | Record<string, unknown>,
  fallbackRecipe?: CookRecipe
): ParityReport {
  const g = golden as Record<string, unknown>;
  const recipe = (g.recipe as CookRecipe | undefined) ?? fallbackRecipe;
  if (!recipe) {
    throw new Error('runGoldenParityCpu requires a recipe inside golden JSON or as fallbackRecipe.');
  }

  const inputSpace = (g.input_space as string | undefined) ?? 'ACES2065-1';
  const patchesIn = (g.patches_in ?? g.inputs_ap0 ?? g.inputs ?? []) as Vec3[];
  const expected = (g.patches_expected_srgb ?? g.expected_display ?? g.expected ?? []) as Vec3[];
  const skinMasks = g.skin_masks as number[] | undefined;
  const bgMasks = g.bg_masks as number[] | undefined;
  const tol = (g.tolerance_mean_de2000 as number | undefined) ?? 0.2;
  const applyStage0B = (g.apply_stage0b as boolean | undefined) ?? false;
  const applySolver = (g.apply_solver as boolean | undefined) ?? false;
  const pointColorOnly = (g.point_color_only as boolean | undefined) ?? !skinMasks;

  const masks: Record<string, number[]> | undefined =
    skinMasks || bgMasks
      ? {
          ...(skinMasks ? { mask_skin: skinMasks } : {}),
          ...(bgMasks ? { mask_background: bgMasks } : {}),
        }
      : undefined;

  const res = evalCookCpu(patchesIn, recipe, {
    inputSpace,
    masks,
    applyStage0B,
    applySolver,
    refineMasks: false,
    pointColorOnly,
  });

  const targetDisp = recipe.pipeline.output_transform.target_display;
  const des: number[] = [];
  const count = Math.min(res.pixelsDisplay.length, expected.length);
  for (let i = 0; i < count; i++) {
    des.push(deltaE2000Display(res.pixelsDisplay[i], expected[i], targetDisp));
  }
  des.sort((a, b) => a - b);
  const mean = count > 0 ? des.reduce((a, b) => a + b, 0) / count : 0;
  const p95 = count > 0 ? des[Math.min(count - 1, Math.floor(count * 0.95))] : 0;
  const max = count > 0 ? des[count - 1] : 0;

  return {
    backend: 'cpu_fallback',
    patch_count: count,
    mean_de2000: Number(mean.toFixed(5)),
    p95_de2000: Number(p95.toFixed(5)),
    max_de2000: Number(max.toFixed(5)),
    pass: count > 0 && mean < tol,
  };
}
