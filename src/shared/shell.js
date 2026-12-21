// Shared site chrome: proper persistent Navbar (just "GRADEPOT" + traced pot mark),
// mobile drawer, museum-grade multi-column editorial Footer, and 3-still Plate Dialog.

import {
  createIcons,
  ArrowDown,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  ChevronsLeftRight,
  Download,
  Menu,
  Search,
  Upload,
  X,
} from 'lucide'
import { getRecipeBySlugOrIndex, downloadCookRecipe } from '../color-engine'

export const POT_SVG = `<svg class="brand-mark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="currentColor" width="22" height="22" aria-hidden="true">
  <path class="gp-steam-right" d="M 59.13 7.03 c -3.08 0.75 -4.31 3.92 -2.62 6.75 1.67 2.80 0.90 5.40 -2.71 9.08 -3.86 3.92 -5.18 7.55 -4.47 12.23 0.05 0.32 0.13 0.87 0.18 1.22 0.12 0.81 0.29 1.18 0.54 1.18 0.24 -0.00 0.29 -0.13 0.93 -2.35 1.20 -4.10 3.25 -6.33 8.25 -8.92 5.67 -2.95 8.33 -6.63 8.14 -11.29 -0.19 -4.82 -4.39 -8.83 -8.24 -7.90 Z"/>
  <path class="gp-steam-left" d="M 40.12 22.47 c -1.21 0.39 -2.40 1.70 -3.46 3.79 -1.61 3.20 -0.65 7.45 2.35 10.34 2.71 2.61 4.24 3.80 4.37 3.39 0.08 -0.25 -0.48 -2.04 -1.08 -3.48 -1.57 -3.73 -1.34 -5.82 0.90 -8.27 2.76 -3.02 0.65 -6.98 -3.08 -5.77 Z"/>
  <path class="gp-lid" d="M 49.12 41.98 c -3.08 0.79 -4.43 2.86 -3.53 5.41 0.29 0.81 0.06 1.00 -1.39 1.21 -0.57 0.08 -1.55 0.24 -2.18 0.36 -0.62 0.12 -1.30 0.24 -1.51 0.28 -0.21 0.03 -0.53 0.10 -0.71 0.15 -0.18 0.05 -0.60 0.15 -0.92 0.23 -4.71 1.13 -8.66 3.31 -11.77 6.53 -1.12 1.14 -0.92 1.66 0.63 1.66 0.26 -0.00 1.34 0.05 2.40 0.13 6.56 0.43 10.66 0.53 15.92 0.38 4.66 -0.13 7.27 -0.23 7.73 -0.29 1.08 -0.14 5.49 -0.23 11.81 -0.23 7.75 -0.00 7.57 0.02 7.89 -0.51 0.51 -0.84 -4.31 -4.61 -7.81 -6.09 -1.13 -0.49 -2.72 -1.07 -3.57 -1.31 -0.63 -0.18 -2.30 -0.55 -3.49 -0.76 -0.37 -0.08 -0.95 -0.18 -1.29 -0.26 -0.34 -0.07 -0.74 -0.13 -0.89 -0.13 -1.51 -0.00 -2.35 -0.50 -2.11 -1.24 0.76 -2.34 -0.40 -4.46 -2.93 -5.37 -0.34 -0.12 -1.96 -0.22 -2.27 -0.14 Z"/>
  <path class="gp-pot" d="M 59.66 60.26 c -4.49 0.13 -11.18 0.40 -14.53 0.59 -1.98 0.11 -9.25 0.05 -11.27 -0.09 -5.89 -0.41 -7.31 -0.25 -8.08 0.93 -0.42 0.65 -1.07 0.73 -2.48 0.32 -3.05 -0.88 -3.62 -0.93 -4.91 -0.38 -1.82 0.77 -2.12 3.83 -0.51 5.37 1.03 0.98 3.20 1.66 5.35 1.66 2.02 -0.00 2.39 0.66 2.40 4.31 0.01 2.02 0.12 4.14 0.32 6.39 0.16 1.76 0.23 2.24 0.56 4.01 0.66 3.49 3.42 6.72 6.87 8.02 2.72 1.03 4.82 1.29 13.42 1.66 1.67 0.08 2.30 0.08 2.86 -0.01 0.86 -0.13 2.87 -0.21 7.56 -0.34 9.66 -0.25 13.59 -2.16 15.63 -7.60 0.62 -1.65 0.80 -2.53 1.01 -4.97 0.29 -3.38 0.33 -3.85 0.42 -6.64 0.15 -4.55 0.39 -4.92 3.33 -4.92 3.94 -0.00 6.47 -2.84 5.08 -5.69 -0.82 -1.65 -2.49 -1.98 -5.38 -1.08 -1.95 0.61 -2.67 0.59 -3.21 -0.13 -0.74 -0.97 -1.47 -1.15 -5.32 -1.27 -1.39 -0.04 -3.08 -0.09 -3.78 -0.12 -2.87 -0.09 -3.37 -0.09 -5.34 -0.03 Z"/>
</svg>`

const NAV_ROUTES = [
  { key: 'home', href: '/', label: 'Overview' },
  { key: 'cook', href: '/cook/', label: '.cook' },
  { key: 'models', href: '/models/', label: 'Models' },
  { key: 'research', href: '/research/', label: 'Research' },
  { key: 'platform', href: '/platform/', label: 'Archive' },
]

export function refreshIcons() {
  createIcons({
    icons: {
      ArrowDown,
      ArrowDownRight,
      ArrowLeft,
      ArrowRight,
      ArrowUp,
      ArrowUpRight,
      ChevronsLeftRight,
      Download,
      Menu,
      Search,
      Upload,
      X,
    },
  })
}

export function announce(msg) {
  let el = document.querySelector('#live-status')
  if (!el) {
    el = document.createElement('div')
    el.id = 'live-status'
    el.className = 'sr-only'
    el.setAttribute('role', 'status')
    el.setAttribute('aria-live', 'polite')
    document.body.append(el)
  }
  el.textContent = msg
}

export async function copyHex(hex, statusEl) {
  const upper = hex.toUpperCase()
  try {
    await navigator.clipboard.writeText(upper)
    if (statusEl) statusEl.textContent = `Copied ${upper}`
    announce(`${upper} copied`)
  } catch {
    if (statusEl) statusEl.textContent = upper
  }
}

export function mountChrome(activeKey, { transparentTop = false } = {}) {
  const headerHost = document.querySelector('#site-header-mount')
  const footerHost = document.querySelector('#site-footer-mount')

  if (headerHost) {
    const linksHtml = NAV_ROUTES.map(
      (r) =>
        `<a href="${r.href}" class="${r.key === activeKey ? 'is-current' : ''}"${
          r.key === activeKey ? ' aria-current="page"' : ''
        }>${r.label}</a>`,
    ).join('')

    const mobileLinksHtml = [
      ...NAV_ROUTES,
      { key: 'studio', href: '/studio/', label: 'Studio' },
    ]
      .map(
        (r) =>
          `<a href="${r.href}" class="${r.key === activeKey ? 'is-current' : ''}">${r.label}</a>`,
      )
      .join('')

    headerHost.innerHTML = `
      <header class="site-header${transparentTop ? ' is-hero-overlay' : ' is-solid'}" id="site-header">
        <div class="header-inner">
          <a class="brand" href="/" aria-label="Gradepot home">
            ${POT_SVG}
            <span class="brand-name">GRADEPOT</span>
          </a>

          <nav class="site-nav" aria-label="Primary navigation">
            ${linksHtml}
          </nav>

          <div class="header-right">
            <a class="nav-studio-btn${activeKey === 'studio' ? ' is-current' : ''}" href="/studio/">
              Studio <i data-lucide="arrow-up-right" aria-hidden="true"></i>
            </a>
            <button
              type="button"
              class="mobile-menu-btn"
              id="mobile-menu-btn"
              aria-expanded="false"
              aria-controls="mobile-nav-drawer"
            >
              Menu
            </button>
          </div>
        </div>
      </header>
      <div class="mobile-drawer" id="mobile-nav-drawer" hidden>
        <nav aria-label="Mobile navigation">
          ${mobileLinksHtml}
        </nav>
      </div>
    `

    const menuBtn = headerHost.querySelector('#mobile-menu-btn')
    const drawer = headerHost.querySelector('#mobile-nav-drawer')
    menuBtn?.addEventListener('click', () => {
      const open = drawer.hidden
      drawer.hidden = !open
      menuBtn.setAttribute('aria-expanded', String(open))
      menuBtn.textContent = open ? 'Close' : 'Menu'
    })

    if (transparentTop) {
      const header = headerHost.querySelector('#site-header')
      const onScroll = () => {
        const solid = window.scrollY > window.innerHeight * 0.65
        header.classList.toggle('is-solid', solid)
        header.classList.toggle('is-hero-overlay', !solid)
      }
      window.addEventListener('scroll', onScroll, { passive: true })
      onScroll()
    }
  }

  if (footerHost) {
    footerHost.innerHTML = `
      <footer class="site-footer">
        <div class="container">
          <div class="footer-grid">
            <div class="footer-col-brand">
              <a class="footer-brand-link" href="/">
                ${POT_SVG}
                <span>GRADEPOT</span>
              </a>
              <p class="footer-statement">
                An open approach to computational color intent: replacing static
                <code>.cube</code> lookup tables with scene-referred adaptive
                <code>.cook</code> programs, fused local GPU kernels, and inspectable
                color models.
              </p>
              <div class="footer-spec-chips">
                <span>.cook v0.1.1</span>
                <span>ACES2065-1 / OKLCH</span>
                <span>WebGPU · Metal</span>
              </div>
            </div>

            <div class="footer-col">
              <h3>Specification</h3>
              <ul>
                <li><a href="/cook/">Adaptive .cook Format</a></li>
                <li><a href="/cook/#nodes">14-Node Operator Catalog</a></li>
                <li><a href="/cook/#upgrader">.cube → .cook Upgrader</a></li>
                <li><a href="/cook/#exporters">Host Exporters (.dctl/.xmp/.clf)</a></li>
              </ul>
            </div>

            <div class="footer-col">
              <h3>Intelligence</h3>
              <ul>
                <li><a href="/models/">Dual-System Overview</a></li>
                <li><a href="/models/#chef">Chef-1 (0.8B / 2B / 4B)</a></li>
                <li><a href="/models/#audit">10-Axis Chef Audit</a></li>
                <li><a href="/models/#uniconvert">UniConvert Normalization</a></li>
              </ul>
            </div>

            <div class="footer-col">
              <h3>Research &amp; Platform</h3>
              <ul>
                <li><a href="/research/">Phase 0 Gates (G0.1–G0.6)</a></li>
                <li><a href="/research/#kernels">4K Silicon Benchmarks</a></li>
                <li><a href="/platform/">Cinema Archive &amp; 100K Hub</a></li>
                <li><a href="/studio/">Local Evaluation Studio</a></li>
              </ul>
            </div>
          </div>

          <div class="footer-bottom">
            <div class="footer-bottom-left">
              <span class="status-dot" aria-hidden="true"></span>
              <span>Internal Research Preview · Search Indexing Disabled</span>
            </div>
            <div class="footer-bottom-right">
              <span>Zero cloud uploads · Local silicon execution</span>
              <a href="#top" class="back-top" id="footer-top-link">
                Top <i data-lucide="arrow-up" aria-hidden="true"></i>
              </a>
            </div>
          </div>
        </div>
      </footer>
    `
  }

  refreshIcons()
}

/* Shared 3-Still Cinema Plate Inspector Dialog */
export function createPlateInspector() {
  let dlg = document.querySelector('#plate-dialog')
  if (!dlg) {
    dlg = document.createElement('dialog')
    dlg.id = 'plate-dialog'
    dlg.className = 'plate-dialog'
    dlg.setAttribute('closedby', 'any')
    dlg.setAttribute('aria-labelledby', 'dialog-title')
    dlg.innerHTML = `
      <div class="dialog-inner">
        <div class="dialog-head">
          <div class="dialog-title-wrap">
            <span class="mono-index" id="dialog-code">001</span>
            <div>
              <h2 id="dialog-title"></h2>
              <span class="dialog-subtitle" id="dialog-sub"></span>
            </div>
          </div>
          <form method="dialog">
            <button type="submit" class="ctrl-btn" aria-label="Close plate inspector">
              <i data-lucide="x" aria-hidden="true"></i>
            </button>
          </form>
        </div>
        <div class="dialog-frame" id="dialog-frame-box">
          <img id="dialog-img" alt="" />
        </div>
        <div class="dialog-stills-strip" id="dialog-stills-strip" role="group" aria-label="Scene stills from this film"></div>
        <div class="dialog-body">
          <p class="dialog-mood" id="dialog-mood"></p>
          <dl class="dialog-specs">
            <div><dt>Camera / Stock</dt><dd id="dialog-stock"></dd></div>
            <div><dt>Pipeline</dt><dd id="dialog-pipeline"></dd></div>
            <div><dt>Color Temp</dt><dd id="dialog-temp"></dd></div>
            <div><dt>Guardrail</dt><dd id="dialog-skin"></dd></div>
          </dl>
          <div class="dialog-palette-row">
            <span class="rack-label">Color DNA (click swatch to copy)</span>
            <div class="desk-swatches" id="dialog-swatches"></div>
          </div>
          <div class="dialog-actions">
            <a class="btn-solid" id="dialog-open-studio" href="/studio/">
              Evaluate in Studio <i data-lucide="arrow-up-right" aria-hidden="true"></i>
            </a>
            <button type="button" class="btn-outline" id="dialog-download-cook">
              Download .cook <i data-lucide="download" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      </div>
    `
    document.body.append(dlg)
    refreshIcons()
  }

  let currentWorld = null
  let currentFrameIdx = 0

  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close()
  })

  dlg.querySelector('#dialog-download-cook').addEventListener('click', () => {
    if (!currentWorld?.flagshipId) return
    downloadCookRecipe(getRecipeBySlugOrIndex(currentWorld.flagshipId))
  })

  function selectStill(idx) {
    currentFrameIdx = idx
    const f = currentWorld.frames[idx]
    const img = dlg.querySelector('#dialog-img')
    const box = dlg.querySelector('#dialog-frame-box')
    box.style.aspectRatio = String(f.ar)
    img.src = f.hi
    img.width = f.w
    img.height = f.h
    img.alt = f.alt
    dlg.querySelectorAll('#dialog-stills-strip button').forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === idx))
    })
    const studioLink = dlg.querySelector('#dialog-open-studio')
    const qs = new URLSearchParams({
      world: currentWorld.code,
      still: String(idx),
    })
    studioLink.href = `/studio/?${qs.toString()}`
  }

  function open(world, frameIdx = 0) {
    currentWorld = world
    dlg.querySelector('#dialog-code').textContent = world.indexNum
    dlg.querySelector('#dialog-title').textContent = world.title
    dlg.querySelector('#dialog-sub').textContent = `${world.gradeName} — ${world.dp}, ${world.year}`
    dlg.querySelector('#dialog-mood').textContent = world.mood
    dlg.querySelector('#dialog-stock').textContent = world.stock
    dlg.querySelector('#dialog-pipeline').textContent = world.pipeline
    dlg.querySelector('#dialog-temp').textContent = world.temp
    dlg.querySelector('#dialog-skin').textContent = world.skinNote

    const strip = dlg.querySelector('#dialog-stills-strip')
    strip.replaceChildren(
      ...world.frames.map((f, i) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.style.aspectRatio = String(f.ar)
        b.setAttribute('aria-label', `Still ${i + 1} from ${world.title}`)
        b.setAttribute('aria-pressed', String(i === frameIdx))
        b.innerHTML = `<img src="${f.tex}" alt="" width="${f.w}" height="${f.h}" />`
        b.addEventListener('click', () => selectStill(i))
        return b
      }),
    )
    selectStill(frameIdx)

    const sw = dlg.querySelector('#dialog-swatches')
    sw.replaceChildren(
      ...world.palette.map((hex) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.style.backgroundColor = hex
        b.setAttribute('aria-label', `Copy ${hex.toUpperCase()}`)
        b.title = hex.toUpperCase()
        b.addEventListener('click', () => copyHex(hex))
        return b
      }),
    )

    dlg.querySelector('#dialog-download-cook').hidden = !world.flagshipId
    if (typeof dlg.showModal === 'function') dlg.showModal()
  }

  return { open, dialog: dlg }
}
