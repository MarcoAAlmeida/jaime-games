// The flight simulation: our own, not a physics engine (see "Flight
// simulation and the source of truth" in the concept). Every moving thing is
// a body with a position, a velocity and a flight model that says how it
// moves; one fixed-step integrator moves them all over the same ground and
// reports what happened as events. No Babylon, no DOM and no clock, so the
// same world gives the same result in the browser, in Node and later in the
// match room.
//
// Positions are map metres, as in terrain.js: x and z from 0 to the map's
// size, y the height.
//
// Two kinds of body: shells, which fall under a flight model and stop where
// they meet the ground; and movers (drones, driving batteries), which go from
// point to point at their own speed each step and never strike the ground.
// A round's resolve runs them all in one world for the round's game time.
import { heightAt } from './terrain.js'

export const G = 9.81 // m/s²
export const STEP = 1 / 50 // s: the one fixed step every body moves by
export const WIND_PUSH = 0.02 // m/s² of push per m/s of wind (no drag yet, so wind is a steady push)
export const MAX_FLIGHT = 240 // s: a body still flying by then has expired
const TRACK_EVERY = 10 // keep a track point every 10 steps (0.2 s)
const RAD = Math.PI / 180

/**
 * Flight models: each returns the body's acceleration [x, y, z] from its
 * state and the environment. A new kind of weapon is a new model.
 */
export const MODELS = {
  // shells: gravity and the wind's push, the classic artillery-game wind
  ballistic: (body, env) => [env.push[0], -G, env.push[1]],
}

/**
 * Movers: each takes one step and returns the body's new position, or
 * `done` with it when the body has arrived (it then ends, with an 'arrived'
 * event). They change only the body's own bookkeeping.
 */
export const MOVERS = {
  // a drone: along its route at `speed` m/s, `alt` m above the ground; a `loop` route starts again from its first point
  drone(b, env, dt) {
    let [x, , z] = b.pos, left = b.speed * dt, lap = 0
    while (left > 1e-9 && b.next < b.route.length) {
      const [tx, tz] = b.route[b.next], d = Math.hypot(tx - x, tz - z)
      if (d > left) { x += (tx - x) * left / d; z += (tz - z) * left / d; left = 0; break }
      x = tx; z = tz; left -= d; lap += d; b.next++
      if (b.next >= b.route.length && b.loop) { b.next = b.loopFrom ?? 0; if (lap < 1e-6) break; lap = 0 } // a loop with no length: it hovers
    }
    return { pos: [x, heightAt(env.ground, x, z) + b.alt, z], done: b.next >= b.route.length }
  },
  // a vehicle on the ground: straight to `goal`, at its speed for the ground under it (env.groundAt: 'sand' or 'rock')
  vehicle(b, env, dt) {
    let [x, , z] = b.pos
    const [tx, tz] = b.goal, d = Math.hypot(tx - x, tz - z), step = b.speeds[env.groundAt(x, z)] * dt
    const done = d <= step
    if (done) { x = tx; z = tz } else { x += (tx - x) * step / d; z += (tz - z) * step / d }
    return { pos: [x, heightAt(env.ground, x, z), z], done }
  },
}

/**
 * Moves every body in `world` until all have ended or `until` seconds of
 * simulated time have passed. world = { ground, wind: { speed, dir },
 * bodies: [{ id, model, pos: [x, y, z], vel: [x, y, z], ...anything }] };
 * `ground` is a terrain (terrain.js). Each step's segment is marched
 * against the heightmap, in pieces of at most half a cell, so a ridge
 * between two steps still stops a body. Returns
 *   time:   simulated seconds run
 *   bodies: those still flying (copies; the world is not changed)
 *   tracks: { [id]: [[x, y, z], …] } every 0.2 s, from the start to the end
 *   events: [{ t, type: 'impact' | 'lost' | 'arrived', id, at: { x, y, z } }] in the
 *           order they happened ('lost': it left the map; 'arrived': a mover at its end)
 */
export function simulate(world, until = MAX_FLIGHT) {
  const t = world.ground, w = world.wind || { speed: 0, dir: 0 }
  const env = { push: [WIND_PUSH * w.speed * Math.sin(w.dir * RAD), WIND_PUSH * w.speed * Math.cos(w.dir * RAD)], ground: t, groundAt: world.groundAt || (() => 'sand') }
  let live = world.bodies.map(b => ({ ...b, pos: [...b.pos], vel: [...(b.vel || [0, 0, 0])], route: b.route && b.route.map(p => [...p]) }))
  const tracks = {}, events = []
  for (const b of live) tracks[b.id] = [[...b.pos]]
  const sub = t.cell / 2
  const below = (x, y, z) => y <= heightAt(t, x, z)
  let time = 0, steps = 0

  while (live.length && time < until - 1e-9) {
    steps++
    const next = []
    for (const b of live) {
      if (MOVERS[b.model]) { // a mover: its own step, no ground to strike
        const m = MOVERS[b.model](b, env, STEP)
        b.pos = m.pos
        if (m.done) { tracks[b.id].push([...m.pos]); events.push({ t: time + STEP, type: 'arrived', id: b.id, at: { x: m.pos[0], y: m.pos[1], z: m.pos[2] } }); continue }
        if (steps % TRACK_EVERY === 0) tracks[b.id].push([...m.pos])
        next.push(b)
        continue
      }
      const [ax, ay, az] = MODELS[b.model](b, env)
      const [x, y, z] = b.pos, [vx, vy, vz] = b.vel
      const nx = x + vx * STEP + 0.5 * ax * STEP * STEP
      const ny = y + vy * STEP + 0.5 * ay * STEP * STEP
      const nz = z + vz * STEP + 0.5 * az * STEP * STEP
      b.vel = [vx + ax * STEP, vy + ay * STEP, vz + az * STEP]
      const end = march(t, below, sub, x, y, z, nx, ny, nz)
      if (end) {
        const at = { x: end.x, y: end.y, z: end.z }
        tracks[b.id].push([at.x, at.y, at.z])
        events.push({ t: time + STEP * end.u, type: end.lost ? 'lost' : 'impact', id: b.id, at })
        continue
      }
      b.pos = [nx, ny, nz]
      if (steps % TRACK_EVERY === 0) tracks[b.id].push([nx, ny, nz])
      next.push(b)
    }
    live = next
    time += STEP
  }
  for (const b of live) { const last = tracks[b.id].at(-1); if (last[0] !== b.pos[0] || last[2] !== b.pos[2]) tracks[b.id].push([...b.pos]) } // where each still going stands at the end
  events.sort((a, b) => a.t - b.t)
  return { time, bodies: live, tracks, events }
}

// One step's segment against the ground: where it first leaves the map or
// meets the ground, as a fraction u of the step, or null if it does neither.
function march(t, below, sub, x, y, z, nx, ny, nz) {
  const pieces = Math.max(1, Math.ceil(Math.hypot(nx - x, nz - z) / sub))
  let px = x, py = y, pz = z
  for (let k = 1; k <= pieces; k++) {
    const u = k / pieces
    const qx = x + (nx - x) * u, qy = y + (ny - y) * u, qz = z + (nz - z) * u
    if (qx < 0 || qz < 0 || qx > t.size || qz > t.size) return { lost: true, x: qx, y: qy, z: qz, u }
    if (below(qx, qy, qz)) { // narrow it down between the last point above the ground and this one
      let lo = 0, hi = 1
      for (let b = 0; b < 20; b++) {
        const m = (lo + hi) / 2
        if (below(px + (qx - px) * m, py + (qy - py) * m, pz + (qz - pz) * m)) hi = m
        else lo = m
      }
      const ix = px + (qx - px) * hi, iz = pz + (qz - pz) * hi
      return { lost: false, x: ix, y: heightAt(t, ix, iz), z: iz, u: (k - 1 + hi) / pieces }
    }
    px = qx; py = qy; pz = qz
  }
  return null
}
