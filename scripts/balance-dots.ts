// Plays many rounds of Dots Chase between two simple computer players, to catch a hopeless role.
// node scripts/balance-dots.ts [rounds] [dodges]. They are crude: people decide the final numbers.
import { type Body, JUMP, LEFT, MAP, move, newBody, RIGHT, ROUND, SOLIDS, SPECS, touching, way } from '../shared/dots-chase.ts'

const rounds = Number(process.argv[2] ?? 1000)
const dodges = Number(process.argv[3] ?? 1) // how eager the circle is to jump back over the square: 0 to 1
const LATE = 15 // steps: they see the other as a person does, about a quarter second late
const chance = (perSecond: number) => Math.random() < perSecond / 60

/** something solid in the way soon */
const blocked = (b: Body, dir: number, role: 0 | 1) => SOLIDS.some((o) => {
  if (o.thin) return false
  const ahead = way(b.x, dir > 0 ? o.x : o.x + o.w) * dir
  return ahead > 0 && ahead < 75 && b.y > o.y && b.y - SPECS[role].h < o.y + o.h
})

function player(role: 0 | 1) {
  let dir = 1
  let hold = 0
  const skill = 0.6 + Math.random() * 0.4
  return (me: Body, other: Body) => {
    const d = way(me.x, other.x)
    if (role === 0) {
      // towards the circle, changing its mind only now and then
      if (chance(8 * skill)) dir = d > 0 ? 1 : -1
    } else if (Math.abs(d) > 500) {
      if (chance(3)) dir = d > 0 ? -1 : 1
    } else if (me.ground && Math.abs(d) < 150 && d * dir < 0 && chance(dodges * 10 * skill)) {
      dir = -dir // turns round and jumps over the square
      hold = 25
    } else if (Math.abs(d) >= 260 && chance(4)) dir = d > 0 ? -1 : 1
    if (hold > 0) hold--
    else if (me.ground && blocked(me, dir, role)) hold = 22
    else if (role === 0 && me.ground && Math.abs(d) < 200 && other.y < me.y - 40 && chance(6 * skill)) hold = 25
    else if (me.ground && chance(role === 0 ? 0.3 : 0.7)) hold = 8 + Math.random() * 18
    return (dir > 0 ? RIGHT : LEFT) | (hold > 1 ? JUMP : 0)
  }
}

const times: number[] = []
for (let i = 0; i < rounds; i++) {
  let [a, b] = [newBody(0), newBody(1)]
  const [pa, pb] = [player(0), player(1)]
  const past: [Body, Body][] = []
  for (let n = 0; n < ROUND / 1000 * 60; n++) {
    past.push([a, b])
    const [oldA, oldB] = past[Math.max(0, n - LATE)]!
    a = move(a, pa(a, oldB), 0)
    b = move(b, pb(b, oldA), 1)
    if (touching(a, b)) {
      times.push(n / 60)
      break
    }
  }
}
times.sort((x, y) => x - y)
const at = (p: number) => times[Math.floor(times.length * p)]?.toFixed(0) ?? '-'
console.log(`map ${MAP.width}, speeds ${SPECS[0].speed}/${SPECS[1].speed}: caught ${(times.length / rounds * 100).toFixed(0)}% of rounds, after ${at(0.1)} / ${at(0.5)} / ${at(0.9)} s (10% / half / 90%)`)
