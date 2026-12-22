// A cube of smooth noise, with its slope, that repeats without a seam. Made once, on the graphics card:
// 8 cells of classic gradient noise a side, scaled so it reads like the simplex noise in paint.glsl.
import source from './noise.frag?raw'
import { start, check, named } from '../gl'
import { UNITS } from './units'

const CUBE = 128
const FINER = 1.577
const CELLS = 8          // a side, in the cube for fine shapes; half as many in the one for wide ones
export const SCALE = FINER / CELLS

// Gives back [place, texture] for each cube, or null where the card cannot draw into such a texture
export function createNoise(gl, texture) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null
  const program = check(gl, start(gl, source.replace('CUBE', `${CUBE}.0`).replace('STEEP', (1.95 * FINER).toFixed(5))))
  if (!program) return null
  const fbo = gl.createFramebuffer()
  const { at } = named(gl, program)
  const make = (unit, n, levels) => {
    const tex = texture(unit, gl.TEXTURE_3D, () => gl.texStorage3D(gl.TEXTURE_3D, levels, gl.RGBA16F, CUBE, CUBE, CUBE), { min: levels > 1 ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR, wrap: gl.REPEAT })
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.useProgram(program)
    gl.viewport(0, 0, CUBE, CUBE)
    gl.uniform1i(at.uCells, n)
    for (let z = 0; z < CUBE; z++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, z)
      gl.uniform1f(at.uLayer, z)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    if (levels > 1) gl.generateMipmap(gl.TEXTURE_3D)
    return tex
  }
  const all = [[UNITS.uNoise, make(UNITS.uNoise, CELLS, 2)], [UNITS.uSwell, make(UNITS.uSwell, CELLS / 2, 1)]]
  gl.deleteFramebuffer(fbo)
  gl.deleteProgram(program)
  return all
}
