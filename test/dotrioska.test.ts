import { describe, expect, it } from 'vitest'
import { DOLLS, type Doll, MAP, Mine, MINE, TILE } from '../shared/dotrioska'
import { LEFT, RIGHT } from '../shared/dots-chase'
import { BURN } from '../shared/drop'
import { HOP, LEAVE } from '../shared/leaps'

const run = (m: Mine, keys: number, steps: number) => {
  for (let i = 0; i < steps; i++) m.step(keys)
}
/** col, row: the tile to be in; then maybe leave dynamite there */
type Stop = [col: number, row: number, act?: 'tnt']
const ROUTE: Stop[] = [
  [8, 3], [12, 3], [17, 4], [21, 5],
  [25, 5], [30, 5], [36, 4], [41, 5],
  [46, 5, 'tnt'], [42, 5], [54, 5, 'tnt'], [51, 5], [54, 7], [61, 8],
  [66, 7], [67, 3], [72, 3], [77, 2], [81, 3],
  [87, 5], [91, 8, 'tnt'], [88, 8], [97, 8]
]
/** goes from stop to stop, shooting all the time */
function robot(doll: Doll) {
  const m = new Mine(DOLLS[doll])
  for (const [col, row, act] of ROUTE) {
    const x = (col + 0.5) * TILE
    const y = (row + 1) * TILE - 10
    for (let i = 0; i < 900 && !m.over && (Math.abs(m.x - x) > 12 || Math.abs(m.y - y) > 24); i++) {
      const up = m.y + m.vy * 0.12 > y + 4
      m.step((Math.abs(m.x - x) < 8 ? 0 : m.x < x ? RIGHT : LEFT) | (up ? BURN : 0) | (i % 12 ? 0 : HOP))
    }
    if (act) {
      for (let i = 0; i < 60 && !m.ground; i++) m.step(0)
      m.step(LEAVE)
      continue
    }
    while (m.bombs.length && !m.over) m.step(0)
  }
  return m
}

describe('the mine', () => {
  it('is five whole screens', () => {
    expect(MAP.map(l => l.length)).toEqual(Array(10).fill(100))
  })
  for (const doll of ['light', 'normal', 'heavy'] as const) {
    it(`can be finished at ${doll} gravity`, () => {
      const m = robot(doll)
      expect([m.over, Math.round(m.x / TILE), m.lives]).toEqual(['saved', expect.any(Number), MINE.lives])
      expect(m.power).toBeGreaterThan(30)
    })
  }
})

describe('the pack', () => {
  it('lifts you while held; a tap only shoots', () => {
    const m = new Mine()
    const y = m.y
    m.step(BURN | HOP)
    run(m, BURN, 3)
    expect(m.y).toBe(y)
    expect(m.beam.left).toBeGreaterThan(0)
    run(m, BURN, 40)
    expect(m.y).toBeLessThan(y - 60)
  })
  it('climbs slower and costs more where you are heavier', () => {
    const [light, heavy] = [DOLLS.light, DOLLS.heavy].map(g => {
      const m = new Mine(g)
      run(m, BURN, 40)
      return m
    }) as [Mine, Mine]
    expect(heavy.y).toBeGreaterThan(light.y + 40)
    expect(heavy.power).toBeLessThan(light.power)
  })
})

describe('dynamite', () => {
  it('opens a weak wall, and costs a life when you stay', () => {
    const m = new Mine()
    m.x = 47.5 * TILE
    m.y = 6 * TILE
    run(m, 0, 4) // past the lamps
    m.step(LEAVE)
    expect(m.sticks).toBe(MINE.sticks - 1)
    run(m, 0, MINE.fuse)
    expect(m.tile(48, 2)).toBe('.')
    expect(m.lives).toBe(MINE.lives - 1)
    run(m, 0, MINE.lost + 1)
    expect(m.x).toBe(41.5 * TILE) // at the last lamp
  })
  it('is not the only way: enough shots do it too', () => {
    const m = new Mine()
    m.x = 46 * TILE
    m.y = 6 * TILE
    for (let i = 0; i < MINE.hits; i++) m.step(HOP)
    expect(m.tile(48, 5)).toBe('.')
  })
})

describe('danger', () => {
  it('lava costs a life, and the last one ends it', () => {
    const m = new Mine()
    for (let i = 0; i < MINE.lives; i++) {
      m.x = 26 * TILE
      m.y = 7 * TILE
      run(m, 0, 80)
    }
    expect(m.over).toBe('lives')
  })
  it('a bat can be shot, and hurts when touched', () => {
    const m = new Mine()
    m.step(0) // bats are on their way
    const bat = m.bats[0]!
    Object.assign(m, { x: bat.x - 100, y: bat.y - 4 })
    m.step(HOP)
    expect(m.bats).not.toContain(bat)
    const other = m.bats[0]!
    Object.assign(m, { x: other.x, y: other.y })
    m.step(0)
    expect(m.lost).toBeGreaterThan(0)
  })
  it('power runs out', () => {
    const m = new Mine()
    run(m, 0, (MINE.power + 1) * 60)
    expect(m.over).toBe('power')
  })
})
