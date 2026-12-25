// The desert, as numbers: heights on a square grid of samples `cell` metres
// apart, made from a seed, so the same seed always gives the same map. No
// Babylon here: this file can run in a worker or on the server later.
//
// The ground is built from layers: broad hills, a few sharp ridges, dune
// fields whose crests run across the wind, and one dry riverbed that
// meanders from one edge of the map to the other. That smooth field is then
// terraced on the hex board (src/hex.js): every hex is flat at one height,
// sand in low steps, rock in two cliff levels, the riverbed a step down, the
// front flat. Those terraces are the ground: the rules march shells against
// them and the screen draws them, so a shell hits the tile it is seen to hit.
// Craters are marks on it, not holes (see BOARD.terrace in src/cards.js).
import { BOARD } from './cards.js'
import { gridFor, centreOf, hexAt, GROUND } from './hex.js'

/** A seed from the URL: digits are taken as they are, anything else is hashed. */
export function seedFrom(text) {
  if (/^\d{1,9}$/.test(text)) return Number(text) >>> 0
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619)
  return h >>> 0
}

/** mulberry32: small, fast, and the same in every browser. */
export function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GRAD = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]]
const fade = t => t * t * t * (t * (t * 6 - 15) + 10)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** Perlin gradient noise in 2D, about -0.7..0.7, from its own shuffle. */
function noise(rand) {
  const order = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]]
  }
  const perm = new Uint8Array(512)
  for (let i = 0; i < 512; i++) perm[i] = order[i & 255]
  const g = (i, j, dx, dy) => {
    const v = GRAD[perm[perm[i] + j] & 7]
    return v[0] * dx + v[1] * dy
  }
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y)
    const xf = x - X, yf = y - Y, xi = X & 255, yi = Y & 255
    const u = fade(xf), v = fade(yf)
    return lerp(lerp(g(xi, yi, xf, yf), g(xi + 1, yi, xf - 1, yf), u),
      lerp(g(xi, yi + 1, xf, yf - 1), g(xi + 1, yi + 1, xf - 1, yf - 1), u), v)
  }
}

function fbm(n, x, y, octaves) {
  let sum = 0, amp = 1, f = 1, norm = 0
  for (let o = 0; o < octaves; o++) {
    sum += amp * n(x * f, y * f)
    norm += amp
    amp *= 0.5
    f *= 2.03
  }
  return sum / norm
}

/**
 * A new map. `size` is its width in metres, `cell` the distance between
 * samples of the smooth field the terraces come from. Returns the field
 * (`height`, metres; `marks`, two bytes a sample: riverbed and a spare 0),
 * and the board: `level`, each hex's height (metres), `tile`, what each hex
 * is (TILE: sand, rock, riverbed, front), and `ground`, the rules' ground
 * types, one letter a hex (src/hex.js).
 */
export function makeTerrain(seed, size, cell) {
  const rand = random(seed)
  const hills = noise(rand), ridges = noise(rand), dunes = noise(rand), duneWarp = noise(rand), river = noise(rand)
  const n = Math.round(size / cell) // cells per side
  const side = n + 1 // samples per side
  const height = new Float32Array(side * side)
  const marks = new Uint8Array(side * side * 2) // [riverbed, spare] per sample

  const wind = rand() * Math.PI // dune crests run across this direction
  const cw = Math.cos(wind), sw = Math.sin(wind)
  const across = rand() < 0.5 // the river crosses the map along x or along z
  const riverShift = rand() * 100

  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const x = i * cell, z = j * cell
      // broad hills, and ridgelines only where a slow mask allows them
      let h = 28 * fbm(hills, x / 900, z / 900, 4)
      const ridgeLine = 1 - Math.abs(fbm(ridges, x / 650, z / 650, 3) * 1.6)
      h += 55 * ridgeLine ** 4 * smooth(-0.05, 0.3, hills(x / 2100 + 7.3, z / 2100))
      // dunes: crests across the wind, bent by noise, in patches
      const u = (x * cw + z * sw) / 38 + 4 * duneWarp(x / 260, z / 260)
      const field = smooth(-0.1, 0.35, dunes(x / 800, z / 800))
      h += 10 * (1 - Math.abs(Math.sin(u))) ** 1.6 * field
      // the dry riverbed: a channel along a meandering line across the map
      const along = across ? x : z, off = across ? z : x
      const line = size * (0.5 + 0.28 * river(along / size * 2.2 + riverShift, 0.5) + 0.06 * river(along / 180, 3.7))
      const d = Math.abs(off - line)
      const inBed = smooth(42, 14, d) // 1 on the bed floor, 0 beyond the banks
      const floor = 22 * fbm(hills, x / 3000, z / 3000, 2) - 9 // low and smooth, so the bed runs level-ish
      h = lerp(h, Math.min(h, floor), inBed)
      height[j * side + i] = h
      marks[(j * side + i) * 2] = Math.round(255 * smooth(30, 10, d))
    }
  }
  const t = { seed, size, cell, n, side, height, marks }
  return Object.assign(t, terrace(t))
}

/** What a hex is, for drawing and for the rules' ground types. */
export const TILE = { sand: 0, rock: 1, bed: 2, front: 3 }

/** The smooth field at a point in map metres (0..size), between the samples: what the terraces are made from. */
export function fieldAt(t, x, z) {
  const fx = Math.min(Math.max(x / t.cell, 0), t.n - 1e-6), fz = Math.min(Math.max(z / t.cell, 0), t.n - 1e-6)
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j
  const h = t.height, s = t.side
  return lerp(lerp(h[j * s + i], h[j * s + i + 1], u), lerp(h[(j + 1) * s + i], h[(j + 1) * s + i + 1], u), v)
}
const bedAt = (t, x, z) => {
  const i = Math.round(Math.min(Math.max(x / t.cell, 0), t.n)), j = Math.round(Math.min(Math.max(z / t.cell, 0), t.n))
  return t.marks[(j * t.side + i) * 2] / 255
}

/**
 * The terraces, from the field: { level, tile, ground } per hex. Rock where
 * the field is steep or high (as BOARD.rock says), at one of two cliff
 * heights; the riverbed a step down; the front's band flat; sand elsewhere,
 * in BOARD.terrace.levels steps by the field's own height.
 */
export function terrace(t) {
  const g = gridFor(t.size), T = BOARD.terrace, clampX = v => Math.min(t.size, Math.max(0, v))
  const level = new Float32Array(g.count), tile = new Uint8Array(g.count)
  let lo = Infinity, hi = -Infinity
  for (const v of t.height) { if (v < lo) lo = v; if (v > hi) hi = v }
  const high = lo + BOARD.rock.height * (hi - lo), probe = g.r * 0.6
  const raw = new Float32Array(g.count), rocks = [], sands = []
  for (let i = 0; i < g.count; i++) {
    const c = centreOf(g, i), x = clampX(c.x), z = clampX(c.z), h0 = fieldAt(t, x, z)
    raw[i] = h0
    let steep = 0, bed = bedAt(t, x, z)
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3
      steep = Math.max(steep, Math.abs(fieldAt(t, clampX(x + probe * Math.cos(a)), clampX(z + probe * Math.sin(a))) - h0) / probe)
    }
    for (let u = -0.8; u <= 0.81 && bed <= 0.5; u += 0.2) for (let v = -0.8; v <= 0.81; v += 0.2) bed = Math.max(bed, bedAt(t, clampX(x + u * g.r), clampX(z + v * g.r))) // the channel is ~20 m wide: sample the hex every ~30 m
    // the riverbed is narrower than a hex: a hex is bed if the channel crosses it (its banks are steep, so before rock)
    if (Math.abs(c.x - t.size / 2) < T.front) tile[i] = TILE.front
    else if (bed > 0.5 && h0 <= high) tile[i] = TILE.bed
    else if (steep > BOARD.rock.slope || h0 > high) { tile[i] = TILE.rock; rocks.push(h0) }
    else sands.push(h0)
  }
  const cut = (list, q) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0 }
  const steps = T.levels.map(q => cut(sands, q)), rockMid = cut(rocks, 0.5)
  let ground = ''
  for (let i = 0; i < g.count; i++) {
    const k = tile[i]
    level[i] = k === TILE.rock ? (raw[i] > rockMid ? T.rock[1] : T.rock[0])
      : k === TILE.bed ? T.bed
        : k === TILE.front ? 0
          : T.sand * steps.filter(s => raw[i] >= s).length
    ground += k === TILE.rock ? GROUND.rock : GROUND.sand
  }
  return { level, tile, ground }
}

const grids = new Map()
/** A hex's drawn tile: its centre and top, in map metres (what src/tiles.js draws, and the checks compare with heightAt). */
export function tileTop(t, i) {
  let g = grids.get(t.size)
  if (!g) grids.set(t.size, g = gridFor(t.size))
  const c = centreOf(g, i)
  return { x: c.x, z: c.z, y: t.level[i], r: g.r, tile: t.tile ? t.tile[i] : TILE.sand }
}
/** The ground's height at a point in map metres (0..size): its hex's terrace. A point off the map takes the nearest hex's. */
export function heightAt(t, x, z) {
  let g = grids.get(t.size)
  if (!g) grids.set(t.size, g = gridFor(t.size))
  return t.level[hexAt(g, x, z)]
}
