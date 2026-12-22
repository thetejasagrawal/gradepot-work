// Light on the home page's drawings, without an edge anywhere: a point of light, and a line that glows.
const thin = (color, a) => {
  const [r, g, b] = color[0] === '#' ? [255, 255, 255] : color.match(/[\d.]+/g)
  return `rgb(${r} ${g} ${b} / ${a})`
}
// The glow of a point thins out in its own color, never toward black, so it stays light over a bright picture too
export function spark(c, x, y, r, color, power = 1) {
  const base = c.globalAlpha
  const wide = r * 4.2
  const g = c.createRadialGradient(x, y, r * 0.6, x, y, wide)
  for (const [at, a] of [[0, 0.46], [0.25, 0.22], [0.55, 0.07], [1, 0]]) g.addColorStop(at, thin(color, Math.min(1, a * power)))
  c.globalCompositeOperation = 'lighter'
  c.fillStyle = g
  c.beginPath(); c.arc(x, y, wide, 0, 7); c.fill()
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = base
  c.fillStyle = color
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
}

// How a line's glow falls off: [how many times wider than the line, how strong]
const SLIM = [[9, 0.05], [4.6, 0.10], [2.3, 0.20]]
export const WIDE = [[12, 0.018], [9.6, 0.022], [7.4, 0.030], [5.5, 0.045], [3.9, 0.07], [2.4, 0.14]]
export function lit(c, path, ink, wide, power = 1, glow = SLIM) {
  c.strokeStyle = ink
  c.globalCompositeOperation = 'lighter'
  for (const [k, a] of glow) { c.lineWidth = wide * k; c.globalAlpha = a * power; c.stroke(path) }
  c.globalCompositeOperation = 'source-over'
  c.globalAlpha = power
  c.lineWidth = wide
  c.stroke(path)
}
