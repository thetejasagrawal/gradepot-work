// The film wall's frames: one stack of pictures, fetched the first time a page is going to show the wall.
import { SPARE } from './units'

export function createWall(gl, texture, jobs, blank) {
  const sharpen = gl.getExtension('EXT_texture_filter_anisotropic')
  const reel = { asked: false, in: 0, on: false, count: 1, step: 0, tex: blank }
  function soon() {
    if (reel.asked) return
    reel.asked = true
    const go = () => load().catch(() => { /* no frames: the wall does not show */ })
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : go()), 500)
  }
  async function load() {
    const about = await fetch('/frames/wall.json').then((r) => { if (!r.ok) throw r; return r.json() })
    const k = Math.min(screen.width, screen.height) < 700 ? 0.5 : 1      // a phone shows them small
    const [w, h] = [Math.round(about.wide * k), Math.round(about.tall * k)]
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1
    const tex = texture(SPARE, gl.TEXTURE_2D_ARRAY, () => gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.SRGB8_ALPHA8, w, h, about.count), { min: gl.LINEAR_MIPMAP_LINEAR })
    if (sharpen) gl.texParameteri(gl.TEXTURE_2D_ARRAY, sharpen.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    let left = about.count
    let layer = 0
    for (const src of about.sheets) {
      const sheet = await fetch(src).then((r) => { if (!r.ok) throw r; return r.blob() }).then((b) => createImageBitmap(b))
      const here = Math.floor(sheet.width / about.wide) * Math.floor(sheet.height / about.tall)
      for (let i = 0; i < here && layer < about.count; i++) {
        const at = layer++
        const one = await createImageBitmap(sheet, (i % about.across) * about.wide, Math.floor(i / about.across) * about.tall, about.wide, about.tall, k < 1 ? { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' } : {})
        jobs.push(() => {
          gl.activeTexture(gl.TEXTURE0 + SPARE)
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex)
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, at, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, one)
          one.close()
          if (--left) return true
          jobs.push(() => {
            gl.activeTexture(gl.TEXTURE0 + SPARE)
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex)
            gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
            Object.assign(reel, { tex, count: about.count, step: about.step, on: true })
            return true
          })
          return true
        })
      }
      sheet.close()
    }
  }
  return { reel, soon, busy: () => reel.asked && reel.in < 1 }
}
