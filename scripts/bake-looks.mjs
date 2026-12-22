// Bakes the real .cook looks into lookup tables for the landing page's shader.
//   node scripts/bake-looks.mjs   →  public/landing/looks.bin
// Layout: TABLES tables of N³ RGB bytes (red fastest). Tables 0-4 are the five looks in
// src/site/looks. Tables 5-11 are Sodium Dusk built up one step at a time (0 to 6 steps).
// Only point-color steps can live in a table, so halation, grain and masks are left out.
// Two things make a table agree with the pictures in public/pictures, which the full engine made:
// - the engine fits a recipe to the picture in front of it (a little exposure, gamma, shoulder). A table has no
//   picture, so it takes what the engine settled on for that look's own one: scripts/pictures/settled.json
// - what goes in is a picture as it is shown, so it is first turned back into the light that made it,
//   by running the engine's neutral display transform backwards
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(mkdtempSync(join(tmpdir(), 'gradepot-')), 'evaluator.mjs')
await build({ entryPoints: [join(root, 'src/vendor/cook-engine/evaluator_cpu.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { evalCookCpu } = await import(pathToFileURL(out))

const LOOKS = ['sodium-dusk-2383', 'golden-daylight-400', 'silver-noir-enr', 'editorial-clean-portrait', 'neon-emerald-stylized']
const settled = JSON.parse(readFileSync(join(root, 'scripts/pictures/settled.json'), 'utf8'))
const recipes = LOOKS.map((name) => {
  const cook = JSON.parse(readFileSync(join(root, `src/site/looks/${name}.cook`), 'utf8'))
  for (const n of cook.graph.nodes) Object.assign(n.params, settled[name].nodes[n.type])
  return cook
})
const HOW = { inputSpace: 'ACES2065-1', pointColorOnly: true, applyStage0B: false, applySolver: false }

// the light behind each shown value: a ramp of grays through the neutral transform, read backwards
const neutral = structuredClone(recipes[0])
neutral.graph.nodes = []
neutral.pipeline.output_transform = { drt: 'ACES_2.0_CAM', target_display: 'sRGB_100nit', chroma_compression: 1, highlight_desaturation: 1.05 }
const ramp = Array.from({ length: 4000 }, (_, i) => 10 ** (-5 + (6.3 * i) / 3999))
const shown = evalCookCpu(ramp.map((v) => [v, v, v]), neutral, HOW).pixelsDisplay.map((c) => c[1])
const lightOf = (v) => {
  let i = shown.findIndex((s) => s >= v)
  if (i < 0) i = shown.length - 1
  if (!i) return v <= 0 ? 0 : ramp[0]
  const t = (v - shown[i - 1]) / (shown[i] - shown[i - 1] || 1)
  return ramp[i - 1] + (ramp[i] - ramp[i - 1]) * Math.min(1, Math.max(0, t))
}
const TO_AP0 = [[0.4396324, 0.3829885, 0.1773791], [0.0897764, 0.8134394, 0.0967842], [0.0175412, 0.1115465, 0.8709123]]   // linear sRGB to ACES2065-1
const N = 17
const at = Array.from({ length: N }, (_, i) => lightOf(i / (N - 1)))
const grid = []
for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) grid.push(TO_AP0.map((m) => m[0] * at[r] + m[1] * at[g] + m[2] * at[b]))

export const STEPS = ['primary_exposure_balance', 'film_negative_print', 'tone_curve', 'tetrahedral_warp', 'subtractive_saturation', 'split_tone']
const dusk = recipes[0]
const upTo = (n) => ({ ...dusk, graph: { ...dusk.graph, nodes: STEPS.slice(0, n).map((t) => dusk.graph.nodes.find((x) => x.type === t)) } })
const list = [...recipes, ...Array.from({ length: 7 }, (_, n) => upTo(n))]

const bytes = new Uint8Array(list.length * N ** 3 * 3)
list.forEach((recipe, i) => {
  const gain = 2 ** settled[LOOKS[i < 5 ? i : 0]].exposure_ev
  const { pixelsDisplay } = evalCookCpu(grid.map((c) => c.map((v) => v * gain)), recipe, HOW)
  pixelsDisplay.forEach((c, k) => c.forEach((v, ch) => { bytes[(i * N ** 3 + k) * 3 + ch] = Math.round(Math.min(1, Math.max(0, v)) * 255) }))
  const mid = pixelsDisplay[8 + 8 * N + 8 * N * N].map((v) => v.toFixed(2))
  console.log(i, i < 5 ? recipe.meta.name : `steps ${i - 5}`, 'mid grey →', mid.join(' '))
})
writeFileSync(join(root, 'public/landing/looks.bin'), bytes)
console.log('looks.bin', bytes.length, 'bytes')
