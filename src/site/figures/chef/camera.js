// Where the table is on the screen. Places on it are [x, y], 0 to 1 across the picture, and sizes are shares of its
// width. The picture covers the screen; on a tall screen the table is turned a quarter round.
import { clamp } from '../shared/fig'

const SHAPE = 1.6                           // the picture, wide by high

export function createCamera({ pan }) {
  const at = { x: 0.5, y: 0.5, zoom: 1 }
  let w = 1, h = 1
  const view = () => {
    const tall = w / h < 0.95
    const vw = tall ? h : w, vh = tall ? w : h                  // the screen as the table sees it
    const k = Math.max(vw / SHAPE, vh) * at.zoom                // pixels for the table's height
    const spanX = vw / (k * SHAPE), spanY = vh / k
    return { tall, spanX, spanY, cx: clamp(at.x, spanX / 2, 1 - spanX / 2), cy: clamp(at.y, spanY / 2, 1 - spanY / 2) }
  }
  const spot = (x, y, v = view()) => {
    const a = (x - v.cx) / v.spanX, b = (y - v.cy) / v.spanY
    return v.tall ? [(0.5 - b) * w, (0.5 + a) * h] : [(0.5 + a) * w, (0.5 + b) * h]
  }
  const size = (r, v = view()) => (r / v.spanX) * (v.tall ? h : w)
  return {
    at, view, spot, size,
    screen: (width, height) => { w = width; h = height },
    // the same in shares of the screen, [x, y, wide, high]
    place([x, y], r, v) { const [px, py] = spot(x, y, v), R = size(r, v); return [px / w, py / h, R / w, R / h] },
    inPan: ([x, y]) => [pan.at[0] + x * pan.r, pan.at[1] + y * pan.r * SHAPE],
    where: () => [w, h, ...Object.values(at).map((n) => n.toFixed(4))].join(),
  }
}
