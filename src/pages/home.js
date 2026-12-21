import '@fontsource/ibm-plex-mono/latin-300.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/core.css'
import '../styles/home.css'

import { FILM_WORLDS } from '../grades'
import { LUT_FAILURE_MODES, ADAPTIVE_STAGES } from '../shared/data'
import { mountChrome, createPlateInspector, refreshIcons, announce } from '../shared/shell'
import { initSmoothScroll, prefersReduced } from '../shared/scroll'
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
    { id: 'premise', label: 'Premise' },
    { id: 'pipeline', label: '.cook' },
    { id: 'live-cook', label: 'Live' },
    { id: 'architecture', label: 'Systems' },
    { id: 'selected-stills', label: 'Stills' },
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
const toggle3dBtn = document.querySelector('#toggle-3d-btn')

let indexOpen = false
let heroReady = false
let hoveringSpaceWorld = false

// Build staggered trailing cursor characters ("EXPLORE LOOK")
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
  onSelectWorld: (world) => {
    inspector.open(world, 0)
  },
  onIntroComplete: () => {
    heroReady = true
    syncCenterpieceVisibility()
  },
})

// Intro fly-in typography sync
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
    .fromTo(
      introLines,
      { opacity: 0, scale: 0.92 },
      { opacity: 1, scale: 1, duration: 0.9, ease: 'power2.out' },
      0.2,
    )
    .to(
      introLines,
      { opacity: 0, scale: 1.12, duration: 0.8, ease: 'power2.in' },
      2.05,
    )
}

// Build Index View 001..012 list with WebGL uWarpProgress hover shader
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
  announce(open ? 'Opened Index View' : 'Returned to 3D Space View')
}

openIndexBtn.addEventListener('click', () => setIndexMode(true))
closeIndexBtn.addEventListener('click', () => setIndexMode(false))
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && indexOpen) setIndexMode(false)
})

let is3dPaused = false
toggle3dBtn.addEventListener('click', () => {
  is3dPaused = !is3dPaused
  toggle3dBtn.setAttribute('aria-pressed', String(is3dPaused))
  toggle3dBtn.textContent = is3dPaused ? 'Resume 3D' : 'Pause 3D'
  if (is3dPaused) spaceGallery?.pause()
  else spaceGallery?.start()
})

// Pause WebGL loop cleanly when hero leaves viewport
const heroObs = new IntersectionObserver(
  ([entry]) => {
    if (!is3dPaused) spaceGallery?.setVisible(entry.isIntersecting)
  },
  { threshold: 0.01 },
)
heroObs.observe(heroSection)

// Scroll-linked 3D hero exit & gentle centerpiece lift into Chapter 1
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
   2. CHAPTER 01 — LUT FAILURE MODES TABLE
   ========================================================================== */
const failureBody = document.querySelector('#failure-modes-body')
failureBody.innerHTML = LUT_FAILURE_MODES.map(
  (row) => `
  <tr>
    <td class="td-mono-val">${row.idx}</td>
    <td class="td-strong">${row.defect}</td>
    <td>${row.cube}</td>
    <td style="color: var(--ink)">${row.cook}</td>
  </tr>
`,
).join('')

/* ==========================================================================
   3. CHAPTER 02 — PINNED SCROLL-DRIVEN ADAPTIVE .COOK PIPELINE WALKTHROUGH
   ========================================================================== */
const pipelineStepsHost = document.querySelector('#pipeline-steps')
const stageCodeTitle = document.querySelector('#stage-code-title')
const stageCodeMetric = document.querySelector('#stage-code-metric')
const stageCodeBody = document.querySelector('#stage-code-body')
const svgNodes = [...document.querySelectorAll('#pipeline-svg [data-stage-node]')]

pipelineStepsHost.replaceChildren(
  ...ADAPTIVE_STAGES.map((st, idx) => {
    const article = document.createElement('article')
    article.className = `pipeline-step${idx === 0 ? ' is-active' : ''}`
    article.tabIndex = 0
    article.innerHTML = `
      <div class="step-top">
        <span class="step-stage">${st.stage}</span>
        <span class="step-metric">${st.metric}</span>
      </div>
      <h3>${st.title}</h3>
      <p>${st.summary}</p>
    `
    article.addEventListener('click', () => activateStage(idx))
    article.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        activateStage(idx)
      }
    })
    return article
  }),
)

const stepEls = [...pipelineStepsHost.querySelectorAll('.pipeline-step')]

function activateStage(idx) {
  const st = ADAPTIVE_STAGES[idx]
  if (!st) return
  stepEls.forEach((el, i) => el.classList.toggle('is-active', i === idx))
  svgNodes.forEach((g, i) => {
    g.classList.toggle('is-active', i === idx)
    g.classList.toggle('is-past', i < idx)
  })
  stageCodeTitle.textContent = st.stage
  stageCodeMetric.textContent = st.metric
  stageCodeBody.textContent = st.snippet
}

activateStage(0)

stepEls.forEach((el, idx) => {
  ScrollTrigger.create({
    trigger: el,
    start: 'top 56%',
    end: 'bottom 44%',
    onEnter: () => activateStage(idx),
    onEnterBack: () => activateStage(idx),
  })
})

/* ==========================================================================
   4. CHAPTER 03 — LIVE .COOK EVALUATOR ON FULL-HD REAL CINEMA PLATES
   ========================================================================== */
const HOME_PLATES = [
  {
    src: '/real-frames/10-1.webp',
    thumb: '/real-frames/10-1-tex.webp',
    w: 1920,
    h: 1038,
    ar: 1.85,
    label: 'The Color Purple · Atlantic Shoreline',
  },
  {
    src: '/real-frames/12-1.webp',
    thumb: '/real-frames/12-1-tex.webp',
    w: 1920,
    h: 807,
    ar: 2.379,
    label: 'Prey · Slate Ridge',
  },
  {
    src: '/real-frames/02-0.webp',
    thumb: '/real-frames/02-0-tex.webp',
    w: 1920,
    h: 817,
    ar: 2.35,
    label: 'The Killer · Concrete Corridor',
  },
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
const wipeStage = document.querySelector('#home-wipe-stage')
const wipeOrig = document.querySelector('#home-wipe-orig')
const wipeCanvas = document.querySelector('#home-wipe-canvas')
const wipeRange = document.querySelector('#home-wipe-range')
const wipeLabel = document.querySelector('#home-wipe-label')
const wipeDesc = document.querySelector('#home-wipe-desc')
const cookFilename = document.querySelector('#home-cook-filename')
const cookJson = document.querySelector('#home-cook-json')
const downloadCookBtn = document.querySelector('#home-download-cook')

let activeRecipeIdx = 0
let activePlateIdx = 0
let cachedPlateData = null

function updateWipeSplit(val) {
  wipeStage.style.setProperty('--split', `${val}%`)
}
updateWipeSplit(wipeRange.value)
wipeRange.addEventListener('input', () => updateWipeSplit(wipeRange.value))

function renderHomeWipe() {
  const spec = RECIPE_LABELS[activeRecipeIdx]
  const recipe = SANITIZED_RECIPES[activeRecipeIdx]
  wipeLabel.textContent = recipe.meta.name
  wipeDesc.textContent = recipe.meta.description || `${recipe.meta.name} — ${recipe.graph.nodes.length} nodes in ACEScct.`
  const slug = recipe.id.split('/').pop()
  cookFilename.textContent = `${slug}.cook`
  cookJson.textContent = formatRecipeSnippet(recipe)
  if (cachedPlateData) {
    renderGradeToCanvas(wipeCanvas, cachedPlateData, spec.id, {
      intensity: 100,
      exposure: 0,
      temp: 0,
      contrast: 0,
      grain: 0,
    })
  }
}

function loadHomePlate(idx) {
  activePlateIdx = idx
  const p = HOME_PLATES[idx]
  wipeStage.style.aspectRatio = String(p.ar)
  plateSwitcherHost.querySelectorAll('button').forEach((b, i) => {
    b.setAttribute('aria-pressed', String(i === idx))
  })
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    wipeOrig.src = p.src
    wipeOrig.width = p.w
    wipeOrig.height = p.h
    wipeOrig.alt = `${p.label} — source cinema plate`
    cachedPlateData = extractImageData(img, 1200)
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
      recipeTabsHost.querySelectorAll('button').forEach((btn, j) => {
        btn.setAttribute('aria-selected', String(j === i))
      })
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

downloadCookBtn.addEventListener('click', () => {
  downloadCookRecipe(SANITIZED_RECIPES[activeRecipeIdx])
})

loadHomePlate(0)

/* ==========================================================================
   5. CHAPTER 05 — MUSEUM-FRAMED SELECTED CINEMA PLATES (EXACT ASPECT RATIOS)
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
      <button type="button" class="plate-trigger" aria-label="Inspect ${w.title} color world">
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
