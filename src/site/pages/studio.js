import { P, keys, horizon } from '../track'
import { SANITIZED_RECIPES as RECIPES, extractImageData, renderGradeToCanvas, downloadCookRecipe } from '../../color-engine'

const low = (view) => horizon(view.narrow ? 1.04 : 0.985, 0.8)(view)
const KEYS = keys([
  { in: 'top', at: 0, place: low, palette: P.dusk, light: [0, 0.82, -0.5], dim: 0.25 },
  { in: 'end', at: 1, place: horizon(0.8, 0.8), palette: P.dusk, light: [0, 0.82, -0.45] },
])
const LOOKS = [
  ['Sodium Dusk', 'cook:sodium-dusk-2383-v1'], ['Golden Daylight', 'cook:golden-daylight-400-v1'], ['Silver Noir', 'cook:silver-noir-enr-v1'],
  ['Editorial Clean', 'cook:editorial-clean-portrait-v1'], ['Neon Emerald', 'cook:neon-emerald-stylized-v1'],
]
const PLATES = [['sunset', 'A pier at sunset'], ['city', 'A city at night'], ['forest', 'A forest']]
const plain = (v) => (v > 0 ? `+${v}` : `${v}`)
const SLIDES = {
  's-amount': ['intensity', (v) => `${v}%`], 's-exposure': ['exposure', (v) => (v ? `${plain((v / 100).toFixed(1))} stops`.replace('+-', '-') : '0 stops')],
  's-warmth': ['temp', plain], 's-contrast': ['contrast', plain], 's-grain': ['grain', (v) => `${v}%`],
}

export default function studio(ctx) {
  const { $, $$, state, loadPhoto, signal } = ctx
  const desk = $('#desk')
  const graded = $('#graded')
  const before = $('#before')
  const told = $('#told')
  const wipe = $('#wipe')
  let image = null
  let pixels = null
  let look = 0
  let waiting = false
  let name = 'photo'

  const settings = () => Object.fromEntries(Object.entries(SLIDES).map(([id, [key]]) => [key, Number($(`#${id}`).value)]))
  function draw() {
    if (waiting) return
    waiting = true
    requestAnimationFrame(() => {
      waiting = false
      if (pixels && !signal.aborted) renderGradeToCanvas(graded, pixels, LOOKS[look][1], settings())
    })
  }
  function show(img, called) {
    image = img
    name = called
    pixels = extractImageData(img, 1400)
    desk.style.setProperty('--shape', pixels.width / pixels.height)
    before.width = pixels.width
    before.height = pixels.height
    before.getContext('2d').putImageData(pixels, 0, 0)
    draw()
  }

  const pick = $('#look-pick')
  pick.replaceChildren(...LOOKS.map(([label], i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label
    b.setAttribute('aria-pressed', String(i === 0))
    b.addEventListener('click', () => {
      look = i
      ;[...pick.children].forEach((x, k) => x.setAttribute('aria-pressed', String(k === i)))
      draw()
    })
    return b
  }))

  const plates = $('#plates')
  const choose = async (i) => {
    ;[...plates.children].forEach((x, k) => x.setAttribute('aria-pressed', String(k === i)))
    const img = await loadPhoto(`/landing/${PLATES[i][0]}.webp`)
    if (!signal.aborted) show(img, PLATES[i][0])
  }
  plates.replaceChildren(...PLATES.map(([file, label], i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('aria-label', label)
    b.innerHTML = `<img src="/landing/${file}.webp" alt="" />`
    b.addEventListener('click', () => choose(i))
    return b
  }))
  choose(0)

  for (const [id, [, say]] of Object.entries(SLIDES)) {
    const input = $(`#${id}`)
    const tell = () => {
      const [lo, hi] = [Number(input.min), Number(input.max)]
      input.style.setProperty('--at', `${((input.value - lo) / (hi - lo)) * 100}%`)
      input.nextElementSibling.textContent = say(Number(input.value))
    }
    input.tell = tell
    input.addEventListener('input', () => { tell(); draw() })
    input.addEventListener('dblclick', () => { input.value = input.defaultValue; tell(); draw() })
    tell()
  }
  $('#reset').addEventListener('click', () => {
    for (const id in SLIDES) { const input = $(`#${id}`); input.value = input.defaultValue; input.tell() }
    draw()
  })
  const cut = () => desk.style.setProperty('--cut', `${wipe.value}%`)
  wipe.addEventListener('input', cut)
  cut()

  async function take(file) {
    if (!file) return
    const url = URL.createObjectURL(file)
    try {
      show(await loadPhoto(url), file.name.replace(/\.[^.]+$/, ''))
      ;[...plates.children].forEach((x) => x.setAttribute('aria-pressed', 'false'))
      told.textContent = 'This is your photo. It has not left this page.'
    } catch {
      told.textContent = 'That file would not open. Try a JPEG or a PNG.'
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  $('#load').addEventListener('change', (e) => { take(e.target.files[0]); e.target.value = '' })
  addEventListener('dragover', (e) => { e.preventDefault(); desk.classList.add('is-over') }, { signal })
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) desk.classList.remove('is-over') }, { signal })
  addEventListener('drop', (e) => { e.preventDefault(); desk.classList.remove('is-over'); take(e.dataTransfer.files[0]) }, { signal })

  $('#save').addEventListener('click', () => {
    if (!image) return
    const out = document.createElement('canvas')
    renderGradeToCanvas(out, extractImageData(image, 4096), LOOKS[look][1], settings())
    out.toBlob((blob) => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${name} ${LOOKS[look][0]}.jpg`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      told.textContent = `Saved as a JPEG, ${out.width} by ${out.height}.`
    }, 'image/jpeg', 0.94)
  })
  $('#save-cook').addEventListener('click', () => {
    downloadCookRecipe(RECIPES[look])
    told.textContent = `Saved ${LOOKS[look][0]} as a .cook file. Your slider changes are not in it.`
  })
  return { keys: KEYS }
}
