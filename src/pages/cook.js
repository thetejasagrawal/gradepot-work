import '@fontsource/ibm-plex-mono/latin-300.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/core.css'

import { COOK_NODES_14 } from '../shared/data'
import { mountChrome, refreshIcons } from '../shared/shell'
import { initSmoothScroll } from '../shared/scroll'
import { drawWaveformScope, drawVectorscope } from '../shared/scopes'
import {
  SANITIZED_RECIPES,
  formatRecipeSnippet,
  extractImageData,
  renderGradeToCanvas,
  downloadCookRecipe,
} from '../color-engine'

mountChrome('cook')
initSmoothScroll({
  chapters: [
    { id: 'spec-top', label: '.cook' },
    { id: 'inspector', label: 'Live' },
    { id: 'nodes', label: '14 Nodes' },
    { id: 'math', label: 'Math' },
    { id: 'upgrader', label: 'Export' },
  ],
})

/* 14-Node Operator Catalog */
const nodeGrid = document.querySelector('#cook-node-grid')
const filterBar = document.querySelector('#node-filter-bar')

nodeGrid.replaceChildren(
  ...COOK_NODES_14.map((n) => {
    const el = document.createElement('article')
    el.className = 'node-cell'
    el.dataset.op = n.opClass
    el.innerHTML = `
      <div class="node-top">
        <span class="node-type">${n.id} · ${n.type}</span>
        <span class="node-badge">${n.opClass}</span>
      </div>
      <span class="node-space">${n.space}</span>
      <p>${n.desc}</p>
    `
    return el
  }),
)

const nodeEls = [...nodeGrid.querySelectorAll('.node-cell')]
filterBar.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-op]')
  if (!btn) return
  const op = btn.dataset.op
  filterBar.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === btn))
  nodeEls.forEach((cell) => cell.classList.toggle('is-hidden', op !== 'all' && cell.dataset.op !== op))
})

/* Live .cook Inspector + Broadcast Scopes */
const COOK_PLATES = [
  { src: '/real-frames/07-0.webp', thumb: '/real-frames/07-0-tex.webp', w: 1920, h: 1008, ar: 1.905, label: 'Fallen Leaves' },
  { src: '/real-frames/10-1.webp', thumb: '/real-frames/10-1-tex.webp', w: 1920, h: 1038, ar: 1.85, label: 'The Color Purple' },
  { src: '/real-frames/05-0.webp', thumb: '/real-frames/05-0-tex.webp', w: 1920, h: 1080, ar: 1.778, label: 'Mami Wata' },
]

const RECIPE_TABS = [
  { idx: 0, short: 'Sodium Dusk', id: 'cook:sodium-dusk-2383-v1' },
  { idx: 1, short: 'Golden 400', id: 'cook:golden-daylight-400-v1' },
  { idx: 2, short: 'Silver Noir', id: 'cook:silver-noir-enr-v1' },
  { idx: 3, short: 'Editorial 00', id: 'cook:editorial-clean-portrait-v1' },
  { idx: 4, short: 'Neon Emerald', id: 'cook:neon-emerald-stylized-v1' },
]

const tabsHost = document.querySelector('#cook-recipe-tabs')
const plateHost = document.querySelector('#cook-plate-switcher')
const stage = document.querySelector('#cook-wipe-stage')
const origImg = document.querySelector('#cook-wipe-orig')
const canvas = document.querySelector('#cook-wipe-canvas')
const range = document.querySelector('#cook-wipe-range')
const labelEl = document.querySelector('#cook-wipe-label')
const fileLabel = document.querySelector('#cook-file-label')
const codeView = document.querySelector('#cook-code-view')
const compactBtn = document.querySelector('#cook-view-compact')
const fullBtn = document.querySelector('#cook-view-full')
const dlBtn = document.querySelector('#cook-download-btn')
const waveformCanvas = document.querySelector('#cook-waveform')
const vectorscopeCanvas = document.querySelector('#cook-vectorscope')

let activeRecipeIdx = 0
let showFullJson = false
let plateData = null

stage.style.setProperty('--split', `${range.value}%`)
range.addEventListener('input', () => stage.style.setProperty('--split', `${range.value}%`))

function renderInspector() {
  const r = SANITIZED_RECIPES[activeRecipeIdx]
  const tab = RECIPE_TABS[activeRecipeIdx]
  labelEl.textContent = r.meta.name
  fileLabel.textContent = `${r.id.split('/').pop()}.cook`
  codeView.textContent = showFullJson ? JSON.stringify(r, null, 2) : formatRecipeSnippet(r)
  if (plateData) {
    renderGradeToCanvas(canvas, plateData, tab.id, {
      intensity: 100,
      exposure: 0,
      temp: 0,
      contrast: 0,
      grain: 0,
    })
    drawWaveformScope(waveformCanvas, canvas)
    drawVectorscope(vectorscopeCanvas, canvas)
  }
}

function loadPlate(idx) {
  const p = COOK_PLATES[idx]
  stage.style.aspectRatio = String(p.ar)
  plateHost.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)))
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    origImg.src = p.src
    origImg.width = p.w
    origImg.height = p.h
    origImg.alt = `${p.label} — source still`
    plateData = extractImageData(img, 1100)
    renderInspector()
  }
  img.src = p.src
}

tabsHost.replaceChildren(
  ...RECIPE_TABS.map((t, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'pill-tab'
    b.role = 'tab'
    b.setAttribute('aria-selected', String(i === 0))
    b.textContent = t.short
    b.addEventListener('click', () => {
      activeRecipeIdx = i
      tabsHost.querySelectorAll('button').forEach((btn, j) => btn.setAttribute('aria-selected', String(j === i)))
      renderInspector()
    })
    return b
  }),
)

plateHost.replaceChildren(
  ...COOK_PLATES.map((p, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('aria-label', p.label)
    b.setAttribute('aria-pressed', String(i === 0))
    b.title = p.label
    b.innerHTML = `<img src="${p.thumb}" alt="" width="${p.w}" height="${p.h}" />`
    b.addEventListener('click', () => loadPlate(i))
    return b
  }),
)

compactBtn.addEventListener('click', () => {
  showFullJson = false
  compactBtn.setAttribute('aria-selected', 'true')
  fullBtn.setAttribute('aria-selected', 'false')
  renderInspector()
})

fullBtn.addEventListener('click', () => {
  showFullJson = true
  compactBtn.setAttribute('aria-selected', 'false')
  fullBtn.setAttribute('aria-selected', 'true')
  renderInspector()
})

dlBtn.addEventListener('click', () => downloadCookRecipe(SANITIZED_RECIPES[activeRecipeIdx]))

loadPlate(0)
refreshIcons()
