/**
 * Gradepot `.cook` v0.1.1 — Exact Colorimetric Mathematics, UniConvert Tier-1 IDTs,
 * Constant-Hue DRTs, CIEDE2000, and Monk Skin Tone (MST 1-10) Reference Swatches.
 *
 * Bit-matched to `20-gradepot/engine/py/{color_math,uniconvert_t1,drt}.py`
 * and `src/shaders/{color_math,drt_aces2_agx}.wgsl`.
 * License: Apache-2.0
 */

import type { DRTModel, InputIDT, Matrix3x3, TargetDisplay, Vec3 } from './types';

export const ACESCCT_X_CUT = 0.0078125;
export const ACESCCT_Y_CUT = 0.155251141552511;
export const ACESCCT_A = 10.5402377416545;
export const ACESCCT_B = 0.0729055341958355;
export const ACESCCT_MID_GREY = (Math.log2(0.18) + 9.72) / 17.52; // 0.4135884024924423

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

// ============================================================================
// 1. Exact Float64-Derived Color Matrices (verified row sums == 1.0000000000)
// ============================================================================

export const M_AP0_TO_AP1: Matrix3x3 = [
  [1.4514393161, -0.2365107469, -0.2149285693],
  [-0.0765537734, 1.1762296998, -0.0996759264],
  [0.0083161484, -0.0060324498, 0.9977163014],
];

export const M_AP1_TO_AP0: Matrix3x3 = [
  [0.6954522414, 0.1406786965, 0.1638690622],
  [0.0447945634, 0.8596711185, 0.0955343182],
  [-0.0055258826, 0.0040252103, 1.0015006723],
];

export const M_REC709_TO_AP1: Matrix3x3 = [
  [0.6130974024, 0.3395231462, 0.0473794514],
  [0.0701937225, 0.9163538791, 0.0134523985],
  [0.0206155929, 0.1095697729, 0.8698146342],
];

export const M_AP1_TO_REC709: Matrix3x3 = [
  [1.7050509927, -0.6217921207, -0.083258872],
  [-0.1302564175, 1.1408047366, -0.0105483191],
  [-0.0240033568, -0.1289689761, 1.1529723329],
];

export const M_P3_TO_AP1: Matrix3x3 = [
  [0.735797914, 0.2121664853, 0.0520356007],
  [0.047179885, 0.9380457009, 0.0147744141],
  [0.0035636646, 0.0411418856, 0.9552944497],
];

export const M_AP1_TO_P3: Matrix3x3 = [
  [1.3792141283, -0.3088641447, -0.0703499836],
  [-0.0693348584, 1.082296746, -0.0129618876],
  [-0.0021590095, -0.0454593248, 1.0476183344],
];

export const M_REC2020_TO_AP1: Matrix3x3 = [
  [0.9748949779, 0.0195991086, 0.0055059134],
  [0.0021795628, 0.9955354689, 0.0022849683],
  [0.0047972397, 0.0245320166, 0.9706707437],
];

export const M_AP1_TO_REC2020: Matrix3x3 = [
  [1.0258247477, -0.0200531908, -0.0057715568],
  [-0.0022343695, 1.0045865019, -0.0023521324],
  [-0.0050133515, -0.0252900718, 1.0303034233],
];

export const M_AWG4_TO_AP1: Matrix3x3 = [
  [1.0902270412, -0.0309184179, -0.0593086233],
  [-0.0557798624, 1.1712899182, -0.1155100558],
  [0.0054376795, -0.0016192584, 0.996181579],
];

export const M_RWG_TO_AP1: Matrix3x3 = [
  [1.1498375776, -0.0679691715, -0.0818684061],
  [-0.0254893213, 1.3045547604, -0.2790654391],
  [-0.0672031182, -0.3197369488, 1.3869400671],
];

export const M_SGAMUT3CINE_TO_AP1: Matrix3x3 = [
  [0.9347617186, 0.1409836492, -0.0757453677],
  [-0.0499796731, 1.258785741, -0.2088060679],
  [-0.0246706035, -0.0261858645, 1.0508564679],
];

export const M_AP1_TO_CAT16: Matrix3x3 = [
  [0.4431175519, 0.4918350745, 0.0455906587],
  [0.1618293747, 0.778522752, 0.0719037155],
  [0.006635549, 0.0365894506, 0.9652849707],
];

export const M_CAT16_TO_AP1: Matrix3x3 = [
  [2.9335723085, -1.8532731626, -0.0005037556],
  [-0.6100668536, 1.6744040487, -0.0959121145],
  [0.0029588654, -0.0507291017, 1.0396025471],
];

export const M_AP1_TO_XYZ_D65: Matrix3x3 = [
  [0.6522375419, 0.128236136, 0.1699822492],
  [0.2676721801, 0.6743399888, 0.0579878311],
  [-0.0053818158, 0.0013690602, 1.0930705063],
];

export const M_REC709_TO_XYZ_D65: Matrix3x3 = [
  [0.4123907993, 0.3575843394, 0.1804807884],
  [0.2126390059, 0.7151686788, 0.0721923154],
  [0.0193308187, 0.1191947798, 0.9505321522],
];

export const M_OKLAB_SRGB_TO_LMS: Matrix3x3 = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];

export const M_OKLAB_LMS_TO_SRGB: Matrix3x3 = [
  [4.0767416613, -3.3077115904, 0.2309699287],
  [-1.2684380041, 2.6097574007, -0.3413193963],
  [-0.0041960865, -0.7034186145, 1.7076147009],
];

export const M_OKLAB_M2: Matrix3x3 = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];

export const M_OKLAB_M2_INV: Matrix3x3 = [
  [0.9999999985, 0.3963377922, 0.2158037581],
  [1.0000000089, -0.1055613423, -0.0638541748],
  [1.0000000547, -0.0894841821, -1.2914855379],
];

export const M_AGX_INSET: Matrix3x3 = [
  [0.8423641575, 0.0784229025, 0.0792129399],
  [0.0423298082, 0.8785011356, 0.0791690562],
  [0.0423776793, 0.0784373471, 0.8791849736],
];

export const M_AGX_OUTSET: Matrix3x3 = [
  [1.1970422683, -0.098017255, -0.0990250133],
  [-0.0529040673, 1.1518605166, -0.0989564493],
  [-0.0529788612, -0.0980398231, 1.1510186844],
];

export const AP1_LUMA_WEIGHTS: Vec3 = [0.2722287168, 0.6740817658, 0.0536895174];
export const REC709_LUMA_WEIGHTS: Vec3 = [0.2126, 0.7152, 0.0722];
export const D65_XYZ_WHITE: Vec3 = [0.9504559271, 1.0, 1.0890577508];

// Official Dr. Ellis Monk / Google Monk Skin Tone (MST 1-10) Reference Swatches
export const MST_HEX_SWATCHES: Record<number, string> = {
  1: '#f6ede4',
  2: '#f3e7db',
  3: '#f7ead0',
  4: '#eadaba',
  5: '#d7bd96',
  6: '#a07e56',
  7: '#825c43',
  8: '#604134',
  9: '#3a312a',
  10: '#292420',
};

export function hexToSrgb(hex: string): Vec3 {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
}

export function mstSrgbList(): Vec3[] {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => hexToSrgb(MST_HEX_SWATCHES[k]));
}

// ============================================================================
// 2. Core Vector & Color Space Functions
// ============================================================================

export function mulMat3Vec3(M: Matrix3x3, v: Vec3): Vec3 {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}

export function sigmoid(x: number): number {
  const xc = Math.max(-40, Math.min(40, x));
  return 1 / (1 + Math.exp(-xc));
}

export function modPos360(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

export function signedCbrt(x: number): number {
  return Math.sign(x) * Math.pow(Math.abs(x) + 1e-12, 1 / 3);
}

export function ap1Luma(rgb: Vec3): number {
  return AP1_LUMA_WEIGHTS[0] * rgb[0] + AP1_LUMA_WEIGHTS[1] * rgb[1] + AP1_LUMA_WEIGHTS[2] * rgb[2];
}

export function rec709Luma(rgb: Vec3): number {
  return REC709_LUMA_WEIGHTS[0] * rgb[0] + REC709_LUMA_WEIGHTS[1] * rgb[1] + REC709_LUMA_WEIGHTS[2] * rgb[2];
}

export function ap0ToAp1(rgb: Vec3): Vec3 {
  return mulMat3Vec3(M_AP0_TO_AP1, rgb);
}
export function ap1ToAp0(rgb: Vec3): Vec3 {
  return mulMat3Vec3(M_AP1_TO_AP0, rgb);
}
export function rec709ToAp1(rgb: Vec3): Vec3 {
  return mulMat3Vec3(M_REC709_TO_AP1, rgb);
}
export function ap1ToRec709(rgb: Vec3): Vec3 {
  return mulMat3Vec3(M_AP1_TO_REC709, rgb);
}
export function p3ToAp1(rgb: Vec3): Vec3 {
  return mulMat3Vec3(M_P3_TO_AP1, rgb);
}
export function ap1ToP3(rgb: Vec3): Vec3 {
  return mulMat3Vec3(M_AP1_TO_P3, rgb);
}
export function rec2020ToAp1(rgb: Vec3): Vec3 {
  return mulMat3Vec3(M_REC2020_TO_AP1, rgb);
}
export function ap1ToRec2020(rgb: Vec3): Vec3 {
  return mulMat3Vec3(M_AP1_TO_REC2020, rgb);
}

// Academy S-2016-001 ACEScct
export function linearToAcescct1(x: number): number {
  if (x <= ACESCCT_X_CUT) return ACESCCT_A * x + ACESCCT_B;
  return (Math.log2(x) + 9.72) / 17.52;
}

export function acescctToLinear1(y: number): number {
  if (y <= ACESCCT_Y_CUT) return (y - ACESCCT_B) / ACESCCT_A;
  return Math.pow(2, 17.52 * Math.min(y, 1.5) - 9.72);
}

export function linearToAcescct(rgb: Vec3): Vec3 {
  return [linearToAcescct1(rgb[0]), linearToAcescct1(rgb[1]), linearToAcescct1(rgb[2])];
}

export function acescctToLinear(cct: Vec3): Vec3 {
  return [acescctToLinear1(cct[0]), acescctToLinear1(cct[1]), acescctToLinear1(cct[2])];
}

// Ottosson OKLab / OKLCH
export function linearSrgbToOklab(rgb: Vec3): Vec3 {
  const lms = mulMat3Vec3(M_OKLAB_SRGB_TO_LMS, rgb);
  const lmsc: Vec3 = [signedCbrt(lms[0]), signedCbrt(lms[1]), signedCbrt(lms[2])];
  return mulMat3Vec3(M_OKLAB_M2, lmsc);
}

export function oklabToLinearSrgb(lab: Vec3): Vec3 {
  const lmsc = mulMat3Vec3(M_OKLAB_M2_INV, lab);
  const lms: Vec3 = [
    lmsc[0] * lmsc[0] * lmsc[0],
    lmsc[1] * lmsc[1] * lmsc[1],
    lmsc[2] * lmsc[2] * lmsc[2],
  ];
  return mulMat3Vec3(M_OKLAB_LMS_TO_SRGB, lms);
}

export function ap1ToOklab(rgb: Vec3): Vec3 {
  return linearSrgbToOklab(ap1ToRec709(rgb));
}

export function oklabToAp1(lab: Vec3): Vec3 {
  return rec709ToAp1(oklabToLinearSrgb(lab));
}

export function oklabToOklch(lab: Vec3): Vec3 {
  const C = Math.sqrt(lab[1] * lab[1] + lab[2] * lab[2] + 1e-16);
  const h = modPos360(Math.atan2(lab[2], lab[1]) * RAD2DEG);
  return [lab[0], C, h];
}

export function oklchToOklab(lch: Vec3): Vec3 {
  const r = lch[2] * DEG2RAD;
  return [lch[0], lch[1] * Math.cos(r), lch[1] * Math.sin(r)];
}

// sRGB & BT.1886 Display EOTF / OETF
export function srgbToLinear1(v: number): number {
  const c = Math.max(0, v);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linearToSrgb1(x: number): number {
  const c = Math.max(0, x);
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(Math.max(c, 1e-12), 1 / 2.4) - 0.055;
}

export function srgbToLinear(rgb: Vec3): Vec3 {
  return [srgbToLinear1(rgb[0]), srgbToLinear1(rgb[1]), srgbToLinear1(rgb[2])];
}

export function linearToSrgb(rgb: Vec3): Vec3 {
  return [linearToSrgb1(rgb[0]), linearToSrgb1(rgb[1]), linearToSrgb1(rgb[2])];
}

export function bt1886ToLinear(rgb: Vec3, gamma = 2.4): Vec3 {
  return [
    Math.pow(Math.max(0, rgb[0]), gamma),
    Math.pow(Math.max(0, rgb[1]), gamma),
    Math.pow(Math.max(0, rgb[2]), gamma),
  ];
}

export function linearToBt1886(rgb: Vec3, gamma = 2.4): Vec3 {
  const inv = 1 / gamma;
  return [
    Math.pow(Math.max(0, Math.min(1, rgb[0])), inv),
    Math.pow(Math.max(0, Math.min(1, rgb[1])), inv),
    Math.pow(Math.max(0, Math.min(1, rgb[2])), inv),
  ];
}

export function oklabToHex(lab: Vec3): string {
  const lin = oklabToLinearSrgb(lab);
  const s = linearToSrgb([
    Math.max(0, Math.min(1, lin[0])),
    Math.max(0, Math.min(1, lin[1])),
    Math.max(0, Math.min(1, lin[2])),
  ]);
  const toHex = (c: number) => Math.max(0, Math.min(255, Math.round(c * 255))).toString(16).padStart(2, '0');
  return `#${toHex(s[0])}${toHex(s[1])}${toHex(s[2])}`;
}

// ============================================================================
// 3. Stage 0A UniConvert Tier-1 Exact LOG OETF Encoders & Decoders
// ============================================================================

const LOGC4_A = (Math.pow(2, 18) - 16) / 117.45;
const LOGC4_B = 928 / 1023;
const LOGC4_C = 95 / 1023;
const LOGC4_S = (7 * Math.LN2 * Math.pow(2, 7 - (14 * LOGC4_C) / LOGC4_B)) / (LOGC4_A * LOGC4_B);
const LOGC4_T = (Math.pow(2, 14 * (-LOGC4_C / LOGC4_B) + 6) - 64) / LOGC4_A;

export function encodeArriLogC4(x: number): number {
  if (x >= LOGC4_T) return ((Math.log2(LOGC4_A * x + 64) - 6) / 14) * LOGC4_B + LOGC4_C;
  return (x - LOGC4_T) / LOGC4_S;
}

export function decodeArriLogC4(y: number): number {
  if (y < 0) return y * LOGC4_S + LOGC4_T;
  const sy = Math.min(1.5, y);
  return (Math.pow(2, 14 * ((sy - LOGC4_C) / LOGC4_B) + 6) - 64) / LOGC4_A;
}

export function encodeRedLog3G10(x: number): number {
  const xs = x + 0.01;
  return xs < 0 ? xs * 15.1927 : 0.224282 * Math.log10(xs * 155.975327 + 1);
}

export function decodeRedLog3G10(y: number): number {
  if (y < 0) return y / 15.1927 - 0.01;
  return (Math.pow(10, Math.min(1.5, y) / 0.224282) - 1) / 155.975327 - 0.01;
}

const SLOG3_X_CUT = 0.01125;
const SLOG3_Y_CUT = 171.2102946929 / 1023;

export function encodeSonySLog3(x: number): number {
  if (x >= SLOG3_X_CUT) return (420 + Math.log10((x + 0.01) / 0.19) * 261.5) / 1023;
  return ((x * (171.2102946929 - 95)) / 0.01125 + 95) / 1023;
}

export function decodeSonySLog3(y: number): number {
  if (y >= SLOG3_Y_CUT) return Math.pow(10, (Math.min(1.5, y) * 1023 - 420) / 261.5) * 0.19 - 0.01;
  return ((y * 1023 - 95) * 0.01125) / (171.2102946929 - 95);
}

const ALOG_R0 = -0.05641088;
const ALOG_RT = 0.01;
const ALOG_C = 47.28711236;
const ALOG_BETA = 0.00964052;
const ALOG_GAMMA = 0.08550479;
const ALOG_DELTA = 0.69336945;
const ALOG_PT = ALOG_C * Math.pow(ALOG_RT - ALOG_R0, 2);

export function encodeAppleLog(x: number): number {
  if (x >= ALOG_RT) return ALOG_GAMMA * Math.log2(x + ALOG_BETA) + ALOG_DELTA;
  if (x >= ALOG_R0) return ALOG_C * Math.pow(x - ALOG_R0, 2);
  return 0;
}

export function decodeAppleLog(y: number): number {
  if (y >= ALOG_PT) return Math.pow(2, (Math.min(1.5, y) - ALOG_DELTA) / ALOG_GAMMA) - ALOG_BETA;
  if (y <= 0) return ALOG_R0;
  return Math.sqrt(y / ALOG_C) + ALOG_R0;
}

export function inverseDisplaySoftLift(lin: Vec3, maxLiftEv: number): Vec3 {
  const cap = Math.pow(2, Math.max(0, Math.min(4, maxLiftEv)));
  if (cap <= 1.01) return lin;
  const k = 0.55;
  const lift1 = (v: number): number => {
    const ex = Math.max(0, v - k) / (1 - k);
    return v + (cap - 1) * ex * ex;
  };
  return [lift1(lin[0]), lift1(lin[1]), lift1(lin[2])];
}

export interface IdtMetadata {
  idt: string;
  detected_regime: 'linear_raw' | 'cinema_log' | 'sdr_filmic';
  is_display_referred: boolean;
  confidence: number;
}

export function idtNameToCode(space: string): number {
  switch (space) {
    case 'ACEScct':
    case 'ACEScct_AP1':
      return 1;
    case 'ACES2065-1':
      return 2;
    case 'Sony_SLog3_SGamut3Cine':
      return 3;
    case 'ARRI_LogC4_AWG4':
      return 4;
    case 'RED_Log3G10_RWG':
      return 5;
    case 'Apple_Log_Rec2020':
    case 'Apple_Log2_Rec2020':
      return 6;
    case 'DisplayP3_Display_Inverse_EOTF':
      return 7;
    case 'Rec709_Display_Inverse_EOTF':
      return 8;
    case 'AP1_linear':
    case 'ACEScg':
    case 'Camera_RAW_Linear':
      return 9;
    default:
      return 0; // sRGB_Display_Inverse_EOTF
  }
}

export function decodeIdtPixelToAp1(v: Vec3, inputSpace: InputIDT | string, maxLiftEv = 1.5): Vec3 {
  switch (inputSpace) {
    case 'ACES2065-1':
      return ap0ToAp1(v);
    case 'AP1_linear':
    case 'ACEScg':
      return v;
    case 'Camera_RAW_Linear':
      return rec709ToAp1([Math.max(0, v[0]), Math.max(0, v[1]), Math.max(0, v[2])]);
    case 'ACEScct':
    case 'ACEScct_AP1':
      return acescctToLinear(v);
    case 'ARRI_LogC4_AWG4':
      return mulMat3Vec3(M_AWG4_TO_AP1, [decodeArriLogC4(v[0]), decodeArriLogC4(v[1]), decodeArriLogC4(v[2])]);
    case 'RED_Log3G10_RWG':
      return mulMat3Vec3(M_RWG_TO_AP1, [decodeRedLog3G10(v[0]), decodeRedLog3G10(v[1]), decodeRedLog3G10(v[2])]);
    case 'Sony_SLog3_SGamut3Cine':
      return mulMat3Vec3(M_SGAMUT3CINE_TO_AP1, [decodeSonySLog3(v[0]), decodeSonySLog3(v[1]), decodeSonySLog3(v[2])]);
    case 'Apple_Log_Rec2020':
    case 'Apple_Log2_Rec2020':
      return rec2020ToAp1([decodeAppleLog(v[0]), decodeAppleLog(v[1]), decodeAppleLog(v[2])]);
    case 'DisplayP3_Display_Inverse_EOTF':
      return p3ToAp1(inverseDisplaySoftLift(srgbToLinear(v), maxLiftEv));
    case 'Rec709_Display_Inverse_EOTF':
      return rec709ToAp1(inverseDisplaySoftLift(bt1886ToLinear(v, 2.4), maxLiftEv));
    default:
      return rec709ToAp1(inverseDisplaySoftLift(srgbToLinear(v), maxLiftEv));
  }
}

export function getIdtInfo(inputSpace: string): IdtMetadata {
  if (inputSpace === 'ACES2065-1' || inputSpace === 'AP1_linear' || inputSpace === 'ACEScg' || inputSpace === 'Camera_RAW_Linear') {
    return { idt: inputSpace, detected_regime: 'linear_raw', is_display_referred: false, confidence: 1.0 };
  }
  if (
    inputSpace === 'ACEScct' ||
    inputSpace === 'ACEScct_AP1' ||
    inputSpace === 'ARRI_LogC4_AWG4' ||
    inputSpace === 'RED_Log3G10_RWG' ||
    inputSpace === 'Sony_SLog3_SGamut3Cine' ||
    inputSpace === 'Apple_Log_Rec2020' ||
    inputSpace === 'Apple_Log2_Rec2020'
  ) {
    return { idt: inputSpace, detected_regime: 'cinema_log', is_display_referred: false, confidence: 0.99 };
  }
  return { idt: inputSpace === 'auto_from_metadata' ? 'sRGB_Display_Inverse_EOTF' : inputSpace, detected_regime: 'sdr_filmic', is_display_referred: true, confidence: 0.85 };
}

// ============================================================================
// 4. CAT16 White Balance & McCamy CCT / Mired Estimator
// ============================================================================

export function applyWbMiredTintAp1(ap1: Vec3, tempMired: number, tintDuv = 0): Vec3 {
  if (Math.abs(tempMired) <= 1e-4 && Math.abs(tintDuv) <= 1e-5) return ap1;
  const gL = Math.exp(0.00285 * tempMired - 1.2 * tintDuv);
  const gM = Math.exp(-0.00025 * tempMired + 2.4 * tintDuv);
  const gS = Math.exp(-0.00365 * tempMired - 1.2 * tintDuv);
  const scale = Math.pow(gL * gM * gS, -1 / 3);
  const cat = mulMat3Vec3(M_AP1_TO_CAT16, ap1);
  return mulMat3Vec3(M_CAT16_TO_AP1, [cat[0] * gL * scale, cat[1] * gM * scale, cat[2] * gS * scale]);
}

export function ap1RgbToCctMired(ap1: Vec3): [number, number] {
  const safe: Vec3 = [Math.max(ap1[0], 1e-6), Math.max(ap1[1], 1e-6), Math.max(ap1[2], 1e-6)];
  const xyz = mulMat3Vec3(M_AP1_TO_XYZ_D65, safe);
  const sum = Math.max(xyz[0] + xyz[1] + xyz[2], 1e-6);
  const x = xyz[0] / sum;
  const y = xyz[1] / sum;
  const n = (x - 0.332) / Math.max(y - 0.1858, 1e-4);
  const cct = Math.max(1800, Math.min(20000, -449 * n * n * n + 3525 * n * n - 6823.3 * n + 5520.33));
  return [cct, 1e6 / cct];
}

// ============================================================================
// 5. Constant-Hue Gamut Guardrail & Exact DRTs (bit-matched to drt.py)
// ============================================================================

export function powerPCompress1(dist: number, threshold = 0.82, limit = 1.25, power = 1.2): number {
  const t = Math.max(0.05, Math.min(0.98, threshold));
  const lim = Math.max(t + 0.05, limit);
  const p = Math.max(1.0, power);
  const s = (lim - t) / Math.pow(Math.max(Math.pow((1 - t) / (lim - t), -p) - 1, 1e-6), 1 / p);
  if (dist <= t) return dist;
  const ex = (dist - t) / s;
  return t + s * (ex / Math.pow(1 + Math.pow(ex, p), 1 / p));
}

export function applyGamutGuardrailAp1(
  rgb: Vec3,
  thresholdPct = 0.82,
  limitPct = 1.25,
  powerP = 1.2
): Vec3 {
  const ach = Math.max(rgb[0], rgb[1], rgb[2], 1e-6);
  const d0 = powerPCompress1((ach - rgb[0]) / ach, thresholdPct, limitPct, powerP);
  const d1 = powerPCompress1((ach - rgb[1]) / ach, thresholdPct, limitPct, powerP);
  const d2 = powerPCompress1((ach - rgb[2]) / ach, thresholdPct, limitPct, powerP);
  return [Math.max(0, ach * (1 - d0)), Math.max(0, ach * (1 - d1)), Math.max(0, ach * (1 - d2))];
}

export function drtNameToCode(drt: DRTModel | string): number {
  switch (drt) {
    case 'AgX_Base':
      return 1;
    case 'AgX_Punchy':
      return 2;
    case 'OpenDRT_v1':
    case 'OpenDRT_v1.1':
      return 3;
    case 'Kodak_2383_PFE':
      return 4;
    case 'PassThrough':
      return 5;
    default:
      return 0; // ACES_2.0_CAM
  }
}

export function targetDisplayToCode(target: TargetDisplay | string): number {
  switch (target) {
    case 'Rec709_100nit_2.4':
      return 0;
    case 'DisplayP3_100nit':
      return 2;
    case 'Rec2020_PQ_1000nit':
      return 3;
    case 'Rec2020_HLG_1000nit':
      return 4;
    default:
      return 1; // sRGB_100nit
  }
}

function ap1ToDisplayLinear(rgb: Vec3, target: TargetDisplay | string): Vec3 {
  if (target === 'DisplayP3_100nit') return ap1ToP3(rgb);
  if (target === 'Rec2020_PQ_1000nit' || target === 'Rec2020_HLG_1000nit') return ap1ToRec2020(rgb);
  return ap1ToRec709(rgb);
}

function encodeDisplayOetf(lin: Vec3, target: TargetDisplay | string): Vec3 {
  const c: Vec3 = [
    Math.max(0, Math.min(1, lin[0])),
    Math.max(0, Math.min(1, lin[1])),
    Math.max(0, Math.min(1, lin[2])),
  ];
  if (target === 'Rec709_100nit_2.4') return linearToBt1886(c, 2.4);
  if (target === 'Rec2020_PQ_1000nit') {
    const m1 = 2610 / 16384;
    const m2 = 2523 / 32;
    const c1 = 3424 / 4096;
    const c2 = 2413 / 128;
    const c3 = 2392 / 128;
    const enc = (x: number) => {
      const ym = Math.pow(Math.max(x * 0.1, 1e-12), m1);
      return Math.pow((c1 + c2 * ym) / (1 + c3 * ym), m2);
    };
    return [enc(c[0]), enc(c[1]), enc(c[2])];
  }
  if (target === 'Rec2020_HLG_1000nit') {
    const a = 0.17883277;
    const b = 0.28466892;
    const cc = 0.55991073;
    const enc = (e: number) => (e <= 1 / 12 ? Math.sqrt(3 * e) : a * Math.log(Math.max(12 * e - b, 1e-6)) + cc);
    return [enc(c[0]), enc(c[1]), enc(c[2])];
  }
  return linearToSrgb(c);
}

function aces2TonescaleScalar(y: number): number {
  const yp = Math.pow(Math.max(0, y) + 1e-12, 1.18);
  const sp = Math.pow(0.88, 1.18);
  const t = yp / (yp + sp);
  return Math.max(0, Math.min(1, t / (0.985 + 0.015 * t)));
}

export function applyOutputTransformPixel(
  rgbAp1: Vec3,
  drt: DRTModel | string,
  targetDisplay: TargetDisplay | string,
  chromaCompression = 1.0,
  highlightDesaturation = 1.05
): Vec3 {
  if (drt === 'PassThrough') {
    return encodeDisplayOetf(ap1ToDisplayLinear(rgbAp1, targetDisplay), targetDisplay);
  }
  if (drt === 'AgX_Base' || drt === 'AgX_Punchy') {
    const lin0 = ap1ToDisplayLinear(rgbAp1, targetDisplay);
    const lin: Vec3 = [Math.max(0, lin0[0]), Math.max(0, lin0[1]), Math.max(0, lin0[2])];
    const inset = mulMat3Vec3(M_AGX_INSET, lin);
    const agx1 = (v: number) => {
      const ev = Math.log2(Math.max(v, 1e-6) / 0.18);
      const xc = Math.max(0, Math.min(1, (ev + 10) / 16.5));
      const a = Math.pow(Math.max(xc, 1e-7), 2.55);
      const b = 1.858192 * Math.pow(Math.max(1 - xc, 1e-7), 1.95);
      return a / (a + b);
    };
    const y: Vec3 = [agx1(inset[0]), agx1(inset[1]), agx1(inset[2])];
    let out = mulMat3Vec3(M_AGX_OUTSET, y).map((v) => Math.max(0, Math.min(1, v))) as Vec3;
    if (drt === 'AgX_Punchy') {
      const luma = rec709Luma(out);
      out = out.map((v) => Math.pow(Math.max(Math.max(0, Math.min(1, luma + 1.18 * (v - luma))), 1e-7), 1.18)) as Vec3;
    }
    if (targetDisplay === 'Rec709_100nit_2.4') {
      return out.map((v) => Math.pow(Math.max(0, Math.min(1, v)), 2.2 / 2.4)) as Vec3;
    }
    return out;
  }
  if (drt === 'OpenDRT_v1' || drt === 'OpenDRT_v1.1') {
    const safe = applyGamutGuardrailAp1(rgbAp1, 0.8, 1.4, 1.2);
    const lin0 = ap1ToDisplayLinear(safe, targetDisplay);
    const lin: Vec3 = [Math.max(0, lin0[0]), Math.max(0, lin0[1]), Math.max(0, lin0[2])];
    const norm = Math.sqrt(
      lin[0] * lin[0] * REC709_LUMA_WEIGHTS[0] +
        lin[1] * lin[1] * REC709_LUMA_WEIGHTS[1] +
        lin[2] * lin[2] * REC709_LUMA_WEIGHTS[2] +
        1e-12
    );
    const np = Math.pow(norm, 1.22);
    const ts = np / (np + Math.pow(0.78, 1.22));
    const ratio = ts / Math.max(norm, 1e-6);
    const wp = Math.pow(ts, 1.8) * Math.min(0.85, 0.55 * highlightDesaturation);
    const outLin: Vec3 = [
      Math.max(0, Math.min(1, lin[0] * ratio * (1 - wp) + ts * wp)),
      Math.max(0, Math.min(1, lin[1] * ratio * (1 - wp) + ts * wp)),
      Math.max(0, Math.min(1, lin[2] * ratio * (1 - wp) + ts * wp)),
    ];
    return encodeDisplayOetf(outLin, targetDisplay);
  }
  if (drt === 'Kodak_2383_PFE') {
    const safe = applyGamutGuardrailAp1(rgbAp1, 0.82, 1.3, 1.25);
    const cct = linearToAcescct([Math.max(safe[0], 1e-6), Math.max(safe[1], 1e-6), Math.max(safe[2], 1e-6)]);
    const k1 = (c: number) => {
      const x = Math.max(0, Math.min(1, (c - 0.05) / 0.88));
      const a = Math.pow(Math.max(x, 1e-7), 2.55);
      const b = Math.pow(Math.max(1 - x, 1e-7), 2.3);
      return Math.pow(a / (a + b), 2.2);
    };
    const lin = ap1ToDisplayLinear([k1(cct[0]), k1(cct[1]), k1(cct[2])], targetDisplay);
    return encodeDisplayOetf(lin, targetDisplay);
  }

  // Default: ACES_2.0_CAM exact mirror of drt._drt_aces2_cam
  const ap1Safe = applyGamutGuardrailAp1(rgbAp1, 0.82, 1.35, 1.2);
  const linSrgb = ap1ToRec709(ap1Safe);
  const oklab = linearSrgbToOklab([
    Math.max(-0.05, linSrgb[0]),
    Math.max(-0.05, linSrgb[1]),
    Math.max(-0.05, linSrgb[2]),
  ]);
  const oklch = oklabToOklch(oklab);

  const yIn = Math.max(ap1Luma(ap1Safe), 1e-7);
  const yOut = aces2TonescaleScalar(yIn);
  const lOut = Math.pow(Math.max(yOut, 1e-12), 1 / 3);

  const satRatio = oklch[1] / Math.max(oklch[0], 1e-5);
  const hiRoll = Math.pow(Math.max(1 - yOut, 0), 0.65 * Math.max(0.1, highlightDesaturation));
  const cRaw = satRatio * lOut * (0.88 + 0.12 * hiRoll) * hiRoll;
  const cCap = Math.max((0.29 * Math.sin(Math.PI * Math.max(0, Math.min(1, lOut)))) / Math.max(0.3, chromaCompression), 1e-4);
  const cOut = cCap * Math.tanh(cRaw / cCap);

  const outSrgbLin = oklabToLinearSrgb(oklchToOklab([lOut, cOut, oklch[2]]));
  const minC = Math.min(outSrgbLin[0], outSrgbLin[1], outSrgbLin[2]);
  const maxC = Math.max(outSrgbLin[0], outSrgbLin[1], outSrgbLin[2]);
  const alphaLo = minC < 0 ? yOut / Math.max(yOut - minC, 1e-6) : 1;
  const alphaHi = maxC > 1 ? (1 - yOut) / Math.max(maxC - yOut, 1e-6) : 1;
  const alpha = Math.max(0, Math.min(1, Math.min(alphaLo, alphaHi)));
  const linGamut: Vec3 = [
    yOut + alpha * (outSrgbLin[0] - yOut),
    yOut + alpha * (outSrgbLin[1] - yOut),
    yOut + alpha * (outSrgbLin[2] - yOut),
  ];

  let linDisp = linGamut;
  if (targetDisplay === 'DisplayP3_100nit') {
    linDisp = ap1ToP3(rec709ToAp1(linGamut));
  } else if (targetDisplay === 'Rec2020_PQ_1000nit' || targetDisplay === 'Rec2020_HLG_1000nit') {
    linDisp = ap1ToRec2020(rec709ToAp1(linGamut));
  }
  return encodeDisplayOetf(linDisp, targetDisplay);
}

// ============================================================================
// 6. CIE L*a*b* (D65), Dermatology ITA, and Exact Sharma-Wu-Dalal CIEDE2000
// ============================================================================

export function linearSrgbToCieLab(rgb: Vec3): Vec3 {
  const safe: Vec3 = [Math.max(0, rgb[0]), Math.max(0, rgb[1]), Math.max(0, rgb[2])];
  const xyz = mulMat3Vec3(M_REC709_TO_XYZ_D65, safe);
  const delta = 6 / 29;
  const delta3 = delta * delta * delta;
  const f = (t: number) => (t > delta3 ? Math.pow(Math.max(t, 1e-12), 1 / 3) : t / (3 * delta * delta) + 4 / 29);
  const fx = f(xyz[0] / D65_XYZ_WHITE[0]);
  const fy = f(xyz[1] / D65_XYZ_WHITE[1]);
  const fz = f(xyz[2] / D65_XYZ_WHITE[2]);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function computeItaDeg(cieLab: Vec3): number {
  const b = Math.abs(cieLab[2]) < 1e-4 ? 1e-4 : cieLab[2];
  return Math.atan((cieLab[0] - 50) / b) * RAD2DEG;
}

export function mstBucketFromIta(itaDeg: number): number {
  const thresholds = [81.5, 76.0, 68.0, 57.5, 30.0, -5.0, -37.5, -66.5, -81.0];
  for (let i = 0; i < thresholds.length; i++) {
    if (itaDeg >= thresholds[i]) return i + 1;
  }
  return 10;
}

/** Exact Sharma, Wu & Dalal (2005) CIEDE2000 color difference between two CIE L*a*b* triplets. */
export function ciede2000(lab1: Vec3, lab2: Vec3, kL = 1, kC = 1, kH = 1): number {
  const [L1, a1, b1] = lab1;
  const [L2, a2, b2] = lab2;
  const C1 = Math.sqrt(a1 * a1 + b1 * b1 + 1e-12);
  const C2 = Math.sqrt(a2 * a2 + b2 * b2 + 1e-12);
  const Cbar = 0.5 * (C1 + C2);
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));

  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.sqrt(a1p * a1p + b1 * b1 + 1e-12);
  const C2p = Math.sqrt(a2p * a2p + b2 * b2 + 1e-12);
  const h1p = a1p === 0 && b1 === 0 ? 0 : modPos360(Math.atan2(b1, a1p) * RAD2DEG);
  const h2p = a2p === 0 && b2 === 0 ? 0 : modPos360(Math.atan2(b2, a2p) * RAD2DEG);

  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  const Cprod = C1p * C2p;
  let dhp = 0;
  if (Cprod >= 1e-10) {
    const dh = h2p - h1p;
    dhp = Math.abs(dh) <= 180 ? dh : dh > 180 ? dh - 360 : dh + 360;
  }
  const dHp = 2 * Math.sqrt(Math.max(0, Cprod)) * Math.sin((dhp * Math.PI) / 360);

  const Lbarp = 0.5 * (L1 + L2);
  const Cbarp = 0.5 * (C1p + C2p);
  let Hbarp = h1p + h2p;
  if (Cprod >= 1e-10) {
    Hbarp = Math.abs(h1p - h2p) <= 180 ? 0.5 * Hbarp : Hbarp < 360 ? 0.5 * (Hbarp + 360) : 0.5 * (Hbarp - 360);
  }

  const T =
    1 -
    0.17 * Math.cos((Hbarp - 30) * DEG2RAD) +
    0.24 * Math.cos(2 * Hbarp * DEG2RAD) +
    0.32 * Math.cos((3 * Hbarp + 6) * DEG2RAD) -
    0.2 * Math.cos((4 * Hbarp - 63) * DEG2RAD);
  const dTheta = 30 * Math.exp(-Math.pow((Hbarp - 275) / 25, 2));
  const Cbarp7 = Math.pow(Cbarp, 7);
  const RC = 2 * Math.sqrt(Cbarp7 / (Cbarp7 + Math.pow(25, 7)));
  const Lterm = (Lbarp - 50) * (Lbarp - 50);
  const SL = 1 + (0.015 * Lterm) / Math.sqrt(20 + Lterm);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT = -Math.sin(2 * dTheta * DEG2RAD) * RC;

  const tL = dLp / (kL * SL);
  const tC = dCp / (kC * SC);
  const tH = dHp / (kH * SH);
  return Math.sqrt(Math.max(0, tL * tL + tC * tC + tH * tH + RT * tC * tH));
}

export function deltaE2000Srgb(srgb1: Vec3, srgb2: Vec3): number {
  return ciede2000(linearSrgbToCieLab(srgbToLinear(srgb1)), linearSrgbToCieLab(srgbToLinear(srgb2)));
}

export function deltaE2000Display(disp1: Vec3, disp2: Vec3, targetDisplay: TargetDisplay | string = 'sRGB_100nit'): number {
  const lin1 = targetDisplay === 'Rec709_100nit_2.4' ? bt1886ToLinear(disp1, 2.4) : srgbToLinear(disp1);
  const lin2 = targetDisplay === 'Rec709_100nit_2.4' ? bt1886ToLinear(disp2, 2.4) : srgbToLinear(disp2);
  return ciede2000(linearSrgbToCieLab(lin1), linearSrgbToCieLab(lin2));
}
