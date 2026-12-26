// How far things reach, as circles for the map: which ones show, whose they
// are, and how wide. Every radius is a unit card's (src/cards.js) and every
// centre is in the side's view, so a reach never says more than the side
// knows. No Babylon and no DOM; src/drape.js draws them.
//
//   always:   your battery's gun, your drone's sensor while it flies, and the enemy drone's while you see it
//   focus:    what you opened or asked to see on the map: a depot's supply, a barracks' anti-drone circle
//             (and inside it the one where a drone never survives), an emplacement's range, the enemy gun's
//   supply:   your standing depots' supply, while you say where the battery goes, or it is out of supply
//   all:      every reach of yours, and the known enemy's: found barracks, and the gun from its last-known position
import { CARDS, reachOnFlat } from './cards.js'

const antiDrone = () => ({ r: CARDS.barracks.antiDrone.radius, inner: CARDS.barracks.antiDrone.kill })

/** The reach of one kind of thing: { r, inner? } in metres, or null for one without any. */
export const reachOf = kind => ({
  battery: () => ({ r: reachOnFlat() }), drone: () => ({ r: CARDS.drone.sensor }), depot: () => ({ r: CARDS.depot.supply }),
  barracks: antiDrone, emplacement: () => ({ r: CARDS.emplacement.range }),
}[kind]?.() ?? null)

/** The circles to draw for `view`: [{ key, side, kind, x, z, r, inner? }], map metres. `focus`: a thing's key ("side:id"). */
export function reachesOf(view, { all = false, focus = null, supply = false } = {}) {
  if (!view?.me) return []
  const me = view.side, them = 3 - me, out = new Map()
  const add = (side, id, kind, p) => { const r = reachOf(kind); if (r) out.set(`${side}:${id}`, { key: `${side}:${id}`, side, kind, x: p.x, z: p.z, ...r }) }
  const { battery, drone, depots, barracks } = view.me, ghost = view.enemy.battery
  if (battery.alive) add(me, 'battery', 'battery', battery)
  if (drone.flying) add(me, 'drone', 'drone', drone)
  for (const d of view.enemy.drones) add(them, 'drone', 'drone', d)
  const mine = [...depots.map(x => ({ ...x, kind: 'depot' })), ...barracks.map(x => ({ ...x, kind: 'barracks' }))].filter(x => x.alive)
  const front = view.front.emplacements.filter(e => e.hp > 0)
  const known = view.detected.filter(d => d.alive)
  for (const x of mine) if (all || focus === `${me}:${x.id}` || (supply && x.kind === 'depot')) add(me, x.id, x.kind, x)
  for (const e of front) if ((all && e.side === me) || focus === `${e.side}:${e.id}`) add(e.side, e.id, 'emplacement', e)
  for (const d of known) if ((all && d.kind === 'barracks') || focus === d.key) add(them, d.id, d.kind, d)
  if (ghost && !view.outcome && (all || focus === `${them}:battery`)) add(them, 'battery', 'battery', ghost)
  return [...out.values()]
}
