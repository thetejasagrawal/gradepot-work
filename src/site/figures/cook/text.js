// Sets type the way a printer would: the whole of a .cook as one solid sheet, a piece of a .cube as columns, and the
// lines of the .cook that come forward, each letter where the page itself has put it.
const wideOf = (list) => list.reduce((a, b) => a + b, 0)

// A .cook without its line breaks. Nothing else is taken out: to a computer it is still the same file
export const solid = (raw) => raw.replace(/\s*\n\s*/g, ' ').trim()

// The words of `text` as rows that fill the box, in the largest size at which all of it fits
export function sheet(text, box, wide) {
  const words = []
  let from = 0
  for (const word of text.split(' ')) {
    words.push({ from, word, wide: wideOf([...word].map(wide)) })
    from += word.length + 1
  }
  const space = wide(' ')
  const LEAD = 1.04
  const rows = (size) => {
    const all = [[]]
    let used = 0
    for (const w of words) {
      const next = (w.wide + space) * size
      if (used + w.wide * size > box.w && used) { all.push([]); used = 0 }
      all.at(-1).push(w)
      used += next
    }
    return all
  }
  let [low, high] = [1, 40]
  for (let i = 0; i < 18; i++) {
    const size = (low + high) / 2
    if (rows(size).length * size * LEAD <= box.h) low = size
    else high = size
  }
  const size = low
  const set = rows(size)
  const step = box.h / set.length
  const letters = []
  set.forEach((row, r) => {
    const all = wideOf(row.map((w) => w.wide)) * size
    const gap = r === set.length - 1 ? space * size : (box.w - all) / Math.max(1, row.length - 1)
    let x = box.x
    for (const w of row) {
      let at = x
      ;[...w.word].forEach((char, i) => {
        letters.push({ char, index: w.from + i, x: at, y: box.y + (r + 0.5) * step, size })
        at += wide(char) * size
      })
      x += w.wide * size + gap
    }
  })
  return letters
}

// Rows of numbers in columns of 33, every figure as wide as the widest so that they stand in line
export function columns(text, { y, h, size, gap, chance }, wide) {
  const one = Math.max(...[...'0123456789'].map(wide)) * size
  const step = h / 33
  const letters = []
  let across = 0
  text.split('\n').forEach((row, n) => {
    const color = row.split(' ').map(Number)
    let x = Math.floor(n / 33) * (across + gap)
    const start = x
    const seed = chance(n + 0.5)
    for (const char of row) {
      const place = char === '.' ? wide('.') * size * 1.1 : char === ' ' ? one * 0.8 : one
      if (char !== ' ') letters.push({ char, x: x + (place - wide(char) * size) / 2, y: y + ((n % 33) + 0.5) * step, size, seed, ink: color })
      x += place
    }
    across = Math.max(across, x - start)
  })
  return { letters, wide: 33 * (across + gap) - gap }
}

// Where the page has put each letter of an element's text, from the corner of `over`
export function placed(el, over) {
  const zero = over.getBoundingClientRect()
  const size = parseFloat(getComputedStyle(el).fontSize)
  const range = document.createRange()
  const node = el.firstChild
  return [...node.data].map((char, i) => {
    range.setStart(node, i)
    range.setEnd(node, i + 1)
    const box = range.getBoundingClientRect()
    return { char, x: box.left - zero.left, y: box.top + box.height / 2 - zero.top, size }
  })
}
