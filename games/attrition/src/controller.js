// Every seat is played by a controller: a person, a built-in AI or an
// outside bot. Each turn a controller gets its side's view and returns an
// order; the turn is resolved from the orders alone. No Babylon and no DOM,
// so a match also runs headless in Node, and later on the server.
//
// Positions are map metres (0..size), as in terrain.js and ballistics.js.
//
//   view = {
//     version, side, turn, timeLeftMs, wind: { speed, dir },
//     map: { seed, size, craters: [{ x, z }] },          // the terrain isn't secret
//     sectors: [{ side, x0, x1 }],                       // the home sectors, also public
//     me: { gun: { x, z, alive }, buildings: [{ tag, name, x, z, alive }] },
//     myShots: [{ n, turn, aim: { az, el, charge }, impact: { x, z } | null, seconds, result }],
//     incoming: [{ turn, impact: { x, z }, lost: null }], // under fog, only craters
//     enemies: [{ side, buildingsLost, gunFound }],
//   }
//   order = { az, el, charge }   // degrees, degrees, percent
//
// A controller that doesn't answer fires with its last order.
import { fire, windFor, aimAt } from './ballistics.js'
import { crater } from './terrain.js'

export const CONTRACT = 1 // the view and order's version, so old bots keep working
export const CRATER = { radius: 40, depth: 9 } // metres: the blast reaches this far, and the crater it leaves

const round2 = v => Math.round(v * 100) / 100

/** An order from any numbers: kept within the gun's limits, to a hundredth. */
export function toOrder({ az, el, charge }) {
  return {
    az: round2(((Number(az) % 360) + 360) % 360),
    el: round2(Math.min(85, Math.max(0, Number(el)))),
    charge: round2(Math.min(100, Math.max(0, Number(charge)))),
  }
}

/** A new match. `sides`: [{ id, sector: { x0, x1 }, gun: { x, z }, buildings: [{ tag, name, x, z }] }]. */
export function makeMatch({ seed, size, sides }) {
  return {
    seed, size, turn: 1, craters: [],
    sides: sides.map(s => ({
      id: s.id, sector: s.sector,
      gun: { ...s.gun, alive: true },
      buildings: s.buildings.map(b => ({ ...b, alive: true })),
      shots: [], incoming: [], lastOrder: null,
    })),
  }
}

/** What side `id` may know this turn: its own things and shots, and only the craters of the others'. */
export function viewFor(match, id, timeLeftMs = 0) {
  const me = match.sides.find(s => s.id === id)
  return structuredClone({
    version: CONTRACT, side: id, turn: match.turn, timeLeftMs,
    wind: windFor(match.seed, match.turn),
    map: { seed: match.seed, size: match.size, craters: match.craters },
    sectors: match.sides.map(s => ({ side: s.id, ...s.sector })),
    me: { gun: me.gun, buildings: me.buildings },
    myShots: me.shots,
    incoming: me.incoming,
    enemies: match.sides.filter(s => s !== me).map(s => ({
      side: s.id, buildingsLost: s.buildings.filter(b => !b.alive).length, gunFound: false,
    })),
  })
}

/**
 * Resolves the turn from the orders ({ [side id]: order }). Every shell
 * flies over the same ground, then the turn's craters are dug, so the order
 * the sides are listed in doesn't matter. `judge(side, impact)` (optional)
 * names what a shell hit, for the shot's `result`.
 * Returns { wind, shots: [{ side, n, order, track, impact, seconds, playback }], dug: [sample ranges] }.
 */
export function resolveTurn(match, terrain, orders, judge = () => null) {
  const wind = windFor(match.seed, match.turn)
  const shots = []
  for (const s of match.sides) {
    if (!s.gun.alive) continue
    const order = orders[s.id] ? toOrder(orders[s.id]) : s.lastOrder
    if (!order) continue
    s.lastOrder = order
    const flight = fire(terrain, s.gun, order, wind)
    shots.push({ side: s.id, n: s.shots.length + 1, order, ...flight })
  }
  const dug = []
  for (const shot of shots) {
    const s = match.sides.find(x => x.id === shot.side)
    const impact = shot.impact && { x: shot.impact.x, z: shot.impact.z }
    s.shots.push({ n: shot.n, turn: match.turn, aim: { ...shot.order }, impact, seconds: shot.seconds, result: impact ? judge(s.id, impact) : 'lost' })
    if (!impact) continue
    match.craters.push(impact)
    for (const o of match.sides) if (o !== s) o.incoming.push({ turn: match.turn, impact, lost: null })
    dug.push(crater(terrain, impact.x, impact.z, CRATER.radius, CRATER.depth))
  }
  match.turn++
  return { wind, shots, dug }
}

/**
 * The stand-in opponent until slice 2's bracketing crew: it fires somewhere
 * into another side's sector, at a first-guess solution with no wind
 * correction. It reads only its view, so it can't see anyone's buildings.
 */
export function standIn(view, rnd) {
  const theirs = view.sectors.filter(s => s.side !== view.side)
  const sec = theirs[Math.floor(rnd() * theirs.length)]
  const size = view.map.size
  const to = { x: sec.x0 + (0.15 + rnd() * 0.7) * (sec.x1 - sec.x0), z: (0.1 + rnd() * 0.8) * size }
  return toOrder(aimAt(view.me.gun, to, 30 + rnd() * 20))
}
