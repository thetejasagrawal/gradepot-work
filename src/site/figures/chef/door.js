// On the way from page to page the site's light comes to rest in the copper pan, and sets out from it again.
// This says where the pan is on the screen, and which colors the light should have there: what has been put in it.
import { toOklab } from '../shared/fig'
import { oklab } from '../../track'

const COPPER = oklab([0.90, 0.085, 62])     // the light on the rim
const LIGHT = [-0.35, 0.55, 0.65]           // from the window
const lab = (hex) => toOklab(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255))

export function createDoor(k, { pan, bowls }) {
  const colors = bowls.map((b) => lab(b.color))
  const palette = new Float32Array(18)
  return () => {
    const seen = k.weights().flatMap((share, i) => (share > 0.04 ? [colors[i]] : [])).sort((a, b) => a[0] - b[0])
    const at = (j) => seen[Math.round((j * (seen.length - 1)) / 3)]
    palette.set([at(0).map((v) => v * 0.45), at(0), at(1), at(2), at(3), COPPER].flat())
    const [x, y] = k.spot(...pan.rimAt)
    return { place: { x, y, r: k.size(pan.rim) }, palette, lit: 1, air: 0.9, color: 1, light: LIGHT }
  }
}
