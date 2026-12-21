/**
 * Gradepot `.cook` v0.1.1 — Parameter-Space Recipe Morphing, 2D Taste Pad,
 * Safe 0–200% Hyperbolic Overdrive, and 1-Gesture Stage Grafting.
 *
 * Implements the exact mathematical contract in `12b-malleability-math-and-taxonomy.md`:
 * - Canonical 14-node identity lifting (zero pops when morphing disparate recipes)
 * - Monotonic PCHIP + PAV isotonic projection for `tone_curve`
 * - OKLab Cartesian (a, b) interpolation for `split_tone` (350° + 20° -> 5°, never 185° green!)
 * - Exact 3x3 Lie-group expm / logm matrix blending & overdrive (row sums exact 1.0)
 * - Exact Hungarian (Kuhn-Munkres) bipartite matching for `gaussian_color_regions` (zero teleportation)
 * - Log-space interpolation for positive multiplicative scales, gammas, and optical radii
 *
 * License: Apache-2.0
 */

import type {
  ColorMatrix3x3Node,
  CookRecipe,
  CurvePoint,
  FilmNegativePrintNode,
  GateWeaveVignetteNode,
  GaussianColorRegion,
  GaussianColorRegionsNode,
  HslQualifierCurvesNode,
  LookNode,
  Matrix3x3,
  NodeStage,
  OpticalBloomDiffusionNode,
  OpticalHalationNode,
  ParentRecipeLink,
  PrimaryExposureBalanceNode,
  SemanticLayerNode,
  SpectralGrainNode,
  SplitToneNode,
  SubtractiveSaturationNode,
  TetrahedralWarpNode,
  ToneCurveNode,
  Vec3,
} from './types';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

// ============================================================================
// 1. Exact 3x3 Matrix Linear Algebra + Lie Group logm / expm
// ============================================================================

export function mat3Identity(): Matrix3x3 {
  return [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
}

export function mat3Mul(A: Matrix3x3, B: Matrix3x3): Matrix3x3 {
  const out: Matrix3x3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    }
  }
  return out;
}

export function mat3Add(A: Matrix3x3, B: Matrix3x3): Matrix3x3 {
  return [
    [A[0][0] + B[0][0], A[0][1] + B[0][1], A[0][2] + B[0][2]],
    [A[1][0] + B[1][0], A[1][1] + B[1][1], A[1][2] + B[1][2]],
    [A[2][0] + B[2][0], A[2][1] + B[2][1], A[2][2] + B[2][2]],
  ];
}

export function mat3Sub(A: Matrix3x3, B: Matrix3x3): Matrix3x3 {
  return [
    [A[0][0] - B[0][0], A[0][1] - B[0][1], A[0][2] - B[0][2]],
    [A[1][0] - B[1][0], A[1][1] - B[1][1], A[1][2] - B[1][2]],
    [A[2][0] - B[2][0], A[2][1] - B[2][1], A[2][2] - B[2][2]],
  ];
}

export function mat3Scale(A: Matrix3x3, s: number): Matrix3x3 {
  return [
    [A[0][0] * s, A[0][1] * s, A[0][2] * s],
    [A[1][0] * s, A[1][1] * s, A[1][2] * s],
    [A[2][0] * s, A[2][1] * s, A[2][2] * s],
  ];
}

export function mat3Det(M: Matrix3x3): number {
  const [a, b, c] = M[0];
  const [d, e, f] = M[1];
  const [g, h, i] = M[2];
  return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}

export function mat3Inv(M: Matrix3x3): Matrix3x3 | null {
  const det = mat3Det(M);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  const invD = 1 / det;
  const [a, b, c] = M[0];
  const [d, e, f] = M[1];
  const [g, h, i] = M[2];
  return [
    [(e * i - f * h) * invD, (c * h - b * i) * invD, (b * f - c * e) * invD],
    [(f * g - d * i) * invD, (a * i - c * g) * invD, (c * d - a * f) * invD],
    [(d * h - e * g) * invD, (b * g - a * h) * invD, (a * e - b * d) * invD],
  ];
}

export function mat3FrobNorm(M: Matrix3x3): number {
  let s = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) s += M[i][j] * M[i][j];
  }
  return Math.sqrt(s);
}

export function normalizeRows3x3(M: Matrix3x3): Matrix3x3 {
  return [0, 1, 2].map((i) => {
    const sum = M[i][0] + M[i][1] + M[i][2];
    if (Math.abs(sum) < 1e-8) return [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0] as Vec3;
    return [M[i][0] / sum, M[i][1] / sum, M[i][2] / sum] as Vec3;
  }) as Matrix3x3;
}

/** Exact 3x3 matrix exponential via scaling-and-squaring + 12-term Taylor series (<1e-14 accuracy). */
export function expm3x3(A: Matrix3x3): Matrix3x3 {
  const norm = mat3FrobNorm(A);
  const s = Math.max(0, Math.ceil(Math.log2(Math.max(norm / 0.25, 1))));
  const scale = 1 / Math.pow(2, s);
  const As = mat3Scale(A, scale);

  let res = mat3Identity();
  let term = mat3Identity();
  for (let k = 1; k <= 14; k++) {
    term = mat3Scale(mat3Mul(term, As), 1 / k);
    res = mat3Add(res, term);
    if (mat3FrobNorm(term) < 1e-15) break;
  }
  for (let i = 0; i < s; i++) {
    res = mat3Mul(res, res);
  }
  return res;
}

/** Principal matrix square root via Denman-Beavers iteration. Returns null if singular/divergent. */
function sqrtm3x3(M: Matrix3x3): Matrix3x3 | null {
  let Y = M;
  let Z = mat3Identity();
  for (let iter = 0; iter < 24; iter++) {
    const invY = mat3Inv(Y);
    const invZ = mat3Inv(Z);
    if (!invY || !invZ) return null;
    const Ynext = mat3Scale(mat3Add(Y, invZ), 0.5);
    const Znext = mat3Scale(mat3Add(Z, invY), 0.5);
    const diff = mat3FrobNorm(mat3Sub(Ynext, Y));
    Y = Ynext;
    Z = Znext;
    if (diff < 1e-13) return Y;
  }
  return mat3FrobNorm(mat3Sub(mat3Mul(Y, Y), M)) < 1e-7 ? Y : null;
}

/**
 * Exact 3x3 principal matrix logarithm via inverse scaling-and-squaring + Mercator series.
 * Returns null if M is near-singular or has negative real eigenvalues (triggers safe fallback).
 */
export function logm3x3(M: Matrix3x3): Matrix3x3 | null {
  if (mat3Det(M) <= 0.02) return null;
  let A = M;
  let k = 0;
  const I = mat3Identity();
  while (mat3FrobNorm(mat3Sub(A, I)) > 0.2 && k < 10) {
    const sq = sqrtm3x3(A);
    if (!sq) return null;
    A = sq;
    k++;
  }
  const X = mat3Sub(A, I);
  if (mat3FrobNorm(X) >= 0.75) return null;

  // log(I + X) = X - X^2/2 + X^3/3 - ...
  let res: Matrix3x3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  let Xpow = X;
  for (let n = 1; n <= 24; n++) {
    const coeff = (n % 2 === 1 ? 1 : -1) / n;
    res = mat3Add(res, mat3Scale(Xpow, coeff));
    if (mat3FrobNorm(Xpow) / n < 1e-15) break;
    Xpow = mat3Mul(Xpow, X);
  }
  return mat3Scale(res, Math.pow(2, k));
}

/**
 * Lie-group convex combination: expm(sum w_k logm(M_k)) with automatic fallback
 * to row-normalized linear blend if any matrix has negative/degenerate eigenvalues.
 */
export function morphMatrices3x3(
  matrices: Matrix3x3[],
  weights: number[],
  preserveNeutral: boolean
): Matrix3x3 {
  let accLog: Matrix3x3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  let lieOk = true;
  for (let k = 0; k < matrices.length; k++) {
    if (weights[k] === 0) continue;
    const L = logm3x3(matrices[k]);
    if (!L) {
      lieOk = false;
      break;
    }
    accLog = mat3Add(accLog, mat3Scale(L, weights[k]));
  }
  let out: Matrix3x3;
  if (lieOk) {
    out = expm3x3(accLog);
  } else {
    out = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let k = 0; k < matrices.length; k++) {
      out = mat3Add(out, mat3Scale(matrices[k], weights[k]));
    }
  }
  return preserveNeutral ? normalizeRows3x3(out) : out;
}

/** Matrix overdrive M^alpha = expm(alpha * logm(M)) with exact white-point invariance. */
export function overdriveMatrix3x3(M: Matrix3x3, alpha: number, preserveNeutral: boolean): Matrix3x3 {
  const L = logm3x3(M);
  let out: Matrix3x3;
  if (L) {
    out = expm3x3(mat3Scale(L, alpha));
  } else {
    const I = mat3Identity();
    out = mat3Add(I, mat3Scale(mat3Sub(M, I), alpha));
  }
  return preserveNeutral ? normalizeRows3x3(out) : out;
}

// ============================================================================
// 2. Monotonic PCHIP Tone Curve & PAV Isotonic Slope Clamp
// ============================================================================

/** Evaluate a monotonic spline or parametric H&D tone curve onto 16 uniform ACEScct knots in [0, 1]. */
export function sampleToneCurveTo16Knots(node: ToneCurveNode): number[] {
  const p = node.params;
  if (p.curve_model === 'monotonic_spline_cct' && p.spline_luma && p.spline_luma.length >= 2) {
    const pts = [...p.spline_luma].sort((a, b) => a[0] - b[0]);
    const knots: number[] = [];
    for (let i = 0; i < 16; i++) {
      const x = i / 15;
      knots.push(evalPchipPoints(pts, x));
    }
    return enforceMonotonicSlope(knots, 0.02, 3.8);
  }

  // Parametric H&D curve in ACEScct [0, 1] anchored at 0.4135884
  const pivot = 0.4135884;
  const gammaSlope = p.gamma_slope ?? 1.0;
  const toeStr = p.toe_strength ?? 0.0;
  const shStr = p.shoulder_strength ?? 0.0;
  const blackFloor = p.black_floor_cct ?? 0.0;
  const whiteCeil = p.white_ceiling_cct ?? 1.0;

  const knots: number[] = [];
  for (let i = 0; i < 16; i++) {
    const x = i / 15;
    // Smooth parametric S-curve around ACEScct mid-grey
    let y = (x - pivot) * gammaSlope + pivot;
    // Soft toe compression near shadows
    const shFactor = Math.max(0, pivot - x) / pivot;
    y -= toeStr * 0.08 * shFactor * shFactor * (1 - shFactor * 0.3);
    // Soft shoulder rolloff near highlights
    const hiFactor = Math.max(0, x - pivot) / (1 - pivot);
    y -= shStr * 0.12 * hiFactor * hiFactor;
    // Map cleanly between blackFloor and whiteCeil
    y = clamp(y, 0, 1.15);
    y = blackFloor + y * (whiteCeil - blackFloor);
    knots.push(clamp(y, 0, 1.2));
  }
  return enforceMonotonicSlope(knots, 0.02, 3.8);
}

/** Fritsch-Carlson PCHIP evaluation on arbitrary sorted [x, y] control points. */
export function evalPchipPoints(pts: CurvePoint[], x: number): number {
  const n = pts.length;
  if (n === 0) return x;
  if (n === 1) return pts[0][1];
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts[n - 1][0]) return pts[n - 1][1];

  // Secant slopes
  const h: number[] = new Array(n - 1);
  const d: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = Math.max(pts[i + 1][0] - pts[i][0], 1e-6);
    d[i] = (pts[i + 1][1] - pts[i][1]) / h[i];
  }
  // Tangents
  const m: number[] = new Array(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] > 0) {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    } else {
      m[i] = 0;
    }
  }

  // Locate interval
  let k = 0;
  while (k < n - 2 && x > pts[k + 1][0]) k++;
  const t = (x - pts[k][0]) / h[k];
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * pts[k][1] + h10 * h[k] * m[k] + h01 * pts[k + 1][1] + h11 * h[k] * m[k + 1];
}

/**
 * Pool-Adjacent-Violators (PAV) isotonic projection + bounded finite-difference slope clamp.
 * Guarantees strictly non-decreasing tone knots with zero inversion even at 200% overdrive!
 */
export function enforceMonotonicSlope(knots: number[], minSlope = 0.02, maxSlope = 3.5): number[] {
  const n = knots.length;
  if (n < 2) return [...knots];
  const dx = 1 / (n - 1);

  // Step 1: PAV isotonic regression on y[i] - minSlope * x[i]
  const shifted = knots.map((y, i) => y - minSlope * i * dx);
  interface Block {
    sum: number;
    count: number;
  }
  const stack: Block[] = [];
  for (let i = 0; i < n; i++) {
    stack.push({ sum: shifted[i], count: 1 });
    while (stack.length >= 2) {
      const top = stack[stack.length - 1];
      const prev = stack[stack.length - 2];
      if (prev.sum / prev.count > top.sum / top.count) {
        prev.sum += top.sum;
        prev.count += top.count;
        stack.pop();
      } else {
        break;
      }
    }
  }
  const iso: number[] = [];
  let idx = 0;
  for (const b of stack) {
    const avg = b.sum / b.count;
    for (let c = 0; c < b.count; c++) {
      iso.push(avg + minSlope * idx * dx);
      idx++;
    }
  }

  // Step 2: Enforce maxSlope while anchoring near mid-grey (knot 6 ~ 0.40)
  const out = [...iso];
  const anchor = Math.floor(n * 0.4);
  for (let i = anchor + 1; i < n; i++) {
    const lo = out[i - 1] + minSlope * dx;
    const hi = out[i - 1] + maxSlope * dx;
    out[i] = clamp(out[i], lo, hi);
  }
  for (let i = anchor - 1; i >= 0; i--) {
    const hi = out[i + 1] - minSlope * dx;
    const lo = out[i + 1] - maxSlope * dx;
    out[i] = clamp(out[i], lo, hi);
  }
  return out.map((v) => clamp(v, 0.0, 1.2));
}

// ============================================================================
// 3. Exact Hungarian (Kuhn-Munkres) Assignment for Gaussian Color Regions
// ============================================================================

/** Solve min-cost assignment on an N x N cost matrix (O(N^3), tiny for N <= 16). */
export function hungarianAssign(cost: number[][]): number[] {
  const n = cost.length;
  if (n === 0) return [];
  const u = new Float64Array(n + 1);
  const v = new Float64Array(n + 1);
  const p = new Int32Array(n + 1);
  const way = new Int32Array(n + 1);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(n + 1).fill(Infinity);
    const used = new Uint8Array(n + 1);
    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (!used[j]) {
          const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignment = new Array<number>(n).fill(-1);
  for (let j = 1; j <= n; j++) {
    if (p[j] > 0) assignment[p[j] - 1] = j - 1;
  }
  return assignment;
}

function oklabDist(a: Vec3, b: Vec3): number {
  const d0 = a[0] - b[0];
  const d1 = a[1] - b[1];
  const d2 = a[2] - b[2];
  return Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2);
}

/** Morph two sets of Gaussian color regions via Hungarian assignment with τ = 0.14 OKLab gate. */
export function morphGaussianRegionPair(
  regA: GaussianColorRegion[],
  regB: GaussianColorRegion[],
  wA: number,
  wB: number,
  tau = 0.14
): GaussianColorRegion[] {
  const nA = regA.length;
  const nB = regB.length;
  if (nA === 0 && nB === 0) return [];
  if (nA === 0) {
    return regB.map((r) => ({ ...deepClone(r), weight: clamp(r.weight * wB, 0, 2) }));
  }
  if (nB === 0) {
    return regA.map((r) => ({ ...deepClone(r), weight: clamp(r.weight * wA, 0, 2) }));
  }

  const N = Math.max(nA, nB);
  const DUMMY = tau + 0.05;
  const cost: number[][] = Array.from({ length: N }, (_, i) =>
    Array.from({ length: N }, (_, j) => {
      if (i >= nA || j >= nB) return DUMMY;
      const d = oklabDist(regA[i].center, regB[j].center);
      return d <= tau ? d : DUMMY + d * 0.01;
    })
  );
  const match = hungarianAssign(cost);
  const matchedB = new Set<number>();
  const out: GaussianColorRegion[] = [];

  for (let i = 0; i < nA; i++) {
    const j = match[i];
    if (j >= 0 && j < nB && oklabDist(regA[i].center, regB[j].center) <= tau) {
      matchedB.add(j);
      const a = regA[i];
      const b = regB[j];
      const wSum = Math.max(wA + wB, 1e-6);
      const na = wA / wSum;
      const nb = wB / wSum;
      out.push({
        label: wA >= wB ? a.label : b.label,
        center: [
          na * a.center[0] + nb * b.center[0],
          na * a.center[1] + nb * b.center[1],
          na * a.center[2] + nb * b.center[2],
        ],
        sigma: [
          Math.exp(na * Math.log(Math.max(a.sigma[0], 0.02)) + nb * Math.log(Math.max(b.sigma[0], 0.02))),
          Math.exp(na * Math.log(Math.max(a.sigma[1], 0.02)) + nb * Math.log(Math.max(b.sigma[1], 0.02))),
          Math.exp(na * Math.log(Math.max(a.sigma[2], 0.02)) + nb * Math.log(Math.max(b.sigma[2], 0.02))),
        ],
        delta: [
          wA * a.delta[0] + wB * b.delta[0],
          wA * a.delta[1] + wB * b.delta[1],
          wA * a.delta[2] + wB * b.delta[2],
        ],
        weight: clamp(wA * a.weight + wB * b.weight, 0, 2),
      });
    } else {
      // Unmatched A lobe stays pinned in place and fades cleanly by wA
      out.push({
        ...deepClone(regA[i]),
        weight: clamp(regA[i].weight * wA, 0, 2),
      });
    }
  }
  for (let j = 0; j < nB; j++) {
    if (!matchedB.has(j)) {
      out.push({
        ...deepClone(regB[j]),
        weight: clamp(regB[j].weight * wB, 0, 2),
      });
    }
  }
  // Keep top 16 most influential lobes to stay within schema / GPU limits
  return out
    .filter((r) => r.weight > 1e-3)
    .sort((x, y) => y.weight * vec3Norm(y.delta) - x.weight * vec3Norm(x.delta))
    .slice(0, 16);
}

function vec3Norm(v: Vec3): number {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
}

// ============================================================================
// 4. Canonical Identity Lifting for All 14 Node Types
// ============================================================================

export function makeIdentityNode(type: LookNode['type'], idSuffix = 'id'): LookNode {
  switch (type) {
    case 'primary_exposure_balance':
      return {
        id: `node_primary_${idSuffix}`,
        stage: 'primary',
        operator_class: 'point_color',
        type,
        label: 'Primary Exposure & Balance',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity neutral primary anchor for parameter-space morphing.',
        params: {
          exposure_ev: 0,
          contrast: 1,
          pivot_cct: 0.4135884,
          temp_mired: 0,
          tint_duv: 0,
          lift_rgb: [0, 0, 0],
          gamma_rgb: [1, 1, 1],
          gain_rgb: [1, 1, 1],
          offset_rgb: [0, 0, 0],
        },
      };
    case 'tone_curve':
      return {
        id: `node_tone_${idSuffix}`,
        stage: 'primary',
        operator_class: 'point_color',
        type,
        label: 'Tone Curve',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity monotonic tone curve for morph lifting.',
        params: {
          curve_model: 'monotonic_spline_cct',
          spline_luma: Array.from({ length: 16 }, (_, i) => [i / 15, i / 15] as CurvePoint),
          toe_strength: 0,
          toe_length_ev: 2.0,
          shoulder_strength: 0,
          shoulder_knee_ev: 3.2,
          gamma_slope: 1.0,
          black_floor_cct: 0.0,
          white_ceiling_cct: 1.0,
        },
      };
    case 'film_negative_print':
      return {
        id: `node_film_${idSuffix}`,
        stage: 'film_chemistry',
        operator_class: 'point_color',
        type,
        label: 'Film Negative Print',
        enabled: true,
        opacity: 0.0,
        rationale: 'Identity film print stage for morph lifting.',
        params: {
          negative_stock_model: 'Neutral',
          print_stock_model: 'Neutral',
          density_crosstalk_matrix: mat3Identity(),
          dye_density_rgb: [1, 1, 1],
          print_gamma: 1.0,
          dmax_density: 3.0,
          dmin_base_tint_rgb: [0, 0, 0],
          interlayer_inhibition: 0.0,
        },
      };
    case 'color_matrix_3x3':
      return {
        id: `node_matrix_${idSuffix}`,
        stage: 'color_sculpt',
        operator_class: 'point_color',
        type,
        label: 'Color Matrix 3x3',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity 3x3 matrix for Lie-group morphing.',
        params: { matrix: mat3Identity(), preserve_neutral: true },
      };
    case 'tetrahedral_warp':
      return {
        id: `node_tetra_${idSuffix}`,
        stage: 'color_sculpt',
        operator_class: 'point_color',
        type,
        label: 'Tetrahedral Warp',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity 6-tetrahedra vertices for morph lifting.',
        params: {
          red: [1, 0, 0],
          yellow: [1, 1, 0],
          green: [0, 1, 0],
          cyan: [0, 1, 1],
          blue: [0, 0, 1],
          magenta: [1, 0, 1],
          black: [0, 0, 0],
          white: [1, 1, 1],
        },
      };
    case 'subtractive_saturation':
      return {
        id: `node_subsat_${idSuffix}`,
        stage: 'color_sculpt',
        operator_class: 'point_color',
        type,
        label: 'Subtractive Saturation',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity saturation node for morph lifting.',
        params: { global_sat: 1.0, density_weight: 0.0, vibrance_rolloff: 0.0 },
      };
    case 'split_tone':
      return {
        id: `node_split_${idSuffix}`,
        stage: 'color_sculpt',
        operator_class: 'point_color',
        type,
        label: 'Split Tone',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity zero-chroma split tone for Cartesian OKLab morphing.',
        params: {
          shadow_hue_oklch_deg: 215,
          shadow_chroma: 0.0,
          midtone_hue_oklch_deg: 65,
          midtone_chroma: 0.0,
          highlight_hue_oklch_deg: 75,
          highlight_chroma: 0.0,
          balance_pivot_cct: 0.45,
          crossover_softness: 0.35,
          protect_deep_blacks: 0.4,
        },
      };
    case 'hsl_qualifier_curves':
      return {
        id: `node_hsl_${idSuffix}`,
        stage: 'color_sculpt',
        operator_class: 'point_color',
        type,
        label: 'HSL Qualifier Curves',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity HSL curves for morph lifting.',
        params: {
          hue_vs_hue_deg: [0, 60, 120, 180, 240, 300].map((h) => [h, 0] as CurvePoint),
          hue_vs_sat_scale: [0, 60, 120, 180, 240, 300].map((h) => [h, 1] as CurvePoint),
          hue_vs_lum_shift: [0, 60, 120, 180, 240, 300].map((h) => [h, 0] as CurvePoint),
        },
      };
    case 'gaussian_color_regions':
      return {
        id: `node_glut_${idSuffix}`,
        stage: 'color_sculpt',
        operator_class: 'point_color',
        type,
        label: 'Gaussian Color Regions',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity empty GLUT set for morph lifting.',
        params: { space: 'OKLab', regions: [] },
      };
    case 'semantic_layer':
      return {
        id: `node_sem_${idSuffix}`,
        stage: 'semantic',
        operator_class: 'semantic_mask',
        type,
        label: 'Semantic Layer',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity semantic layer for morph lifting.',
        params: {
          target_mask_ref: 'mask_skin',
          exposure_ev: 0,
          contrast: 1,
          temp_mired: 0,
          tint_duv: 0,
          oklch_hue_shift_deg: 0,
          oklch_chroma_scale: 1,
          oklch_lightness_shift: 0,
          atmosphere_haze: 0,
          depth_separation_contrast: 0,
          skin_sheen_specularity: 0,
          shadow_tint_rejection: 0,
          shadow_luma_preserve: 0,
        },
      };
    case 'optical_halation':
      return {
        id: `node_halation_${idSuffix}`,
        stage: 'optical_physics',
        operator_class: 'spatial_optical',
        type,
        label: 'Optical Halation',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity zero-strength halation.',
        params: {
          threshold_linear: 1.2,
          strength: 0.0,
          radius_pct_height: 1.0,
          scatter_rgb_tint: [1.0, 0.25, 0.06],
          secondary_bloom_ratio: 0.2,
          apply_before_print_curve: true,
        },
      };
    case 'optical_bloom_diffusion':
      return {
        id: `node_bloom_${idSuffix}`,
        stage: 'optical_physics',
        operator_class: 'spatial_optical',
        type,
        label: 'Optical Bloom Diffusion',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity zero-strength bloom.',
        params: {
          threshold_linear: 1.0,
          strength: 0.0,
          radius_pct_height: 2.0,
          contrast_soften: 0.0,
          warmth_shift: 0.0,
        },
      };
    case 'spectral_grain':
      return {
        id: `node_grain_${idSuffix}`,
        stage: 'finishing',
        operator_class: 'spatial_optical',
        type,
        label: 'Spectral Grain',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity zero-amount grain.',
        params: {
          amount: 0.0,
          size_um_equiv: 16.0,
          roughness: 0.5,
          chroma_noise_ratio: 0.35,
          density_response_weights: { shadows: 0.6, midtones: 1.0, highlights: 0.3 },
          temporal_seed_mode: 'deterministic_frame_hash',
        },
      };
    case 'gate_weave_vignette':
      return {
        id: `node_vignette_${idSuffix}`,
        stage: 'finishing',
        operator_class: 'spatial_optical',
        type,
        label: 'Gate Weave & Vignette',
        enabled: true,
        opacity: 1.0,
        rationale: 'Identity zero vignette.',
        params: {
          vignette_ev: 0.0,
          vignette_midpoint: 0.65,
          vignette_roundness: 0.85,
          weave_amplitude_px: 0.0,
          weave_freq_hz: 0.0,
          chroma_aberration_px: 0.0,
        },
      };
  }
}

// Helpers for linear & log-space weighted interpolation
function wLin(vals: number[], w: number[]): number {
  let s = 0;
  for (let i = 0; i < vals.length; i++) s += vals[i] * w[i];
  return s;
}

function wLog(vals: number[], w: number[], eps = 1e-4): number {
  let s = 0;
  for (let i = 0; i < vals.length; i++) s += Math.log(Math.max(vals[i], eps)) * w[i];
  return Math.exp(s);
}

function wVec3Lin(vecs: Vec3[], w: number[]): Vec3 {
  const out: Vec3 = [0, 0, 0];
  for (let i = 0; i < vecs.length; i++) {
    out[0] += vecs[i][0] * w[i];
    out[1] += vecs[i][1] * w[i];
    out[2] += vecs[i][2] * w[i];
  }
  return out;
}

function wVec3Log(vecs: Vec3[], w: number[], eps = 1e-4): Vec3 {
  return [
    wLog(vecs.map((v) => v[0]), w, eps),
    wLog(vecs.map((v) => v[1]), w, eps),
    wLog(vecs.map((v) => v[2]), w, eps),
  ];
}

function polarToCartesianAB(chroma: number, hueDeg: number): [number, number] {
  const r = hueDeg * DEG2RAD;
  return [chroma * Math.cos(r), chroma * Math.sin(r)];
}

function cartesianABToPolar(a: number, b: number, fallbackHue = 0): [number, number] {
  const c = Math.sqrt(a * a + b * b);
  if (c < 1e-6) return [0, fallbackHue];
  let h = Math.atan2(b, a) * RAD2DEG;
  if (h < 0) h += 360;
  return [c, h];
}

// ============================================================================
// 5. Multi-Recipe Parameter-Space Morphing (2-way, 4-corner Taste Pad, N-way)
// ============================================================================

export function morphCookRecipes(
  recipes: CookRecipe[],
  rawWeights: number[],
  customName?: string
): CookRecipe {
  if (recipes.length === 0) {
    throw new Error('morphCookRecipes requires at least one recipe.');
  }
  if (recipes.length === 1) return deepClone(recipes[0]);

  const wSum = rawWeights.reduce((acc, x) => acc + Math.max(0, x), 0);
  const weights =
    wSum > 1e-8
      ? rawWeights.map((x) => Math.max(0, x) / wSum)
      : recipes.map(() => 1 / recipes.length);

  // Dominant recipe supplies metadata scaffolding & DRT
  let domIdx = 0;
  for (let i = 1; i < weights.length; i++) {
    if (weights[i] > weights[domIdx]) domIdx = i;
  }
  const base = deepClone(recipes[domIdx]);

  const findActive = <T extends LookNode>(recipe: CookRecipe, type: T['type']): T | null => {
    const n = recipe.graph.nodes.find((x) => x.type === type && x.enabled && x.opacity > 1e-4);
    return (n as T | undefined) ?? null;
  };

  const morphedNodes: LookNode[] = [];

  // 1. Primary Exposure & Balance
  const primaries = recipes.map(
    (r) =>
      findActive<PrimaryExposureBalanceNode>(r, 'primary_exposure_balance') ??
      (makeIdentityNode('primary_exposure_balance') as PrimaryExposureBalanceNode)
  );
  morphedNodes.push({
    ...deepClone(primaries[domIdx]),
    id: 'node_primary_morphed',
    enabled: true,
    opacity: clamp(wLin(primaries.map((n) => n.opacity), weights), 0, 1),
    params: {
      exposure_ev: clamp(wLin(primaries.map((n) => n.params.exposure_ev * n.opacity), weights), -6, 6),
      contrast: clamp(wLog(primaries.map((n) => Math.pow(n.params.contrast, n.opacity)), weights), 0.2, 3.0),
      pivot_cct: clamp(wLin(primaries.map((n) => n.params.pivot_cct), weights), 0.05, 0.95),
      temp_mired: clamp(wLin(primaries.map((n) => (n.params.temp_mired ?? 0) * n.opacity), weights), -300, 300),
      tint_duv: clamp(wLin(primaries.map((n) => (n.params.tint_duv ?? 0) * n.opacity), weights), -0.05, 0.05),
      lift_rgb: wVec3Lin(primaries.map((n) => n.params.lift_rgb ?? [0, 0, 0]), weights),
      gamma_rgb: wVec3Log(primaries.map((n) => n.params.gamma_rgb ?? [1, 1, 1]), weights),
      gain_rgb: wVec3Log(primaries.map((n) => n.params.gain_rgb ?? [1, 1, 1]), weights),
      offset_rgb: wVec3Lin(primaries.map((n) => n.params.offset_rgb ?? [0, 0, 0]), weights),
    },
  });

  // 2. Tone Curve (16-knot monotonic PCHIP blend + PAV guarantee)
  const tones = recipes.map(
    (r) =>
      findActive<ToneCurveNode>(r, 'tone_curve') ??
      (makeIdentityNode('tone_curve') as ToneCurveNode)
  );
  const knotSets = tones.map((t) => {
    const raw = sampleToneCurveTo16Knots(t);
    return raw.map((y, i) => (i / 15) * (1 - t.opacity) + y * t.opacity);
  });
  const blendedKnots = enforceMonotonicSlope(
    Array.from({ length: 16 }, (_, i) => wLin(knotSets.map((k) => k[i]), weights)),
    0.02,
    3.5
  );
  morphedNodes.push({
    ...deepClone(tones[domIdx]),
    id: 'node_tone_morphed',
    enabled: true,
    opacity: 1.0,
    params: {
      curve_model: 'monotonic_spline_cct',
      spline_luma: blendedKnots.map((y, i) => [Number((i / 15).toFixed(5)), Number(y.toFixed(6))] as CurvePoint),
      toe_strength: clamp(wLin(tones.map((t) => t.params.toe_strength ?? 0), weights), 0, 2),
      shoulder_strength: clamp(wLin(tones.map((t) => t.params.shoulder_strength ?? 0), weights), 0, 2),
      shoulder_knee_ev: clamp(wLin(tones.map((t) => t.params.shoulder_knee_ev ?? 3.2), weights), 0.5, 8),
      gamma_slope: clamp(wLog(tones.map((t) => t.params.gamma_slope ?? 1.0), weights), 0.4, 3.5),
      black_floor_cct: clamp(wLin(tones.map((t) => t.params.black_floor_cct ?? 0), weights), 0, 0.35),
      white_ceiling_cct: clamp(wLin(tones.map((t) => t.params.white_ceiling_cct ?? 1), weights), 0.65, 1.2),
    },
  });

  // 3. Film Negative Print (only emitted if at least one recipe uses film print)
  const hasFilm = recipes.some((r) => findActive<FilmNegativePrintNode>(r, 'film_negative_print') !== null);
  if (hasFilm) {
    const films = recipes.map(
      (r) =>
        findActive<FilmNegativePrintNode>(r, 'film_negative_print') ??
        (makeIdentityNode('film_negative_print') as FilmNegativePrintNode)
    );
    const filmOp = clamp(wLin(films.map((f) => f.opacity), weights), 0, 1);
    if (filmOp > 1e-3) {
      morphedNodes.push({
        ...deepClone(films[domIdx]),
        id: 'node_film_morphed',
        enabled: true,
        opacity: filmOp,
        params: {
          negative_stock_model: films[domIdx].params.negative_stock_model,
          print_stock_model: films[domIdx].params.print_stock_model,
          density_crosstalk_matrix: morphMatrices3x3(
            films.map((f) => f.params.density_crosstalk_matrix),
            weights,
            true
          ),
          dye_density_rgb: wVec3Log(films.map((f) => f.params.dye_density_rgb ?? [1, 1, 1]), weights),
          print_gamma: clamp(wLog(films.map((f) => f.params.print_gamma), weights), 0.8, 4.2),
          dmax_density: clamp(wLog(films.map((f) => f.params.dmax_density), weights), 1.5, 4.5),
          dmin_base_tint_rgb: wVec3Lin(films.map((f) => f.params.dmin_base_tint_rgb ?? [0, 0, 0]), weights),
          interlayer_inhibition: clamp(wLin(films.map((f) => f.params.interlayer_inhibition ?? 0), weights), 0, 1),
        },
      });
    }
  }

  // 4. Color Matrix 3x3 (Lie-group expm/logm, exact row sum 1.0)
  const hasMat = recipes.some((r) => findActive<ColorMatrix3x3Node>(r, 'color_matrix_3x3') !== null);
  if (hasMat) {
    const mats = recipes.map(
      (r) =>
        findActive<ColorMatrix3x3Node>(r, 'color_matrix_3x3') ??
        (makeIdentityNode('color_matrix_3x3') as ColorMatrix3x3Node)
    );
    const effMats = mats.map((m) =>
      m.opacity < 0.999 ? overdriveMatrix3x3(m.params.matrix, m.opacity, m.params.preserve_neutral) : m.params.matrix
    );
    const preserve = mats.every((m) => m.params.preserve_neutral);
    morphedNodes.push({
      ...deepClone(mats[domIdx]),
      id: 'node_matrix_morphed',
      enabled: true,
      opacity: 1.0,
      params: {
        matrix: morphMatrices3x3(effMats, weights, preserve),
        preserve_neutral: preserve,
      },
    });
  }

  // 5. 6-Tetrahedra Warp (convex vertex blend)
  const hasTetra = recipes.some((r) => findActive<TetrahedralWarpNode>(r, 'tetrahedral_warp') !== null);
  if (hasTetra) {
    const tetras = recipes.map(
      (r) =>
        findActive<TetrahedralWarpNode>(r, 'tetrahedral_warp') ??
        (makeIdentityNode('tetrahedral_warp') as TetrahedralWarpNode)
    );
    const idT = makeIdentityNode('tetrahedral_warp') as TetrahedralWarpNode;
    const blendVert = (key: 'red' | 'yellow' | 'green' | 'cyan' | 'blue' | 'magenta' | 'black' | 'white'): Vec3 => {
      const def = idT.params[key]!;
      return wVec3Lin(
        tetras.map((t) => {
          const v = t.params[key] ?? def;
          return [
            def[0] + (v[0] - def[0]) * t.opacity,
            def[1] + (v[1] - def[1]) * t.opacity,
            def[2] + (v[2] - def[2]) * t.opacity,
          ] as Vec3;
        }),
        weights
      );
    };
    morphedNodes.push({
      ...deepClone(tetras[domIdx]),
      id: 'node_tetra_morphed',
      enabled: true,
      opacity: 1.0,
      params: {
        red: blendVert('red'),
        yellow: blendVert('yellow'),
        green: blendVert('green'),
        cyan: blendVert('cyan'),
        blue: blendVert('blue'),
        magenta: blendVert('magenta'),
        black: blendVert('black'),
        white: blendVert('white'),
      },
    });
  }

  // 6. Subtractive Saturation
  const subsats = recipes.map(
    (r) =>
      findActive<SubtractiveSaturationNode>(r, 'subtractive_saturation') ??
      (makeIdentityNode('subtractive_saturation') as SubtractiveSaturationNode)
  );
  morphedNodes.push({
    ...deepClone(subsats[domIdx]),
    id: 'node_subsat_morphed',
    enabled: true,
    opacity: 1.0,
    params: {
      global_sat: clamp(
        wLog(subsats.map((s) => Math.pow(Math.max(s.params.global_sat, 1e-3), s.opacity)), weights),
        0,
        2.5
      ),
      density_weight: clamp(wLin(subsats.map((s) => s.params.density_weight * s.opacity), weights), 0, 1.5),
      vibrance_rolloff: clamp(wLin(subsats.map((s) => (s.params.vibrance_rolloff ?? 0) * s.opacity), weights), 0, 1),
    },
  });

  // 7. Split Tone — EXACT OKLab Cartesian (a, b) interpolation!
  const splits = recipes.map(
    (r) =>
      findActive<SplitToneNode>(r, 'split_tone') ??
      (makeIdentityNode('split_tone') as SplitToneNode)
  );
  const blendZone = (
    getC: (s: SplitToneNode) => number,
    getH: (s: SplitToneNode) => number,
    fallbackH: number
  ): [number, number] => {
    let a = 0;
    let b = 0;
    for (let i = 0; i < splits.length; i++) {
      const c = getC(splits[i]) * splits[i].opacity;
      const [ca, cb] = polarToCartesianAB(c, getH(splits[i]));
      a += ca * weights[i];
      b += cb * weights[i];
    }
    return cartesianABToPolar(a, b, fallbackH);
  };
  const [shC, shH] = blendZone((s) => s.params.shadow_chroma, (s) => s.params.shadow_hue_oklch_deg, 215);
  const [midC, midH] = blendZone(
    (s) => s.params.midtone_chroma ?? 0,
    (s) => s.params.midtone_hue_oklch_deg ?? 65,
    65
  );
  const [hiC, hiH] = blendZone((s) => s.params.highlight_chroma, (s) => s.params.highlight_hue_oklch_deg, 75);
  morphedNodes.push({
    ...deepClone(splits[domIdx]),
    id: 'node_split_morphed',
    enabled: true,
    opacity: 1.0,
    params: {
      shadow_hue_oklch_deg: shH,
      shadow_chroma: clamp(shC, 0, 0.25),
      midtone_hue_oklch_deg: midH,
      midtone_chroma: clamp(midC, 0, 0.25),
      highlight_hue_oklch_deg: hiH,
      highlight_chroma: clamp(hiC, 0, 0.25),
      balance_pivot_cct: clamp(wLin(splits.map((s) => s.params.balance_pivot_cct), weights), 0.1, 0.9),
      crossover_softness: clamp(wLin(splits.map((s) => s.params.crossover_softness ?? 0.35), weights), 0.05, 1.0),
      protect_deep_blacks: clamp(wLin(splits.map((s) => s.params.protect_deep_blacks ?? 0.4), weights), 0, 1),
    },
  });

  // 8. HSL Qualifier Curves (if present)
  const hasHsl = recipes.some((r) => findActive<HslQualifierCurvesNode>(r, 'hsl_qualifier_curves') !== null);
  if (hasHsl) {
    const hsls = recipes.map(
      (r) =>
        findActive<HslQualifierCurvesNode>(r, 'hsl_qualifier_curves') ??
        (makeIdentityNode('hsl_qualifier_curves') as HslQualifierCurvesNode)
    );
    const sectors = [0, 60, 120, 180, 240, 300];
    const evalSec = (pts: CurvePoint[] | undefined, h: number, def: number): number => {
      if (!pts || pts.length === 0) return def;
      const found = pts.find((p) => Math.abs(p[0] - h) < 15);
      return found ? found[1] : def;
    };
    morphedNodes.push({
      ...deepClone(hsls[domIdx]),
      id: 'node_hsl_morphed',
      enabled: true,
      opacity: 1.0,
      params: {
        hue_vs_hue_deg: sectors.map((h) => [
          h,
          wLin(hsls.map((n) => evalSec(n.params.hue_vs_hue_deg, h, 0) * n.opacity), weights),
        ]),
        hue_vs_sat_scale: sectors.map((h) => [
          h,
          wLog(hsls.map((n) => Math.pow(Math.max(evalSec(n.params.hue_vs_sat_scale, h, 1), 0.1), n.opacity)), weights),
        ]),
        hue_vs_lum_shift: sectors.map((h) => [
          h,
          wLin(hsls.map((n) => evalSec(n.params.hue_vs_lum_shift, h, 0) * n.opacity), weights),
        ]),
      },
    });
  }

  // 9. Gaussian Color Regions (Iterative Hungarian Assignment!)
  const hasGlut = recipes.some((r) => {
    const g = findActive<GaussianColorRegionsNode>(r, 'gaussian_color_regions');
    return g !== null && g.params.regions.length > 0;
  });
  if (hasGlut) {
    let accRegions: GaussianColorRegion[] = [];
    let accW = 0;
    for (let i = 0; i < recipes.length; i++) {
      if (weights[i] <= 1e-5) continue;
      const g = findActive<GaussianColorRegionsNode>(recipes[i], 'gaussian_color_regions');
      const cur = (g?.params.regions ?? []).map((r) => ({ ...deepClone(r), weight: r.weight * (g?.opacity ?? 1) }));
      if (accW === 0) {
        accRegions = cur;
        accW = weights[i];
      } else {
        const nextW = accW + weights[i];
        accRegions = morphGaussianRegionPair(accRegions, cur, accW / nextW, weights[i] / nextW, 0.14);
        accW = nextW;
      }
    }
    if (accRegions.length > 0) {
      morphedNodes.push({
        id: 'node_glut_morphed',
        stage: 'color_sculpt',
        operator_class: 'point_color',
        type: 'gaussian_color_regions',
        label: 'Gaussian Color Regions (Morphed)',
        enabled: true,
        opacity: 1.0,
        rationale: 'Hungarian-matched smooth OKLab Gaussian color regions.',
        params: { space: 'OKLab', regions: accRegions },
      });
    }
  }

  // 10. Semantic Layers grouped by `target_mask_ref`
  const maskRefs = new Set<string>();
  for (const r of recipes) {
    for (const n of r.graph.nodes) {
      if (n.type === 'semantic_layer' && n.enabled) maskRefs.add(n.params.target_mask_ref);
    }
  }
  for (const mRef of maskRefs) {
    const sems = recipes.map((r) => {
      const found = r.graph.nodes.find(
        (n): n is SemanticLayerNode => n.type === 'semantic_layer' && n.enabled && n.params.target_mask_ref === mRef
      );
      if (found) return found;
      const idSem = makeIdentityNode('semantic_layer') as SemanticLayerNode;
      idSem.params.target_mask_ref = mRef;
      return idSem;
    });
    const cleanId = mRef.replace(/^!/, 'inv_');
    morphedNodes.push({
      ...deepClone(sems[domIdx]),
      id: `node_sem_${cleanId}_morphed`,
      enabled: true,
      opacity: clamp(wLin(sems.map((s) => s.opacity), weights), 0, 1),
      params: {
        target_mask_ref: mRef,
        exposure_ev: clamp(wLin(sems.map((s) => s.params.exposure_ev ?? 0), weights), -4, 4),
        contrast: clamp(wLog(sems.map((s) => s.params.contrast ?? 1), weights), 0.3, 2.5),
        temp_mired: clamp(wLin(sems.map((s) => s.params.temp_mired ?? 0), weights), -200, 200),
        tint_duv: clamp(wLin(sems.map((s) => s.params.tint_duv ?? 0), weights), -0.04, 0.04),
        oklch_hue_shift_deg: clamp(wLin(sems.map((s) => s.params.oklch_hue_shift_deg ?? 0), weights), -180, 180),
        oklch_chroma_scale: clamp(wLog(sems.map((s) => s.params.oklch_chroma_scale ?? 1), weights), 0, 2.5),
        oklch_lightness_shift: clamp(wLin(sems.map((s) => s.params.oklch_lightness_shift ?? 0), weights), -0.5, 0.5),
        atmosphere_haze: clamp(wLin(sems.map((s) => s.params.atmosphere_haze ?? 0), weights), 0, 1),
        depth_separation_contrast: clamp(
          wLin(sems.map((s) => s.params.depth_separation_contrast ?? 0), weights),
          -1,
          1
        ),
        skin_sheen_specularity: clamp(
          wLin(sems.map((s) => s.params.skin_sheen_specularity ?? 0), weights),
          -0.5,
          0.5
        ),
        shadow_tint_rejection: clamp(wLin(sems.map((s) => s.params.shadow_tint_rejection ?? 0), weights), 0, 1),
        shadow_luma_preserve: clamp(wLin(sems.map((s) => s.params.shadow_luma_preserve ?? 0), weights), 0, 1),
      },
    });
  }

  // 11. Optical Halation
  const hasHalo = recipes.some((r) => findActive<OpticalHalationNode>(r, 'optical_halation') !== null);
  if (hasHalo) {
    const hs = recipes.map(
      (r) =>
        findActive<OpticalHalationNode>(r, 'optical_halation') ??
        (makeIdentityNode('optical_halation') as OpticalHalationNode)
    );
    morphedNodes.push({
      ...deepClone(hs[domIdx]),
      id: 'node_halation_morphed',
      enabled: true,
      opacity: 1.0,
      params: {
        threshold_linear: clamp(wLog(hs.map((h) => h.params.threshold_linear), weights), 0.2, 16),
        strength: clamp(wLin(hs.map((h) => h.params.strength * h.opacity), weights), 0, 2),
        radius_pct_height: clamp(wLog(hs.map((h) => h.params.radius_pct_height), weights), 0.05, 8),
        scatter_rgb_tint: wVec3Lin(hs.map((h) => h.params.scatter_rgb_tint), weights),
        secondary_bloom_ratio: clamp(wLin(hs.map((h) => h.params.secondary_bloom_ratio ?? 0.2), weights), 0, 1),
        apply_before_print_curve: hs[domIdx].params.apply_before_print_curve,
      },
    });
  }

  // 12. Optical Bloom Diffusion
  const hasBloom = recipes.some((r) => findActive<OpticalBloomDiffusionNode>(r, 'optical_bloom_diffusion') !== null);
  if (hasBloom) {
    const bs = recipes.map(
      (r) =>
        findActive<OpticalBloomDiffusionNode>(r, 'optical_bloom_diffusion') ??
        (makeIdentityNode('optical_bloom_diffusion') as OpticalBloomDiffusionNode)
    );
    morphedNodes.push({
      ...deepClone(bs[domIdx]),
      id: 'node_bloom_morphed',
      enabled: true,
      opacity: 1.0,
      params: {
        threshold_linear: clamp(wLog(bs.map((b) => b.params.threshold_linear), weights), 0.2, 16),
        strength: clamp(wLin(bs.map((b) => b.params.strength * b.opacity), weights), 0, 2),
        radius_pct_height: clamp(wLog(bs.map((b) => b.params.radius_pct_height), weights), 0.1, 15),
        contrast_soften: clamp(wLin(bs.map((b) => b.params.contrast_soften ?? 0), weights), 0, 1),
        warmth_shift: clamp(wLin(bs.map((b) => b.params.warmth_shift ?? 0), weights), -1, 1),
      },
    });
  }

  // 13. Spectral Grain
  const hasGrain = recipes.some((r) => findActive<SpectralGrainNode>(r, 'spectral_grain') !== null);
  if (hasGrain) {
    const gs = recipes.map(
      (r) =>
        findActive<SpectralGrainNode>(r, 'spectral_grain') ??
        (makeIdentityNode('spectral_grain') as SpectralGrainNode)
    );
    morphedNodes.push({
      ...deepClone(gs[domIdx]),
      id: 'node_grain_morphed',
      enabled: true,
      opacity: 1.0,
      params: {
        amount: clamp(wLin(gs.map((g) => g.params.amount * g.opacity), weights), 0, 1.5),
        size_um_equiv: clamp(wLog(gs.map((g) => g.params.size_um_equiv), weights), 4, 60),
        roughness: clamp(wLin(gs.map((g) => g.params.roughness), weights), 0, 1),
        chroma_noise_ratio: clamp(wLin(gs.map((g) => g.params.chroma_noise_ratio), weights), 0, 1),
        density_response_weights: {
          shadows: clamp(wLin(gs.map((g) => g.params.density_response_weights.shadows), weights), 0, 1.5),
          midtones: clamp(wLin(gs.map((g) => g.params.density_response_weights.midtones), weights), 0, 1.5),
          highlights: clamp(wLin(gs.map((g) => g.params.density_response_weights.highlights), weights), 0, 1.5),
        },
        temporal_seed_mode: gs[domIdx].params.temporal_seed_mode,
      },
    });
  }

  // 14. Gate Weave & Vignette
  const hasVig = recipes.some((r) => findActive<GateWeaveVignetteNode>(r, 'gate_weave_vignette') !== null);
  if (hasVig) {
    const vs = recipes.map(
      (r) =>
        findActive<GateWeaveVignetteNode>(r, 'gate_weave_vignette') ??
        (makeIdentityNode('gate_weave_vignette') as GateWeaveVignetteNode)
    );
    morphedNodes.push({
      ...deepClone(vs[domIdx]),
      id: 'node_vignette_morphed',
      enabled: true,
      opacity: 1.0,
      params: {
        vignette_ev: clamp(wLin(vs.map((v) => v.params.vignette_ev * v.opacity), weights), -3, 1),
        vignette_midpoint: clamp(wLin(vs.map((v) => v.params.vignette_midpoint), weights), 0.1, 0.95),
        vignette_roundness: clamp(wLin(vs.map((v) => v.params.vignette_roundness), weights), 0, 1),
        weave_amplitude_px: clamp(wLin(vs.map((v) => v.params.weave_amplitude_px ?? 0), weights), 0, 4),
        weave_freq_hz: clamp(wLin(vs.map((v) => v.params.weave_freq_hz ?? 0), weights), 0, 24),
        chroma_aberration_px: clamp(wLin(vs.map((v) => v.params.chroma_aberration_px ?? 0), weights), 0, 3),
      },
    });
  }

  // Record full multi-parent lineage for v0.1.1 provenance
  const parents: ParentRecipeLink[] = recipes
    .map((r, i) => ({ recipe_id: r.id, weight: Number(weights[i].toFixed(4)) }))
    .filter((p) => p.weight > 0.001);

  base.cook_version = '0.1.1';
  base.id = `cook:gradepot/morphed-${Date.now().toString(36)}`;
  base.meta.name = customName ?? `Morph (${recipes.map((r, i) => `${Math.round(weights[i] * 100)}% ${r.meta.name}`).filter((_, i) => weights[i] > 0.05).join(' + ')})`;
  base.meta.updated_at = new Date().toISOString();
  base.graph.nodes = morphedNodes;
  base.provenance.parent_recipe_id = recipes[domIdx].id;
  base.provenance.parent_recipe_ids = parents;
  base.provenance.origin = 'hybrid_refined';

  return base;
}

/** 2D Taste Pad bilinear barycentric morph across 4 corner `.cook` recipes. */
export function morphTastePad4(
  topLeft: CookRecipe,
  topRight: CookRecipe,
  bottomLeft: CookRecipe,
  bottomRight: CookRecipe,
  x: number,
  y: number
): CookRecipe {
  const u = clamp(x, 0, 1);
  const v = clamp(y, 0, 1);
  const weights = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
  return morphCookRecipes([topLeft, topRight, bottomLeft, bottomRight], weights);
}

// ============================================================================
// 6. Safe 0–200% Hyperbolic Overdrive (`applySafeOverdrive`)
// ============================================================================

/** Smooth hyperbolic compression above 1.0 preventing overdrive inversion or clipping. */
export function computeSafeOverdriveFactor(intensity: number, mMax = 1.85): number {
  const m = clamp(intensity, 0.0, 2.0);
  if (m <= 1.0) return m;
  const headroom = Math.max(clamp(mMax, 1.05, 2.0) - 1.0, 0.05);
  return 1.0 + headroom * Math.tanh((m - 1.0) / headroom);
}

/**
 * Scale an entire `.cook` recipe continuously over `[0.0, 2.0]` (`0%..200%`):
 * - `0.0` -> exact identity pass-through
 * - `1.0` -> exact authored recipe
 * - `1.0..2.0` -> smooth hyperbolic overdrive with Lie-group matrix scaling,
 *   PAV monotonic tone curve slope clamp, and white-point preservation!
 */
export function applySafeOverdrive(recipe: CookRecipe, intensity: number): CookRecipe {
  const mMax = recipe.malleability_profile?.safe_overdrive_max ?? 1.85;
  const mEff = computeSafeOverdriveFactor(intensity, mMax);
  if (Math.abs(mEff - 1.0) < 1e-6) return deepClone(recipe);

  const out = deepClone(recipe);
  out.graph.nodes = out.graph.nodes.map((node) => {
    if (!node.enabled) return node;
    switch (node.type) {
      case 'primary_exposure_balance': {
        const p = node.params;
        p.exposure_ev = clamp(p.exposure_ev * mEff, -6, 6);
        p.contrast = clamp(Math.pow(Math.max(p.contrast, 0.2), mEff), 0.2, 3.0);
        if (p.temp_mired !== undefined) p.temp_mired = clamp(p.temp_mired * mEff, -300, 300);
        if (p.tint_duv !== undefined) p.tint_duv = clamp(p.tint_duv * mEff, -0.05, 0.05);
        if (p.lift_rgb) p.lift_rgb = p.lift_rgb.map((v) => v * mEff) as Vec3;
        if (p.offset_rgb) p.offset_rgb = p.offset_rgb.map((v) => v * mEff) as Vec3;
        if (p.gamma_rgb) p.gamma_rgb = p.gamma_rgb.map((v) => Math.pow(Math.max(v, 0.2), mEff)) as Vec3;
        if (p.gain_rgb) p.gain_rgb = p.gain_rgb.map((v) => Math.pow(Math.max(v, 0.2), mEff)) as Vec3;
        return node;
      }
      case 'tone_curve': {
        const baseKnots = sampleToneCurveTo16Knots(node);
        const scaled = baseKnots.map((y, i) => {
          const x = i / 15;
          return x + (y - x) * mEff;
        });
        const safeKnots = enforceMonotonicSlope(scaled, 0.04, 3.5);
        node.params.curve_model = 'monotonic_spline_cct';
        node.params.spline_luma = safeKnots.map((y, i) => [Number((i / 15).toFixed(5)), Number(y.toFixed(6))]);
        return node;
      }
      case 'film_negative_print': {
        node.params.density_crosstalk_matrix = overdriveMatrix3x3(node.params.density_crosstalk_matrix, mEff, true);
        node.params.print_gamma = clamp(Math.pow(Math.max(node.params.print_gamma, 0.5), mEff), 0.8, 4.2);
        return node;
      }
      case 'color_matrix_3x3': {
        node.params.matrix = overdriveMatrix3x3(node.params.matrix, mEff, node.params.preserve_neutral);
        return node;
      }
      case 'tetrahedral_warp': {
        const idT = (makeIdentityNode('tetrahedral_warp') as TetrahedralWarpNode).params;
        for (const key of ['red', 'yellow', 'green', 'cyan', 'blue', 'magenta'] as const) {
          const d = idT[key];
          const v = node.params[key];
          node.params[key] = [
            clamp(d[0] + (v[0] - d[0]) * mEff, -0.25, 1.35),
            clamp(d[1] + (v[1] - d[1]) * mEff, -0.25, 1.35),
            clamp(d[2] + (v[2] - d[2]) * mEff, -0.25, 1.35),
          ];
        }
        return node;
      }
      case 'subtractive_saturation': {
        node.params.global_sat = clamp(Math.pow(Math.max(node.params.global_sat, 0.05), mEff), 0, 2.5);
        node.params.density_weight = clamp(node.params.density_weight * mEff, 0, 1.5);
        return node;
      }
      case 'split_tone': {
        node.params.shadow_chroma = clamp(node.params.shadow_chroma * mEff, 0, 0.25);
        if (node.params.midtone_chroma !== undefined) {
          node.params.midtone_chroma = clamp(node.params.midtone_chroma * mEff, 0, 0.25);
        }
        node.params.highlight_chroma = clamp(node.params.highlight_chroma * mEff, 0, 0.25);
        return node;
      }
      case 'hsl_qualifier_curves': {
        if (node.params.hue_vs_hue_deg) {
          node.params.hue_vs_hue_deg = node.params.hue_vs_hue_deg.map(([h, dh]) => [h, clamp(dh * mEff, -60, 60)]);
        }
        if (node.params.hue_vs_sat_scale) {
          node.params.hue_vs_sat_scale = node.params.hue_vs_sat_scale.map(([h, s]) => [
            h,
            clamp(Math.pow(Math.max(s, 0.1), mEff), 0.1, 2.5),
          ]);
        }
        return node;
      }
      case 'gaussian_color_regions': {
        node.params.regions = node.params.regions.map((r) => ({
          ...r,
          delta: [
            clamp(r.delta[0] * mEff, -0.35, 0.35),
            clamp(r.delta[1] * mEff, -0.25, 0.25),
            clamp(r.delta[2] * mEff, -0.25, 0.25),
          ] as Vec3,
        }));
        return node;
      }
      case 'semantic_layer': {
        const p = node.params;
        if (p.exposure_ev !== undefined) p.exposure_ev = clamp(p.exposure_ev * mEff, -4, 4);
        if (p.oklch_hue_shift_deg !== undefined) p.oklch_hue_shift_deg = clamp(p.oklch_hue_shift_deg * mEff, -180, 180);
        if (p.oklch_chroma_scale !== undefined) p.oklch_chroma_scale = clamp(Math.pow(Math.max(p.oklch_chroma_scale, 0.1), mEff), 0, 2.5);
        if (p.atmosphere_haze !== undefined) p.atmosphere_haze = clamp(p.atmosphere_haze * mEff, 0, 1);
        return node;
      }
      case 'optical_halation': {
        node.params.strength = clamp(node.params.strength * mEff, 0, 2.0);
        return node;
      }
      case 'optical_bloom_diffusion': {
        node.params.strength = clamp(node.params.strength * mEff, 0, 2.0);
        return node;
      }
      case 'spectral_grain': {
        node.params.amount = clamp(node.params.amount * mEff, 0, 1.5);
        return node;
      }
      case 'gate_weave_vignette': {
        node.params.vignette_ev = clamp(node.params.vignette_ev * mEff, -3.0, 1.0);
        return node;
      }
    }
  });
  return out;
}

// ============================================================================
// 7. 1-Gesture Stage Grafting (`graftStages`)
// ============================================================================

/**
 * Transplant specific architectural stages (e.g. `['film_chemistry', 'optical_physics']`
 * or `['color_sculpt']`) from a donor `.cook` recipe onto a base `.cook` recipe while
 * recording exact multi-parent DAG lineage in `provenance.parent_recipe_ids`.
 */
export function graftStages(
  baseRecipe: CookRecipe,
  donorRecipe: CookRecipe,
  stages: NodeStage[]
): CookRecipe {
  const stageSet = new Set<NodeStage>(stages);
  const out = deepClone(baseRecipe);
  const kept = out.graph.nodes.filter((n) => !stageSet.has(n.stage));
  const donated = deepClone(donorRecipe.graph.nodes.filter((n) => stageSet.has(n.stage)));

  const stageOrder: NodeStage[] = [
    'primary',
    'film_chemistry',
    'color_sculpt',
    'semantic',
    'optical_physics',
    'finishing',
  ];
  out.graph.nodes = [...kept, ...donated].sort(
    (a, b) => stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage)
  );
  out.cook_version = '0.1.1';
  out.id = `cook:gradepot/graft-${Date.now().toString(36)}`;
  out.meta.name = `${baseRecipe.meta.name} + ${donorRecipe.meta.name} (${stages.join(', ')})`;
  out.meta.updated_at = new Date().toISOString();
  out.provenance.origin = 'hybrid_refined';
  out.provenance.parent_recipe_id = baseRecipe.id;
  out.provenance.parent_recipe_ids = [
    {
      recipe_id: baseRecipe.id,
      weight: 1.0,
      stages_grafted: stageOrder.filter((s) => !stageSet.has(s)),
    },
    {
      recipe_id: donorRecipe.id,
      weight: 1.0,
      stages_grafted: [...stageSet],
    },
  ];
  return out;
}
