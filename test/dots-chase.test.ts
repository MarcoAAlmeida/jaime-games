import { describe, expect, it } from 'vitest'
import { along, Allowance, type Body, checkInput, endRound, JUMP, LEFT, MAP, move, newBody, newGame, nextRound, Recorder, RIGHT, SOLIDS, SPECS, touching, way } from '../shared/dots-chase'
import { Playback, Predicted } from '../shared/dots-chase-net'

const run = (b: Body, keys: number, steps: number, role: 0 | 1 = 1) => {
  for (let i = 0; i < steps; i++) b = move(b, keys, role)
  return b
}
const at = (x: number, y = MAP.floor): Body => ({ ...newBody(1), x, y })
/** repeatable random numbers */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

describe('moving', () => {
  it('runs up to its speed and stops', () => {
    const b = run(at(100), RIGHT, 30)
    expect(b.vx).toBe(SPECS[1].speed)
    expect(run(b, 0, 30).vx).toBe(0)
    expect(run(at(100), LEFT | RIGHT, 30).x).toBe(100)
  })

  it('jumps once per press, higher when held', () => {
    const top = (held: number) => {
      let b = at(100)
      let y = b.y
      for (let i = 0; i < 80; i++) {
        b = move(b, i < held ? JUMP : 0, 1)
        y = Math.min(y, b.y)
      }
      expect(b.ground).toBe(true)
      return MAP.floor - y
    }
    expect(top(80)).toBeGreaterThan(100) // clears one shelf level
    expect(top(80)).toBeLessThan(180) // but not two
    expect(top(2)).toBeLessThan(top(80) * 0.6)
  })

  it('lands on a shelf from below and from above', () => {
    const shelf = SOLIDS.find(s => s.thin)!
    const b = run(at(shelf.x + 80), JUMP, 60)
    expect(b).toMatchObject({ y: shelf.y, ground: true })
  })

  it('lets the circle under a tunnel and stops the square', () => {
    const tunnel = SOLIDS.find(s => !s.thin && s.w > 100)!
    const from = { ...at(tunnel.x - 60) }
    expect(run(from, RIGHT, 80, 1).x).toBeGreaterThan(tunnel.x + tunnel.w)
    expect(run(from, RIGHT, 80, 0).x).toBe(tunnel.x - SPECS[0].w / 2)
  })

  it('wraps at both ends, with no block on the seam', () => {
    const right = run(at(MAP.width - 5), RIGHT, 30)
    expect(right.x).toBeLessThan(200)
    expect(run(at(5), LEFT, 30).x).toBeGreaterThan(MAP.width - 200)
    expect(way(MAP.width - 10, 10)).toBe(20)
    expect(way(10, MAP.width - 10)).toBe(-20)
    for (const s of SOLIDS) expect(s.x >= 100 && s.x + s.w <= MAP.width - 100).toBe(true)
  })

  it.each([0, 1] as const)('never gets stuck or lost (role %i)', (role) => {
    const random = dice(7)
    let b = newBody(role)
    let keys = 0
    let far = 0
    const visited = new Set<number>()
    for (let i = 0; i < 60 * 600; i++) {
      if (i % 20 === 0) keys = (random() < 0.75 ? RIGHT : LEFT) | (random() < 0.6 ? JUMP : 0)
      const n = move(b, keys, role)
      far = Math.max(far, Math.abs(way(b.x, n.x)))
      b = n
      visited.add(Math.floor(b.x / 240))
      expect(b.y).toBeLessThanOrEqual(MAP.floor)
      const { w, h } = SPECS[role]
      const inside = SOLIDS.some(s => !s.thin && b.x + w / 2 > s.x + 0.6 && b.x - w / 2 < s.x + s.w - 0.6 && b.y > s.y + 0.6 && b.y - h < s.y + s.h - 0.6)
      expect(inside).toBe(false)
    }
    expect(visited.size).toBe(16) // the whole map
    expect(far).toBeLessThan(30) // no jumps in place
  })
})

describe('what the room accepts', () => {
  it('refuses malformed input', () => {
    const ok = { type: 'input', run: 1, n: 3, keys: [0, 7, 1] }
    expect(checkInput(ok)).toEqual(ok)
    for (const bad of [{ keys: [] }, { keys: [8] }, { keys: [1.5] }, { keys: ['1'] }, { keys: 'x' }, { keys: Array(61).fill(1) }, { n: '3' }, { n: NaN }, { n: undefined }, { run: undefined }, { run: 1.5 }]) {
      expect(checkInput({ ...ok, ...bad })).toBeNull()
    }
  })

  it('gives 60 steps a second, whatever is asked', () => {
    const a = new Allowance(0)
    let given = 0
    for (let ms = 0; ms <= 10_000; ms += 10) given += a.take(30, ms)
    expect(given).toBeLessThanOrEqual(60 * 11)
    expect(given).toBeGreaterThan(60 * 10)
  })
})

/** A game over a simulated network: each way takes `delay` ms plus up to `jitter`, in order. */
function play(delay: number, jitter: number, seconds = 20) {
  const random = dice(42)
  let room = newBody(1)
  const allowance = new Allowance(0)
  const me = new Predicted(newBody(1), (b, keys) => move(b, keys, 1))
  const other = new Playback(newBody(1))
  const up: { t: number, n: number, keys: number[] }[] = []
  const down: { t: number, n: number, body: Body }[] = []
  let upFree = 0
  let downFree = 0
  let keys = 0
  let batch: number[] = []
  let corrected = 0
  const drawn: number[] = []
  let response = -1
  for (let i = 0; i < seconds * 60; i++) {
    const t = i * 1000 / 60
    if (i % 25 === 0) keys = Math.floor(random() * 8)
    if (i === 0) keys = RIGHT
    me.step(keys)
    if (response < 0 && me.at(1).x !== newBody(1).x) response = i
    batch.push(keys)
    if (batch.length === 3) {
      upFree = Math.max(upFree, t + delay + random() * jitter)
      up.push({ t: upFree, n: me.n, keys: batch })
      batch = []
    }
    while (up[0] && up[0].t <= t) {
      const m = up.shift()!
      for (const k of m.keys.slice(0, allowance.take(m.keys.length, m.t))) room = move(room, k, 1)
      downFree = Math.max(downFree, t + delay + random() * jitter)
      down.push({ t: downFree, n: m.n, body: room })
    }
    while (down[0] && down[0].t <= t) {
      const m = down.shift()!
      corrected += me.confirm(m.n, m.body)
      other.push(m.n, m.body)
    }
    drawn.push(other.frame(1 / 60).x)
  }
  const jumps = drawn.slice(120).map((x, i) => i ? Math.abs(way(drawn[120 + i - 1]!, x)) : 0)
  return { corrected, response, gaps: other.gaps, jump: Math.max(...jumps), behind: other.behind }
}

describe('touching', () => {
  const floor = MAP.floor
  it.each([
    ['side by side', 100, floor, 136, floor, true],
    ['just apart', 100, floor, 138, floor, false],
    ['the circle on top', 100, floor, 100, floor - 44, true],
    ['above', 100, floor, 100, floor - 46, false],
    // a box would say yes here: the circle's corner is empty
    ['corner to corner', 100, floor, 135, floor - 42, false],
    ['across the ends', MAP.width - 10, floor, 20, floor, true]
  ])('%s', (_, x1, y1, x2, y2, yes) => {
    expect(touching({ x: x1, y: y1 }, { x: x2, y: y2 })).toBe(yes)
  })
})

describe('rounds', () => {
  const bodies = newGame().bodies
  it('gives the point to the chaser on a touch, to the runner on time', () => {
    expect(endRound(newGame(), 'touch', bodies, 9000)).toMatchObject({ result: { winner: 0, how: 'touch' }, score: [1, 0], left: 9000 })
    expect(endRound(newGame(), 'time', bodies, 0)).toMatchObject({ result: { winner: 1, how: 'time' }, score: [0, 1] })
  })
  it('swaps roles and keeps the score, only when the round is over', () => {
    const g = newGame()
    expect(nextRound(g)).toBe(g)
    const second = nextRound(endRound(g, 'touch', bodies, 1))
    expect(second).toMatchObject({ round: 2, chaser: 1, score: [1, 0], result: null, left: 45_000 })
    expect(endRound(second, 'touch', bodies, 1).score).toEqual([1, 1])
  })
})

describe('the photo finish', () => {
  it('keeps the last moments, in order, ending exactly at the touch', () => {
    const r = new Recorder()
    for (let t = 0; t < 5000; t += 50) {
      for (let i = 0; i < 3; i++) r.add(0, t, (2 - i) * 16.7, { x: t / 10 + i, y: 380 })
      if (t < 4800) r.add(1, t + 10, 0, { x: 900, y: 300 })
    }
    const [a, b] = r.finish(4960)
    for (const trail of [a, b]) {
      expect(trail.at(-1)![0]).toBe(0)
      expect(trail.length).toBeLessThan(130)
      trail.forEach((p, i) => expect(i === 0 || p[0] >= trail[i - 1]![0]).toBe(true))
    }
    expect(a[0]![0]).toBeLessThanOrEqual(-1500)
    expect(along(a, 0).x).toBe(497)
    expect(along(b, -700).x).toBe(900)
  })
  it('crosses the ends the short way', () => {
    expect(along([[-100, MAP.width - 10, 0], [0, 10, 0]], -50).x).toBe(0)
    expect(along([[0, 5, 6]], -1500)).toEqual({ x: 5, y: 6 })
  })
})

describe('over a network', () => {
  it.each([[0, 0], [50, 20], [100, 40], [200, 100]])('%i ms and up to %i more: moves at once, no corrections, smooth', (delay, jitter) => {
    const r = play(delay, jitter)
    expect(r.response).toBe(0) // in the very first step
    expect(r.corrected).toBe(0)
    expect(r.jump).toBeLessThan(8) // full speed is 3.9 px a step
    expect(r.behind).toBeLessThan(250)
  })

  it('puts you right, gently, when the room disagrees', () => {
    const me = new Predicted(at(500), (b, keys) => move(b, keys, 1))
    for (let i = 0; i < 10; i++) me.step(0)
    const before = me.at(1).x
    expect(me.confirm(5, at(540))).toBe(40)
    expect(me.at(1).x).toBeCloseTo(before) // nothing jumps
    for (let i = 0; i < 60; i++) me.step(0)
    expect(me.at(1).x).toBeCloseTo(540, 0)
  })

  it('follows the other across the seam and after they reconnect', () => {
    const other = new Playback({ x: 0, y: 0 })
    let last: { x: number } | undefined
    for (let n = 3; n < 120; n += 3) {
      other.push(n, at((MAP.width - 100 + n * 4) % MAP.width))
      for (let f = 0; f < 3; f++) {
        const now = other.frame(1 / 60)
        if (last) expect(Math.abs(way(last.x, now.x))).toBeLessThan(8)
        last = now
      }
    }
    other.push(3, at(1000)) // counts from the start again
    expect(other.frame(1 / 60).x).toBe(1000)
  })
})
