// Everything large goes to the graphics card in small pieces, one with each frame, so that no frame waits for it.
import { SPARE } from './units'

export function createUploads(gl, texture) {
  const jobs = []
  let longest = 0
  function pump() {
    if (!jobs.length) return
    const until = performance.now() + 1.2
    do { const t = performance.now(), job = jobs[0]; if (job()) jobs.shift(); longest = Math.max(longest, performance.now() - t) } while (jobs.length && performance.now() < until)
  }

  // Sends a picture in strips, one with each frame, then makes its smaller copies, then shows it
  function send(image, done) {
    const w = image.naturalWidth || image.width
    const h = image.naturalHeight || image.height
    const rows = Math.max(16, Math.ceil(700000 / w))
    const tex = texture(SPARE, gl.TEXTURE_2D, () => gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h), { min: gl.LINEAR_MIPMAP_LINEAR })
    let y = 0
    jobs.push(() => {
      gl.activeTexture(gl.TEXTURE0 + SPARE)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      if (y < h) {
        const n = Math.min(rows, h - y)
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
        y += n
        return false
      }
      gl.generateMipmap(gl.TEXTURE_2D)
      done({ tex, size: [w, h] })
      return true
    })
  }
  return { jobs, pump, send, longest: () => longest }
}
