// Every seat is played by a controller: a person, a built-in AI or an
// outside bot. Each round a controller gets its side's view and returns an
// order; the round is resolved from the orders alone. No Babylon and no DOM,
// so a match also runs headless in Node, and later on the server.
//
// Positions are map metres (0..size), as in terrain.js, sim.js and layout.js.
//
//   view = {
//     version, side, round, timeLeftMs, wind: { speed, dir },
//     map: { seed, size, craters: [{ x, z }] },              // the terrain isn't secret
//     sectors: [{ side, x0, x1, rear }],                     // the home sectors, also public
//     me: { battery: { x, z, alive, xp, moving, bracket }, barracks: [{ id, segment, x, z, alive }], depots: [...] },
//     myShots: [{ n, round, target, aim: { az, el, charge }, override, crew: { k, level, error, windRead, lucky, sure },
//                 impact: { x, z } | null, seconds, result, hits }],
//     incoming: [{ round, impact: { x, z }, lost: [names] }], // under fog, only craters, and what you lost
//     detected: [{ key, side, id, kind, segment, name, x, z, alive, round, n }], // what your shells' paths have shown you
//     targets: [{ key, side, id, kind, segment, name, x, z, alive, primary }], // your priority list: standing targets in order
//              (the first is the primary), then destroyed structures at the bottom
//     front: { emplacements: [{ id, side, x, z, segment, hp }],      // the front line: both sides see all of it
//              segments: [{ segment, mine, theirs, state, theirState }] }, // state: holding | collapsing | collapsed
//     outcome: null | { result: 'won' | 'lost' | 'draw', round, reason },
//     events: [event],  // every event of the match this side may see, all rounds, oldest first (see below)
//   }
//   order = { fire: 'primary' | 'manual' | 'hold', manual: { x, z } | null, priorities: [key] | null,
//             mode: 'shoot' | 'shoot-and-move', move: { x, z } | null,
//             override: { az, el, charge } | null }          // degrees, degrees, percent; any of the three may be null
//
// What the battery fires on: 'primary', the first standing target of the
// side's priority list; 'manual', the order's own coordinate (a spot on the
// ground); 'hold', nothing (the battery stays quiet). No primary, or no
// manual coordinate: no shot, and a 'no-shot' event says why. A target's key
// is "<side>:<id>" (a structure's id, or an emplacement's). The priority list
// is kept with the match: by default every target the side can see, ranked
// battery > barracks > depot > emplacement, then by distance; a target newly
// seen goes in by that rank; a destroyed one leaves it, so the next becomes
// primary by itself; an order's `priorities` reorders it, and the order is
// kept. `fire`, `manual` and the list persist from round to round until an
// order changes them. For one release a contract-3 order still works: its
// `target` is read as a manual target (none: hold).
//
// The crew turns an order into a firing solution (src/crew.js): the azimuth
// comes free from the target, the crew works out elevation and charge,
// bracketing as it goes, and an override replaces any of the three. A side
// whose controller doesn't answer repeats its last order. A battery that moves fires from where it started the round,
// is hit there, and stands at its new place when the round ends; it moves
// only inside a segment whose fuel depot stands. Fog: you see the enemy's
// structures only once a shell of yours has flown over them; each shell
// clears the fog FOG.reveal metres either side of its path, and FOG.impact
// metres all round where it lands (the spotters see the burst). A side whose
// the front fights by itself (src/front.js), decided in the same resolve.
// A side is out when its battery is destroyed or all three of its segments
// have collapsed; the last side in wins, and if the last ones go out in the
// same round it is a draw.
//
// Events (see "Events: what a match is made of" in the concept): everything
// a resolve produces goes into the match's event log, match.events:
//   event = { seq, round, t, type, side, touched, at, visibleTo, ... }
//     seq:     its place in the log, from 0; a client keeps the last seq it has read as its cursor
//     t:       seconds into the round's resolve (shells' flight time; the round's end for what happens then)
//     side:    the side that caused it; touched: what it touched ({ side, id, kind, name } or { side, segment })
//     visibleTo: the sides that may see it, from SEEN (the same fog rule the view's fields follow)
//   types: launch, impact, hit, lost (a structure destroyed), detected, pushed, collapsing, collapsed,
//          moved (a battery), outcome
// A side's view carries the events it may see, all of them, oldest first;
// the screen counts what is new past its own cursor. The input log,
// match.inputs, keeps what was decided: the seed, the dice, the settings,
// both layouts and every side's order per round, so a match can be forked.
// Rolls (the crew's, the front's) come from match.dice, the seed by default:
// a fork may keep the dice or roll new ones. logsOf(match) gives both logs.
import { windFor, shell, playbackFor } from './ballistics.js'
import { simulate } from './sim.js'
import { crater, random } from './terrain.js'
import { crewAim } from './crew.js'
import { pieces, nameOf, KINDS, segmentOf, SEGMENTS } from './layout.js'
import { makeFront, frontView, emplacementsStruck, frontFire, applyFire, frontRound, frontLost, stateOf, pushedOf } from './front.js'

export const CONTRACT = 4 // the view and order's version, so old bots keep working (3: the front; 4: events, fire and priorities)
export const CRATER = { radius: 40, depth: 9 } // metres: the blast reaches this far, and the crater it leaves
export const MOVE = { speed: 250, margin: 50 } // metres a battery moves in a round; how far it keeps inside its sector
export const FOG = { reveal: 200, impact: 600 } // metres either side of a shell's path that it clears; metres all round its impact

const round2 = v => Math.round(v * 100) / 100
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

export const FIRE = ['primary', 'manual', 'hold']
/**
 * An order from anything: a known fire and mode, points and override to a
 * hundredth, the override within the gun's limits. `last`: the side's last
 * order, whose fire and manual target carry over when this one leaves them out.
 */
export function toOrder(o = {}, last = null) {
  const mode = o.mode === 'shoot-and-move' ? 'shoot-and-move' : 'shoot'
  const pt = p => p && Number.isFinite(+p.x) && Number.isFinite(+p.z) ? { x: round2(+p.x), z: round2(+p.z) } : null
  let fire = FIRE.includes(o.fire) ? o.fire : null
  let manual = 'manual' in o ? pt(o.manual) : (last?.manual ?? null)
  if (!fire && 'target' in o) { manual = pt(o.target); fire = manual ? 'manual' : 'hold' } // a contract-3 order
  fire = fire || last?.fire || 'primary'
  const ov = o.override || {}, num = (v, lo, hi, wrap) => v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null
    : round2(wrap ? ((+v % 360) + 360) % 360 : clamp(+v, lo, hi))
  const override = { az: num(ov.az, 0, 360, true), el: num(ov.el, 0, 85), charge: num(ov.charge, 0, 100) }
  return {
    fire, manual,
    priorities: Array.isArray(o.priorities) ? o.priorities.map(String) : null,
    mode,
    move: mode === 'shoot-and-move' ? pt(o.move) : null,
    override: Object.values(override).some(v => v !== null) ? override : null,
  }
}

// ---------- targets: the priority list ----------
export const RANK = { battery: 0, barracks: 1, depot: 2, emplacement: 3 }
const keyFor = (side, id) => `${side}:${id}`
/** What side `id` can target now: the other sides' structures it has detected and that stand, and their emplacements (the front is in plain view). */
function targetables(match, id) {
  const me = sideOf(match, id), out = []
  for (const d of me.detected) {
    const x = sideOf(match, d.side).structures.find(q => q.id === d.id)
    if (x.alive) out.push({ key: keyFor(d.side, x.id), side: d.side, id: x.id, kind: x.kind, segment: x.segment ?? null, name: x.name, x: x.x, z: x.z })
  }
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
    .map(({ d, x }) => ({ key: keyFor(d.side, x.id), side: d.side, id: x.id, kind: x.kind, segment: x.segment ?? null, name: x.name, x: x.x, z: x.z, alive: false, primary: false }))
  return [...standing, ...gone]
}

/** A new match. `sides`: [{ id, sector, layout: { [piece id]: { x, z } } (layout.js), xp }]. */
export function makeMatch({ seed, size, sides, dice = seed }) {
  const match = {
    seed, dice, size, round: 1, craters: [], outcome: null, events: [],
    inputs: {
      seed, dice, settings: { size, contract: CONTRACT, sides: sides.map(s => ({ id: s.id, sector: s.sector, xp: s.xp ?? 0 })) },
      setup: Object.fromEntries(sides.map(s => [s.id, structuredClone(s.layout)])), orders: [],
    },
    sides: sides.map(s => ({
      id: s.id, sector: s.sector,
      structures: pieces().map(p => ({ ...p, ...nameOf(p), x: s.layout[p.id].x, z: s.layout[p.id].z, alive: true })),
      crew: { xp: s.xp ?? 0, moved: false, bracket: null },
      shots: [], incoming: [], detected: [], lastOrder: null, priorities: [],
    })),
  }
  makeFront(match)
  for (const s of match.sides) rankTargets(match, s.id)
  return match
}

const batteryOf = s => s.structures[0]
const sideOf = (match, id) => match.sides.find(s => s.id === id)

/** What side `id` may know this round: its own things and shots, and only the craters of the others'. */
export function viewFor(match, id, timeLeftMs = 0) {
  const me = sideOf(match, id), b = batteryOf(me)
  const mine = kind => me.structures.filter(x => x.kind === kind).map(({ id, segment, x, z, alive }) => ({ id, segment, x, z, alive }))
  return structuredClone({
    version: CONTRACT, side: id, round: match.round, timeLeftMs,
    wind: windFor(match.seed, match.round),
    map: { seed: match.seed, size: match.size, craters: match.craters },
    sectors: match.sides.map(s => ({ side: s.id, ...s.sector })),
    me: {
      battery: { x: b.x, z: b.z, alive: b.alive, xp: me.crew.xp, moving: me.crew.moved, bracket: me.crew.bracket },
      barracks: mine('barracks'), depots: mine('depot'),
    },
    myShots: me.shots,
    incoming: me.incoming,
    detected: me.detected.map(d => {
      const x = sideOf(match, d.side).structures.find(q => q.id === d.id)
      return { key: keyFor(d.side, x.id), side: d.side, id: x.id, kind: x.kind, segment: x.segment ?? null, name: x.name, x: x.x, z: x.z, alive: x.alive, round: d.round, n: d.n }
    }),
    targets: targetsView(match, id),
    front: frontView(match, id),
    outcome: outcomeFor(match, id),
    events: match.events.filter(e => e.visibleTo.includes(id)),
  })
}

/**
 * Who may see an event, by its type: the one fog rule. 'all': both sides
 * (craters, the front and the end are public); 'self': only the side that
 * caused it (your shell's launch, what it showed you, where your battery
 * went); 'both': the side that caused it and the side it touched (a hit and
 * what it destroyed: your shot's record names it, and the owner counts its
 * loss). A hit on an emplacement is public, as the front is.
 */
export const SEEN = { launch: 'self', impact: 'all', hit: 'both', lost: 'both', detected: 'self', pushed: 'all', collapsing: 'all', collapsed: 'all', moved: 'self', outcome: 'all', 'no-shot': 'self' }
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

/** The structures and emplacements (any side's) the blast at `impact` reaches: its footprint within the crater's radius. */
export function struck(match, impact) {
  const out = []
  for (const s of match.sides) for (const x of s.structures) {
    if (!x.alive) continue
    const k = KINDS[x.kind]
    const dx = Math.max(0, Math.abs(impact.x - x.x) - k.w / 2), dz = Math.max(0, Math.abs(impact.z - x.z) - k.d / 2)
    if (Math.hypot(dx, dz) <= CRATER.radius) out.push({ side: s.id, id: x.id, kind: x.kind, name: x.name })
  }
  for (const e of emplacementsStruck(match, impact, CRATER.radius)) out.push({ side: e.side, id: e.id, kind: 'emplacement', name: 'Emplacement' })
  return out
}

/** The other sides' structures within FOG.reveal of a shell's path over the ground (its track), or FOG.impact of where it landed. */
export function seenAlong(match, id, track, impact = null) {
  const out = [], r2 = FOG.reveal * FOG.reveal
  const near = (x, z) => {
    if (impact && Math.hypot(x - impact.x, z - impact.z) <= FOG.impact) return true
    for (let i = 1; i < track.length; i++) {
      const ax = track[i - 1][0], az = track[i - 1][2], bx = track[i][0] - ax, bz = track[i][2] - az
      const len = bx * bx + bz * bz, u = len ? Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / len)) : 0
      const dx = x - (ax + bx * u), dz = z - (az + bz * u)
      if (dx * dx + dz * dz <= r2) return true
    }
    return false
  }
  for (const s of match.sides) if (s.id !== id) for (const x of s.structures) if (near(x.x, x.z)) out.push({ side: s.id, id: x.id })
  return out
}

/**
 * Where side `id`'s battery gets to on its way to `to` in one round: at most
 * MOVE.speed metres, inside its sector, and only through segments whose
 * fuel depot stands. Returns { from, to, moved, blocked } (blocked: why it
 * stopped short, or null). Changes nothing.
 */
export function moveFor(match, id, to) {
  const s = sideOf(match, id), b = batteryOf(s), size = match.size
  const from = { x: b.x, z: b.z }
  const fuel = seg => s.structures.some(x => x.kind === 'depot' && x.segment === seg && x.alive)
  if (!b.alive) return { from, to: from, moved: 0, blocked: 'the battery is destroyed' }
  if (!fuel(segmentOf(size, b.z))) return { from, to: from, moved: 0, blocked: `no fuel: the ${segmentOf(size, b.z)} depot is lost` }
  const goal = { x: clamp(to.x, s.sector.x0 + MOVE.margin, s.sector.x1 - MOVE.margin), z: clamp(to.z, MOVE.margin, size - MOVE.margin) }
  const dist = Math.hypot(goal.x - from.x, goal.z - from.z), go = Math.min(dist, MOVE.speed)
  if (go < 0.5) return { from, to: from, moved: 0, blocked: null }
  let at = from, blocked = null
  for (let d = Math.min(10, go); ; d = Math.min(go, d + 10)) { // walk it, so it stops short of a segment it may not enter
    const p = { x: from.x + (goal.x - from.x) * d / dist, z: from.z + (goal.z - from.z) * d / dist }
    if (!fuel(segmentOf(size, p.z))) { blocked = `no fuel in the ${segmentOf(size, p.z)} segment`; break }
    at = p
    if (d >= go) break
  }
  const moved = Math.hypot(at.x - from.x, at.z - from.z)
  return { from, to: { x: round2(at.x), z: round2(at.z) }, moved, blocked }
}

/** The match's random source for a side in a round: from the seed alone, so a round can be replayed. */
export function randomFor(match, id, round = match.round) {
  return random((((match.dice ?? match.seed) ^ Math.imul(round, 0x9e3779b1)) ^ Math.imul(id, 0x85ebca6b)) >>> 0)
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

/**
 * Resolves the round from the orders ({ [side id]: order }). Every shell
 * flies in one simulation over the same ground; hits are judged with every
 * battery where it started the round; then the craters are dug and moving
 * batteries reach their new places. The order the sides are listed in
 * doesn't matter.
 * Returns { round, wind, shots: [{ side, n, order, aim, crew, track, impact, seconds, playback, hits, seen }],
 *           dug: [sample ranges], moves: { [side id]: { from, to, moved, blocked } },
 *           front: { shots: [{ from, to, fromAt, at, hit }], placed: [emplacement], collapsed: [{ side, segment }] }, outcome }.
 */
export function resolveRound(match, terrain, orders) {
  const round = match.round, wind = windFor(match.seed, round)
  const given = {}, shots = []
  for (const s of match.sides) {
    const order = orders[s.id] ? toOrder(orders[s.id], s.lastOrder) : s.lastOrder
    if (!order) continue
    s.lastOrder = given[s.id] = { ...order, priorities: null } // the list is kept with the side, not repeated
    if (orders[s.id]) match.inputs.orders.push({ round, side: s.id, order: structuredClone(order) })
    const b = batteryOf(s)
    const list = rankTargets(match, s.id, order.priorities)
    if (!b.alive) continue
    // what it fires on: the primary, the manual coordinate, or nothing
    let target = null, key = null, why = null
    if (order.fire === 'primary') { if (list[0]) { target = { x: list[0].x, z: list[0].z }; key = list[0].key } else why = 'no primary target' }
    else if (order.fire === 'manual') { if (order.manual) target = order.manual; else why = 'no manual target' }
    else why = 'holding fire'
    if (!target) { emit(match, { type: 'no-shot', side: s.id, why }); continue }
    const aimed = { ...order, target }
    const g = gunnery(match, s.id, aimed, terrain, wind)
    shots.push({ side: s.id, n: s.shots.length + 1, order: aimed, key, from: { x: b.x, z: b.z }, aim: g.aim, crew: g.shot })
  }
  const id = f => `shot-${f.side}`
  const run = simulate({ ground: terrain, wind, bodies: shots.map(f => shell(terrain, id(f), f.from, f.aim, { side: f.side })) })
  for (const f of shots) {
    const e = run.events.find(x => x.id === id(f))
    f.track = run.tracks[id(f)]
    f.impact = e && e.type === 'impact' ? e.at : null
    f.seconds = e ? e.t : run.time
    f.playback = playbackFor(f.seconds)
    emit(match, { type: 'launch', side: f.side, n: f.n, at: { x: f.from.x, z: f.from.z }, target: f.order.target, aim: { ...f.aim } })
  }
  for (const f of shots) emit(match, { type: 'impact', t: f.seconds, side: f.side, n: f.n, at: f.impact && { x: f.impact.x, z: f.impact.z }, lost: !f.impact })
  // the fog clears along every path: what each side's shell flew over, it has seen
  for (const f of shots) {
    const s = sideOf(match, f.side)
    f.seen = []
    for (const x of seenAlong(match, f.side, f.track, f.impact)) {
      if (s.detected.some(d => d.side === x.side && d.id === x.id)) continue
      s.detected.push({ ...x, round, n: f.n })
      f.seen.push(x)
      const q = sideOf(match, x.side).structures.find(y => y.id === x.id)
      emit(match, { type: 'detected', t: f.seconds, side: f.side, n: f.n, touched: { side: x.side, id: q.id, kind: q.kind, name: q.name }, at: { x: q.x, z: q.z } })
    }
  }
  // the damage, judged before any crater changes the ground or any battery moves: the shells' and
  // the front's together, every emplacement that stood at the start of the round firing
  const front = { shots: frontFire(match) }
  for (const f of shots) f.hits = f.impact ? struck(match, f.impact) : []
  for (const f of shots) for (const h of f.hits) {
    emit(match, { type: 'hit', t: f.seconds, side: f.side, n: f.n, touched: { ...h }, at: { x: f.impact.x, z: f.impact.z } })
    if (h.kind === 'emplacement') { match.front.emplacements.find(e => e.id === h.id).hp = 0; continue }
    const x = sideOf(match, h.side).structures.find(q => q.id === h.id)
    if (x.alive) emit(match, { type: 'lost', t: f.seconds, side: f.side, n: f.n, touched: { ...h }, at: { x: x.x, z: x.z } })
    x.alive = false
  }
  applyFire(match, front.shots)
  const dug = []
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
    dug.push(crater(terrain, impact.x, impact.z, CRATER.radius, CRATER.depth))
  }
  // the round ends: moving batteries reach their new places
  const moves = {}, end = Math.max(run.time, ...shots.map(f => f.seconds))
  for (const s of match.sides) {
    const o = given[s.id], b = batteryOf(s)
    if (o && o.mode === 'shoot-and-move' && o.move) {
      const m = moves[s.id] = moveFor(match, s.id, o.move)
      b.x = m.to.x; b.z = m.to.z
      s.crew.moved = m.moved > 0.5
      emit(match, { type: 'moved', t: end, side: s.id, touched: { side: s.id, id: b.id, kind: 'battery', name: b.name }, from: m.from, at: m.to, moved: Math.round(m.moved), blocked: m.blocked })
    } else s.crew.moved = false
  }
  // the front's round ends: replacements, and segments that collapse
  const was = match.sides.map(s => SEGMENTS.map(seg => ({ side: s.id, seg, state: stateOf(match, s.id, seg), pushed: pushedOf(match, s.id, seg) }))).flat()
  Object.assign(front, frontRound(match))
  for (const w of was) {
    const foe = match.sides.find(s => s.id !== w.side)?.id ?? null, state = stateOf(match, w.side, w.seg), pushed = pushedOf(match, w.side, w.seg)
    const e = { t: end, side: foe, touched: { side: w.side, segment: w.seg }, pushed: Math.round(pushed * 100) / 100 }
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
      emit(match, { type: 'outcome', t: end, side: match.outcome.winner, winner: match.outcome.winner, why: { ...out } })
    }
  }
  match.round++
  return { round, wind, shots, dug, moves, front, outcome: match.outcome }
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
  if (o.winner === null) return { result: 'draw', round: o.round, reason: 'both sides went out in the same round' }
  const loser = Object.keys(o.why).find(k => o.why[k])
  return o.winner === id
    ? { result: 'won', round: o.round, reason: said[o.why[loser]][1] }
    : { result: 'lost', round: o.round, reason: said[o.why[id]][0] }
}

/**
 * The stand-in opponent until slice 3's AI: it shoots somewhere into another
 * side's sector, picked at random. It reads only its view, so it can't see
 * anyone's buildings.
 */
export function standIn(view, rnd) {
  const theirs = view.sectors.filter(s => s.side !== view.side)
  const sec = theirs[Math.floor(rnd() * theirs.length)]
  const size = view.map.size
  return toOrder({ fire: 'manual', mode: 'shoot', manual: { x: sec.x0 + (0.1 + rnd() * 0.8) * (sec.x1 - sec.x0), z: (0.1 + rnd() * 0.8) * size } })
}
