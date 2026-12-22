import '@fontsource/ibm-plex-mono/latin-300.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/core.css'
import '../styles/home.css'

import { FILM_WORLDS } from '../grades'
import { CHEF_AUDIT_AXES } from '../shared/data'
import { mountChrome, createPlateInspector, refreshIcons, announce } from '../shared/shell'
import { initSmoothScroll, prefersReduced } from '../shared/scroll'
import { drawWaveformScope, drawVectorscope, renderStressComparison } from '../shared/scopes'
import {
  SANITIZED_RECIPES,
  formatRecipeSnippet,
  extractImageData,
  renderGradeToCanvas,
  downloadCookRecipe,
} from '../color-engine'
import { createSpaceGallery } from '../space-gallery'

mountChrome('home', { transparentTop: true })

const { ScrollTrigger, gsap } = initSmoothScroll({
  chapters: [
    { id: 'reel', label: 'Space' },
    { id: 'stress-test', label: 'Adapt' },
    { id: 'live-cook', label: '.cook' },
    { id: 'visual-models', label: 'Chef-1' },
    { id: 'selected-stills', label: 'Stills' },
    { id: 'contact', label: 'Contact' },
  ],
})

const inspector = createPlateInspector()

/* ==========================================================================
   1. 3D SPACE VIEW HERO + INTRO + TRAILING CURSOR + INDEX VIEW + SCROLL EXIT
   ========================================================================== */
const heroSection = document.querySelector('#reel')
const spaceCanvas = document.querySelector('#space-canvas')
const introStage = document.querySelector('#intro-stage')
const introLines = document.querySelector('#intro-lines')
const heroCenterpiece = document.querySelector('#hero-centerpiece')
const openIndexBtn = document.querySelector('#open-index-btn')
const closeIndexBtn = document.querySelector('#close-index-btn')
const indexOverlay = document.querySelector('#index-overlay')
const indexList = document.querySelector('#index-list')
const hoverOverlay = document.querySelector('#space-hover-overlay')
const hoverKicker = document.querySelector('#hover-kicker')
const hoverTitle = document.querySelector('#hover-title')
const hoverDesc = document.querySelector('#hover-desc')
const hoverDp = document.querySelector('#hover-dp')
const hoverPipeline = document.querySelector('#hover-pipeline')
const hoverDna = document.querySelector('#hover-dna')
const trailCursor = document.querySelector('#trail-cursor')

let indexOpen = false
let heroReady = false
let hoveringSpaceWorld = false

const cursorPhrase = 'EXPLORE LOOK'
const cursorChars = []
for (const ch of cursorPhrase) {
  const span = document.createElement('span')
  span.className = 'cursor-char'
  span.textContent = ch === ' ' ? '\u00A0' : ch
  trailCursor.append(span)
  cursorChars.push(span)
}

function setTrailVisible(show) {
  if (prefersReduced) return
  gsap.to(cursorChars, {
    opacity: show ? 1 : 0,
    duration: show ? 0.45 : 0.25,
    stagger: show ? 0.018 : 0.01,
    ease: 'power3.out',
    overwrite: 'auto',
  })
}

window.addEventListener(
  'pointermove',
  (e) => {
    if (prefersReduced || !hoveringSpaceWorld || indexOpen) return
    cursorChars.forEach((el, idx) => {
      gsap.to(el, {
        x: e.clientX + 20 + idx * 11,
        y: e.clientY + 14,
        duration: 1.0,
        delay: idx * 0.025,
        ease: 'power4.out',
        overwrite: 'auto',
      })
    })
  },
  { passive: true },
)

function syncCenterpieceVisibility() {
  if (!heroReady) return
  const shouldHide = indexOpen || hoveringSpaceWorld
  heroCenterpiece.classList.add('is-ready')
  heroCenterpiece.classList.toggle('is-hidden', shouldHide)
}

const spaceGallery = createSpaceGallery({
  canvas: spaceCanvas,
  worlds: FILM_WORLDS,
  reducedMotion: prefersReduced,
  onHoverWorld: (world) => {
    hoveringSpaceWorld = Boolean(world) && !indexOpen
    if (world && !indexOpen) {
      hoverKicker.textContent = `${world.indexNum} · ${world.gradeName}`
      hoverTitle.textContent = world.title
      hoverDesc.textContent = world.mood
      hoverDp.textContent = `${world.dp}, ${world.year}`
      hoverPipeline.textContent = world.pipeline
      hoverDna.innerHTML = world.palette
        .map((hex) => `<span style="background:${hex}"></span>`)
        .join('')
      hoverOverlay.classList.add('is-visible')
      setTrailVisible(true)
    } else {
      hoverOverlay.classList.remove('is-visible')
      setTrailVisible(false)
    }
    syncCenterpieceVisibility()
  },
  onSelectWorld: (world) => inspector.open(world, 0),
  onIntroComplete: () => {
    heroReady = true
    syncCenterpieceVisibility()
  },
})

if (prefersReduced) {
  introStage.hidden = true
  heroReady = true
  syncCenterpieceVisibility()
} else {
  const introTl = gsap.timeline({
    onComplete: () => {
      introStage.hidden = true
      heroReady = true
      syncCenterpieceVisibility()
    },
  })
  introTl
    .fromTo(introLines, { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.85, ease: 'power2.out' }, 0.2)
    .to(introLines, { opacity: 0, scale: 1.12, duration: 0.75, ease: 'power2.in' }, 1.9)
}

indexList.replaceChildren(
  ...FILM_WORLDS.map((w) => {
    const li = document.createElement('li')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'index-row-btn'
    btn.innerHTML = `
      <span class="idx-num">${w.indexNum}</span>
      <span class="idx-title">${w.title}</span>
      <span class="idx-grade">${w.gradeName} · ${w.dp} (${w.year})</span>
    `
    btn.addEventListener('pointerenter', () => spaceGallery?.hoverIndexWorld(w.code))
    btn.addEventListener('focus', () => spaceGallery?.hoverIndexWorld(w.code))
    btn.addEventListener('pointerleave', () => spaceGallery?.hoverIndexWorld(null))
    btn.addEventListener('click', () => inspector.open(w, 0))
    li.append(btn)
    return li
  }),
)

function setIndexMode(open) {
  indexOpen = open
  indexOverlay.hidden = !open
  openIndexBtn.setAttribute('aria-expanded', String(open))
  hoverOverlay.classList.remove('is-visible')
  setTrailVisible(false)
  spaceGallery?.setMode(open ? 'index' : 'space')
  syncCenterpieceVisibility()
  announce(open ? 'Opened Index View' : 'Returned to Space View')
}

openIndexBtn.addEventListener('click', () => setIndexMode(true))
closeIndexBtn.addEventListener('click', () => setIndexMode(false))
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && indexOpen) setIndexMode(false)
})

const heroObs = new IntersectionObserver(
  ([entry]) => spaceGallery?.setVisible(entry.isIntersecting),
  { threshold: 0.01 },
)
heroObs.observe(heroSection)

if (spaceGallery) {
  ScrollTrigger.create({
    trigger: heroSection,
    start: 'top top',
    end: 'bottom top',
    scrub: true,
    onUpdate: (self) => {
      spaceGallery.setScrollProgress(self.progress)
      if (!prefersReduced && heroReady && !indexOpen && !hoveringSpaceWorld) {
        const lift = -50 - self.progress * 18
        heroCenterpiece.style.transform = `translate(-50%, ${lift}%)`
        heroCenterpiece.style.opacity = String(Math.max(0, 1 - self.progress * 1.65))
      }
    },
  })
}

/* ==========================================================================
   2. LIVE STATIC .CUBE vs. ADAPTIVE .COOK EXPOSURE & SKIN STRESS SIMULATOR
   ========================================================================== */
const stressStage = document.querySelector('#stress-stage')
const stressCubeCanvas = document.querySelector('#stress-cube-canvas')
const stressCookCanvas = document.querySelector('#stress-cook-canvas')
const stressSplitRange = document.querySelector('#stress-split-range')
const stressEvSlider = document.querySelector('#stress-ev-slider')
const stressEvOut = document.querySelector('#stress-ev-out')
const stressPresets = document.querySelector('#stress-presets')
const stressCubeStat = document.querySelector('#stress-cube-stat')
const stressCookStat = document.querySelector('#stress-cook-stat')

let stressSourceData = null
let stressCyan = 0.7

stressStage.style.setProperty('--split', `${stressSplitRange.value}%`)
stressSplitRange.addEventListener('input', () => {
  stressStage.style.setProperty('--split', `${stressSplitRange.value}%`)
})

function updateStressRender() {
  const ev = Number(stressEvSlider.value) / 100
  stressEvOut.textContent = `${ev >= 0 ? '+' : ''}${ev.toFixed(2)} EV`
  if (!stressSourceData) return
  const stats = renderStressComparison(stressCubeCanvas, stressCookCanvas, stressSourceData, {
    evShift: ev,
    cyanSplit: stressCyan,
  })
  stressCubeStat.textContent = `Clipped highlights: ${stats.cubeClipPct.toFixed(1)}% · Cyan skin bleed`
  stressCookStat.textContent = `Clipped highlights: ${stats.cookClipPct.toFixed(1)}% · Skin corridor locked`
}

stressEvSlider.addEventListener('input', updateStressRender)
stressPresets.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-ev]')
  if (!btn) return
  stressPresets.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b === btn)))
  stressEvSlider.value = String(Math.round(Number(btn.dataset.ev) * 100))
  stressCyan = Number(btn.dataset.cyan)
  updateStressRender()
})

const stressImg = new Image()
stressImg.decoding = 'async'
stressImg.onload = () => {
  stressStage.style.aspectRatio = String(stressImg.naturalWidth / stressImg.naturalHeight)
  stressSourceData = extractImageData(stressImg, 1120)
  updateStressRender()
}
stressImg.src = '/real-frames/10-0.webp'

/* ==========================================================================
   3. LIVE .COOK GRAPH + NODE TOGGLES + REAL-TIME BROADCAST SCOPES
   ========================================================================== */
const HOME_PLATES = [
  { src: '/real-frames/10-1.webp', thumb: '/real-frames/10-1-tex.webp', w: 1920, h: 1038, ar: 1.85, label: 'The Color Purple · Shoreline' },
  { src: '/real-frames/12-1.webp', thumb: '/real-frames/12-1-tex.webp', w: 1920, h: 807, ar: 2.379, label: 'Prey · Slate Ridge' },
  { src: '/real-frames/02-0.webp', thumb: '/real-frames/02-0-tex.webp', w: 1920, h: 817, ar: 2.35, label: 'The Killer · Corridor' },
]

const RECIPE_LABELS = [
  { idx: 0, short: 'Sodium Dusk', id: 'cook:sodium-dusk-2383-v1' },
  { idx: 1, short: 'Golden 400', id: 'cook:golden-daylight-400-v1' },
  { idx: 2, short: 'Silver Noir', id: 'cook:silver-noir-enr-v1' },
  { idx: 3, short: 'Editorial 00', id: 'cook:editorial-clean-portrait-v1' },
  { idx: 4, short: 'Neon Emerald', id: 'cook:neon-emerald-stylized-v1' },
]

const recipeTabsHost = document.querySelector('#home-recipe-tabs')
const plateSwitcherHost = document.querySelector('#home-plate-switcher')
const nodeTogglesHost = document.querySelector('#home-node-toggles')
const wipeStage = document.querySelector('#home-wipe-stage')
const wipeOrig = document.querySelector('#home-wipe-orig')
const wipeCanvas = document.querySelector('#home-wipe-canvas')
const wipeRange = document.querySelector('#home-wipe-range')
const wipeLabel = document.querySelector('#home-wipe-label')
const cookFilename = document.querySelector('#home-cook-filename')
const cookJson = document.querySelector('#home-cook-json')
const downloadCookBtn = document.querySelector('#home-download-cook')
const waveformCanvas = document.querySelector('#home-waveform')
const vectorscopeCanvas = document.querySelector('#home-vectorscope')

let activeRecipeIdx = 0
let cachedPlateData = null
const nodeState = { grade: true, contrast: true, warmth: true, grain: false }

wipeStage.style.setProperty('--split', `${wipeRange.value}%`)
wipeRange.addEventListener('input', () => wipeStage.style.setProperty('--split', `${wipeRange.value}%`))

function renderHomeWipe() {
  const spec = RECIPE_LABELS[activeRecipeIdx]
  const recipe = SANITIZED_RECIPES[activeRecipeIdx]
  wipeLabel.textContent = recipe.meta.name
  cookFilename.textContent = `${recipe.id.split('/').pop()}.cook`
  cookJson.textContent = formatRecipeSnippet(recipe)
  if (cachedPlateData) {
    renderGradeToCanvas(wipeCanvas, cachedPlateData, spec.id, {
      intensity: nodeState.grade ? 100 : 18,
      exposure: 0,
      temp: nodeState.warmth ? 0 : -14,
      contrast: nodeState.contrast ? 0 : -24,
      grain: nodeState.grain ? 42 : 0,
    })
    drawWaveformScope(waveformCanvas, wipeCanvas)
    drawVectorscope(vectorscopeCanvas, wipeCanvas)
  }
}

function loadHomePlate(idx) {
  const p = HOME_PLATES[idx]
  wipeStage.style.aspectRatio = String(p.ar)
  plateSwitcherHost.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)))
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    wipeOrig.src = p.src
    wipeOrig.width = p.w
    wipeOrig.height = p.h
    wipeOrig.alt = `${p.label} — source cinema still`
    cachedPlateData = extractImageData(img, 1100)
    renderHomeWipe()
  }
  img.src = p.src
}

recipeTabsHost.replaceChildren(
  ...RECIPE_LABELS.map((r, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'pill-tab'
    b.role = 'tab'
    b.setAttribute('aria-selected', String(i === 0))
    b.textContent = r.short
    b.addEventListener('click', () => {
      activeRecipeIdx = i
      recipeTabsHost.querySelectorAll('button').forEach((btn, j) => btn.setAttribute('aria-selected', String(j === i)))
      renderHomeWipe()
    })
    return b
  }),
)

plateSwitcherHost.replaceChildren(
  ...HOME_PLATES.map((p, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('aria-label', p.label)
    b.setAttribute('aria-pressed', String(i === 0))
    b.title = p.label
    b.innerHTML = `<img src="${p.thumb}" alt="" width="${p.w}" height="${p.h}" />`
    b.addEventListener('click', () => loadHomePlate(i))
    return b
  }),
)

nodeTogglesHost.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-node]')
  if (!btn) return
  const key = btn.dataset.node
  nodeState[key] = !nodeState[key]
  btn.setAttribute('aria-pressed', String(nodeState[key]))
  renderHomeWipe()
})

downloadCookBtn.addEventListener('click', () => downloadCookRecipe(SANITIZED_RECIPES[activeRecipeIdx]))
loadHomePlate(0)

/* ==========================================================================
   4. VISUAL CHEF-1 INSPECTION PLATE WITH LIVE PIN CRITIQUE & PATCH TOGGLE
   ========================================================================== */
const auditBox = document.querySelector('#home-audit-box')
const auditCanvas = document.querySelector('#home-audit-canvas')
const patchBtn = document.querySelector('#home-apply-patch-btn')
const patchStatus = document.querySelector('#home-patch-status')
const haKicker = document.querySelector('#ha-kicker')
const haName = document.querySelector('#ha-name')
const haBar = document.querySelector('#ha-bar')
const haNum = document.querySelector('#ha-num')
const haEvidence = document.querySelector('#ha-evidence')
const haGrounding = document.querySelector('#ha-grounding')
const haPatch = document.querySelector('#ha-patch')

let auditPlateData = null
let patchApplied = false
let activePinAxis = 0

function renderAuditCanvas() {
  if (!auditPlateData) return
  // Before patch: slightly harsh cool/cyan uncalibrated LUT; After patch: balanced Editorial .cook
  renderGradeToCanvas(
    auditCanvas,
    auditPlateData,
    patchApplied ? 'cook:editorial-clean-portrait-v1' : 'style:berlin-cobalt',
    patchApplied
      ? { intensity: 88, exposure: 4, temp: 6, contrast: -4, grain: 0 }
      : { intensity: 72, exposure: -8, temp: -22, contrast: 20, grain: 0 },
  )
}

function selectAuditPin(axisIdx) {
  activePinAxis = axisIdx
  const ax = CHEF_AUDIT_AXES[axisIdx]
  if (!ax) return
  auditBox.querySelectorAll('.audit-pin').forEach((p) => {
    p.classList.toggle('is-active', Number(p.dataset.pin) === axisIdx)
  })
  const stLabel = patchApplied ? 'PATCHED · PASS' : ax.status.toUpperCase()
  haKicker.textContent = `AXIS ${ax.num} · ${stLabel}`
  haName.textContent = ax.name
  const sev = patchApplied ? Math.min(ax.severity, 0.09) : ax.severity
  haBar.style.width = `${Math.round(sev * 100)}%`
  haBar.style.background =
    patchApplied || ax.status === 'ok'
      ? 'var(--status-ok)'
      : ax.status === 'defect'
        ? 'var(--status-defect)'
        : 'var(--status-warn)'
  haNum.textContent = sev.toFixed(2)
  haEvidence.textContent = patchApplied
    ? `Chef-1 patch applied: ${ax.name.toLowerCase()} restored inside optical corridor.`
    : ax.evidence
  haGrounding.textContent = ax.grounding
  try {
    haPatch.textContent = JSON.stringify(JSON.parse(ax.patch), null, 2)
  } catch {
    haPatch.textContent = ax.patch
  }
}

auditBox.addEventListener('click', (e) => {
  const pin = e.target.closest('.audit-pin')
  if (!pin) return
  selectAuditPin(Number(pin.dataset.pin))
})

patchBtn.addEventListener('click', () => {
  patchApplied = !patchApplied
  patchBtn.setAttribute('aria-pressed', String(patchApplied))
  patchBtn.innerHTML = patchApplied
    ? '<i data-lucide="check" aria-hidden="true"></i> Patch Applied · Toggle Before'
    : '<i data-lucide="sparkles" aria-hidden="true"></i> Apply Chef-1 Patch'
  patchStatus.textContent = patchApplied
    ? 'Chef-1 patch active — skin corridor & highlight knee restored'
    : 'Viewing unpatched grade'
  renderAuditCanvas()
  selectAuditPin(activePinAxis)
  refreshIcons()
})

const auditImg = new Image()
auditImg.decoding = 'async'
auditImg.onload = () => {
  auditBox.style.aspectRatio = String(auditImg.naturalWidth / auditImg.naturalHeight)
  auditPlateData = extractImageData(auditImg, 1080)
  renderAuditCanvas()
}
auditImg.src = '/real-frames/01-0.webp'
selectAuditPin(0)

/* ==========================================================================
   5. MUSEUM-MATTED SELECTED CINEMA STILLS
   ========================================================================== */
const SELECTED_CODES = ['01', '03', '05', '02', '07', '10']
const selectedGrid = document.querySelector('#home-selected-grid')

selectedGrid.replaceChildren(
  ...SELECTED_CODES.map((code, idx) => {
    const w = FILM_WORLDS.find((item) => item.code === code)
    const f = w.frames[0]
    const article = document.createElement('article')
    article.className = `plate-card${idx === 0 || idx === SELECTED_CODES.length - 1 ? ' is-wide' : ''}`
    article.innerHTML = `
      <button type="button" class="plate-trigger" aria-label="Inspect ${w.title}">
        <div class="plate-img-frame" style="aspect-ratio: ${f.ar}">
          <img
            src="${f.hi}"
            alt="${f.alt}"
            width="${f.w}"
            height="${f.h}"
            loading="lazy"
            decoding="async"
          />
        </div>
        <span class="plate-hover-cue">Inspect 3 Stills</span>
      </button>
      <div class="plate-caption">
        <span class="plate-num">${w.indexNum}</span>
        <div class="plate-meta-mid">
          <strong>${w.title}</strong>
          <span>${w.gradeName} · ${w.dp} (${w.year})</span>
        </div>
        <div class="dna-ribbon" aria-hidden="true">
          ${w.palette.map((hex) => `<span style="background:${hex}"></span>`).join('')}
        </div>
      </div>
      <p class="plate-note">${w.mood}</p>
    `
    article.querySelector('button').addEventListener('click', () => inspector.open(w, 0))
    return article
  }),
)

if (!prefersReduced) {
  gsap.set('#home-selected-grid .plate-card', { opacity: 0, y: 26 })
  ScrollTrigger.batch('#home-selected-grid .plate-card', {
    start: 'top 88%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, {
        opacity: 1,
        y: 0,
        duration: 0.8,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform',
      }),
  })
}

refreshIcons()
ScrollTrigger.refresh()
