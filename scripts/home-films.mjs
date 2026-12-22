// The colors of 122 films by year, for the clock on the home page.
//   node scripts/home-films.mjs   →  public/data/home-films.json
// From telemetry.json of the 125 films in ../phase0/.private_filmgrab_125 (three have no year and are left out).
// A film is [year, strength, [[share, lightness, a, b], ...]]: how strong its color is on average (OKLab chroma), then
// its main colors in OKLab, darkest first, and how much of the film each one covers. No titles are written.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const from = join(root, '../phase0/.private_filmgrab_125')
const round = (v, n = 3) => +v.toFixed(n)
const films = readdirSync(from)
  .map((d) => { try { return JSON.parse(readFileSync(join(from, d, 'telemetry.json'), 'utf8')) } catch { return null } })
  .filter((f) => f?.year)
  .map((f) => {
    const colors = f.summary.filmPalette.filter((c) => c.coverage > 0.002).sort((a, b) => a.oklab[0] - b.oklab[0])
    const all = colors.reduce((s, c) => s + c.coverage, 0)
    return [f.year, round(f.summary.meanChroma, 4), colors.map((c) => [round(c.coverage / all), ...c.oklab.map((v) => round(v))])]
  })
  .sort((a, b) => a[0] - b[0])
writeFileSync(join(root, 'public/data/home-films.json'), JSON.stringify(films))
console.log(films.length, 'films', films[0][0], 'to', films.at(-1)[0], 'strongest', Math.max(...films.map((f) => f[1])))
