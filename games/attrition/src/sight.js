// What a side's cameras may draw: the one list of pieces, made from its view
// and nothing else. The screen (src/screen.js) makes a model only for what is
// in it, so the map, the shell camera and the drone camera can't show more
// than the side knows, wherever they look. And the drones' loops, for
// following them on the map. No Babylon and no DOM: the checks read it.
import { bandOf, SEGMENTS } from './layout.js'
import { patternFor } from './controller.js'

/**
 * Every piece `view`'s side may see: [{ key, side, kind, x, z, state, ... }],
 * map metres. `state`: ok | lost | burning (as src/models.js), or 'ghost', the
 * enemy battery where it was last seen (`round`). An enemy building carries
 * its `name` and `segment`.
 */
export function sightOf(view) {
  const me = view.side, them = 3 - me, out = []
  const put = (side, id, kind, p, state, more = {}) => out.push({ key: `${side}:${id}`, side, kind, x: p.x, z: p.z, state, ...more })
  const stands = (kind, alive) => alive ? 'ok' : kind === 'depot' ? 'burning' : 'lost'
  const { battery, base, barracks, depots, drone } = view.me
  put(me, 'battery', 'battery', battery, stands('battery', battery.alive))
  put(me, base.id, 'base', base, stands('base', base.alive))
  for (const x of barracks) put(me, x.id, 'barracks', x, stands('barracks', x.alive))
  for (const x of depots) put(me, x.id, 'depot', x, stands('depot', x.alive))
  if (drone.flying) put(me, 'drone', 'drone', drone, 'ok')
  for (const d of view.detected) put(them, d.id, d.kind, d, stands(d.kind, d.alive), { name: d.name, segment: d.segment })
  const g = view.enemy.battery
  if (g) put(them, 'battery', 'battery', g, g.seen ? 'ok' : 'ghost', { round: g.round })
  for (const d of view.enemy.drones) put(them, 'drone', 'drone', d, 'ok')
  for (const e of view.front.emplacements) put(e.side, e.id, 'emplacement', e, stands('emplacement', e.hp > 0), { id0: e.id, segment: e.segment })
  return out
}

// ---------- a drone's loop ----------
const ON = 60 // m from the loop a drone counts as flying it
/** Where on a closed loop p is nearest: { d: metres off it, side: which side of it, u: how far along that side 0..1, x, z }. */
export function nearestOn(loop, p) {
  let best = null
  loop.forEach((a, side) => {
    const b = loop[(side + 1) % loop.length], dx = b.x - a.x, dz = b.z - a.z
    const u = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)))
    const x = a.x + dx * u, z = a.z + dz * u, d = Math.hypot(p.x - x, p.z - z)
    if (!best || d < best.d) best = { d, side, u, x, z }
  })
  return best
}
/** The loop to draw for your drone: its orders' (the view gives it), or null. */
export const myLoop = view => view.me.drone.pattern
/**
 * The loop an enemy drone at `p` is on, or null. The view doesn't tell its
 * orders; but every loop is known from the rules, and one seen flying along
 * one is on it.
 */
export function enemyLoop(view, p) {
  const sides = { size: view.map.size, sides: view.sectors.map(s => ({ id: s.side, sector: s })) }
  const seg = SEGMENTS.find(g => { const b = bandOf(view.map.size, g); return p.z >= b.z0 && p.z < b.z1 })
  const loop = seg && patternFor(sides, 3 - view.side, seg)
  return loop && nearestOn(loop, p).d <= ON ? loop : null
}
/** `n` points along the loop from `length` m behind p to `length` m ahead, or null when p isn't on it. */
export function stretchOf(loop, p, length, n) {
  const at = nearestOn(loop, p)
  if (at.d > ON) return null
  const sides = loop.map((a, i) => Math.hypot(loop[(i + 1) % loop.length].x - a.x, loop[(i + 1) % loop.length].z - a.z)), total = sides.reduce((a, b) => a + b, 0)
  const here = sides.slice(0, at.side).reduce((a, b) => a + b, 0) + at.u * sides[at.side]
  return Array.from({ length: n }, (_, k) => {
    let s = ((here - length + 2 * length * k / (n - 1)) % total + total) % total, i = 0
    while (i < loop.length - 1 && s > sides[i]) s -= sides[i++]
    const a = loop[i], b = loop[(i + 1) % loop.length], u = s / sides[i]
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u }
  })
}
/** The way a drone at p faces, radians from north: along its loop, else toward it, else 0. */
export function headingOn(loop, p) {
  if (!loop) return 0
  const at = nearestOn(loop, p), a = loop[at.side], b = loop[(at.side + 1) % loop.length]
  return at.d <= ON ? Math.atan2(b.x - a.x, b.z - a.z) : Math.atan2(at.x - p.x, at.z - p.z)
}
