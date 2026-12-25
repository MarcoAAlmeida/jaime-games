// Where a shell goes: shells on the shared flight simulation (src/sim.js),
// the wind for each round, and the gunner's arithmetic (a first solution,
// a solution walked in on the real ground, how far a shot missed). No
// Babylon and no DOM, so the same code runs in the browser, in Node (the
// checks, a headless match) and later on the server.
//
// Positions are map metres, as in terrain.js. Angles are degrees: azimuth
// clockwise from north (+z), so 90 is east (+x); elevation up from level.
// The same inputs always give the same result.
import { heightAt, random } from './terrain.js'
import { simulate, G, STEP, WIND_PUSH, MAX_FLIGHT } from './sim.js'
import { CARDS } from './cards.js'

export { G, STEP, WIND_PUSH, MAX_FLIGHT }
export const MUZZLE = CARDS.battery.muzzle // m/s at full charge (the battery's card): about 6 km on flat ground
export const WIND_MAX = 12 // m/s
export const PLAYBACK = 9 // the flight plays back this many times faster than real time…
export const LONGEST = 6, SHORTEST = 2.5 // …but lasts no more than LONGEST seconds on screen, and no less than SHORTEST (or its own length)
export const GUN_HEIGHT = 3 // m: the muzzle above the ground
export const STILL = { speed: 0, dir: 0 }

const RAD = Math.PI / 180

/** The wind for a round: a walk from the match seed, so every round's wind is known from the seed alone. `dir` is where it blows toward, degrees clockwise from north. */
export function windFor(seed, turn) {
  const rnd = random((seed ^ 0x9e3779b9) >>> 0)
  let dir = rnd() * 360, speed = 2 + rnd() * 6
  for (let t = 1; t < turn; t++) {
    dir = (dir + (rnd() - 0.5) * 70 + 360) % 360 // veers up to 35° a round
    speed = Math.min(WIND_MAX, Math.max(0, speed + (rnd() - 0.5) * 5))
  }
  return { speed: Math.round(speed * 10) / 10, dir: Math.round(dir) }
}

/** How fast a flight of `seconds` plays back on screen, in seconds. */
export function playbackFor(seconds) {
  return Math.min(LONGEST, Math.max(Math.min(seconds, SHORTEST), seconds / PLAYBACK))
}

/** A shell body for the simulation, leaving GUN_HEIGHT above the ground at `from` with `order` ({ az, el, charge }, charge in %). */
export function shell(t, id, from, order, extra = {}) {
  const v = MUZZLE * Math.min(100, Math.max(0, order.charge)) / 100
  const az = order.az * RAD, el = order.el * RAD
  return {
    id, model: 'ballistic', ...extra,
    pos: [from.x, heightAt(t, from.x, from.z) + GUN_HEIGHT, from.z],
    vel: [v * Math.cos(el) * Math.sin(az), v * Math.sin(el), v * Math.cos(el) * Math.cos(az)],
  }
}

/**
 * Fires one shell from `from` ({ x, z }) with `order` in `wind`. Returns
 *   track:    points [x, y, z] every 0.2 s of flight, from the muzzle to the end
 *   impact:   { x, y, z } where it hit the ground, or null if it left the map
 *   seconds:  time in the air
 *   playback: how long it plays back on screen, in seconds
 */
export function fire(t, from, order, wind = STILL) {
  const r = simulate({ ground: t, wind, bodies: [shell(t, 's', from, order)] })
  const e = r.events[0]
  const seconds = e ? e.t : r.time
  return { track: r.tracks.s, impact: e && e.type === 'impact' ? e.at : null, seconds, playback: playbackFor(seconds) }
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

/**
 * A solution walked in on the real ground: starts from aimAt and corrects
 * charge and azimuth by where each trial shell lands, in `wind` (pass
 * STILL for a crew that doesn't account for it). Returns the best found,
 * { az, el, charge, impact, off } (off: metres from `to`).
 */
export function solve(t, from, to, wind = STILL, el = 40, tries = 8) {
  const o = aimAt(from, to, el)
  let best = null
  for (let i = 0; i < tries; i++) {
    const f = fire(t, from, o, wind)
    if (!f.impact) { o.charge *= 0.95; continue } // left the map: too far
    const m = miss(from, to, f.impact), off = Math.hypot(m.long, m.right)
    if (!best || off < best.off) best = { az: o.az, el: o.el, charge: o.charge, impact: f.impact, off }
    if (off < 1.5) break
    const range = Math.max(50, Math.hypot(f.impact.x - from.x, f.impact.z - from.z))
    o.charge = Math.min(100, Math.max(1, o.charge * Math.sqrt(Math.max(0.25, (range - m.long) / range))))
    o.az = ((o.az - Math.atan2(m.right, range) / RAD) % 360 + 360) % 360
  }
  return best || { ...o, impact: null, off: Infinity }
}

/**
 * Whether a battery at `from` can reach `to` at all: a full-charge shell at
 * 45° in still air, on the real ground, along the bearing, lands at least
 * as far. Returns { ok, reach } (reach: metres that shell carried).
 */
export function reaches(t, from, to) {
  const d = Math.hypot(to.x - from.x, to.z - from.z)
  const az = ((Math.atan2(to.x - from.x, to.z - from.z) / RAD) + 360) % 360
  const f = fire(t, from, { az, el: 45, charge: 100 }, STILL)
  const reach = f.impact ? Math.hypot(f.impact.x - from.x, f.impact.z - from.z) : Infinity
  return { ok: reach >= d, reach }
}
