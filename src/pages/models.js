import '@fontsource/ibm-plex-mono/latin-300.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/core.css'

import { CHEF_TIERS, CHEF_AUDIT_AXES, UNICONVERT_LOG_CURVES } from '../shared/data'
import { mountChrome, refreshIcons } from '../shared/shell'
import { initSmoothScroll } from '../shared/scroll'

mountChrome('models')
initSmoothScroll({
  chapters: [
    { id: 'models-top', label: 'Overview' },
    { id: 'dual', label: 'Dual-System' },
    { id: 'chef', label: 'Chef-1' },
    { id: 'audit', label: '10-Axis Audit' },
    { id: 'uniconvert', label: 'UniConvert' },
  ],
})

/* 1. Chef-1 Tiers Table */
document.querySelector('#chef-tiers-body').innerHTML = CHEF_TIERS.map(
  (t) => `
  <tr>
    <td class="td-strong">${t.tier}</td>
    <td>${t.params}</td>
    <td class="td-mono-val">${t.weights}</td>
    <td class="td-mono-val">${t.peakRam}</td>
    <td class="td-mono-val">${t.latency}</td>
    <td>${t.surface}</td>
  </tr>
`,
).join('')

/* 2. Interactive 10-Axis Chef Audit Inspector */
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

const STATUS_LABEL = {
  ok: 'OK',
  warn: 'WARN',
  defect: 'DEFECT',
  plural: 'PLURAL',
}

function selectAxis(idx) {
  const ax = CHEF_AUDIT_AXES[idx]
  if (!ax) return
  listHost.querySelectorAll('button').forEach((b, i) => {
    b.setAttribute('aria-selected', String(i === idx))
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
  dObjective.textContent = ax.objective
  dSubjective.textContent = ax.subjective
  dEvidence.textContent = ax.evidence
  try {
    dPatch.textContent = JSON.stringify(JSON.parse(ax.patch), null, 2)
  } catch {
    dPatch.textContent = ax.patch
  }
}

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

/* 3. UniConvert Table + Mathematically Exact SVG OETF Curve Plot */
document.querySelector('#uniconvert-body').innerHTML = UNICONVERT_LOG_CURVES.map(
  (c) => `
  <tr>
    <td class="td-strong">${c.name}</td>
    <td class="td-mono-val">${c.grey18}</td>
    <td>${c.toe}<br /><span style="font-size:10.5px; color:var(--ink-dim);">${c.formula}</span></td>
  </tr>
`,
).join('')

// Exact mathematical OETF evaluators across stops [-7, +7] around 0.18 middle grey
const CURVE_SPECS = [
  {
    name: 'Apple Log (0.488)',
    color: '#f3f1ec',
    fn: (x) =>
      x < -0.05641088
        ? 0
        : x < 0.01
          ? 47.28711236 * (x + 0.05641088) ** 2
          : 0.08550479 * Math.log2(x + 0.00964052) + 0.69336945,
  },
  {
    name: 'ACEScct (0.414)',
    color: '#a8d5ba',
    fn: (x) => (x <= 0.0078125 ? 10.5402377416545 * x + 0.0729055341958355 : (Math.log2(x) + 9.72) / 17.52),
  },
  {
    name: 'Sony S-Log3 (0.411)',
    color: '#d4a65a',
    fn: (x) => (x < 0.01125 ? (x * (171.2102946929 - 95) / 0.01125 + 95) / 1023 : (420 + 261.5 * Math.log10((x + 0.01) / 0.19)) / 1023),
  },
  {
    name: 'RED Log3G10 (0.333)',
    color: '#8bb3d9',
    fn: (x) => 0.224282 * Math.log10((Math.max(0, x) + 0.01) * 155.975327 + 1),
  },
  {
    name: 'ARRI LogC4 (0.278)',
    color: '#d86e66',
    fn: (x) => ((Math.log2(2231.8263 * x + 64) - 6) / 14) * (928 / 1023) + 95 / 1023,
  },
]

const svg = document.querySelector('#oetf-svg')
const legend = document.querySelector('#oetf-legend')
const pad = { l: 52, r: 22, t: 24, b: 42 }
const plotW = 640 - pad.l - pad.r
const plotH = 360 - pad.t - pad.b
const minStop = -7
const maxStop = 7

const sx = (stop) => pad.l + ((stop - minStop) / (maxStop - minStop)) * plotW
const sy = (code) => pad.t + (1 - Math.max(0, Math.min(1, code))) * plotH

let gridSvg = ''
// Horizontal grid lines (0.0 to 1.0)
for (let c = 0; c <= 1.001; c += 0.25) {
  const y = sy(c)
  gridSvg += `<line x1="${pad.l}" y1="${y}" x2="${640 - pad.r}" y2="${y}" stroke="rgba(243,241,236,0.10)" stroke-width="1" />`
  gridSvg += `<text x="${pad.l - 10}" y="${y + 3}" text-anchor="end" fill="#79766f" font-family="IBM Plex Mono, monospace" font-size="9.5">${c.toFixed(2)}</text>`
}
// Vertical stop ticks
for (let st = -6; st <= 6; st += 2) {
  const x = sx(st)
  const isZero = st === 0
  gridSvg += `<line x1="${x}" y1="${pad.t}" x2="${x}" y2="${360 - pad.b}" stroke="${isZero ? 'rgba(243,241,236,0.45)' : 'rgba(243,241,236,0.08)'}" stroke-width="1" ${isZero ? 'stroke-dasharray="4 4"' : ''} />`
  gridSvg += `<text x="${x}" y="${360 - pad.b + 18}" text-anchor="middle" fill="${isZero ? '#f3f1ec' : '#79766f'}" font-family="IBM Plex Mono, monospace" font-size="9.5">${st > 0 ? `+${st}` : st} EV</text>`
}

gridSvg += `<text x="${sx(0) + 6}" y="${pad.t + 12}" fill="#f3f1ec" font-family="IBM Plex Mono, monospace" font-size="9.5" letter-spacing="1">18% MIDDLE GREY (0.18 LIN)</text>`
gridSvg += `<text x="${pad.l + plotW / 2}" y="352" text-anchor="middle" fill="#79766f" font-family="IBM Plex Mono, monospace" font-size="9.5" letter-spacing="1.4">SCENE-LINEAR EXPOSURE RELATIVE TO 18% GREY (STOPS)</text>`

let pathsSvg = ''
CURVE_SPECS.forEach((spec) => {
  const pts = []
  for (let i = 0; i <= 112; i++) {
    const stop = minStop + (i / 112) * (maxStop - minStop)
    const lin = 0.18 * 2 ** stop
    const code = Math.max(0, Math.min(1, spec.fn(lin)))
    pts.push(`${sx(stop).toFixed(1)},${sy(code).toFixed(1)}`)
  }
  const greyY = sy(spec.fn(0.18))
  pathsSvg += `<polyline fill="none" stroke="${spec.color}" stroke-width="1.8" points="${pts.join(' ')}" />`
  pathsSvg += `<circle cx="${sx(0).toFixed(1)}" cy="${greyY.toFixed(1)}" r="3.4" fill="${spec.color}" stroke="#000000" stroke-width="1" />`
})

svg.innerHTML = gridSvg + pathsSvg

legend.innerHTML = CURVE_SPECS.map(
  (s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`,
).join('')

refreshIcons()
