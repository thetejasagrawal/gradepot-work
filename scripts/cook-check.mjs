// Holds the bench on the .cook page (src/site/figures/cook/bench.js) against the engine itself: the same shot, the same
// recipe, graded in the browser and by engine/py. Needs the dev server and the pictures scripts/cook-kitchen.py left.
//   node scripts/cook-check.mjs <folder with <look>.png> [http://localhost:3021/]
// Grain is left out in the browser, so a look with grain differs by its grain.
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
const here = new URL('../..', import.meta.url).pathname
const { chromium } = createRequire(decodeURIComponent(here) + 'site/')('playwright')
const sharp = createRequire(decodeURIComponent(here) + '../05-engine/')('sharp')
const [folder, url = 'http://localhost:3021/'] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
const p = await b.newPage()
p.on('pageerror', (e) => console.log('ERR', e.message))
await p.goto(url + 'robots.txt')
for (const look of ['sodium', 'golden', 'silver', 'editorial', 'emerald']) {
  if (!existsSync(`${folder}/${look}.png`)) continue
  const { data, info } = await sharp(`${folder}/${look}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const mine = Buffer.from(await p.evaluate(async ([look, w, h]) => {
    const { createKitchen } = await import('/src/site/figures/cook/bench.js')
    const book = await (await fetch('/data/cook-kitchen.json', { cache: 'reload' })).json()
    const load = async (u) => createImageBitmap(await (await fetch(u, { cache: 'reload' })).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    const k = await createKitchen(document.createElement('canvas'))
    const row = book[look]
    await k.open(row, await load(`/data/cook-plate-${look}.webp`), row.mask && await load(`/data/cook-mask-${look}.webp`), row.nodes.map((n) => n.opacity))
    k.box({ wide: 100, tall: 100, x: 0, y: 0, w: 100, h: 56, round: 0 })
    const px = k.read(w, h)
    let s = ''
    for (let i = 0; i < px.length; i += 32768) s += String.fromCharCode(...px.subarray(i, i + 32768))
    return btoa(s)
  }, [look, info.width, info.height]), 'base64')
  let sum = 0, off = [0, 0, 0]
  const many = new Array(256).fill(0)
  for (let i = 0; i < info.width * info.height; i++) for (let c = 0; c < 3; c++) { const d = mine[i * 4 + c] - data[i * 3 + c]; sum += Math.abs(d); off[c] += d; many[Math.abs(d)]++ }
  const n = info.width * info.height
  let seen = 0
  const within = many.findIndex((v) => (seen += v) >= n * 3 * 0.95)
  console.log(look.padEnd(10), 'mean difference', (sum / n / 3).toFixed(2), 'of 255, 95% within', within, ' lean', off.map((v) => (v / n).toFixed(2)).join(' '))
  await sharp(mine, { raw: { width: info.width, height: info.height, channels: 4 } }).removeAlpha().jpeg({ quality: 90 }).toFile(`${folder}/${look}-page.jpg`)
}
await b.close()
