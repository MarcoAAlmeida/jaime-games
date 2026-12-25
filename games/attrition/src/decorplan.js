// What decorates the board, as a plan: a list of items in map metres, from
// the match's seed and the terrain alone, so both players see the same
// world. No Babylon here: src/decor.js draws the plan, and the checks read it.
//
// Each side's ground tells who holds it: Qasr's has paved roads, an oil field
// and green irrigation circles, a white town with palms; the Dunes' has dirt
// tracks, more scrub, tent camps and a mud-brick village. Both are sparse
// (it is a desert): scrub and stones on the sand, boulders on the rock,
// pebbles and palms by the dry riverbed. `density` (0..1, the quality level's)
// keeps a seeded subset of the scattered items; the features always stay.
// clearOf() drops whatever would cover a building's footprint.
//
// Item: { kind, x, z, r, yaw, s, v } (r: the radius it covers, m; v: its
// own random value, for density), or for a strip of road or track
// { kind: 'road' | 'track' | 'dash', a: [x, z], b: [x, z], w }.
import { random, heightAt, tileTop, TILE } from './terrain.js'
import { gridFor, hexesWithin } from './hex.js'

export const DECOR = {
  scatter: { qasr: { scrub: 0.05, rock: 0.035 }, dunes: { scrub: 0.14, rock: 0.05 } }, // chance a sand hex gets some
  margin: 25, // m kept clear around a footprint
  front: 1250, // m from the centre line: no decoration (the trenches are there)
}

export function decorPlan(terrain, nations, density = 1) {
  const size = terrain.size, half = size / 2, g = gridFor(size), rnd = random((terrain.seed ^ 0xdec0de) >>> 0)
  const items = [], add = it => { it.v = rnd(); items.push(it) }
  const inMap = (x, z) => x > 60 && z > 60 && x < size - 60 && z < size - 60
  const sideOf = x => x < half ? 1 : 2
  const level = (x, z) => heightAt(terrain, x, z)
  // all sand within r; `flat`: and on one level (an irrigation circle is one disc; houses and pumps each stand on their own hex)
  const sandAround = (x, z, r, flat) => { const h = level(x, z); return hexesWithin(g, x, z, r).every(i => terrain.tile[i] === TILE.sand && (!flat || terrain.level[i] === h)) }
  const sectorX = side => side === 1 ? [200, size / 3 - 150] : [size * 2 / 3 + 150, size - 200]
  // a site: a sand spot of radius r somewhere in a side's sector (or null)
  function site(side, r, flat = false, tries = 80) {
    const [x0, x1] = sectorX(side)
    for (let k = 0; k < tries; k++) {
      const x = x0 + rnd() * (x1 - x0), z = 300 + rnd() * (size - 600)
      if (sandAround(x, z, r, flat)) return { x, z }
    }
    return null
  }
  function strip(kind, pts, w) { for (let i = 1; i < pts.length; i++) add({ kind, a: pts[i - 1], b: pts[i], w }) }

  for (const side of [1, 2]) {
    const style = nations[side] === 'dunes' ? 'dunes' : 'qasr', [x0, x1] = sectorX(side), mid = (x0 + x1) / 2
    if (style === 'qasr') {
      // a paved road down the sector, with spurs toward the front
      const road = []; for (let z = 80; z <= size - 80; z += 70) road.push([mid + 260 * Math.sin(z / 1900 + side), z])
      strip('road', road, 30)
      for (let i = 1; i < road.length; i += 2) add({ kind: 'dash', a: road[i - 1], b: road[i], w: 3 })
      for (const zf of [0.2, 0.5, 0.8]) { const z = size * zf + (rnd() - 0.5) * 600, x = mid + 260 * Math.sin(z / 1900 + side); const end = side === 1 ? size / 2 - DECOR.front - 100 : size / 2 + DECOR.front + 100, pts = []; for (let k = 0; k <= 12; k++) pts.push([x + (end - x) * k / 12, z + 40 * Math.sin(k)]); strip('road', pts, 24) }
      // the oil field: pumpjacks in rows, tanks, a fence
      const oil = site(side, 520)
      if (oil) {
        for (let i = 0; i < 9; i++) add({ kind: 'pump', x: oil.x + (i % 3 - 1) * 170 + (rnd() - 0.5) * 40, z: oil.z + (Math.floor(i / 3) - 1) * 150 + (rnd() - 0.5) * 30, r: 30, yaw: 0.4 + rnd() * 0.3, s: 1 })
        for (let i = 0; i < 4; i++) add({ kind: 'tank', x: oil.x + 300, z: oil.z - 120 + i * 80, r: 30, yaw: 0, s: 1 })
        const fx0 = oil.x - 280, fx1 = oil.x + 360, fz0 = oil.z - 250, fz1 = oil.z + 230
        for (const [a, b] of [[[fx0, fz0], [fx1, fz0]], [[fx1, fz0], [fx1, fz1]], [[fx1, fz1], [fx0, fz1]], [[fx0, fz1], [fx0, fz0]]]) {
          const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 24)
          for (let k = 0; k < n; k++) add({ kind: 'post', x: a[0] + (b[0] - a[0]) * k / n, z: a[1] + (b[1] - a[1]) * k / n, r: 3, yaw: 0, s: 1 })
        }
      }
      // irrigation circles: money in the desert
      for (let k = 0; k < 4; k++) { const r = 200 + rnd() * 120, p = site(side, r + 20, true, 200); if (p) add({ kind: 'pivot', x: p.x, z: p.z, r, yaw: rnd() * 6.28, s: 1 }) }
      // a white town with palms
      const town = site(side, 330)
      if (town) {
        for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 300; add({ kind: 'house', x: town.x + Math.cos(a) * d * 1.2, z: town.z + Math.sin(a) * d * 0.9, r: 22, yaw: Math.round(rnd() * 3) * Math.PI / 2 + 0.1, s: 0.8 + rnd() * 0.5, q: 1 }) }
        for (let i = 0; i < 10; i++) add({ kind: 'palm', x: town.x + (rnd() - 0.5) * 520, z: town.z + (rnd() - 0.5) * 420, r: 12, yaw: rnd() * 6.28, s: 0.9 + rnd() * 0.3 })
      }
    } else {
      // dirt tracks, wandering
      const track = []; for (let z = 80; z <= size - 80; z += 80) track.push([mid + 300 * Math.sin(z / 1300 + side * 2) + 40 * Math.sin(z / 170), z])
      strip('track', track, 18)
      for (const zf of [0.25, 0.6, 0.85]) { const z = size * zf + (rnd() - 0.5) * 700, x = mid + 300 * Math.sin(z / 1300 + side * 2); const end = side === 1 ? size / 2 - DECOR.front - 100 : size / 2 + DECOR.front + 100, pts = []; for (let k = 0; k <= 12; k++) pts.push([x + (end - x) * k / 12, z + 70 * Math.sin(k * 1.3)]); strip('track', pts, 14) }
      // tent camps and a mud-brick village
      for (let c = 0; c < 3; c++) { const p = site(side, 200); if (!p) continue; for (let i = 0; i < 9; i++) add({ kind: 'tent', x: p.x + (rnd() - 0.5) * 340, z: p.z + (rnd() - 0.5) * 260, r: 16, yaw: rnd() * 3, s: 0.9 + rnd() * 0.3 }) }
      const vil = site(side, 260)
      if (vil) for (let i = 0; i < 14; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 200; add({ kind: 'house', x: vil.x + Math.cos(a) * d, z: vil.z + Math.sin(a) * d * 0.8, r: 20, yaw: rnd() * 0.4, s: 0.7 + rnd() * 0.4, q: 0 }) }
    }
  }
  // scattered: scrub and stones on the sand, boulders on the rock, pebbles and palms by the riverbed
  for (let i = 0; i < g.count; i++) {
    const t = tileTop(terrain, i)
    if (!inMap(t.x, t.z) || Math.abs(t.x - half) < DECOR.front) continue
    const side = sideOf(t.x), style = nations[side] === 'dunes' ? 'dunes' : 'qasr', sc = DECOR.scatter[style]
    const spot = () => ({ x: t.x + (rnd() - 0.5) * g.w * 0.8, z: t.z + (rnd() - 0.5) * g.w * 0.75 })
    if (t.tile === TILE.rock) { const n = 2 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) add({ kind: 'boulder', ...spot(), r: 30, yaw: rnd() * 6, s: 0.6 + rnd() * 0.9 }) }
    else if (t.tile === TILE.bed) {
      for (let k = 0; k < 4; k++) add({ kind: 'pebble', ...spot(), r: 6, yaw: rnd() * 6, s: 0.6 + rnd() * 0.8 })
      if (rnd() < (style === 'qasr' ? 0.35 : 0.2)) add({ kind: 'palm', ...spot(), r: 12, yaw: rnd() * 6.28, s: 0.9 + rnd() * 0.3 })
    } else {
      if (rnd() < sc.scrub) { const n = 1 + Math.floor(rnd() * (style === 'dunes' ? 4 : 2)); for (let k = 0; k < n; k++) add({ kind: 'scrub', ...spot(), r: 8, yaw: rnd() * 6, s: 0.7 + rnd() * 0.8, q: style === 'qasr' ? 1 : 0 }) }
      if (rnd() < sc.rock) add({ kind: 'stone', ...spot(), r: 10, yaw: rnd() * 6, s: 0.6 + rnd() * 0.8 })
    }
  }
  const SCATTER = new Set(['scrub', 'stone', 'boulder', 'pebble'])
  const clearOfFront = it => it.a ? Math.min(Math.abs(it.a[0] - half), Math.abs(it.b[0] - half)) >= DECOR.front - 120 : Math.abs(it.x - half) >= DECOR.front + (it.r || 0)
  return items.filter(it => (it.a ? inMap(...it.a) && inMap(...it.b) : inMap(it.x, it.z)) && clearOfFront(it) && (!SCATTER.has(it.kind) || it.v < density))
}

/** Whether an item covers any of the footprints ([{ x, z, w, d }] in map metres), with DECOR.margin to spare. */
export function covers(it, fp) {
  const [x, z, r] = it.a ? [(it.a[0] + it.b[0]) / 2, (it.a[1] + it.b[1]) / 2, Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1]) / 2 + it.w / 2] : [it.x, it.z, it.kind === 'pivot' ? it.r : it.r || 0]
  const dx = Math.max(0, Math.abs(x - fp.x) - fp.w / 2 - DECOR.margin), dz = Math.max(0, Math.abs(z - fp.z) - fp.d / 2 - DECOR.margin)
  return Math.hypot(dx, dz) < r
}
/** The plan without whatever would cover a footprint. */
export const clearOf = (items, footprints) => items.filter(it => !footprints.some(fp => covers(it, fp)))
