// Runs with `npm test` (test/games.test.ts): the map is the seed's, every
// time, and a shell flies the same way every time.
import assert from 'node:assert/strict'
import { makeTerrain, seedFrom, heightAt, tileTop } from '../src/terrain.js'
import { fire, windFor, aimAt, solve, shell, reaches, LONGEST } from '../src/ballistics.js'
import { simulate } from '../src/sim.js'
import { makeMatch, viewFor, resolveRound, standIn, toOrder, struck, logsOf, surrender, playedFor, patternFor, SEEN, CRATER } from '../src/controller.js'
import { CARDS, ROUND, BOARD, antiDroneChance, reachOnFlat, roundSeconds, kmh } from '../src/cards.js'
import { gridFor, hexAt, centreOf, neighbours, hexDistance, hexesWithin, groundOf } from '../src/hex.js'
import { sectorsFor, seededLayout, segmentOf, bandOf, KINDS, whyNot } from '../src/layout.js'
import { crewAim, outlook, CREW } from '../src/crew.js'
import { random } from '../src/terrain.js'
import { FRONT, cellsFor } from '../src/front.js'
import { aiOrder, aiMemory, DIFFICULTY } from '../src/ai.js'
import { parseScript, problems } from '../src/script.js'
import { readFileSync } from 'node:fs'
import { RULES_VERSION } from '../src/rules.js'
import { decorPlan, clearOf, covers, DECOR } from '../src/decorplan.js'
import { ADVISORS, ROUTE, unread } from '../src/advisors.js'
import { sightOf } from '../src/sight.js'
import { makeDossiers } from '../src/dossiers.js'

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

// ---------- the terraced ground ----------
// every hex flat at its level: the rules' height at its centre and near each edge is the drawn tile's top
{
  const t = makeTerrain(seedFrom('terraces'), 10240, 8), g = gridFor(t.size)
  assert.deepEqual(t.level, makeTerrain(seedFrom('terraces'), 10240, 8).level, 'the same seed gives the same terraces')
  let bad = 0
  for (let i = 0; i < g.count; i++) {
    const top = tileTop(t, i), c = centreOf(g, i)
    if (c.x > t.size || c.z > t.size) continue // a hex hanging over the map's edge: the rules take the nearest inside
    const inner = g.w / 2 * 0.97 // just inside each of the six edges
    const probes = [[0, 0], ...[0, 1, 2, 3, 4, 5].map(k => [inner * Math.cos(k * Math.PI / 3), inner * Math.sin(k * Math.PI / 3)])]
    for (const [dx, dz] of probes) {
      const x = c.x + dx, z = c.z + dz
      if (x < 0 || z < 0 || x > t.size || z > t.size) continue
      if (heightAt(t, x, z) !== top.y) bad++
    }
  }
  assert.equal(bad, 0, 'the ground the rules use is the drawn terrace, at every hex\'s centre and edges')
  const levels = new Set(t.level), T = BOARD.terrace
  assert.ok([...levels].every(v => v === T.bed || T.rock.includes(v) || (v >= 0 && v <= T.sand * T.levels.length && v % T.sand === 0)), `heights come in terraces only (${[...levels].sort((x, y) => x - y).join(', ')} m)`)
  for (let i = 0; i < g.count; i++) if (Math.abs(centreOf(g, i).x - t.size / 2) < T.front) assert.equal(t.level[i], 0, 'the front is flat')
  const rock = [...t.ground].filter(c => c === 'r').length / g.count
  assert.ok(rock > 0.05 && rock < 0.5, `some of the map is rock (${(rock * 100).toFixed(0)}%)`)
}

// ---------- ballistics ----------
// A test ground: flat at 0 m, 10 km square, with a 300 m wall along x = 3000..3100.
// (terraced like the real ground: the wall is the hexes whose centres lie between x = 3000 and 3256, so its west face is a hex edge)
function flat(size = 10240, cell = 8, wall = false) {
  const n = size / cell, side = n + 1, height = new Float32Array(side * side), g = gridFor(size), level = new Float32Array(g.count)
  if (wall) for (let i = 0; i < g.count; i++) { const c = centreOf(g, i); if (c.x >= 3000 && c.x < 3256) level[i] = 300 }
  return { size, cell, n, side, height, level, ground: 's'.repeat(g.count) }
}
const still = { speed: 0, dir: 0 }
const gun = { x: 1000, z: 5000 }

// on flat, still ground the shell lands where the textbook says (no drag)
const order = aimAt(gun, { x: 7000, z: 5000 }, 45)
const s1 = fire(flat(), gun, order, still)
assert.ok(s1.impact && Math.abs(s1.impact.x - 7000) < 25 && Math.abs(s1.impact.z - 5000) < 1, `a 6 km shot lands 6 km away (${s1.impact && s1.impact.x.toFixed(1)})`)

// a shot into a ridge stops at the ridge
const low = { az: 90, el: 8, charge: 100 }, near = { x: 2000, z: 5000 } // without the wall this lands about 1.7 km out, past it
const clear = fire(flat(), near, low, still)
assert.ok(clear.impact.x > 3200, `without the ridge the low shot lands past it (${clear.impact.x.toFixed(0)})`)
const walled = flat(10240, 8, true), s2 = fire(walled, near, low, still)
const face = (() => { const g = gridFor(10240), c = centreOf(g, hexAt(g, s2.impact.x + 2, s2.impact.z)); return c.x - g.w / 2 })()
assert.ok(s2.impact && Math.abs(s2.impact.x - face) < 3 && s2.impact.y === 300, `a shot into a ridge stops at its face (x ${s2.impact && s2.impact.x.toFixed(1)}, face at ${face})`)

// wind moves the impact the way it blows: north wind pushes it north, east wind pushes it long
const north = fire(flat(), gun, order, { speed: 8, dir: 0 }), east = fire(flat(), gun, order, { speed: 8, dir: 90 })
assert.ok(north.impact.z - s1.impact.z > 50, `a wind blowing north moves the impact north (${(north.impact.z - s1.impact.z).toFixed(0)} m)`)
assert.ok(east.impact.x - s1.impact.x > 50 && Math.abs(east.impact.z - 5000) < 1, `a wind blowing east moves it east, along the line of fire (${(east.impact.x - s1.impact.x).toFixed(0)} m)`)

// the longest shot plays back in LONGEST seconds or less
const lob = fire(flat(), { x: 5120, z: 5120 }, { az: 0, el: 85, charge: 100 }, still)
const far_ = fire(flat(), { x: 200, z: 200 }, { az: 45, el: 45, charge: 100 }, still)
for (const f of [lob, far_]) assert.ok(f.playback <= LONGEST, `a ${f.seconds.toFixed(0)} s flight plays back in ${f.playback.toFixed(1)} s`)
assert.ok(lob.seconds > 45, `a full-charge lob flies over 45 s (${lob.seconds.toFixed(0)} s)`)
// the range: from the battery card's muzzle velocity alone, about 6 km on flat ground
const longest = fire(flat(), { x: 1000, z: 5000 }, { az: 90, el: 45, charge: 100 }, still), range = longest.impact.x - 1000
assert.ok(range > 5900 && range < 6300 && Math.abs(range - reachOnFlat()) < 150, `the ${CARDS.battery.muzzle} m/s gun reaches about 6 km (${range.toFixed(0)} m)`)
assert.ok(reaches(flat(), gun, { x: gun.x + 5800, z: gun.z }).ok && !reaches(flat(), gun, { x: gun.x + 6500, z: gun.z }).ok, 'and nothing past it is in reach')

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
const solved = solve(flat(), gun, { x: 5400, z: 3900 }, { speed: 9, dir: 300 })
assert.ok(solved.off < 3, `a solution walked in on the ground lands within 3 m (${solved.off.toFixed(2)} m)`)

// the same seed and orders give the same impacts, craters and all
function match(seedText) {
  const t = makeTerrain(seedFrom(seedText), 4096, 8), seed = seedFrom(seedText), out = []
  const orders = [{ az: 80, el: 40, charge: 50 }, { az: 85.5, el: 38, charge: 52 }, { az: 84, el: 41.5, charge: 51 }]
  orders.forEach((o, i) => {
    const f = fire(t, { x: 600, z: 2000 }, o, windFor(seed, i + 1))
    out.push(f.impact && [f.impact.x, f.impact.z], f.seconds)
  })
  return out
}
assert.deepEqual(match('dunes'), match('dunes'), 'the same seed and orders give the same impacts')
assert.notDeepEqual(windFor(seedFrom('dunes'), 1), windFor(seedFrom('dunes'), 2), 'the wind changes from turn to turn')
assert.deepEqual(windFor(seedFrom('dunes'), 7), windFor(seedFrom('dunes'), 7), 'and is the seed\'s, every time')

// ---------- the controller's view and order ----------
// a headless match on a seeded map, with both layouts from the seed
function headless(seedText = 'dunes', rounds = 4) {
  const seed = seedFrom(seedText), size = 4096, t = makeTerrain(seed, size, 8), rnd = random(seed ^ 0x5eed)
  const sec = sectorsFor(size)
  const m = makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x) })) })
  const views = [], results = []
  for (let r = 0; r < rounds; r++) {
    views.push(viewFor(m, 1, 30000))
    const mine = { mode: 'shoot', target: { x: 3300 + r * 40, z: 2000 } }
    results.push(resolveRound(m, t, { 1: mine, 2: standIn(viewFor(m, 2), rnd) }))
  }
  return { m, t, views, results, end: viewFor(m, 1) }
}
const h1 = headless(), h2 = headless()
assert.deepEqual(h1.end, h2.end, 'a headless match from the same seed and orders ends the same')
{ // craters are marks: the ground the rules see never changes
  const fresh = makeTerrain(seedFrom('dunes'), 4096, 8)
  assert.ok(h1.end.map.craters.length > 0, `the headless match left craters (${h1.end.map.craters.length})`)
  assert.deepEqual(Array.from(h1.t.level), Array.from(fresh.level), 'and the terraced heights are as the map was made')
}
assert.deepEqual(h1.results.map(r => r.shots.map(x => x.impact)), h2.results.map(r => r.shots.map(x => x.impact)), 'and every round of it lands the same')
assert.equal(h1.end.myShots.length, 4, 'each order fired one shell')
assert.equal(h1.end.incoming.length, 4, 'and the stand-in fired four back')
assert.ok(h1.end.incoming.every(i => Object.keys(i).join() === 'round,impact,lost'), 'incoming shells show only their crater, and what you lost')
{
  const enemy = h1.m.sides[1].structures, text = JSON.stringify(h1.views[0])
  assert.ok(enemy.every(x => !text.includes(`"x":${x.x},"z":${x.z}`)), 'a view holds nothing of the enemy\'s layout (no position of theirs, as a pair)')
}
assert.deepEqual(h1.views[1].wind, windFor(seedFrom('dunes'), 2), 'the view carries the round\'s wind')
assert.deepEqual(toOrder({ fire: 'manual', mode: 'shoot', manual: { x: 1.234, z: 5 }, move: { x: 1, z: 1 }, override: { az: 370, el: 90, charge: -4 } }),
  { fire: 'manual', manual: { x: 1.23, z: 5 }, priorities: null, mode: 'shoot', move: null, drone: null, override: { az: 10, el: 85, charge: 0 } }, 'an order is kept within the gun\'s limits, and SHOOT has no move')
assert.deepEqual(toOrder({ mode: 'shoot', target: { x: 3, z: 4 } }).manual, { x: 3, z: 4 }, 'a contract-3 order\'s target is a manual target')
assert.equal(toOrder({ mode: 'shoot', target: null }).fire, 'hold', 'and no target holds fire')
assert.deepEqual(toOrder({ override: { el: 30 } }).override, { az: null, el: 30, charge: null }, 'any part of the override may be left to the crew')
assert.equal(toOrder({}, { fire: 'hold', manual: null }).fire, 'hold', 'fire carries over from the last order')

// ---------- the board: hexes over the map ----------
{
  const g = gridFor(10240), t = makeTerrain(seedFrom('dunes'), 10240, 8)
  assert.equal(g.cols, 40, `${g.cols} hexes of ${g.w} m across a 10 km map`)
  let bad = 0
  for (let i = 0; i < g.count; i++) { const c = centreOf(g, i); if (c.x <= g.size && c.z <= g.size && hexAt(g, c.x, c.z) !== i) bad++ }
  assert.equal(bad, 0, 'every hex\'s centre is in that hex (hex → point → hex)')
  const rnd = random(77)
  for (let k = 0; k < 4000; k++) {
    const x = 200 + rnd() * 9800, z = 200 + rnd() * 9800, i = hexAt(g, x, z), c = centreOf(g, i)
    assert.ok(Math.hypot(c.x - x, c.z - z) <= g.r + 1e-6, 'every point is within a corner\'s reach of its hex\'s centre (point → hex → point)')
    assert.ok(neighbours(g, i).every(n => Math.hypot(centreOf(g, n).x - x, centreOf(g, n).z - z) >= Math.hypot(c.x - x, c.z - z) - 1e-6), 'and nearer it than to any neighbour')
  }
  const mid = 20 * g.cols + 20, ring = neighbours(g, mid)
  assert.equal(ring.length, 6, 'an inner hex has six neighbours')
  assert.ok(ring.every(n => hexDistance(g, mid, n) === 1 && Math.abs(Math.hypot(centreOf(g, n).x - centreOf(g, mid).x, centreOf(g, n).z - centreOf(g, mid).z) - g.w) < 1e-6), `each one step and ${g.w} m away`)
  assert.equal(hexDistance(g, 0, g.cols - 1), g.cols - 1, 'distance counts the steps across')
  assert.ok(hexesWithin(g, 5000, 5000, CARDS.drone.sensor).every(i => Math.hypot(centreOf(g, i).x - 5000, centreOf(g, i).z - 5000) <= CARDS.drone.sensor), 'the hexes within a radius are within it')
  const ground = groundOf(t), rock = [...ground].filter(c => c === 'r').length / ground.length
  assert.ok(ground.length === g.count && /^[sr]+$/.test(ground), 'every hex is sand or rock')
  assert.ok(rock > 0.05 && rock < 0.6, `from the terrain: rock where it is steep or high (${(rock * 100).toFixed(0)}% of the map)`)
}

// ---------- decoration (src/decorplan.js): the seed's, and never on a footprint ----------
{
  const seed = seedFrom('dunes'), t = makeTerrain(seed, 10240, 8), sec = sectorsFor(10240), nations = { 1: 'qasr', 2: 'dunes' }
  const a = decorPlan(t, nations), b = decorPlan(t, nations)
  assert.deepEqual(a, b, `the same seed gives the same decoration (${a.length} items)`)
  assert.notDeepEqual(decorPlan(makeTerrain(seedFrom('qasr'), 10240, 8), nations), a, 'another seed, another world')
  const kinds = new Set(a.map(it => it.kind))
  for (const k of ['road', 'pump', 'pivot', 'house', 'track', 'tent', 'scrub']) assert.ok(kinds.has(k), `the plan has ${k}`)
  assert.ok(a.every(it => it.a || Math.abs(it.x - 5120) >= DECOR.front), 'nothing in the front band (the trenches are there)')
  let worst = 0
  for (const [i, x] of sec.entries()) for (const lay of [seededLayout(seed, t, x), seededLayout(seed + i + 7, t, x)]) {
    const fps = Object.entries(lay).map(([id, p]) => { const k = KINDS[id.split('-')[0]]; return { x: p.x, z: p.z, w: k.w, d: k.d } })
    const kept = clearOf(a, fps)
    worst = Math.max(worst, kept.filter(it => fps.some(fp => covers(it, fp))).length)
    assert.ok(kept.length < a.length && kept.length > a.length * 0.8, `a layout clears a little decoration (${a.length - kept.length} of ${a.length})`)
  }
  assert.equal(worst, 0, 'decoration never covers a footprint, with its margin')
  assert.ok(decorPlan(t, nations, 0.45).length < a.length, 'a lower density keeps fewer scattered items')
}

// a match on a 10 km map with both layouts from a seed, and its helpers
const big = (seedText = 'dunes') => {
  const seed = seedFrom(seedText), size = 10240, t = makeTerrain(seed, size, 8), sec = sectorsFor(size)
  const m = makeMatch({ seed, size, terrain: t, sides: sec.map((x, i) => ({ id: x.side, sector: x, layout: seededLayout(seed + i, t, x) })) })
  return { m, t, sec, size }
}
const part = (m, side, id) => m.sides[side - 1].structures.find(x => x.id === id)
const quiet = m => { for (const s of m.sides) for (const x of s.structures) if (x.kind === 'barracks') x.alive = false } // no barracks to shoot drones down
const held = { fire: 'hold' }
const events = []

// ---------- the drone ----------
{
  const { m, t, size } = big()
  const p = patternFor(m, 1, 'centre'), per = p.reduce((a, q, i) => a + Math.hypot(p[(i + 1) % 4].x - q.x, p[(i + 1) % 4].z - q.z), 0)
  const lap = per / kmh(CARDS.drone.speed) / roundSeconds()
  assert.ok(lap >= 4 && lap <= 5, `one lap of the loop takes ${lap.toFixed(2)} rounds (4 to 5)`)
  assert.ok(p.every(q => q.x >= m.sides[1].sector.x0 && q.x <= m.sides[1].sector.x1 && q.z >= size / 3 && q.z <= 2 * size / 3), 'over the enemy third of the band')
  { // and its sensor reaches every point of the segment, corners and middle
    const sx = m.sides[1].sector, near = (x, z) => Math.min(...p.map((a, i) => { const b = p[(i + 1) % 4], dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(a.x + dx * u - x, a.z + dz * u - z) }))
    let worst = 0
    for (let x = sx.x0; x <= sx.x1; x += 50) for (let z = size / 3; z <= 2 * size / 3; z += 50) worst = Math.max(worst, near(x, z))
    assert.ok(worst <= CARDS.drone.sensor, `its sensor reaches the whole segment, corners too (farthest point ${worst.toFixed(0)} m from the loop)`)
  }
  // the barracks: certain within the kill radius, falling to nothing at the anti-drone radius
  const { kill, radius } = CARDS.barracks.antiDrone
  assert.deepEqual([antiDroneChance(0), antiDroneChance(kill), antiDroneChance(radius), antiDroneChance(radius + 1)], [1, 1, 0, 0], 'a barracks kills overhead, and can\'t reach past its radius')
  assert.ok(Math.abs(antiDroneChance((kill + radius) / 2) - 0.5) < 1e-9 && antiDroneChance(300) > antiDroneChance(700), 'in between, the chance falls with distance')
  // a drone flies its card's speed: 2 km a round, the whole round
  quiet(m)
  resolveRound(m, t, { 1: { ...held, drone: 'centre' }, 2: held })
  const v = viewFor(m, 1), d = v.me.drone, base = part(m, 1, 'base')
  assert.equal(d.state, 'out', 'an assigned drone takes off')
  assert.ok(m.events.some(e => e.type === 'drone-assigned') && m.events.some(e => e.type === 'drone-launched'), 'and says so')
  const flown = Math.hypot(d.x - base.x, d.z - base.z), each = kmh(CARDS.drone.speed) * roundSeconds()
  assert.ok(flown <= each + 1 && flown > each * 0.7, `it flies ${each.toFixed(0)} m a round (${flown.toFixed(0)} m from its base, straight)`)
  // it uncovers what its sensor covers, for good
  let seen = new Set(v.uncovered)
  assert.ok(seen.size > 30, `its sensor uncovers ground (${seen.size} hexes)`)
  for (let r = 0; r < 8; r++) {
    resolveRound(m, t, { 1: held, 2: held })
    const now = new Set(viewFor(m, 1).uncovered)
    assert.ok([...seen].every(h => now.has(h)), 'uncovered ground never goes back under fog')
    seen = now
  }
  // recall: straight home, and it stays there
  resolveRound(m, t, { 1: { ...held, drone: 'recall' }, 2: held })
  assert.equal(viewFor(m, 1).me.drone.state, 'back', 'a recalled drone turns for home')
  for (let r = 0; r < 8 && viewFor(m, 1).me.drone.state !== 'home'; r++) resolveRound(m, t, { 1: held, 2: held })
  const home = viewFor(m, 1).me.drone
  assert.ok(home.state === 'home' && home.x === base.x && home.z === base.z, 'and lands at its base')
  resolveRound(m, t, { 1: held, 2: held })
  assert.equal(viewFor(m, 1).me.drone.state, 'home', 'and stays there until it is sent again')
  events.push(...m.events)
}
{
  // a barracks under the drone's path shoots it down; a new drone is ready a round later
  const { m, t } = big()
  quiet(m)
  for (let r = 0; r < 5; r++) resolveRound(m, t, { 1: { ...held, drone: 'north' }, 2: held })
  const v2 = viewFor(m, 2)
  assert.ok(v2.enemy.drones.length === 1, 'the enemy sees a drone over its ground')
  assert.ok(viewFor(m, 1).enemy.drones.length === 0, 'and none of its own over yours')
  const ahead = structuredClone(m); resolveRound(ahead, makeTerrain(m.seed, m.size, 8), { 1: held, 2: held })
  const at = ahead.sides[0].drone, bk = part(m, 2, 'barracks-north')
  Object.assign(bk, { x: at.x, z: at.z, alive: true })
  const lostIn = m.round
  resolveRound(m, t, { 1: held, 2: held })
  const lost = m.events.find(e => e.type === 'drone-lost')
  assert.ok(lost && lost.why === 'overhead' && lost.round === lostIn, 'a drone flying over a barracks is shot down')
  assert.deepEqual(lost.visibleTo, [1, 2], 'and both sides know')
  const down = viewFor(m, 1).me.drone
  assert.ok(down.state === 'down' && down.ready === lostIn + 1 + CARDS.drone.replace, `the next one is ready in round ${down.ready}`)
  bk.alive = false
  resolveRound(m, t, { 1: held, 2: held })
  assert.equal(viewFor(m, 1).me.drone.state, 'down', 'and not before')
  resolveRound(m, t, { 1: held, 2: held })
  const next = viewFor(m, 1).me.drone
  assert.ok(next.n === 2 && next.state === 'out', 'then the new one takes off for the same segment')
  events.push(...m.events)
}

// ---------- the drone on FOLLOW ----------
{
  const { m, t } = big(), foe = m.sides[1], eb = part(m, 2, 'battery'), F = CARDS.drone.follow, sec = foe.sector
  quiet(m)
  Object.assign(eb, { x: sec.x0 + 700, z: m.size / 2 })
  m.sides[0].ghost = { x: eb.x, z: eb.z, round: 1, seen: true } // a sighting to start from
  const go = (o = {}, drive = null) => { resolveRound(m, t, { 1: { ...held, ...o }, 2: { ...held, ...(drive ? { mode: 'move', move: drive } : {}) } }); return viewFor(m, 1) }
  let v = go({ drone: 'follow' })
  assert.ok(v.me.drone.order === 'follow' && v.me.drone.state === 'out' && v.me.drone.segment === null, 'on FOLLOW it takes off')
  assert.ok(m.events.some(e => e.type === 'drone-assigned' && e.segment === 'follow'), 'and says so')
  m.sides[0].ghost = { x: eb.x, z: eb.z, round: m.round, seen: true }; Object.assign(m.sides[0].drone, { x: eb.x - 600, z: eb.z })
  v = go()
  assert.ok(v.enemy.battery.seen && v.me.drone.follow.kind === 'battery', 'it circles the battery, the primary')
  for (let r = 0; r < 6; r++) { // it drives off, at its full speed, and stays in sight
    v = go({}, { x: sec.x1 - 100, z: m.size / 2 + 2000 })
    assert.ok(v.enemy.battery.seen, `a battery that drives off is still seen (round ${r + 1}, ${Math.round(Math.hypot(eb.x - v.me.drone.x, eb.z - v.me.drone.z))} m)`)
  }
  // gone from sight: it searches round the last sighting, wider, and never knows where the battery is
  const last = { ...v.enemy.battery }
  Object.assign(eb, { x: sec.x1 - 100, z: 200 })
  v = go()
  const f = v.me.drone.follow
  assert.ok(!v.enemy.battery.seen && f.searching && f.r === F.search && Math.hypot(f.x - last.x, f.z - last.z) < 1200 && Math.hypot(f.x - eb.x, f.z - eb.z) > 1500, 'out of sight, it searches round the last sighting, not round the battery')
  for (let r = 0; r <= F.rounds + 1; r++) v = go()
  assert.ok(v.me.drone.follow && !v.me.drone.follow.searching && v.me.drone.follow.key === v.targets[0].key, 'then goes on to the primary')
  // a barracks: from outside its reach
  const bk = part(m, 2, 'barracks-south'); bk.alive = true
  m.sides[0].detected.push({ side: 2, id: bk.id, round: m.round, n: null }); m.sides[0].drone.hp = CARDS.drone.hits
  const key = `2:${bk.id}`
  for (let r = 0; r < 6; r++) v = go({ priorities: [key] })
  assert.ok(v.me.drone.follow.key === key && v.me.drone.state === 'out', 'another primary, and it goes there')
  const c = v.me.drone.pattern
  assert.ok(c.length === 8 && c.every((p, i) => { const q = c[(i + 1) % 8]; return p.x < 51 || p.x > m.size - 51 || Math.hypot((p.x + q.x) / 2 - bk.x, (p.z + q.z) / 2 - bk.z) > CARDS.barracks.antiDrone.radius }), 'round a barracks out of its reach')
  const hp = v.me.drone.hp; for (let r = 0; r < 5; r++) v = go()
  assert.equal(v.me.drone.hp, hp, 'which can\'t hit it there')
  v = go({ drone: 'recall' })
  assert.ok(v.me.drone.order === null && v.me.drone.follow === null && v.me.drone.state === 'back', 'RECALL ends it')
  events.push(...m.events)
}

// ---------- fog of war ----------
{
  const { m, t } = big()
  const v0 = viewFor(m, 1)
  assert.ok(!v0.uncovered.length && !v0.detected.length && v0.enemy.battery === null, 'at the start you have seen nothing of the enemy')
  // the enemy battery: seen while a drone covers it, then a ghost where it was last seen
  quiet(m)
  for (let r = 0; r < 4; r++) resolveRound(m, t, { 1: { ...held, drone: 'centre' }, 2: held })
  const ahead = structuredClone(m); resolveRound(ahead, makeTerrain(m.seed, m.size, 8), { 1: held, 2: held })
  const eb = part(m, 2, 'battery'); Object.assign(eb, { x: ahead.sides[0].drone.x + 100, z: ahead.sides[0].drone.z })
  const r1 = m.round
  resolveRound(m, t, { 1: held, 2: held })
  const seenNow = viewFor(m, 1).enemy.battery
  assert.ok(seenNow && seenNow.seen && seenNow.round === r1 && seenNow.x === eb.x, 'the enemy battery is seen while a drone covers it')
  assert.ok(viewFor(m, 1).targets.some(x => x.id === 'battery' && x.side === 2), 'and can be targeted')
  Object.assign(eb, { x: m.sides[1].sector.x1 - 100, z: 200 }) // it drives off, out of sight
  for (let r = 0; r < 2; r++) resolveRound(m, t, { 1: held, 2: held })
  const ghost = viewFor(m, 1).enemy.battery
  assert.ok(ghost && !ghost.seen && ghost.x !== eb.x && ghost.round >= r1 && ghost.round < m.round - 1, `out of sight it is a ghost, where it was last seen, with its round (${ghost.round})`)
  assert.ok(!viewFor(m, 1).targets.some(x => x.id === 'battery'), 'and isn\'t on the target list')
  // known buildings stay known: recall the drone and nothing it saw goes away
  const known = viewFor(m, 1).detected.map(x => x.key)
  assert.ok(known.length, `the drone found buildings (${known.length})`)
  for (let r = 0; r < 3; r++) resolveRound(m, t, { 1: { ...held, drone: 'recall' }, 2: held })
  assert.deepEqual(viewFor(m, 1).detected.map(x => x.key), known, 'what it found stays known after it leaves')
  events.push(...m.events)
}
{
  // strict views: nothing a side hasn't uncovered, every round of a match between AIs
  const { m, t } = big('s3'), mem = { 1: aiMemory('hard'), 2: aiMemory('hard') }
  for (let r = 0; r < 40 && !m.outcome; r++) {
    const res = resolveRound(m, t, { 1: aiOrder(viewFor(m, 1), mem[1]), 2: aiOrder(viewFor(m, 2), mem[2]) })
    for (const id of [1, 2]) {
      const me = m.sides[id - 1], foe = m.sides[2 - id], v = viewFor(m, id), text = JSON.stringify(v) + JSON.stringify(playedFor(m, res, id))
      for (const x of foe.structures) {
        if (x.kind === 'battery') continue
        const knows = me.detected.some(d => d.id === x.id)
        if (!knows) assert.ok(!text.includes(`"x":${x.x},"z":${x.z}`), `side ${id}'s view holds nothing of a building it hasn't found (${x.id})`)
      }
      const fb = foe.structures[0], g = v.enemy.battery
      if (fb.alive && !(g && g.x === fb.x && g.z === fb.z)) assert.ok(!text.includes(`"x":${fb.x},"z":${fb.z}`), 'nor where the enemy battery is, unless a drone sees it')
      const fd = foe.drone, over = fd.x >= me.sector.x0 && fd.x <= me.sector.x1 && (fd.state === 'out' || fd.state === 'back')
      assert.equal(v.enemy.drones.length, over ? 1 : 0, 'the enemy drone only over its own ground')
      const p = playedFor(m, res, id)
      assert.ok(!p.theirs || p.theirs.track.every(q => q[0] >= me.sector.x0 && q[0] <= me.sector.x1), 'the enemy shell only over its own ground')
      assert.ok(!p.enemyDrone || p.enemyDrone.track.every(q => q[0] >= me.sector.x0 && q[0] <= me.sector.x1), 'and the enemy drone\'s flight')
    }
  }
  events.push(...m.events)
}

// ---------- range, supply and driving ----------
{
  const fresh = () => { const b = big(); b.m.board.ground = 's'.repeat(gridFor(b.size).count); return b }
  // driving: the card's speed for the ground, straight, and no shot that round
  for (const [ground, kmhSpeed] of [['s', CARDS.battery.speed.sand], ['r', CARDS.battery.speed.rock]]) {
    const { m, t, size } = fresh(); m.board.ground = ground.repeat(gridFor(size).count)
    const b = part(m, 1, 'battery'), to = { x: b.x, z: b.z > size / 2 ? b.z - 2000 : b.z + 2000 }
    const r = resolveRound(m, t, { 1: { fire: 'primary', mode: 'move', move: to }, 2: held })
    const want = kmh(kmhSpeed) * roundSeconds()
    assert.ok(Math.abs(r.moves[1].moved - want) < 2, `a battery drives ${want.toFixed(0)} m a round on ${ground === 's' ? 'sand' : 'rock'} (${r.moves[1].moved} m)`)
    assert.ok(!r.shots.some(x => x.side === 1) && m.events.some(e => e.type === 'no-shot' && e.side === 1 && e.why === 'driving'), 'and doesn\'t fire in a round it drives')
  }
  {
    const { m, t } = fresh(), b = part(m, 1, 'battery'), to = { x: b.x + 10, z: b.z + 300 }
    const r = resolveRound(m, t, { 1: { mode: 'move', move: to }, 2: held })
    assert.ok(r.moves[1].arrived && m.sides[0].lastOrder.mode === 'shoot', 'there, it stops, and fires next round')
    const far = resolveRound(m, t, { 1: { mode: 'move', move: { x: 9000, z: b.z } }, 2: held })
    assert.ok(part(m, 1, 'battery').x <= m.sides[0].sector.x1 - CARDS.battery.margin + 1e-6 && far.moves[1].to.x <= m.sides[0].sector.x1, 'it drives only inside its own sector')
  }
  {
    // out of reach: no shot, and it says so
    const { m, t } = fresh(), b = part(m, 1, 'battery')
    const r = resolveRound(m, t, { 1: { fire: 'manual', manual: { x: b.x + 7500, z: b.z } }, 2: held })
    assert.ok(!r.shots.length && m.events.some(e => e.type === 'no-shot' && e.why === 'out of range'), 'a target out of reach isn\'t fired at: "out of range"')
    // on the primary, the first target on the list in reach: one out of reach is skipped, and the launch says so
    const { m: q, t: tq } = fresh(), qb = part(q, 1, 'battery'), far = part(q, 2, 'barracks-north'), close = part(q, 2, 'depot-centre')
    Object.assign(far, { x: qb.x + 7000, z: qb.z }); Object.assign(close, { x: qb.x + 3500, z: qb.z })
    q.sides[0].detected.push({ side: 2, id: far.id, round: 1, n: null }, { side: 2, id: close.id, round: 1, n: null })
    const rq = resolveRound(q, tq, { 1: { fire: 'primary', priorities: [`2:${far.id}`, `2:${close.id}`] }, 2: held })
    const fired = rq.shots.find(x => x.side === 1), said = q.events.find(e => e.type === 'launch' && e.side === 1)
    assert.ok(fired && fired.key === `2:${close.id}` && said.skipped === `2:${far.id}`, 'with the primary out of reach, the battery fires on the next in reach, and says it skipped one')
    // out of a depot's supply: no shot either
    for (const x of m.sides[0].structures) if (x.kind === 'depot') x.alive = false
    assert.equal(viewFor(m, 1).me.battery.supplied, false, 'with no depot standing in reach, the view says it is out of supply')
    const r2 = resolveRound(m, t, { 1: { fire: 'manual', manual: { x: b.x + 3000, z: b.z } }, 2: held })
    assert.ok(!r2.shots.length && m.events.some(e => e.type === 'no-shot' && e.why === 'no fuel depot in reach'), 'and it doesn\'t fire')
  }
  {
    // a shell hits what stands under it when it lands: a battery that drives off in time gets away
    const shoot = drive => {
      const { m, t } = fresh(), b = part(m, 1, 'battery'), eb = part(m, 2, 'battery'), dc = part(m, 1, 'depot-centre')
      Object.assign(b, { x: m.sides[0].sector.x1 - 80, z: dc.z }); Object.assign(eb, { x: m.sides[1].sector.x0 + 300, z: dc.z })
      Object.assign(part(m, 2, 'depot-centre'), { x: m.sides[1].sector.x0 + 1500, z: dc.z })
      const sol = solve(t, eb, b, windFor(m.seed, m.round), 70)
      const r = resolveRound(m, t, { 1: drive ? { fire: 'hold', mode: 'move', move: { x: b.x - 600, z: b.z } } : held, 2: { fire: 'manual', manual: { x: b.x, z: b.z }, override: { az: sol.az, el: sol.el, charge: sol.charge } } })
      return { r, b, alive: b.alive, impact: r.shots[0].impact, start: { x: m.sides[1].sector.x0, z: 0 } }
    }
    const stay = shoot(false), go = shoot(true)
    assert.ok(!stay.alive, 'a shell that lands on a battery that stays destroys it')
    assert.ok(go.alive && go.r.moves[1].moved > 100, `one that drives off in time gets away (${go.r.shots[0].seconds.toFixed(0)} s of flight)`)
  }
}

// ---------- barracks stand near the front: always within the enemy gun's reach ----------
{
  const size = 10240, sec = sectorsFor(size)
  for (let k = 0; k < 12; k++) {
    const seed = seedFrom(`near${k}`), t = makeTerrain(seed, size, 8)
    for (const x of sec) for (const g of ['north', 'centre', 'south']) {
      const b = seededLayout(seed, t, x)[`barracks-${g}`]
      assert.ok(Math.abs(b.x - size / 2) <= CARDS.barracks.fromFront, `a seeded barracks stands within ${CARDS.barracks.fromFront} m of the front line`)
      const edge = sec.find(o => o.side !== x.side), gun = { x: edge.side === 2 ? edge.x0 + CARDS.battery.margin : edge.x1 - CARDS.battery.margin, z: b.z }
      assert.ok(Math.hypot(gun.x - b.x, gun.z - b.z) < reachOnFlat() * 0.9, 'within reach of an enemy gun at its own sector\'s front edge')
    }
  }
  const t = makeTerrain(seedFrom('near0'), size, 8), deep = { id: 'barracks-centre', kind: 'barracks', segment: 'centre' }
  assert.match(whyNot(t, sec[0], deep, 400, size / 2) || '', /too far from the front/, 'a barracks laid out deep in the rear is refused')
}

// ---------- the round cap: both still in after ROUND.max rounds, a stalemate ----------
{
  const { m, t } = big()
  quiet(m)
  m.round = ROUND.max - 1
  resolveRound(m, t, { 1: held, 2: held })
  assert.equal(m.outcome, null, 'the round before the cap, the match goes on')
  resolveRound(m, t, { 1: held, 2: held })
  assert.ok(m.outcome && m.outcome.winner === null && m.outcome.round === ROUND.max, `after round ${ROUND.max}, the match is over with no winner`)
  for (const id of [1, 2]) assert.equal(viewFor(m, id).outcome.result, 'stalemate', 'both sides are told it is a stalemate')
  assert.ok(m.events.some(e => e.type === 'outcome' && e.winner === null), 'an outcome event says so')
}

// ---------- the drone base ----------
// shells destroy it, and its drone with it; it comes back in another segment, a round later each time
{
  const { m, t } = big(), delays = [], segs = []
  quiet(m)
  const b = part(m, 1, 'battery'), dc = part(m, 1, 'depot-centre')
  Object.assign(b, { x: m.sides[0].sector.x1 - 80, z: dc.z })
  resolveRound(m, t, { 1: held, 2: { ...held, drone: 'centre' } })
  for (let k = 0; k < 3; k++) {
    const base = m.sides[1].structures.find(x => x.kind === 'base' && x.alive)
    Object.assign(base, { x: m.sides[1].sector.x0 + 400, z: b.z + 200 })
    segs.push(segmentOf(m.size, base.z))
    const sol = solve(t, b, base, windFor(m.seed, m.round))
    const round = m.round
    resolveRound(m, t, { 1: { fire: 'manual', manual: { x: base.x, z: base.z }, override: { az: sol.az, el: sol.el, charge: sol.charge } }, 2: held })
    const gone = m.events.find(e => e.type === 'base-destroyed' && e.round === round)
    assert.ok(gone, `a shell destroys the drone base (${k + 1})`)
    assert.ok(m.events.some(e => e.type === 'drone-lost' && e.round === round && e.why === 'with its base'), 'and its drone is lost with it')
    delays.push(gone.back - round - 1)
    while (m.round <= gone.back) resolveRound(m, t, { 1: held, 2: held })
    const back = m.events.find(e => e.type === 'base-reappeared' && e.round === gone.back)
    assert.ok(back && segmentOf(m.size, back.at.z) !== segs.at(-1), 'it reappears, in another of the side\'s segments')
    assert.ok(back.visibleTo.length === 1 && back.visibleTo[0] === 2, 'which only its own side knows')
  }
  assert.deepEqual(delays, [1, 2, 3], 'after 1, 2, then 3 rounds')
  events.push(...m.events)
}

// ---------- winning and losing ----------
{
  const seed = seedFrom('dunes'), size = 4096, t = makeTerrain(seed, size, 8), sec = sectorsFor(size)
  const fresh = () => makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x) })) })
  const won = fresh()
  won.sides[1].structures.filter(x => x.kind !== 'battery').forEach(x => { x.alive = false })
  resolveRound(won, t, {})
  assert.equal(viewFor(won, 1).outcome, null, 'losing every barracks and depot doesn\'t end the match at once: the front takes rounds to collapse')
  const eb = won.sides[1].structures[0]
  resolveRound(won, t, { 1: { mode: 'shoot', target: { x: eb.x, z: eb.z }, override: null } })
  won.sides[1].structures[0].alive = false // whatever that shell did, the battery is gone now
  resolveRound(won, t, {})
  assert.equal(viewFor(won, 1).outcome.result, 'won', 'destroying the enemy battery wins')
  assert.equal(viewFor(won, 2).outcome.result, 'lost', 'and the enemy has lost')
  const gave = fresh()
  surrender(gave, 1)
  assert.deepEqual([viewFor(gave, 1).outcome.result, viewFor(gave, 2).outcome.result], ['lost', 'won'], 'surrendering loses the match at once')
  assert.match(viewFor(gave, 1).outcome.reason, /surrendered/, 'and says so')
  assert.ok(viewFor(gave, 2).events.some(e => e.type === 'outcome'), 'with an outcome event both sides see')
  const draw = fresh()
  draw.sides.forEach(x => { x.structures[0].alive = false })
  resolveRound(draw, t, {})
  assert.equal(viewFor(draw, 1).outcome.result, 'draw', 'both batteries gone in one round is a draw')
}

// ---------- the front ----------
// equal barracks hold; one fewer is overwhelmed, with time to answer; evening the count in time saves
// what is left, and a lost segment stays lost; losing it all loses the match
{
  const seed = seedFrom('dunes'), size = 10240, t = makeTerrain(seed, size, 8), sec = sectorsFor(size)
  const fresh = () => makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x) })) })
  const cells = cellsFor(size), half = Object.fromEntries(cells.map(c => [c.key, c.half]))
  const kill = (m, side, id) => { m.sides[side - 1].structures.find(x => x.id === id).alive = false }
  const lostSegs = (m, side) => Object.entries(m.front.collapsed[side]).filter(([, v]) => v).map(([k]) => k)
  const run = (m, n, each = () => {}) => { const fell = []; for (let r = 0; r < n && !m.outcome; r++) { each(m.round); for (const c of resolveRound(m, t, {}).front.collapsed) fell.push({ ...c, round: m.round - 1 }) } return fell }

  const m = fresh(), v0 = viewFor(m, 1).front
  assert.ok(v0.segments.every(g => g.mine === FRONT.start && g.theirs === FRONT.start && g.state === 'holding'), 'each side starts with its emplacements in every segment')
  assert.ok(m.front.emplacements.every(e => half[e.cell] === e.side && segmentOf(size, e.z) === e.segment), 'each on its own half of its own segment')
  assert.deepEqual(viewFor(m, 2).front.emplacements, v0.emplacements, 'both sides see the whole front line')
  assert.deepEqual(run(m, 40), [], 'three barracks against three: the front holds')
  const twice = fresh(); run(twice, 40)
  assert.deepEqual(viewFor(twice, 1).front, viewFor(m, 1).front, 'the same seed fights the same front')

  const short = fresh()
  const fell = run(short, 40, r => { if (r === 3) kill(short, 1, 'barracks-centre') })
  assert.ok(fell.length && fell.every(c => c.side === 1), 'two barracks against three: the side with two is overwhelmed')
  assert.ok(fell[0].round >= 3 + 6 && fell[0].round <= 3 + 14, `with time to answer: its first segment falls ${fell[0].round - 3} rounds after the barracks`)
  assert.equal(viewFor(short, 1).outcome?.result, 'lost', 'all three segments collapsed loses the match')
  assert.match(viewFor(short, 1).outcome.reason, /front has collapsed/, 'and says why')
  assert.equal(viewFor(short, 2).outcome.result, 'won', 'and the other side wins')

  const saved = fresh()
  const none = run(saved, 40, r => { if (r === 3) kill(saved, 1, 'barracks-centre'); if (r === 8) kill(saved, 2, 'barracks-south') })
  assert.deepEqual(none, [], 'destroying one of theirs in time evens it out: two against two holds')

  const once = fresh(); let gone = null
  for (let r = 0; r < 30 && !gone; r++) { if (once.round === 3) kill(once, 1, 'barracks-centre'); gone = resolveRound(once, t, {}).front.collapsed[0] }
  assert.ok(gone, 'a segment falls')
  assert.ok(!once.front.emplacements.some(e => e.hp > 0 && e.side === 1 && e.segment === gone.segment), 'overrun: nothing of the side is left in it')
  kill(once, 2, 'barracks-north'); kill(once, 2, 'barracks-south') // now it has more barracks than the enemy
  run(once, 10)
  assert.ok(once.front.collapsed[1][gone.segment], 'a lost segment stays lost, whatever happens after')
  assert.ok(once.front.emplacements.some(e => e.hp > 0 && e.side === 2 && half[e.cell] === 1), 'and the enemy has pushed onto that half')

  const thin = fresh()
  for (const id of ['barracks-north', 'barracks-south']) { kill(thin, 1, id); kill(thin, 2, id) }
  assert.equal(run(thin, 40).filter(c => c.round > 5).length, 0, 'one barracks against one holds too, once it has settled')

  // a shell's blast reaches an emplacement it lands on, and not one out of its reach
  const e2 = fresh().front.emplacements.find(x => x.side === 2)
  const sm = fresh()
  assert.ok(struck(sm, { x: e2.x + 30, z: e2.z }).some(h => h.id === e2.id && h.kind === 'emplacement'), 'a shell\'s blast reaches an emplacement it lands on')
  assert.ok(!struck(sm, { x: e2.x, z: e2.z + FRONT.size.d / 2 + CRATER.radius + 5 }).some(h => h.id === e2.id), 'and not one out of its reach')
}

// ---------- orders: fire on the primary, a manual target, or hold ----------
{
  const seed = seedFrom('dunes'), size = 10240, sec = sectorsFor(size), t = makeTerrain(seed, size, 8)
  const fresh = () => makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x) })) })
  const m = fresh(), v = viewFor(m, 1)
  assert.ok(v.targets.length && v.targets.every(x => x.kind === 'emplacement' && x.side === 2), 'at first the only targets are the enemy\'s emplacements, in plain view')
  assert.ok(v.targets[0].primary && v.targets.slice(1).every(x => !x.primary), 'the first is the primary')
  const d = x => Math.hypot(x.x - v.me.battery.x, x.z - v.me.battery.z)
  assert.ok(v.targets.every((x, i) => !i || d(v.targets[i - 1]) <= d(x)), 'ranked by distance among the same kind')
  // primary: the battery fires on the first of the list
  const r1 = resolveRound(m, t, { 1: { fire: 'primary', mode: 'shoot' } })
  const s1 = r1.shots.find(x => x.side === 1)
  assert.ok(s1 && s1.key === v.targets[0].key && s1.order.target.x === v.targets[0].x, 'fire on the primary shoots at the top of the list')
  // a sighting goes in by rank: structures above emplacements; a reordered list is kept
  const eb = m.sides[1].structures.find(x => x.id === 'barracks-centre'), ed = m.sides[1].structures.find(x => x.id === 'depot-centre')
  Object.assign(eb, { x: sec[1].x0 + 200 }); Object.assign(ed, { x: sec[1].x0 + 300, z: eb.z + 400 }) // in reach
  m.sides[0].detected.push({ side: 2, id: eb.id, round: 1, n: 1 }, { side: 2, id: ed.id, round: 1, n: 1 })
  resolveRound(m, t, { 1: { fire: 'hold' } })
  const v2 = viewFor(m, 1)
  assert.deepEqual(v2.targets.slice(0, 2).map(x => x.id), ['barracks-centre', 'depot-centre'], 'a new sighting goes in by rank: barracks above depot above emplacements')
  const mine = [v2.targets[1].key, v2.targets[0].key, ...v2.targets.slice(2).map(x => x.key)]
  const r3 = resolveRound(m, t, { 1: { fire: 'primary', priorities: mine } })
  assert.equal(r3.shots.find(x => x.side === 1).key, '2:depot-centre', 'the player\'s order of the list is what fires')
  { // kept: the depot stays first, unless that shell destroyed it (then it drops to the bottom, struck through, and the barracks leads)
    const keys = viewFor(m, 1).targets.map(x => x.key)
    assert.ok(ed.alive ? keys[0] === '2:depot-centre' : keys[0] === '2:barracks-centre' && keys.at(-1) === '2:depot-centre', `and it is kept (${keys.slice(0, 2).join(', ')}, the depot ${ed.alive ? 'standing' : 'destroyed'})`)
  }
  // a destroyed target leaves the list, so the next one is primary by itself
  ed.alive = false
  const r4 = resolveRound(m, t, { 1: {} })
  assert.equal(r4.shots.find(x => x.side === 1).key, '2:barracks-centre', 'with the primary destroyed, the next fires (and fire carried over)')
  const v4 = viewFor(m, 1)
  assert.ok(v4.targets.at(-1).id === 'depot-centre' && !v4.targets.at(-1).alive && v4.targets.filter(x => !x.alive).length === 1, 'a destroyed structure is at the bottom, struck through')
  // hold and no target: no shot, and an event that says why
  const h = fresh(); for (const e of h.front.emplacements) e.hp = 0
  for (const s of h.sides) s.priorities = []
  const r5 = resolveRound(h, t, { 1: { fire: 'primary' }, 2: { fire: 'hold' } })
  assert.equal(r5.shots.length, 0, 'no primary and hold fire nothing')
  assert.deepEqual(h.events.filter(e => e.type === 'no-shot').map(e => [e.side, e.why]), [[1, 'no primary target'], [2, 'holding fire']], 'and the events say why')
  // manual, with the azimuth overridden: the shell flies on that bearing
  const o = fresh(), b = o.sides[0].structures[0]
  const r6 = resolveRound(o, t, { 1: { fire: 'manual', manual: { x: b.x + 4000, z: b.z }, override: { az: 45, el: null, charge: null } } })
  const s6 = r6.shots[0]
  assert.equal(s6.aim.az, 45, 'the override sets the azimuth')
  const bearing = (Math.atan2(s6.impact.x - b.x, s6.impact.z - b.z) * 180 / Math.PI + 360) % 360
  assert.ok(Math.abs(bearing - 45) < 6, `and the shell flies that way (${bearing.toFixed(1)}°)`)
}

// ---------- events ----------
// every kind of event appears, each seen by the right sides, and a side's view holds only what it may see
{
  const seed = seedFrom('dunes'), size = 10240, sec = sectorsFor(size)
  const fresh = t => makeMatch({ seed, size, terrain: t, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x) })) })
  // a whole match between AIs, and side 2 losing two barracks, so its front is pushed back and collapses
  const t1 = makeTerrain(seed, size, 8), a = fresh(t1), mem = { 1: aiMemory('hard'), 2: aiMemory('hard') }
  for (let r = 0; r < 120 && !a.outcome; r++) resolveRound(a, t1, { 1: aiOrder(viewFor(a, 1), mem[1]), 2: aiOrder(viewFor(a, 2), mem[2]) })
  const t2 = makeTerrain(seed, size, 8), f = fresh(t2)
  for (const id of ['barracks-north', 'barracks-south']) f.sides[1].structures.find(x => x.id === id).alive = false
  for (let r = 0; r < 40 && !f.outcome; r++) resolveRound(f, t2, {})
  const all = [...events, ...a.events, ...f.events], both = [1, 2]
  const self = ['launch', 'detected', 'sighted', 'uncovered', 'drone-launched', 'drone-assigned', 'drone-recalled', 'base-reappeared', 'moved', 'no-shot']
  const pair = ['hit', 'lost', 'drone-hit', 'drone-lost', 'base-destroyed']
  const open = ['impact', 'pushed', 'collapsing', 'collapsed', 'outcome']
  for (const type of [...self, ...pair, ...open]) {
    const of = all.filter(e => e.type === type && !(type === 'hit' && e.touched.kind === 'emplacement') && !(type === 'drone-lost' && e.touched.side === e.side))
    assert.ok(of.length, `a ${type} event appears`)
    for (const e of of) assert.deepEqual(e.visibleTo, self.includes(type) ? [e.side] : both, `a ${type} event is seen by ${self.includes(type) ? 'its own side' : 'both sides'}`)
  }
  assert.ok([...self, ...pair, ...open].every(k => k in SEEN) && Object.keys(SEEN).every(k => [...self, ...pair, ...open].includes(k)), 'every kind has a visibility rule, and is checked')
  assert.ok(a.outcome, `the AI match ends (round ${a.round - 1})`)
  assert.ok(f.events.filter(e => e.type !== 'outcome').every(e => e.touched.side === 2 && e.side === 1), 'the front\'s events name who pushed and whose segment it was')
  assert.ok(a.events.every((e, i) => e.seq === i) && a.events.every(e => Number.isFinite(e.t) && e.round >= 1), 'each event has its place, round and time')
  for (const m of [a, f]) for (const id of [1, 2]) {
    const seen = viewFor(m, id).events
    assert.ok(seen.every(e => e.visibleTo.includes(id)), `side ${id}'s view holds only events it may see`)
    assert.equal(seen.length, m.events.filter(e => e.visibleTo.includes(id)).length, `and every one of them`)
  }
  const two = JSON.stringify(viewFor(a, 2).events.filter(e => e.side === 1))
  assert.ok(!/"type":"(launch|detected|sighted|uncovered|moved|drone-launched|drone-assigned|drone-recalled)"/.test(two), 'the enemy sees none of your launches, sightings, drone orders or moves')
  const logs = logsOf(a)
  assert.ok(logs.inputs.orders.length >= a.round - 1, 'the input log keeps every order given')
  assert.ok(logs.inputs.seed === seed && logs.inputs.dice === seed && logs.inputs.setup[2].battery && logs.inputs.setup[2].base, 'with the seed, the dice and both layouts, drone base and all')
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(logs)), 'and both logs are plain JSON')
  // the dice: the same dice roll the same front; new dice, other rolls on the same position
  const t3 = makeTerrain(seed, size, 8), g = makeMatch({ seed, size, terrain: t3, dice: seed + 1, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t3, x) })) })
  assert.notDeepEqual(g.front.emplacements.map(e => e.cell), fresh(t3).front.emplacements.map(e => e.cell), 'new dice roll a different front from the same position')
}

// ---------- the AI ----------
// a whole match, AI against AI, from its views alone: it ends, and the same seed ends it the same way
{
  const size = 10240, seed = seedFrom('s3'), t0 = makeTerrain(seed, size, 8), sec = sectorsFor(size)
  const layouts = sec.map(x => seededLayout(seed, t0, x))
  const play = () => {
    const t = makeTerrain(seed, size, 8) // fresh ground: craters dig into it
    const m = makeMatch({ seed, size, sides: sec.map((x, i) => ({ id: x.side, sector: x, layout: layouts[i], xp: DIFFICULTY[['normal', 'hard'][i]].xp })) })
    const mem = { 1: aiMemory('normal'), 2: aiMemory('hard') }, log = []
    while (!m.outcome && m.round <= 80) {
      const orders = { 1: aiOrder(viewFor(m, 1), mem[1]), 2: aiOrder(viewFor(m, 2), mem[2]) }
      log.push(JSON.stringify(orders))
      resolveRound(m, t, orders)
    }
    return { outcome: m.outcome, log }
  }
  const one = play(), two = play()
  assert.ok(one.outcome, `an AI-against-AI match ends (${one.log.length} rounds)`)
  assert.deepEqual(two.outcome, one.outcome, 'and the same seed ends it the same way')
  assert.deepEqual(two.log, one.log, 'with the same orders every round')
  // it reads only its view: the enemy's layout isn't in it, and its first shot isn't at it
  const m = makeMatch({ seed, size, sides: sec.map((x, i) => ({ id: x.side, sector: x, layout: layouts[i] })) })
  const o = aiOrder(viewFor(m, 2), aiMemory('easy'))
  assert.ok(o.drone && ['north', 'centre', 'south'].includes(o.drone), 'the AI sends its drone first')
  assert.ok(o.fire !== 'manual' && (!o.priorities || o.priorities.every(k => !k.startsWith('1:') || /^1:e\d+$/.test(k))), 'and fires on nothing it can\'t see: only emplacements, in plain view')
}

// ---------- crew gunnery ----------
// a stationary battery always hits a fixed spot within its level's N shots, wind and all
{
  const g = flat(), from = { x: 1200, z: 5000 }
  for (const lv of CREW.levels) for (let trial = 0; trial < 6; trial++) {
    const rnd = random(0xc0ffee + trial * 31 + lv.xp), target = { x: 4500 + trial * 250, z: 3500 + trial * 500 }
    let bracket = null, hitAt = 0
    for (let n = 1; n <= lv.sure && !hitAt; n++) {
      const wind = windFor(trial + 11, n)
      const r = crewAim(g, { from, target, wind, xp: lv.xp, moved: false, bracket, rnd })
      bracket = r.bracket
      assert.equal(r.shot.k, n, 'each shot at the same spot from the same place closes the same bracket')
      const f = fire(g, from, r.aim, wind)
      if (Math.hypot(f.impact.x - target.x, f.impact.z - target.z) <= CRATER.radius) hitAt = n
    }
    assert.ok(hitAt, `a ${lv.name} crew that stays put hits within ${lv.sure} shots (trial ${trial})`)
  }
  // moving starts the bracket again, and the outlook says so
  const rnd = random(5), target = { x: 6000, z: 5000 }
  const a = crewAim(g, { from, target, wind: still, xp: 0, moved: false, bracket: null, rnd })
  const b = crewAim(g, { from, target, wind: still, xp: 0, moved: false, bracket: a.bracket, rnd })
  const c = crewAim(g, { from, target, wind: still, xp: 0, moved: true, bracket: b.bracket, rnd })
  assert.deepEqual([a.shot.k, b.shot.k, c.shot.k], [1, 2, 1], 'moving resets the bracket')
  assert.equal(outlook({ from, target, xp: 0, moved: false, bracket: b.bracket }).k, 3, 'and the outlook knows which shot comes next')
  assert.ok(outlook({ from, target, xp: 0, moved: true, bracket: null }).expected > outlook({ from, target, xp: 0, moved: false, bracket: null }).expected, 'a stationary battery expects a better first shot')
}

// the advisors: every event kind is routed by the one table, the chips count what is unread,
// and every dossier renders from a view, every round of a whole match against the AI
{
  for (const kind of Object.keys(SEEN)) assert.ok(kind in ROUTE, `${kind} events have a route to an advisor`)
  const size = 10240, seed = seedFrom('s3'), t = makeTerrain(seed, size, 8), sec = sectorsFor(size)
  const m = makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x), xp: 30 })) })
  const mem = { 1: aiMemory('normal'), 2: aiMemory('hard') }
  let view = viewFor(m, 1)
  const order = { fire: 'primary', manual: null, prio: null, mode: 'shoot', move: null, override: false }, ui = { round: 0 }
  const d = makeDossiers({ view: () => view, order, aim: { az: 90, el: 40, ch: 60 }, arm: () => null, size, ui, own: () => [{ name: 'Battery', tag: 'BATTERY', ...view.me.battery }],
    settings: () => ({ levels: { effects: 1, voices: 1, ambience: 1 }, muted: false, autopause: true, surrendering: false }) })
  const read = {}
  let counted = 0
  while (!m.outcome && m.round <= 80) {
    resolveRound(m, t, { 1: aiOrder(viewFor(m, 1), mem[1]), 2: aiOrder(viewFor(m, 2), mem[2]) })
    view = viewFor(m, 1); ui.round = m.round - 1
    for (const fire of ['primary', 'manual', 'hold']) {
      order.fire = fire; order.manual = fire === 'manual' ? { x: 8000, z: 5000 } : null
      for (const a of ADVISORS) assert.ok(d.render(a.id).length > 40, `the ${a.id} dossier renders in round ${m.round}`)
    }
    // the unit panel: something to say of every piece the side sees, and nothing of one it hasn't found
    const seen = sightOf(view)
    for (const p of seen) { const x = d.unit(p.key, p); assert.ok(x && x.name && !/undefined|NaN/.test(x.name + x.html), `the panel of ${p.key} in round ${m.round}`) }
    for (const x of m.sides[1].structures) if (!seen.some(p => p.key === `2:${x.id}`)) assert.equal(d.unit(`2:${x.id}`, null), null, `nothing is told of the ${x.id}`)
    const u = unread(view.events, 1, read)
    counted += Object.values(u).reduce((n, x) => n + x.count, 0)
    for (const a of ADVISORS) read[a.id] = u[a.id].last // all read
    assert.ok(Object.values(unread(view.events, 1, read)).every(x => x.count === 0), 'opening every dossier leaves nothing unread')
  }
  assert.ok(m.outcome && counted > 0, 'the match ends, and the chips counted its news')
  assert.match(d.render('intel'), /TARGETS · TOP IS PRIMARY/, 'Intelligence lists the targets')
  // SUPPLY's list: every asset, its state as the view has it, and a place for each SHOW ON MAP
  const list = d.assets()
  assert.equal(list.length, 9, 'battery, base, drone, three barracks, three depots')
  for (const x of [...view.me.barracks, ...view.me.depots]) assert.equal(list.find(q => q.key === `1:${x.id}`).state, x.alive ? 'ok' : x.id.startsWith('depot') ? 'burning' : 'destroyed')
  for (const x of list) {
    assert.ok(d.find(x.key) && Number.isFinite(x.front), `${x.name} can be shown on the map`)
    if (['burning', 'destroyed'].includes(x.state) && x.name !== 'Drone base') assert.ok(x.hit >= 1, `${x.name} was hit ${x.hit} rounds ago`)
  }
  for (const x of view.targets) assert.ok(d.find(x.key), 'so can every target')
  assert.ok(d.reportOf(m.round - 1).some(([k]) => k === 'END'), 'and the last report says how it ended')
}

// the rules the room runs: everything src/rules.js reaches is plain JavaScript, with no Babylon and no DOM
{
  const seen = new Set(), todo = ['rules.js']
  while (todo.length) {
    const file = todo.pop()
    if (seen.has(file)) continue
    seen.add(file)
    const code = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')
    const bare = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/(['"`])(?:\\.|(?!\1).)*\1/g, '""')
    for (const m of code.matchAll(/(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]/g)) {
      assert.ok(m[1].startsWith('./'), `${file} imports only the rules' own files, not ${m[1]}`)
      todo.push(m[1].slice(2))
    }
    const dom = bare.match(/\b(document|window|localStorage|sessionStorage|navigator|requestAnimationFrame|HTMLElement|Worker|BABYLON)\b/)
    assert.equal(dom, null, `${file} uses ${dom?.[1]}: the room has no DOM`)
  }
  assert.ok(seen.has('controller.js') && seen.has('sim.js') && seen.has('front.js'), 'the rules include the controller, the simulation and the front')
  assert.ok(Number.isInteger(RULES_VERSION) && RULES_VERSION >= 1, 'a rules version')
}

// the cast's script files: each nation has lines for every event, a name for every role, and only the values each event gives
for (const nation of ['qasr', 'dunes']) {
  const file = `script/${nation}.txt`
  const found = problems(parseScript(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), file), file)
  assert.deepEqual(found, [], found.join('\n'))
}

const tiers = (() => { const t = makeTerrain(seedFrom('dunes'), 10240, 8); return [...new Set(t.level)].sort((a, b) => a - b).join('/') })()
console.log(`attrition: ok, terraces ${tiers} m (field ${lo.toFixed(1)} to ${hi.toFixed(1)} m), riverbed ${(bed * 100).toFixed(1)}% of the map; `
  + `6 km shot ${s1.seconds.toFixed(0)} s (plays ${s1.playback.toFixed(1)} s), lob ${lob.seconds.toFixed(0)} s (plays ${lob.playback.toFixed(1)} s), `
  + `ridge stop at x ${s2.impact.x.toFixed(0)}, 8 m/s wind drift ${(north.impact.z - s1.impact.z).toFixed(0)} m`)
