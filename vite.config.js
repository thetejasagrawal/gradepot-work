import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const NOINDEX_HEADER = 'noindex, nofollow, noarchive, nosnippet, noimageindex'

export default defineConfig({
  server: {
    port: 3021,
    strictPort: true,
    headers: {
      'X-Robots-Tag': NOINDEX_HEADER,
    },
  },
  preview: {
    port: 3021,
    headers: {
      'X-Robots-Tag': NOINDEX_HEADER,
    },
  },
  build: {
    target: 'esnext',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        cook: resolve(__dirname, 'cook/index.html'),
        models: resolve(__dirname, 'models/index.html'),
        research: resolve(__dirname, 'research/index.html'),
        platform: resolve(__dirname, 'platform/index.html'),
        studio: resolve(__dirname, 'studio/index.html'),
      },
      output: {
        manualChunks: {
          three: ['three'],
          gsap: ['gsap', 'lenis'],
        },
      },
    },
  },
})
