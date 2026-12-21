import '@fontsource/ibm-plex-mono/latin-300.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/core.css'

import { FILM_WORLDS } from '../grades'
import { mountChrome, createPlateInspector, refreshIcons } from '../shared/shell'
import { initSmoothScroll } from '../shared/scroll'

mountChrome('platform')
initSmoothScroll({
  chapters: [
    { id: 'platform-top', label: 'Overview' },
    { id: 'hub', label: '100K Hub' },
    { id: 'archive', label: '12 Worlds' },
  ],
})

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
    grid.innerHTML = `<div class="empty-state">No color worlds match “${searchTerm.replace(/</g, '&lt;')}”. Clear search or switch color family.</div>`
    countNote.textContent = 'Showing 0 of 12 cinema color worlds.'
    return
  }

  grid.replaceChildren(
    ...filtered.map((w) => {
      const f = w.frames[0]
      const article = document.createElement('article')
      article.className = 'plate-card'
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
          <span class="plate-hover-cue">Inspect 3 Stills · ${w.frames[0].w}×${w.frames[0].h}</span>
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

  countNote.textContent = `Showing ${filtered.length} of ${FILM_WORLDS.length} curated cinema color worlds (${filtered.length * 3} verified HD stills).`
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
