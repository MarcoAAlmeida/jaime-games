// Tuning the crew before anyone plays it: many crews walk their shells onto
// a spot on a real seeded map, at each XP level, staying put and moving,
// and this prints how many shots each needed. Change the numbers in CREW
// (src/crew.js), run it again, compare.
//
//   npm run tune -w games/attrition                 40 trials per row
//   npm run tune -w games/attrition -- 200 ridges   200 trials, on the seed "ridges"
import { makeTerrain, seedFrom, random } from '../src/terrain.js'
import { windFor, fire } from '../src/ballistics.js'
import { crewAim, levelFor, CREW } from '../src/crew.js'
import { CRATER } from '../src/controller.js'

const trials = Number(process.argv[2]) || 40, seedText = process.argv[3] || 'dunes', MOST = 12
const seed = seedFrom(seedText), size = 10240
const t0 = performance.now()
const terrain = makeTerrain(seed, size, 8)

// one crew walking in on one spot: how many shots until the blast reaches it (MOST + 1: never)
function walk(level, moving, trial) {
  const rnd = random((seed ^ Math.imul(trial + 1, 0x2545f491) ^ Math.imul(level + 1, 0x9e3779b1)) >>> 0)
  const from = { x: 600 + rnd() * 2600, z: 1500 + rnd() * 7200 }
  const target = { x: 7000 + rnd() * 2800, z: 1000 + rnd() * 8200 }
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

const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.floor(p * xs.length))]
const cell = v => String(v).padStart(7)
console.log(`attrition crew tuning: ${trials} trials a row, seed ${seedText}, targets 3.8-9.2 km away, a hit is within ${CRATER.radius} m of the spot`)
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
