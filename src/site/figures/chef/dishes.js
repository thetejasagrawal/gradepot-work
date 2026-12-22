// The light over the table, as color and strength for each group of lamps (see kitchen.js), all mixed by hand.
// Bowls: 0 ultramarine, 1 vermilion, 2 sodium amber, 3 bone white, 4 jade, 5 magenta, 6 soot black
export const OPENING = { window: [0.92, 0.84, 0.74], sun: [0.34, 0.17, 0.06], room: [0.10, 0.14, 0.24], pan: [1, 1, 1], fire: [0.26, 0.09, 0.02], ev: 0.1, sat: 1.06, veil: 0.02, glow: 0.42, haze: 0.55 }
export const CLOSING = { window: [0.05, 0.06, 0.09], sun: [0, 0, 0], room: [0.012, 0.016, 0.03], pan: [1.5, 1.5, 1.5], fire: [0.55, 0.19, 0.045], ev: 0, sat: 1.08, veil: 0, glow: 0.95, haze: 0.5 }
export const DISHES = [
  { light: { window: [0.09, 0.12, 0.22], sun: [2.9, 1.62, 0.62], room: [0.07, 0.07, 0.13], pan: [1, 1, 1], fire: [0.2, 0.07, 0.02], ev: 0.1, sat: 1.08, veil: 0.05, glow: 0.28, haze: 0.7 }, pinches: [[2, 0.90, [-0.12, 0.05]], [3, 0.44, [0.28, -0.2]], [5, 0.26, [-0.34, 0.3]]] },
  { light: { window: [0.045, 0.19, 0.56], sun: [1.05, 0.05, 0.42], room: [0.004, 0.02, 0.055], pan: [1.2, 1.2, 1.2], fire: [0.02, 0.01, 0.05], ev: 0, sat: 1.12, veil: 0.02, glow: 1.0, haze: 0.9 }, pinches: [[0, 0.96, [0.05, -0.08]], [6, 0.5, [-0.3, 0.12]], [5, 0.34, [0.32, 0.24]]] },
  { light: { window: [0.86, 0.95, 1.06], sun: [0.05, 0.05, 0.06], room: [0.40, 0.44, 0.52], pan: [0.8, 0.8, 0.8], fire: [0, 0, 0], ev: 0.25, sat: 0.66, veil: 0.55, glow: 0.12, haze: 1.6 }, pinches: [[3, 0.98, [0, 0.04]], [0, 0.2, [0.3, -0.3]], [3, 0.4, [-0.2, 0.25]]] },
  { light: { window: [0.95, 0.80, 0.42], sun: [1.5, 0.66, 0.34], room: [0.035, 0.17, 0.18], pan: [1, 1, 1], fire: [0, 0, 0], ev: 0.12, sat: 1.32, veil: 0.24, glow: 0.3, haze: 0.4 }, pinches: [[4, 0.88, [0.1, 0.1]], [1, 0.46, [-0.28, -0.16]], [2, 0.36, [0.3, -0.28]]] },
]
// What each pigment does to the light on its own
const ALONE = [
  { window: [0.07, 0.20, 0.78], sun: [0.02, 0.05, 0.3], room: [0.01, 0.03, 0.12], pan: [1.4, 1.4, 1.4], fire: [0, 0, 0.05], ev: 0.05, sat: 1.1, veil: 0.02, glow: 0.8, haze: 0.7 },
  { window: [0.16, 0.035, 0.03], sun: [2.5, 0.42, 0.13], room: [0.05, 0.012, 0.012], pan: [1.2, 1.2, 1.2], fire: [1.0, 0.2, 0.04], ev: 0.05, sat: 1.1, veil: 0, glow: 0.6, haze: 0.5 },
  { window: [0.14, 0.13, 0.16], sun: [2.9, 1.55, 0.42], room: [0.08, 0.06, 0.07], pan: [1, 1, 1], fire: [0.3, 0.12, 0.02], ev: 0.1, sat: 1.1, veil: 0.05, glow: 0.35, haze: 0.6 },
  { window: [0.95, 0.96, 0.98], sun: [0.3, 0.27, 0.24], room: [0.34, 0.36, 0.40], pan: [0.8, 0.8, 0.8], fire: [0, 0, 0], ev: 0.2, sat: 0.78, veil: 0.4, glow: 0.12, haze: 1.2 },
  { window: [0.05, 0.52, 0.34], sun: [0.30, 0.55, 0.10], room: [0.006, 0.08, 0.07], pan: [1.3, 1.3, 1.3], fire: [0, 0.05, 0.03], ev: 0.05, sat: 1.1, veil: 0.04, glow: 0.7, haze: 0.8 },
  { window: [0.80, 0.07, 0.42], sun: [0.22, 0.06, 0.85], room: [0.05, 0.012, 0.10], pan: [1.4, 1.4, 1.4], fire: [0.2, 0.02, 0.14], ev: 0.05, sat: 1.1, veil: 0.02, glow: 0.8, haze: 0.8 },
  { window: [0.62, 0.62, 0.64], sun: [0.05, 0.05, 0.05], room: [0.01, 0.01, 0.012], pan: [0.5, 0.5, 0.5], fire: [0, 0, 0], ev: -0.1, sat: 0.04, veil: 0, glow: 0.2, haze: 0.9 },
]
// The light for whatever is in the pan: each pigment pulls by how much of the pan it covers
export function taste(weights, base, hand) {
  const all = weights.reduce((a, b) => a + b, 0) || 1
  const out = {}
  for (const n in base) {
    const at = (l) => (Array.isArray(l[n]) ? l[n] : [l[n]])
    const v = at(base).map((b, j) => b * (1 - hand) + hand * ALONE.reduce((s, l, i) => s + (at(l)[j] * weights[i]) / all, 0))
    out[n] = Array.isArray(base[n]) ? v : v[0]
  }
  return out
}
