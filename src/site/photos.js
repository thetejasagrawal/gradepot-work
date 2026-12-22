// Pictures for the light. They are fetched and decoded away from the page's own work, so scrolling never waits for one.
const photos = new Map()
export function loadPhoto(src) {
  if (!photos.has(src)) {
    photos.set(src, fetch(src).then((r) => { if (!r.ok) throw new Error(src); return r.blob() }).then((b) => createImageBitmap(b)).catch((e) => { photos.delete(src); throw e }))
  }
  return photos.get(src)
}

// The places on the graphics card that a page's pictures go to, first to last. A name is a full path, or a file in /landing.
export function createPlaces(globe) {
  const called = []
  let free = Promise.resolve()
  const put = (i, name, image) => { if (called[i] === name) globe?.setPhoto(image, i) }
  return {
    use: (names) => names.map(async (name, i) => {
      if (called[i] === name) return
      called[i] = name
      const image = await loadPhoto(name.startsWith('/') ? name : `/landing/${name}.webp`)
      await free
      put(i, name, image)          // the globe sends them to the card in strips, one after another
    }),
    // a picture that is not a file of ours, such as the visitor's own
    show(image, i = 0) {
      called[i] = image
      put(i, image, image)
    },
    // the page being left is still showing its own for this long
    keep(ms) { free = new Promise((done) => setTimeout(done, ms)) },
  }
}
