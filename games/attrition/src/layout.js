// What each side lays out before round 1, as in Battleship: its battery, its
// drone base, and a barracks and a fuel depot in each of the front's three
// segments. Footprints come from the unit cards (src/cards.js). No
// Babylon and no DOM: the screen, the checks and later the match room use
// the same rules.
//
// Positions are map metres (0..size). Side 1 holds the west third of the
// map, side 2 the east third; no man's land lies between. The segments
// split the map north to south in thirds (north is +z).
import { heightAt, random } from './terrain.js'
import { CARDS } from './cards.js'

export const SEGMENTS = ['north', 'centre', 'south']
const SHORT = { battery: 'BATTERY', base: 'DRONES', barracks: 'B', depot: 'F' } // the tags on the map
export const KINDS = Object.fromEntries(Object.entries(SHORT).map(([kind, short]) => [kind, { name: CARDS[kind].name, short, ...CARDS[kind].footprint }]))
export const SLOPE_MAX = 0.3 // rise over run across a footprint: steeper can't be built on
export const GAP = 80 // metres kept clear between two footprints

/** The home sectors, x0..x1 across the map; `rear` is the edge furthest from the enemy. */
export function sectorsFor(size) {
  return [
    { side: 1, x0: 0, x1: size / 3, rear: 0 },
    { side: 2, x0: size * 2 / 3, x1: size, rear: size },
  ]
}

/** The segment a point lies in. */
export function segmentOf(size, z) {
  const third = size / 3
  return z >= 2 * third ? 'north' : z >= third ? 'centre' : 'south'
}

/** A segment's band, z0..z1. */
export function bandOf(size, segment) {
  const third = size / 3, i = { south: 0, centre: 1, north: 2 }[segment]
  return { z0: i * third, z1: (i + 1) * third }
}

/** The pieces a side lays out: { id, kind, segment? }. */
export function pieces() {
  return [
    { id: 'battery', kind: 'battery' },
    { id: 'base', kind: 'base' },
    ...SEGMENTS.flatMap(segment => [
      { id: `barracks-${segment}`, kind: 'barracks', segment },
      { id: `depot-${segment}`, kind: 'depot', segment },
    ]),
  ]
}

/** A piece's name and short tag, e.g. "Barracks, north" and "B·N". */
export function nameOf(p) {
  const k = KINDS[p.kind]
  return p.segment ? { name: `${k.name}, ${p.segment}`, tag: `${k.short}·${p.segment[0].toUpperCase()}` } : { name: k.name, tag: k.short }
}

/** Metres between two footprints (0 if they touch or overlap). */
export function gapBetween(a, b) {
  const ka = KINDS[a.kind], kb = KINDS[b.kind]
  const dx = Math.max(0, Math.abs(a.x - b.x) - (ka.w + kb.w) / 2), dz = Math.max(0, Math.abs(a.z - b.z) - (ka.d + kb.d) / 2)
  return Math.hypot(dx, dz)
}

/**
 * Why `piece` can't stand at x, z in `sector`, or null if it can. `placed`
 * holds the side's other pieces ({ id, kind, x, z }).
 */
export function whyNot(t, sector, piece, x, z, placed = []) {
  const k = KINDS[piece.kind], hw = k.w / 2 + 20, hd = k.d / 2 + 20
  if (x < sector.x0 + hw || x > sector.x1 - hw) return 'outside your sector'
  if (z < hd || z > t.size - hd) return 'too near the map’s edge'
  if (piece.kind === 'barracks' && Math.abs(x - t.size / 2) > CARDS.barracks.fromFront) return `too far from the front (at most ${CARDS.barracks.fromFront / 1000} km)`
  if (piece.segment) {
    const b = bandOf(t.size, piece.segment)
    if (z < b.z0 + hd || z > b.z1 - hd) return `outside the ${piece.segment} segment`
  }
  const h0 = heightAt(t, x, z)
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const run = Math.hypot(dx * k.w / 2, dz * k.d / 2)
    if (Math.abs(heightAt(t, x + dx * k.w / 2, z + dz * k.d / 2) - h0) / run > SLOPE_MAX) return 'too steep'
  }
  for (const o of placed) {
    if (o.id === piece.id) continue
    if (gapBetween({ kind: piece.kind, x, z }, o) < GAP) return `too close to the ${nameOf(o).name.toLowerCase()}`
  }
  return null
}

/**
 * A layout from the seed: { [piece id]: { x, z } }, every piece where it
 * may stand. Barracks keep to the rear, depots to the middle, the battery
 * nearer the front, so a default layout looks like a sector, not a scatter.
 */
export function seededLayout(seed, t, sector) {
  const rnd = random((seed ^ Math.imul(sector.side, 0x27d4eb2d)) >>> 0)
  const width = sector.x1 - sector.x0, toward = sector.rear === sector.x0 ? 1 : -1
  const near = Math.max(0, (Math.abs(t.size / 2 - sector.rear) - CARDS.barracks.fromFront) / width) // barracks: no further from the front than their card allows
  const depth = { battery: [0.45, 0.85], base: [0.15, 0.55], barracks: [Math.min(0.9, near + 0.02), Math.min(0.97, near + 0.3)], depot: [0.3, 0.65] } // fractions of the sector, from the rear
  const placed = []
  for (const p of pieces()) {
    const band = p.segment ? bandOf(t.size, p.segment) : { z0: t.size * 0.2, z1: t.size * 0.8 }
    let spot = null
    for (let i = 0; i < 400 && !spot; i++) {
      const [a, b] = i < 300 ? depth[p.kind] : [0, 1] // fall back to anywhere in the sector
      const x = sector.rear + toward * width * (a + rnd() * (b - a))
      const z = band.z0 + (0.1 + rnd() * 0.8) * (band.z1 - band.z0)
      if (!whyNot(t, sector, p, x, z, placed)) spot = { x, z }
    }
    if (!spot) throw new Error(`no room for the ${p.id}`)
    placed.push({ ...p, ...spot })
  }
  return Object.fromEntries(placed.map(p => [p.id, { x: Math.round(p.x), z: Math.round(p.z) }]))
}
