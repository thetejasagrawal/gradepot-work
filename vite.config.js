import { readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const here = (path) => resolve(import.meta.dirname, path)
const HIDDEN = { 'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet, noimageindex' }       // a private preview

const PAGES = ['', 'looks', 'paint', 'cook', 'models', 'science', 'research', 'about']
// Not linked from anywhere. They run on the dev server, and are only built by `npm run build:all`: the studio waits for
// a later version, and the old platform page shows stills of films that are not ours to publish
const LATER = ['studio', 'platform']
// What only those two ask for
const THEIRS = ['real-frames', ...['autumn', 'city', 'forest', 'house', 'neon', 'sea', 'works'].map((name) => `landing/${name}.webp`)]

// The head, the bar and the footer are the same on every page: <!--head-->, <!--bar-->, <!--foot-->
const parts = {
  name: 'gradepot-parts',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/^ *<!--(head|bar|foot)-->\n/gm, (_, part) => readFileSync(here(`src/site/parts/${part}.html`), 'utf8')),
  },
}

// Shaders travel without their comments and indents
const shaders = {
  name: 'gradepot-shaders',
  apply: 'build',
  enforce: 'pre',
  load(id) {
    if (!/\.(frag|glsl)\?raw$/.test(id)) return null
    const lines = readFileSync(id.replace('?raw', ''), 'utf8').split('\n').map((l) => l.replace(/\/\/.*$/, '').trim())
    return `export default ${JSON.stringify(lines.filter(Boolean).join('\n') + '\n')}`
  },
}

// Everything in public/ is copied; this takes back out what no page that ships asks for
const light = {
  name: 'gradepot-light',
  apply: 'build',
  writeBundle: ({ dir }) => { for (const path of THEIRS) rmSync(resolve(dir, path), { recursive: true, force: true }) },
}

export default defineConfig(({ command, mode }) => {
  const all = command === 'serve' || mode === 'all'
  return {
    plugins: [parts, shaders, !all && light],
    define: { __ALL__: JSON.stringify(all) },
    server: { port: 3021, strictPort: true, headers: HIDDEN },
    preview: { port: 3021, headers: HIDDEN },
    build: {
      target: 'esnext',
      outDir: 'dist',
      assetsInlineLimit: 4096,
      rollupOptions: {
        input: Object.fromEntries([...PAGES, ...(all ? LATER : [])].map((page) => [page || 'main', here(`${page}/index.html`)])),
        output: { manualChunks: { lenis: ['lenis'], ...(all && { gsap: ['gsap'] }) } },
      },
    },
  }
})
