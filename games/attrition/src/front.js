// The front: a stalemate that fights itself. No Babylon and no DOM, so it
// runs headless with the rest of the rules (src/controller.js calls it).
//
// Each segment's front is a strip of hexagonal cells across the middle of
// no man's land, FRONT.depth columns on each side of the centre line: the
// west half is side 1's, the east half side 2's. The hexes are flat-topped,
// FRONT.cell metres across their flats, in columns along x (so the centre
// line runs between two columns) and rows along z.
//
// Barracks place gun emplacements on their side's half of their segment,
// one every FRONT.every rounds at the free cell nearest the line, up to
// FRONT.max. Each emplacement fires once a round at the nearest enemy
// emplacement within FRONT.range (neighbouring segments too) and hits with
// chance FRONT.hit, from the seed; FRONT.hp hits knock it out, and so does a
// battery's shell landing on it. A segment holds while its barracks stands.
// Once the barracks is gone no replacements come, and when its last
// emplacement there falls the segment has collapsed, for good: the enemy's
// barracks may then place on that half too, and fire into the flanks.
import { random } from './terrain.js'
import { SEGMENTS, segmentOf } from './layout.js'

export const FRONT = {
  cell: 250, // metres across a hex's flats
  depth: 4, // columns on each side of the line
  every: 1, // rounds between a barracks' replacements
  max: 6, // emplacements a side keeps in a segment (twice as many once the enemy's half there has collapsed)
  start: 5, // emplacements each side has in each segment at the start
  hp: 3, // hits an emplacement takes
  range: 1500, // metres an emplacement reaches
  hit: 0.35, // chance an emplacement's shot hits (6 of them take out under one a round: replacements keep up)
  size: { w: 40, d: 40, h: 12 }, // an emplacement's footprint and height, for a shell's blast and for drawing
}

const cache = new Map()
/**
 * The strip's cells for a map `size`: [{ key, c, r, x, z, half, segment }],
 * c from -depth to depth-1 (negative: side 1's half), r along z. The same
 * for both sides and every match on that size, so the view needn't carry it.
 */
export function cellsFor(size) {
  if (cache.has(size)) return cache.get(size)
  const r = FRONT.cell / Math.sqrt(3), dx = 1.5 * r, out = []
  for (let c = -FRONT.depth; c < FRONT.depth; c++) {
    const x = size / 2 + (c + 0.5) * dx, shift = (c & 1) ? FRONT.cell / 2 : 0
    for (let row = 0; ; row++) {
      const z = FRONT.cell / 2 + shift + row * FRONT.cell
      if (z > size - FRONT.cell / 2) break
      out.push({ key: `${c}:${row}`, c, r: row, x, z, half: c < 0 ? 1 : 2, segment: segmentOf(size, z) })
    }
  }
  cache.set(size, out)
  return out
}
/** A hex's corner radius, for drawing. */
export const HEX_R = FRONT.cell / Math.sqrt(3)

const enemyOf = (match, id) => match.sides.find(s => s.id !== id)
const barracksUp = (side, seg) => side.structures.some(x => x.kind === 'barracks' && x.segment === seg && x.alive)
const frontRandom = (match, round) => random(((match.seed ^ 0xf407f407) ^ Math.imul(round + 1, 0x2c1b3c6d)) >>> 0)

/** Starts the front: FRONT.start emplacements per side per segment. Call once, from makeMatch. */
export function makeFront(match) {
  match.front = { emplacements: [], next: 1, collapsed: Object.fromEntries(match.sides.map(s => [s.id, Object.fromEntries(SEGMENTS.map(g => [g, false]))])) }
  const rnd = frontRandom(match, 0)
  for (let k = 0; k < FRONT.start; k++) for (const s of match.sides) for (const seg of SEGMENTS) placeOne(match, s, seg, rnd)
  return match.front
}

/** The cells side `s` may place on in `seg`: its own half, and the enemy's half once that has collapsed. */
function allowed(match, s, seg) {
  const foe = enemyOf(match, s.id)
  return cellsFor(match.size).filter(c => c.segment === seg && (c.half === s.id || (foe && c.half === foe.id && match.front.collapsed[foe.id][seg])))
}
const countIn = (match, id, seg) => match.front.emplacements.filter(e => e.side === id && e.hp > 0 && e.segment === seg).length

function placeOne(match, s, seg, rnd) {
  const taken = new Set(match.front.emplacements.filter(e => e.hp > 0).map(e => e.cell))
  const free = allowed(match, s, seg).filter(c => !taken.has(c.key))
  if (!free.length) return null
  // nearest the line first (on either half, once the enemy's is open), then one of those at random
  const line = match.size / 2, reach = c => Math.round(Math.abs(c.x - line))
  const best = Math.min(...free.map(reach))
  const pick = free.filter(c => reach(c) === best)
  const cell = pick[Math.floor(rnd() * pick.length)]
  const e = { id: `e${match.front.next++}`, side: s.id, cell: cell.key, x: cell.x, z: cell.z, segment: seg, hp: FRONT.hp, born: match.round }
  match.front.emplacements.push(e)
  return e
}

/** The emplacements a blast at `impact` (radius `radius`) reaches: their footprint within it. */
export function emplacementsStruck(match, impact, radius) {
  const { w, d } = FRONT.size
  return match.front.emplacements.filter(e => e.hp > 0
    && Math.hypot(Math.max(0, Math.abs(impact.x - e.x) - w / 2), Math.max(0, Math.abs(impact.z - e.z) - d / 2)) <= radius)
}

/**
 * The front's round: every standing emplacement fires at the nearest enemy
 * one in range. Decides the shots and returns them ({ from, to, at: {x,z}, hit });
 * apply them with applyFire, together with the shells' damage.
 */
export function frontFire(match) {
  const rnd = frontRandom(match, match.round), alive = match.front.emplacements.filter(e => e.hp > 0), out = []
  for (const e of alive) {
    let best = null, bd = FRONT.range
    for (const o of alive) {
      if (o.side === e.side) continue
      const d = Math.hypot(o.x - e.x, o.z - e.z)
      if (d <= bd) { bd = d; best = o }
    }
    const roll = rnd() // drawn for every emplacement, so one shot never shifts the next
    if (best) out.push({ from: e.id, to: best.id, fromAt: { x: e.x, z: e.z }, at: { x: best.x, z: best.z }, hit: roll < FRONT.hit })
  }
  return out
}
export function applyFire(match, shots) {
  for (const f of shots) if (f.hit) { const t = match.front.emplacements.find(e => e.id === f.to); t.hp = Math.max(0, t.hp - 1) }
}

/**
 * The end of the front's round: barracks place their replacements, then any
 * segment without a barracks and without emplacements on its half collapses.
 * Returns { placed: [emplacement], collapsed: [{ side, segment }] } for the report.
 */
export function frontRound(match) {
  const placed = [], collapsed = []
  if (match.round % FRONT.every === 0) {
    const rnd = frontRandom(match, match.round + 100000)
    for (const s of match.sides) for (const seg of SEGMENTS) {
      const foe = enemyOf(match, s.id), open = foe && match.front.collapsed[foe.id][seg] // their half is open: room for twice as many
      if (!barracksUp(s, seg) || countIn(match, s.id, seg) >= FRONT.max * (open ? 2 : 1)) continue
      const e = placeOne(match, s, seg, rnd)
      if (e) placed.push(e)
    }
  }
  for (const s of match.sides) for (const seg of SEGMENTS) {
    if (match.front.collapsed[s.id][seg] || barracksUp(s, seg)) continue
    const holding = match.front.emplacements.some(e => e.side === s.id && e.hp > 0 && e.segment === seg)
    if (!holding) { match.front.collapsed[s.id][seg] = true; collapsed.push({ side: s.id, segment: seg }) }
  }
  return { placed, collapsed }
}

/** A side's segment: 'holding' (its barracks stands), 'collapsing' (gone, emplacements left) or 'collapsed'. */
export function stateOf(match, id, seg) {
  if (match.front.collapsed[id][seg]) return 'collapsed'
  return barracksUp(match.sides.find(s => s.id === id), seg) ? 'holding' : 'collapsing'
}
/** Whether every segment of side `id` has collapsed: one of the two ways to lose. */
export const frontLost = (match, id) => SEGMENTS.every(seg => match.front.collapsed[id][seg])

/** What side `id` sees of the front: all of it (it is the front line), and each segment's balance. */
export function frontView(match, id) {
  const foe = enemyOf(match, id)
  return {
    emplacements: match.front.emplacements.filter(e => e.hp > 0).map(({ id, side, x, z, segment, hp }) => ({ id, side, x, z, segment, hp })),
    segments: SEGMENTS.map(seg => ({
      segment: seg, mine: countIn(match, id, seg), theirs: foe ? countIn(match, foe.id, seg) : 0,
      state: stateOf(match, id, seg), theirState: foe ? stateOf(match, foe.id, seg) : 'collapsed',
    })),
  }
}
