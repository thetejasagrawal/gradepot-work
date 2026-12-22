// A button is a plain surface with a light behind it. Pointing at one turns the light up where the
// pointer is: this only says where that is, css/bar.css does the rest with a transform and an opacity.
export function startButtons() {
  let on = null
  let box = null           // where the button is, measured once as the pointer comes in
  const move = (e) => {
    box ||= on.getBoundingClientRect()
    on.style.setProperty('--x', `${Math.round(e.clientX - box.left)}px`)
    on.style.setProperty('--y', `${Math.round(e.clientY - box.top)}px`)
  }
  document.addEventListener('pointerover', (e) => {
    const btn = e.target.closest?.('.btn') || null
    if (btn === on) return
    on = btn
    box = null
    if (on) move(e)
  }, { passive: true })
  document.addEventListener('pointermove', (e) => on && move(e), { passive: true })
  addEventListener('scroll', () => { box = null }, { passive: true })
}
