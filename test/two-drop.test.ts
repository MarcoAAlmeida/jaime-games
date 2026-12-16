import { describe, expect, it } from 'vitest'
import { LEFT, RIGHT } from '../shared/dots-chase'
import { BURN, DROP, SIZE, WIDTH } from '../shared/drop'
import { BOOST, LEAVE } from '../shared/leaps'
import { bounce, bumping, cellAt, endTwoRound, explode, FINISH, lavaAt, LONGEST, matchOver, newRacer, newTwoGame, nextTwoRound, RACE, race, type Racer, refuel, type Shaft, shaftFrom, take, without } from '../shared/two-drop'

const empty: Shaft = { rows: [], cells: [], spikes: [] }
const floor: Shaft = { ...empty, rows: [{ y: 100, solid: [[0, WIDTH]] }] }
const air = (over: Partial<Racer> = {}): Racer => ({ ...newRacer(0), x: 200, ground: false, ...over })
const run = (b: Racer, keys: number, shaft: Shaft, steps: number) => {
  for (let i = 0; i < steps; i++) b = race(b, keys, shaft)
  return b
}

describe('one racer', () => {
  it('is stunned by a fast landing, then goes on from there, protected', () => {
    let b = run(air({ vy: 460 }), 0, floor, 15)
    expect(b.stun).toBeGreaterThan(0)
    const { x, fuel } = b
    b = run(b, RIGHT | BOOST, floor, 60)
    expect([b.x, b.y, b.fuel]).toEqual([x, 100, fuel])
    b = run(b, RIGHT, floor, 40)
    expect([b.stun, b.protected > 0, b.x > x]).toEqual([0, true, true])
  })

  it('tumbles off spikes without steering or rocket; a plain wall does nothing', () => {
    const spiky: Shaft = { ...empty, spikes: [{ side: -1, from: 0, to: 400 }] }
    let b = run(air({ x: 30, y: 100 }), LEFT, spiky, 10)
    expect(b.tumble).toBeGreaterThan(0)
    expect(b.vx).toBeGreaterThan(0)
    b = run(b, LEFT | BURN | BOOST, spiky, 20)
    expect([b.fuel, b.vx > 0]).toEqual([1, true])
    expect(run(air({ x: 30, y: 100 }), LEFT, empty, 10).tumble).toBe(0)
  })

  it('can\'t be caught by spikes again at once', () => {
    const b = run(air({ x: 30, protected: 60 }), LEFT, { ...empty, spikes: [{ side: -1, from: -100, to: 4000 }] }, 30)
    expect(b.tumble).toBe(0)
  })
})

describe('a bounce', () => {
  it('from the side throws both apart, whoever is asked first', () => {
    const [a, b] = [air({ x: 200, vx: 300 }), air({ x: 235, vx: 0 })]
    const [a2, b2] = bounce(a, b)
    expect(a2.vx).toBeLessThan(0)
    expect(b2.vx).toBeGreaterThan(-a2.vx) // the faster one passes more on
    expect(bounce(b, a)).toEqual([b2, a2])
    expect(bumping(a, b)).toBe(true)
    expect(bumping(a2, b2)).toBe(false)
  })

  it('on the head: up for one, down for the other, too fast to land', () => {
    const [upper, lower] = bounce(air({ y: 100, vy: 450 }), air({ y: 135, vy: 300 }))
    expect(upper.vy).toBeLessThan(-300)
    expect(lower.vy).toBeGreaterThan(DROP.safe)
  })

  it('a kick from below lifts the upper one', () => {
    const [upper] = bounce(air({ y: 100, vy: 300 }), air({ y: 135, vy: -400 }))
    expect(upper.vy).toBe(-RACE.lift)
  })

  it('slides a stunned one off a ledge', () => {
    const ledge: Shaft = { ...empty, rows: [{ y: 100, solid: [[100, 260]] }] }
    const stunned = { ...air({ x: 230, y: 100, ground: true }), stun: 80 }
    const [, pushed] = bounce(air({ x: 200, y: 100, vx: 320 }), stunned)
    expect(run(pushed, 0, ledge, 60).y).toBeGreaterThan(120)
  })
})

describe('TNT', () => {
  const at = (y: number, over: Partial<Racer> = {}) => air({ y, ground: y === 100, ...over })

  it('is left on a ledge, also when asked just before landing, and kept in the air', () => {
    expect(race(at(100, { tnt: true }), LEAVE, floor).tnt).toBe(false)
    expect(run(race(at(80, { tnt: true, vy: 150 }), LEAVE, floor), 0, floor, 10).tnt).toBe(false)
    expect(run(race(at(0, { tnt: true }), LEAVE, floor), BURN, floor, 60).tnt).toBe(true)
    expect(race(at(100, { tnt: true, stun: 50 }), LEAVE, floor).tnt).toBe(true)
  })

  it('only one at a time, but fuel still', () => {
    const cells = [{ x: 200, y: 80, taken: false, tnt: true }, { x: 200, y: 80, taken: false, tnt: false }]
    expect(cellAt(at(100), cells, [])).toBe(0)
    expect(cellAt(at(100, { tnt: true }), cells, [])).toBe(1)
    expect(take(at(100), cells[0]!).tnt).toBe(true)
  })

  const bomb = { row: 0, x: 200, at: 1500 }
  it('throws both away from it and empties their tanks; far away nothing happens', () => {
    expect(explode([at(100), at(100)], [bomb], floor, 1499)).toBeNull()
    const blast = explode([at(100, { x: 170 }), at(190, { x: 230 })], [bomb], floor, 1500)!
    const [a, b] = blast.bodies
    expect([a.vx < 0, a.vy < 0, a.fuel, b.vx > 0, b.vy > 0, b.fuel]).toEqual([true, true, 0, true, true, 0])
    expect([blast.hit, blast.rows, blast.bombs]).toEqual([[true, true], [0], []])
    const far = at(-300)
    expect(explode([far, far], [bomb], floor, 1500)!.bodies).toEqual([far, far])
  })

  it('takes the ledge away, and other TNT on it goes too', () => {
    const blast = explode([at(-900), at(-900)], [bomb, { ...bomb, at: 2500 }, { ...bomb, row: 1, at: 9000 }], floor, 1500)!
    expect(blast.bombs).toEqual([{ ...bomb, row: 1, at: 9000 }])
    expect(run(at(100), 0, without(floor, blast.rows), 30).y).toBeGreaterThan(150)
  })
})

describe('the shaft', () => {
  const shafts = Array.from({ length: 200 }, (_, seed) => shaftFrom(seed))

  it('is the same for the same seed, and ends before the line', () => {
    expect(shaftFrom(7)).toEqual(shaftFrom(7))
    for (const s of shafts) expect(s.rows.at(-1)!.y).toBeLessThan(FINISH - 300)
  })

  it('has room for a shape in every row, and spikes between the floors, never by an opening', () => {
    for (const { rows, spikes } of shafts) {
      for (const r of rows) {
        const edges = [0, ...r.solid.flat(), WIDTH]
        expect(Math.max(...edges.flatMap((e, i) => i % 2 ? [e - edges[i - 1]!] : []))).toBeGreaterThan(SIZE * 2)
      }
      for (const s of spikes) {
        const i = rows.findIndex(r => r.y > s.from)
        expect(rows[i - 1]!.y).toBeLessThan(s.from - 100)
        if (!rows[i]) continue
        expect(rows[i]!.y).toBeGreaterThan(s.to + 80)
        const x = s.side < 0 ? 10 : WIDTH - 10
        expect(rows[i]!.solid.some(([a, b]) => a < x && b > x)).toBe(true)
      }
    }
    expect(shafts.reduce((n, s) => n + s.spikes.length, 0) / shafts.length).toBeGreaterThan(6)
  })
})

/** Heads for the way through and brakes when it would land too fast; `late` steps behind. */
function robot(shaft: Shaft, late: number, aim: number) {
  const waiting: number[] = Array(late).fill(0)
  return (b: Racer) => {
    const row = shaft.rows.find(r => r.y > b.y + 0.5 || (b.ground && r.y === b.y))
    let keys = 0
    if (row) {
      const edges = [0, ...row.solid.flat(), WIDTH]
      const ways: number[] = []
      for (let i = 0; i < edges.length; i += 2) if (edges[i + 1]! - edges[i]! > SIZE + 10) ways.push((edges[i]! + edges[i + 1]!) / 2 + aim)
      const to = ways.sort((p, q) => Math.abs(p - b.x) - Math.abs(q - b.x))[0]!
      const x = b.x + b.vx * late / 60
      keys = Math.abs(to - x) < 10 ? 0 : to > x ? RIGHT : LEFT
      const blocked = row.solid.some(([p, q]) => x + SIZE / 2 > p && x - SIZE / 2 < q)
      const stop = Math.max(0, b.vy ** 2 - 320 ** 2) / (2 * DROP.brake) + b.vy * late / 60
      if (blocked && b.vy > 320 && row.y - b.y < stop + 60) keys |= BURN
    }
    waiting.push(keys)
    return waiting.shift()!
  }
}

describe('two robots racing', () => {
  const races = Array.from({ length: 80 }, (_, seed) => {
    const shaft = shaftFrom(seed)
    const play = [robot(shaft, 8, -14), robot(shaft, 11, 14)] as const
    let bodies: [Racer, Racer] = [newRacer(0), newRacer(1)]
    let taken: number[] = []
    let [t, bumps, stuns, tumbles, near] = [0, 0, 0, 0, 0]
    let how = ''
    while (!how) {
      t++
      for (const seat of [0, 1] as const) {
        const before = bodies[seat]
        let body = race(before, play[seat](before), shaft)
        if (body.stun > before.stun) stuns++
        if (body.tumble > before.tumble) tumbles++
        const cell = cellAt(body, shaft.cells, taken)
        if (cell !== -1) {
          taken = [...taken, cell]
          body = take(body, shaft.cells[cell]!)
        }
        let their = bodies[seat ? 0 : 1]
        if (bumping(body, their)) {
          [body, their] = bounce(body, their)
          bumps++
        }
        bodies = seat ? [their, body] : [body, their]
        if (body.y >= FINISH) how = 'line'
        if (lavaAt(t / 60 * 1000) > body.y - SIZE) how ||= 'lava'
      }
      if (Math.abs(bodies[0].y - bodies[1].y) < 450) near++
    }
    return { how, seconds: t / 60, bumps, stuns, tumbles, near: near / t }
  })
  const mean = (of: 'seconds' | 'bumps' | 'stuns' | 'tumbles' | 'near') => races.reduce((s, r) => s + r[of], 0) / races.length

  it('finish in a sensible time, meeting and bumping on the way', () => {
    const seen = { seconds: mean('seconds'), bumps: mean('bumps'), stuns: mean('stuns'), tumbles: mean('tumbles'), near: mean('near'), lava: races.filter(r => r.how === 'lava').length }
    expect(seen.seconds, JSON.stringify(seen)).toBeGreaterThan(22)
    expect(seen.seconds, JSON.stringify(seen)).toBeLessThan(55)
    expect(seen.bumps, JSON.stringify(seen)).toBeGreaterThan(1)
  })
})

it('counts rounds, up to three, then starts a new match', () => {
  expect(lavaAt(LONGEST)).toBeGreaterThan(FINISH)
  let g = newTwoGame(1)
  expect(nextTwoRound(g, 2)).toBe(g)
  for (const n of [1, 2, 3]) {
    g = endTwoRound(g, 1, 'line', { ...g, elapsed: 30000 })
    expect([g.score[1], matchOver(g)]).toEqual([n, n === 3])
    g = nextTwoRound(g, n + 1)
  }
  expect(g.score).toEqual([0, 0])
  expect(refuel(air({ fuel: 0.8 })).fuel).toBe(1)
})
