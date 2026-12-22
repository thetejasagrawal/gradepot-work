import '@fontsource/ibm-plex-mono/latin-300.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/core.css'

import { FILM_WORLDS, DESK_STYLES } from '../grades'
import { mountChrome, createPlateInspector, refreshIcons } from '../shared/shell'
import { initSmoothScroll } from '../shared/scroll'
import { extractImageData, renderGradeToCanvas } from '../color-engine'

mountChrome('platform')
initSmoothScroll({
  chapters: [
    { id: 'platform-top', label: 'Archive' },
    { id: 'contact-sheet', label: 'Contact Sheet' },
    { id: 'archive', label: 'Worlds' },
  ],
})

/* ==========================================================================
   1. LIVE 12-TILE CONTACT SHEET
   ========================================================================== */
const SHEET_PLATES = [
  { src: '/real-frames/10-1.webp', thumb: '/real-frames/10-1-tex.webp', w: 1920, h: 1038, label: 'The Color Purple · Shoreline' },
  { src: '/real-frames/02-1.webp', thumb: '/real-frames/02-1-tex.webp', w: 1920, h: 817, label: 'The Killer · Paris Rain' },
  { src: '/real-frames/07-0.webp', thumb: '/real-frames/07-0-tex.webp', w: 1920, h: 1008, label: 'Fallen Leaves · Interior' },
]

const sheetSwitcher = document.querySelector('#sheet-plate-switcher')
const sheetGrid = document.querySelector('#live-contact-sheet')

const tileCanvases = []
sheetGrid.replaceChildren(
  ...DESK_STYLES.map((st, idx) => {
    const link = document.createElement('a')
    link.className = 'contact-tile'
    link.href = `/studio/?style=${encodeURIComponent(st.id)}`
    link.innerHTML = `
      <canvas aria-label="${st.label} contact tile"></canvas>
      <div class="ct-label">
        <span>${String(idx + 1).padStart(2, '0')} · ${st.label}</span>
        <span>${typeof st.flagshipIndex === 'number' ? '.cook' : 'Print'}</span>
      </div>
    `
    tileCanvases.push({ canvas: link.querySelector('canvas'), styleId: st.id })
    return link
  }),
)

function renderContactSheet(plateIdx) {
  const p = SHEET_PLATES[plateIdx]
  sheetSwitcher.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === plateIdx)))
  const img = new Image()
  img.decoding = 'async'
  img.onload = () => {
    const thumbData = extractImageData(img, 360)
    tileCanvases.forEach(({ canvas, styleId }) => {
      renderGradeToCanvas(canvas, thumbData, styleId, {
        intensity: 100,
        exposure: 0,
        temp: 0,
        contrast: 0,
        grain: 0,
      })
    })
  }
  img.src = p.src
}

sheetSwitcher.replaceChildren(
  ...SHEET_PLATES.map((p, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('aria-label', p.label)
    b.setAttribute('aria-pressed', String(i === 0))
    b.title = p.label
    b.innerHTML = `<img src="${p.thumb}" alt="" width="${p.w}" height="${p.h}" />`
    b.addEventListener('click', () => renderContactSheet(i))
    return b
  }),
)
renderContactSheet(0)

/* ==========================================================================
   2. SEARCHABLE 12-WORLD CINEMA ARCHIVE
   ========================================================================== */
const inspector = createPlateInspector()
const grid = document.querySelector('#platform-archive-grid')
const filterBar = document.querySelector('#archive-filter-bar')
const searchInput = document.querySelector('#archive-search')
const countNote = document.querySelector('#archive-count-note')

let activeFamily = 'all'
let searchTerm = ''

function renderArchive() {
  const q = searchTerm.trim().toLowerCase()
  const filtered = FILM_WORLDS.filter((w) => {
    const matchFamily = activeFamily === 'all' || w.family === activeFamily
    if (!matchFamily) return false
    if (!q) return true
    const hay = `${w.title} ${w.gradeName} ${w.dp} ${w.year} ${w.stock} ${w.mood} ${w.familyLabel}`.toLowerCase()
    return hay.includes(q)
  })

  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state">No worlds match “${searchTerm.replace(/</g, '&lt;')}”.</div>`
    countNote.textContent = '0 worlds shown.'
    return
  }

  grid.replaceChildren(
    ...filtered.map((w) => {
      const f = w.frames[0]
      const article = document.createElement('article')
      article.className = 'plate-card'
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

  countNote.textContent = `${filtered.length} of ${FILM_WORLDS.length} color worlds.`
}

filterBar.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-family]')
  if (!btn) return
  activeFamily = btn.dataset.family
  filterBar.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === btn))
  renderArchive()
})

searchInput.addEventListener('input', () => {
  searchTerm = searchInput.value
  renderArchive()
})

renderArchive()
refreshIcons()
