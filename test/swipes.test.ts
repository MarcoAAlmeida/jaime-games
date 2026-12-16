import { describe, expect, it } from 'vitest'
import { LEFT, MAP, RIGHT, type Solid } from '../shared/dots-chase'
import { BOOST, HOP, leap, LEAVE, type Leaper, newLeaper, PRACTICE } from '../shared/leaps'
import { Swipes } from '../shared/swipes'

const W = 660
/** moves a finger in a straight line, 8 ms a step */
function drag(s: Swipes, id: number, [x1, y1]: number[], [x2, y2]: number[], t: number, ms: number) {
  for (let d = 0; d <= ms; d += 8) s.move(id, x1! + (x2! - x1!) * d / ms, y1! + (y2! - y1!) * d / ms, t + d)
  s.move(id, x2!, y2!, t + ms)
  return t + ms
}

describe('the left thumb', () => {
  it.each([[20, 40], [300, 300]])('steers from anywhere on its half (%i, %i), until it lifts', (x, y) => {
    const s = new Swipes()
    s.down(1, x, y, 0, W)
    expect(s.next()).toBe(0)
    drag(s, 1, [x, y], [x + 15, y], 0, 40)
    expect(s.next()).toBe(RIGHT)
    s.up(1)
    expect(s.next()).toBe(0)
  })

  it('turns with the same short swipe after drifting far, even past the middle', () => {
    const s = new Swipes()
    s.down(1, 100, 200, 0, W)
    drag(s, 1, [100, 200], [400, 200], 0, 300)
    s.move(1, 388, 200, 310) // a tremble
    expect(s.next()).toBe(RIGHT)
    s.move(1, 383, 200, 320)
    expect(s.next()).toBe(LEFT)
  })

  it('may rest and tremble; a second finger is ignored', () => {
    const s = new Swipes()
    s.down(1, 100, 200, 0, W)
    for (let i = 0; i < 50; i++) s.move(1, 100 + i % 2 * 8, 200 + i % 3 * 5, i * 10)
    s.down(2, 50, 100, 510, W)
    s.move(2, 150, 100, 520)
    expect(s.next()).toBe(0)
  })
})

describe('the right thumb', () => {
  it('hops the moment it lands, and a swipe makes that jump high', () => {
    const s = new Swipes()
    s.down(2, 500, 250, 0, W)
    expect([s.next(), s.next()]).toEqual([HOP, 0])
    drag(s, 2, [500, 250], [500, 220], 0, 60)
    expect([s.next(), s.next()]).toEqual([BOOST, 0])
  })

  it('counts two quick taps as two jumps, even within one frame', () => {
    const s = new Swipes()
    for (const t of [0, 5]) {
      s.down(2, 500, 250, t, W)
      s.up(2)
    }
    expect([s.next(), s.next(), s.next()]).toEqual([HOP, HOP, 0])
  })

  it('swipes again without lifting: a new, high jump', () => {
    const s = new Swipes()
    s.down(2, 500, 250, 0, W)
    let t = drag(s, 2, [500, 250], [500, 200], 0, 50)
    t = drag(s, 2, [500, 200], [500, 240], t + 300, 60)
    drag(s, 2, [500, 240], [500, 210], t, 50)
    expect([s.next(), s.next(), s.next(), s.next()]).toEqual([HOP, BOOST, HOP | BOOST, 0])
  })

  it('swipes down once, but not on the way back to another swipe up', () => {
    const s = new Swipes()
    s.down(2, 500, 250, 0, W)
    drag(s, 2, [500, 250], [500, 300], 0, 60)
    expect([s.next(), s.next(), s.next()]).toEqual([HOP, LEAVE, 0])
    s.up(2)
    s.down(2, 500, 250, 1000, W)
    const t = drag(s, 2, [500, 250], [500, 200], 1000, 50)
    drag(s, 2, [500, 200], [500, 260], t, 60)
    expect([s.next(), s.next(), s.next()]).toEqual([HOP, BOOST, 0])
  })

  it('does nothing more for a slow drift, and nothing after release', () => {
    const s = new Swipes()
    s.down(2, 500, 250, 0, W)
    drag(s, 2, [500, 250], [500, 200], 0, 1500)
    expect([s.next(), s.next()]).toEqual([HOP, 0])
    s.down(1, 100, 100, 0, W)
    s.move(1, 150, 100, 10)
    s.release()
    expect(s.next()).toBe(0)
  })
})

describe('jumps', () => {
  /** plays signals at given steps; returns every step */
  function play(b: Leaper, at: Record<number, number>, held: number, solids: Solid[] = [], steps = 150) {
    const all: Leaper[] = []
    for (let i = 0; i < steps; i++) all.push(b = leap(b, (at[i] ?? 0) | held, solids))
    return all
  }
  const height = (all: Leaper[]) => MAP.floor - Math.min(...all.map(b => b.y))

  it('a tap clears a crate, a swipe a shelf, two more than either', () => {
    const tap = height(play(newLeaper(200), { 0: HOP }, 0))
    const swipe = height(play(newLeaper(200), { 0: HOP, 4: BOOST }, 0))
    const late = height(play(newLeaper(200), { 0: HOP, 12: BOOST }, 0))
    expect(Math.abs(swipe - late)).toBeLessThan(8) // a slower swipe is as good
    const both = height(play(newLeaper(200), { 0: HOP, 4: BOOST, 22: HOP, 26: BOOST }, 0))
    expect(tap).toBeGreaterThan(62)
    expect(tap).toBeLessThan(80)
    expect(swipe).toBeGreaterThan(155)
    expect(both).toBeGreaterThan(300)
    expect(both).toBeLessThan(380) // the tall walls need the third
  })

  it('never more than two in the open', () => {
    const at = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i * 6, HOP]))
    const all = play(newLeaper(200), at, 0, [], 28)
    expect(all.filter((b, i) => i && b.vy < all[i - 1]!.vy).length).toBe(1) // one after the first
  })

  const wall: Solid = { x: 400, y: MAP.floor - 380, w: 48, h: 380 }
  it('a third off a wall, away from it, once', () => {
    const all = play(newLeaper(330), { 0: HOP, 4: BOOST, 26: HOP, 30: BOOST, 52: HOP, 80: HOP }, RIGHT, [wall])
    const kick = all.findIndex(b => b.last === 'wall')
    expect(all[kick]!.vx).toBeLessThan(0)
    expect(height(all)).toBeGreaterThan(370) // more than two jumps can reach
    expect(all.filter((b, i) => i && b.last === 'wall' && b.vy < all[i - 1]!.vy).length).toBe(1)
  })

  it('reaches the high ledge of the practice map with all three', () => {
    let reached = false
    for (let second = 14; second < 32 && !reached; second++) {
      for (let third = second + 8; third < second + 26 && !reached; third++) {
        let b = newLeaper(2340)
        for (let i = 0; i < 160; i++) {
          const key = i === 0 || i === second ? HOP | BOOST : i === third ? HOP : 0
          b = leap(b, key | (i < third ? RIGHT : LEFT), PRACTICE)
          if (b.ground && b.y === MAP.floor - 430) reached = true
        }
      }
    }
    expect(reached).toBe(true)
  })

  it('burns for high and mid-air jumps, not for a hop', () => {
    expect(play(newLeaper(200), { 0: HOP }, 0).some(b => b.rocket)).toBe(false)
    expect(play(newLeaper(200), { 0: HOP, 4: BOOST }, 0)[4]!.rocket).toBe(16)
    expect(play(newLeaper(200), { 0: HOP, 10: HOP }, 0)[10]!.rocket).toBe(16)
  })

  it('never gets stuck or lost on the practice map', () => {
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    let b = newLeaper(200)
    let dir = RIGHT
    const visited = new Set<number>()
    for (let i = 0; i < 36000; i++) {
      if (i % 30 === 0) dir = random() < 0.8 ? RIGHT : LEFT
      b = leap(b, dir | (random() < 0.06 ? HOP | (random() < 0.7 ? BOOST : 0) : 0), PRACTICE)
      visited.add(Math.floor(b.x / 240))
      expect(PRACTICE.some(s => !s.thin && b.x + 21 > s.x && b.x - 21 < s.x + s.w && b.y > s.y + 1 && b.y - 43 < s.y + s.h)).toBe(false)
    }
    expect(visited.size).toBe(16)
  })
})
