// Every seat is played by a controller: a person, a built-in AI or an
// outside bot. Each round a controller gets its side's view and returns an
// order; the round is resolved from the orders alone. No Babylon and no DOM,
// so a match also runs headless in Node, in the browser's AI worker and in
// the match room. Every number comes from the unit cards (src/cards.js).
//
// Positions are map metres (0..size), as in terrain.js, sim.js and layout.js.
//
//   view = {
//     version, side, round, timeLeftMs, wind: { speed, dir },
//     map: { seed, size, craters: [{ x, z }], ground },      // the terrain isn't secret; ground: one letter per hex (src/hex.js)
//     sectors: [{ side, x0, x1, rear }],                     // the home sectors, also public
//     me: { battery: { x, z, alive, xp, moving, bracket, moveTo, supplied, reach },
//           barracks: [{ id, segment, x, z, alive }], depots: [...],
//           base: { id, x, z, alive, back }, // back: the round a destroyed base reappears
//           drone: { n, state, hp, x, z, segment, pattern: [{ x, z }], ready } }, // state: home | out | back | down
//     myShots: [{ n, round, target, aim: { az, el, charge }, override, crew: { k, level, error, windRead, lucky, sure },
//                 impact: { x, z } | null, seconds, result, hits }],
//     incoming: [{ round, impact: { x, z }, lost: [names] }], // under fog, only craters, and what you lost
//     uncovered: [hex],     // every hex your drones' sensors have covered: uncovered for good
//     detected: [{ key, side, id, kind, segment, name, x, z, alive, round }], // enemy buildings your drones have seen: known for good
//     enemy: { battery: { x, z, seen, round } | null, // seen: a drone of yours covers it now; otherwise its last-known ghost
//              drones: [{ x, z }] },                  // enemy drones over your ground
//     targets: [{ key, side, id, kind, segment, name, x, z, alive, primary }], // your priority list: standing targets in order
//              (the first is the primary), then destroyed structures at the bottom
//     front: { emplacements: [{ id, side, x, z, segment, hp }],      // the front line: both sides see all of it
//              segments: [{ segment, mine, theirs, state, theirState }] }, // state: holding | collapsing | collapsed
//     outcome: null | { result: 'won' | 'lost' | 'draw' | 'stalemate', round, reason },
//     events: [event],  // every event of the match this side may see, all rounds, oldest first (see below)
//   }
//   order = { fire: 'primary' | 'manual' | 'hold', manual: { x, z } | null, priorities: [key] | null,
//             mode: 'shoot' | 'move', move: { x, z } | null,       // move: drive there (it stands until the battery arrives)
//             drone: 'north' | 'centre' | 'south' | 'follow' | 'recall' | null, // assign the drone to that enemy segment, or to the primary, or recall it; null: as it is
//             override: { az, el, charge } | null }          // degrees, degrees, percent; any of the three may be null
//
// A round is ROUND.minutes of game time. Shells, drones and driving
// batteries move through it in one fixed-step simulation (src/sim.js).
//
// What the battery fires on: 'primary', the first standing target of the
// side's priority list in reach (the ones before it are skipped, and the
// launch event says so); 'manual', the order's own coordinate (a spot on the
// ground); 'hold', nothing. It doesn't fire in a round it drives, nor out of
// a standing depot's supply radius, nor at a manual target out of its reach,
// nor on the primary with nothing on its list in reach (unless the order
// overrides all three of azimuth, elevation and charge); a 'no-shot' event
// says why. A target's key is "<side>:<id>". The priority
// list is kept with the match: by default every target the side can see,
// ranked battery > barracks > depot > drone base > emplacement, then by
// distance; a target newly seen goes in by that rank; a destroyed one leaves
// it; an order's `priorities` reorders it, and the order is kept. `fire`,
// `manual`, `mode`, `move` and the list persist from round to round until an
// order changes them.
//
// The crew turns an order into a firing solution (src/crew.js). A side whose
// controller doesn't answer repeats its last order. A battery that drives
// goes straight to its point at the speed of the ground under it, inside its
// own sector; a shell hits whatever stands under it when it lands.
//
// Fog of war: only drones uncover the enemy. Every hex a drone's sensor
// covers is uncovered for that side for good, and every enemy building it
// covers is known for good (a base rebuilt elsewhere is new, and must be
// seen again). The enemy battery is seen only while a drone covers it at the
// round's end; otherwise the side keeps its last-known ghost. The front is in
// plain view, and your own things always known. A drone flies a square loop
// inside its enemy segment (corners and middle within its sensor), over and over;
// on 'follow' it circles the side's primary target, as the side knows it, and is
// sent round it anew each round (the enemy battery gone from sight, round its
// last sighting, for a few rounds: followOf); each
// barracks rolls once a round against each enemy drone within its anti-drone
// radius (src/cards.js). A lost drone is replaced at the base a round later;
// a destroyed base takes its drone with it and reappears in another of the
// side's segments, a round later each time it falls.
//
// The front fights by itself (src/front.js), decided in the same resolve. A
// side is out when its battery is destroyed or all three of its segments
// have collapsed; the last side in wins, and if the last ones go out in the
// same round it is a draw. A match with both still in after ROUND.max rounds
// (src/cards.js) ends in a stalemate.
//
// Events (see "Events: what a match is made of" in the concept): everything
// a resolve produces goes into the match's event log, match.events:
//   event = { seq, round, t, type, side, touched, at, visibleTo, ... }
//     seq:     its place in the log, from 0; a client keeps the last seq it has read as its cursor
//     t:       seconds into the round's game time
//     side:    the side that caused it; touched: what it touched ({ side, id, kind, name } or { side, segment })
//     visibleTo: the sides that may see it, from SEEN
//   types: launch, impact, hit, lost (a structure destroyed), detected (an enemy building seen), sighted (the
//          enemy battery seen), uncovered (new ground), drone-launched, drone-assigned, drone-recalled,
//          drone-hit, drone-lost, base-destroyed, base-reappeared, pushed, collapsing, collapsed,
//          moved (a battery), no-shot, outcome
// A side's view carries the events it may see, all of them, oldest first.
// The input log, match.inputs, keeps what was decided: the seed, the dice,
// the settings, both layouts and every side's order per round, so a match
// can be forked. Rolls come from match.dice, the seed by default.
// logsOf(match) gives both logs.
import { windFor, shell, playbackFor, reaches } from './ballistics.js'
import { simulate } from './sim.js'
import { random, makeTerrain } from './terrain.js'
import { crewAim } from './crew.js'
import { pieces, nameOf, KINDS, segmentOf, bandOf, whyNot, SEGMENTS } from './layout.js'
import { makeFront, frontView, emplacementsStruck, frontFire, applyFire, frontRound, frontLost, stateOf, pushedOf } from './front.js'
import { CARDS, ROUND, roundSeconds, kmh, antiDroneChance, reachOnFlat } from './cards.js'
import { gridFor, hexesWithin, groundOf, groundAt } from './hex.js'

export const CONTRACT = 6 // the view and order's version (3: the front; 4: events, fire and priorities; 5: drones, range, driving; 6: the drone's 'follow')
export const CRATER = { radius: CARDS.shell.blast } // metres: the blast reaches this far (the crater is a mark on the ground, not a hole: the ground never changes)
const SENSE_EVERY = 5 // s of game time between the points a drone's sensor is checked at
const SHOWN_EVERY = 5 // s between the points of a drone's or a battery's path kept for playback

const round2 = v => Math.round(v * 100) / 100
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const pt = p => p && Number.isFinite(+p.x) && Number.isFinite(+p.z) ? { x: round2(+p.x), z: round2(+p.z) } : null

export const FIRE = ['primary', 'manual', 'hold']
export const DRONE_ORDERS = [...SEGMENTS, 'follow', 'recall']
/**
 * An order from anything: a known fire and mode, points and override to a
 * hundredth, the override within the gun's limits. `last`: the side's last
 * order, whose fire, manual target, mode and move carry over when this one
 * leaves them out. The drone's order is for this round only.
 */
export function toOrder(o = {}, last = null) {
  let fire = FIRE.includes(o.fire) ? o.fire : null
  let manual = 'manual' in o ? pt(o.manual) : (last?.manual ?? null)
  if (!fire && 'target' in o) { manual = pt(o.target); fire = manual ? 'manual' : 'hold' } // a contract-3 order
  fire = fire || last?.fire || 'primary'
  const asked = o.mode === 'move' || o.mode === 'shoot-and-move' ? 'move' : o.mode === 'shoot' ? 'shoot' : null
  const mode = asked || last?.mode || 'shoot'
  const move = mode === 'move' ? ('move' in o ? pt(o.move) : (last?.move ?? null)) : null
  const ov = o.override || {}, num = (v, lo, hi, wrap) => v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null
    : round2(wrap ? ((+v % 360) + 360) % 360 : clamp(+v, lo, hi))
  const override = { az: num(ov.az, 0, 360, true), el: num(ov.el, 0, 85), charge: num(ov.charge, 0, 100) }
  return {
    fire, manual,
    priorities: Array.isArray(o.priorities) ? o.priorities.map(String) : null,
    mode: move ? 'move' : 'shoot', move,
    drone: DRONE_ORDERS.includes(o.drone) ? o.drone : null,
    override: Object.values(override).some(v => v !== null) ? override : null,
  }
}

// ---------- targets: the priority list ----------
export const RANK = { battery: 0, barracks: 1, depot: 2, base: 3, emplacement: 4 }
const keyFor = (side, id) => `${side}:${id}`
const batteryOf = s => s.structures[0]
const sideOf = (match, id) => match.sides.find(s => s.id === id)
const foeOf = (match, id) => match.sides.find(s => s.id !== id)
const baseOf = s => s.structures.find(x => x.kind === 'base' && x.alive) || null
const describe = (side, x) => ({ key: keyFor(side, x.id), side, id: x.id, kind: x.kind, segment: x.segment ?? null, name: x.name, x: x.x, z: x.z })

/** What side `id` can target now: the enemy buildings it knows that stand, the enemy battery while a drone sees it, and the emplacements. */
function targetables(match, id) {
  const me = sideOf(match, id), out = []
  for (const d of me.detected) {
    const x = sideOf(match, d.side).structures.find(q => q.id === d.id)
    if (x.alive) out.push(describe(d.side, x))
  }
  const foe = foeOf(match, id)
  if (foe && me.ghost?.seen && batteryOf(foe).alive) out.push({ ...describe(foe.id, batteryOf(foe)), x: me.ghost.x, z: me.ghost.z })
  for (const e of match.front.emplacements) if (e.hp > 0 && e.side !== id) out.push({ key: keyFor(e.side, e.id), side: e.side, id: e.id, kind: 'emplacement', segment: e.segment, name: `Emplacement, ${e.segment}`, x: e.x, z: e.z })
  return out
}
/** Keeps side `id`'s priority list: what is gone leaves it, what is new goes in by rank, then distance; `given` (an order's list) reorders it first. */
function rankTargets(match, id, given = null) {
  const s = sideOf(match, id), b = batteryOf(s), all = targetables(match, id), by = new Map(all.map(t => [t.key, t]))
  const score = t => [RANK[t.kind], Math.hypot(t.x - b.x, t.z - b.z)]
  const before = (p, q) => { const [a, d] = score(p), [c, e] = score(q); return a < c || (a === c && d < e) }
  let list = [...new Set(given || s.priorities || [])].filter(k => by.has(k))
  for (const t of [...all].sort((p, q) => before(p, q) ? -1 : before(q, p) ? 1 : 0)) {
    if (list.includes(t.key)) continue
    const at = list.findIndex(k => before(t, by.get(k)))
    at < 0 ? list.push(t.key) : list.splice(at, 0, t.key)
  }
  s.priorities = list
  return list.map(k => by.get(k))
}
/** Side `id`'s priority list as the view shows it: standing targets in order (the first is the primary), destroyed structures after. */
function targetsView(match, id) {
  const s = sideOf(match, id), all = new Map(targetables(match, id).map(t => [t.key, t]))
  const standing = (s.priorities || []).filter(k => all.has(k)).map((k, i) => ({ ...all.get(k), alive: true, primary: i === 0 }))
  const gone = s.detected.map(d => ({ d, x: sideOf(match, d.side).structures.find(q => q.id === d.id) })).filter(({ x }) => !x.alive)
    .map(({ d, x }) => ({ ...describe(d.side, x), alive: false, primary: false }))
  return [...standing, ...gone]
}

/**
 * A new match. `sides`: [{ id, sector, layout: { [piece id]: { x, z } } (layout.js), xp }].
 * `terrain`: the map as made (its ground types go on the board); made from the seed if not given.
 */
export function makeMatch({ seed, size, sides, dice = seed, terrain = null }) {
  const t = terrain || makeTerrain(seed, size, 8)
  const match = {
    seed, dice, size, round: 1, craters: [], outcome: null, events: [],
    board: { size, ground: groundOf(t) },
    inputs: {
      seed, dice, settings: { size, contract: CONTRACT, sides: sides.map(s => ({ id: s.id, sector: s.sector, xp: s.xp ?? 0 })) },
      setup: Object.fromEntries(sides.map(s => [s.id, structuredClone(s.layout)])), orders: [],
    },
    sides: sides.map(s => {
      const structures = pieces().map(p => ({ ...p, ...nameOf(p), x: s.layout[p.id].x, z: s.layout[p.id].z, alive: true }))
      const base = structures.find(x => x.kind === 'base')
      return {
        id: s.id, sector: s.sector, structures,
        crew: { xp: s.xp ?? 0, moved: false, bracket: null },
        shots: [], incoming: [], detected: [], lastOrder: null, priorities: [],
        uncovered: [], ghost: null, assign: null, tail: null, // tail: what its drone follows, and round what
        drone: { n: 1, state: 'home', hp: CARDS.drone.hits, x: base.x, z: base.z, route: null, next: 0, loopFrom: 0, ready: 1 },
        base: { fallen: 0, delay: 0, back: null },
      }
    }),
  }
  makeFront(match)
  for (const s of match.sides) rankTargets(match, s.id)
  return match
}

/** The loop a drone flies over enemy segment `seg`: a square the drone card's inset inside the segment's edges, clockwise from its north-west corner. */
export function patternFor(match, id, seg) {
  const foe = foeOf(match, id), b = bandOf(match.size, seg), i = CARDS.drone.inset
  const x0 = foe.sector.x0 + i, x1 = foe.sector.x1 - i, z0 = b.z0 + i, z1 = b.z1 - i
  return [{ x: x0, z: z1 }, { x: x1, z: z1 }, { x: x1, z: z0 }, { x: x0, z: z0 }]
}
/**
 * What side `id`'s drone follows on 'follow': its primary, from what the side
 * knows alone: { key, kind, name, segment, x, z, r (its circle), searching }, or
 * null with nothing to follow. The enemy battery it was following leaves the
 * target list when it goes out of sight: the drone then searches round its last
 * sighting for the card's rounds, unless `given` (an order's list) puts something else on top.
 */
export function followOf(match, id, given = null) {
  const s = sideOf(match, id), foe = foeOf(match, id), F = CARDS.drone.follow, all = new Map(targetables(match, id).map(t => [t.key, t]))
  const top = (s.priorities || []).map(k => all.get(k)).find(Boolean) || null, g = s.ghost
  if (foe && s.tail?.kind === 'battery' && g && !g.seen && match.round - g.round <= F.rounds && (!given?.length || given[0] === s.tail.key))
    return { ...describe(foe.id, batteryOf(foe)), x: g.x, z: g.z, r: F.search, searching: true }
  return top && { ...top, r: top.kind === 'barracks' ? F.clear : F.close, searching: false }
}
/** The loop round what it follows: eight corners at its radius, kept on the map. */
export function circleOf(match, { x, z, r }) {
  return Array.from({ length: 8 }, (_, i) => ({ x: round2(clamp(x + r * Math.sin(i * Math.PI / 4), 50, match.size - 50)), z: round2(clamp(z + r * Math.cos(i * Math.PI / 4), 50, match.size - 50)) }))
}
/** The loop side `id`'s drone is to fly, by its standing order. */
function loopOf(match, id) {
  const s = sideOf(match, id)
  if (s.assign !== 'follow') return s.assign ? patternFor(match, id, s.assign) : null
  const f = followOf(match, id)
  return f && circleOf(match, f)
}
/** A drone's route onto pattern `p` from where it is: straight to the nearest point of the loop, then round it for good. */
function routeOnto(p, from) {
  const n = p.length
  let best = null
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], dx = b.x - a.x, dz = b.z - a.z
    const u = clamp(((from.x - a.x) * dx + (from.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
    const q = { x: a.x + dx * u, z: a.z + dz * u }, d = Math.hypot(q.x - from.x, q.z - from.z)
    if (!best || d < best.d) best = { d, q, i }
  }
  const after = p.map((_, k) => p[(best.i + 1 + k) % n])
  return { route: [[best.q.x, best.q.z], ...after.map(v => [v.x, v.z])], next: 0, loopFrom: 1 }
}

/** Whether side `id`'s battery stands within a standing depot's supply radius of its own. */
export function supplied(match, id, at = null) {
  const s = sideOf(match, id), b = at || batteryOf(s)
  return s.structures.some(x => x.kind === 'depot' && x.alive && Math.hypot(x.x - b.x, x.z - b.z) <= CARDS.depot.supply)
}
/** Where side `id`'s battery may drive to: the point, kept inside its own sector by the card's margin. */
export function moveGoal(match, id, to) {
  const s = sideOf(match, id), m = CARDS.battery.margin
  return { x: round2(clamp(to.x, s.sector.x0 + m, s.sector.x1 - m)), z: round2(clamp(to.z, m, match.size - m)) }
}

/**
 * Who may see an event, by its type: the one fog rule. 'all': both sides
 * (craters, the front and the end are public); 'self': only the side that
 * caused it; 'both': the side that caused it and the side it touched (a hit
 * and what it destroyed, a drone shot at by a barracks). A hit on an
 * emplacement is public, as the front is.
 */
export const SEEN = {
  launch: 'self', impact: 'all', hit: 'both', lost: 'both', detected: 'self', sighted: 'self', uncovered: 'self',
  'drone-launched': 'self', 'drone-assigned': 'self', 'drone-recalled': 'self', 'drone-hit': 'both', 'drone-lost': 'both',
  'base-destroyed': 'both', 'base-reappeared': 'self',
  pushed: 'all', collapsing: 'all', collapsed: 'all', moved: 'self', outcome: 'all', 'no-shot': 'self',
}
export function visibleTo(match, e) {
  const all = match.sides.map(s => s.id)
  const rule = e.type === 'hit' && e.touched?.kind === 'emplacement' ? 'all' : SEEN[e.type]
  if (rule === 'all') return all
  if (rule === 'self') return [e.side]
  return all.filter(id => id === e.side || id === e.touched?.side)
}
function emit(match, e) {
  const ev = { seq: match.events.length, round: match.round, t: 0, side: null, touched: null, ...e }
  ev.visibleTo = visibleTo(match, ev)
  match.events.push(ev)
  return ev
}
/** Both logs, as plain JSON: what happened, and what was decided. */
export const logsOf = match => structuredClone({ events: match.events, inputs: match.inputs })

/**
 * The structures and emplacements (any side's) the blast at `impact` reaches:
 * their footprint within the crater's radius. `posAt(side, id)`: where a
 * structure stands when the shell lands, for one that moves (a battery).
 */
export function struck(match, impact, posAt = null) {
  const out = []
  for (const s of match.sides) for (const x of s.structures) {
    if (!x.alive) continue
    const k = KINDS[x.kind], p = (posAt && posAt(s.id, x.id)) || x
    const dx = Math.max(0, Math.abs(impact.x - p.x) - k.w / 2), dz = Math.max(0, Math.abs(impact.z - p.z) - k.d / 2)
    if (Math.hypot(dx, dz) <= CRATER.radius) out.push({ side: s.id, id: x.id, kind: x.kind, name: x.name })
  }
  for (const e of emplacementsStruck(match, impact, CRATER.radius)) out.push({ side: e.side, id: e.id, kind: 'emplacement', name: 'Emplacement' })
  return out
}

/** The match's random source for a side in a round: from the seed alone, so a round can be replayed. */
export function randomFor(match, id, round = match.round, stream = 0) {
  return random((((match.dice ?? match.seed) ^ Math.imul(round, 0x9e3779b1)) ^ Math.imul(id, 0x85ebca6b) ^ Math.imul(stream, 0x27d4eb2f)) >>> 0)
}

/** The crew's firing solution for `order` from where the battery stands (src/crew.js); it keeps the crew's bracket. */
export function gunnery(match, id, order, terrain, wind) {
  const s = sideOf(match, id), b = batteryOf(s)
  const r = crewAim(terrain, {
    from: { x: b.x, z: b.z }, wind, xp: s.crew.xp, moved: s.crew.moved,
    bracket: s.crew.bracket, rnd: randomFor(match, id), override: order.override, target: order.target,
  })
  s.crew.bracket = r.bracket
  return r
}

// a track's points with their times: one every 0.2 s from the start, the last at `end`
const timed = (track, end) => track.map((p, i) => ({ t: i === track.length - 1 ? end : Math.min(end, i * 0.2), x: p[0], y: p[1], z: p[2] }))
function along(points, t) { // where a timed track stands at time t
  if (!points.length) return null
  if (t <= points[0].t) return points[0]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    if (t <= b.t) { const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1; return { t, x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u } }
  }
  return points.at(-1)
}
const thin = (points, every) => points.filter((p, i) => i === 0 || i === points.length - 1 || Math.floor(p.t / every) !== Math.floor(points[i - 1].t / every))
  .map(p => [round2(p.x), round2(p.y), round2(p.z)])
const inSector = (p, sec) => p.x >= sec.x0 && p.x <= sec.x1

/**
 * Resolves the round from the orders ({ [side id]: order }). The round's game
 * time runs in one simulation: every shell, drone and driving battery over
 * the same ground. Then the barracks shoot at the drones that came near, the
 * drones' sensors uncover what they flew over until they fell, the shells'
 * damage is judged where everything stood when each landed (a crater is a
 * mark: the ground never changes), and the front fights. The order the sides are listed in doesn't matter.
 * Returns { round, wind, seconds, shots: [{ side, n, order, aim, crew, track, impact, seconds, playback, hits, seen }],
 *           moves: { [side id]: { from, to, moved, arrived, track } },
 *           drones: { [side id]: { n, track, lost, hits, state } },
 *           front: { shots, placed, collapsed: [{ side, segment }] }, outcome }.
 */
export function resolveRound(match, terrain, orders) {
  const round = match.round, wind = windFor(match.seed, round), T = roundSeconds()
  const given = {}, parsed = {}, shots = [], drivers = {}, flyers = {}
  const grid = gridFor(match.size)

  // the bases that come back, and the drones that are ready again
  for (const s of match.sides) {
    if (s.base.back === round) {
      const at = baseSpot(match, s, terrain)
      const n = s.structures.filter(x => x.kind === 'base').length + 1
      const b = { id: `base-${n}`, kind: 'base', ...nameOf({ kind: 'base' }), x: at.x, z: at.z, alive: true }
      s.structures.push(b); s.base.back = null
      emit(match, { type: 'base-reappeared', side: s.id, touched: { side: s.id, id: b.id, kind: 'base', name: b.name }, at: { x: b.x, z: b.z } })
    }
    const base = baseOf(s)
    if (s.drone.state === 'down' && base && s.drone.ready <= round)
      Object.assign(s.drone, { n: s.drone.n + 1, state: 'home', hp: CARDS.drone.hits, x: base.x, z: base.z, route: null })
  }

  // the orders: the drone's, the battery's driving, then what it fires on
  for (const s of match.sides) {
    const order = orders[s.id] ? toOrder(orders[s.id], s.lastOrder) : s.lastOrder
    if (!order) continue
    parsed[s.id] = order
    s.lastOrder = given[s.id] = { ...order, priorities: null, drone: null } // the list is kept with the side; the drone's order is once
    if (orders[s.id]) match.inputs.orders.push({ round, side: s.id, order: structuredClone(order) })
    const d = s.drone, base = baseOf(s)
    if (order.drone === 'recall' && (s.assign || d.state === 'out')) {
      s.assign = s.tail = null
      if (d.state === 'out' && base) Object.assign(d, { state: 'back', route: [[base.x, base.z]], next: 0, loopFrom: 0 })
      emit(match, { type: 'drone-recalled', side: s.id, touched: { side: s.id, id: `drone-${d.n}`, kind: 'drone', name: 'Drone' }, at: { x: d.x, z: d.z } })
    } else if (order.drone && order.drone !== 'recall' && order.drone !== s.assign) {
      s.assign = order.drone; s.tail = null
      if (s.assign !== 'follow' && (d.state === 'out' || d.state === 'back')) Object.assign(d, { state: 'out', ...routeOnto(patternFor(match, s.id, s.assign), d) })
      emit(match, { type: 'drone-assigned', side: s.id, touched: { side: s.id, id: `drone-${d.n}`, kind: 'drone', name: 'Drone' }, segment: s.assign, at: { x: d.x, z: d.z } })
    }
  }
  for (const s of match.sides) { // a drone at home with a standing assignment takes off
    const d = s.drone
    if (s.assign === 'follow') { // on the primary: sent round it anew when it has moved, or is another
      const given = parsed[s.id]?.priorities ?? null
      rankTargets(match, s.id, given)
      const f = followOf(match, s.id, given), was = s.tail
      if (f && (d.state === 'back' || (d.state === 'out' && !(was && was.key === f.key && was.x === f.x && was.z === f.z && was.r === f.r)))) Object.assign(d, { state: 'out', ...routeOnto(circleOf(match, f), d) })
      s.tail = f && { key: f.key, kind: f.kind, x: f.x, z: f.z, r: f.r }
    }
    const loop = d.state === 'home' && s.assign && baseOf(s) && loopOf(match, s.id)
    if (loop) {
      Object.assign(d, { state: 'out', ...routeOnto(loop, d) })
      emit(match, { type: 'drone-launched', side: s.id, touched: { side: s.id, id: `drone-${d.n}`, kind: 'drone', name: 'Drone' }, segment: s.assign, at: { x: d.x, z: d.z } })
    }
    if (d.state === 'out' || d.state === 'back') flyers[s.id] = { id: `drone-${s.id}`, model: 'drone', pos: [d.x, 0, d.z], route: d.route, next: d.next, loop: d.state === 'out', loopFrom: d.loopFrom, speed: kmh(CARDS.drone.speed), alt: CARDS.drone.altitude }
  }

  for (const s of match.sides) {
    const order = given[s.id], b = batteryOf(s)
    const list = rankTargets(match, s.id, parsed[s.id]?.priorities ?? null)
    if (!order || !b.alive) continue
    if (order.mode === 'move' && order.move) {
      const goal = moveGoal(match, s.id, order.move)
      if (Math.hypot(goal.x - b.x, goal.z - b.z) > 1) {
        drivers[s.id] = { id: `battery-${s.id}`, model: 'vehicle', pos: [b.x, 0, b.z], goal: [goal.x, goal.z], speeds: { sand: kmh(CARDS.battery.speed.sand), rock: kmh(CARDS.battery.speed.rock) } }
        if (!CARDS.battery.firesWhileMoving) { emit(match, { type: 'no-shot', side: s.id, why: 'driving' }); continue }
      }
    }
    // what it fires on: the primary, the manual coordinate, or nothing
    // (on the primary: the first target on the list in reach, so the list's order says what comes next)
    let target = null, key = null, why = null, skipped = null
    const full = order.override && ['az', 'el', 'charge'].every(k => order.override[k] !== null)
    if (order.fire === 'primary') {
      const first = full ? list[0] : list.find(t => reaches(terrain, b, t).ok)
      if (first) { target = { x: first.x, z: first.z }; key = first.key; if (first !== list[0]) skipped = list[0].key }
      else why = list[0] ? 'out of range' : 'no primary target'
    } else if (order.fire === 'manual') { if (order.manual) target = order.manual; else why = 'no manual target' }
    else why = 'holding fire'
    if (target && !supplied(match, s.id)) { why = 'no fuel depot in reach'; target = null }
    if (target && !full && order.fire === 'manual' && !reaches(terrain, b, target).ok) { why = 'out of range'; target = null }
    if (!target) { emit(match, { type: 'no-shot', side: s.id, why }); continue }
    const aimed = { ...order, target }
    const g = gunnery(match, s.id, aimed, terrain, wind)
    shots.push({ side: s.id, n: s.shots.length + 1, order: aimed, key, skipped, from: { x: b.x, z: b.z }, aim: g.aim, crew: g.shot })
  }

  // the round's game time: shells, drones and driving batteries, all in one world
  const id = f => `shot-${f.side}`
  const run = simulate({
    ground: terrain, wind, groundAt: (x, z) => groundAt(match.board, x, z),
    bodies: [...shots.map(f => shell(terrain, id(f), f.from, f.aim, { side: f.side })), ...Object.values(flyers), ...Object.values(drivers)],
  }, T)
  const ended = bodyId => run.events.find(e => e.id === bodyId)
  for (const f of shots) {
    const e = ended(id(f))
    f.track = run.tracks[id(f)]
    f.impact = e && e.type === 'impact' ? e.at : null
    f.seconds = e ? e.t : run.time
    f.playback = playbackFor(f.seconds)
    f.seen = []
    emit(match, { type: 'launch', side: f.side, n: f.n, at: { x: f.from.x, z: f.from.z }, target: f.order.target, key: f.key, skipped: f.skipped, aim: { ...f.aim } })
  }
  for (const f of shots) emit(match, { type: 'impact', t: f.seconds, side: f.side, n: f.n, at: f.impact && { x: f.impact.x, z: f.impact.z }, lost: !f.impact })

  // where each battery stands through the round (a driving one along its way)
  const paths = {}
  for (const s of match.sides) {
    const b = batteryOf(s), dv = drivers[s.id]
    if (dv) { const e = ended(dv.id); paths[s.id] = timed(run.tracks[dv.id], e ? e.t : T) }
    else paths[s.id] = [{ t: 0, x: b.x, y: 0, z: b.z }]
  }
  const batteryAt = (sid, t) => along(paths[sid], t)
  const posAt = t => (sid, xid) => xid === 'battery' ? batteryAt(sid, t) : null

  // the drones: each barracks rolls once against each enemy drone that came within reach, at its nearest
  const drones = {}
  for (const s of match.sides) {
    const fl = flyers[s.id]
    if (!fl) continue
    const e = ended(fl.id)
    drones[s.id] = { n: s.drone.n, points: timed(run.tracks[fl.id], e ? e.t : T), arrived: !!e, lost: null, hits: 0 }
  }
  const rolls = []
  for (const s of match.sides) for (const x of s.structures) {
    if (x.kind !== 'barracks' || !x.alive) continue
    for (const o of match.sides) {
      if (o === s || !drones[o.id]) continue
      let best = null
      for (const p of drones[o.id].points) { const d = Math.hypot(p.x - x.x, p.z - x.z); if (!best || d < best.d) best = { d, t: p.t, x: p.x, z: p.z } }
      if (best && best.d <= CARDS.barracks.antiDrone.radius) rolls.push({ by: s, bk: x, foe: o, ...best })
    }
  }
  rolls.sort((a, b) => a.t - b.t || a.by.id - b.by.id || (a.bk.id < b.bk.id ? -1 : 1))
  const dice = randomFor(match, 0, round, 7)
  for (const r of rolls) {
    const dr = drones[r.foe.id], d = r.foe.drone, roll = dice() // drawn for every roll, so one never shifts the next
    if (dr.lost) continue
    const chance = antiDroneChance(r.d)
    if (roll >= chance) continue
    const kill = r.d <= CARDS.barracks.antiDrone.kill
    d.hp = kill ? 0 : d.hp - 1; dr.hits++
    const touched = { side: r.foe.id, id: `drone-${d.n}`, kind: 'drone', name: 'Drone' }
    emit(match, { type: 'drone-hit', t: r.t, side: r.by.id, touched, by: r.bk.id, distance: Math.round(r.d), hp: d.hp, at: { x: round2(r.x), z: round2(r.z) } })
    if (d.hp <= 0) {
      dr.lost = { t: r.t, why: kill ? 'overhead' : 'shot down' }
      emit(match, { type: 'drone-lost', t: r.t, side: r.by.id, touched, why: dr.lost.why, at: { x: round2(r.x), z: round2(r.z) } })
    }
  }
  for (const dr of Object.values(drones)) if (dr.lost) dr.points = dr.points.filter(p => p.t <= dr.lost.t)

  // what the drones' sensors covered, until each fell: ground, buildings, and the enemy battery
  for (const s of match.sides) {
    const dr = drones[s.id], foe = foeOf(match, s.id)
    if (!dr || !foe) continue
    const open = new Set(s.uncovered), before = open.size, R = CARDS.drone.sensor
    const looks = dr.points.filter((p, i) => i === 0 || i === dr.points.length - 1 || Math.floor(p.t / SENSE_EVERY) !== Math.floor(dr.points[i - 1].t / SENSE_EVERY))
    let lastSight = null
    for (const p of looks) {
      for (const h of hexesWithin(grid, p.x, p.z, R)) open.add(h)
      for (const x of foe.structures) {
        if (!x.alive || x.kind === 'battery' || s.detected.some(d => d.side === foe.id && d.id === x.id)) continue
        if (Math.hypot(x.x - p.x, x.z - p.z) > R) continue
        s.detected.push({ side: foe.id, id: x.id, round, n: null })
        emit(match, { type: 'detected', t: round2(p.t), side: s.id, touched: { side: foe.id, id: x.id, kind: x.kind, name: x.name }, at: { x: x.x, z: x.z } })
      }
      const fb = batteryAt(foe.id, p.t)
      if (batteryOf(foe).alive && Math.hypot(fb.x - p.x, fb.z - p.z) <= R) lastSight = { t: p.t, x: round2(fb.x), z: round2(fb.z) }
    }
    if (lastSight) {
      s.ghost = { x: lastSight.x, z: lastSight.z, round, seen: false }
      emit(match, { type: 'sighted', t: round2(lastSight.t), side: s.id, touched: { side: foe.id, id: 'battery', kind: 'battery', name: batteryOf(foe).name }, at: { x: lastSight.x, z: lastSight.z } })
    }
    const fresh = open.size - before
    s.uncovered = [...open].sort((a, b) => a - b)
    if (fresh) emit(match, { type: 'uncovered', t: T, side: s.id, hexes: fresh, total: open.size })
  }

  // the damage, judged where everything stood when each shell landed, before any crater changes the ground:
  // the shells' and the front's together, every emplacement that stood at the start of the round firing
  const front = { shots: frontFire(match) }
  for (const f of shots) f.hits = f.impact ? struck(match, f.impact, posAt(f.seconds)) : []
  for (const f of shots) for (const h of f.hits) {
    emit(match, { type: 'hit', t: f.seconds, side: f.side, n: f.n, touched: { ...h }, at: { x: f.impact.x, z: f.impact.z } })
    if (h.kind === 'emplacement') { match.front.emplacements.find(e => e.id === h.id).hp = 0; continue }
    const o = sideOf(match, h.side), x = o.structures.find(q => q.id === h.id)
    if (!x.alive) continue
    const p = posAt(f.seconds)(h.side, h.id)
    if (p) { x.x = round2(p.x); x.z = round2(p.z) } // a battery hit on the move stops where it was hit
    x.alive = false
    emit(match, { type: 'lost', t: f.seconds, side: f.side, n: f.n, touched: { ...h }, at: { x: x.x, z: x.z } })
    if (x.kind === 'base') { // the base falls, and its drone with it; it comes back elsewhere, later each time
      o.base.fallen++; o.base.delay = o.base.fallen === 1 ? CARDS.base.respawn.first : o.base.delay + CARDS.base.respawn.more
      o.base.back = round + o.base.delay + 1
      emit(match, { type: 'base-destroyed', t: f.seconds, side: f.side, n: f.n, touched: { ...h }, at: { x: x.x, z: x.z }, back: o.base.back })
      const d = o.drone, dr = drones[o.id]
      if (d.state !== 'down') {
        if (dr && !dr.lost) { dr.lost = { t: f.seconds, why: 'with its base' }; dr.points = dr.points.filter(q => q.t <= f.seconds) }
        if (!dr) Object.assign(d, { state: 'down', route: null, ready: o.base.back }) // it was at home
        d.hp = 0
        emit(match, { type: 'drone-lost', t: f.seconds, side: f.side, touched: { side: o.id, id: `drone-${d.n}`, kind: 'drone', name: 'Drone' }, why: 'with its base', at: { x: x.x, z: x.z } })
      }
    }
  }
  applyFire(match, front.shots)
  for (const f of shots) {
    const s = sideOf(match, f.side), impact = f.impact && { x: f.impact.x, z: f.impact.z }
    s.shots.push({
      n: f.n, round, fire: f.order.fire, key: f.key, target: f.order.target, aim: { ...f.aim }, override: !!f.order.override, crew: { ...f.crew }, impact, seconds: f.seconds,
      result: !impact ? 'lost' : f.hits.length ? 'hit' : 'miss', hits: f.hits.map(h => ({ ...h })),
    })
    s.crew.xp += 1 + 3 * f.hits.filter(h => h.side !== s.id).length
    if (!impact) continue
    match.craters.push(impact)
    for (const o of match.sides) if (o !== s) o.incoming.push({ round, impact, lost: f.hits.filter(h => h.side === o.id).map(h => h.name) })
  }

  // the round ends: batteries where they drove to, drones where they flew
  const moves = {}
  for (const s of match.sides) {
    const b = batteryOf(s), dv = drivers[s.id]
    if (!dv) { s.crew.moved = false; continue }
    const path = paths[s.id], from = { x: path[0].x, z: path[0].z }
    if (b.alive) { const end = path.at(-1); b.x = round2(end.x); b.z = round2(end.z) }
    const arrived = !!ended(dv.id) && b.alive
    const m = moves[s.id] = { from, to: { x: b.x, z: b.z }, moved: Math.round(Math.hypot(b.x - from.x, b.z - from.z)), arrived, track: thin(path, SHOWN_EVERY), blocked: null }
    s.crew.moved = m.moved > 0.5
    if (arrived && s.lastOrder) s.lastOrder = { ...s.lastOrder, mode: 'shoot', move: null } // there: it stops, and fires next round
    emit(match, { type: 'moved', t: T, side: s.id, touched: { side: s.id, id: b.id, kind: 'battery', name: b.name }, from, at: m.to, moved: m.moved, arrived, ground: groundAt(match.board, from.x, from.z) })
  }
  const flown = {}
  for (const s of match.sides) {
    const dr = drones[s.id], d = s.drone
    if (!dr) continue
    const end = dr.points.at(-1)
    d.x = round2(end.x); d.z = round2(end.z)
    if (dr.lost || d.hp <= 0) Object.assign(d, { state: 'down', hp: 0, route: null, ready: baseOf(s) ? round + CARDS.drone.replace + 1 : (s.base.back ?? round + 1) })
    else if (dr.arrived) Object.assign(d, { state: 'home', route: null })
    else { const live = run.bodies.find(x => x.id === flyers[s.id].id); d.next = live.next; d.route = live.route }
    flown[s.id] = { n: dr.n, track: thin(dr.points, SHOWN_EVERY), lost: dr.lost, hits: dr.hits, state: d.state }
  }
  for (const s of match.sides) { // the enemy battery: seen if a drone of ours covers it as the round ends
    const foe = foeOf(match, s.id), d = s.drone, fb = foe && batteryOf(foe)
    if (!foe) continue
    const watching = (d.state === 'out' || d.state === 'back') && fb.alive && Math.hypot(fb.x - d.x, fb.z - d.z) <= CARDS.drone.sensor
    if (watching) s.ghost = { x: fb.x, z: fb.z, round, seen: true }
    else if (s.ghost) s.ghost = { ...s.ghost, seen: false }
  }

  // the front's round ends: replacements, and segments that collapse
  const was = match.sides.map(s => SEGMENTS.map(seg => ({ side: s.id, seg, state: stateOf(match, s.id, seg), pushed: pushedOf(match, s.id, seg) }))).flat()
  Object.assign(front, frontRound(match))
  for (const w of was) {
    const foe = foeOf(match, w.side)?.id ?? null, state = stateOf(match, w.side, w.seg), pushed = pushedOf(match, w.side, w.seg)
    const e = { t: T, side: foe, touched: { side: w.side, segment: w.seg }, pushed: Math.round(pushed * 100) / 100 }
    if (state === 'collapsed' && w.state !== 'collapsed') emit(match, { type: 'collapsed', ...e })
    else if (state === 'collapsing' && w.state === 'holding') emit(match, { type: 'collapsing', ...e })
    else if (state !== 'collapsed' && pushed - w.pushed >= 0.05) emit(match, { type: 'pushed', ...e })
  }
  for (const s of match.sides) rankTargets(match, s.id) // what was destroyed leaves the list, what was seen joins it
  // the match is over once one side or none is still in: a battery standing, and a segment not collapsed
  if (!match.outcome) {
    const why = s => !batteryOf(s).alive ? 'battery' : frontLost(match, s.id) ? 'front' : null
    const out = Object.fromEntries(match.sides.map(s => [s.id, why(s)]))
    const standing = match.sides.filter(s => !out[s.id])
    if (standing.length <= 1) {
      match.outcome = { winner: standing[0]?.id ?? null, round, why: out }
      emit(match, { type: 'outcome', t: T, side: match.outcome.winner, winner: match.outcome.winner, why: { ...out } })
    } else if (round >= ROUND.max) { // the cap: both still in, nobody won
      const why = Object.fromEntries(match.sides.map(s => [s.id, 'rounds']))
      match.outcome = { winner: null, round, why }
      emit(match, { type: 'outcome', t: T, side: null, winner: null, why: { ...why } })
    }
  }
  match.round++
  return { round, wind, seconds: T, shots, moves, drones: flown, front, outcome: match.outcome }
}

/** Where a fallen base comes back: a free spot in another of the side's segments, from the match's dice. */
function baseSpot(match, s, terrain) {
  const old = s.structures.filter(x => x.kind === 'base').at(-1), was = old ? segmentOf(match.size, old.z) : null
  const rnd = randomFor(match, s.id, match.round, 11), others = SEGMENTS.filter(g => g !== was)
  const placed = s.structures.filter(x => x.alive).map(x => ({ id: x.id, kind: x.kind, x: x.x, z: x.z }))
  for (let i = 0; i < 600; i++) {
    const seg = others[Math.floor(rnd() * others.length)], band = bandOf(match.size, seg)
    const x = s.sector.x0 + (0.05 + rnd() * 0.9) * (s.sector.x1 - s.sector.x0), z = band.z0 + (0.1 + rnd() * 0.8) * (band.z1 - band.z0)
    if (!whyNot(terrain, s.sector, { id: 'base', kind: 'base', segment: seg }, x, z, placed)) return { x: Math.round(x), z: Math.round(z) }
  }
  return { x: old.x, z: old.z } // nowhere else: where it was
}

/** What side `id` may know this round: its own things and shots, the ground its drones uncovered, and what they saw. */
export function viewFor(match, id, timeLeftMs = 0) {
  const me = sideOf(match, id), b = batteryOf(me), foe = foeOf(match, id)
  const mine = kind => me.structures.filter(x => x.kind === kind).map(({ id, segment, x, z, alive }) => ({ id, segment, x, z, alive }))
  const base = baseOf(me) || me.structures.filter(x => x.kind === 'base').at(-1), d = me.drone
  const flying = d.state === 'out' || d.state === 'back'
  const theirs = foe && (foe.drone.state === 'out' || foe.drone.state === 'back') && inSector(foe.drone, me.sector) ? [{ x: foe.drone.x, z: foe.drone.z }] : []
  return structuredClone({
    version: CONTRACT, side: id, round: match.round, timeLeftMs,
    wind: windFor(match.seed, match.round),
    map: { seed: match.seed, size: match.size, craters: match.craters, ground: match.board.ground },
    sectors: match.sides.map(s => ({ side: s.id, ...s.sector })),
    me: {
      battery: { x: b.x, z: b.z, alive: b.alive, xp: me.crew.xp, moving: me.crew.moved, bracket: me.crew.bracket,
        moveTo: me.lastOrder?.mode === 'move' ? me.lastOrder.move : null, supplied: supplied(match, id), reach: Math.round(reachOnFlat()) },
      barracks: mine('barracks'), depots: mine('depot'),
      base: { id: base.id, x: base.x, z: base.z, alive: base.alive, back: me.base.back },
      drone: { n: d.n, state: d.state, hp: d.hp, x: d.x, z: d.z, order: me.assign, segment: SEGMENTS.includes(me.assign) ? me.assign : null, pattern: loopOf(match, id), follow: me.assign === 'follow' ? followOf(match, id) : null, ready: d.state === 'down' ? d.ready : null, flying },
    },
    myShots: me.shots,
    incoming: me.incoming,
    uncovered: me.uncovered,
    detected: me.detected.map(e => {
      const x = sideOf(match, e.side).structures.find(q => q.id === e.id)
      return { ...describe(e.side, x), alive: x.alive, round: e.round }
    }),
    enemy: { battery: me.ghost ? { ...me.ghost } : null, drones: theirs },
    targets: targetsView(match, id),
    front: frontView(match, id),
    outcome: outcomeFor(match, id),
    events: match.events.filter(e => e.visibleTo.includes(id)),
  })
}

/**
 * What side `id` may see of a round just resolved, for playing it back: its
 * own shell whole, the enemy's only over its own sector, its battery's drive,
 * its drone's flight, and the enemy's drone only over its own ground. The
 * screen plays this back in solo; the match room sends it to each seat.
 */
export function playedFor(match, result, id) {
  const me = sideOf(match, id), foe = foeOf(match, id)
  const mine = result.shots.find(f => f.side === id), theirs = result.shots.find(f => f.side !== id)
  let them = null
  if (theirs && foe) {
    const part = theirs.track.filter(p => inSector({ x: p[0] }, me.sector))
    const share = theirs.track.length ? part.length / theirs.track.length : 0
    if (part.length > 1) them = { n: theirs.n, track: part.map(p => p.map(round2)), playback: Math.max(1.5, theirs.playback * share), seconds: theirs.seconds * share, impact: theirs.impact && { x: round2(theirs.impact.x), z: round2(theirs.impact.z) } }
  }
  const mv = result.moves[id], dr = result.drones[id], fd = foe && result.drones[foe.id]
  const over = fd ? fd.track.filter(p => inSector({ x: p[0] }, me.sector)) : []
  return {
    round: result.round, wind: result.wind, seconds: result.seconds,
    mine: mine ? {
      n: mine.n, track: mine.track.map(p => p.map(round2)), playback: mine.playback, seconds: mine.seconds,
      impact: mine.impact && { x: round2(mine.impact.x), z: round2(mine.impact.z) }, aim: { ...mine.aim }, target: { ...mine.order.target }, seen: [],
    } : null,
    theirs: them,
    moved: mv ? { from: mv.from, to: mv.to, moved: mv.moved, arrived: mv.arrived, track: mv.track } : null,
    drone: dr ? { n: dr.n, track: dr.track, lost: dr.lost, hits: dr.hits, state: dr.state } : null,
    enemyDrone: over.length > 1 ? { track: over } : null,
    collapsed: (result.front.collapsed ?? []).map(c => ({ side: c.side, segment: c.segment })),
  }
}

/** Side `id` gives up: the match ends at once, lost for it (an outcome event says so). */
/** `reason`: 'surrender', or 'left' (a seat that stayed disconnected past the grace period, in a match between people). */
export function surrender(match, id, reason = 'surrender') {
  if (match.outcome) return match.outcome
  const why = Object.fromEntries(match.sides.map(s => [s.id, s.id === id ? reason : null]))
  const winner = match.sides.find(s => s.id !== id)?.id ?? null
  match.outcome = { winner, round: match.round, why }
  emit(match, { type: 'outcome', side: winner, winner, why: { ...why } })
  return match.outcome
}

/** How the match ended for side `id`, or null while it goes on. */
export function outcomeFor(match, id) {
  const o = match.outcome
  if (!o) return null
  const said = { battery: ['your battery is destroyed', 'the enemy battery is destroyed'], front: ['your whole front has collapsed', 'the enemy\'s whole front has collapsed'], surrender: ['you surrendered', 'the enemy surrendered'], left: ['you left the match', 'the enemy left the match'] }
  if (o.winner === null && Object.values(o.why).includes('rounds')) return { result: 'stalemate', round: o.round, reason: `${ROUND.max} rounds, and neither side broke` }
  if (o.winner === null) return { result: 'draw', round: o.round, reason: 'both sides went out in the same round' }
  const loser = Object.keys(o.why).find(k => o.why[k])
  return o.winner === id
    ? { result: 'won', round: o.round, reason: said[o.why[loser]][1] }
    : { result: 'lost', round: o.round, reason: said[o.why[id]][0] }
}

/**
 * The stand-in opponent from slice 1: it shoots somewhere into another
 * side's sector, picked at random. It reads only its view, so it can't see
 * anyone's buildings. (The checks still use it.)
 */
export function standIn(view, rnd) {
  const theirs = view.sectors.filter(s => s.side !== view.side)
  const sec = theirs[Math.floor(rnd() * theirs.length)]
  const size = view.map.size
  return toOrder({ fire: 'manual', mode: 'shoot', manual: { x: sec.x0 + (0.1 + rnd() * 0.8) * (sec.x1 - sec.x0), z: (0.1 + rnd() * 0.8) * size } })
}
