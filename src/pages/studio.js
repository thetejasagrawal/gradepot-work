import '@fontsource/ibm-plex-mono/latin-300.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/core.css'

import { FILM_WORLDS, DESK_STYLES } from '../grades'
import { mountChrome, copyHex, refreshIcons, announce } from '../shared/shell'
import { initSmoothScroll } from '../shared/scroll'
import { drawWaveformScope, drawVectorscope } from '../shared/scopes'
import {
  SANITIZED_RECIPES,
  extractImageData,
  renderGradeToCanvas,
  sampleFiveSwatches,
  downloadCookRecipe,
} from '../color-engine'

mountChrome('studio')
initSmoothScroll()

const SAMPLE_PLATES = [
  { src: '/real-frames/10-1.webp', thumb: '/real-frames/10-1-tex.webp', w: 1920, h: 1038, title: 'The Color Purple · Shoreline' },
  { src: '/real-frames/12-1.webp', thumb: '/real-frames/12-1-tex.webp', w: 1920, h: 807, title: 'Prey · Slate Ridge' },
  { src: '/real-frames/02-0.webp', thumb: '/real-frames/02-0-tex.webp', w: 1920, h: 817, title: 'The Killer · Corridor' },
  { src: '/real-frames/01-1.webp', thumb: '/real-frames/01-1-tex.webp', w: 1280, h: 546, title: 'Blade Runner 2049 · Corridor' },
  { src: '/real-frames/03-1.webp', thumb: '/real-frames/03-1-tex.webp', w: 1280, h: 640, title: 'Midsommar · Meadow' },
  { src: '/real-frames/05-0.webp', thumb: '/real-frames/05-0-tex.webp', w: 1920, h: 1080, title: 'Mami Wata · Surf' },
]

const stage = document.querySelector('#studio-stage')
const origImg = document.querySelector('#studio-orig')
const canvas = document.querySelector('#studio-canvas')
const waveformCanvas = document.querySelector('#studio-waveform')
const vectorscopeCanvas = document.querySelector('#studio-vectorscope')
const splitRange = document.querySelector('#studio-split-range')
const lookTag = document.querySelector('#studio-look-tag')
const plateTitleEl = document.querySelector('#studio-plate-title')
const plateDimsEl = document.querySelector('#studio-plate-dims')
const samplesHost = document.querySelector('#studio-samples')
const fileInput = document.querySelector('#studio-file-input')
const loadBtn = document.querySelector('#studio-load-btn')
const selectEl = document.querySelector('#studio-style-select')
const engineBadge = document.querySelector('#studio-engine-badge')
const swatchesHost = document.querySelector('#studio-swatches')
const swatchStatus = document.querySelector('#studio-swatch-status')
const resetBtn = document.querySelector('#studio-reset-btn')
const downloadCookBtn = document.querySelector('#studio-download-cook')
const exportJpgBtn = document.querySelector('#studio-export-jpg')

const slIntensity = document.querySelector('#sl-intensity')
const slExposure = document.querySelector('#sl-exposure')
const slTemp = document.querySelector('#sl-temp')
const slContrast = document.querySelector('#sl-contrast')
const slGrain = document.querySelector('#sl-grain')

const outIntensity = document.querySelector('#out-intensity')
const outExposure = document.querySelector('#out-exposure')
const outTemp = document.querySelector('#out-temp')
const outContrast = document.querySelector('#out-contrast')
const outGrain = document.querySelector('#out-grain')

let currentImageEl = null
let previewImageData = null
let activeStyleId = DESK_STYLES[0].id
let rafPending = false

const groups = [...new Set(DESK_STYLES.map((s) => s.group))]
groups.forEach((grp) => {
  const og = document.createElement('optgroup')
  og.label = grp
  DESK_STYLES.filter((s) => s.group === grp).forEach((s) => {
    const opt = document.createElement('option')
    opt.value = s.id
    opt.textContent = s.label
    og.append(opt)
  })
  selectEl.append(og)
})

function getParams() {
  return {
    intensity: Number(slIntensity.value),
    exposure: Number(slExposure.value),
    temp: Number(slTemp.value),
    contrast: Number(slContrast.value),
    grain: Number(slGrain.value),
  }
}

function syncOutputs() {
  const p = getParams()
  outIntensity.textContent = `${p.intensity}%`
  outExposure.textContent = `${(p.exposure / 50).toFixed(2)}`
  outTemp.textContent = p.temp > 0 ? `+${p.temp}` : String(p.temp)
  outContrast.textContent = p.contrast > 0 ? `+${p.contrast}` : String(p.contrast)
  outGrain.textContent = `${p.grain}%`
}

function syncStyleMeta() {
  const st = DESK_STYLES.find((s) => s.id === activeStyleId) || DESK_STYLES[0]
  lookTag.textContent = st.label
  const isCook = typeof st.flagshipIndex === 'number'
  engineBadge.textContent = isCook ? '.cook v0.1.1' : 'Print Curve'
  downloadCookBtn.disabled = !isCook
  downloadCookBtn.style.opacity = isCook ? '1' : '0.4'
}

function renderSwatches() {
  const hexes = sampleFiveSwatches(canvas)
  swatchesHost.replaceChildren(
    ...hexes.map((hex) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.style.backgroundColor = hex
      b.title = hex.toUpperCase()
      b.setAttribute('aria-label', `Copy ${hex.toUpperCase()}`)
      b.addEventListener('click', () => copyHex(hex, swatchStatus))
      return b
    }),
  )
}

function renderNow() {
  rafPending = false
  if (!previewImageData) return
  renderGradeToCanvas(canvas, previewImageData, activeStyleId, getParams())
  drawWaveformScope(waveformCanvas, canvas)
  drawVectorscope(vectorscopeCanvas, canvas)
  renderSwatches()
}

function scheduleRender() {
  syncOutputs()
  if (!rafPending) {
    rafPending = true
    requestAnimationFrame(renderNow)
  }
}

function loadPlateSource(src, title, activeSampleIdx = -1) {
  samplesHost.querySelectorAll('button').forEach((b, i) => {
    b.setAttribute('aria-pressed', String(i === activeSampleIdx))
  })
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    currentImageEl = img
    const nw = img.naturalWidth
    const nh = img.naturalHeight
    const ar = Math.max(1.25, Math.min(2.45, nw / nh))
    stage.style.aspectRatio = String(ar)
    origImg.src = src
    origImg.width = nw
    origImg.height = nh
    origImg.alt = `${title} — source plate`
    plateTitleEl.textContent = title
    plateDimsEl.textContent = `${nw} × ${nh} · AR ${(nw / nh).toFixed(2)}:1`
    previewImageData = extractImageData(img, 1280)
    renderNow()
  }
  img.src = src
}

samplesHost.replaceChildren(
  ...SAMPLE_PLATES.map((p, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('aria-label', p.title)
    b.setAttribute('aria-pressed', String(i === 0))
    b.title = p.title
    b.innerHTML = `<img src="${p.thumb}" alt="" width="${p.w}" height="${p.h}" />`
    b.addEventListener('click', () => loadPlateSource(p.src, p.title, i))
    return b
  }),
)

stage.style.setProperty('--split', `${splitRange.value}%`)
splitRange.addEventListener('input', () => stage.style.setProperty('--split', `${splitRange.value}%`))

selectEl.addEventListener('change', () => {
  activeStyleId = selectEl.value
  syncStyleMeta()
  scheduleRender()
})

;[slIntensity, slExposure, slTemp, slContrast, slGrain].forEach((el) => {
  el.addEventListener('input', scheduleRender)
})

resetBtn.addEventListener('click', () => {
  slIntensity.value = '100'
  slExposure.value = '0'
  slTemp.value = '0'
  slContrast.value = '0'
  slGrain.value = '0'
  swatchStatus.textContent = 'Click to copy'
  scheduleRender()
  announce('Sliders reset')
})

downloadCookBtn.addEventListener('click', () => {
  const st = DESK_STYLES.find((s) => s.id === activeStyleId)
  if (!st || typeof st.flagshipIndex !== 'number') return
  downloadCookRecipe(SANITIZED_RECIPES[st.flagshipIndex])
})

exportJpgBtn.addEventListener('click', () => {
  if (!currentImageEl) return
  const fullData = extractImageData(currentImageEl, 4096)
  const outCanvas = document.createElement('canvas')
  renderGradeToCanvas(outCanvas, fullData, activeStyleId, getParams())
  outCanvas.toBlob(
    (blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const slug = activeStyleId.replace(/[^a-z0-9-]+/gi, '-')
      a.href = url
      a.download = `gradepot-${slug}.jpg`
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      announce('Exported graded JPG locally')
    },
    'image/jpeg',
    0.94,
  )
})

function handleLocalFile(file) {
  if (!file || !file.type.startsWith('image/')) return
  const objUrl = URL.createObjectURL(file)
  loadPlateSource(objUrl, `Local · ${file.name}`, -1)
  announce(`Loaded ${file.name}`)
}

loadBtn.addEventListener('click', () => fileInput.click())
fileInput.addEventListener('change', () => {
  if (fileInput.files?.[0]) handleLocalFile(fileInput.files[0])
})

stage.addEventListener('dragover', (e) => {
  e.preventDefault()
  stage.classList.add('is-drop-active')
})
stage.addEventListener('dragleave', () => stage.classList.remove('is-drop-active'))
stage.addEventListener('drop', (e) => {
  e.preventDefault()
  stage.classList.remove('is-drop-active')
  const f = e.dataTransfer?.files?.[0]
  if (f) handleLocalFile(f)
})

// Deep links: ?world=XX&still=Y (from Plate Inspector) or ?style=ID (from Contact Sheet)
const qs = new URLSearchParams(window.location.search)
const styleParam = qs.get('style')
if (styleParam && DESK_STYLES.some((s) => s.id === styleParam)) {
  activeStyleId = styleParam
  selectEl.value = activeStyleId
}

const worldCode = qs.get('world')
const stillIdx = Number(qs.get('still') || 0)
const linkedWorld = worldCode ? FILM_WORLDS.find((w) => w.code === worldCode) : null

if (linkedWorld) {
  const frame = linkedWorld.frames[stillIdx] || linkedWorld.frames[0]
  if (!styleParam && linkedWorld.flagshipId) {
    const matchStyle = DESK_STYLES.find((s) => s.id === `cook:${linkedWorld.flagshipId}`)
    if (matchStyle) {
      activeStyleId = matchStyle.id
      selectEl.value = activeStyleId
    }
  }
  syncOutputs()
  syncStyleMeta()
  loadPlateSource(frame.hi, `${linkedWorld.title} · Still ${stillIdx + 1}`, -1)
} else {
  syncOutputs()
  syncStyleMeta()
  loadPlateSource(SAMPLE_PLATES[0].src, SAMPLE_PLATES[0].title, 0)
}

refreshIcons()
