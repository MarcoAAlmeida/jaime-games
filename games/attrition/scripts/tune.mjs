// Tuning before anyone plays it. First the crew: many crews walk their
// shells onto a spot within the gun's reach on a real seeded map, at each XP
// level, staying put and moving, and this prints how many shots each needed
// (change CREW in src/crew.js). Then the rules' numbers from the unit cards
// (src/cards.js): a drone's lap, how drones fare near barracks, how far a
// battery drives a round, and how long matches between AIs last. Change a
// card, run it again, compare.
//
//   npm run tune -w games/attrition                    40 trials per row, 12 matches per pairing
//   npm run tune -w games/attrition -- 200 ridges 30   200 trials on the seed "ridges", 30 matches
import { makeTerrain, seedFrom, random } from '../src/terrain.js'
import { windFor, fire } from '../src/ballistics.js'
import { crewAim, levelFor, CREW } from '../src/crew.js'
import { CRATER, makeMatch, viewFor, resolveRound, patternFor } from '../src/controller.js'
import { sectorsFor, seededLayout } from '../src/layout.js'
import { aiOrder, aiMemory, DIFFICULTY } from '../src/ai.js'
import { CARDS, ROUND, kmh, roundSeconds, reachOnFlat } from '../src/cards.js'
import { gridFor } from '../src/hex.js'

const trials = Number(process.argv[2]) || 40, seedText = process.argv[3] || 'dunes', MATCHES = Number(process.argv[4]) || 12, MOST = 12
const seed = seedFrom(seedText), size = 10240
const t0 = performance.now()
const terrain = makeTerrain(seed, size, 8)

// one crew walking in on one spot: how many shots until the blast reaches it (MOST + 1: never)
function walk(level, moving, trial) {
  const rnd = random((seed ^ Math.imul(trial + 1, 0x2545f491) ^ Math.imul(level + 1, 0x9e3779b1)) >>> 0)
  const from = { x: 600 + rnd() * 2600, z: 1500 + rnd() * 7200 }
  const d = NEAR + rnd() * (FAR - NEAR), a = (rnd() - 0.5) * 1.2 // within the gun's reach, toward the enemy
  const target = { x: from.x + d * Math.cos(a), z: Math.min(size - 200, Math.max(200, from.z + d * Math.sin(a))) }
  let bracket = null
  for (let n = 1; n <= MOST; n++) {
    const wind = windFor((seed + trial * 7919) >>> 0, n)
    const r = crewAim(terrain, { from, target, wind, xp: CREW.levels[level].xp, moved: moving && n > 1, bracket, rnd })
    bracket = r.bracket
    const f = fire(terrain, from, r.aim, wind)
    if (f.impact && Math.hypot(f.impact.x - target.x, f.impact.z - target.z) <= CRATER.radius) return { n, d: Math.hypot(target.x - from.x, target.z - from.z) }
  }
  return { n: MOST + 1, d: 0 }
}

const NEAR = 2500, FAR = Math.round(reachOnFlat() * 0.92) // metres: the crew's targets, out to near the gun's reach
const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))]
const cell = v => String(v).padStart(7)
console.log(`attrition crew tuning: ${trials} trials a row, seed ${seedText}, targets ${(NEAR / 1000).toFixed(1)}-${(FAR / 1000).toFixed(1)} km away, a hit is within ${CRATER.radius} m of the spot`)
console.log(`${'level'.padEnd(9)} ${'mode'.padEnd(10)}${cell('mean')}${cell('median')}${cell('p90')}${cell('worst')}${cell('by N')}${cell('in 1')}${cell('never')}   (N: a stationary battery's sure shot)`)
for (let l = 0; l < CREW.levels.length; l++) {
  const lv = levelFor(CREW.levels[l].xp)
  for (const moving of [false, true]) {
    const runs = Array.from({ length: trials }, (_, i) => walk(l, moving, i)).map(r => r.n).sort((a, b) => a - b)
    const hit = runs.filter(n => n <= MOST)
    const mean = hit.length ? (hit.reduce((a, b) => a + b, 0) / hit.length).toFixed(1) : '–'
    const byN = Math.round(100 * runs.filter(n => n <= lv.sure).length / trials) + '%'
    const first = Math.round(100 * runs.filter(n => n === 1).length / trials) + '%'
    const never = Math.round(100 * (trials - hit.length) / trials) + '%'
    const show = n => n > MOST ? `>${MOST}` : n
    console.log(`${lv.name.padEnd(9)} ${(moving ? 'moving' : 'stationary').padEnd(10)}${cell(mean)}${cell(show(pct(runs, 0.5)))}${cell(show(pct(runs, 0.9)))}${cell(show(runs[runs.length - 1]))}${cell(moving ? '' : byN)}${cell(first)}${cell(never)}   sure by ${lv.sure}`)
  }
}
console.log(`(${((performance.now() - t0) / 1000).toFixed(1)} s; "moving" moves every round, so every shot starts a new bracket)`)

// ---------- the rules' numbers, from the unit cards ----------
const t1 = performance.now(), sec = sectorsFor(size)
const fresh = (seed, t, levels = ['hard', 'hard']) => makeMatch({ seed, size, terrain: t, sides: sec.map((x, i) => ({ id: x.side, sector: x, layout: seededLayout(seed + i, t, x), xp: DIFFICULTY[levels[i]].xp })) })
{
  // a drone's lap: the loop's length at the card's speed
  const m = fresh(seed, terrain), p = patternFor(m, 1, 'centre')
  const per = p.reduce((a, q, i) => a + Math.hypot(p[(i + 1) % 4].x - q.x, p[(i + 1) % 4].z - q.z), 0), each = kmh(CARDS.drone.speed) * roundSeconds()
  console.log(`\nrules: a round is ${roundSeconds() / 60} min. Drone ${CARDS.drone.speed} km/h: ${each.toFixed(0)} m a round; a segment's loop is ${(per / 1000).toFixed(2)} km, one lap ${(per / each).toFixed(2)} rounds`)
  // a battery driving: per round on sand and on rock, from a match with the board made all one ground
  const out = []
  for (const g of ['s', 'r']) {
    const d = fresh(seed, terrain); d.board.ground = g.repeat(gridFor(size).count)
    const b = d.sides[0].structures[0]
    const r = resolveRound(d, terrain, { 1: { mode: 'move', move: { x: b.x, z: b.z > size / 2 ? b.z - 3000 : b.z + 3000 } }, 2: { fire: 'hold' } })
    out.push(`${g === 's' ? 'sand' : 'rock'} ${r.moves[1].moved} m`)
  }
  const real = fresh(seed, terrain), rock = [...real.board.ground].filter(c => c === 'r').length / real.board.ground.length
  console.log(`battery: drives ${out.join(', ')} a round (${CARDS.battery.speed.sand} and ${CARDS.battery.speed.rock} km/h); this map is ${(rock * 100).toFixed(0)}% rock. Gun reach on flat ground ${(reachOnFlat() / 1000).toFixed(2)} km`)
}
{
  // matches between AIs: how long they last, how they end, and how the drones fare near barracks
  console.log(`\n${MATCHES} matches a pairing, on seeds ${seedText}-0.., median and p90 of the decided ones, a stalemate after ${ROUND.max} rounds`)
  console.log(`${'pairing'.padEnd(14)}${cell('median')}${cell('p90')}${cell('stale')}${cell('battery')}${cell('front')}  drones: lost a match (shot down / overhead / with base), rounds aloft per loss, barracks hits a match`)
  for (const pair of [['hard', 'hard'], ['normal', 'hard'], ['easy', 'hard'], ['easy', 'easy']]) {
    const rounds = [], ends = { battery: 0, front: 0 }
    let capped = 0, lost = { 'shot down': 0, overhead: 0, 'with its base': 0 }, aloft = 0, hits = 0
    for (let k = 0; k < MATCHES; k++) {
      const s = seedFrom(`${seedText}-${k}`), t = makeTerrain(s, size, 8), m = fresh(s, t, pair), mem = { 1: aiMemory(pair[0]), 2: aiMemory(pair[1]) }
      while (!m.outcome) {
        resolveRound(m, t, { 1: aiOrder(viewFor(m, 1), mem[1]), 2: aiOrder(viewFor(m, 2), mem[2]) })
        for (const x of m.sides) if (x.drone.state === 'out' || x.drone.state === 'back') aloft++
      }
      if (Object.values(m.outcome.why).includes('rounds')) capped++ // a stalemate at the cap
      else { rounds.push(m.outcome.round); for (const w of Object.values(m.outcome.why)) if (w) ends[w] = (ends[w] || 0) + 1 }
      for (const e of m.events) {
        if (e.type === 'drone-lost') lost[e.why]++
        if (e.type === 'drone-hit') hits++
      }
    }
    rounds.sort((a, b) => a - b)
    const all = lost['shot down'] + lost.overhead + lost['with its base']
    console.log(`${pair.join(' v ').padEnd(14)}${cell(rounds.length ? pct(rounds, 0.5) : '–')}${cell(rounds.length ? pct(rounds, 0.9) : '–')}${cell(capped)}${cell(ends.battery || 0)}${cell(ends.front || 0)}  `
      + `${(all / MATCHES).toFixed(1)} (${(lost['shot down'] / MATCHES).toFixed(1)} / ${(lost.overhead / MATCHES).toFixed(1)} / ${(lost['with its base'] / MATCHES).toFixed(1)}), ${(aloft / Math.max(1, all)).toFixed(1)} rounds, ${(hits / MATCHES).toFixed(1)} hits a match`)
  }
  // how often a drone passing a barracks dies: one pass by each, at set distances, many dice
  const N = 400, passes = [50, 150, 300, 500, 700, 900]
  const line = passes.map(off => {
    let died = 0
    for (let k = 0; k < N; k++) {
      const s = seedFrom(`pass-${k}`), m = fresh(s, terrain)
      for (const x of m.sides[1].structures) if (x.kind === 'barracks') x.alive = false
      const bk = m.sides[1].structures.find(x => x.id === 'barracks-centre'), d = m.sides[0].drone
      Object.assign(bk, { alive: true, x: size * 0.8, z: size / 2 + off })
      Object.assign(d, { state: 'out', x: size * 0.8 - 1000, z: size / 2, route: [[size * 0.8 + 1000, size / 2], [size * 0.8 + 3000, size / 2]], next: 0, loopFrom: 0 })
      m.sides[0].assign = 'centre'
      resolveRound(m, terrain, { 1: { fire: 'hold' }, 2: { fire: 'hold' } })
      if (m.events.some(e => e.type === 'drone-lost')) died++
    }
    return `${off} m: ${Math.round(100 * died / N)}%`
  })
  console.log(`a drone with ${CARDS.drone.hits} hits flying straight past one barracks, lost on that pass, by closest distance: ${line.join(' · ')}`)
}
console.log(`(${((performance.now() - t1) / 1000).toFixed(1)} s)`)
