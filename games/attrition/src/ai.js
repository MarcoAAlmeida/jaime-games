// The built-in AI: a controller like any other. It reads only its side's
// view (so it never sees through the fog) and returns an order; its crew is
// the same crew as yours (src/crew.js), so how well it shoots is its XP.
// Difficulty (DIFFICULTY) sets that XP and how it plays. No Babylon and no
// DOM: it runs in a Web Worker in the browser (src/aiworker.js) and straight
// in Node for the checks and for AI-against-AI matches.
//
// It gives the same order a person does (src/controller.js), and does all a
// person can: send its drone, fire, and drive. What it does each round:
//   1. the drone: over the enemy segment it knows least of, until it has
//      found the barracks and the depot there, then the next; once the enemy
//      battery has been seen, over where it was. A normal or hard AI sends a
//      drone that was shot at to another segment; an easy one picks at random
//      and keeps it there.
//   2. the target: the enemy battery while its drone sees it, then barracks,
//      depots and the base it has found, then the enemy emplacements: the
//      first of those in reach goes first on its list, and it fires on the
//      primary. With the battery's last-known ghost fresh, it shells that.
//   3. driving: out of a depot's supply, it drives back into it; with
//      nothing in reach, it drives toward the best target, staying in
//      supply; a normal or hard AI that was shelled close drives off a few
//      hundred metres. A battery that drives doesn't fire that round.
import { random } from './terrain.js'
import { CARDS } from './cards.js'

export const DIFFICULTY = { // the AI crew's starting XP, whether it searches by what it knows, whether it drives off when found
  easy: { xp: 0, pattern: false, dodge: false },
  normal: { xp: 15, pattern: true, dodge: true },
  hard: { xp: 45, pattern: true, dodge: true },
}
export const AI = {
  found: 300, // metres: an enemy crater this close to the battery means it has been found
  rank: { battery: 0, barracks: 1, depot: 2, base: 3, emplacement: 4 },
  reach: 0.9, // of the battery's reach on flat ground: what it counts as in reach (the ground isn't flat)
  supply: 0.85, // of a depot's supply radius: where it parks, so it stays supplied
  ghost: 2, // rounds a ghost of the enemy battery is worth shelling
  dodge: [450, 700], // metres it drives off when found
  lap: 5, // rounds over one segment when touring them
  least: 200, // metres: it doesn't drive less than this toward a target
}
const SEGS = ['north', 'centre', 'south']

/** A fresh memory for one AI seat: what it keeps between rounds. */
export const aiMemory = (level = 'normal') => ({ level, target: null, moveTo: null, seg: null, since: 0, hp: null, done: [] })

const segmentAt = (size, z) => z >= 2 * size / 3 ? 'north' : z >= size / 3 ? 'centre' : 'south'
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

/** The AI's order for `view`. `memory` (from aiMemory) is kept and changed between rounds. */
export function aiOrder(view, memory) {
  const me = view.me.battery
  if (!me.alive || view.outcome) return { fire: 'hold', manual: null, priorities: null, mode: 'shoot', move: null, drone: null, override: null }
  const rnd = random(((view.map.seed ^ Math.imul(view.side, 0x6a09e667)) ^ Math.imul(view.round, 0xbb67ae85)) >>> 0)
  const order = { fire: 'hold', manual: null, priorities: null, mode: 'shoot', move: null, drone: droneOrder(view, memory, rnd), override: null }
  const reach = me.reach * AI.reach

  // what it can fire on, best first; the first in reach goes on top
  const standing = view.targets.filter(t => t.alive)
  const ranked = [...standing].sort((a, b) => AI.rank[a.kind] - AI.rank[b.kind] || dist(a, me) - dist(b, me))
  const inReach = ranked.filter(t => dist(t, me) <= reach)
  const ghost = view.enemy.battery
  const best = inReach.find(t => t.kind !== 'emplacement') || null
  if (best) Object.assign(order, { fire: 'primary', priorities: [best.key, ...ranked.filter(t => t !== best).map(t => t.key)] })
  else if (ghost && !ghost.seen && view.round - ghost.round <= AI.ghost && dist(ghost, me) <= reach) Object.assign(order, { fire: 'manual', manual: { x: ghost.x, z: ghost.z } })
  else if (inReach[0]) Object.assign(order, { fire: 'primary', priorities: [inReach[0].key, ...ranked.filter(t => t !== inReach[0]).map(t => t.key)] })
  memory.target = order.priorities?.[0] ?? null

  // driving: back into supply, off when found, or toward what it can't reach
  const depots = view.me.depots.filter(d => d.alive)
  const last = view.incoming.filter(i => i.round === view.round - 1)
  const found = DIFFICULTY[memory.level].dodge && last.some(i => dist(i.impact, me) <= AI.found)
  const worth = p => p && dist(p, me) >= AI.least ? p : null // a few metres isn't worth a round without a shot
  if (memory.moveTo && dist(memory.moveTo, me) < 20) memory.moveTo = null // there
  if (!depots.length) memory.moveTo = null // nowhere to drive to that would let it fire
  else if (!me.supplied) memory.moveTo = spot(view, depots, ranked[0] || ghost || null, rnd)
  else if (found) memory.moveTo = dodge(view, depots, rnd) || memory.moveTo
  else if (best || order.fire === 'manual') memory.moveTo = null // something worth shooting in reach: stop and shoot
  else if (!memory.moveTo) {
    const goal = ranked.find(t => t.kind !== 'emplacement') || (ghost && view.round - ghost.round <= 4 * AI.ghost ? ghost : null)
    if (goal && dist(goal, me) > reach) memory.moveTo = worth(spot(view, depots, goal, rnd))
  }
  if (memory.moveTo) Object.assign(order, { mode: 'move', move: memory.moveTo })
  return order
}

/** The drone's order this round: a segment to fly over, or null to leave it as it is. */
function droneOrder(view, memory, rnd) {
  const d = view.me.drone, foe = view.sectors.find(s => s.side !== view.side), size = view.map.size
  const known = seg => view.detected.filter(x => x.segment === seg && (x.kind === 'barracks' || x.kind === 'depot')).length
  const hit = memory.hp !== null && d.hp < memory.hp && d.state !== 'down'
  memory.hp = d.state === 'down' ? null : d.hp
  let seg = d.segment
  if (!DIFFICULTY[memory.level].pattern) seg = seg || SEGS[Math.floor(rnd() * 3)] // easy: one segment at random, for good
  else {
    const ghost = view.enemy.battery
    memory.done = memory.done || []
    if (seg && known(seg) < 2 && view.round - (memory.since ?? 0) >= 2 * AI.lap && !memory.done.includes(seg)) memory.done.push(seg) // two laps and not all found: what is left there is out of its sweep
    const open = SEGS.filter(s => known(s) < 2 && !memory.done.includes(s))
    const lap = Math.ceil(AI.lap)
    if (ghost && view.round - ghost.round <= 3) seg = segmentAt(size, ghost.z) // keep the enemy battery in sight
    else if (open.length && (!open.includes(seg) || hit)) seg = open.filter(s => !(hit && s === seg)).sort((a, b) => known(a) - known(b))[0] || open[0]
    else if (!open.length && (!seg || hit || view.round - (memory.since ?? 0) >= lap)) seg = SEGS[(SEGS.indexOf(seg) + 1) % 3] // all found: tour the segments, a lap each, for the battery
  }
  if (seg !== memory.seg) memory.since = view.round
  memory.seg = seg
  return seg && seg !== d.segment && foe ? seg : null
}

/** Where to drive to: a point in its sector within a standing depot's supply, as close to `goal` as that allows (or nearest the depot, with no goal). */
function spot(view, depots, goal, rnd) {
  const sec = view.sectors.find(s => s.side === view.side), size = view.map.size, m = 120
  const r = CARDS.depot.supply * AI.supply, me = view.me.battery, step = 160
  let best = null
  for (const dp of depots) for (let dx = -r; dx <= r; dx += step) for (let dz = -r; dz <= r; dz += step) {
    if (dx * dx + dz * dz > r * r) continue
    const p = { x: dp.x + dx, z: dp.z + dz }
    if (p.x < sec.x0 + m || p.x > sec.x1 - m || p.z < m || p.z > size - m) continue
    const score = goal ? dist(p, goal) + 0.15 * dist(p, me) : dist(p, me)
    if (!best || score < best.score) best = { score, p }
  }
  if (!best) return null
  return { x: Math.round(best.p.x + (rnd() - 0.5) * 60), z: Math.round(best.p.z + (rnd() - 0.5) * 60) }
}

/** Somewhere a few hundred metres off, inside its sector and a depot's supply. */
function dodge(view, depots, rnd) {
  const me = view.me.battery, size = view.map.size, sec = view.sectors.find(s => s.side === view.side), r = CARDS.depot.supply * AI.supply
  for (let i = 0; i < 16; i++) {
    const a = rnd() * 2 * Math.PI, d = AI.dodge[0] + rnd() * (AI.dodge[1] - AI.dodge[0])
    const p = { x: me.x + Math.cos(a) * d, z: me.z + Math.sin(a) * d }
    if (p.x < sec.x0 + 150 || p.x > sec.x1 - 150 || p.z < 150 || p.z > size - 150 || !depots.some(dp => dist(dp, p) <= r)) continue
    return { x: Math.round(p.x), z: Math.round(p.z) }
  }
  return null
}
