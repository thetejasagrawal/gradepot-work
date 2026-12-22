// The pages: an address, and the module that says what the light does there (its words are in <page>/index.html)
export const PAGES = {
  '/': () => import('./pages/home'),
  '/looks/': () => import('./pages/looks'),
  '/paint/': () => import('./pages/paint'),
  '/cook/': () => import('./pages/cook'),
  '/models/': () => import('./pages/models'),
  '/science/': () => import('./pages/science'),
  '/research/': () => import('./pages/research'),
  '/about/': () => import('./pages/about'),
  ...(__ALL__ && { '/studio/': () => import('./pages/studio') }),      // not part of this version: see vite.config.js
}
