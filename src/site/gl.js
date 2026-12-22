// What every drawing of ours needs from the graphics card, in one place.
//
//   const kit = await programs(gl, { dots: [vertex, fragment], screen: fragment }, signal)
//   gl.useProgram(kit.dots.p); gl.uniform1f(kit.dots.at.uTime, now)
//
// The card makes its programs side by side, and nobody waits for it: asked too early, it would hold the whole page
// still until it is done, which can take a second on a first visit.
const SCREEN = '#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.0-1.0,0,1);}'
const frame = () => new Promise(requestAnimationFrame)

function shader(gl, type, text) {
  const s = gl.createShader(type)
  gl.shaderSource(s, text)
  gl.compileShader(s)
  return s
}
// Sets a program going. A fragment shader alone is drawn over the whole screen, as one triangle
export function start(gl, text) {
  const [vertex, fragment] = Array.isArray(text) ? text : [SCREEN, text]
  const program = gl.createProgram()
  program.parts = [shader(gl, gl.VERTEX_SHADER, vertex), shader(gl, gl.FRAGMENT_SHADER, fragment)]
  for (const s of program.parts) gl.attachShader(program, s)
  gl.linkProgram(program)
  return program
}
// Is it done? Only to be asked when a wait does no harm, or when made() says so
export function check(gl, program) {
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program
  if (!gl.isContextLost()) console.error('Shader:', program.parts.map((s) => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(program))
  return null
}
const sideBySide = (gl) => gl.getExtension('KHR_parallel_shader_compile')
export const made = (gl, program) => { const ext = sideBySide(gl); return !ext || gl.getProgramParameter(program, ext.COMPLETION_STATUS_KHR) }

// Where each of a program's settings is, by name
export function named(gl, p) {
  const at = {}
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const name = gl.getActiveUniform(p, i).name.replace('[0]', '')
    at[name] = gl.getUniformLocation(p, name)
  }
  return { p, at }
}

// All of a drawing's programs, once they are ready. Null if one fails, or if the page has been left meanwhile
export async function programs(gl, texts, signal) {
  const going = Object.entries(texts).map(([name, text]) => [name, start(gl, text)])
  do await frame()
  while (!signal?.aborted && !going.every(([, p]) => made(gl, p)))
  if (signal?.aborted || !going.every(([, p]) => check(gl, p))) return null
  return Object.fromEntries(going.map(([name, p]) => [name, named(gl, p)]))
}

// Makes a texture in place number `unit`: put() fills it, how says how it is read
export const textures = (gl) => (unit, target, put, { min = gl.LINEAR, mag = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE } = {}) => {
  const tex = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(target, tex)
  put()
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min)
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag)
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap)
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap)
  if (target !== gl.TEXTURE_2D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, wrap)
  return tex
}
