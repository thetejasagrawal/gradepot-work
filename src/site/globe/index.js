// The light. A page decides what it is doing (its keys, read by track.js); this only paints it, and keeps it quick:
// a few programs made ahead of time (programs.js), everything large sent to the graphics card in small pieces
// (uploads.js), and fewer pixels when the card cannot keep up with the screen (pace.js).
import finishing from './finish.frag?raw'
import { start, textures } from '../gl'
import { UNITS, SPARE } from './units'
import { createNoise } from './noise'
import { createPrograms, needs, worth, smallest, WALL, BEAM } from './programs'
import { createUploads } from './uploads'
import { createWall } from './wall'
import { createPace } from './pace'
import { createStir } from './stir'
import { word, known } from '../words'
import { SIZE, TABLES } from '../tables'
import { ahead } from '../track'

// state name -> uniform, for everything that is one number
const PLAIN = { flow: 'uFlow', swirl: 'uSwirl', square: 'uSquare', pale: 'uPale', lit: 'uLit', air: 'uAir', table: 'uTable', held: 'uHeld', ev: 'uEV', color: 'uColor', rgb: 'uRGB', grain: 'uGrain', plate: 'uPlate', dye: 'uDye', turn: 'uTurn', graded: 'uGraded', keep: 'uKeep', band: 'uBand', dim: 'uDim', shade: 'uShade', photo: 'uPhoto', eclipse: 'uEclipse', water: 'uWater', neon: 'uNeon', pastel: 'uPastel', print: 'uPrint', pixels: 'uPixels', film: 'uFilm', wall: 'uWall', wallDim: 'uWallDim', reel: 'uReel', hid: 'uHid' }
const MAX_PIXELS = 7.8e6            // a 16 inch MacBook at full sharpness

export function createGlobe(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' })
  if (!gl) return null
  gl.bindVertexArray(gl.createVertexArray())
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  const texture = textures(gl)
  const noise = createNoise(gl, texture)
  const programs = createPrograms(gl, noise)
  const uploads = createUploads(gl, texture)
  const pace = createPace()

  // ---- What it reads
  const none = { tex: texture(1, gl.TEXTURE_2D, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 16, 24, 255]))), size: [16, 9] }
  const nothing = { tex: texture(3, gl.TEXTURE_2D, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array([9, 9, 9, 0]))), size: [1, 1], tall: 0.35, deep: 0.04, stroke: 0.04, glyphs: [] }
  texture(UNITS.uTables, gl.TEXTURE_3D, () => gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, SIZE, SIZE, SIZE * TABLES, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(SIZE ** 3 * TABLES * 3)))
  texture(UNITS.uChance, gl.TEXTURE_2D, () => {
    const dice = new Uint8Array(256 * 256 * 4)
    for (let i = 0; i < dice.length; i += 65536) crypto.getRandomValues(dice.subarray(i, i + 65536))
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, dice)
  }, { min: gl.NEAREST, mag: gl.NEAREST, wrap: gl.REPEAT })
  const blank = texture(UNITS.uFrame, gl.TEXTURE_2D_ARRAY, () => gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)))
  const photos = []
  const words = {}
  const film = createWall(gl, texture, uploads.jobs, blank)
  const { reel } = film

  // ---- The size of things, and how sharp
  const view = { w: 0, h: 0, narrow: false }
  const small = { tex: null, fbo: gl.createFramebuffer(), w: 0, h: 0 }
  const finish = { program: start(gl, finishing), state: 'asked' }
  let saving = null
  let stir = null             // only the page where paint is stirred ever makes it
  // Is there more than one of the screen's pixels to a point? Only then is it worth drawing fewer
  const dense = () => canvas.width / Math.max(1, view.w) > 1.4

  function resize() {
    const [w0, h0] = [canvas.width, canvas.height]
    const width = (view.w = canvas.clientWidth)
    const height = (view.h = canvas.clientHeight)
    view.narrow = width / height < 0.95
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const fit = Math.min(dpr, Math.sqrt(MAX_PIXELS / Math.max(1, width * height)))
    const w = Math.max(1, Math.round(width * fit))
    const h = Math.max(1, Math.round(height * fit))
    if (w !== w0) canvas.width = w
    if (h !== h0) canvas.height = h
    if (small.w !== w || small.h !== h) {
      if (small.tex) gl.deleteTexture(small.tex)
      small.w = w
      small.h = h
      small.tex = null
    }
    stir?.resize(width / Math.max(1, height))
  }
  function smallPicture() {
    if (small.tex) return small.fbo
    small.tex = texture(UNITS.uSmall, gl.TEXTURE_2D, () => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, small.w, small.h))
    gl.bindFramebuffer(gl.FRAMEBUFFER, small.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small.tex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return small.fbo
  }

  // ---- One frame
  let seed = 0
  let lastFlow = 0
  let still = 0
  let lastTime = performance.now()
  let used = null
  const shown = { share: 0 }
  let listed = null
  function draw(s, spoon) {
    const now = performance.now()
    const passed = Math.min(100, now - lastTime)
    lastTime = now
    programs.plan(ahead.list, view, canvas.width, dense(), pace.slow())
    if (ahead.list !== listed && (listed = ahead.list)?.some((k) => k.wall > 0 || k.reel > 0)) film.soon()
    uploads.pump()
    if (spoon && !stir) { stir = createStir(gl); stir?.resize(view.w / Math.max(1, view.h)) }
    if (stir && spoon) stir.step(spoon.dt, spoon)
    if (reel.on) reel.in = Math.min(1, reel.in + passed / 1700)
    else if (s.wall > 0 || s.reel > 0) film.soon()

    let mask = needs(s) | (s.square > 0 && s.h < view.h * 0.08 ? BEAM : 0)
    if (mask & WALL && !reel.on) mask &= ~WALL
    const a = photos[s.pics[0]]
    const across = s.photo > 0.001 && s.word < 0.001 ? s.w * 2 * (canvas.width / view.w) : canvas.width
    let share = (dense() ? worth(s, across, a) : 1) * pace.share()
    if (share > 0.96) share = 1
    // from one sharpness to another over a few frames, so nothing is seen to change
    shown.share = share = Math.abs(share - shown.share) < 0.02 || !shown.share ? share : shown.share + Math.sign(share - shown.share) * 0.02
    let low = share < 1
    // is anything moving? What takes the graphics card a moment is kept for when nothing is
    still = Math.abs(s.flow - lastFlow) < 0.0045 ? still + 1 : 0
    if (s.flow !== lastFlow) seed = (Math.floor(now / 42) * 17.31) % 511
    lastFlow = s.flow
    const right = programs.ask(smallest(mask), low)
    let p = programs.best(mask, low)
    if (!p || still > 4) programs.arrive(right, still > 4)
    p ||= programs.best(mask, low)
    if (low && !programs.look(finish)) { low = false; p = programs.best(mask, false) }
    if (!p) { p = programs.best(mask, !low) || programs.nearest(mask); if (p) low = p.small }
    if (!p || (low && finish.state !== 'made')) return
    if (low && share === 1) share = 0.999
    if (still > 12 && programs.warm(smallPicture)) still = 6
    paintOne(p, s, spoon, low, low ? share : 1)
    if (saving) { canvas.toBlob(saving, 'image/png'); saving = null }
    used = p
  }

  function paintOne(p, s, spoon, low, share) {
    const W = low ? Math.max(1, Math.round(canvas.width * share)) : canvas.width
    const H = low ? Math.max(1, Math.round(canvas.height * share)) : canvas.height
    const k = W / view.w
    const at = p.at
    const bind = (unit, tex, target = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, tex) }
    gl.useProgram(p.program)
    p.warm = true
    if (low) gl.bindFramebuffer(gl.FRAMEBUFFER, smallPicture())
    gl.viewport(0, 0, W, H)
    gl.uniform2f(at.uRes, W, H)
    gl.uniform3f(at.uBall, s.x * k, s.y * k, s.r * k)
    gl.uniform3f(at.uBox, s.w * k, s.h * k, Math.min(s.c, s.w, s.h) * k)
    gl.uniform3f(at.uIris, (s.irisX || 0) * k, (s.irisY || 0) * k, (s.iris || 0) * k)
    gl.uniform3fv(at.uPal, s.palette)
    gl.uniform3fv(at.uGround, s.back)
    const spread = s.spread                                // one ground giving way to another, on the way to another page
    gl.uniform2f(at.uSpread, spread ? spread.t : 1, spread?.closing ? 1 : 0)
    if (spread) {
      gl.uniform3fv(at.uGroundWas, spread.from)
      gl.uniform2f(at.uPaleWas, ...spread.pale)
    }
    const l = Math.hypot(...s.light)
    gl.uniform3f(at.uLight, s.light[0] / l, s.light[1] / l, s.light[2] / l)
    gl.uniform2f(at.uMood, s.mood[0], s.mood[1])
    gl.uniform3f(at.uLooks, s.looks[0], s.looks[1], s.looks[2])
    const a = photos[s.pics[0]] || none
    const b = photos[s.pics[1]] || a
    bind(UNITS.uPicture, a.tex)
    bind(UNITS.uPictureB, b.tex)
    gl.uniform2f(at.uPhotoSize, ...a.size)
    gl.uniform2f(at.uPhotoSizeB, ...b.size)
    gl.uniform1f(at.uPhotoMix, s.pics[0] === s.pics[1] ? 0 : s.pics[2])
    for (const name in PLAIN) if (at[PLAIN[name]]) gl.uniform1f(at[PLAIN[name]], s[name] || 0)
    gl.uniform3fv(at.uTint, s.tint)
    gl.uniform1f(at.uSeed, seed)
    gl.uniform1f(at.uGrainSize, Math.max(2.2, s.grainSize * k))
    gl.uniform2f(at.uUnit, Math.min(Math.max(s.iris || Math.min(s.w, s.h), view.h * 0.34), view.h * 0.62) * k, view.h * 0.62 * k)
    gl.uniform4f(at.uFrames, reel.count, reel.step, reel.in * reel.in * (3 - 2 * reel.in), 0)
    bind(UNITS.uFrame, reel.tex, gl.TEXTURE_2D_ARRAY)
    if (noise) for (const [unit, tex] of noise) bind(unit, tex, gl.TEXTURE_3D)

    const [from, to, t] = s.words
    const wa = words[from]
    const wb = words[to] || wa
    gl.uniform4f(at.uWord, s.wordX * k, s.wordY * k, wa ? s.word : 0, s.flood * Math.hypot(view.w, view.h) * 0.62 * k)
    const one = wa || nothing
    const two = wb || nothing
    bind(UNITS.uWordA, one.tex)
    bind(UNITS.uWordB, two.tex)
    const fit = (m) => Math.min(s.wordW, s.wordH / m.tall) * k
    gl.uniform3f(at.uWide, fit(one), fit(two), from === to ? 0 : t)
    gl.uniform4f(at.uField, ...one.size, ...two.size)
    gl.uniform2f(at.uDeep, one.stroke, one.tall)
    if (at.uGlyph) {
      for (let i = 0; i < 6; i++) glyphs.set(one.glyphs[i] || [9, 9, 0, 0], i * 4)
      gl.uniform4fv(at.uGlyph, glyphs)
      gl.uniform1i(at.uGlyphs, Math.min(6, one.glyphs.length))
    }
    bind(UNITS.uStir, stir ? stir.texture() : none.tex)
    gl.uniform1f(at.uWet, stir && spoon ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!low) return
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.useProgram(finish.program)
    gl.viewport(0, 0, canvas.width, canvas.height)
    bind(UNITS.uSmall, small.tex)
    gl.uniform2f(finish.at.uRes, canvas.width, canvas.height)
    gl.uniform2f(finish.at.uUsed, W / small.w, H / small.h)
    gl.uniform2f(finish.at.uTexel, 1 / small.w, 1 / small.h)
    gl.uniform1f(finish.at.uMore, canvas.width / W)
    gl.uniform1f(finish.at.uSeed, seed)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const glyphs = new Float32Array(24)

  const latest = []
  const api = {
    canvas,
    draw,
    pace: pace.tell,
    resize,
    size: () => [view.w, view.h],
    setTables(bytes) {
      gl.activeTexture(gl.TEXTURE0)
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, SIZE, SIZE, SIZE * TABLES, 0, gl.RGB, gl.UNSIGNED_BYTE, bytes)
    },
    setPhoto(image, slot = 0) {
      latest[slot] = image
      uploads.send(image, (photo) => {
        if (latest[slot] !== image) { gl.deleteTexture(photo.tex); return }
        if (photos[slot]) gl.deleteTexture(photos[slot].tex)
        photos[slot] = photo
      })
    },
    // The picture as it is drawn next, as a PNG
    save: () => new Promise((done) => { saving = done }),
    async setWord(text) {
      const m = await word(text)
      if (words[text]) return
      const tex = texture(SPARE, gl.TEXTURE_2D, () => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, m.w, m.h))
      let y = 0
      uploads.jobs.push(() => {
        const n = Math.min(160, m.h - y)
        gl.activeTexture(gl.TEXTURE0 + SPARE)
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, m.w, n, gl.RGBA, gl.HALF_FLOAT, m.field, y * m.w * 4)
        y += n
        if (y < m.h) return false
        words[text] = { ...known[text], tex }
        return true
      })
    },
    // For checking
    busy: () => uploads.jobs.length > 0 || programs.busy() || film.busy(),
    about: () => `kind ${used?.kind} share ${shown.share.toFixed(2)} programs ${programs.size()} longest job ${uploads.longest().toFixed(1)} ms`,
    step: pace.hold,
  }
  return api
}
