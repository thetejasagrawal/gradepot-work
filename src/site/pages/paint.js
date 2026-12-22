import { P, G, keys, corners, horizon, dress } from '../track'
import { mixing } from '../figures/paint/mix'
import { queue } from '../later'
import { save } from '../save'

// What the screen can be covered in, and the colors that suit each to begin with
const PAINTS = [
  ['Watercolor', { water: 1, back: G.paper, pale: 1 }, 0],
  ['Neon', { neon: 1 }, 1],
  ['Pastel', { pastel: 1, back: G.sherbet, pale: 1 }, 2],
  ['Print', { print: 1, back: G.paper, pale: 1 }, 2],
  ['Pixels', { pixels: 1 }, 4],
  ['Photo', { film: 1 }, 0],
]
const WELLS = [['Sunset', P.dawn], ['Night', P.night], ['Candy', P.candy], ['Prism', P.prism], ['Ice', P.ice], ['Jade', P.jade]]
const full = { place: corners, light: [-0.3, 0.7, 0.45], heal: 0.02 }
const LIVE = keys([{ in: 'top', at: 0, ...full, ...PAINTS[0][1], palette: P.dawn }])[0]
for (const n of ['light', 'palette', 'back']) LIVE[n] = LIVE[n].slice()
const KEYS = [LIVE, ...keys([{ in: 'end', at: 0, place: horizon(0.56, 0.72), palette: P.dawn, light: [0, 0.82, -0.42], air: 1.2 }])]

export default function paint(ctx) {
  const { $, $$, globe, spoon, through, usePhotos, showPhoto, settled, signal } = ctx
  const easel = $('#easel')
  const told = $('#told')
  usePhotos(['sunset'])
  let paint = 0
  let well = 0
  let from = null
  let to = null
  let t = 1
  let fresh = 0      // seconds of washing the stirring out

  const begun = () => easel.classList.add('is-wet')          // the words have done their work, and make room for the paint
  const snapshot = () => ({ ...LIVE, light: [...LIVE.light], palette: LIVE.palette.slice(), back: LIVE.back.slice() })
  function change() {
    from = snapshot()
    to = keys([{ in: 'top', at: 0, ...full, ...PAINTS[paint][1], palette: WELLS[well][1] }])[0]
    t = 0
    $$('#paints button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === paint)))
    $$('#wells button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === well)))
    $('#wells').hidden = paint === 5
  }
  $('#paints').replaceChildren(...PAINTS.map(([name, , suits], i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = name
    b.setAttribute('aria-label', name)
    // there is no room for all of the first one on a phone
    if (name === 'Watercolor') b.replaceChildren('Water', Object.assign(document.createElement('i'), { className: 'cook-wide', textContent: 'color' }))
    b.addEventListener('click', () => { paint = i; well = suits; begun(); change() })
    return b
  }))
  $('#wells').replaceChildren(...WELLS.map(([name, colors], i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('aria-label', name)
    const stop = (k) => `oklab(${colors[k * 3]} ${colors[k * 3 + 1]} ${colors[k * 3 + 2]})`
    b.style.setProperty('--w', [1, 2, 3, 4, 5, 3, 1].map(stop).join())
    b.addEventListener('click', () => { well = i; begun(); change() })
    return b
  }))
  change()
  t = 1
  dress(to, to, 1, LIVE)

  // ---- The hand. Everything pushes paint; a pressed button or a finger pushes a wider piece of it
  let hand = 0
  if (!globe) {
    for (const k of KEYS) k.pale = 0
    $('.tools').hidden = true
    $('.hello .lead').textContent = 'This browser has its graphics turned off, so there is no paint here. Try another one.'
    return { keys: KEYS }
  }
  // it goes where the hand goes, and no farther: a calm push over a wide piece, narrower on a narrow screen
  const slim = Math.min(1, 0.36 + 0.4 * (innerWidth / innerHeight))
  spoon.strength = 0.46
  spoon.far = 0.42 * slim
  spoon.wide = 0.15 * slim
  const wet = () => { hand = performance.now(); begun() }
  easel.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.tools')) return
    spoon.wide = 0.21 * slim
    wet()
    easel.setPointerCapture(e.pointerId)
  })
  for (const end of ['pointerup', 'pointercancel']) easel.addEventListener(end, () => { spoon.wide = 0.15 * slim })
  easel.addEventListener('pointermove', (e) => { if (e.buttons || (e.pointerType === 'mouse' && hand)) wet() })
  // until someone takes over it stirs itself, slowly, in a figure of eight that never repeats
  spoon.own = (s, now) => {
    if (performance.now() - hand < 5000 && hand) return
    if (Math.abs(through('top')) > 0.5) return
    const wide = innerWidth / innerHeight
    const x = (v) => wide * (0.5 + 0.34 * Math.sin(v * 0.42) + 0.08 * Math.sin(v * 1.1))
    const y = (v) => 0.5 + 0.30 * Math.sin(v * 0.64 + 1) + 0.06 * Math.cos(v * 1.4)
    s.x = x(now)
    s.y = y(now)
    s.vx = (x(now + 0.02) - x(now)) / 0.02 * 0.9
    s.vy = (y(now + 0.02) - y(now)) / 0.02 * 0.9
  }

  // ---- What is in it now
  let quiet = 0
  const say = (words) => { told.textContent = words; clearTimeout(quiet); quiet = setTimeout(() => { told.textContent = '' }, 6000) }
  signal.addEventListener('abort', () => clearTimeout(quiet))
  const five = Array.from({ length: 5 }, (_, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.setAttribute('aria-label', `Copy color ${i + 1}`)
    b.append(document.createElement('span'))
    const read = () => { b.firstChild.textContent = mixed?.hex(i) ?? '' }
    b.addEventListener('pointerenter', read)
    b.addEventListener('focus', read)
    b.addEventListener('click', async () => {
      read()
      const color = b.firstChild.textContent
      try { await navigator.clipboard.writeText(color); say(`Copied ${color}`) } catch { say(color) }
    })
    return b
  })
  $('#cook-five').replaceChildren(...five)
  let mixed = null
  mixing(globe, $('#cook-scope'), five, { soon: queue(settled, signal), signal }).then((it) => { mixed = it })

  $('#fresh').addEventListener('click', () => { fresh = 0.7; say('Clean again') })
  $('#save').addEventListener('click', async () => {
    const blob = await globe?.save()
    if (!blob) return
    save(`gradepot-${PAINTS[paint][0].toLowerCase()}.png`, blob)
    say('Saved')
  })
  $('#own').addEventListener('change', async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      // opened away from the page's own work, turned the way it was held, and never larger than the light can use
      let img = await createImageBitmap(file)
      const k = Math.min(1, 2400 / Math.max(img.width, img.height))
      if (k < 1) {
        const small = await createImageBitmap(img, { resizeWidth: Math.round(img.width * k), resizeHeight: Math.round(img.height * k), resizeQuality: 'high' })
        img.close()
        img = small
      }
      if (signal.aborted) return
      showPhoto(img)
      paint = 5
      change()
      say('Your photo is on the screen. It has not left this page.')
    } catch {
      say('That file would not open. Try a JPEG or a PNG.')
    }
  })

  return {
    keys: KEYS,
    stir: true,
    before(now, ms) {
      if (t < 1) dress(from, to, (t = Math.min(1, t + ms / 1500)), LIVE)
      fresh = Math.max(0, fresh - ms / 1000)
      LIVE.heal = fresh ? 7 : 0.02
    },
    frame(now, ms) { if (through('top') < 1) mixed?.frame(ms) },
  }
}
