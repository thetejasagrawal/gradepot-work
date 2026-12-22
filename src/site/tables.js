// looks.bin: the looks as tables of color, made by scripts/bake-looks.mjs. Keep SIZE and TABLES the same as there.
export const SIZE = 17
export const TABLES = 12
let asked = null
export const tables = () => (asked ||= fetch('/landing/looks.bin').then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b)))

// What a look does to one color. Display rgb 0-1 in and out
export function through(bytes, id, r, g, b) {
  const N = SIZE
  const at = [r, g, b].map((v) => Math.min(1, Math.max(0, v)) * (N - 1))
  const lo = at.map((v) => Math.min(N - 2, Math.floor(v)))
  const f = at.map((v, i) => v - lo[i])
  const sum = [0, 0, 0]
  for (let k = 0; k < 8; k++) {
    const d = [k & 1, (k >> 1) & 1, k >> 2]
    const w = d.reduce((a, on, i) => a * (on ? f[i] : 1 - f[i]), 1)
    if (!w) continue
    const n = (id * N ** 3 + (lo[0] + d[0]) + (lo[1] + d[1]) * N + (lo[2] + d[2]) * N * N) * 3
    for (let c = 0; c < 3; c++) sum[c] += (w * bytes[n + c]) / 255
  }
  return sum
}
