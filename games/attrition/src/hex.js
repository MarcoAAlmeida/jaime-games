// The hex board: a grid over the whole map that records the ground's type,
// where things stand, and what each side has uncovered (see "Slice 5,
// decided" in the concept). Ballistics, sensors, speeds and ranges stay in
// metres; this only says which hex a point is in, and back.
//
// The hexes stand pointy side up, BOARD.tile metres across their flats from
// west to east, so a 10 km map is 40 hexes across. Rows run along z (north),
// 1.5 corner radii apart, and every odd row is shifted half a hex east
// ("odd-r" offset). A hex is named by its index, row * cols + col. Map metres
// as everywhere in the rules: x and z from 0 to the map's size.
// No Babylon and no DOM.
import { BOARD } from './cards.js'
import { heightAt } from './terrain.js'

const SQRT3 = Math.sqrt(3)

/** The grid's shape for a map `size`: { size, w, r, cols, rows, count }. */
export function gridFor(size) {
  const w = BOARD.tile, r = w / SQRT3
  const cols = Math.ceil(size / w), rows = Math.floor((size - r) / (1.5 * r)) + 2
  return { size, w, r, cols, rows, count: cols * rows }
}

/** A hex's centre, in map metres. */
export function centreOf(g, index) {
  const row = Math.floor(index / g.cols), col = index % g.cols
  return { x: g.w * (col + 0.5 * (row & 1)) + g.w / 2, z: g.r + row * 1.5 * g.r }
}

const toOffset = (q, r) => ({ col: q + (r - (r & 1)) / 2, row: r })
const toAxial = (col, row) => ({ q: col - (row - (row & 1)) / 2, r: row })
function roundAxial(q, r) {
  const s = -q - r
  let rq = Math.round(q), rr = Math.round(r)
  const rs = Math.round(s), dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s)
  if (dq > dr && dq > ds) rq = -rr - rs
  else if (dr > ds) rr = -rq - rs
  return { q: rq, r: rr }
}

/** The hex a point is in (one on the edge goes to the nearest hex inside the grid). */
export function hexAt(g, x, z) {
  const px = x - g.w / 2, pz = z - g.r
  const a = roundAxial((SQRT3 / 3 * px - pz / 3) / g.r, (2 / 3 * pz) / g.r)
  let { col, row } = toOffset(a.q, a.r)
  row = Math.min(g.rows - 1, Math.max(0, row)); col = Math.min(g.cols - 1, Math.max(0, col))
  return row * g.cols + col
}

/** The hexes next to one, inside the grid. */
export function neighbours(g, index) {
  const row = Math.floor(index / g.cols), col = index % g.cols, a = toAxial(col, row), out = []
  for (const [dq, dr] of [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]) {
    const o = toOffset(a.q + dq, a.r + dr)
    if (o.col >= 0 && o.col < g.cols && o.row >= 0 && o.row < g.rows) out.push(o.row * g.cols + o.col)
  }
  return out
}

/** Hexes between two, counting steps from one to the next. */
export function hexDistance(g, i, j) {
  const a = toAxial(i % g.cols, Math.floor(i / g.cols)), b = toAxial(j % g.cols, Math.floor(j / g.cols))
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2
}

/** Every hex whose centre lies within `radius` metres of a point. */
export function hexesWithin(g, x, z, radius) {
  const out = [], rows0 = Math.max(0, Math.floor((z - radius - g.r) / (1.5 * g.r))), rows1 = Math.min(g.rows - 1, Math.ceil((z + radius - g.r) / (1.5 * g.r)))
  const cols0 = Math.max(0, Math.floor((x - radius) / g.w) - 1), cols1 = Math.min(g.cols - 1, Math.ceil((x + radius) / g.w))
  for (let row = rows0; row <= rows1; row++) for (let col = cols0; col <= cols1; col++) {
    const i = row * g.cols + col, c = centreOf(g, i)
    if ((c.x - x) ** 2 + (c.z - z) ** 2 <= radius * radius) out.push(i)
  }
  return out
}

export const GROUND = { sand: 's', rock: 'r' }
/**
 * The ground's type in every hex, from the terrain as it is made (before any
 * crater): rock where it is steep or high, sand elsewhere. A string, one
 * letter per hex ('s' or 'r'), so a match can keep it and a view carry it.
 */
export function groundOf(terrain) {
  const g = gridFor(terrain.size), h = terrain.height
  let lo = Infinity, hi = -Infinity
  for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v }
  const high = lo + BOARD.rock.height * (hi - lo), probe = g.r * 0.6
  let out = ''
  for (let i = 0; i < g.count; i++) {
    const c = centreOf(g, i), x = Math.min(terrain.size, c.x), z = Math.min(terrain.size, c.z), h0 = heightAt(terrain, x, z)
    let steep = 0
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, px = Math.min(terrain.size, Math.max(0, x + probe * Math.cos(a))), pz = Math.min(terrain.size, Math.max(0, z + probe * Math.sin(a)))
      steep = Math.max(steep, Math.abs(heightAt(terrain, px, pz) - h0) / probe)
    }
    out += steep > BOARD.rock.slope || h0 > high ? GROUND.rock : GROUND.sand
  }
  return out
}

/** The ground's type ('sand' or 'rock') under a point, from a match's board. */
export function groundAt(board, x, z) {
  return board.ground[hexAt(gridFor(board.size), x, z)] === GROUND.rock ? 'rock' : 'sand'
}
