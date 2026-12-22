// The film wall behind the light: crops film frames to one shape and lays them on two sheets.
//   node scripts/bake-frames.mjs            writes public/frames/wall-0.webp, wall-1.webp and wall.json
//   node scripts/bake-frames.mjs <file.jpg> also writes a contact sheet, to look at
// To swap a frame, change its line in FRAMES and run it again. To take the wall away, delete the three files.
// The frames belong to the makers of the films. See public/frames/README.md.
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const web = join(here, '..')
// sharp is not a dependency of the site; it is borrowed from the logo studio in the same project
const sharp = createRequire(process.env.SHARP_FROM || join(web, '../../05-engine/'))('sharp')
const REAL = join(web, 'public/real-frames')
const FILMS = join(web, '../phase0/.private_filmgrab_125')

export const WIDE = 704          // one frame, in pixels: the shape of a wide cinema screen
export const TALL = 296
const ACROSS = 6                 // frames on a sheet
const DOWN = 6
const QUALITY = +(process.env.QUALITY || 74)

// A name, or [name, how far down the crop sits (0 top, 0.5 middle, 1 bottom), how far in it goes (1: not at all)]
const FRAMES = [
  '01-0', '01-2', ['03-0', 0.35], ['04-0', 0.3], '04-1', '05-0', ['05-2', 0.35], '06-0', 
  '07-0', '08-0', '09-0', '10-0', '10-1', '10-2', 
  '127-hours/0059', '127-hours/0018', 'a-quiet-passion/0014', 'aladdin/0003', 'atomic-blonde/0031', 'atomic-blonde/0021',
  'blackkklansman/0048', 'blade-runner-2049/0041', 'chungking-express/0057', 'chungking-express/0054', 'cinema-paradiso/0018',
  'cinema-paradiso/0021', 'cinema-paradiso/0052', 'closer/0037', 'donkey-skin/0023', 'donkey-skin/0035',
  'ebirah-horror-of-the-deep/0007', ['eika-katappa/0049', 0.3], 'fallen-leaves/0003', 'good-favour/0027', 'harry-potter-the-order-of-the-phoenix/0010',
  'in-the-bedroom/0059', 'jabberwocky/0005', ['johnny-guitar/0062', 0.2], 'kissing-candice/0041', 'la-haine/0048', 'last-life-in-the-universe/0013',
  'lemonade-joe/0048', 'limitless/0021', 'logan-lucky/0047', 'lourdes/0018', 'mad-max/0027', 'mami-wata/0061', 
  'maxxxine/0039', 'mission-impossible-fallout/0031', 'mission-impossible-fallout/0053', 'nosferatu-the-vampyre-nosferatu-phantom-der-nacht/0010', 'passion/0050',
  'please-baby-please/0044', 'prey/0027', 'rabbits-moon/0003', 'rango/0016', 'star-wars-episode-ix-the-rise-of-skywalker/0065',
  'syriana/0024', 'syriana/0013', 'taste-of-cherry/0027', 'the-card-counter/0030',
  'the-colour-purple-2023/0049', 'the-diving-bell-and-the-butterfly/0057', 
  'the-great-beauty/0026', 'the-great-beauty/0014', 'the-neon-demon/0016', 'the-red-balloon/0026',
  'the-red-balloon/0025', 'throw-away-your-books-rally-in-the-streets/0062', 'zama/0037', 'the-magician/0004', 'close-your-eyes/0044', 
]

const path = (name) => (name.includes('/') ? join(FILMS, name.replace('/', '/stills/') + '.jpg') : join(REAL, `${name}.webp`))

// Where the picture itself is, without black bars
async function inner(file) {
  const { data, info } = await sharp(file, { failOn: 'none' }).resize(240, null).greyscale().raw().toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info
  const row = (y) => { const v = [...data.subarray(y * w, y * w + w)].sort((a, b) => a - b); return v[Math.floor(w * 0.97)] }
  const col = (x) => { const v = Array.from({ length: h }, (_, y) => data[y * w + x]).sort((a, b) => a - b); return v[Math.floor(h * 0.97)] }
  let [t, b, l, r] = [0, h - 1, 0, w - 1]
  while (t < h * 0.3 && row(t) < 16) t++
  while (b > h * 0.7 && row(b) < 16) b--
  while (l < w * 0.3 && col(l) < 14) l++
  while (r > w * 0.7 && col(r) < 14) r--
  const m = await sharp(file).metadata()
  const k = m.width / w
  const pad = (v, edge) => (v === edge ? 0 : 1.2)
  return { left: Math.ceil((l + pad(l, 0)) * k), top: Math.ceil((t + pad(t, 0)) * k), right: Math.floor((r + 1 - pad(r, w - 1)) * k), bottom: Math.min(m.height, Math.floor((b + 1 - pad(b, h - 1)) * k)) }
}

async function cut(entry) {
  const [name, down = 0.5, zoom = 1] = [entry].flat()
  const file = path(name)
  if (!existsSync(file)) throw new Error(`No such frame: ${name}`)
  const box = await inner(file)
  const [w, h] = [box.right - box.left, box.bottom - box.top]
  const shape = WIDE / TALL
  const cw = Math.min(w, h * shape) / zoom
  const ch = cw / shape
  const at = { left: Math.round(box.left + (w - cw) / 2), top: Math.round(box.top + (h - ch) * down), width: Math.floor(cw), height: Math.floor(ch) }
  const { data } = await sharp(file, { failOn: 'none' }).extract(at).resize(WIDE, TALL, { fit: 'fill', kernel: 'lanczos3' }).sharpen({ sigma: 0.6, m1: 0.4, m2: 1.2 }).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true })
  // its color, to keep like away from like
  const lab = [0, 0, 0]
  for (let i = 0; i < data.length; i += 3 * 37) {
    const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255]
    lab[0] += 0.3 * r + 0.6 * g + 0.1 * b; lab[1] += r - g; lab[2] += (r + g) / 2 - b
  }
  const n = data.length / (3 * 37)
  return { name, data, lab: [lab[0] / n * 0.7, lab[1] / n * 1.6, lab[2] / n * 1.6], film: name.split(/[/-]0|\/|-\d$/)[0] }
}

const pickOnly = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
const cuts = await Promise.all(FRAMES.filter((f) => !pickOnly || pickOnly.has([f].flat()[0])).map(cut))
const COUNT = Math.min(cuts.length, ACROSS * DOWN * 2)
// On the wall frame i has i-1 and i+1 beside it, and those STEP away above and below. Put them in an order
// where neighbours differ as much as they can (the same start every time, so the result never changes)
export const STEP = 17
const far = (a, b) => Math.hypot(a.lab[0] - b.lab[0], a.lab[1] - b.lab[1], a.lab[2] - b.lab[2]) - (a.film === b.film ? 1 : 0)
let order = cuts.slice(0, COUNT)
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const worth = (i) => Math.min(far(order[i], order[(i + 1) % COUNT]), far(order[i], order[(i + COUNT - 1) % COUNT])) + 0.6 * Math.min(far(order[i], order[(i + STEP) % COUNT]), far(order[i], order[(i + COUNT - STEP) % COUNT]))
const near = (i) => [i, i + 1, i - 1, i + STEP, i - STEP].map((k) => (k + COUNT) % COUNT)
for (let t = 0; t < 60000; t++) {
  const [a, b] = [Math.floor(rnd() * COUNT), Math.floor(rnd() * COUNT)]
  if (a === b) continue
  const set = [...new Set([...near(a), ...near(b)])]
  const before = set.reduce((s, i) => s + worth(i), 0)
  ;[order[a], order[b]] = [order[b], order[a]]
  if (set.reduce((s, i) => s + worth(i), 0) < before) [order[a], order[b]] = [order[b], order[a]]
}

mkdirSync(join(web, 'public/frames'), { recursive: true })
const each = ACROSS * DOWN
const sheets = []
for (let s = 0; s * each < COUNT; s++) {
  const part = order.slice(s * each, (s + 1) * each)
  const file = join(web, `public/frames/wall-${s}.webp`)
  await sharp({ create: { width: ACROSS * WIDE, height: Math.ceil(part.length / ACROSS) * TALL, channels: 3, background: '#000' } })
    .composite(part.map((c, i) => ({ input: c.data, raw: { width: WIDE, height: TALL, channels: 3 }, left: (i % ACROSS) * WIDE, top: Math.floor(i / ACROSS) * TALL })))
    .webp({ quality: QUALITY, effort: 6, smartSubsample: true }).toFile(file)
  sheets.push(`/frames/wall-${s}.webp`)
  console.log(file, `${(statSync(file).size / 1024).toFixed(0)} KB`)
}
writeFileSync(join(web, 'public/frames/wall.json'), JSON.stringify({ wide: WIDE, tall: TALL, across: ACROSS, count: COUNT, step: STEP, sheets }) + '\n')
console.log(`${COUNT} of ${cuts.length} frames`)

if (process.argv[2]) {
  const label = (t) => Buffer.from(`<svg width="320" height="18"><text x="4" y="14" font-family="Helvetica" font-size="12" fill="#ff0">${t}</text></svg>`)
  const tiles = (await Promise.all(cuts.map(async (c, i) => [
    { input: await sharp(c.data, { raw: { width: WIDE, height: TALL, channels: 3 } }).resize(320).toBuffer({ resolveWithObject: true }).then((o) => sharp(o.data, { raw: o.info }).png().toBuffer()), left: (i % 6) * 324, top: Math.floor(i / 6) * 154 + 18 },
    { input: label(c.name.replace(/(.{34}).*(\/)/, '$1$2')), left: (i % 6) * 324, top: Math.floor(i / 6) * 154 },
  ]))).flat()
  await sharp({ create: { width: 6 * 324, height: Math.ceil(cuts.length / 6) * 154, channels: 3, background: '#333' } }).composite(tiles).jpeg({ quality: 86 }).toFile(process.argv[2])
}
