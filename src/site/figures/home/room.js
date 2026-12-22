// The home page measured on the screen it is on. A drawing shares its section with words that take more lines on one
// screen than on another, so the drawings, and the light, ask here where the words begin and end.
//   room.h          how tall a pinned section is: on a phone, the screen with the browser's own bars showing
//   room.of(name)   [top, bottom] of the words marked data-room="name", from the top of the section
const found = {}
export const room = { w: 1, h: 1, narrow: false, of: (name) => found[name] || [0, 0] }

const from = (el) => {
  let y = 0
  for (let e = el; e && !e.classList.contains('pin'); e = e.offsetParent) y += e.offsetTop
  return y
}

export function watchRoom($$, view, signal) {
  const marked = $$('[data-room]')
  const pin = marked[0].closest('.pin')
  const read = () => {
    Object.assign(room, { w: pin.clientWidth, h: pin.clientHeight, narrow: view.narrow })
    for (const el of marked) {
      const top = from(el)
      found[el.dataset.room] = [top, top + el.offsetHeight]
    }
  }
  read()
  const size = new ResizeObserver(read)
  for (const el of [pin, ...marked]) size.observe(el)
  signal.addEventListener('abort', () => size.disconnect())
}
