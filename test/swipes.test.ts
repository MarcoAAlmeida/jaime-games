import { describe, expect, it } from 'vitest'
import { JUMP, LEFT, MAP, move, newBody, RIGHT } from '../shared/dots-chase'
import { Swipes } from '../shared/swipes'

const W = 660
/** moves a finger in a straight line, 8 ms a step */
function drag(s: Swipes, id: number, [x1, y1]: number[], [x2, y2]: number[], t: number, ms: number) {
  for (let d = 0; d <= ms; d += 8) s.move(id, x1! + (x2! - x1!) * d / ms, y1! + (y2! - y1!) * d / ms, t + d)
  s.move(id, x2!, y2!, t + ms)
  return t + ms
}

describe('steering', () => {
  it.each([[20, 40], [300, 300]])('works from anywhere on the left half (%i, %i)', (x, y) => {
    const s = new Swipes()
    s.down(1, x, y, 0, W)
    expect(s.keys(0)).toBe(0)
    drag(s, 1, [x, y], [x + 15, y], 0, 40)
    expect(s.keys(40)).toBe(RIGHT)
    s.up(1, 60)
    expect(s.keys(60)).toBe(0)
  })

  it('turns with the same short swipe after drifting far, even past the middle', () => {
    const s = new Swipes()
    s.down(1, 100, 200, 0, W)
    drag(s, 1, [100, 200], [400, 200], 0, 300)
    expect(s.keys(300)).toBe(RIGHT)
    s.move(1, 388, 200, 310) // a tremble
    expect(s.keys(310)).toBe(RIGHT)
    s.move(1, 383, 200, 320)
    expect(s.keys(320)).toBe(LEFT)
  })

  it('ignores a resting thumb and a second finger', () => {
    const s = new Swipes()
    s.down(1, 100, 200, 0, W)
    for (let i = 0; i < 50; i++) s.move(1, 100 + i % 2 * 8, 200 + i % 3 * 5, i * 10)
    expect(s.keys(500)).toBe(0)
    s.down(2, 50, 100, 510, W)
    s.move(2, 150, 100, 520)
    expect(s.keys(520)).toBe(0)
  })

  it('keep going: runs on after lifting, until a tap', () => {
    const s = new Swipes()
    s.mode = 'keep'
    s.down(1, 100, 200, 0, W)
    s.move(1, 60, 200, 30)
    s.up(1, 50)
    expect(s.keys(5000)).toBe(LEFT)
    s.down(1, 200, 100, 6000, W)
    expect(s.keys(6001)).toBe(LEFT)
    s.up(1, 6080)
    expect(s.keys(6081)).toBe(0)
  })
})

describe('jumping', () => {
  it('starts during the swipe, and keeps the direction', () => {
    const s = new Swipes()
    s.down(1, 100, 200, 0, W)
    s.move(1, 130, 200, 10)
    s.down(2, 500, 250, 20, W)
    drag(s, 2, [500, 250], [500, 225], 20, 40)
    expect(s.keys(60)).toBe(RIGHT | JUMP)
    expect(s.took).toBeLessThanOrEqual(40)
  })

  it('again without lifting, after moving down', () => {
    const s = new Swipes()
    s.down(2, 500, 250, 0, W)
    let t = drag(s, 2, [500, 250], [500, 200], 0, 50)
    expect(s.keys(t)).toBe(JUMP)
    t = drag(s, 2, [500, 200], [500, 240], t + 300, 60)
    expect(s.keys(t)).toBe(0)
    t = drag(s, 2, [500, 240], [500, 210], t, 50)
    expect(s.keys(t)).toBe(JUMP)
  })

  it('not for a slow drift, which counts as missed', () => {
    const s = new Swipes()
    s.down(2, 500, 250, 0, W)
    const t = drag(s, 2, [500, 250], [500, 200], 0, 1500)
    expect(s.keys(t)).toBe(0)
    s.up(2, t)
    expect(s.missed).toBe(1)
  })

  it('a flick clears a shelf; holding goes higher', () => {
    const height = (hold: number) => {
      const s = new Swipes()
      s.down(2, 500, 250, 0, W)
      s.move(2, 500, 225, 10)
      let b = newBody(0)
      let top = b.y
      for (let t = 12; t < 1500; t += 1000 / 60) {
        if (t >= hold) s.up(2, t)
        b = move(b, s.keys(t), 0)
        top = Math.min(top, b.y)
      }
      return MAP.floor - top
    }
    expect(height(20)).toBeGreaterThan(92)
    expect(height(1000)).toBeGreaterThan(height(20) + 20)
  })

  it('release lets everything go', () => {
    const s = new Swipes()
    s.mode = 'keep'
    s.down(1, 100, 200, 0, W)
    s.move(1, 130, 200, 10)
    s.down(2, 500, 250, 10, W)
    s.move(2, 500, 200, 20)
    s.release()
    expect(s.keys(21)).toBe(0)
  })
})
