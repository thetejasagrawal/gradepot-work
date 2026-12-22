// The bench on the .cook page: open a look, turn its steps down or off, and see the picture and its light answer at once.
// The picture is graded in the browser by bench.js. The list and what each step is for come out of the .cook itself.
import { createKitchen } from './bench'
import { waits } from './grade'
import { SHOTS } from '../../pictures'
import { P, clamp } from '../../track'
import { rgb, fromOklab } from '../shared/fig'
import { save } from '../../save'

export const LOOKS = [
  { id: 'sodium', name: 'Sodium Dusk', file: 'sodium-dusk-2383', light: P.dusk },
  { id: 'golden', name: 'Golden Daylight', file: 'golden-daylight-400', light: P.dawn },
  { id: 'silver', name: 'Silver Noir', file: 'silver-noir-enr', light: P.ice, gray: true },
  { id: 'editorial', name: 'Editorial Clean', file: 'editorial-clean-portrait', light: P.candy },
  { id: 'emerald', name: 'Neon Emerald', file: 'neon-emerald-stylized', light: P.jade },
]
const FILES = import.meta.glob('../../looks/*.cook', { query: '?raw', import: 'default' })
export const NAME = { primary_exposure_balance: 'Exposure', optical_halation: 'Halation', film_negative_print: 'Film print', tone_curve: 'Tone', tetrahedral_warp: 'Hue', color_matrix_3x3: 'Separation', subtractive_saturation: 'Density', hsl_qualifier_curves: 'Hue by hue', gaussian_color_regions: 'Two colors', split_tone: 'Split tone', spectral_grain: 'Grain', optical_bloom_diffusion: 'Bloom', gate_weave_vignette: 'Edges', mask_skin: 'Skin', mask_background: 'Background' }
// what a step is for, where the file itself says it in a colorist's words
const SAY = {
  sodium: { optical_halation: 'A warm red ring of light round lamps, as if it had bounced off the back of the film.', film_negative_print: 'The contrast of a film print, and the way its dyes hold each other back. Gentle, so shadows keep their detail.', tone_curve: 'Bends the brightest parts over softly, so a lamp glows and does not burn out.', split_tone: 'Cools shadows toward slate and warms highlights toward amber. The deepest blacks are left alone.' },
  golden: { film_negative_print: 'The soft contrast and gently mixed colors of a film negative.', tone_curve: 'A long, soft bend at the top, so clouds and bright skin never burn out.' },
  editorial: { tone_curve: 'Rolls the brightest parts off gently, so white cloth keeps its folds.' },
  emerald: { gaussian_color_regions: 'Pulls greens into deep jade and lamp light into amber, each inside its own soft region of color.' },
}
const nameOf = (n) => NAME[n.type] || NAME[n.mask_ref] || n.type.replaceAll('_', ' ')
// the color of a step's lamp: along the look's own light, from its deep end to its bright one
export const lampOf = (look, k, many) => {
  const at = 1 + (many < 2 ? 0 : (k / (many - 1)) * 3.6)
  const i = Math.floor(at)
  const [l, a, b] = [0, 1, 2].map((c) => look.light[i * 3 + c] + (look.light[Math.min(5, i + 1) * 3 + c] - look.light[i * 3 + c]) * (at - i))
  const s = look.gray ? 0 : 1
  return fromOklab(Math.max(0.66, l), a * s, b * s).map((v) => clamp(v))
}

export function kitchen(ctx) {
  const { $, view, calm, soon, signal } = ctx
  const [stage, canvas, pick, list, raw, why, back, press] = ['#cook-stage', '#cook-bench', '#pick', '#cook-steps', '#raw', '#cook-why', '#cook-back', '#cook-press'].map((s) => $(s))
  let bench = null
  const made = soon().then(() => createKitchen(canvas, { signal })).then((it) => {
    if (signal.aborted) return
    bench = it
    if (bench) { fit.observe(stage); return }
    canvas.replaceWith(Object.assign(new Image(), { className: 'cook-still', src: SHOTS.sodium.graded, alt: 'A shot graded with Sodium Dusk' }))
  })
  const saved = {}                 // what has been changed, look by look
  let book = null
  let look = LOOKS[0]
  let recipe = null                // the .cook, read
  let text = ''
  let want = []                    // how strong each step should be, 0 to 1
  let have = []                    // and is now: a switch glides
  let row = null
  let turnOf = 0
  let begun = false

  const changed = () => recipe && want.some((v, i) => Math.abs(v - row.nodes[i].opacity) > 0.001)
  const show = (k) => {
    const n = recipe.graph.nodes[k]
    ;[...list.children].forEach((li, i) => li.classList.toggle('is-read', i === k))
    why.textContent = waits(row.nodes[k], row) ? 'This one is for a face, and nobody has marked a face in this shot. So it waits.' : SAY[look.id]?.[n.type] || n.rationale
  }
  // The file as it now stands: the look's own text, or the same with your strengths written in
  const file = () => {
    if (!changed()) return text
    const own = structuredClone(recipe)
    own.graph.nodes.forEach((n, i) => {
      if (Math.abs(want[i] - row.nodes[i].opacity) < 0.001) return
      if (want[i] > 0) n.opacity = +want[i].toFixed(2)
      else n.enabled = false
    })
    own.id += '-mine'
    own.meta.name += ' (changed)'
    return JSON.stringify(own, null, 2)
  }
  const tell = () => {
    back.hidden = !changed()
    if (!raw.hidden) raw.textContent = file()
  }
  function set(k, v) {
    want[k] = v
    saved[look.id] = want.slice()
    const li = list.children[k]
    const input = li.querySelector('input')
    input.value = Math.round(v * 100)
    input.style.setProperty('--at', `${v * 100}%`)
    input.setAttribute('aria-valuetext', v ? `${Math.round(v * 100)} percent` : 'off')
    li.querySelector('button').setAttribute('aria-pressed', String(v > 0))
    tell()
  }
  function lay() {
    const nodes = recipe.graph.nodes
    list.replaceChildren(...nodes.map((n, k) => {
      const li = document.createElement('li')
      const color = lampOf(look, k, nodes.length)
      li.style.setProperty('--n', k)
      li.style.setProperty('--lamp', rgb(color))
      const b = document.createElement('button')
      b.type = 'button'
      b.append(document.createElement('i'), nameOf(n))
      const input = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 100, step: 1 })
      input.setAttribute('aria-label', `How strong ${nameOf(n)} is`)
      const idle = waits(row.nodes[k], row)
      li.classList.toggle('is-idle', idle)
      input.disabled = idle
      let last = row.nodes[k].opacity
      // on a phone only the step being read has its slider out, so the first touch picks a step and the next turns it off
      b.addEventListener('click', () => {
        const turns = !idle && (!view.narrow || li.classList.contains('is-read'))
        if (turns) { if (want[k]) last = want[k]; set(k, want[k] ? 0 : last) }
        show(k)
      })
      input.addEventListener('input', () => { set(k, input.value / 100); have[k] = want[k]; bench?.set(k, have[k]) })
      li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(k) })
      li.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) show(k) })
      li.append(b, input)
      return li
    }))
    want.forEach((v, k) => set(k, v))
    show(0)
  }
  const load = async (url) => createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  async function open(next) {
    const mine = ++turnOf
    look = next
    ;[...pick.children].forEach((b, i) => b.setAttribute('aria-pressed', String(LOOKS[i] === next)))
    await made
    book ||= await (await fetch('/data/cook-kitchen.json')).json()
    const r = book[next.id]
    const [plain, plate, mask] = await Promise.all([FILES[`../../looks/${next.file}.cook`](), bench && load(`/data/cook-plate-${next.id}.webp`), bench && r.mask ? load(`/data/cook-mask-${next.id}.webp`) : null])
    if (mine !== turnOf || signal.aborted) return
    text = plain
    recipe = JSON.parse(plain)
    row = r
    want = saved[next.id]?.slice() || r.nodes.map((n) => n.opacity)
    have = want.slice()
    lay()
    if (!bench) { const still = stage.querySelector('.cook-still'); if (still) { still.src = SHOTS[next.id].graded; still.alt = `A shot graded with ${next.name}` } return }
    canvas.setAttribute('aria-label', `A shot graded with ${next.name}, and under it the same picture as light: bright parts high, dark parts low`)
    await bench.open(r, plate, mask, have)
    plate.close(); mask?.close()
  }

  pick.replaceChildren(...LOOKS.map((l) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = l.name
    b.addEventListener('click', () => open(l))
    return b
  }))
  $('#download').addEventListener('click', () => {
    if (text) save(`${look.file}${changed() ? '-mine' : ''}.cook`, file())
  })
  $('#flip').addEventListener('click', (e) => {
    const on = raw.hidden
    raw.hidden = !on
    list.hidden = why.hidden = on
    e.currentTarget.setAttribute('aria-pressed', String(on))
    e.currentTarget.querySelector('span').textContent = on ? 'Show the steps' : 'Show the file'
    if (on) { raw.textContent = file(); raw.scrollTop = 0 }
  })
  back.addEventListener('click', () => { want.forEach((_, k) => set(k, row.nodes[k].opacity)); $('#flip').focus({ preventScroll: true }) })

  // Hold the picture to see the shot as it was
  let bare = 0
  let held = false
  const hold = (on) => { held = on; press.setAttribute('aria-pressed', String(on)) }
  press.addEventListener('pointerdown', () => hold(true))
  for (const e of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) press.addEventListener(e, () => hold(false))
  press.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true) } })
  press.addEventListener('keyup', () => hold(false))
  press.addEventListener('contextmenu', (e) => e.preventDefault())

  const measure = () => {
    const w = stage.clientWidth
    const h = Math.round((w * 9) / 16)
    const [x, y, wide, tall] = [-canvas.offsetLeft, -canvas.offsetTop, canvas.clientWidth, canvas.clientHeight]
    const under = stage.clientHeight - h
    bench.box({ wide, tall, x, y, w, h, round: 12, wave: under > 60 ? { x, y: y + h + 22, w, h: under - 22 } : null })
  }
  const fit = new ResizeObserver(measure)
  signal.addEventListener('abort', () => fit.disconnect())

  let near = false
  let seen = false
  const eye = new IntersectionObserver(([e]) => { near ||= e.isIntersecting }, { rootMargin: '120% 0px' })
  const see = new IntersectionObserver(([e]) => { seen = e.isIntersecting })
  eye.observe(stage); see.observe(stage)
  signal.addEventListener('abort', () => { eye.disconnect(); see.disconnect() })
  return (ms) => {
    if (near && !begun) { begun = true; open(look) }
    if (!bench || !seen) return
    for (let k = 0; k < want.length; k++) {
      if (have[k] === want[k]) continue
      const d = want[k] - have[k]
      have[k] = calm || Math.abs(d) < 0.012 ? want[k] : have[k] + d * (1 - Math.exp(-ms / 85))
      bench.set(k, have[k])
    }
    const to = held ? 1 : 0
    if (bare !== to) { bare = calm || Math.abs(to - bare) < 0.02 ? to : bare + (to - bare) * (1 - Math.exp(-ms / 70)); bench.plain(bare) }
    bench.frame(ms, calm)
  }
}
