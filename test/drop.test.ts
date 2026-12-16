import { describe, expect, it } from 'vitest'
import { LEFT, RIGHT, STEP } from '../shared/dots-chase'
import { broken, BURN, Drop, DROP, metres, middle, SIZE, spans, WIDTH, ZONE } from '../shared/drop'
import { BOOST, LEAVE } from '../shared/leaps'

/** in the air, with nothing around */
function falling(vy = 0) {
  const d = new Drop(1)
  d.rows = [{ ...d.rows[0]!, y: 100000 }]
  d.cells = []
  d.started = true
  d.ground = false
  d.vy = vy
  return d
}
const floor = (d: Drop, y: number) => {
  d.rows = [{ ...d.rows[0]!, y, x: WIDTH / 2, w: WIDTH }, { ...d.rows[0]!, y: 100000 }]
}
const run = (d: Drop, keys: number, steps: number) => {
  for (let i = 0; i < steps; i++) d.step(keys)
}

describe('the rocket', () => {
  it('brakes from the starting speed in about a quarter of a second, then drifts', () => {
    const d = falling(DROP.fastest)
    run(d, BURN, 18)
    expect(d.vy).toBe(DROP.drift)
    expect(d.fuel).toBeCloseTo(1 - 18 * STEP / DROP.tank)
  })

  it('lasts two seconds, then does nothing', () => {
    const d = falling()
    run(d, BURN, 122)
    expect(d.fuel).toBe(0)
    run(d, BURN | BOOST, 60)
    expect(d.vy).toBeGreaterThan(450)
  })

  it('kicks upwards for a third of a tank, three times', () => {
    const d = falling(500)
    d.step(BOOST)
    expect(d.vy).toBeLessThan(-350)
    expect(d.fuel).toBeCloseTo(2 / 3)
    d.fuel = 0.3
    d.vy = 500
    d.step(BOOST)
    expect(d.vy).toBeGreaterThan(0)
  })

  it('fills up while standing, even with the thumb down, in two seconds', () => {
    const d = new Drop(1)
    d.fuel = 0
    run(d, BURN, 60)
    expect(d.fuel).toBeCloseTo(0.5)
    run(d, BURN, 61)
    expect([d.fuel, d.ground, d.started]).toEqual([1, true, false])
  })

  it('takes half a tank from a cell, once', () => {
    const d = falling()
    d.fuel = 0.2
    d.cells = [{ x: d.x, y: d.y + 10, taken: false }]
    run(d, 0, 5)
    expect(d.fuel).toBeCloseTo(0.7)
  })
})

describe('spikes', () => {
  it('throw you off the wall without steering or rocket, then let you be for a moment', () => {
    const d = falling()
    d.x = 30
    d.spikes = [{ side: -1, from: -200, to: 9000 }]
    run(d, LEFT, 10)
    expect([d.tumble > 0, d.vx > 0]).toEqual([true, true])
    run(d, LEFT | BURN | BOOST, 20)
    expect(d.fuel).toBe(1)
    run(d, LEFT, 60)
    expect([d.tumble, d.protected > 0]).toEqual([0, true])
  })
})

describe('TNT', () => {
  const planted = () => {
    const d = falling(200)
    floor(d, 20)
    d.tnt = true
    run(d, 0, 20)
    d.step(LEAVE)
    return d
  }

  it('is left on a ledge, not in the air', () => {
    const d = falling()
    d.tnt = true
    run(d, LEAVE, 5)
    expect([d.tnt, d.bombs.length]).toEqual([true, 0])
    const e = planted()
    expect([e.tnt, e.bombs.length]).toEqual([false, 1])
  })

  it('takes the ledge, throws whoever is near, empties the tank and stops the lava', () => {
    const d = planted()
    run(d, 0, DROP.fuse)
    expect([d.rows[0]!.gone, d.fuel, d.vy < 0, d.bombs.length]).toEqual([true, 0, true, 0])
    const { lava } = d
    run(d, 0, 100)
    expect(d.lava).toBe(lava)
    d.cold = 0
    d.step(0)
    expect(d.lava).toBeGreaterThan(lava)
  })

  it('blows up at once when the floor under it goes', () => {
    const d = falling(200)
    d.rows = [{ ...d.rows[0]!, kind: 'gap', y: 30, x: d.x, w: 120, crumble: true }, { ...d.rows[0]! }]
    d.tnt = true
    d.step(LEAVE)
    run(d, 0, 40)
    expect([d.bombs.length, d.rows[0]!.gone]).toEqual([0, true])
  })
})

describe('falling without landing', () => {
  it('gets faster and faster, until a landing starts it over', () => {
    const d = falling()
    run(d, 0, 60)
    const one = d.vy
    run(d, 0, 120)
    expect(one).toBeGreaterThan(600)
    expect(d.vy).toBeGreaterThan(one + 700)
    run(d, 0, 600)
    expect(d.vy).toBe(DROP.wild)
    run(d, BURN, 80)
    expect(d.vy).toBe(DROP.drift)
  })
})

describe('the end', () => {
  it('a fast landing ends the run, a braked one does not', () => {
    const fast = falling(500)
    floor(fast, 100)
    run(fast, 0, 30)
    expect(fast.over).toBe('crash')
    const soft = falling(500)
    floor(soft, 200)
    run(soft, BURN, 70)
    expect([soft.over, soft.ground, soft.y]).toEqual(['', true, 200])
  })

  it('the lava catches whoever waits', () => {
    const d = falling()
    floor(d, 20)
    run(d, 0, 400)
    expect(d.over).toBe('burnt')
  })
})

/** Plays like a careful person: heads for the way through, brakes when late or about to land. */
/** Keeps its speed in hand, and stops on a ledge to refuel when the tank gets low. */
function wise(d: Drop, early = 1, lead = 0): number {
  const row = d.rows.find(r => r.y > d.y + 0.5)!
  if (d.ground && d.fuel < 0.95 && d.y - SIZE - d.lava > 120) return 0
  const far = row.y - d.y
  const whole = !row.gone && !row.gate && !row.crumble
  if (!d.ground && d.fuel < 0.6 && whole && far < 500) {
    // towards the widest part of it, braking in time
    const [a, b] = spans(row, d.t).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0]!
    const off = (a + b) / 2 - d.x - d.vx * lead
    const stop = Math.max(0, d.vy ** 2 - (DROP.safe - 80) ** 2) / (2 * DROP.brake) + d.vy * (STEP * 4 + lead)
    return (Math.abs(off) < 12 ? 0 : off > 0 ? RIGHT : LEFT) | (d.vy > DROP.safe - 80 && far < stop + 40 ? BURN : 0)
  }
  return robot(d, early, lead) | (d.vy > 620 ? BURN : 0)
}

function robot(d: Drop, early = 1, lead = 0): number {
  const row = d.rows.find(r => r.y > d.y + 0.5 || (d.ground && Math.abs(r.y - d.y) < 1))!
  const far = row.y - d.y - d.vy * lead
  const arrive = d.t + Math.round(Math.min(90, far / Math.max(200, d.vy) / STEP))
  let to = middle(row, d.ground && far < 1 ? d.t + 10 : arrive)
  if (row.kind === 'island') {
    const sides = lead ? [(to - row.w / 2) / 2, (WIDTH + to + row.w / 2) / 2] : [to - row.w / 2 - SIZE / 2 - 8, to + row.w / 2 + SIZE / 2 + 8]
    to = sides.sort((a, b) => Math.abs(a - d.x - d.vx * lead) - Math.abs(b - d.x - d.vx * lead))[0]!
  }
  const off = to - d.x - d.vx * lead
  const keys = Math.abs(off) < 8 ? 0 : off > 0 ? RIGHT : LEFT
  if (d.ground) return keys
  const there = { l: d.x - SIZE / 2, r: d.x + SIZE / 2 }
  // the careful one doesn't count on getting there in time
  const x = !lead && Math.abs(off) / DROP.speed < far / Math.max(d.vy, 200) ? to : d.x + d.vx * lead
  there.l = x - SIZE / 2
  there.r = x + SIZE / 2
  const blocked = spans(row, arrive).some(([a, b]) => there.r > a && there.l < b)
  const stop = Math.max(0, d.vy ** 2 - (DROP.safe - 60) ** 2) / (2 * DROP.brake) + d.vy * STEP * 3
  return keys | (blocked && far < (stop + 12) * early && d.vy > DROP.safe - 80 ? BURN : 0)
}

describe('the shaft', () => {
  const runs = Array.from({ length: 60 }, (_, seed) => {
    const d = new Drop(seed)
    let least = 1
    while (!d.over && d.t < 60 * 240) {
      d.step(wise(d))
      least = Math.min(least, d.fuel)
    }
    return { depth: metres(d.deepest), over: d.over, seconds: Math.round(d.t / 60), least }
  }).sort((a, b) => a.depth - b.depth)

  it('lets a careful robot through every kind of row', () => {
    const at = (p: number) => runs[Math.floor(runs.length * p)]!
    expect(at(0.5).depth).toBeGreaterThan(ZONE * 5)
  })

  it('has fuel enough for someone slow and careful', () => {
    // sees everything a fifth of a second late and brakes far too early
    const depths = Array.from({ length: 60 }, (_, seed) => {
      const d = new Drop(seed)
      const late: number[] = Array(12).fill(0)
      while (!d.over && d.t < 60 * 240) {
        late.push(wise(d, 2.2, 0.2))
        d.step(late.shift()!)
      }
      return metres(d.deepest)
    }).sort((a, b) => a - b)
    expect(depths[30]).toBeGreaterThan(ZONE / 2)
  })

  it('punishes whoever only brakes at the last moment and never lands', () => {
    const depths = Array.from({ length: 40 }, (_, seed) => {
      const d = new Drop(seed)
      while (!d.over && d.t < 20000) d.step(robot(d))
      return metres(d.deepest)
    }).sort((a, b) => a - b)
    expect(depths[20]).toBeLessThan(ZONE * 2)
  })

  it('is over quickly for whoever never brakes', () => {
    const depths = Array.from({ length: 30 }, (_, seed) => {
      const d = new Drop(seed)
      while (!d.over && d.t < 20000) d.step(robot(d) & ~BURN)
      return metres(d.deepest)
    }).sort((a, b) => a - b)
    expect(depths[15]).toBeLessThan(ZONE * 2.5)
  })

  it('has spikes between floors, and TNT, from early on', () => {
    let spikes = 0
    for (let seed = 0; seed < 40; seed++) {
      const d = new Drop(seed)
      d.y = 8000
      d.step(0)
      spikes += d.spikes.length
      expect(d.cells.some(c => c.tnt)).toBe(true)
      for (const s of d.spikes) expect(d.rows.some(r => r.y > s.from - 100 && r.y < s.to + 90)).toBe(false)
    }
    expect(spikes / 40).toBeGreaterThan(1.5) // in about 3000 units
  })

  it('is the same for the same seed', () => {
    const [a, b] = [new Drop(5), new Drop(5)]
    for (let i = 0; i < 1500; i++) {
      a.step(robot(a))
      b.step(robot(b))
    }
    expect(a.y).toBe(b.y)
    expect(a.rows).toEqual(b.rows)
  })

  it('a breaking floor holds for a moment, then lets go', () => {
    const d = falling(200)
    d.rows = [{ ...d.rows[0]!, kind: 'gap', y: 30, x: d.x, w: 120, crumble: true }, { ...d.rows[0]! }]
    run(d, 0, 15)
    expect(d.ground).toBe(true)
    run(d, 0, 40)
    expect(broken(d.rows[0]!, d.t)).toBe(true)
    expect(d.y).toBeGreaterThan(40)
  })
})
