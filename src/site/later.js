// Work a page does not need in its first second. It waits until the light has arrived, and is then done in pieces
// between frames, so that opening a page or scrolling it is never held up. `settled` and `signal` come from site.js:
// kept when the light is there, and raised when the page is left.

// const soon = queue(settled, signal); await soon()      kept on a frame of its own, in the order asked
export function queue(settled, signal) {
  let last = settled
  const frame = () => new Promise((go) => requestAnimationFrame(() => { if (!signal.aborted) go() }))
  return () => (last = last.then(frame))
}

// Kept when the page's light has arrived and the section is at most `screens` screens away
export const nearing = (section, { settled, signal, screens = 2 }) => settled.then(() => new Promise((go) => {
  if (signal.aborted) return
  const look = new IntersectionObserver((list) => { if (list.some((it) => it.isIntersecting)) { look.disconnect(); go() } }, { rootMargin: `${screens * 100}% 0px` })
  look.observe(section)
  signal.addEventListener('abort', () => look.disconnect())
}))

// const rest = pieces(signal)
// for (...) { work; if (i % 64 === 63 && !(await rest())) return }      goes on at once until its 5 ms are used up,
// then after the next frame has been drawn. False when the page has been left. Where frames are slow anyway, a piece
// is longer, or it would never be done
export function pieces(signal) {
  let until = 0
  return async () => {
    if (performance.now() >= until) {
      const t = performance.now()
      await new Promise((go) => requestAnimationFrame(() => setTimeout(go)))
      const now = performance.now()
      until = now + Math.min(12, Math.max(5, (now - t) * 0.4))
    }
    return !signal.aborted
  }
}
