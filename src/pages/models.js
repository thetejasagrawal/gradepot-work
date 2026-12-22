import '@fontsource/ibm-plex-mono/latin-300.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/core.css'

import { CHEF_TIERS, CHEF_AUDIT_AXES } from '../shared/data'
import { mountChrome, refreshIcons } from '../shared/shell'
import { initSmoothScroll } from '../shared/scroll'
import { extractImageData, renderGradeToCanvas } from '../color-engine'

mountChrome('models')
initSmoothScroll({
  chapters: [
    { id: 'models-top', label: 'Models' },
    { id: 'audit', label: 'Chef-1' },
    { id: 'chef', label: 'Footprint' },
    { id: 'uniconvert', label: 'UniConvert' },
  ],
})

/* ==========================================================================
   1. VISUAL CHEF-1 LIVE PLATE CRITIC + SKIN CORRIDOR OVERLAY
   ========================================================================== */
const auditBox = document.querySelector('#models-audit-box')
const auditCanvas = document.querySelector('#models-audit-canvas')
const viewModes = document.querySelector('#models-view-modes')
const plateStatus = document.querySelector('#models-plate-status')

let plateData = null
let viewMode = 'before' // 'before' | 'patched' | 'skinmap'

function renderSkinMapCanvas(canvas, srcData) {
  const { width, height, data } = srcData
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const out = ctx.createImageData(width, height)
  const d = out.data

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255
    const g = data[i + 1] / 255
    const b = data[i + 2] / 255
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const skin = r > g * 1.07 && g > b * 1.04 && r - b > 0.06 && y > 0.08 && y < 0.85
    if (skin) {
      // Warm amber highlight on protected MST skin corridor
      d[i] = Math.min(255, data[i] * 1.15 + 32)
      d[i + 1] = Math.min(255, data[i + 1] * 0.96 + 18)
      d[i + 2] = Math.min(255, data[i + 2] * 0.72)
    } else {
      // Dimmed desaturated surround so skin mask boundary reads cleanly
      const g8 = y * 92
      d[i] = g8 * 0.85
      d[i + 1] = g8 * 0.98
      d[i + 2] = g8 * 1.08
    }
    d[i + 3] = 255
  }
  ctx.putImageData(out, 0, 0)
}

function renderModelsPlate() {
  if (!plateData) return
  if (viewMode === 'skinmap') {
    renderSkinMapCanvas(auditCanvas, plateData)
    plateStatus.textContent = 'OKLCH skin corridor (40°–82°) isolated — zero hair halos'
  } else if (viewMode === 'patched') {
    renderGradeToCanvas(auditCanvas, plateData, 'cook:editorial-clean-portrait-v1', {
      intensity: 95,
      exposure: 6,
      temp: 6,
      contrast: -4,
      grain: 0,
    })
    plateStatus.textContent = 'Chef-1 patch active — skin hue & highlight roll-off restored'
  } else {
    renderGradeToCanvas(auditCanvas, plateData, 'style:berlin-cobalt', {
      intensity: 68,
      exposure: -10,
      temp: -22,
      contrast: 18,
      grain: 0,
    })
    plateStatus.textContent = 'MST-08 cyan shadow drift detected · +11.4°'
  }
}

viewModes.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-mode]')
  if (!btn) return
  viewMode = btn.dataset.mode
  viewModes.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b === btn)))
  renderModelsPlate()
})

const plateImg = new Image()
plateImg.decoding = 'async'
plateImg.onload = () => {
  auditBox.style.aspectRatio = String(plateImg.naturalWidth / plateImg.naturalHeight)
  plateData = extractImageData(plateImg, 1200)
  renderModelsPlate()
}
plateImg.src = '/real-frames/07-0.webp'

/* ==========================================================================
   2. INTERACTIVE 10-AXIS CHEF AUDIT INSPECTOR
   ========================================================================== */
const listHost = document.querySelector('#audit-axis-list')
const dKicker = document.querySelector('#audit-d-kicker')
const dName = document.querySelector('#audit-d-name')
const dSevBar = document.querySelector('#audit-d-sev-bar')
const dSevNum = document.querySelector('#audit-d-sev-num')
const dGrounding = document.querySelector('#audit-d-grounding')
const dObjective = document.querySelector('#audit-d-objective')
const dSubjective = document.querySelector('#audit-d-subjective')
const dEvidence = document.querySelector('#audit-d-evidence')
const dPatch = document.querySelector('#audit-d-patch')

const STATUS_LABEL = { ok: 'OK', warn: 'WARN', defect: 'DEFECT', plural: 'PLURAL' }

function selectAxis(idx) {
  const ax = CHEF_AUDIT_AXES[idx]
  if (!ax) return
  listHost.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', String(i === idx)))
  auditBox.querySelectorAll('.audit-pin').forEach((p) => {
    p.classList.toggle('is-active', Number(p.dataset.pin) === idx)
  })
  dKicker.textContent = `AXIS ${ax.num} · ${STATUS_LABEL[ax.status] || ax.status.toUpperCase()}`
  dName.textContent = ax.name
  dSevBar.style.width = `${Math.round(ax.severity * 100)}%`
  dSevBar.style.background =
    ax.status === 'defect'
      ? 'var(--status-defect)'
      : ax.status === 'warn'
        ? 'var(--status-warn)'
        : ax.status === 'ok'
          ? 'var(--status-ok)'
          : 'var(--ink)'
  dSevNum.textContent = ax.severity.toFixed(2)
  dGrounding.textContent = ax.grounding
  dObjective.textContent = `Defect: ${ax.objective}`
  dSubjective.textContent = `Intent: ${ax.subjective}`
  dEvidence.textContent = ax.evidence
  try {
    dPatch.textContent = JSON.stringify(JSON.parse(ax.patch), null, 2)
  } catch {
    dPatch.textContent = ax.patch
  }
}

auditBox.addEventListener('click', (e) => {
  const pin = e.target.closest('.audit-pin')
  if (!pin) return
  selectAxis(Number(pin.dataset.pin))
})

listHost.replaceChildren(
  ...CHEF_AUDIT_AXES.map((ax, i) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'audit-btn'
    btn.role = 'tab'
    btn.setAttribute('aria-selected', String(i === 0))
    btn.innerHTML = `
      <span class="ax-num">${ax.num}</span>
      <span class="ax-name">${ax.name}</span>
      <span class="ax-status ${ax.status}">${STATUS_LABEL[ax.status] || ax.status}</span>
    `
    btn.addEventListener('click', () => selectAxis(i))
    return btn
  }),
)
selectAxis(0)

/* ==========================================================================
   3. VISUAL CHEF-1 SILICON FOOTPRINT CARDS
   ========================================================================== */
const tierHost = document.querySelector('#chef-tier-cards')
const tierBars = [21, 51, 100]
tierHost.innerHTML = CHEF_TIERS.map(
  (t, i) => `
  <article class="tier-card">
    <div class="tier-top">
      <h3>${t.tier}</h3>
      <span style="font-size: 11px; color: var(--ink-dim);">${t.latency}</span>
    </div>
    <span class="tier-size">${t.peakRam.split(' (')[0]}</span>
    <div class="tier-bar-track" aria-hidden="true">
      <div class="tier-bar-fill" style="width: ${tierBars[i]}%"></div>
    </div>
    <div class="tier-meta">
      <span>${t.params.split(' (')[0]}</span>
      <span>${t.weights}</span>
    </div>
    <p style="font-size: 12px; color: var(--ink-muted); line-height: 1.6;">${t.surface}</p>
  </article>
`,
).join('')

/* ==========================================================================
   4. INTERACTIVE UNICONVERT LOG OETF PLOT WITH LIVE EV SCRUBBER
   ========================================================================== */
const CURVE_SPECS = [
  {
    name: 'Apple Log',
    color: '#f3f1ec',
    fn: (x) =>
      x < -0.05641088
        ? 0
        : x < 0.01
          ? 47.28711236 * (x + 0.05641088) ** 2
          : 0.08550479 * Math.log2(x + 0.00964052) + 0.69336945,
  },
  {
    name: 'ACEScct',
    color: '#a8d5ba',
    fn: (x) => (x <= 0.0078125 ? 10.5402377416545 * x + 0.0729055341958355 : (Math.log2(x) + 9.72) / 17.52),
  },
  {
    name: 'Sony S-Log3',
    color: '#d4a65a',
    fn: (x) => (x < 0.01125 ? (x * (171.2102946929 - 95) / 0.01125 + 95) / 1023 : (420 + 261.5 * Math.log10((x + 0.01) / 0.19)) / 1023),
  },
  {
    name: 'RED Log3G10',
    color: '#8bb3d9',
    fn: (x) => 0.224282 * Math.log10((Math.max(0, x) + 0.01) * 155.975327 + 1),
  },
  {
    name: 'ARRI LogC4',
    color: '#d86e66',
    fn: (x) => ((Math.log2(2231.8263 * x + 64) - 6) / 14) * (928 / 1023) + 95 / 1023,
  },
]

const svg = document.querySelector('#oetf-svg')
const legend = document.querySelector('#oetf-legend')
const readoutHost = document.querySelector('#oetf-live-readout')
const evSlider = document.querySelector('#oetf-ev-slider')
const evOut = document.querySelector('#oetf-ev-out')

const pad = { l: 54, r: 24, t: 22, b: 40 }
const plotW = 720 - pad.l - pad.r
const plotH = 340 - pad.t - pad.b
const minStop = -7
const maxStop = 7

const sx = (stop) => pad.l + ((stop - minStop) / (maxStop - minStop)) * plotW
const sy = (code) => pad.t + (1 - Math.max(0, Math.min(1, code))) * plotH

let baseSvg = ''
for (let c = 0; c <= 1.001; c += 0.25) {
  const y = sy(c)
  baseSvg += `<line x1="${pad.l}" y1="${y}" x2="${720 - pad.r}" y2="${y}" stroke="rgba(243,241,236,0.09)" stroke-width="1" />`
  baseSvg += `<text x="${pad.l - 10}" y="${y + 3}" text-anchor="end" fill="#79766f" font-family="IBM Plex Mono, monospace" font-size="9.5">${c.toFixed(2)}</text>`
}
for (let st = -6; st <= 6; st += 2) {
  const x = sx(st)
  baseSvg += `<line x1="${x}" y1="${pad.t}" x2="${x}" y2="${340 - pad.b}" stroke="${st === 0 ? 'rgba(243,241,236,0.28)' : 'rgba(243,241,236,0.07)'}" stroke-width="1" ${st === 0 ? 'stroke-dasharray="4 4"' : ''} />`
  baseSvg += `<text x="${x}" y="${340 - pad.b + 18}" text-anchor="middle" fill="${st === 0 ? '#f3f1ec' : '#79766f'}" font-family="IBM Plex Mono, monospace" font-size="9.5">${st > 0 ? `+${st}` : st} EV</text>`
}
baseSvg += `<text x="${pad.l + plotW / 2}" y="332" text-anchor="middle" fill="#79766f" font-family="IBM Plex Mono, monospace" font-size="9.5" letter-spacing="1.4">SCENE-LINEAR EXPOSURE RELATIVE TO 18% MIDDLE GREY</text>`

CURVE_SPECS.forEach((spec) => {
  const pts = []
  for (let i = 0; i <= 120; i++) {
    const stop = minStop + (i / 120) * (maxStop - minStop)
    const code = Math.max(0, Math.min(1, spec.fn(0.18 * 2 ** stop)))
    pts.push(`${sx(stop).toFixed(1)},${sy(code).toFixed(1)}`)
  }
  baseSvg += `<polyline fill="none" stroke="${spec.color}" stroke-width="1.9" points="${pts.join(' ')}" />`
})

svg.innerHTML = `${baseSvg}<g id="oetf-cursor-layer"></g>`
const cursorLayer = svg.querySelector('#oetf-cursor-layer')

legend.innerHTML = CURVE_SPECS.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('')

function updateOetfCursor() {
  const stop = Number(evSlider.value) / 100
  const lin = 0.18 * 2 ** stop
  evOut.textContent = `${stop >= 0 ? '+' : ''}${stop.toFixed(2)} EV`
  const cx = sx(stop)

  let layer = `<line x1="${cx.toFixed(1)}" y1="${pad.t}" x2="${cx.toFixed(1)}" y2="${340 - pad.b}" stroke="rgba(255,255,255,0.72)" stroke-width="1" />`
  const chips = CURVE_SPECS.map((spec) => {
    const code = Math.max(0, Math.min(1, spec.fn(lin)))
    const cy = sy(code)
    layer += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4" fill="${spec.color}" stroke="#000000" stroke-width="1.2" />`
    return `
      <div class="oetf-chip">
        <span style="color:${spec.color}">${spec.name}</span>
        <strong>${code.toFixed(4)}</strong>
      </div>
    `
  })
  cursorLayer.innerHTML = layer
  readoutHost.innerHTML = chips.join('')
}

evSlider.addEventListener('input', updateOetfCursor)
updateOetfCursor()
refreshIcons()
