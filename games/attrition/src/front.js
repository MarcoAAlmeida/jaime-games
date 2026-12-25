// The front: a stalemate that fights itself. No Babylon and no DOM, so it
// runs headless with the rest of the rules (src/controller.js calls it).
//
// Each segment's front is a strip of hexagonal cells across the middle of
// no man's land, FRONT.depth columns on each side of the centre line: the
// west half is side 1's, the east half side 2's. The hexes are flat-topped,
// FRONT.cell metres across their flats, in columns along x (so the centre
// line runs between two columns) and rows along z.
//
// A side's barracks, together, keep its front: each standing barracks
// sends FRONT.supply replacements a round and lets the side hold
// FRONT.perBarracks emplacements in all. Replacements go to the side's
// weakest segment, at the free cell nearest the line. Each emplacement fires
// once a round at the nearest enemy emplacement within FRONT.range
// (neighbouring segments too) and hits with chance FRONT.hit, from the seed;
// FRONT.hp hits knock it out, and so does a battery's shell landing on it.
// Each segment has a line: every round it moves toward the side with fewer
// emplacements there, FRONT.push per emplacement of difference, and eases
// back by FRONT.ease, so equal fronts hold while a front outnumbered round
// after round is pushed back. With fewer barracks a side fields fewer
// emplacements, so it is slowly overwhelmed: time for its battery to even
// the count. A line pushed to FRONT.breaks collapses that side's segment, for
// good: the enemy may then place on that half too, and fire into the flanks.
// All three collapsed loses.
import { random } from './terrain.js'
import { SEGMENTS, segmentOf } from './layout.js'
import { CARDS } from './cards.js'

export const FRONT = {
  cell: 250, // metres across a hex's flats
  depth: 4, // columns on each side of the line
  perBarracks: 4, // emplacements a side may hold where the fight is (segments neither side has lost), for each barracks standing
  supply: 2, // replacements a round from each barracks standing
  segmentMax: 8, // emplacements a side keeps in one segment
  start: 4, // emplacements each side has in each segment at the start
  hp: CARDS.emplacement.hits, // hits an emplacement takes (the unit card's)
  range: CARDS.emplacement.range, // metres an emplacement reaches: the neighbouring segment too, so a collapsed one is fired from into the flanks
  hit: CARDS.emplacement.hit, // chance an emplacement's shot hits
  push: 7, // how far the line moves a round for each emplacement one side has more in a segment
  ease: 0.1, // how much of the line's lean fades each round, so equal fronts settle back
  breaks: 100, // the line pushed this far collapses that side's segment (at 2 v 3 barracks, about 8 rounds)
  flank: 0.5, // emplacements in a segment the enemy has lost count this much on the neighbouring segments' lines
  size: CARDS.emplacement.footprint, // an emplacement's footprint and height, for a shell's blast and for drawing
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
const barracksOf = side => side.structures.filter(x => x.kind === 'barracks' && x.alive).length
/** A side's emplacements where the fight still is: segments neither side has lost (a garrison in a won segment doesn't count). */
const contested = (match, id) => match.front.emplacements.filter(e => e.side === id && e.hp > 0
  && !match.sides.some(s => match.front.collapsed[s.id][e.segment])).length
const frontRandom = (match, round) => random((((match.dice ?? match.seed) ^ 0xf407f407) ^ Math.imul(round + 1, 0x2c1b3c6d)) >>> 0)

/** Starts the front: FRONT.start emplacements per side per segment. Call once, from makeMatch. */
export function makeFront(match) {
  match.front = { emplacements: [], next: 1, line: Object.fromEntries(SEGMENTS.map(g => [g, 0])), collapsed: Object.fromEntries(match.sides.map(s => [s.id, Object.fromEntries(SEGMENTS.map(g => [g, false]))])) }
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
const NEXT_TO = { north: ['centre'], centre: ['north', 'south'], south: ['centre'] }
/** A side's weight on a segment's line: its emplacements there, and half of those in a neighbouring segment the enemy has lost (firing into the flank). */
function strength(match, id, seg) {
  const foe = enemyOf(match, id)
  let n = countIn(match, id, seg)
  for (const adj of NEXT_TO[seg]) if (foe && match.front.collapsed[foe.id][adj]) n += FRONT.flank * countIn(match, id, adj)
  return n
}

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
 * one in range that isn't already done for (so no hit is wasted). Decides the shots and returns them ({ from, to, at: {x,z}, hit });
 * apply them with applyFire, together with the shells' damage.
 */
export function frontFire(match) {
  const rnd = frontRandom(match, match.round), alive = match.front.emplacements.filter(e => e.hp > 0), out = []
  const doomed = new Map() // id → hits already coming its way this round: a hit spares one that is done for
  for (const e of alive) {
    const hit = rnd() < FRONT.hit // drawn for every emplacement, so one shot never shifts the next
    let best = null, bd = Infinity, spare = null, sd = Infinity
    for (const o of alive) {
      if (o.side === e.side) continue
      const d = Math.hypot(o.x - e.x, o.z - e.z)
      if (d > FRONT.range) continue
      if (d < sd) { sd = d; spare = o }
      if ((doomed.get(o.id) || 0) < o.hp && d < bd) { bd = d; best = o }
    }
    const to = (hit && best) || spare // a hit goes where it counts; a miss at the nearest
    if (!to) continue
    if (hit) doomed.set(to.id, (doomed.get(to.id) || 0) + 1)
    out.push({ from: e.id, to: to.id, fromAt: { x: e.x, z: e.z }, at: { x: to.x, z: to.z }, hit })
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
  // the barracks' replacements come up first, each to the segment still standing where the side is most outnumbered
  const rnd = frontRandom(match, match.round + 100000)
  for (const s of match.sides) {
    const b = barracksOf(s), standing = SEGMENTS.filter(seg => !match.front.collapsed[s.id][seg])
    let n = Math.min(b * FRONT.supply, b * FRONT.perBarracks - contested(match, s.id))
    while (n-- > 0) {
      const open = standing.filter(seg => countIn(match, s.id, seg) < FRONT.segmentMax)
      if (!open.length) break
      const foe = enemyOf(match, s.id), short = seg => countIn(match, s.id, seg) - (foe ? strength(match, foe.id, seg) : 0)
      const least = Math.min(...open.map(short))
      const weakest = open.filter(seg => short(seg) === least)
      const e = placeOne(match, s, weakest[Math.floor(rnd() * weakest.length)], rnd)
      if (!e) break
      placed.push(e)
    }
  }
  // then each segment's line moves toward whoever is outnumbered there; pushed far enough, that side's segment collapses, for good
  const [a, b] = match.sides
  for (const seg of SEGMENTS) {
    if (!b || match.front.collapsed[a.id][seg] || match.front.collapsed[b.id][seg]) continue
    const f = match.front, l = (f.line[seg] + FRONT.push * (strength(match, b.id, seg) - strength(match, a.id, seg))) * (1 - FRONT.ease)
    f.line[seg] = Math.round(l * 100) / 100 // positive: side a pushed back
    const lost = l >= FRONT.breaks ? a : l <= -FRONT.breaks ? b : null
    if (lost) { // overrun: what it had left there is lost with it
      f.collapsed[lost.id][seg] = true; collapsed.push({ side: lost.id, segment: seg })
      for (const e of f.emplacements) if (e.side === lost.id && e.segment === seg) e.hp = 0
      // and the winner pushes on: its emplacements there move up onto the lost half, nearest the line first
      const won = lost === a ? b : a, line = match.size / 2
      const taken = new Set(f.emplacements.filter(e => e.hp > 0).map(e => e.cell))
      const ahead = cellsFor(match.size).filter(c => c.segment === seg && c.half === lost.id && !taken.has(c.key))
        .sort((p, q) => Math.abs(p.x - line) - Math.abs(q.x - line) || p.r - q.r)
      for (const e of f.emplacements.filter(e => e.hp > 0 && e.side === won.id && e.segment === seg)) {
        const c = ahead.shift(); if (!c) break
        Object.assign(e, { cell: c.key, x: c.x, z: c.z })
      }
    }
  }
  return { placed, collapsed }
}

/** How far side `id` has been pushed back in `seg`, 0 to 1 (1: it collapses). */
export const pushedOf = (match, id, seg) => Math.max(0, Math.min(1, (id === match.sides[0].id ? 1 : -1) * match.front.line[seg] / FRONT.breaks))
/**
 * A side's segment: 'holding', 'collapsing' (pushed back past a third of the
 * way, and not because of a moment's bad luck) or 'collapsed' (lost for good).
 */
export function stateOf(match, id, seg) {
  if (match.front.collapsed[id][seg]) return 'collapsed'
  return pushedOf(match, id, seg) > 0.35 ? 'collapsing' : 'holding'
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
      pushed: Math.round(pushedOf(match, id, seg) * 100) / 100, pushing: foe ? Math.round(pushedOf(match, foe.id, seg) * 100) / 100 : 0,
      state: stateOf(match, id, seg), theirState: foe ? stateOf(match, foe.id, seg) : 'collapsed',
    })),
  }
}
