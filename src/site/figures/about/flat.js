// The About page's prints where there is no WebGL: each is two pictures, the color one over the black-and-white one, and
// the drawing of the light is made once. Has the same draw() as print.js, and shows as much of a scene as opacity can.
export function createFlat(stage) {
  const frames = new Map()
  const wave = document.createElement('canvas')
  let on = []
  stage.classList.add('is-flat')
  stage.append(wave)

  // every point of the picture as high as it is bright, black at the bottom and white at the top
  function measure(image) {
    const [w, h] = [320, 180]
    const small = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d')
    small.drawImage(image, 0, 0, w, h)
    const { data } = small.getImageData(0, 0, w, h)
    const out = Object.assign(wave, { width: w, height: h }).getContext('2d')
    out.globalCompositeOperation = 'lighter'
    for (let i = 0; i < data.length; i += 4) {
      const rgb = data.subarray(i, i + 3)
      const tone = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
      const [r, g, b] = Array.from(rgb, (v) => 30 + tone + (v - tone) * 2.4)      // as much stronger as in light.js
      out.fillStyle = `rgb(${r} ${g} ${b} / 0.3)`
      out.fillRect((i / 4) % w, (1 - tone / 255) * (h - 1), 1, 1)
    }
  }

  return {
    size() {},
    load(name, from, then) {
      if (frames.has(name)) return
      const pair = [from.silver, from.color].map((src) => Object.assign(new Image(), { src, alt: '' }))
      frames.set(name, pair)
      stage.prepend(...pair)
      if (name === 'desk') pair[1].addEventListener('load', () => measure(pair[1]), { once: true })
      then()
    },
    ready: (name) => frames.has(name),
    forget() {
      for (const pair of frames.values()) pair.forEach((img) => img.remove())
      frames.clear()
    },
    draw(name, dpr, scene) {
      const next = frames.get(name) || []
      if (on !== next) on.forEach((img) => { img.style.opacity = 0 })
      on = next
      const much = scene.open * scene.there
      on.forEach((img, i) => { img.style.opacity = i ? much * scene.color : much })
      wave.style.opacity = scene.light?.on || 0
      // with nothing to show, the light behind it is seen
      stage.style.opacity = Math.min(1, scene.open * 3)
      if (scene.light) {
        const [x, y, w, h] = scene.light.place
        Object.assign(wave.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
      }
    },
    end() {},
  }
}
