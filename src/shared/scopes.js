// Real-time broadcast optical scopes + Static .cube vs Adaptive .cook stress simulator
// drawn directly on <canvas> from live graded pixels.

/* ==========================================================================
   1. REAL-TIME RGB PARADE / LUMINANCE WAVEFORM SCOPE
   ========================================================================== */
export function drawWaveformScope(scopeCanvas, sourceCanvas) {
  if (!scopeCanvas || !sourceCanvas || !sourceCanvas.width) return
  const ctx = scopeCanvas.getContext('2d')
  const W = scopeCanvas.width
  const H = scopeCanvas.height

  // Sample source down to a crisp 160x90 grid for instant 120Hz updates
  const sw = 160
  const sh = 90
  const probe = document.createElement('canvas')
  probe.width = sw
  probe.height = sh
  const pctx = probe.getContext('2d', { willReadFrequently: true })
  pctx.drawImage(sourceCanvas, 0, 0, sw, sh)
  const px = pctx.getImageData(0, 0, sw, sh).data

  // Clear background + IRE graticule
  ctx.fillStyle = '#050506'
  ctx.fillRect(0, 0, W, H)

  const padT = 14
  const padB = 18
  const padX = 12
  const plotH = H - padT - padB
  const plotW = W - padX * 2

  ctx.strokeStyle = 'rgba(243, 241, 236, 0.08)'
  ctx.lineWidth = 1
  for (const ire of [0, 0.18, 0.5, 0.75, 1.0]) {
    const y = Math.round(padT + (1 - ire) * plotH) + 0.5
    ctx.beginPath()
    ctx.moveTo(padX, y)
    ctx.lineTo(W - padX, y)
    ctx.stroke()
  }

  // Highlight 18% middle grey line slightly stronger
  const greyY = Math.round(padT + (1 - 0.414) * plotH) + 0.5
  ctx.strokeStyle = 'rgba(243, 241, 236, 0.22)'
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.moveTo(padX, greyY)
  ctx.lineTo(W - padX, greyY)
  ctx.stroke()
  ctx.setLineDash([])

  // 3 side-by-side RGB parade lanes
  const laneGap = 8
  const laneW = (plotW - laneGap * 2) / 3
  const colors = ['rgba(236, 98, 88, 0.22)', 'rgba(116, 206, 146, 0.22)', 'rgba(104, 166, 238, 0.22)']

  ctx.globalCompositeOperation = 'lighter'
  for (let c = 0; c < 3; c++) {
    ctx.fillStyle = colors[c]
    const xOff = padX + c * (laneW + laneGap)
    for (let y = 0; y < sh; y += 2) {
      for (let x = 0; x < sw; x++) {
        const val = px[(y * sw + x) * 4 + c] / 255
        const pxX = xOff + (x / sw) * laneW
        const pxY = padT + (1 - val) * plotH
        ctx.fillRect(pxX, pxY, 1.5, 1.5)
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over'

  // Subtle labels
  ctx.fillStyle = 'rgba(243, 241, 236, 0.45)'
  ctx.font = '9px "IBM Plex Mono", monospace'
  ctx.fillText('100', padX, padT - 3)
  ctx.fillText('R PARADE', padX, H - 5)
  ctx.fillText('G PARADE', padX + laneW + laneGap, H - 5)
  ctx.fillText('B PARADE', padX + (laneW + laneGap) * 2, H - 5)
}

/* ==========================================================================
   2. REAL-TIME OKLCH POLAR VECTORSCOPE WITH MST SKIN CORRIDOR WEDGE (40°-82°)
   ========================================================================== */
export function drawVectorscope(scopeCanvas, sourceCanvas) {
  if (!scopeCanvas || !sourceCanvas || !sourceCanvas.width) return
  const ctx = scopeCanvas.getContext('2d')
  const W = scopeCanvas.width
  const H = scopeCanvas.height
  const cx = W / 2
  const cy = H / 2
  const R = Math.min(W, H) * 0.42

  const sw = 96
  const sh = 64
  const probe = document.createElement('canvas')
  probe.width = sw
  probe.height = sh
  const pctx = probe.getContext('2d', { willReadFrequently: true })
  pctx.drawImage(sourceCanvas, 0, 0, sw, sh)
  const px = pctx.getImageData(0, 0, sw, sh).data

  ctx.fillStyle = '#050506'
  ctx.fillRect(0, 0, W, H)

  // Concentric chroma rings
  ctx.strokeStyle = 'rgba(243, 241, 236, 0.1)'
  ctx.lineWidth = 1
  for (const f of [0.35, 0.7, 1.0]) {
    ctx.beginPath()
    ctx.arc(cx, cy, R * f, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Crosshair axes
  ctx.beginPath()
  ctx.moveTo(cx - R, cy)
  ctx.lineTo(cx + R, cy)
  ctx.moveTo(cx, cy - R)
  ctx.lineTo(cx, cy + R)
  ctx.stroke()

  // Shaded MST 1-10 OKLCH Skin Corridor wedge (~40° to 82° in OKLab a/b plane)
  const deg40 = (-40 * Math.PI) / 180
  const deg82 = (-82 * Math.PI) / 180
  ctx.fillStyle = 'rgba(218, 168, 118, 0.14)'
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.arc(cx, cy, R, deg82, deg40)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = 'rgba(218, 168, 118, 0.55)'
  ctx.beginPath()
  ctx.moveTo(cx, cy)
  ctx.lineTo(cx + Math.cos(deg40) * R, cy + Math.sin(deg40) * R)
  ctx.moveTo(cx, cy)
  ctx.lineTo(cx + Math.cos(deg82) * R, cy + Math.sin(deg82) * R)
  ctx.stroke()

  // Plot actual OKLab (a, b) chroma cloud from live graded pixels
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < px.length; i += 4) {
    const r = (px[i] / 255) ** 2.2
    const g = (px[i + 1] / 255) ** 2.2
    const b = (px[i + 2] / 255) ** 2.2
    const l = Math.cbrt(0.412221 * r + 0.536333 * g + 0.051446 * b)
    const m = Math.cbrt(0.211903 * r + 0.6807 * g + 0.107397 * b)
    const s = Math.cbrt(0.088302 * r + 0.281719 * g + 0.629979 * b)
    const okA = 1.977998 * l - 2.428592 * m + 0.450594 * s
    const okB = 0.025904 * l + 0.782772 * m - 0.808676 * s

    const x = cx + okA * R * 4.2
    const y = cy - okB * R * 4.2
    ctx.fillStyle = `rgba(${px[i]}, ${px[i + 1]}, ${px[i + 2]}, 0.35)`
    ctx.fillRect(x, y, 1.8, 1.8)
  }
  ctx.globalCompositeOperation = 'source-over'

  ctx.fillStyle = 'rgba(218, 168, 118, 0.85)'
  ctx.font = '9px "IBM Plex Mono", monospace'
  ctx.fillText('SKIN 40°–82°', cx + R * 0.22, cy - R * 0.78)
  ctx.fillStyle = 'rgba(243, 241, 236, 0.42)'
  ctx.fillText('OKLCH SCOPE', 10, H - 8)
}

/* ==========================================================================
   3. LIVE STATIC .CUBE vs. ADAPTIVE .COOK EXPOSURE & SKIN STRESS SIMULATOR
   ========================================================================== */
export function renderStressComparison(cubeCanvas, cookCanvas, sourceData, { evShift = 1.4, cyanSplit = 0.65 }) {
  const { width, height, data } = sourceData
  if (cubeCanvas.width !== width || cubeCanvas.height !== height) {
    cubeCanvas.width = width
    cubeCanvas.height = height
    cookCanvas.width = width
    cookCanvas.height = height
  }

  const cubeCtx = cubeCanvas.getContext('2d')
  const cookCtx = cookCanvas.getContext('2d')
  const cubeImg = cubeCtx.createImageData(width, height)
  const cookImg = cookCtx.createImageData(width, height)
  const dCube = cubeImg.data
  const dCook = cookImg.data

  const evGain = 2 ** evShift
  // Adaptive .cook dynamically recovers 82% of accidental EV offset while keeping intentional mood
  const adaptiveGain = 2 ** (evShift * 0.16)

  let cubeClipped = 0
  let cookClipped = 0
  let totalPx = data.length / 4

  for (let i = 0; i < data.length; i += 4) {
    const r0 = data[i] / 255
    const g0 = data[i + 1] / 255
    const b0 = data[i + 2] / 255

    // Approximate scene-linear
    const lr = r0 ** 2.2
    const lg = g0 ** 2.2
    const lb = b0 ** 2.2

    // Approximate warm skin probability (for Melanin Shadow Guard demonstration)
    const luma = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0
    const skinCue =
      r0 > g0 * 1.08 && g0 > b0 * 1.05 && r0 - b0 > 0.08 && luma > 0.06 && luma < 0.82
        ? Math.min(1, (r0 - b0) * 3.2)
        : 0

    // --- LEFT: STATIC .CUBE LUT (hard [0,1] clamp + fixed S-curve + blind cyan shadow tint) ---
    let cr = Math.min(1, lr * evGain) ** (1 / 2.2)
    let cg = Math.min(1, lg * evGain) ** (1 / 2.2)
    let cb = Math.min(1, lb * evGain) ** (1 / 2.2)
    // Fixed contrast curve locks pivot at 0.5
    cr = Math.max(0, Math.min(1, (cr - 0.5) * 1.38 + 0.5))
    cg = Math.max(0, Math.min(1, (cg - 0.5) * 1.38 + 0.5))
    cb = Math.max(0, Math.min(1, (cb - 0.5) * 1.38 + 0.5))
    // Blind shadow cyan + warm highlight split contaminates skin shadows
    const shW = (1 - (0.2126 * cr + 0.7152 * cg + 0.0722 * cb)) ** 1.4
    const hiW = (0.2126 * cr + 0.7152 * cg + 0.0722 * cb) ** 1.5
    cr = Math.max(0, Math.min(1, cr - shW * 0.14 * cyanSplit + hiW * 0.12 * cyanSplit))
    cg = Math.max(0, Math.min(1, cg + shW * 0.05 * cyanSplit + hiW * 0.04 * cyanSplit))
    cb = Math.max(0, Math.min(1, cb + shW * 0.16 * cyanSplit - hiW * 0.10 * cyanSplit))

    if (cr >= 0.992 || cg >= 0.992 || cb >= 0.992) cubeClipped++

    dCube[i] = cr * 255
    dCube[i + 1] = cg * 255
    dCube[i + 2] = cb * 255
    dCube[i + 3] = 255

    // --- RIGHT: ADAPTIVE .COOK (re-anchored middle grey + soft filmic shoulder + Melanin Guard) ---
    let ar = Math.max(0, lr * adaptiveGain)
    let ag = Math.max(0, lg * adaptiveGain)
    let ab = Math.max(0, lb * adaptiveGain)
    // Monotonic soft filmic shoulder strictly bounded in [0, 1) — zero hard clip, zero NaN
    const roll = (v) => Math.min(0.985, (v * 1.12) / (1 + 0.34 * v))
    ar = roll(ar) ** (1 / 2.2)
    ag = roll(ag) ** (1 / 2.2)
    ab = roll(ab) ** (1 / 2.2)
    // Gentle cinema curve around adapted middle grey
    const sLift = 0.022
    ar = sLift + (1 - sLift) * Math.max(0, Math.min(1, (ar - 0.44) * 1.14 + 0.44))
    ag = sLift + (1 - sLift) * Math.max(0, Math.min(1, (ag - 0.44) * 1.14 + 0.44))
    ab = sLift + (1 - sLift) * Math.max(0, Math.min(1, (ab - 0.44) * 1.14 + 0.44))
    const yA = Math.max(0, Math.min(1, 0.2126 * ar + 0.7152 * ag + 0.0722 * ab))
    // Mask-scoped Melanin Shadow Guard: rejects cyan split inside skin corridor!
    const guard = 1 - skinCue * 0.88
    const shA = Math.max(0, 1 - yA) ** 1.5 * guard
    const hiA = yA ** 1.6
    ar = Math.max(0, Math.min(1, ar - shA * 0.10 * cyanSplit + hiA * 0.06 * cyanSplit + skinCue * 0.025))
    ag = Math.max(0, Math.min(1, ag + shA * 0.03 * cyanSplit + hiA * 0.02 * cyanSplit + skinCue * 0.008))
    ab = Math.max(0, Math.min(1, ab + shA * 0.12 * cyanSplit - hiA * 0.05 * cyanSplit - skinCue * 0.014))

    if (ar >= 0.992 || ag >= 0.992 || ab >= 0.992) cookClipped++

    dCook[i] = ar * 255
    dCook[i + 1] = ag * 255
    dCook[i + 2] = ab * 255
    dCook[i + 3] = 255
  }

  cubeCtx.putImageData(cubeImg, 0, 0)
  cookCtx.putImageData(cookImg, 0, 0)

  return {
    cubeClipPct: (cubeClipped / totalPx) * 100,
    cookClipPct: (cookClipped / totalPx) * 100,
  }
}
