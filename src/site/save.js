// Hands a file to the visitor: a recipe's text, or a picture
export function save(name, what) {
  const href = URL.createObjectURL(what instanceof Blob ? what : new Blob([what], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(href), 5000)       // some browsers read it a moment later
}
