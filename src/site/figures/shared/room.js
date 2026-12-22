// How much room the words leave a drawing, on a screen held upright. In the page's HTML the words over a drawing carry
// data-head="its name" and the words under it data-foot="its name"; `desk.room[name]` is then the first and the last
// pixel that is free between them. `desk` is the size of a pinned section, which on a phone is the screen with the
// browser's own bars out: what stands on it does not jump when they go. Used by Science and Research.
export const newDesk = () => ({ w: 1, h: 1, narrow: false, room: {} })

const TOP = 80, FOOT = 14          // under the bar, and over the edge of the screen
const GAP = 8

// Fills in `desk`, now and whenever the size of anything changes; `changed` is called after that. Gives back a way to ask for it
export function keepRoom(desk, { $$, sheet, view, signal, changed }) {
  function measure() {
    const h = sheet.clientHeight || view.h, room = {}
    for (const el of $$('[data-head], [data-foot]')) {
      let y = 0
      for (let e = el; e && !e.classList.contains('pin'); e = e.offsetParent) y += e.offsetTop
      const free = (name) => (room[name] ||= [TOP, h - FOOT])
      for (const name of (el.dataset.head || '').split(' ')) if (name) { const r = free(name); r[0] = Math.max(r[0], y + el.offsetHeight + GAP) }
      for (const name of (el.dataset.foot || '').split(' ')) if (name) { const r = free(name); r[1] = Math.min(r[1], y - GAP) }
    }
    Object.assign(desk, { w: view.w, h, narrow: view.narrow, room })
    changed?.()
  }
  measure()
  document.fonts?.ready.then(() => signal.aborted || measure())
  addEventListener('resize', measure, { signal })
  return measure
}

// A globe in the middle of a room: at most `most` across its radius, and `tall` radii of the room to either side
export const inRoom = (desk, [a, z], most, tall) => ({ x: desk.w / 2, y: (a + z) / 2, r: Math.max(40, Math.min(most, (z - a) / 2 / tall)) })
