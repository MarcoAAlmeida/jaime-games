// Runs with `npm test` (test/games.test.ts): the map is the seed's, every
// time, and a shell flies the same way every time.
import assert from 'node:assert/strict'
import { makeTerrain, seedFrom, crater, heightAt } from '../src/terrain.js'
import { fire, windFor, aimAt, solve, shell, LONGEST } from '../src/ballistics.js'
import { simulate } from '../src/sim.js'
import { makeMatch, viewFor, resolveTurn, standIn, toOrder } from '../src/controller.js'
import { random } from '../src/terrain.js'

const sum = t => t.height.reduce((a, h, i) => (a + h * ((i % 97) + 1)) % 1e9, 0)
const a = makeTerrain(seedFrom('dunes'), 1024, 8), b = makeTerrain(seedFrom('dunes'), 1024, 8)
assert.deepEqual(a.height, b.height, 'the same seed gives the same map')
assert.notEqual(sum(a), sum(makeTerrain(seedFrom('ridges'), 1024, 8)), 'another seed gives another map')
assert.ok(a.height.every(Number.isFinite), 'every height is a number')

let lo = Infinity, hi = -Infinity
for (const h of a.height) { lo = Math.min(lo, h); hi = Math.max(hi, h) }
let inBed = 0
for (let k = 0; k < a.marks.length; k += 2) if (a.marks[k] > 230) inBed++
const bed = inBed / (a.side * a.side)
assert.ok(bed > 0.01 && bed < 0.2, `one riverbed crosses the map (${(bed * 100).toFixed(1)}% of it)`)

const before = heightAt(a, 500, 500)
crater(a, 500, 500)
assert.ok(heightAt(a, 500, 500) < before - 3, 'a crater digs a bowl')
assert.ok(a.marks[(Math.round(500 / 8) * a.side + Math.round(500 / 8)) * 2 + 1] > 230, 'and scorches the ground')

// ---------- ballistics ----------
// A test ground: flat at 0 m, 10 km square, with a 300 m wall along x = 3000..3100.
function flat(size = 10240, cell = 8, wall = false) {
  const n = size / cell, side = n + 1, height = new Float32Array(side * side)
  if (wall) for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) if (i * cell >= 3000 && i * cell <= 3100) height[j * side + i] = 300
  return { size, cell, n, side, height }
}
const still = { speed: 0, dir: 0 }
const gun = { x: 1000, z: 5000 }

// on flat, still ground the shell lands where the textbook says (no drag)
const order = aimAt(gun, { x: 7000, z: 5000 }, 45)
const s1 = fire(flat(), gun, order, still)
assert.ok(s1.impact && Math.abs(s1.impact.x - 7000) < 25 && Math.abs(s1.impact.z - 5000) < 1, `a 6 km shot lands 6 km away (${s1.impact && s1.impact.x.toFixed(1)})`)

// a shot into a ridge stops at the ridge
const low = { az: 90, el: 5, charge: 100 } // without the wall this lands about 3.5 km out, past it
const clear = fire(flat(), gun, low, still)
assert.ok(clear.impact.x > 3200, `without the ridge the low shot lands past it (${clear.impact.x.toFixed(0)})`)
const s2 = fire(flat(10240, 8, true), gun, low, still)
assert.ok(s2.impact && s2.impact.x >= 2990 && s2.impact.x <= 3010 && s2.impact.y > 0, `a shot into a ridge stops at its face (x ${s2.impact && s2.impact.x.toFixed(1)}, y ${s2.impact && s2.impact.y.toFixed(1)})`)

// wind moves the impact the way it blows: north wind pushes it north, east wind pushes it long
const north = fire(flat(), gun, order, { speed: 8, dir: 0 }), east = fire(flat(), gun, order, { speed: 8, dir: 90 })
assert.ok(north.impact.z - s1.impact.z > 50, `a wind blowing north moves the impact north (${(north.impact.z - s1.impact.z).toFixed(0)} m)`)
assert.ok(east.impact.x - s1.impact.x > 50 && Math.abs(east.impact.z - 5000) < 1, `a wind blowing east moves it east, along the line of fire (${(east.impact.x - s1.impact.x).toFixed(0)} m)`)

// the longest shot plays back in LONGEST seconds or less
const lob = fire(flat(), { x: 5120, z: 5120 }, { az: 0, el: 85, charge: 100 }, still)
const far_ = fire(flat(), { x: 200, z: 200 }, { az: 45, el: 45, charge: 100 }, still)
for (const f of [lob, far_]) assert.ok(f.playback <= LONGEST, `a ${f.seconds.toFixed(0)} s flight plays back in ${f.playback.toFixed(1)} s`)
assert.ok(lob.seconds > 60, `a full-charge lob flies over a minute (${lob.seconds.toFixed(0)} s)`)

// bodies don't disturb each other: two shells in one world fly as each does alone
{
  const g = flat(), other = { az: 30, el: 50, charge: 60 }
  const both = simulate({ ground: g, wind: { speed: 5, dir: 200 }, bodies: [shell(g, 'a', gun, order), shell(g, 'b', gun, other)] })
  const alone = fire(g, gun, other, { speed: 5, dir: 200 })
  const b = both.events.find(e => e.id === 'b')
  assert.ok(b && Math.abs(b.at.x - alone.impact.x) < 1e-9 && Math.abs(b.at.z - alone.impact.z) < 1e-9, 'two shells in one world fly as each does alone')
  assert.ok(both.events[0].t <= both.events[1].t, 'events come in the order they happened')
}
// the walked-in solution lands on the spot, wind and all
const solved = solve(flat(), gun, { x: 6200, z: 3900 }, { speed: 9, dir: 300 })
assert.ok(solved.off < 3, `a solution walked in on the ground lands within 3 m (${solved.off.toFixed(2)} m)`)

// the same seed and orders give the same impacts, craters and all
function match(seedText) {
  const t = makeTerrain(seedFrom(seedText), 4096, 8), seed = seedFrom(seedText), out = []
  const orders = [{ az: 80, el: 40, charge: 50 }, { az: 85.5, el: 38, charge: 52 }, { az: 84, el: 41.5, charge: 51 }]
  orders.forEach((o, i) => {
    const f = fire(t, { x: 600, z: 2000 }, o, windFor(seed, i + 1))
    if (f.impact) crater(t, f.impact.x, f.impact.z, 20, 6)
    out.push(f.impact && [f.impact.x, f.impact.z], f.seconds)
  })
  return out
}
assert.deepEqual(match('dunes'), match('dunes'), 'the same seed and orders give the same impacts')
assert.notDeepEqual(windFor(seedFrom('dunes'), 1), windFor(seedFrom('dunes'), 2), 'the wind changes from turn to turn')
assert.deepEqual(windFor(seedFrom('dunes'), 7), windFor(seedFrom('dunes'), 7), 'and is the seed\'s, every time')

// ---------- the controller's view and order ----------
// a headless match: you fire three orders, the stand-in answers from its view alone
function headless() {
  const seed = seedFrom('dunes'), size = 4096, t = makeTerrain(seed, size, 8), rnd = random(seed ^ 0x5eed)
  const m = makeMatch({ seed, size, sides: [
    { id: 1, sector: { x0: 0, x1: size / 3 }, gun: { x: 600, z: 2000 }, buildings: [{ tag: 'F1', name: 'Fuel depot', x: 400, z: 2600 }] },
    { id: 2, sector: { x0: 2 * size / 3, x1: size }, gun: { x: 3500, z: 1900 }, buildings: [{ tag: 'X', name: 'Depot', x: 3600, z: 2500 }] },
  ] })
  const views = []
  for (const o of [{ az: 80, el: 40, charge: 50 }, { az: 85.5, el: 38, charge: 52 }, { az: 84, el: 41.5, charge: 51 }]) {
    views.push(viewFor(m, 1, 30000))
    resolveTurn(m, t, { 1: o, 2: standIn(viewFor(m, 2), rnd) })
  }
  return { m, views, end: viewFor(m, 1) }
}
const h1 = headless(), h2 = headless()
assert.deepEqual(h1.end, h2.end, 'a headless match from the same seed and orders ends the same')
assert.equal(h1.end.myShots.length, 3, 'each order fired one shell')
assert.equal(h1.end.incoming.length, 3, 'and the stand-in fired three back')
assert.ok(h1.end.incoming.every(i => Object.keys(i).join() === 'turn,impact,lost'), 'incoming shells show only their crater')
assert.ok(!JSON.stringify(h1.end).includes('"Depot"') && !JSON.stringify(h1.end).includes('3500'), 'a view holds nothing of the enemy\'s layout')
assert.deepEqual(h1.views[1].wind, windFor(seedFrom('dunes'), 2), 'the view carries the turn\'s wind')
assert.deepEqual(toOrder({ az: 361.27, el: 90, charge: -4 }), { az: 1.27, el: 85, charge: 0 }, 'an order stays within the gun\'s limits')

console.log(`attrition: ok, heights ${lo.toFixed(1)} to ${hi.toFixed(1)} m, riverbed ${(bed * 100).toFixed(1)}% of the map; `
  + `6 km shot ${s1.seconds.toFixed(0)} s (plays ${s1.playback.toFixed(1)} s), lob ${lob.seconds.toFixed(0)} s (plays ${lob.playback.toFixed(1)} s), `
  + `ridge stop at x ${s2.impact.x.toFixed(0)}, 8 m/s wind drift ${(north.impact.z - s1.impact.z).toFixed(0)} m`)
