// The table's pictures. They are all asked for at once, but they are large, and handing one to the graphics card
// holds the page still while it is copied. So they go over in pieces, one a frame, and a picture is only used when
// all of it is there: first what shows the pan glowing in the dark, then, once the light has arrived, the rest.
import { textures } from '../../gl'

export const GROUPS = ['window', 'sun', 'room', 'pan', 'fire']      // one picture for each group of lamps
export const PICTURES = [...GROUPS, 'info']      // info: how tall things are, which are powder, where the pan is wet
export const FIRST = ['pan', 'fire', 'info']
const ORDER = [...FIRST, 'room', 'sun', 'window']
const SPARE = 8                                  // where a picture is kept while it is on its way over
const PIECE = 6.6e5                              // pixels a frame: more, and the page waits for a card that is busy
const frame = () => new Promise(requestAnimationFrame)

// Their numbers are used as they are stored: they are light, not color
async function picture(url, options) {
  const answer = await fetch(url, options)
  if (!answer.ok) throw new Error(url)
  return createImageBitmap(await answer.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
}
// A phone gets them half the size
export const ask = (base, phone, signal) => new Map(ORDER.map((n) => [n, picture(
  `${base}${n}${phone && n !== 'pan' ? '-small' : ''}.webp`, { signal, priority: FIRST.includes(n) ? 'high' : 'auto' },
).catch(() => null)]))

async function send(gl, unit, from, signal) {
  const { width, height } = from
  const rows = Math.ceil(PIECE / width)
  await frame()
  if (signal.aborted) return
  const whole = textures(gl)(SPARE, gl.TEXTURE_2D, () => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height))
  for (let y = 0; y < height; y += rows) {
    if (y) await frame()
    if (signal.aborted) return
    gl.activeTexture(gl.TEXTURE0 + SPARE)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, width, Math.min(rows, height - y), gl.RGBA, gl.UNSIGNED_BYTE, from)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
  }
  from.close()
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, whole)
}
// got(name) as each is there. False if one of the first did not come: then there is no table to show
export async function bring(gl, coming, { signal, settled, got }) {
  for (const [n, promise] of coming) {
    if (!FIRST.includes(n)) await settled
    const from = await promise
    if (signal.aborted) return true
    if (from) {
      await send(gl, PICTURES.indexOf(n), from, signal)
      if (!signal.aborted) got(n)
    } else if (FIRST.includes(n)) return false
  }
  return true
}
