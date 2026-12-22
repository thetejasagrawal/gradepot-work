// Light with no edge to it, for the drawings on the .cook page: a point and a line whose glow falls away smoothly,
// so where many lie together nothing shows but light. Colors are written "rgb(r g b / a)" or "oklch(l c h / a)".
const faint = (color, a) => color.replace(/\/[^/]*$/, `/ ${a})`)
const FALL = [[0, 0.3], [0.18, 0.17], [0.42, 0.06], [0.7, 0.014], [1, 0]]

export function lamp(c, x, y, r, color, a = 1) {
  const g = c.createRadialGradient(x, y, r * 0.6, x, y, r * 5)
  for (const [at, k] of FALL) g.addColorStop(at, faint(color, k * a))
  c.fillStyle = g
  c.fillRect(x - r * 5, y - r * 5, r * 10, r * 10)
  c.globalAlpha = a
  c.fillStyle = color
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill()
  c.globalAlpha = 1
}
export function thread(c, path, color, wide, reach = 20) {
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = color
  for (let i = 8; i > 0; i--) { c.globalAlpha = 0.012 + 0.006 * (8 - i); c.lineWidth = wide + (reach - wide) * (i / 8) ** 1.5; c.stroke(path) }
  c.globalAlpha = 1
  c.lineWidth = wide
  c.stroke(path)
  c.restore()
}
