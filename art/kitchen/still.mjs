// The finished still of the table (public/kitchen/table.webp), photographed from the page's own shader so that both
// tables are the same: node still.mjs <page address> <out.png> [opening|0|1|2|3]      then save it as WebP
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../../../site/', import.meta.url))('playwright')
const [url, out, dish = 'opening'] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })
p.on('pageerror', (e) => console.log('ERR', e.message))
await p.goto(url)
await p.waitForFunction(() => window.__kitchen, null, { timeout: 30000 })
await p.addStyleTag({ content: '.chef-words, .bar, header, #chef-bowls, #where { display: none !important }' })
await p.waitForTimeout(3500)
if (dish !== 'opening') await p.evaluate((n) => { const e = document.getElementById('top'); window.__lenis.scrollTo((0.16 + 0.18 * n) * (e.offsetHeight - innerHeight), { immediate: true }) }, +dish)
await p.evaluate(() => { const k = window.__kitchen; k.grain = 0.3; k.shade(0.25, 1); k.shade = () => {}; k.wake() })
await p.waitForTimeout(9000)
await p.screenshot({ path: out })
await b.close()
