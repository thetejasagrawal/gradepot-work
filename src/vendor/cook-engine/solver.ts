/**
 * Gradepot `.cook` v0.1.1 — Stage 1 Active Color Sight, Stage 0B Sunset Lock,
 * Stage 3 Closed-Form Adaptive Solver, Feel Macros, Direct Semantic Play,
 * and Exact GPU Uniform Buffer Packer (`CookUniforms`).
 *
 * Bit-matched to `20-gradepot/engine/py/{sight,stage0b_balance,solver}.py`
 * and `src/shaders/look_nodes.wgsl`.
 * License: Apache-2.0
 */

import {
  ACESCCT_MID_GREY,
  ap1Luma,
  ap1RgbToCctMired,
  ap1ToOklab,
  ap1ToRec709,
  computeItaDeg,
  drtNameToCode,
  idtNameToCode,
  linearSrgbToCieLab,
  linearToAcescct1,
  modPos360,
  mstBucketFromIta,
  oklabToOklch,
  sigmoid,
  targetDisplayToCode,
  type IdtMetadata,
} from './color_math';
import { applySafeOverdrive, clamp, normalizeRows3x3 } from './morph';
import type {
  ActiveSightTelemetry,
  CookRecipe,
  DirectSemanticOverrides,
  FeelMacros,
  LookNode,
  Matrix3x3,
  SemanticLayerNode,
  SplitToneNode,
  ToneCurveNode,
  Vec3,
} from './types';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const TARGET_D60_MIRED = 1e6 / 6000;

export const DEFAULT_FEEL_MACROS: FeelMacros = {
  intensity: 1.0,
  mood_temp_mired: 0.0,
  mood_tint_duv: 0.0,
  shadow_weight: 0.0,
  highlight_rolloff: 0.0,
  print_density: 1.0,
  film_halation: 1.0,
  spectral_grain: 1.0,
  contrast_pivot_ev: 0.0,
  sunset_lock: 0.8,
  skin_magnet: 0.85,
};

export const DEFAULT_SEMANTIC_OVERRIDES: DirectSemanticOverrides = {
  skin_warmth_deg: 0.0,
  skin_richness_scale: 1.0,
  skin_sheen_lift: 0.0,
  bg_hue_shift_deg: 0.0,
  bg_exposure_ev: 0.0,
  bg_depth_separation: 0.0,
  bg_atmosphere_haze: 0.0,
  sky_density: 0.0,
};

export interface Stage0BReport {
  enabled: boolean;
  detected_regime: string;
  preserve_original_lighting_eff: number;
  bimodality_mired: number;
  g_intent: number;
  wb_lock: number;
  noir_protected: boolean;
  raw_ev_err: number;
  applied_ev: number;
  raw_mired_err: number;
  applied_mired: number;
}

export interface SolverSignals {
  exposure_pivot_delta_ev: number;
  wb_residual_mired: number;
  skin_hue_correction_deg: number;
  skin_chroma_scale: number;
  melanin_shadow_attenuation: number;
  melanin_shadow_luma_preserve: number;
  highlight_knee_scale: number;
  bg_separation_delta_ev: number;
  continuity_luma_delta_ev: number;
  adaptive_shoulder_boost: number;
  adaptive_shoulder_knee_mult: number;
  adaptive_toe_scale: number;
  adaptive_black_floor_delta: number;
  adaptive_bg_dark_guard: number;
  adaptive_shadow_lift: number;
  adaptive_shadow_gamma: number;
  adaptive_skin_lift_ev: number;
  adaptive_skin_chroma_mult: number;
  adaptive_contrast_delta: number;
  adaptive_pivot_cct: number;
  adaptive_density_delta: number;
  adaptive_sat_delta: number;
  adaptive_gamma_slope_delta: number;
}

function deepClone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (Math.abs(edge1 - edge0) < 1e-8) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function quantileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const pos = clamp(p, 0, 1) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(sorted.length - 1, lo + 1);
  const frac = pos - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

function medianOf(arr: number[]): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return quantileSorted(s, 0.5);
}

// ============================================================================
// 1. Stage 1: Dark-Scene-Safe Letterbox Detector & Fast Guided Filter (CPU)
// ============================================================================

export function detectLetterboxCrop(
  rgb01: Float32Array,
  width: number,
  height: number,
  lumaThresh = 0.015,
  stdThresh = 0.004,
  maxCropFrac = 0.25
): { top: number; bottom: number; left: number; right: number } {
  if (height < 16 || width < 16) return { top: 0, bottom: height, left: 0, right: width };

  const rowBar = new Uint8Array(height);
  for (let y = 0; y < height; y++) {
    let sum = 0;
    let sum2 = 0;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3;
      const l = (rgb01[idx] + rgb01[idx + 1] + rgb01[idx + 2]) / 3;
      sum += l;
      sum2 += l * l;
    }
    const mean = sum / width;
    const std = Math.sqrt(Math.max(0, sum2 / width - mean * mean));
    rowBar[y] = mean < lumaThresh && std < stdThresh ? 1 : 0;
  }

  const colBar = new Uint8Array(width);
  for (let x = 0; x < width; x++) {
    let sum = 0;
    let sum2 = 0;
    for (let y = 0; y < height; y++) {
      const idx = (y * width + x) * 3;
      const l = (rgb01[idx] + rgb01[idx + 1] + rgb01[idx + 2]) / 3;
      sum += l;
      sum2 += l * l;
    }
    const mean = sum / height;
    const std = Math.sqrt(Math.max(0, sum2 / height - mean * mean));
    colBar[x] = mean < lumaThresh && std < stdThresh ? 1 : 0;
  }

  const maxH = Math.floor(height * maxCropFrac);
  const maxW = Math.floor(width * maxCropFrac);
  let top = 0;
  while (top < maxH && rowBar[top]) top++;
  let bottom = height;
  while (height - bottom < maxH && bottom > top + 8 && rowBar[bottom - 1]) bottom--;
  let left = 0;
  while (left < maxW && colBar[left]) left++;
  let right = width;
  while (width - right < maxW && right > left + 8 && colBar[right - 1]) right--;

  if (Math.abs(top - (height - bottom)) > Math.max(4, Math.floor(0.06 * height))) {
    top = 0;
    bottom = height;
  }
  if (Math.abs(left - (width - right)) > Math.max(4, Math.floor(0.06 * width))) {
    left = 0;
    right = width;
  }
  return { top, bottom, left, right };
}

function boxBlurPlane(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const r = Math.max(1, Math.floor(radius));
  const tmp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);

  // Horizontal pass (O(1) running sum)
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      let cnt = 0;
      for (let dx = -r; dx <= r; dx++) {
        const sx = clamp(x + dx, 0, width - 1);
        acc += src[row + sx];
        cnt++;
      }
      tmp[row + x] = acc / cnt;
    }
  }
  // Vertical pass
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let acc = 0;
      let cnt = 0;
      for (let dy = -r; dy <= r; dy++) {
        const sy = clamp(y + dy, 0, height - 1);
        acc += tmp[sy * width + x];
        cnt++;
      }
      dst[y * width + x] = acc / cnt;
    }
  }
  return dst;
}

/** Separable He & Sun (2015) Fast Guided Filter × Continuous OKLab Product Gate + Rim Wrap Band. */
export function refineSemanticMaskZeroHaloCpu(
  ap1Rgb: Float32Array,
  coarseMask: Float32Array,
  width: number,
  height: number,
  radiusAt4k = 16,
  eps = 1e-3,
  colorSpillSigmaOklab = 0.085,
  rimWrapPxAt4k = 6.0
): { refined: Float32Array; rimBand: Float32Array } {
  const n = width * height;
  const scale = Math.max(width, height) / 2160;
  const rEff = Math.max(2, Math.round(radiusAt4k * Math.max(scale, 0.125)));

  const guide = new Float32Array(n);
  const labL = new Float32Array(n);
  const labA = new Float32Array(n);
  const labB = new Float32Array(n);
  const I2 = new Float32Array(n);
  const Ip = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const rgb: Vec3 = [Math.max(0, ap1Rgb[i * 3]), Math.max(0, ap1Rgb[i * 3 + 1]), Math.max(0, ap1Rgb[i * 3 + 2])];
    const g = clamp(linearToAcescct1(ap1Luma(rgb)), 0, 1);
    guide[i] = g;
    I2[i] = g * g;
    Ip[i] = g * coarseMask[i];
    const lab = ap1ToOklab(rgb);
    labL[i] = lab[0];
    labA[i] = lab[1];
    labB[i] = lab[2];
  }

  const meanI = boxBlurPlane(guide, width, height, rEff);
  const meanP = boxBlurPlane(coarseMask, width, height, rEff);
  const corrI = boxBlurPlane(I2, width, height, rEff);
  const corrIp = boxBlurPlane(Ip, width, height, rEff);

  const aArr = new Float32Array(n);
  const bArr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const varI = Math.max(0, corrI[i] - meanI[i] * meanI[i]);
    const covIp = corrIp[i] - meanI[i] * meanP[i];
    aArr[i] = covIp / (varI + Math.max(eps, 1e-5));
    bArr[i] = meanP[i] - aArr[i] * meanI[i];
  }
  const meanA = boxBlurPlane(aArr, width, height, rEff);
  const meanB = boxBlurPlane(bArr, width, height, rEff);

  const mGf = new Float32Array(n);
  const wFg = new Float32Array(n);
  const wBg = new Float32Array(n);
  const fgL = new Float32Array(n);
  const fgA = new Float32Array(n);
  const fgB = new Float32Array(n);
  const bgL = new Float32Array(n);
  const bgA = new Float32Array(n);
  const bgB = new Float32Array(n);
  const lowM = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const m = clamp(meanA[i] * guide[i] + meanB[i], 0, 1);
    mGf[i] = m;
    const wf = m * m;
    const wb = (1 - m) * (1 - m);
    wFg[i] = wf;
    wBg[i] = wb;
    fgL[i] = labL[i] * wf;
    fgA[i] = labA[i] * wf;
    fgB[i] = labB[i] * wf;
    bgL[i] = labL[i] * wb;
    bgA[i] = labA[i] * wb;
    bgB[i] = labB[i] * wb;
    lowM[i] = m < 0.15 ? 1 : 0;
  }

  const rProto = Math.max(rEff, 4);
  const denFg = boxBlurPlane(wFg, width, height, rProto);
  const denBg = boxBlurPlane(wBg, width, height, rProto);
  const muFgL = boxBlurPlane(fgL, width, height, rProto);
  const muFgA = boxBlurPlane(fgA, width, height, rProto);
  const muFgB = boxBlurPlane(fgB, width, height, rProto);
  const muBgL = boxBlurPlane(bgL, width, height, rProto);
  const muBgA = boxBlurPlane(bgA, width, height, rProto);
  const muBgB = boxBlurPlane(bgB, width, height, rProto);
  const nearEdgeBlur = boxBlurPlane(lowM, width, height, Math.max(3, rEff));

  const inv2Sig2 = 1 / (2 * Math.pow(Math.max(colorSpillSigmaOklab, 0.02), 2));
  const refined = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const df = Math.max(denFg[i], 1e-5);
    const db = Math.max(denBg[i], 1e-5);
    const dFg2 =
      Math.pow(labL[i] - muFgL[i] / df, 2) +
      Math.pow(labA[i] - muFgA[i] / df, 2) +
      Math.pow(labB[i] - muFgB[i] / df, 2);
    const dBg2 =
      Math.pow(labL[i] - muBgL[i] / db, 2) +
      Math.pow(labA[i] - muBgA[i] / db, 2) +
      Math.pow(labB[i] - muBgB[i] / db, 2);
    const pColorFg = sigmoid((-dFg2 + dBg2) * inv2Sig2);
    const m = mGf[i];
    const transition = clamp(8 * m * (1 - m), 0, 1);
    const nearEdge = nearEdgeBlur[i] > 0.02 ? 1 : 0;
    const edgeZone = clamp(Math.max(transition, nearEdge), 0, 1);
    refined[i] = clamp(m * (1 - edgeZone) + m * pColorFg * edgeZone, 0, 1);
  }

  const rRim = Math.max(1, Math.round(rimWrapPxAt4k * Math.max(scale, 0.25)));
  const blurRef = boxBlurPlane(refined, width, height, rRim);
  const rimBand = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    rimBand[i] = clamp(4 * refined[i] * (1 - blurRef[i]), 0, 1);
  }
  return { refined, rimBand };
}

// ============================================================================
// 2. Stage 1 Active Color Sight Telemetry Extractor (exact match to sight.py)
// ============================================================================

export function analyzeFrameAp1(
  ap1Pixels: Vec3[],
  options?: {
    width?: number;
    height?: number;
    skinMask?: ArrayLike<number>;
    bgMask?: ArrayLike<number>;
    subjectMask?: ArrayLike<number>;
    isDisplayReferred?: boolean;
  }
): ActiveSightTelemetry {
  const N = ap1Pixels.length;
  const width = options?.width ?? N;
  const height = options?.height ?? 1;
  const isDisp = options?.isDisplayReferred ?? false;

  const evs: number[] = new Array(N);
  const lumas: number[] = new Array(N);
  const mireds: number[] = new Array(N);
  const oklabs: Vec3[] = new Array(N);
  const oklchs: Vec3[] = new Array(N);
  const hist = new Array<number>(15).fill(0);
  const clipThresh = isDisp ? 0.95 : 12.0;
  const severeHiThresh = isDisp ? 2.2 : 3.0;
  let clippedCnt = 0;
  let severeHiCnt = 0;
  let shadowCrushCnt = 0;

  for (let i = 0; i < N; i++) {
    const p = ap1Pixels[i];
    const l = Math.max(ap1Luma(p), 1e-6);
    const ev = Math.log2(l / 0.18);
    lumas[i] = l;
    evs[i] = ev;
    const bin = Math.floor(ev + 7);
    if (bin >= 0 && bin < 15) hist[bin]++;
    const mx = Math.max(p[0], p[1], p[2]);
    if (mx >= clipThresh) clippedCnt++;
    if (mx >= severeHiThresh) severeHiCnt++;
    if (l < 0.008) shadowCrushCnt++;
    const [, mir] = ap1RgbToCctMired(p);
    mireds[i] = mir;
    const lab = ap1ToOklab([Math.max(0, p[0]), Math.max(0, p[1]), Math.max(0, p[2])]);
    oklabs[i] = lab;
    oklchs[i] = oklabToOklch(lab);
  }

  const evSorted = [...evs].sort((a, b) => a - b);
  const lumaSorted = [...lumas].sort((a, b) => a - b);
  const p05Ev = quantileSorted(evSorted, 0.005);
  const p15Ev = quantileSorted(evSorted, 0.15);
  const p50Ev = quantileSorted(evSorted, 0.5);
  const p85Ev = quantileSorted(evSorted, 0.85);
  const p95Ev = quantileSorted(evSorted, 0.95);
  const p995Ev = quantileSorted(evSorted, 0.995);
  const hiCut = quantileSorted(evSorted, 0.75);
  const hiTop = quantileSorted(evSorted, 0.98);
  const loBot = quantileSorted(evSorted, 0.05);
  const loCut = quantileSorted(evSorted, 0.35);
  const q88L = quantileSorted(lumaSorted, 0.88);
  const q995L = quantileSorted(lumaSorted, 0.995);

  const validMireds: number[] = [];
  const hiMireds: number[] = [];
  const loMireds: number[] = [];
  const hiWpMireds: number[] = [];
  const neuMireds: number[] = [];
  let litCnt = 0;
  for (let i = 0; i < N; i++) {
    if (lumas[i] > 0.005) validMireds.push(mireds[i]);
    if (evs[i] >= hiCut && evs[i] <= Math.max(hiTop, hiCut + 0.01) && lumas[i] > 0.01) hiMireds.push(mireds[i]);
    if (evs[i] >= loBot && evs[i] <= Math.max(loCut, loBot + 0.01) && lumas[i] > 0.003) loMireds.push(mireds[i]);
    if (lumas[i] >= Math.max(0.2, q88L) && lumas[i] <= Math.max(q995L, q88L + 0.01)) hiWpMireds.push(mireds[i]);
    if (lumas[i] > 0.04) {
      litCnt++;
      if (oklchs[i][1] < 0.04) neuMireds.push(mireds[i]);
    }
  }
  const sceneMired = validMireds.length > 0 ? medianOf(validMireds) : TARGET_D60_MIRED;
  const sceneCct = 1e6 / Math.max(sceneMired, 1);
  const miredHi = hiMireds.length > 0 ? medianOf(hiMireds) : sceneMired;
  const miredLo = loMireds.length > 0 ? medianOf(loMireds) : sceneMired;
  const bimodalityMired = hiMireds.length > 0 && loMireds.length > 0 ? Math.abs(miredHi - miredLo) : 0;
  const highlightMired = hiWpMireds.length >= 16 ? medianOf(hiWpMireds) : sceneMired;
  const neutralSurfaceFrac = neuMireds.length / Math.max(litCnt, 1);
  const neutralSurfaceMired = neuMireds.length >= 24 ? medianOf(neuMireds) : sceneMired;

  // Upper 35% sky stats
  let upperSkyChroma = 0;
  let upperSkyHue = 0;
  let upperSkyLumaRatio = 1.0;
  if (height >= 4 && width * height === N) {
    const topRows = Math.max(1, Math.floor(height * 0.35));
    const topN = topRows * width;
    const cs: number[] = [];
    const topL: number[] = [];
    const botL: number[] = [];
    let meanA = 0;
    let meanB = 0;
    for (let i = 0; i < topN; i++) {
      const c = oklchs[i][1];
      const rad = oklchs[i][2] * DEG2RAD;
      cs.push(c);
      topL.push(lumas[i]);
      meanA += c * Math.cos(rad);
      meanB += c * Math.sin(rad);
    }
    for (let i = (height - topRows) * width; i < N; i++) botL.push(lumas[i]);
    upperSkyChroma = medianOf(cs);
    upperSkyHue = Math.abs(meanA) + Math.abs(meanB) > 1e-6 ? modPos360(Math.atan2(meanB, meanA) * RAD2DEG) : 0;
    upperSkyLumaRatio = medianOf(topL) / Math.max(medianOf(botL), 1e-5);
  } else {
    upperSkyChroma = medianOf(oklchs.map((x) => x[1]));
    upperSkyHue = medianOf(oklchs.map((x) => x[2]));
  }

  // Skin telemetry
  let skinPresent = false;
  let skinCoverage = 0;
  let skinNativeHue = 62.0;
  let skinMedianChroma = 0.05;
  let skinMedianLumaEv = p50Ev;
  let skinItaDeg = 25.0;
  let skinMstBucket = 5;
  let skinMedianOklab: Vec3 = [0.6, 0.03, 0.04];

  if (options?.skinMask && options.skinMask.length === N) {
    const skinIdx: number[] = [];
    for (let i = 0; i < N; i++) {
      if (options.skinMask[i] > 0.5) skinIdx.push(i);
    }
    skinCoverage = skinIdx.length / Math.max(N, 1);
    if (skinIdx.length >= 4) {
      skinPresent = true;
      skinMedianOklab = [
        medianOf(skinIdx.map((i) => oklabs[i][0])),
        medianOf(skinIdx.map((i) => oklabs[i][1])),
        medianOf(skinIdx.map((i) => oklabs[i][2])),
      ];
      let sinSum = 0;
      let cosSum = 0;
      const itas: number[] = [];
      for (const i of skinIdx) {
        const rad = oklchs[i][2] * DEG2RAD;
        sinSum += Math.sin(rad);
        cosSum += Math.cos(rad);
        const sLin = ap1ToRec709(ap1Pixels[i]);
        const cLab = linearSrgbToCieLab([clamp(sLin[0], 0, 1), clamp(sLin[1], 0, 1), clamp(sLin[2], 0, 1)]);
        itas.push(computeItaDeg(cLab));
      }
      skinNativeHue = modPos360(Math.atan2(sinSum / skinIdx.length, cosSum / skinIdx.length) * RAD2DEG);
      skinMedianChroma = medianOf(skinIdx.map((i) => oklchs[i][1]));
      skinMedianLumaEv = medianOf(skinIdx.map((i) => evs[i]));
      skinItaDeg = medianOf(itas);
      skinMstBucket = mstBucketFromIta(skinItaDeg);
    }
  }

  let subjectKeyEv = p50Ev;
  if (options?.subjectMask && options.subjectMask.length === N) {
    const subEvs: number[] = [];
    for (let i = 0; i < N; i++) if (options.subjectMask[i] > 0.5) subEvs.push(evs[i]);
    if (subEvs.length >= 4) subjectKeyEv = medianOf(subEvs);
    else if (skinPresent) subjectKeyEv = skinMedianLumaEv;
  } else if (skinPresent) {
    subjectKeyEv = skinMedianLumaEv;
  }

  let bgKeyEv = p50Ev;
  let bgChromaOk = medianOf(oklchs.map((x) => x[1]));
  if (options?.bgMask && options.bgMask.length === N) {
    const bgEvs: number[] = [];
    const bgCs: number[] = [];
    for (let i = 0; i < N; i++) {
      if (options.bgMask[i] > 0.5) {
        bgEvs.push(evs[i]);
        bgCs.push(oklchs[i][1]);
      }
    }
    if (bgEvs.length >= 4) {
      bgKeyEv = medianOf(bgEvs);
      bgChromaOk = medianOf(bgCs);
    }
  }

  const histSum = Math.max(1, hist.reduce((a, b) => a + b, 0));
  return {
    subject_key_ev: subjectKeyEv,
    global_median_ev: p50Ev,
    p05_ev: p05Ev,
    p15_ev: p15Ev,
    p50_ev: p50Ev,
    p85_ev: p85Ev,
    p95_ev: p95Ev,
    p995_ev: p995Ev,
    highlight_headroom_ev: Math.max(0, p995Ev - p50Ev),
    clipped_highlight_pct: clippedCnt / Math.max(N, 1),
    severe_highlight_pct: severeHiCnt / Math.max(N, 1),
    shadow_crush_pct: shadowCrushCnt / Math.max(N, 1),
    histogram_log2_15: hist.map((c) => c / histSum),
    scene_cct_k: sceneCct,
    scene_mired: sceneMired,
    highlight_mired: highlightMired,
    neutral_surface_mired: neutralSurfaceMired,
    neutral_surface_frac: neutralSurfaceFrac,
    mired_hi: miredHi,
    mired_lo: miredLo,
    illuminant_bimodality_mired: bimodalityMired,
    upper_sky_chroma_ok: upperSkyChroma,
    upper_sky_hue_ok: upperSkyHue,
    upper_sky_luma_ratio: upperSkyLumaRatio,
    skin_present: skinPresent,
    skin_coverage: skinCoverage,
    skin_median_oklab: skinMedianOklab,
    skin_native_hue_deg: skinNativeHue,
    skin_median_chroma: skinMedianChroma,
    skin_median_luma_ev: skinMedianLumaEv,
    skin_ita_deg: skinItaDeg,
    skin_mst_bucket: skinMstBucket,
    bg_key_ev: bgKeyEv,
    bg_chroma_ok: bgChromaOk,
    is_display_referred: isDisp,
  };
}

// ============================================================================
// 3. Stage 0B Sunset Lock & Bounded Scene Balance (exact match to stage0b_balance.py)
// ============================================================================

export function computeStage0BBalance(
  cook: CookRecipe,
  sight: ActiveSightTelemetry,
  idtInfo: IdtMetadata,
  sunsetLockOverride?: number
): Stage0BReport {
  const auto = cook.normalization.auto_anchor;
  const s0b = cook.normalization.stage_0b_scene_balance ?? {
    enabled: auto.enabled,
    preserve_original_lighting: idtInfo.is_display_referred ? 0.8 : 0.3,
    illuminant_bimodality_threshold_mired: 45.0,
    exposure_rescue_ev_bounds: [-2.5, 2.5] as [number, number],
    wb_rescue_mired_bounds: [-120.0, 120.0] as [number, number],
    noir_key_preservation_floor_ev: -1.4,
  };

  if (!s0b.enabled) {
    return {
      enabled: false,
      detected_regime: idtInfo.detected_regime,
      preserve_original_lighting_eff: 1.0,
      bimodality_mired: sight.illuminant_bimodality_mired,
      g_intent: 1.0,
      wb_lock: 1.0,
      noir_protected: false,
      raw_ev_err: 0,
      applied_ev: 0,
      raw_mired_err: 0,
      applied_mired: 0,
    };
  }

  const isLogOrRaw = idtInfo.detected_regime === 'cinema_log' || idtInfo.detected_regime === 'linear_raw';
  const preserveCfg = sunsetLockOverride ?? s0b.preserve_original_lighting ?? (isLogOrRaw ? 0.3 : 0.8);
  const preserveEff = isLogOrRaw && preserveCfg < 0.95 && sunsetLockOverride === undefined ? Math.min(preserveCfg, 0.3) : preserveCfg;

  const biThresh = s0b.illuminant_bimodality_threshold_mired ?? 45.0;
  const [evLo, evHi] = s0b.exposure_rescue_ev_bounds ?? [-2.5, 2.5];
  const [wbLo, wbHi] = s0b.wb_rescue_mired_bounds ?? [-120, 120];
  const noirFloor = s0b.noir_key_preservation_floor_ev ?? -1.4;

  const bimodality = sight.illuminant_bimodality_mired;
  const sceneMired = sight.scene_mired;
  const upperChroma = sight.upper_sky_chroma_ok;
  const upperHue = sight.upper_sky_hue_ok;
  const keyEv = sight.subject_key_ev;
  const contrastSpanEv = sight.p95_ev - sight.p15_ev;

  const gBi = 1 / (1 + Math.exp(-(bimodality - biThresh) / 6));
  const hasSpatialSep = !isLogOrRaw && bimodality >= 10.0;
  const upperLumaRatio = sight.upper_sky_luma_ratio ?? 1.0;
  const isSunsetSky =
    hasSpatialSep && upperLumaRatio >= 2.2 && upperChroma >= 0.055 && upperHue >= 20 && upperHue <= 90 && sceneMired > 210;
  const isTwilightSky = hasSpatialSep && upperChroma >= 0.045 && upperHue >= 205 && upperHue <= 285 && sceneMired < 145;
  const gSky = isSunsetSky || isTwilightSky ? 0.96 : 0;
  const gIntent = Math.max(gBi, gSky);

  const wbLock = isLogOrRaw && gSky === 0 && bimodality < biThresh ? preserveEff : Math.max(preserveEff, gIntent);
  const targetCct = auto.white_balance_anchor.target_cct_kelvin ?? 5600;
  const targetMired = 1e6 / clamp(targetCct, 2000, 12000);
  const rawMiredErr = targetMired - sceneMired;
  const hiMiredErr = targetMired - (sight.highlight_mired ?? sceneMired);
  const sameSign = rawMiredErr * hiMiredErr > 0;
  const consensusMag = sameSign ? Math.min(Math.abs(rawMiredErr), Math.abs(hiMiredErr)) : 0;
  const neutralOk =
    (sight.neutral_surface_frac ?? 0) >= 0.06 &&
    Math.abs(targetMired - (sight.neutral_surface_mired ?? sceneMired)) <= 26.0;

  let appliedMired = 0;
  if (!sameSign || consensusMag < 48.0 || neutralOk) {
    appliedMired = 0;
  } else if (!isLogOrRaw && (consensusMag < 125.0 || bimodality >= 25.0 || (sight.shadow_crush_pct ?? 0) >= 0.35)) {
    appliedMired = 0;
  } else {
    const consensusErr = Math.sign(rawMiredErr) * consensusMag;
    appliedMired = clamp((1 - wbLock) * consensusErr, wbLo, wbHi);
  }

  const targetKeyEv = auto.exposure_anchor.target_key_ev ?? 0;
  const effKeyEv =
    isLogOrRaw && (sight.p85_ev > 1.6 || sight.p50_ev > targetKeyEv + 0.25)
      ? Math.max(keyEv, sight.p50_ev)
      : keyEv;
  const rawEvErr = targetKeyEv - effKeyEv;
  const sdrOverexpGate = smoothstep(0.06, 0.2, sight.severe_highlight_pct ?? 0);
  let noirProtected = false;
  let expCoupling = 0;

  if (!isLogOrRaw && keyEv <= noirFloor && (contrastSpanEv >= 2.2 || preserveEff >= 0.65)) {
    noirProtected = true;
    expCoupling = 0.06 * (1 - preserveEff);
  } else if (isLogOrRaw) {
    if (Math.abs(rawEvErr) <= 0.2) expCoupling = 0.0;
    else if (rawEvErr < 0) expCoupling = 0.7;
    else expCoupling = 0.95;
  } else {
    if (rawEvErr > 0) {
      expCoupling = sight.p95_ev < -0.5 && sight.p50_ev < -2.0 ? 0.55 * (1 - preserveEff) : 0.0;
    } else {
      expCoupling = 0.55 * (1 - preserveEff) * sdrOverexpGate;
    }
  }
  let appliedEv = clamp(expCoupling * rawEvErr, evLo, evHi);
  if (isLogOrRaw && appliedEv > 0) {
    const maxSafeLift = Math.max(0, 1.85 - sight.p95_ev);
    appliedEv = Math.min(appliedEv, maxSafeLift);
  }

  return {
    enabled: true,
    detected_regime: idtInfo.detected_regime,
    preserve_original_lighting_eff: preserveEff,
    bimodality_mired: bimodality,
    g_intent: gIntent,
    wb_lock: wbLock,
    noir_protected: noirProtected,
    raw_ev_err: rawEvErr,
    applied_ev: appliedEv,
    raw_mired_err: rawMiredErr,
    applied_mired: appliedMired,
  };
}

// ============================================================================
// 4. Stage 3 Closed-Form Adaptive Solver (exact match to solver.py)
// ============================================================================

export function computeSolverSignals(
  cook: CookRecipe,
  sight: ActiveSightTelemetry,
  stage0bReport?: Stage0BReport,
  continuityRefEv?: number,
  skinMagnetScale = 1.0
): SolverSignals {
  const adapt = cook.adaptation;
  if (adapt.solver_mode === 'strict_manual_lock') {
    return {
      exposure_pivot_delta_ev: 0,
      wb_residual_mired: 0,
      skin_hue_correction_deg: 0,
      skin_chroma_scale: 1,
      melanin_shadow_attenuation: 0,
      melanin_shadow_luma_preserve: 0,
      highlight_knee_scale: 1,
      bg_separation_delta_ev: 0,
      continuity_luma_delta_ev: 0,
      adaptive_shoulder_boost: 0,
      adaptive_shoulder_knee_mult: 1,
      adaptive_toe_scale: 1,
      adaptive_black_floor_delta: 0,
      adaptive_bg_dark_guard: 1,
      adaptive_shadow_lift: 0,
      adaptive_shadow_gamma: 0,
      adaptive_skin_lift_ev: 0,
      adaptive_skin_chroma_mult: 1,
      adaptive_contrast_delta: 0,
      adaptive_pivot_cct: 0.4136,
      adaptive_density_delta: 0,
      adaptive_sat_delta: 0,
      adaptive_gamma_slope_delta: 0,
    };
  }

  const regime = stage0bReport?.detected_regime ?? (sight.is_display_referred ? 'sdr_filmic' : 'linear_raw');
  const isSdr = regime === 'sdr_filmic';
  const severeHiPct = sight.severe_highlight_pct ?? 0;
  const shadowCrushPct = sight.shadow_crush_pct ?? 0;
  const contrastSpanMid = Math.max(0.1, sight.p85_ev - sight.p15_ev);

  // 1. Exposure pivot rule
  let expDelta = 0;
  const expRule = adapt.exposure_pivot_rule;
  if (expRule.enabled && !(stage0bReport && stage0bReport.noir_protected)) {
    const sigName = expRule.anchor_signal ?? 'subject_key_ev';
    let measuredEv =
      sigName === 'global_median_ev'
        ? sight.global_median_ev
        : sigName === 'skin_luma_ev'
          ? sight.skin_median_luma_ev
          : sight.subject_key_ev;
    const targetEv = cook.normalization.auto_anchor.exposure_anchor.target_key_ev ?? 0;
    if (!isSdr && (sight.p85_ev > 1.6 || sight.p50_ev > targetEv + 0.25)) {
      measuredEv = Math.max(measuredEv, sight.p50_ev);
    }
    const alreadyEv = stage0bReport?.applied_ev ?? 0;
    const err = targetEv - (measuredEv + alreadyEv);
    if (Math.abs(err) > expRule.deadband_ev) {
      const signedExcess = (Math.abs(err) - expRule.deadband_ev) * (err > 0 ? 1 : -1);
      expDelta = clamp(expRule.coupling_alpha * signedExcess, expRule.min_ev_clamp, expRule.max_ev_clamp);
      if (isSdr) {
        if (expDelta > 0) {
          if (sight.p95_ev < -0.5 && sight.p50_ev < -2.0) {
            const preserveEff = stage0bReport?.preserve_original_lighting_eff ?? 0.8;
            expDelta *= Math.max(0, 1 - preserveEff);
          } else {
            expDelta = 0;
          }
        } else {
          expDelta *= smoothstep(0.06, 0.2, severeHiPct);
        }
      } else if (expDelta > 0) {
        const maxSafeLift = Math.max(0, 1.85 - sight.p95_ev - Math.max(0, alreadyEv));
        expDelta = Math.min(expDelta, maxSafeLift);
      }
    }
  }

  // 2. Residual WB (strictly zero if Stage 0B white-patch consensus vetoed WB!)
  let wbResidual = 0;
  if (stage0bReport && Math.abs(stage0bReport.applied_mired) > 1e-2) {
    wbResidual = clamp(
      (1 - stage0bReport.wb_lock) * 0.25 * (stage0bReport.raw_mired_err - stage0bReport.applied_mired),
      -40,
      40
    );
  }

  // 3. Skin Protection & Melanin Shadow Guard (MST 1-10)
  const skinRule = adapt.skin_protection;
  let skinHueCorr = 0;
  let skinChromaScale = 1.0;
  let melaninAtten = 0;
  let melaninLumaPres = 0;
  const magnet = clamp(skinMagnetScale, 0, 1);

  if (skinRule.enabled && sight.skin_present && magnet > 1e-4) {
    const h0 = sight.skin_native_hue_deg;
    const [corLo, corHi] = skinRule.oklch_hue_corridor_deg;
    const maxDrift = skinRule.max_hue_drift_from_native_deg;
    const [cLo, cHi] = skinRule.chroma_ratio_bounds;
    const warmthBias = skinRule.user_creative_bias?.warmth_shift_deg ?? 0;
    const richnessBias = skinRule.user_creative_bias?.richness_chroma_scale ?? 1;

    let pull = 0;
    if (h0 < corLo) pull = Math.min(corLo - h0, maxDrift);
    else if (h0 > corHi) pull = -Math.min(h0 - corHi, maxDrift);
    skinHueCorr = clamp((pull + warmthBias) * magnet, -maxDrift, maxDrift);
    skinChromaScale = 1 + (clamp(richnessBias, cLo, cHi) - 1) * magnet;

    const msg = skinRule.melanin_shadow_guard;
    if (msg.enabled) {
      const depthT = smoothstep(msg.ita_threshold_deg, msg.ita_threshold_deg - 55, sight.skin_ita_deg);
      melaninAtten = clamp(depthT * msg.max_shadow_tint_attenuation * magnet, 0, 1);
      melaninLumaPres = clamp(depthT * msg.min_shadow_luma_lift_preservation * magnet, 0, 1);
    }
  }

  // 4. Highlight headroom rule + adaptive filmic shoulder knee & roll-off
  let hiKneeScale = 1.0;
  let adaptiveShoulderBoost = 0.0;
  let adaptiveShoulderKneeMult = 1.0;
  const hiRule = adapt.highlight_headroom_rule;
  if (hiRule.enabled) {
    const effKnee = clamp(
      sight.highlight_headroom_ev - hiRule.clip_safety_margin_ev,
      hiRule.min_shoulder_knee_ev,
      hiRule.max_shoulder_knee_ev
    );
    hiKneeScale = clamp(effKnee / 3.2, 0.35, 1.85);
    const p995Ev = sight.p995_ev ?? sight.p95_ev;
    const hiPressure = Math.max(
      smoothstep(1.5, 3.3, sight.p95_ev),
      0.75 * smoothstep(2.8, 3.95, p995Ev),
      smoothstep(0.008, 0.14, severeHiPct)
    );
    adaptiveShoulderBoost = 0.55 * hiPressure;
    adaptiveShoulderKneeMult = 1.0 - 0.55 * hiPressure;
  }

  // 5. Background separation & dark-night protection (portrait 3D pop; never crush pitch-dark night!)
  const skinEv = sight.skin_median_luma_ev ?? sight.p50_ev;
  const hasLitPortrait = sight.skin_coverage >= 0.012 && sight.skin_coverage <= 0.45 && skinEv > -1.4;
  const p50Dark = hasLitPortrait ? 0.0 : smoothstep(-1.8, -2.6, sight.p50_ev);
  const bgDarkGuard = 1.0 - Math.max(smoothstep(0.22, 0.45, shadowCrushPct), p50Dark);
  const bgSubjectGate = sight.skin_coverage >= 0.012 && sight.skin_coverage <= 0.65 ? 1.0 : 0.0;
  const bgOpacityGate = bgDarkGuard * bgSubjectGate;

  let bgDelta = 0;
  const bgRule = adapt.background_separation_rule;
  if (bgRule.enabled && sight.skin_coverage >= 0.012 && sight.skin_coverage <= 0.42 && shadowCrushPct < 0.22) {
    const actualSep = sight.bg_key_ev - sight.subject_key_ev;
    const backlitExtra = 0.07 * smoothstep(0.25, 2.0, actualSep);
    bgDelta = clamp(-(0.11 + backlitExtra) * bgDarkGuard, -0.18, 0.0);
  }

  // 6. Night / Deep-Shadow Toe Relief & High-DR Backlit Shadow Fill (strictly anchored obsidian blacks!)
  const darkT = smoothstep(0.18, 0.6, shadowCrushPct);
  const contrastSpanFull = Math.max(0.1, sight.p95_ev - sight.p15_ev);
  const backlitT =
    smoothstep(4.6, 7.2, contrastSpanFull) *
    smoothstep(2.0, 3.0, sight.p95_ev) *
    smoothstep(-0.4, -1.6, sight.p50_ev);
  const nightLitT = smoothstep(0.3, 0.6, shadowCrushPct) * smoothstep(-0.5, 0.8, sight.p95_ev);

  const adaptiveToeScale = 1.0 + 0.7 * darkT + 0.25 * backlitT;
  const adaptiveBlackFloorDelta = Math.min(0.0045, 0.004 * darkT + 0.002 * backlitT);
  const adaptiveShadowLift = 0.007 * nightLitT + 0.003 * backlitT;
  const adaptiveShadowGamma = 0.08 * nightLitT + 0.055 * backlitT;

  // 7. Portrait Zero-Halo Skin Radiance
  let adaptiveSkinLiftEv = 0.0;
  let adaptiveSkinChromaMult = 1.0;
  if (sight.skin_coverage >= 0.012 && sight.skin_coverage <= 0.42 && sight.skin_present) {
    const brightTaper = 1.0 - smoothstep(0.65, 1.4, skinEv);
    const shadowSkinBoost = smoothstep(-0.2, -2.0, skinEv);
    adaptiveSkinLiftEv = clamp((0.12 + 0.09 * shadowSkinBoost) * brightTaper, 0.0, 0.22);
    adaptiveSkinChromaMult = 1.0 + 0.035 * brightTaper;
  }

  // 8. Mid-Span & Flat/Hazy Scene Pivot-Centered Micro-Contrast & Subtractive Density
  const flatT =
    smoothstep(4.9, 1.2, contrastSpanMid) *
    (1 - smoothstep(0.1, 0.24, shadowCrushPct)) *
    (1 - smoothstep(0.06, 0.18, severeHiPct));
  const adaptiveContrastDelta = 0.15 * flatT;
  const adaptiveDensityDelta = 0.13 * flatT;
  const adaptiveSatDelta = 0.08 * flatT;
  const adaptiveGammaSlopeDelta = 0.06 * flatT;
  const sceneMedCct = clamp(linearToAcescct1(0.18 * Math.pow(2, clamp(sight.p50_ev, -2.5, 2.5))), 0.28, 0.58);
  const adaptivePivotCct = 0.4136 + (sceneMedCct - 0.4136) * (0.65 * flatT);

  // 9. Continuity solver
  let contDelta = 0;
  const contRule = adapt.continuity_solver;
  if (contRule.enabled && continuityRefEv !== undefined) {
    const maxD = contRule.max_intershot_luma_delta_ev;
    const wExp = contRule.match_weight_exposure ?? 0.85;
    contDelta = clamp(wExp * (continuityRefEv - sight.subject_key_ev), -maxD, maxD);
  }

  return {
    exposure_pivot_delta_ev: expDelta,
    wb_residual_mired: wbResidual,
    skin_hue_correction_deg: skinHueCorr,
    skin_chroma_scale: skinChromaScale,
    melanin_shadow_attenuation: melaninAtten,
    melanin_shadow_luma_preserve: melaninLumaPres,
    highlight_knee_scale: hiKneeScale,
    bg_separation_delta_ev: bgDelta,
    continuity_luma_delta_ev: contDelta,
    adaptive_shoulder_boost: adaptiveShoulderBoost,
    adaptive_shoulder_knee_mult: adaptiveShoulderKneeMult,
    adaptive_toe_scale: adaptiveToeScale,
    adaptive_black_floor_delta: adaptiveBlackFloorDelta,
    adaptive_bg_dark_guard: bgOpacityGate,
    adaptive_shadow_lift: adaptiveShadowLift,
    adaptive_shadow_gamma: adaptiveShadowGamma,
    adaptive_skin_lift_ev: adaptiveSkinLiftEv,
    adaptive_skin_chroma_mult: adaptiveSkinChromaMult,
    adaptive_contrast_delta: adaptiveContrastDelta,
    adaptive_pivot_cct: adaptivePivotCct,
    adaptive_density_delta: adaptiveDensityDelta,
    adaptive_sat_delta: adaptiveSatDelta,
    adaptive_gamma_slope_delta: adaptiveGammaSlopeDelta,
  };
}

function setNodeParamPath(
  node: LookNode,
  paramPath: string,
  value: number,
  mode: 'add' | 'mul' | 'set',
  bounds?: [number, number]
): void {
  const parts = paramPath.split('.');
  let target: Record<string, unknown> = node as unknown as Record<string, unknown>;
  for (let i = 0; i < parts.length - 1; i++) {
    const next = target[parts[i]];
    if (typeof next !== 'object' || next === null) return;
    target = next as Record<string, unknown>;
  }
  const leaf = parts[parts.length - 1];
  const base = typeof target[leaf] === 'number' ? (target[leaf] as number) : 0;
  let nextVal = mode === 'mul' ? base * value : mode === 'set' ? value : base + value;
  if (bounds) nextVal = clamp(nextVal, bounds[0], bounds[1]);
  target[leaf] = nextVal;
}

const MUL_SIGNALS = new Set(['skin_chroma_scale', 'highlight_knee_scale']);
const OVERRIDE_SIGNALS = new Set(['melanin_shadow_attenuation', 'melanin_shadow_luma_preserve']);

export function bindSolverToRecipe(
  cook: CookRecipe,
  signals: Partial<SolverSignals>,
  playValues?: Record<string, number>
): CookRecipe {
  const adapted = deepClone(cook);
  const byId = new Map<string, LookNode>(adapted.graph.nodes.map((n) => [n.id, n]));

  if (playValues && adapted.graph.play_controls) {
    for (const ctrl of adapted.graph.play_controls) {
      if (!(ctrl.id in playValues)) continue;
      const v = clamp(playValues[ctrl.id], ctrl.min, ctrl.max);
      for (const b of ctrl.bindings) {
        const node = byId.get(b.node_id);
        if (!node) continue;
        setNodeParamPath(node, b.param_path, v * b.scale + (b.offset ?? 0), 'set');
      }
    }
  }

  for (const node of adapted.graph.nodes) {
    if (!node.adaptive_bindings) continue;
    for (const b of node.adaptive_bindings) {
      const sigVal = signals[b.solver_signal];
      if (sigVal === undefined) continue;
      if (MUL_SIGNALS.has(b.solver_signal)) {
        const eff = 1 + b.gain * (sigVal - 1);
        setNodeParamPath(node, b.param_path, eff, 'mul', b.clamp);
      } else if (OVERRIDE_SIGNALS.has(b.solver_signal)) {
        const leaf = b.param_path.split('.').pop() ?? '';
        const paramsObj = node.params as Record<string, unknown>;
        const cur = typeof paramsObj[leaf] === 'number' ? (paramsObj[leaf] as number) : 0;
        setNodeParamPath(node, b.param_path, Math.max(cur, b.gain * sigVal), 'set', b.clamp);
      } else {
        setNodeParamPath(node, b.param_path, b.gain * sigVal, 'add', b.clamp);
      }
    }
  }
  // 3. Universal Pure-Optics DI Craft Adaptation (exact mirror of solver.py)
  if (Object.keys(signals).length > 0) {
    const shBoost = signals.adaptive_shoulder_boost ?? 0;
    const shKneeMult = signals.adaptive_shoulder_knee_mult ?? 1;
    const toeScale = signals.adaptive_toe_scale ?? 1;
    const bfDelta = signals.adaptive_black_floor_delta ?? 0;
    const bgDarkGuard = signals.adaptive_bg_dark_guard ?? 1;
    const shLift = signals.adaptive_shadow_lift ?? 0;
    const shGamma = signals.adaptive_shadow_gamma ?? 0;
    const skinLift = signals.adaptive_skin_lift_ev ?? 0;
    const skinCMult = signals.adaptive_skin_chroma_mult ?? 1;
    const cDelta = signals.adaptive_contrast_delta ?? 0;
    const pivCct = signals.adaptive_pivot_cct ?? 0.4136;
    const dDelta = signals.adaptive_density_delta ?? 0;
    const sDelta = signals.adaptive_sat_delta ?? 0;
    const gsDelta = signals.adaptive_gamma_slope_delta ?? 0;
    const bgDelta = signals.bg_separation_delta_ev ?? 0;

    const isBwRecipe = adapted.malleability_profile?.morph_compatibility_class === 'monochrome_bw';
    let hasBgNode = false;
    let skinNodeIdx = -1;

    for (let idxN = 0; idxN < adapted.graph.nodes.length; idxN++) {
      const node = adapted.graph.nodes[idxN];
      if (!node.enabled) continue;
      if (node.type === 'tone_curve' && (node.params.curve_model ?? 'parametric_hd') === 'parametric_hd') {
        if (shKneeMult < 0.999) {
          node.params.shoulder_knee_ev = clamp((node.params.shoulder_knee_ev ?? 3.2) * shKneeMult, 1.15, 6.0);
        }
        if (shBoost > 1e-4) {
          node.params.shoulder_strength = clamp((node.params.shoulder_strength ?? 0.5) + shBoost, 0, 1.55);
        }
        if (toeScale > 1.001) {
          node.params.toe_strength = clamp((node.params.toe_strength ?? 0.35) * toeScale, 0.05, 1.65);
        }
        if (bfDelta > 1e-5) {
          node.params.black_floor_cct = clamp((node.params.black_floor_cct ?? 0.06) + bfDelta, 0, 0.14);
        }
        if (gsDelta > 1e-4) {
          node.params.gamma_slope = clamp((node.params.gamma_slope ?? 1.0) + gsDelta, 0.7, 1.45);
        }
      } else if (node.type === 'optical_halation' && shBoost > 0.2) {
        const halT = clamp((shBoost - 0.2) / 0.35, 0, 1);
        node.params.strength = (node.params.strength ?? 0.25) * (1 - 0.45 * halT);
      } else if (node.type === 'primary_exposure_balance') {
        if (cDelta > 1e-4) {
          node.params.contrast = clamp((node.params.contrast ?? 1.0) + cDelta, 0.6, 1.55);
          const basePiv = node.params.pivot_cct ?? 0.4136;
          node.params.pivot_cct = clamp(basePiv + 0.5 * (pivCct - basePiv), 0.28, 0.58);
        }
        if (shLift > 1e-5) {
          const lift = node.params.lift_rgb ?? [0, 0, 0];
          node.params.lift_rgb = [
            clamp(lift[0] + shLift, -0.08, 0.08),
            clamp(lift[1] + shLift, -0.08, 0.08),
            clamp(lift[2] + shLift, -0.08, 0.08),
          ];
        }
        if (shGamma > 1e-4) {
          const gam = node.params.gamma_rgb ?? [1, 1, 1];
          node.params.gamma_rgb = [
            clamp(gam[0] + shGamma, 0.75, 1.3),
            clamp(gam[1] + shGamma, 0.75, 1.3),
            clamp(gam[2] + shGamma, 0.75, 1.3),
          ];
        }
      } else if (node.type === 'subtractive_saturation' && (dDelta > 1e-4 || sDelta > 1e-4)) {
        const gSat = node.params.global_sat ?? 1.0;
        if (!isBwRecipe && gSat >= 0.25) {
          node.params.density_weight = clamp((node.params.density_weight ?? 0.25) + dDelta, 0, 0.75);
          node.params.global_sat = clamp(gSat + sDelta, 0, 1.65);
        }
      } else if (node.type === 'semantic_layer') {
        const mref = node.mask_ref ?? node.params.target_mask_ref;
        if (mref === 'mask_background') {
          hasBgNode = true;
          if (bgDarkGuard < 0.999) {
            node.opacity = (node.opacity ?? 1.0) * bgDarkGuard;
          }
        } else if (mref === 'mask_skin') {
          skinNodeIdx = idxN;
          if (skinLift > 1e-4) {
            node.params.exposure_ev = clamp((node.params.exposure_ev ?? 0.0) + skinLift, -0.35, 0.32);
          }
          if (!isBwRecipe && skinCMult > 1.001) {
            node.params.oklch_chroma_scale = clamp((node.params.oklch_chroma_scale ?? 1.0) * skinCMult, 0.85, 1.16);
          }
        }
      }
    }

    if (!hasBgNode && bgDelta < -0.02) {
      const bgNode: SemanticLayerNode = {
        id: 'node_adaptive_bg_sep',
        stage: 'semantic',
        operator_class: 'semantic_mask',
        type: 'semantic_layer',
        label: 'Adaptive Portrait Background Separation',
        enabled: true,
        opacity: 1.0,
        blend_mode: 'normal',
        working_space_override: 'OKLCH',
        mask_ref: 'mask_background',
        rationale: 'Gently separates background key behind a detected portrait subject.',
        params: {
          target_mask_ref: 'mask_background',
          exposure_ev: bgDelta,
          contrast: 1.0,
          oklch_hue_shift_deg: 0.0,
          oklch_chroma_scale: 1.0,
        },
      };
      if (skinNodeIdx >= 0) {
        adapted.graph.nodes.splice(skinNodeIdx, 0, bgNode);
      } else {
        adapted.graph.nodes.push(bgNode);
      }
    }
  }
  return adapted;
}

// ============================================================================
// 5. Tactile Feel Macros & Direct Semantic Play Applicators
// ============================================================================

export function applyFeelMacrosAndSemantics(
  recipe: CookRecipe,
  macros: Partial<FeelMacros> = {},
  semantics: Partial<DirectSemanticOverrides> = {}
): CookRecipe {
  const m: FeelMacros = { ...DEFAULT_FEEL_MACROS, ...macros };
  const s: DirectSemanticOverrides = { ...DEFAULT_SEMANTIC_OVERRIDES, ...semantics };

  // Step 1: Safe 0-200% overdrive first
  const out = applySafeOverdrive(recipe, m.intensity);

  // Step 2: Update Sunset Lock default on recipe
  if (out.normalization.stage_0b_scene_balance) {
    out.normalization.stage_0b_scene_balance.preserve_original_lighting = clamp(m.sunset_lock, 0, 1);
  }
  if (out.malleability_profile) {
    out.malleability_profile.sunset_lock_default = clamp(m.sunset_lock, 0, 1);
    out.malleability_profile.skin_magnet_default = clamp(m.skin_magnet, 0, 1);
  }

  // Step 3: Apply macro deltas onto existing nodes
  for (const node of out.graph.nodes) {
    if (!node.enabled) continue;
    if (node.type === 'primary_exposure_balance') {
      node.params.temp_mired = clamp((node.params.temp_mired ?? 0) + m.mood_temp_mired, -300, 300);
      node.params.tint_duv = clamp((node.params.tint_duv ?? 0) + m.mood_tint_duv, -0.05, 0.05);
      node.params.pivot_cct = clamp(node.params.pivot_cct + m.contrast_pivot_ev * 0.057, 0.05, 0.95);
      if (Math.abs(m.shadow_weight) > 1e-4) {
        const lift = node.params.lift_rgb ?? [0, 0, 0];
        const dl = -m.shadow_weight * 0.06;
        node.params.lift_rgb = [lift[0] + dl, lift[1] + dl, lift[2] + dl];
      }
    } else if (node.type === 'tone_curve' && m.highlight_rolloff > 1e-4) {
      node.params.shoulder_strength = clamp((node.params.shoulder_strength ?? 0.35) + m.highlight_rolloff * 0.8, 0, 2);
    } else if (node.type === 'subtractive_saturation') {
      node.params.density_weight = clamp(node.params.density_weight * m.print_density, 0, 1.5);
    } else if (node.type === 'film_negative_print') {
      node.params.print_gamma = clamp(node.params.print_gamma * (0.85 + 0.15 * m.print_density), 0.8, 4.2);
    } else if (node.type === 'optical_halation') {
      node.params.strength = clamp(node.params.strength * m.film_halation, 0, 2.0);
    } else if (node.type === 'spectral_grain') {
      node.params.amount = clamp(node.params.amount * m.spectral_grain, 0, 1.5);
    }
  }

  // Step 4: Apply Direct Semantic Play overrides (create semantic layer cleanly if needed)
  const hasSkinEdits =
    Math.abs(s.skin_warmth_deg) > 1e-4 || Math.abs(s.skin_richness_scale - 1) > 1e-4 || Math.abs(s.skin_sheen_lift) > 1e-4;
  if (hasSkinEdits) {
    let skinNode = out.graph.nodes.find(
      (n): n is SemanticLayerNode => n.type === 'semantic_layer' && n.params.target_mask_ref === 'mask_skin'
    );
    if (!skinNode) {
      skinNode = {
        id: 'node_skin_play_override',
        stage: 'semantic',
        operator_class: 'semantic_mask',
        type: 'semantic_layer',
        label: 'Direct Semantic Skin Play',
        enabled: true,
        opacity: 1.0,
        mask_ref: 'mask_skin',
        rationale: 'Direct semantic skin warmth/richness/sheen sculpting inside human skin corridor.',
        params: { target_mask_ref: 'mask_skin' },
      };
      out.graph.nodes.push(skinNode);
    }
    skinNode.params.oklch_hue_shift_deg = clamp((skinNode.params.oklch_hue_shift_deg ?? 0) + s.skin_warmth_deg, -180, 180);
    skinNode.params.oklch_chroma_scale = clamp((skinNode.params.oklch_chroma_scale ?? 1) * s.skin_richness_scale, 0, 2.5);
    skinNode.params.skin_sheen_specularity = clamp((skinNode.params.skin_sheen_specularity ?? 0) + s.skin_sheen_lift, -0.5, 0.5);
  }

  const hasBgEdits =
    Math.abs(s.bg_hue_shift_deg) > 1e-4 ||
    Math.abs(s.bg_exposure_ev) > 1e-4 ||
    Math.abs(s.bg_depth_separation) > 1e-4 ||
    Math.abs(s.bg_atmosphere_haze) > 1e-4;
  if (hasBgEdits) {
    let bgNode = out.graph.nodes.find(
      (n): n is SemanticLayerNode => n.type === 'semantic_layer' && n.params.target_mask_ref === 'mask_background'
    );
    if (!bgNode) {
      bgNode = {
        id: 'node_bg_play_override',
        stage: 'semantic',
        operator_class: 'semantic_mask',
        type: 'semantic_layer',
        label: 'Direct Semantic Background Play',
        enabled: true,
        opacity: 1.0,
        mask_ref: 'mask_background',
        rationale: 'Direct semantic background atmosphere & hue sculpting with rim-light wrap.',
        params: { target_mask_ref: 'mask_background' },
      };
      out.graph.nodes.push(bgNode);
    }
    bgNode.params.oklch_hue_shift_deg = clamp((bgNode.params.oklch_hue_shift_deg ?? 0) + s.bg_hue_shift_deg, -180, 180);
    bgNode.params.exposure_ev = clamp((bgNode.params.exposure_ev ?? 0) + s.bg_exposure_ev, -4, 4);
    bgNode.params.depth_separation_contrast = clamp((bgNode.params.depth_separation_contrast ?? 0) + s.bg_depth_separation, -1, 1);
    bgNode.params.atmosphere_haze = clamp((bgNode.params.atmosphere_haze ?? 0) + s.bg_atmosphere_haze, 0, 1);
  }

  return out;
}

// ============================================================================
// 6. Exact Byte-Aligned GPU Uniform Buffer Packer (`CookUniforms` in look_nodes.wgsl)
// ============================================================================

/** Total size of `CookUniforms` in bytes: 97 vec4s * 16 bytes = 1552 bytes. */
export const COOK_UNIFORMS_VEC4_COUNT = 97;
export const COOK_UNIFORMS_BYTE_SIZE = COOK_UNIFORMS_VEC4_COUNT * 16;

export interface PackUniformsOptions {
  width: number;
  height: number;
  inputSpace?: string;
  stage0bEv?: number;
  stage0bMired?: number;
  skyDensity?: number;
  splitWipeX?: number;
  frameSeed?: number;
  pointColorOnly?: boolean;
}

export function packCookUniforms(cook: CookRecipe, opts: PackUniformsOptions): ArrayBuffer {
  const buf = new ArrayBuffer(COOK_UNIFORMS_BYTE_SIZE);
  const u32 = new Uint32Array(buf);
  const f32 = new Float32Array(buf);

  const setU4 = (vecIdx: number, x: number, y: number, z: number, w: number) => {
    const o = vecIdx * 4;
    u32[o] = x >>> 0;
    u32[o + 1] = y >>> 0;
    u32[o + 2] = z >>> 0;
    u32[o + 3] = w >>> 0;
  };
  const setF4 = (vecIdx: number, x: number, y: number, z: number, w: number) => {
    const o = vecIdx * 4;
    f32[o] = x;
    f32[o + 1] = y;
    f32[o + 2] = z;
    f32[o + 3] = w;
  };

  // Defaults
  const idtCode = idtNameToCode(opts.inputSpace ?? cook.normalization.default_idt);
  const drtCode = drtNameToCode(cook.pipeline.output_transform.drt);
  const dispCode = targetDisplayToCode(cook.pipeline.output_transform.target_display);
  const maxLift = cook.normalization.display_referred_fallback.max_inverse_lift_ev ?? 1.5;

  // Build opcode sequence matching exact `cook.graph.nodes` order
  const opcodes: number[] = [];
  let toneIsSpline = 0;
  let glutIsOklch = 0;

  let opPrimary = 0, opTone = 0, opFilm = 0, opMat = 0, opTetra = 0, opSubsat = 0, opSplit = 0;
  let opHsl = 0, opGlut = 0, glutCount = 0, opSkin = 0, opBg = 0, opHalo = 0, opBloom = 0, opGrain = 0, opVig = 0;
  let splitBlendMode = 0;

  // Initialize neutral values for all structs (exact indices 9..96 matching look_nodes.wgsl)
  setF4(9, 0, 1, ACESCCT_MID_GREY, 0); // primary_a
  setF4(11, 0, 0, 0, 0); // lift_rgb
  setF4(12, 1, 1, 1, 0); // gamma_rgb
  setF4(13, 1, 1, 1, 0); // gain_rgb
  setF4(14, 0, 0, 0, 0); // offset_rgb
  setF4(15, 0.35, 2.5, 0.45, 3.2); // tone_hd_a
  setF4(16, 1.0, 0.05, 0.98, 2); // tone_hd_b
  setF4(25, 1, 0, 0, 0); setF4(26, 0, 1, 0, 0); setF4(27, 0, 0, 1, 0); // film matrix
  setF4(28, 1, 1, 1, 2.4); setF4(29, 0.005, 0.006, 0.008, 3.4); setF4(30, 0.15, 0, 0, 0);
  setF4(31, 1, 0, 0, 0); setF4(32, 0, 1, 0, 0); setF4(33, 0, 0, 1, 0); // color_matrix_3x3
  setF4(34, 1, 0, 0, 0); setF4(35, 1, 1, 0, 0); setF4(36, 0, 1, 0, 0); setF4(37, 0, 1, 1, 0);
  setF4(38, 0, 0, 1, 0); setF4(39, 1, 0, 1, 0); setF4(40, 0, 0, 0, 0); setF4(41, 1, 1, 1, 0);
  setF4(42, 1, 0, 0, 0); setF4(43, 1, 1, 1, 1); setF4(44, 1, 1, 0, 0); // subsat
  setF4(45, 0, 0, 0, 0); setF4(46, 0, 0, 0.43, 0.3); setF4(47, 0.7, 0, 0, 0); // split
  setU4(48, 0, 0, 0, 0); // hsl_counts
  for (let k = 0; k < 8; k++) {
    setF4(61 + k, 0, 0, 0, 0);
    setF4(69 + k, 0.1, 0.1, 0.1, 0);
    setF4(77 + k, 0, 0, 0, 0);
  }
  setF4(85, 0, 1, 0, 0); setF4(86, 0, 1, 0, 0); setF4(87, 0, 0, 0, 0); // skin
  setF4(88, 0, 1, 0, 0); setF4(89, 0, 1, 0, 0); setF4(90, 0, 0.18, 0, opts.skyDensity ?? 0); // bg
  setF4(91, 1.25, 0, 4, 0); setF4(92, 1, 0.24, 0.06, 0.2);
  setF4(93, 1.0, 0, 0, 0); setF4(94, 0, 0.25, 0, 0); setF4(95, 0.5, 1.0, 0.3, 0);
  setF4(96, 0, 0.6, 0.8, 0);

  const bgSpec = cook.sight_requirements.semantic_masks.find((m) => m.id === 'mask_background');
  const rimStr = bgSpec?.rim_wrap_strength ?? 0.18;

  for (const node of cook.graph.nodes) {
    if (!node.enabled || node.opacity <= 1e-4) continue;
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

    switch (node.type) {
      case 'primary_exposure_balance': {
        opcodes.push(1);
        opPrimary = node.opacity;
        const p = node.params;
        setF4(9, p.exposure_ev, p.contrast, p.pivot_cct, p.temp_mired ?? 0);
        const l = p.lift_rgb ?? [0, 0, 0];
        const g = p.gamma_rgb ?? [1, 1, 1];
        const ga = p.gain_rgb ?? [1, 1, 1];
        const o = p.offset_rgb ?? [0, 0, 0];
        setF4(10, p.tint_duv ?? 0, opPrimary, opTone, opFilm);
        setF4(11, l[0], l[1], l[2], opMat);
        setF4(12, g[0], g[1], g[2], opTetra);
        setF4(13, ga[0], ga[1], ga[2], opSubsat);
        setF4(14, o[0], o[1], o[2], opSplit);
        break;
      }
      case 'tone_curve': {
        opcodes.push(2);
        opTone = node.opacity;
        const p = node.params;
        if (p.curve_model === 'monotonic_spline_cct' && p.spline_luma && p.spline_luma.length >= 2) {
          toneIsSpline = 1;
          const pts = [...p.spline_luma].sort((a, b) => a[0] - b[0]).slice(0, 16);
          setF4(16, p.gamma_slope ?? 1, p.black_floor_cct ?? 0.05, p.white_ceiling_cct ?? 0.98, pts.length);
          for (let i = 0; i < 16; i++) {
            const pt = pts[Math.min(i, pts.length - 1)];
            f32[(17 + Math.floor(i / 4)) * 4 + (i % 4)] = pt[0];
            f32[(21 + Math.floor(i / 4)) * 4 + (i % 4)] = pt[1];
          }
        } else {
          toneIsSpline = 0;
          setF4(15, p.toe_strength ?? 0.35, p.toe_length_ev ?? 2.5, p.shoulder_strength ?? 0.45, p.shoulder_knee_ev ?? 3.2);
          setF4(16, p.gamma_slope ?? 1.0, p.black_floor_cct ?? 0.05, p.white_ceiling_cct ?? 0.98, 2);
        }
        break;
      }
      case 'film_negative_print': {
        opcodes.push(3);
        opFilm = node.opacity;
        const p = node.params;
        const M = normalizeRows3x3(p.density_crosstalk_matrix);
        setF4(25, M[0][0], M[0][1], M[0][2], 0);
        setF4(26, M[1][0], M[1][1], M[1][2], 0);
        setF4(27, M[2][0], M[2][1], M[2][2], 0);
        const dye = p.dye_density_rgb ?? [1, 1, 1];
        const dmin = p.dmin_base_tint_rgb ?? [0.005, 0.006, 0.008];
        setF4(28, dye[0], dye[1], dye[2], p.print_gamma);
        setF4(29, dmin[0], dmin[1], dmin[2], p.dmax_density);
        f32[30 * 4] = p.interlayer_inhibition ?? 0.15;
        break;
      }
      case 'color_matrix_3x3': {
        opcodes.push(4);
        opMat = node.opacity;
        const M: Matrix3x3 = node.params.preserve_neutral ? normalizeRows3x3(node.params.matrix) : node.params.matrix;
        setF4(31, M[0][0], M[0][1], M[0][2], 0);
        setF4(32, M[1][0], M[1][1], M[1][2], 0);
        setF4(33, M[2][0], M[2][1], M[2][2], 0);
        break;
      }
      case 'tetrahedral_warp': {
        opcodes.push(5);
        opTetra = node.opacity;
        const p = node.params;
        const k = p.black ?? [0, 0, 0];
        const w = p.white ?? [1, 1, 1];
        setF4(34, p.red[0], p.red[1], p.red[2], 0);
        setF4(35, p.yellow[0], p.yellow[1], p.yellow[2], 0);
        setF4(36, p.green[0], p.green[1], p.green[2], 0);
        setF4(37, p.cyan[0], p.cyan[1], p.cyan[2], 0);
        setF4(38, p.blue[0], p.blue[1], p.blue[2], 0);
        setF4(39, p.magenta[0], p.magenta[1], p.magenta[2], 0);
        setF4(40, k[0], k[1], k[2], 0);
        setF4(41, w[0], w[1], w[2], 0);
        break;
      }
      case 'subtractive_saturation': {
        opcodes.push(6);
        opSubsat = node.opacity;
        const p = node.params;
        const h = p.hue_density_weights ?? {};
        setF4(42, p.global_sat, p.density_weight, p.vibrance_rolloff ?? 0, 0);
        setF4(43, h.red ?? 1, h.yellow ?? 1, h.green ?? 1, h.cyan ?? 1);
        setF4(44, h.blue ?? 1, h.magenta ?? 1, 0, 0);
        break;
      }
      case 'split_tone': {
        opcodes.push(7);
        opSplit = node.opacity;
        splitBlendMode = node.blend_mode === 'color' ? 1 : 0;
        const p = node.params;
        const shRad = p.shadow_hue_oklch_deg * DEG2RAD;
        const hiRad = p.highlight_hue_oklch_deg * DEG2RAD;
        const midRad = (p.midtone_hue_oklch_deg ?? 65) * DEG2RAD;
        const midC = p.midtone_chroma ?? 0;
        setF4(
          45,
          p.shadow_chroma * Math.cos(shRad),
          p.shadow_chroma * Math.sin(shRad),
          p.highlight_chroma * Math.cos(hiRad),
          p.highlight_chroma * Math.sin(hiRad)
        );
        setF4(46, midC * Math.cos(midRad), midC * Math.sin(midRad), p.balance_pivot_cct, p.crossover_softness ?? 0.3);
        setF4(47, p.protect_deep_blacks ?? 0.7, 0, 0, 0);
        break;
      }
      case 'hsl_qualifier_curves': {
        opcodes.push(8);
        opHsl = node.opacity;
        const packCurve = (pts: [number, number][] | undefined, baseVec: number): number => {
          if (!pts || pts.length === 0) return 0;
          const sorted = [...pts]
            .map(([h, v]) => [modPos360(h), v] as [number, number])
            .sort((a, b) => a[0] - b[0])
            .slice(0, 8);
          for (let i = 0; i < sorted.length; i++) {
            const vecIdx = baseVec + Math.floor(i / 2);
            const off = vecIdx * 4 + (i % 2) * 2;
            f32[off] = sorted[i][0];
            f32[off + 1] = sorted[i][1];
          }
          return sorted.length;
        };
        const nHH = packCurve(node.params.hue_vs_hue_deg, 49);
        const nHS = packCurve(node.params.hue_vs_sat_scale, 53);
        const nHL = packCurve(node.params.hue_vs_lum_shift, 57);
        setU4(48, nHH, nHS, nHL, 0);
        break;
      }
      case 'gaussian_color_regions': {
        opcodes.push(9);
        opGlut = node.opacity;
        glutIsOklch = node.params.space === 'OKLCH' ? 1 : 0;
        const regs = node.params.regions.slice(0, 8);
        glutCount = regs.length;
        for (let k = 0; k < regs.length; k++) {
          const r = regs[k];
          setF4(61 + k, r.center[0], r.center[1], r.center[2], r.weight);
          setF4(69 + k, r.sigma[0], r.sigma[1], r.sigma[2], 0);
          setF4(77 + k, r.delta[0], r.delta[1], r.delta[2], 0);
        }
        break;
      }
      case 'semantic_layer': {
        const ref = node.params.target_mask_ref;
        const p = node.params;
        if (ref.includes('skin') || ref.includes('face')) {
          opcodes.push(10);
          opSkin = node.opacity;
          setF4(85, p.exposure_ev ?? 0, p.contrast ?? 1, p.temp_mired ?? 0, p.tint_duv ?? 0);
          setF4(86, p.oklch_hue_shift_deg ?? 0, p.oklch_chroma_scale ?? 1, p.oklch_lightness_shift ?? 0, p.skin_sheen_specularity ?? 0);
          setF4(87, p.shadow_tint_rejection ?? 0, p.shadow_luma_preserve ?? 0, opSkin, p.atmosphere_haze ?? 0);
        } else {
          opcodes.push(11);
          opBg = node.opacity;
          setF4(88, p.exposure_ev ?? 0, p.contrast ?? 1, p.temp_mired ?? 0, p.tint_duv ?? 0);
          setF4(89, p.oklch_hue_shift_deg ?? 0, p.oklch_chroma_scale ?? 1, p.oklch_lightness_shift ?? 0, p.atmosphere_haze ?? 0);
          setF4(90, p.depth_separation_contrast ?? 0, rimStr, opBg, opts.skyDensity ?? 0);
        }
        break;
      }
      case 'optical_halation': {
        opcodes.push(12);
        opHalo = node.opacity;
        const p = node.params;
        const radPx = Math.max(2, (p.radius_pct_height / 100) * opts.height);
        setF4(91, p.threshold_linear, p.strength, radPx, opHalo);
        setF4(92, p.scatter_rgb_tint[0], p.scatter_rgb_tint[1], p.scatter_rgb_tint[2], p.secondary_bloom_ratio ?? 0.2);
        break;
      }
      case 'optical_bloom_diffusion': {
        opcodes.push(13);
        opBloom = node.opacity;
        setF4(93, node.params.threshold_linear, node.params.strength, node.params.warmth_shift ?? 0, opBloom);
        break;
      }
      case 'spectral_grain': {
        opcodes.push(14);
        opGrain = node.opacity;
        const p = node.params;
        setF4(94, p.amount, p.chroma_noise_ratio, opGrain, 0);
        setF4(95, p.density_response_weights.shadows, p.density_response_weights.midtones, p.density_response_weights.highlights, 0);
        break;
      }
      case 'gate_weave_vignette': {
        opcodes.push(15);
        opVig = node.opacity;
        setF4(96, node.params.vignette_ev, node.params.vignette_midpoint, node.params.vignette_roundness, opVig);
        break;
      }
    }
  }

  // Write final opacities and header vec4s
  setU4(0, opts.width, opts.height, idtCode, drtCode);
  setU4(1, dispCode, toneIsSpline, glutIsOklch, Math.min(opcodes.length, 16));
  for (let b = 0; b < 4; b++) {
    setU4(
      2 + b,
      opcodes[b * 4] ?? 0,
      opcodes[b * 4 + 1] ?? 0,
      opcodes[b * 4 + 2] ?? 0,
      opcodes[b * 4 + 3] ?? 0
    );
  }
  setF4(
    6,
    cook.pipeline.output_transform.chroma_compression ?? 1.0,
    cook.pipeline.output_transform.highlight_desaturation ?? 1.05,
    maxLift,
    opts.splitWipeX ?? 1.0
  );
  const gg = cook.adaptation.gamut_guardrail;
  setF4(7, gg.threshold_pct, gg.limit_pct, gg.power_p, opts.frameSeed ?? 0);
  setF4(8, opts.stage0bEv ?? 0, opts.stage0bMired ?? 0, splitBlendMode, 0);

  // Patch final opacity slots into vec4s 10..14 & 30
  f32[10 * 4 + 1] = opPrimary;
  f32[10 * 4 + 2] = opTone;
  f32[10 * 4 + 3] = opFilm;
  f32[11 * 4 + 3] = opMat;
  f32[12 * 4 + 3] = opTetra;
  f32[13 * 4 + 3] = opSubsat;
  f32[14 * 4 + 3] = opSplit;
  f32[30 * 4 + 1] = opHsl;
  f32[30 * 4 + 2] = opGlut;
  f32[30 * 4 + 3] = glutCount;

  return buf;
}

/** Pack up to 64 `.cook` recipes into compact GPU structs for Mode A Contact Sheet Atlas. */
export function packCompactTileRecipes(recipes: CookRecipe[]): Float32Array {
  const strideFloats = 32; // 8 vec4s per CompactTileRecipe
  const out = new Float32Array(recipes.length * strideFloats);
  for (let i = 0; i < recipes.length; i++) {
    const r = recipes[i];
    const base = i * strideFloats;
    const prim = r.graph.nodes.find((n) => n.type === 'primary_exposure_balance' && n.enabled);
    const mat = r.graph.nodes.find((n) => n.type === 'color_matrix_3x3' && n.enabled);
    const sub = r.graph.nodes.find((n) => n.type === 'subtractive_saturation' && n.enabled);
    const split = r.graph.nodes.find((n): n is SplitToneNode => n.type === 'split_tone' && n.enabled);
    const skin = r.graph.nodes.find(
      (n): n is SemanticLayerNode => n.type === 'semantic_layer' && n.enabled && n.params.target_mask_ref === 'mask_skin'
    );
    const bg = r.graph.nodes.find(
      (n): n is SemanticLayerNode => n.type === 'semantic_layer' && n.enabled && n.params.target_mask_ref === 'mask_background'
    );

    const p = prim?.type === 'primary_exposure_balance' ? prim.params : null;
    const M = mat?.type === 'color_matrix_3x3' ? (mat.params.preserve_neutral ? normalizeRows3x3(mat.params.matrix) : mat.params.matrix) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const s = sub?.type === 'subtractive_saturation' ? sub.params : null;

    // 0: ev_contrast_pivot_mired
    out[base + 0] = p?.exposure_ev ?? 0;
    out[base + 1] = p?.contrast ?? 1;
    out[base + 2] = p?.pivot_cct ?? ACESCCT_MID_GREY;
    out[base + 3] = p?.temp_mired ?? 0;
    // 1: tint_sat_density_drt
    out[base + 4] = p?.tint_duv ?? 0;
    out[base + 5] = s?.global_sat ?? 1;
    out[base + 6] = s?.density_weight ?? 0;
    out[base + 7] = drtNameToCode(r.pipeline.output_transform.drt);
    // 2: split_sh_hi
    if (split) {
      const shR = split.params.shadow_hue_oklch_deg * DEG2RAD;
      const hiR = split.params.highlight_hue_oklch_deg * DEG2RAD;
      out[base + 8] = split.params.shadow_chroma * Math.cos(shR) * split.opacity;
      out[base + 9] = split.params.shadow_chroma * Math.sin(shR) * split.opacity;
      out[base + 10] = split.params.highlight_chroma * Math.cos(hiR) * split.opacity;
      out[base + 11] = split.params.highlight_chroma * Math.sin(hiR) * split.opacity;
    }
    // 3..5: mat rows
    out[base + 12] = M[0][0]; out[base + 13] = M[0][1]; out[base + 14] = M[0][2];
    out[base + 16] = M[1][0]; out[base + 17] = M[1][1]; out[base + 18] = M[1][2];
    out[base + 20] = M[2][0]; out[base + 21] = M[2][1]; out[base + 22] = M[2][2];
    // 6: skin_warmth_rich_melanin_bg_hue
    out[base + 24] = skin?.params.oklch_hue_shift_deg ?? 0;
    out[base + 25] = skin?.params.oklch_chroma_scale ?? 1;
    out[base + 26] = skin?.params.shadow_tint_rejection ?? 0;
    out[base + 27] = bg?.params.oklch_hue_shift_deg ?? 0;
    // 7: target_disp_lift_pad
    out[base + 28] = targetDisplayToCode(r.pipeline.output_transform.target_display);
    out[base + 29] = r.normalization.display_referred_fallback.max_inverse_lift_ev ?? 1.5;
  }
  return out;
}

export type { ToneCurveNode };
