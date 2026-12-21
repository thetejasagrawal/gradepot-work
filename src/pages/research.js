import '@fontsource/ibm-plex-mono/latin-300.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-400-italic.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '../styles/core.css'

import { GPU_KERNEL_BENCHMARKS, PHASE0_GATES } from '../shared/data'
import { mountChrome, refreshIcons } from '../shared/shell'
import { initSmoothScroll } from '../shared/scroll'

mountChrome('research')
initSmoothScroll({
  chapters: [
    { id: 'research-top', label: 'Overview' },
    { id: 'kernels', label: '4K Kernels' },
    { id: 'gates', label: 'Gates G0.1–G0.6' },
    { id: 'blind', label: 'Blind Study' },
    { id: 'hygiene', label: 'Hygiene' },
  ],
})

/* 1. 4K GPU Kernel Roofline Horizontal Bars */
const benchHost = document.querySelector('#gpu-bench-bars')
const maxMs = Math.max(...GPU_KERNEL_BENCHMARKS.map((b) => b.ms))

benchHost.innerHTML = GPU_KERNEL_BENCHMARKS.map((b) => {
  const pct = Math.max(4, (b.ms / maxMs) * 100)
  return `
    <div class="bench-row">
      <div class="bench-head">
        <strong>${b.label}</strong>
        <span>${b.ms.toFixed(2)} ms · ${b.fps}</span>
      </div>
      <div class="bench-track" aria-hidden="true">
        <div class="bench-fill${b.highlight ? ' is-fast' : ''}" style="width: ${pct.toFixed(1)}%"></div>
      </div>
      <span class="bench-sub">${b.detail}</span>
    </div>
  `
}).join('')

/* 2. Complete Phase 0 Gate Ledger (G0.1 - G0.6) */
const gateHost = document.querySelector('#phase0-gate-list')
gateHost.innerHTML = PHASE0_GATES.map(
  (g) => `
  <article class="gate-row">
    <span class="gate-id">${g.gate}</span>
    <div>
      <h3>${g.name}</h3>
      <span class="gate-headline">${g.headline}</span>
    </div>
    <p>${g.details}</p>
    <span class="gate-pass">${g.status}</span>
  </article>
`,
).join('')

refreshIcons()
