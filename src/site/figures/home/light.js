// The graph in "Light": one shot at every exposure from 3 stops under to 3 over, what a fixed table makes of it and what
// the .cook makes of it (both from the real engine, scripts/home-light.py). The two pictures go along under the point.
import { write, line, clamp, mix, rgb, fromOklab } from '../shared/fig'
import { spark, lit, WIDE } from './glow'
import { room } from './room'

const PICTURES = 13
export const lch = (l, c, h, a = 1) => rgb(fromOklab(l, c * Math.cos(h * Math.PI / 180), c * Math.sin(h * Math.PI / 180)), a)
const COOK = [lch(0.86, 0.11, 178), lch(0.80, 0.13, 215), lch(0.90, 0.08, 105)]

// Where the reader is on the graph, in stops
export const now = { stops: -3 }

// The room for the graph: its sides, and the heights of black and of white. On a phone it lies between the words and the pictures
export function field() {
  const { w, h, narrow } = room
  const under = room.of('light')[1]
  // the .cook starts at 0.57, with its name over it: on a low screen the graph moves down for the two
  if (!narrow) return { l: w * 0.055, r: w * 0.945, white: h * 0.165, black: Math.max(h * 0.765, (under + 48 - h * 0.165 * 0.57) / 0.43) }
  const white = under + 30
  const low = h - 46 - pictureOf().tall - 48                 // the darkest the table goes is 0.27
  return { l: w * 0.06, r: w * 0.94, white, black: white + Math.min((low - white) / 0.73, w * 0.8) }
}
function pictureOf() {
  const { w, h, narrow } = room
  const wide = narrow ? w * 0.435 : Math.min(w * 0.262, h * 0.44)
  return { wide, tall: narrow ? Math.min(wide * 0.84, h * 0.2) : wide * 9 / 16 }
}
// The two pictures, side by side
export function layout() {
  const { l, r } = field()
  const { wide, tall } = pictureOf()
  const gap = 8
  const all = wide * 2 + gap
  const x = mix(l, r, (now.stops + 3) / 6)
  return { x, left: clamp(x - all / 2, l, r - all), top: room.narrow ? room.h - 46 - tall : room.h * 0.915 - tall, wide, tall, gap, all }
}

// A strip of pictures, cut into single ones away from the page's own work
const cut = (src, signal) => fetch(src, { signal }).then((r) => r.blob()).then((b) => createImageBitmap(b)).then(async (all) => {
  const h = all.height / PICTURES
  const list = await Promise.all(Array.from({ length: PICTURES }, (_, i) => createImageBitmap(all, 0, h * i, all.width, h)))
  all.close()
  return list
})

function film(c, list, x, y, w, h, power) {
  if (!list) return
  const f = clamp((now.stops + 3) / 6) * (PICTURES - 1)
  const i = Math.min(PICTURES - 2, Math.floor(f))
  c.save()
  c.beginPath(); c.roundRect(x, y, w, h, 10); c.clip()
  // on a phone only a part of the picture, so that it stays large
  const sw = Math.min(list[i].width, list[i].height * w / h)
  const sx = (list[i].width - sw) * 0.05
  for (const [k, a] of [[i, 1], [i + 1, f - i]]) {
    if (a < 0.004) continue
    c.globalAlpha = power * a
    c.drawImage(list[k], sx, 0, sw, list[k].height, x, y, w, h)
  }
  c.restore()
}

export function createGraph(data, signal, wake) {
  now.stops = -3
  const strips = {}
  const size = room.w * Math.min(devicePixelRatio || 1, 2) < 1500 ? '-480' : ''
  for (const name of ['table', 'cook']) cut(`/data/home-light-${name}${size}.webp`, signal).then((list) => { strips[name] = list; wake() }).catch(() => {})
  const n = data.stops.length
  const value = (list) => {
    const f = clamp((now.stops + 3) / 6) * (n - 1)
    const i = Math.min(n - 2, Math.floor(f))
    return mix(list[i], list[i + 1], f - i)
  }

  // `first`: how much of the lines has come, `pics`: how far the pictures have, `power`: 0 once it has left
  return function draw(c, first, pics, power) {
    const { l, r, black, white } = field()
    const up = (v) => mix(black, white, v)
    const across = (s) => mix(l, r, (s + 3) / 6)
    const some = Math.max(2, Math.ceil(n * first))
    const path = (list) => line(list.slice(0, some).map((v, i) => [across(data.stops[i]), up(v)]))
    const ink = c.createLinearGradient(l, 0, r, 0)
    COOK.forEach((k, i) => ink.addColorStop(i / 2, k))
    lit(c, path(data.table), 'rgb(255 255 255)', 2, 0.80 * power, WIDE)
    lit(c, path(data.cook), ink, 3, power, WIDE)

    const lay = layout()
    if (pics > 0) {
      film(c, strips.table, lay.left, lay.top, lay.wide, lay.tall, pics)
      film(c, strips.cook, lay.left + lay.wide + lay.gap, lay.top, lay.wide, lay.tall, pics)
      // a fine line from each picture to its point
      c.lineWidth = 1.2
      c.strokeStyle = '#fff'
      for (const [list, k, color] of [[data.table, 0, '#fff'], [data.cook, 1, COOK[1]]]) {
        const x = lay.left + lay.wide * (k + 0.5) + lay.gap * k
        const y = up(value(list))
        c.globalAlpha = 0.5 * pics
        c.beginPath()
        c.moveTo(x, lay.top - 4)
        c.bezierCurveTo(x, mix(lay.top, y, 0.5), lay.x, mix(lay.top, y, 0.4), lay.x, y)
        c.stroke()
        c.globalAlpha = pics
        spark(c, lay.x, y, 6, color, 1.4)
      }
    }

    c.globalAlpha = first * power
    const size = room.narrow ? 16 : 17
    write(c, 'Fixed table', r, up(data.table[n - 1]) - 18, { align: 'right', alpha: 0.9, size })
    write(c, '.cook', l, up(data.cook[0]) - 18, { alpha: 0.95, size, weight: 550, color: COOK[0] })     // the ties never reach here
    const foot = room.narrow ? room.h - 17 : room.h * 0.955
    write(c, '3 stops too dark', l, foot, { alpha: 0.78, size: 15 })
    if (!room.narrow) write(c, 'as the scene was lit', across(0), foot, { alpha: 0.78, size: 15, align: 'center' })
    write(c, '3 stops too bright', r, foot, { alpha: 0.78, size: 15, align: 'right' })
    c.globalAlpha = 1
  }
}
