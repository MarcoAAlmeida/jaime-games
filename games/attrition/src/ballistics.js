// Where a shell goes: our own ballistics, not a physics engine. No Babylon
// and no DOM, so the same code runs in the browser, in Node (the checks, a
// headless match) and later on the server.
//
// Positions are map metres, as in terrain.js: x and z from 0 to the map's
// size, y the height. Angles are degrees: azimuth clockwise from north
// (+z), so 90 is east (+x); elevation up from level.
//
// The shell is integrated in fixed steps under gravity and wind. There is
// no air drag yet, so wind acts as a steady push along the way it blows
// (WIND_PUSH per m/s of wind), the classic artillery-game wind. Each step's
// segment is marched against the heightmap, so a shell that meets a ridge
// stops there, short of where it was aimed. The same inputs always give the
// same result.
import { heightAt, random } from './terrain.js'

export const G = 9.81 // m/s²
export const MUZZLE = 380 // m/s at full charge: any point of a 10 km map is in reach
export const WIND_PUSH = 0.02 // m/s² of push per m/s of wind
export const WIND_MAX = 12 // m/s
export const STEP = 0.05 // s: the integration step
export const MAX_FLIGHT = 240 // s: a shell still in the air by then is lost
export const PLAYBACK = 9 // the flight plays back this many times faster than real time…
export const LONGEST = 6, SHORTEST = 2.5 // …but lasts no more than LONGEST seconds on screen, and no less than SHORTEST (or its own length)
export const GUN_HEIGHT = 3 // m: the muzzle above the ground

const RAD = Math.PI / 180
const TRACK_EVERY = 4 // keep every 4th step for the drawn track (0.2 s apart)

/** The wind for a turn: a walk from the match seed, so every turn's wind is known from the seed alone. `dir` is where it blows toward, degrees clockwise from north. */
export function windFor(seed, turn) {
  const rnd = random((seed ^ 0x9e3779b9) >>> 0)
  let dir = rnd() * 360, speed = 2 + rnd() * 6
  for (let t = 1; t < turn; t++) {
    dir = (dir + (rnd() - 0.5) * 70 + 360) % 360 // veers up to 35° a turn
    speed = Math.min(WIND_MAX, Math.max(0, speed + (rnd() - 0.5) * 5))
  }
  return { speed: Math.round(speed * 10) / 10, dir: Math.round(dir) }
}

/** How fast a flight of `seconds` plays back on screen, in seconds. */
export function playbackFor(seconds) {
  return Math.min(LONGEST, Math.max(Math.min(seconds, SHORTEST), seconds / PLAYBACK))
}

/**
 * Fires a shell from `from` ({ x, z }, map metres; it leaves GUN_HEIGHT above
 * the ground there) with `order` ({ az, el, charge }, charge in %) in
 * `wind` ({ speed, dir }). Returns
 *   track:    points [x, y, z] every 0.2 s of flight, from the muzzle to the end
 *   impact:   { x, y, z } where it hit the ground, or null if it left the map
 *   seconds:  time in the air
 *   playback: how long it plays back on screen, in seconds
 */
export function fire(t, from, order, wind = { speed: 0, dir: 0 }) {
  const v = MUZZLE * Math.min(100, Math.max(0, order.charge)) / 100
  const az = order.az * RAD, el = order.el * RAD, wd = wind.dir * RAD
  const ax = WIND_PUSH * wind.speed * Math.sin(wd), az_ = WIND_PUSH * wind.speed * Math.cos(wd), ay = -G
  let x = from.x, z = from.z, y = heightAt(t, x, z) + GUN_HEIGHT
  let vx = v * Math.cos(el) * Math.sin(az), vz = v * Math.cos(el) * Math.cos(az), vy = v * Math.sin(el)
  const track = [[x, y, z]]
  const below = (px, py, pz) => py <= heightAt(t, px, pz)
  const sub = t.cell / 2 // march each step in pieces no longer than half a cell
  let time = 0, steps = 0

  while (time < MAX_FLIGHT) {
    const nx = x + vx * STEP + 0.5 * ax * STEP * STEP
    const ny = y + vy * STEP + 0.5 * ay * STEP * STEP
    const nz = z + vz * STEP + 0.5 * az_ * STEP * STEP
    vx += ax * STEP; vy += ay * STEP; vz += az_ * STEP
    // march the segment against the ground, so a ridge between two steps still stops it
    const pieces = Math.max(1, Math.ceil(Math.hypot(nx - x, nz - z) / sub))
    let px = x, py = y, pz = z
    for (let k = 1; k <= pieces; k++) {
      const u = k / pieces
      const qx = x + (nx - x) * u, qy = y + (ny - y) * u, qz = z + (nz - z) * u
      if (qx < 0 || qz < 0 || qx > t.size || qz > t.size) { // gone off the map: lost
        const s = time + STEP * u
        track.push([qx, qy, qz])
        return { track, impact: null, seconds: s, playback: playbackFor(s) }
      }
      if (below(qx, qy, qz)) { // narrow it down between the last point above ground and this one
        let lo = 0, hi = 1
        for (let b = 0; b < 20; b++) {
          const m = (lo + hi) / 2
          if (below(px + (qx - px) * m, py + (qy - py) * m, pz + (qz - pz) * m)) hi = m
          else lo = m
        }
        const ix = px + (qx - px) * hi, iz = pz + (qz - pz) * hi
        const impact = { x: ix, y: heightAt(t, ix, iz), z: iz }
        const s = time + STEP * (k - 1 + hi) / pieces
        track.push([impact.x, impact.y, impact.z])
        return { track, impact, seconds: s, playback: playbackFor(s) }
      }
      px = qx; py = qy; pz = qz
    }
    x = nx; y = ny; z = nz; time += STEP
    if (++steps % TRACK_EVERY === 0) track.push([x, y, z])
  }
  return { track, impact: null, seconds: time, playback: playbackFor(time) }
}

/**
 * A first firing solution on flat, still ground: the charge that reaches
 * `to` from `from` at elevation `el`, and the bearing. Ignores wind and the
 * height difference, so it lands near, not on: a place to start walking in.
 */
export function aimAt(from, to, el = 38) {
  const dx = to.x - from.x, dz = to.z - from.z, range = Math.hypot(dx, dz)
  const v = Math.sqrt(range * G / Math.sin(2 * el * RAD))
  return {
    az: ((Math.atan2(dx, dz) / RAD) + 360) % 360,
    el,
    charge: Math.min(100, v / MUZZLE * 100),
  }
}

/** Where an impact fell against a target, seen from the gun: metres long (+) or short (−), right (+) or left (−). */
export function miss(from, target, impact) {
  const bx = target.x - from.x, bz = target.z - from.z, len = Math.hypot(bx, bz) || 1
  const ux = bx / len, uz = bz / len // along the line of fire
  const dx = impact.x - target.x, dz = impact.z - target.z
  return { long: dx * ux + dz * uz, right: dx * uz - dz * ux }
}
