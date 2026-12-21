// Bridges the real Gradepot .cook v0.1.1 evaluator into the browser.

import FLAGSHIP_PRESETS from './flagship-recipes.json'
import { evalCookCpu } from './vendor/cook-engine/evaluator_cpu'
import { DESK_STYLES } from './grades'

export const SANITIZED_RECIPES = FLAGSHIP_PRESETS

export function getRecipeBySlugOrIndex(ref) {
  if (typeof ref === 'number') return SANITIZED_RECIPES[ref] || SANITIZED_RECIPES[0]
  const found = SANITIZED_RECIPES.find((r) => r.id.endsWith(ref))
  return found || SANITIZED_RECIPES[0]
}

export function formatRecipeSnippet(recipe) {
  // Concise, truthful view of the actual .cook v0.1.1 graph structure
  const compact = {
    cook_version: recipe.cook_version,
    id: recipe.id,
    meta: {
      name: recipe.meta.name,
      license: recipe.meta.license,
      target_media: recipe.meta.target_media,
    },
    pipeline: {
      scene_linear_space: recipe.pipeline.scene_linear_space,
      working_space: recipe.pipeline.working_space,
      perceptual_space: recipe.pipeline.perceptual_space,
      output_transform: {
        drt: recipe.pipeline.output_transform.drt,
        target_display: recipe.pipeline.output_transform.target_display,
      },
    },
    scene_balance: {
      preserve_original_lighting: recipe.normalization.stage_0b_scene_balance.preserve_original_lighting,
      exposure_anchor: recipe.normalization.auto_anchor.exposure_anchor.mode,
      white_balance_anchor: recipe.normalization.auto_anchor.white_balance_anchor.mode,
    },
    graph_nodes: recipe.graph.nodes.map((n) => ({
      id: n.id,
      type: n.type,
      class: n.operator_class,
    })),
  }
  return JSON.stringify(compact, null, 2)
}

const lutCache = new Map()
const GRID_N = 17

function getCubeGridPoints() {
  const pts = new Array(GRID_N ** 3)
  let idx = 0
  for (let b = 0; b < GRID_N; b++) {
    for (let g = 0; g < GRID_N; g++) {
      for (let r = 0; r < GRID_N; r++) {
        pts[idx++] = [r / (GRID_N - 1), g / (GRID_N - 1), b / (GRID_N - 1)]
      }
    }
  }
  return pts
}

let cachedPoints = null

function tableForStyle(styleId) {
  if (lutCache.has(styleId)) return lutCache.get(styleId)
  const style = DESK_STYLES.find((s) => s.id === styleId) || DESK_STYLES[0]
  if (!cachedPoints) cachedPoints = getCubeGridPoints()

  let out
  if (typeof style.flagshipIndex === 'number') {
    const recipe = FLAGSHIP_PRESETS[style.flagshipIndex]
    const evaluated = evalCookCpu(cachedPoints, recipe, {
      inputSpace: 'sRGB_Display_Inverse_EOTF',
      pointColorOnly: true,
      applyStage0B: false,
      applySolver: false,
    })
    out = evaluated.pixelsDisplay.flat().map((v) => v * 255)
  } else {
    const { low, high, sat, contrast, lift } = style
    out = new Array(cachedPoints.length * 3)
    for (let i = 0; i < cachedPoints.length; i++) {
      const [r, g, b] = cachedPoints[i]
      const y = r * 0.2126 + g * 0.7152 + b * 0.0722
      const rgb = [r, g, b]
      for (let c = 0; c < 3; c++) {
        const shaped = (y - 0.5) * contrast + 0.5 + (rgb[c] - y) * sat
        const lifted = lift + shaped * (1 - lift)
        out[i * 3 + c] = 255 * lifted + low[c] * (1 - y) + high[c] * y
      }
    }
  }
  const table = new Float32Array(out)
  lutCache.set(styleId, table)
  return table
}

export function extractImageData(image, maxEdge = 1280) {
  const nw = image.naturalWidth || image.width
  const nh = image.naturalHeight || image.height
  const scale = Math.min(1, maxEdge / Math.max(nw, nh))
  const w = Math.max(1, Math.round(nw * scale))
  const h = Math.max(1, Math.round(nh * scale))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0, w, h)
  return ctx.getImageData(0, 0, w, h)
}

export function renderGradeToCanvas(
  canvas,
  sourceData,
  styleId,
  params = { intensity: 100, exposure: 0, temp: 0, contrast: 0, grain: 0 },
) {
  const table = tableForStyle(styleId)
  const { width, height, data } = sourceData
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')
  const imgOut = ctx.createImageData(width, height)
  const out = imgOut.data

  const amount = params.intensity / 100
  const gain = 2 ** (params.exposure / 100)
  const tempShift = params.temp * 0.42
  const contrastFactor = 1 + params.contrast / 140
  const grainAmp = params.grain * 0.28

  // Fast deterministic PRNG for organic non-flickering film grain
  let seed = 1337
  const stepG = GRID_N
  const stepB = GRID_N * GRID_N

  for (let i = 0; i < data.length; i += 4) {
    const r0 = data[i]
    const g0 = data[i + 1]
    const b0 = data[i + 2]

    const rf = (r0 / 255) * (GRID_N - 1)
    const gf = (g0 / 255) * (GRID_N - 1)
    const bf = (b0 / 255) * (GRID_N - 1)

    const ri = Math.min(GRID_N - 2, rf | 0)
    const gi = Math.min(GRID_N - 2, gf | 0)
    const bi = Math.min(GRID_N - 2, bf | 0)

    const fx = rf - ri
    const fy = gf - gi
    const fz = bf - bi

    const base = 3 * (ri + stepG * gi + stepB * bi)
    const sG = 3 * stepG
    const sB = 3 * stepB

    let noise = 0
    if (grainAmp > 0.01) {
      seed = (seed * 1664525 + 1013904223) | 0
      noise = (((seed >>> 20) & 255) / 127.5 - 1) * grainAmp
    }

    for (let c = 0; c < 3; c++) {
      const k = base + c
      const c00 = table[k] * (1 - fx) + table[k + 3] * fx
      const c10 = table[k + sG] * (1 - fx) + table[k + sG + 3] * fx
      const c01 = table[k + sB] * (1 - fx) + table[k + sB + 3] * fx
      const c11 = table[k + sB + sG] * (1 - fx) + table[k + sB + sG + 3] * fx
      const c0 = c00 * (1 - fy) + c10 * fy
      const c1 = c01 * (1 - fy) + c11 * fy
      const graded = c0 * (1 - fz) + c1 * fz

      const orig = c === 0 ? r0 : c === 1 ? g0 : b0
      let val = orig + amount * (graded - orig)
      val = (val - 127.5) * contrastFactor + 127.5
      val = val * gain + (c === 0 ? tempShift : c === 2 ? -tempShift : tempShift * 0.12) + noise
      out[i + c] = val < 0 ? 0 : val > 255 ? 255 : val
    }
    out[i + 3] = 255
  }

  ctx.putImageData(imgOut, 0, 0)
}

export function sampleFiveSwatches(canvas) {
  const probe = document.createElement('canvas')
  probe.width = 64
  probe.height = 30
  const ctx = probe.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(canvas, 0, 0, probe.width, probe.height)
  const px = ctx.getImageData(0, 0, probe.width, probe.height).data
  const pts = []
  for (let i = 0; i < px.length; i += 4) pts.push([px[i], px[i + 1], px[i + 2]])

  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  const dist = (a, b) => (a[0] - b[0]) ** 2 + 1.2 * (a[1] - b[1]) ** 2 + 0.9 * (a[2] - b[2]) ** 2

  const sortedByLum = [...pts].sort((a, b) => lum(a) - lum(b))
  const centers = [sortedByLum[Math.floor(sortedByLum.length * 0.08)]]
  const minD = new Float32Array(pts.length).fill(Infinity)

  while (centers.length < 5) {
    let farIdx = 0
    const last = centers[centers.length - 1]
    for (let i = 0; i < pts.length; i++) {
      const d = dist(pts[i], last)
      if (d < minD[i]) minD[i] = d
      if (minD[i] > minD[farIdx]) farIdx = i
    }
    centers.push(pts[farIdx])
  }

  for (let pass = 0; pass < 6; pass++) {
    const acc = centers.map(() => [0, 0, 0, 0])
    for (const p of pts) {
      let best = 0
      let bestD = Infinity
      for (let k = 0; k < centers.length; k++) {
        const d = dist(p, centers[k])
        if (d < bestD) {
          bestD = d
          best = k
        }
      }
      acc[best][0] += p[0]
      acc[best][1] += p[1]
      acc[best][2] += p[2]
      acc[best][3] += 1
    }
    acc.forEach(([r, g, b, n], k) => {
      if (n > 0) centers[k] = [r / n, g / n, b / n]
    })
  }

  return centers
    .sort((a, b) => lum(a) - lum(b))
    .map(
      (c) =>
        '#' +
        c
          .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
          .join(''),
    )
}

export function downloadCookRecipe(recipe) {
  const blob = new Blob([JSON.stringify(recipe, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const slug = recipe.id.split('/').pop() || 'look'
  a.download = `${slug}.cook`
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
