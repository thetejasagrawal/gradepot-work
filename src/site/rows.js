import { clamp } from './track'

// A list whose rows are read one at a time as the section scrolls; clicking a row goes to it.
// Returns a reader giving the row being read (-1 before the first) and how far through it we are.
export function rows(ctx, id, buttons, first, each) {
  buttons.forEach((b, k) => b.addEventListener('click', () => {
    const [a, z] = ctx.spans[id]
    ctx.goTo(a + (z - a) * (first + each * (k + 0.62)))
  }))
  let shown = -2
  return () => {
    const f = (ctx.through(id) - first) / each
    const i = clamp(Math.floor(f), -1, buttons.length - 1)
    if (i !== shown) {
      shown = i
      buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)))
    }
    return [i, clamp(f - i)]
  }
}
