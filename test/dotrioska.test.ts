import { describe, expect, it } from 'vitest'
import { DOLLS, MAP, Mine, MINE, TILE } from '../shared/dotrioska'
import { LEFT, RIGHT } from '../shared/dots-chase'
import { BURN } from '../shared/drop'
import { HOP, LEAVE } from '../shared/leaps'

const run = (m: Mine, keys: number, steps: number) => {
  for (let i = 0; i < steps; i++) m.step(keys)
}
/** the shortest way over open tiles; weak walls count as open when `weak` */
function way(m: Mine, to: (c: string, col: number, row: number) => boolean, weak: boolean) {
  const start = [Math.floor(m.x / TILE), Math.floor((m.y - 4) / TILE)] as const
  const from = new Map<string, string>([[String(start), '']])
  const queue: (readonly [number, number])[] = [start]
  for (const [col, row] of queue) {
    if (to(m.tile(col, row), col, row)) {
      const path: number[][] = []
      for (let at = String([col, row]); at; at = from.get(at)!) path.unshift(at.split(',').map(Number))
      return path
    }
    for (const next of [[col + 1, row], [col - 1, row], [col, row + 1], [col, row - 1]] as const) {
      const c = m.tile(...next)
      if (from.has(String(next)) || (m.tile(next[0], next[1] + 1) === '~' && next[1] >= row) || '#=~g'.includes(c) || (c === '%' && !weak) || ('YC'.includes(c) && !m.held.includes(c))) continue
      from.set(String(next), String([col, row]))
      queue.push(next)
    }
  }
  return null
}
/** what can be reached without any key */
const reach = (m: Mine, c: string) => way(m, t => t === c, true) !== null

/** plays the whole mine: both keys, then the shaft */
function robot(gravity: number) {
  const m = new Mine(gravity)
  let path: number[][] = []
  let was = ''
  for (let i = 0; !m.over && m.t < 60 * 400; i++) {
    if (m.lost) {
      m.step(0)
      continue
    }
    const goal = m.held.length === 0 ? 'y' : m.held.length === 1 ? 'c' : 'E'
    const at = [Math.floor(m.x / TILE), Math.floor((m.y - 4) / TILE), goal].join()
    if (at !== was || i % 20 === 0) path = way(m, t => t === goal, true)!
    was = at
    const [col, row] = path[1] ?? path[0]!
    const soon = path.slice(1, 4).find(([c, r]) => m.tile(c!, r!) === '%')
    const x = (col! + 0.5) * TILE
    // clear of the corners: high where there is room above, else in the few pixels that fit
    const [here, floor] = path[0]!
    const roomy = [here!, col!].every(c => '.bsp'.includes(m.tile(c, row! - 1)))
    const y = (row! + 1) * TILE - (roomy ? 14 : 4)
    if (soon && soon[0] === col && row! > m.y / TILE - 0.5) { // a weak floor
      for (let n = 0; n < 60 && !m.ground; n++) m.step(0)
      m.step(LEAVE)
      for (let n = 0; n < MINE.fuse + 5; n++) m.step(n < 60 ? RIGHT : 0)
      continue
    }
    const dx = x - m.x - m.vx * (m.ground ? 0.05 : gravity < 1 ? 0.15 : 0.06)
    const up = !(m.ground && row === floor && m.y <= (row! + 1) * TILE) && m.y + (m.vy > 0 ? m.vy ** 2 / (2 * (MINE.lift + MINE.catch - MINE.gravity * gravity)) : m.vy * 0.06) > y
    m.step((Math.abs(dx) < 2 ? 0 : dx > 0 ? RIGHT : LEFT) | (up ? BURN : 0) | (i % 10 ? 0 : HOP))
  }
  return m
}

describe('the mine', () => {
  it('is sixteen whole rooms', () => {
    expect(MAP.map(l => l.length)).toEqual(Array(40).fill(80))
  })
  it('needs its keys in order', () => {
    const m = new Mine()
    expect([reach(m, 'y'), reach(m, 'c'), reach(m, 'E')]).toEqual([true, false, false])
    m.held.push('Y')
    expect([reach(m, 'c'), reach(m, 'E')]).toEqual([true, false])
    m.held.push('C')
    expect(reach(m, 'E')).toBe(true)
  })
  for (const doll of ['light', 'normal', 'heavy'] as const) {
    it(`can be finished at ${doll} gravity`, () => {
      const m = robot(DOLLS[doll])
      expect(m.over).toBe('shaft')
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
    Object.assign(m, { x: 37.5 * TILE, y: 24 * TILE })
    m.step(0) // at a lamp
    Object.assign(m, { x: 30.5 * TILE, y: 28 * TILE })
    m.step(LEAVE)
    expect(m.sticks).toBe(MINE.sticks - 1)
    run(m, 0, MINE.fuse)
    expect(m.tile(28, 21)).toBe('.')
    expect(m.lives).toBe(MINE.lives - 1)
    run(m, 0, MINE.lost + 1)
    expect(m.x).toBe(37.5 * TILE)
  })
  it('is not the only way: enough shots do it too', () => {
    const m = new Mine()
    Object.assign(m, { x: 30.5 * TILE, y: 28 * TILE, face: -1 })
    for (let i = 0; i < MINE.hits; i++) m.step(HOP)
    expect(m.tile(28, 27)).toBe('.')
  })
})

describe('keys', () => {
  it('a door stays shut without its key, and the key opens the bars far away', () => {
    const m = new Mine()
    const atDoor = { x: 57.5 * TILE, y: 6 * TILE, vx: 0 }
    Object.assign(m, atDoor)
    run(m, RIGHT, 10)
    expect(m.locked).toBe('Y')
    expect(m.tile(40, 13)).toBe('g')
    Object.assign(m, { x: 29.5 * TILE, y: 12 * TILE })
    m.step(0)
    expect(m.held).toEqual(['Y'])
    expect(m.tile(40, 13)).toBe('.')
    Object.assign(m, atDoor)
    run(m, RIGHT, 10)
    expect(m.tile(58, 5)).toBe('.')
  })
})

describe('danger', () => {
  it('lava costs a life, and the last one ends it', () => {
    const m = new Mine()
    for (let i = 0; i < MINE.lives; i++) {
      m.x = 25.5 * TILE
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
