// Runs with `npm test` (test/games.test.ts): the map is the seed's, every
// time, and a shell flies the same way every time.
import assert from 'node:assert/strict'
import { makeTerrain, seedFrom, crater, heightAt } from '../src/terrain.js'
import { fire, windFor, aimAt, solve, shell, LONGEST } from '../src/ballistics.js'
import { simulate } from '../src/sim.js'
import { makeMatch, viewFor, resolveRound, standIn, toOrder, moveFor, struck, logsOf, surrender, SEEN, MOVE, CRATER, FOG } from '../src/controller.js'
import { sectorsFor, seededLayout, segmentOf, bandOf, KINDS } from '../src/layout.js'
import { crewAim, outlook, CREW } from '../src/crew.js'
import { random } from '../src/terrain.js'
import { FRONT, cellsFor } from '../src/front.js'
import { aiOrder, aiMemory, DIFFICULTY } from '../src/ai.js'
import { parseScript, problems } from '../src/script.js'
import { readFileSync } from 'node:fs'
import { RULES_VERSION } from '../src/rules.js'
import { ADVISORS, ROUTE, unread } from '../src/advisors.js'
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
// a headless match on a seeded map, with both layouts from the seed
function headless(seedText = 'dunes', rounds = 4) {
  const seed = seedFrom(seedText), size = 4096, t = makeTerrain(seed, size, 8), rnd = random(seed ^ 0x5eed)
  const sec = sectorsFor(size)
  const m = makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x) })) })
  const views = [], results = []
  for (let r = 0; r < rounds; r++) {
    views.push(viewFor(m, 1, 30000))
    const mine = { mode: r % 2 ? 'shoot-and-move' : 'shoot', target: { x: 3300 + r * 40, z: 2000 }, move: { x: 900, z: 2600 } }
    results.push(resolveRound(m, t, { 1: mine, 2: standIn(viewFor(m, 2), rnd) }))
  }
  return { m, t, views, results, end: viewFor(m, 1) }
}
const h1 = headless(), h2 = headless()
assert.deepEqual(h1.end, h2.end, 'a headless match from the same seed and orders ends the same')
assert.deepEqual(h1.results.map(r => r.shots.map(x => x.impact)), h2.results.map(r => r.shots.map(x => x.impact)), 'and every round of it lands the same')
assert.equal(h1.end.myShots.length, 4, 'each order fired one shell')
assert.equal(h1.end.incoming.length, 4, 'and the stand-in fired four back')
assert.ok(h1.end.incoming.every(i => Object.keys(i).join() === 'round,impact,lost'), 'incoming shells show only their crater, and what you lost')
{
  const enemy = h1.m.sides[1].structures, text = JSON.stringify(h1.views[0])
  assert.ok(enemy.every(x => !text.includes(`"x":${x.x},`) && !text.includes(`"z":${x.z},`)), 'a view holds nothing of the enemy\'s layout')
}
assert.deepEqual(h1.views[1].wind, windFor(seedFrom('dunes'), 2), 'the view carries the round\'s wind')
assert.deepEqual(toOrder({ fire: 'manual', mode: 'shoot', manual: { x: 1.234, z: 5 }, move: { x: 1, z: 1 }, override: { az: 370, el: 90, charge: -4 } }),
  { fire: 'manual', manual: { x: 1.23, z: 5 }, priorities: null, mode: 'shoot', move: null, override: { az: 10, el: 85, charge: 0 } }, 'an order is kept within the gun\'s limits, and SHOOT has no move')
assert.deepEqual(toOrder({ mode: 'shoot', target: { x: 3, z: 4 } }).manual, { x: 3, z: 4 }, 'a contract-3 order\'s target is a manual target')
assert.equal(toOrder({ mode: 'shoot', target: null }).fire, 'hold', 'and no target holds fire')
assert.deepEqual(toOrder({ override: { el: 30 } }).override, { az: null, el: 30, charge: null }, 'any part of the override may be left to the crew')
assert.equal(toOrder({}, { fire: 'hold', manual: null }).fire, 'hold', 'fire carries over from the last order')

// moving: only inside a segment whose fuel depot stands, and hit where it started
{
  const seed = seedFrom('dunes'), size = 4096, t = makeTerrain(seed, size, 8), sec = sectorsFor(size)
  const fresh = () => makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x) })) })
  const m = fresh(), b = m.sides[0].structures[0], seg = segmentOf(size, b.z)
  const free = moveFor(m, 1, { x: b.x + 1000, z: b.z })
  assert.ok(free.moved > 240 && !free.blocked, `a battery with fuel moves up to ${MOVE.speed} m a round (${free.moved.toFixed(0)} m)`)
  m.sides[0].structures.find(x => x.id === `depot-${seg}`).alive = false
  const stuck = moveFor(m, 1, { x: b.x + 1000, z: b.z })
  assert.ok(stuck.moved === 0 && stuck.blocked, `without its segment's depot it doesn't move (${stuck.blocked})`)
  const m2 = fresh(), b2 = m2.sides[0].structures[0], seg2 = segmentOf(size, b2.z), band = bandOf(size, seg2)
  const up = seg2 !== 'north', other = { south: 'centre', centre: 'north', north: 'centre' }[seg2], toward = up ? band.z1 + 400 : band.z0 - 400
  m2.sides[0].structures.find(x => x.id === `depot-${other}`).alive = false
  b2.z = up ? band.z1 - 60 : band.z0 + 60
  const edge = moveFor(m2, 1, { x: b2.x, z: toward })
  assert.ok(edge.blocked && segmentOf(size, edge.to.z) === seg2, `it stops at the edge of a segment with no depot (${edge.blocked})`)
  // a battery that moves is hit where it started the round
  const m3 = fresh(), b3 = m3.sides[0].structures[0], start3 = { x: b3.x, z: b3.z }
  const r3 = resolveRound(m3, t, { 1: { mode: 'shoot-and-move', target: { x: 3500, z: 2000 }, move: { x: b3.x + 1000, z: b3.z } }, 2: { mode: 'shoot', target: start3, override: null } })
  const theirShot = r3.shots.find(x => x.side === 2), k = KINDS.battery
  const reach = Math.hypot(Math.max(0, Math.abs(theirShot.impact.x - start3.x) - k.w / 2), Math.max(0, Math.abs(theirShot.impact.z - start3.z) - k.d / 2))
  if (reach <= CRATER.radius) assert.ok(!b3.alive && !r3.moves[1].moved, 'a shell on where the battery started destroys it, and it doesn\'t get away')
  else assert.ok(b3.alive && r3.moves[1].moved > 0, 'a battery the shell missed moves on')
}

// ---------- fog ----------
// a shell's path shows what it flew over, and nothing else
{
  const seed = seedFrom('dunes'), size = 4096, t = makeTerrain(seed, size, 8), sec = sectorsFor(size)
  const m = makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x) })) })
  const b = m.sides[0].structures[0], aimed = m.sides[1].structures.find(x => x.id === 'barracks-centre')
  assert.equal(viewFor(m, 1).detected.length, 0, 'at the start you have seen nothing of the enemy')
  const r = resolveRound(m, t, { 1: { mode: 'shoot', target: { x: aimed.x, z: aimed.z } } })
  const seen = viewFor(m, 1).detected
  assert.ok(seen.some(d => d.id === 'barracks-centre'), 'a shell aimed at a structure shows it')
  const track = r.shots[0].track, far = FOG.reveal + 1
  for (const x of m.sides[1].structures) {
    const shown = seen.some(d => d.id === x.id), d = Math.min(...track.map(p => Math.hypot(p[0] - x.x, p[2] - x.z)))
    const burst = Math.hypot(r.shots[0].impact.x - x.x, r.shots[0].impact.z - x.z)
    if (burst <= FOG.impact) assert.ok(shown, `the burst shows what is round it (${x.id}, ${Math.round(burst)} m from it)`)
    else if (d > far + 80) assert.ok(!shown, `and nothing far from its path or burst (${x.id}, ${Math.round(d)} m away)`)
  }
  assert.ok(seen.every(d => d.side === 2 && d.round === 1 && d.n === 1), 'each sighting says when and by which shot')
  assert.ok(!JSON.stringify(viewFor(m, 2).detected).includes('barracks-centre'), 'and the enemy\'s view is its own')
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
  m.sides[0].detected.push({ side: 2, id: eb.id, round: 1, n: 1 }, { side: 2, id: ed.id, round: 1, n: 1 })
  resolveRound(m, t, { 1: { fire: 'hold' } })
  const v2 = viewFor(m, 1)
  assert.deepEqual(v2.targets.slice(0, 2).map(x => x.id), ['barracks-centre', 'depot-centre'], 'a new sighting goes in by rank: barracks above depot above emplacements')
  const mine = [v2.targets[1].key, v2.targets[0].key, ...v2.targets.slice(2).map(x => x.key)]
  const r3 = resolveRound(m, t, { 1: { fire: 'primary', priorities: mine } })
  assert.equal(r3.shots.find(x => x.side === 1).key, '2:depot-centre', 'the player\'s order of the list is what fires')
  assert.equal(viewFor(m, 1).targets[0].key, '2:depot-centre', 'and it is kept')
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
  const fresh = t => makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x) })) })
  // side 1 moves once, then walks its shells onto the enemy battery until the match ends
  const t1 = makeTerrain(seed, size, 8), a = fresh(t1), eb = a.sides[1].structures[0]
  for (let r = 0; r < 20 && !a.outcome; r++) {
    const b = a.sides[0].structures[0]
    resolveRound(a, t1, { 1: { mode: r ? 'shoot' : 'shoot-and-move', target: { x: eb.x, z: eb.z }, move: { x: b.x + 300, z: b.z } } })
  }
  assert.ok(a.outcome && a.outcome.winner === 1, `the battery walked onto the enemy battery wins (round ${a.outcome?.round})`)
  // side 2 loses two barracks, so its front is pushed back and collapses
  const t2 = makeTerrain(seed, size, 8), f = fresh(t2)
  for (const id of ['barracks-north', 'barracks-south']) f.sides[1].structures.find(x => x.id === id).alive = false
  for (let r = 0; r < 40 && !f.outcome; r++) resolveRound(f, t2, {})
  const events = [...a.events, ...f.events], both = [1, 2]
  const want = { launch: [1], impact: both, detected: [1], hit: both, lost: both, moved: [1], pushed: both, collapsing: both, collapsed: both, outcome: both }
  for (const [type, sides] of Object.entries(want)) {
    const of = events.filter(e => e.type === type && !(type === 'hit' && e.touched.kind === 'emplacement'))
    assert.ok(of.length, `a ${type} event appears`)
    for (const e of of) assert.deepEqual(e.visibleTo, sides, `a ${type} event is seen by side${sides.length > 1 ? 's' : ''} ${sides.join(' and ')}`)
  }
  assert.ok(Object.keys(want).every(k => k in SEEN), 'every kind has a visibility rule')
  assert.ok(f.events.filter(e => e.type !== 'outcome').every(e => e.touched.side === 2 && e.side === 1), 'the front\'s events name who pushed and whose segment it was')
  assert.ok(a.events.every((e, i) => e.seq === i) && a.events.every(e => Number.isFinite(e.t) && e.round >= 1), 'each event has its place, round and time')
  for (const m of [a, f]) for (const id of [1, 2]) {
    const seen = viewFor(m, id).events
    assert.ok(seen.every(e => e.visibleTo.includes(id)), `side ${id}'s view holds only events it may see`)
    assert.equal(seen.length, m.events.filter(e => e.visibleTo.includes(id)).length, `and every one of them`)
  }
  const two = JSON.stringify(viewFor(a, 2).events)
  assert.ok(!/"type":"(launch|detected|moved)"/.test(two), 'the enemy sees none of your launches, sightings or moves')
  const logs = logsOf(a)
  assert.equal(logs.inputs.orders.length, a.round - 1, 'the input log keeps every order given')
  assert.ok(logs.inputs.seed === seed && logs.inputs.dice === seed && logs.inputs.setup[2].battery, 'with the seed, the dice and both layouts')
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(logs)), 'and both logs are plain JSON')
  // the dice: the same dice roll the same front; new dice, other rolls on the same position
  const t3 = makeTerrain(seed, size, 8), g = makeMatch({ seed, size, dice: seed + 1, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t3, x) })) })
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
  assert.ok(o.fire === 'manual' && o.manual && o.manual.x < size / 3, 'the AI aims into the enemy sector')
  assert.ok(Object.values(layouts[0]).every(p => Math.hypot(p.x - o.manual.x, p.z - o.manual.z) > 1), 'not at a hidden piece it can\'t know')
}

// ---------- crew gunnery ----------
// a stationary battery always hits a fixed spot within its level's N shots, wind and all
{
  const g = flat(), from = { x: 1200, z: 5000 }
  for (const lv of CREW.levels) for (let trial = 0; trial < 6; trial++) {
    const rnd = random(0xc0ffee + trial * 31 + lv.xp), target = { x: 6500 + trial * 500, z: 2500 + trial * 900 }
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
  const rnd = random(5), target = { x: 7000, z: 5000 }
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
    const u = unread(view.events, 1, read)
    counted += Object.values(u).reduce((n, x) => n + x.count, 0)
    for (const a of ADVISORS) read[a.id] = u[a.id].last // all read
    assert.ok(Object.values(unread(view.events, 1, read)).every(x => x.count === 0), 'opening every dossier leaves nothing unread')
  }
  assert.ok(m.outcome && counted > 0, 'the match ends, and the chips counted its news')
  assert.match(d.render('intel'), /TARGETS · TOP IS PRIMARY/, 'Intelligence lists the targets')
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

console.log(`attrition: ok, heights ${lo.toFixed(1)} to ${hi.toFixed(1)} m, riverbed ${(bed * 100).toFixed(1)}% of the map; `
  + `6 km shot ${s1.seconds.toFixed(0)} s (plays ${s1.playback.toFixed(1)} s), lob ${lob.seconds.toFixed(0)} s (plays ${lob.playback.toFixed(1)} s), `
  + `ridge stop at x ${s2.impact.x.toFixed(0)}, 8 m/s wind drift ${(north.impact.z - s1.impact.z).toFixed(0)} m`)
