// On a slow graphics card, draw fewer pixels rather than fewer frames. `share` is how many of the
// screen's pixels are worked out, along each side.
const STEPS = [1, 0.84, 0.7, 0.58, 0.46, 0.36]

export function createPace() {
  const speed = { step: 0, beat: 1000 / 60, times: [], good: 0, wait: 6000, rest: 3000, held: 0, from: -1, before: 1 }
  function tell(ms) {
    if (ms > 200) { speed.times.length = 0; return }
    speed.held -= ms
    speed.times.push(ms)
    let sum = 0
    for (const t of speed.times) sum += t
    if (sum < 220 || speed.times.length < 10) return
    const sorted = speed.times.sort((a, b) => a - b)
    const usual = sorted[sorted.length >> 2]
    // the screen's own beat is the quickest steady rhythm seen so far
    if (usual < speed.beat * 0.92 && usual > 3.5) speed.beat = usual
    const late = sorted.filter((t) => t > speed.beat * 1.45).length / sorted.length
    speed.times = []
    if (speed.held > 0) return
    if (late > 0.22) {
      speed.good = 0
      // the beat of a screen hides small gains, so up to four steps are tried before asking who is to blame
      if (speed.from < 0) Object.assign(speed, { from: speed.step, before: late })
      if (speed.step - speed.from < 4 && speed.step < STEPS.length - 1) {
        speed.step = Math.min(STEPS.length - 1, speed.step + (late > 0.6 ? 2 : 1))
        speed.held = 180
      } else if (late > speed.before * 0.85) {
        // fewer pixels did not help, so the picture is not what is slow: the screen itself, or the rest of
        // the page, has a slower beat now, or stumbles now and then. That is not looked into again for a while
        Object.assign(speed, { step: speed.from, from: -1, held: usual > speed.beat * 1.3 ? 400 : (speed.rest *= 3), beat: usual })
      }
      return
    }
    speed.from = -1
    if (late < 0.04 && speed.step > 0) {
      speed.good += sum
      // sharper again only after a long calm stretch, and each time it has to wait longer
      if (speed.good > speed.wait) { speed.step--; speed.good = 0; speed.wait *= 3; speed.held = 400 }
    } else speed.good = 0
  }
  return { tell, share: () => STEPS[speed.step], slow: () => speed.step > 0, hold: (n) => { speed.step = n; speed.held = 1e9 } }
}
