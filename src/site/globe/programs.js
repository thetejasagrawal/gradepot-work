// The programs made out of globe.frag. Each knows only some of what the light can become, which makes it quicker.
// They are made off the page's own thread, the one that is needed first, and warmed up while nothing moves.
import source from './globe.frag?raw'
import paint from './paint.glsl?raw'
import { start, check, made, named } from '../gl'
import { UNITS } from './units'
import { SCALE } from './noise'
import { SIZE, TABLES } from '../tables'
import { clamp } from '../track'

const SWITCHES = ['WORD', 'PAINTS', 'STORY', 'PICTURE', 'WALL', 'BEAM']
export const [WORD, PAINTS, STORY, PICTURE, WALL, BEAM] = SWITCHES.map((_, i) => 1 << i)
const ALL = (1 << SWITCHES.length) - 1
const KINDS = [0, WALL, PICTURE, BEAM, PICTURE | BEAM, PAINTS, WORD | PAINTS, STORY, WORD | PAINTS | PICTURE | WALL, ALL]
// What a state needs, out of those
export const needs = (s) => (s.word > 0.001 ? WORD : 0)
  | (s.water > 0.001 || s.neon > 0.001 || s.pastel > 0.001 || s.print > 0.001 || s.pixels > 0.001 ? PAINTS : 0)
  | (s.keep > 0.001 || s.rgb > 0.001 || s.grain > 0.001 || s.plate > 0.001 || s.dye < 2.999 || s.turn > 0.001 || s.table > 0.001 || s.graded > 0.001 || s.mood?.[0] || s.mood?.[1] ? STORY : 0)
  | (s.photo > 0.001 || s.film > 0.001 ? PICTURE : 0)
  | (s.wall > 0.001 || (s.reel > 0.001 && s.film > 0.001) ? WALL : 0)
// How many of the screen's pixels are worth working out, along each side. Light is soft, so three quarters
// of them do (its edge and its grain are always drawn at full size, by finish.frag); squares and dots need nearly
// all of them; a photograph needs no more than it has itself
const LIGHT = 0.73
const FINE = 0.88
export const worth = (s, wide, photo) => (s.pixels > 0.001 || s.print > 0.001 || s.turn > 0.001 ? FINE
  : s.grain > 0.001 ? LIGHT : s.photo > 0.001 || s.film > 0.001 || s.plate > 0.001 ? (s.reel > 0.5 ? FINE : photo ? clamp((photo.size[0] * 1.05) / wide, LIGHT, 1) : 0.95)
  : LIGHT)
const count = (n) => { let c = 0; for (; n; n &= n - 1) c++; return c }
export const smallest = (mask) => KINDS.filter((k) => (k & mask) === mask).sort((a, b) => count(a) - count(b))[0]

export function createPrograms(gl, noise) {
  const programs = new Map()
  const body = source.replace(/^#version.*\n/, '').replace('#include paint\n', paint).replace('N = 17.0, TABLES = 12.0', `N = ${SIZE}.0, TABLES = ${TABLES}.0`)
  function ask(kind, small) {
    const id = kind + (small ? 1000 : 0)
    if (!programs.has(id)) {
      const lines = SWITCHES.map((n, i) => `#define ${n} ${(kind >> i) & 1}`)
      const text = ['#version 300 es', ...lines, `#define SMALL ${small ? 1 : 0}`, noise ? `#define NOISE_CUBE ${SCALE.toFixed(6)}` : '', body].join('\n')
      programs.set(id, { kind, small, program: start(gl, text), state: 'asked', at: null })
    }
    return programs.get(id)
  }
  let broken = 0
  function look(p) {
    if (p.state !== 'asked') return p.state !== 'broken'
    if (!made(gl, p.program)) return false
    if (!check(gl, p.program)) {
      p.state = 'broken'
      if (++broken > 2) document.documentElement.classList.add('no-globe')
      return false
    }
    p.at = named(gl, p.program).at
    gl.useProgram(p.program)
    for (const n in UNITS) if (p.at[n]) gl.uniform1i(p.at[n], UNITS[n])
    p.state = 'made'
    return true
  }
  // The quickest program that can show all of this and is already made
  function best(mask, small) {
    let found = null
    for (const p of programs.values()) {
      if (p.small !== small || (p.kind & mask) !== mask || p.state !== 'made') continue
      if (!found || count(p.kind) < count(found.kind)) found = p
    }
    return found
  }
  // Or, while the right one is still being made, the one that leaves out least
  function nearest(mask) {
    let found = null
    for (const p of programs.values()) if (p.state === 'made' && (!found || count(mask & ~p.kind) < count(mask & ~found.kind))) found = p
    return found
  }
  // What this page will need, nearest first; asked for while nothing moves
  let listed = null
  let wanted = []
  let others = []
  function plan(list, view, wide, dense, slow) {
    if (list === listed || !list) return
    listed = list
    const all = []
    const want = (mask, sharp) => { for (const x of [[smallest(mask), !sharp && dense], [smallest(mask), dense || slow]]) if (!all.some((y) => y[0] === x[0] && y[1] === x[1])) all.push(x) }
    const each = listed.map((k) => { const p = k.place(view); return needs(k) | (p.square && p.h < view.h * 0.08 ? BEAM : 0) })
    listed.forEach((k, i) => {
      const sharp = worth(k, wide) === 1
      want(each[i], sharp)
      if (i + 1 < listed.length) want(each[i] | each[i + 1], sharp || worth(listed[i + 1], wide) === 1)
    })
    const asked = ([kind, low]) => programs.has(kind + (low ? 1000 : 0))
    wanted = all.filter((one) => !asked(one))
    others = navigator.connection?.saveData ? [] : KINDS.filter((k) => k !== ALL).map((k) => [k, dense || slow]).filter((one) => !asked(one) && !wanted.some((w) => w.join() === one.join()))
  }
  // The first drawing with a program costs far more than the rest, so it is done here, on one pixel that is
  // painted over at once
  function warm(target) {
    const cold = [...programs.values()].find((p) => p.state === 'made' && !p.warm && look(p))
    if (cold) {
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(0, 0, 1, 1)
      gl.useProgram(cold.program)
      if (cold.small) gl.bindFramebuffer(gl.FRAMEBUFFER, target())
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.disable(gl.SCISSOR_TEST)
      cold.warm = true
      return true
    }
    if ([...programs.values()].some((p) => p.state === 'asked')) return false
    // this page's first, then, for as long as nobody does anything, what the other pages will want
    const next = wanted.shift() || others.shift()
    if (next) ask(...next)
    return false
  }
  const making = () => [...programs.values()].some((p) => p.state === 'asked')
  // Something was drawn while a better program was on its way: is it here?
  const arrive = (first, all) => { for (const p of programs.values()) if ((p === first || all) && p.state === 'asked' && look(p)) return }
  return { ask, look, best, nearest, plan, warm, arrive, making, busy: () => making() || wanted.length > 0, size: () => programs.size }
}
