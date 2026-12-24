// The built-in AI: a controller like any other. It reads only its side's
// view (so it never sees through the fog) and returns an order; its crew is
// the same crew as yours (src/crew.js), so how well it shoots is its XP.
// Difficulty (DIFFICULTY) sets that XP and how it plays: an easy AI searches
// at random and never dodges; normal and hard search where the layout puts
// things and move when found, hard with an elite crew. No Babylon and no DOM: it runs
// in a Web Worker in the browser (src/aiworker.js) and straight in Node for
// the checks and for AI-against-AI matches.
//
// It gives the same order a person does (src/controller.js): fire on its
// primary, with its own priority list, or on a manual spot while it hunts.
// What it does each round:
//   1. a detected enemy structure still standing: it fires on the primary,
//      its list putting the battery first, then barracks, then depots, and
//      keeping the one it is at on top so its crew closes the bracket
//      (emplacements stay at the bottom: it never needs to shoot those);
//   2. nothing detected: it hunts, skipping ground its shells have already
//      cleared; a normal or hard AI walks its shells over where the layout
//      puts things (the battery toward the front, barracks to the rear, depots
//      between), an easy one anywhere in the sector;
//   3. a shell landed near its battery last round: a normal or hard AI thinks
//      it has been found, and shoots and moves.
import { random } from './terrain.js'
import { FOG, MOVE } from './controller.js'

export const DIFFICULTY = { // the AI crew's starting XP, whether it searches by the layout, whether it moves when found
  easy: { xp: 0, pattern: false, dodge: false },
  normal: { xp: 15, pattern: true, dodge: true },
  hard: { xp: 45, pattern: true, dodge: true },
}
export const AI = {
  found: 300, // metres: an enemy crater this close to the battery means it has been found
  rank: { battery: 0, barracks: 1, depot: 2 },
  // where to look, by depth from the sector's rear (as layout.js lays things out): most likely first
  search: [[0.45, 0.85], [0.1, 0.4], [0.3, 0.65]],
}

/** A fresh memory for one AI seat: what it keeps between rounds. */
export const aiMemory = (level = 'normal') => ({ level, target: null, moveTo: null })

/** The AI's order for `view`. `memory` (from aiMemory) is kept and changed between rounds. */
export function aiOrder(view, memory) {
  const me = view.me.battery
  if (!me.alive || view.outcome) return { fire: 'hold', manual: null, priorities: null, mode: 'shoot', move: null, override: null }
  const rnd = random(((view.map.seed ^ Math.imul(view.side, 0x6a09e667)) ^ Math.imul(view.round, 0xbb67ae85)) >>> 0)
  const order = { ...pickTarget(view, memory, rnd), mode: 'shoot', move: null, override: null }

  // found? the last round's enemy shells, near the battery
  const last = view.incoming.filter(i => i.round === view.round - 1)
  const near = DIFFICULTY[memory.level].dodge && last.some(i => Math.hypot(i.impact.x - me.x, i.impact.z - me.z) <= AI.found)
  if (near || memory.moveTo) {
    if (!memory.moveTo || near) memory.moveTo = escape(view, rnd)
    if (memory.moveTo) {
      order.mode = 'shoot-and-move'; order.move = memory.moveTo
      if (Math.hypot(memory.moveTo.x - me.x, memory.moveTo.z - me.z) <= MOVE.speed) memory.moveTo = null // there after this round
    }
  }
  return order
}

/** Fire on the primary, with the structures it has found in its own order; or, with none, on the next spot to search. */
function pickTarget(view, memory, rnd) {
  const standing = view.detected.filter(d => d.alive)
  if (standing.length) {
    const kept = memory.target && standing.find(d => d.key === memory.target)
    const ranked = [...standing].sort((a, b) => AI.rank[a.kind] - AI.rank[b.kind] || a.round - b.round)
    const best = kept || ranked[0]
    memory.target = best.key
    return { fire: 'primary', manual: null, priorities: [best.key, ...ranked.filter(d => d !== best).map(d => d.key)] }
  }
  memory.target = null
  return { fire: 'manual', manual: hunt(view, rnd, DIFFICULTY[memory.level].pattern), priorities: null }
}

/** The next spot to search: the likeliest band first, ground not yet cleared by its own bursts. */
function hunt(view, rnd, pattern) {
  const size = view.map.size, sec = view.sectors.find(s => s.side !== view.side)
  const width = sec.x1 - sec.x0, toward = sec.rear === sec.x0 ? 1 : -1
  const cleared = view.myShots.filter(s => s.impact).map(s => s.impact)
  const open = p => cleared.every(c => Math.hypot(c.x - p.x, c.z - p.z) > FOG.impact * 0.9)
  const step = FOG.impact * 1.3
  for (const [a, b] of pattern ? AI.search : [[0.05, 0.95]]) {
    const spots = []
    for (let d = a; d <= b + 1e-9; d += step / width) {
      for (let z = step / 2; z < size; z += step) spots.push({ x: sec.rear + toward * width * d, z })
    }
    const free = spots.filter(open)
    if (free.length) return pick(free, rnd)
  }
  return { x: sec.rear + toward * width * (0.1 + rnd() * 0.8), z: (0.05 + rnd() * 0.9) * size } // all searched: anywhere
}
const pick = (list, rnd) => { const p = list[Math.floor(rnd() * list.length)]; return { x: Math.round(p.x), z: Math.round(p.z) } }

/** Somewhere to move to: a few hundred metres off, inside its sector, in a segment whose depot stands. */
function escape(view, rnd) {
  const me = view.me.battery, size = view.map.size, sec = view.sectors.find(s => s.side === view.side)
  const fuel = view.me.depots.filter(d => d.alive).map(d => d.segment)
  const third = size / 3, segOf = z => z >= 2 * third ? 'north' : z >= third ? 'centre' : 'south'
  if (!fuel.includes(segOf(me.z))) return null // no fuel where it stands: it can't go anywhere
  for (let i = 0; i < 12; i++) {
    const a = rnd() * 2 * Math.PI, d = MOVE.speed * (1.5 + rnd() * 1.5)
    const p = { x: me.x + Math.cos(a) * d, z: me.z + Math.sin(a) * d }
    if (p.x < sec.x0 + 200 || p.x > sec.x1 - 200 || p.z < 200 || p.z > size - 200 || !fuel.includes(segOf(p.z))) continue
    return { x: Math.round(p.x), z: Math.round(p.z) }
  }
  return null
}
