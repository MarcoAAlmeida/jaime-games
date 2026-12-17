import { describe, expect, it, vi } from 'vitest'
import { DOLLS, type Foe, MAP, Mine, MINE, TILE } from '../shared/dotrioska'
import { LEFT, RIGHT } from '../shared/dots-chase'
import { BURN } from '../shared/drop'
import { HOP, LEAVE } from '../shared/leaps'
import { Pilot } from '../shared/pilot'

vi.setConfig({ testTimeout: 30000 }) // the robot plays whole mines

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
function robot(gravity: number, seed = 0) {
  const m = new Mine(gravity, seed)
  if (!seed) m.foes = [] // only the way
  let path: number[][] = []
  let was = ''
  // shots cost fuel: only at something
  const aim = (i: number) => {
    const row = Math.floor((m.y - 4) / TILE)
    const near = m.foes.some(f => Math.abs(f.y - m.y) < 24 && (f.x - m.x) * m.face > 0 && Math.abs(f.x - m.x) < MINE.laser)
    const wall = [1, 2, 3].some(d => m.tile(Math.floor(m.x / TILE) + d * m.face, row) === '%')
    return i % 8 === 0 && (near || wall) ? HOP : 0
  }
  for (let i = 0; !m.over && m.t < 60 * 400; i++) {
    if (m.lost) {
      m.step(0)
      continue
    }
    const goal = m.held.length === 0 ? 'y' : m.held.length === 1 ? 'c' : 'E'
    // whoever comes close: stop, turn to it, get to its height, and shoot
    const foe = m.foes.find(f => Math.abs(f.y - m.y) < (f.awake ? 90 : 24) && Math.abs(f.x - m.x) < (f.awake ? 200 : 130))
    if (foe && m.fuel > 0.1) {
      const there = foe.x > m.x ? 1 : -1
      m.step((m.face === there ? 0 : there > 0 ? RIGHT : LEFT) | (m.y + m.vy * 0.1 > foe.y + 8 ? BURN : 0)
        | (i % 8 === 0 && Math.abs(foe.y - m.y) < 22 ? HOP : 0))
      continue
    }
    // rest on the ground until the tank is full, as anyone would before a climb
    if (m.ground && m.fuel < 0.98) {
      m.step(aim(i))
      continue
    }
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
    const up = !(m.ground && row === floor && m.y <= (row! + 1) * TILE) && m.y + (m.vy > 0 ? m.vy ** 2 / (2 * (MINE.lift + MINE.catch - MINE.gravity * gravity)) : m.vy * 0.06) > y || m.vy > 400
    m.step((Math.abs(dx) < 2 ? 0 : dx > 0 ? RIGHT : LEFT) | (up ? BURN : 0) | aim(i))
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

describe('with its enemies', () => {
  it('lets a clumsy robot fight its way to the yellow key and through its door', () => {
    for (const seed of [1, 2, 3, 4]) {
      const m = robot(1, seed)
      expect(m.held).toContain('Y')
      expect(m.tile(58, 5)).toBe('.')
    }
  })
})

describe('the helicopter', () => {
  it('climbs slower and burns more where you are heavier', () => {
    const [light, heavy] = [DOLLS.light, DOLLS.heavy].map(g => {
      const m = new Mine(g)
      run(m, BURN, 40)
      return m
    }) as [Mine, Mine]
    expect(heavy.y).toBeGreaterThan(light.y + 40)
    expect(heavy.fuel).toBeLessThan(light.fuel)
  })
  it('stops when the tank is empty, and fills up on the ground', () => {
    const m = new Mine()
    run(m, BURN, MINE.tank * 60 + 3)
    expect(m.fuel).toBe(0)
    expect(m.flying).toBe(false)
    m.lamp = null
    run(m, 0, 300)
    expect(m.fuel).toBe(1)
  })
})

describe('falling', () => {
  /** from this many tiles above the floor of the far shaft */
  const drop = (gravity: number, tiles: number) => {
    const m = new Mine(gravity)
    m.tile = (_col: number, row: number) => row > 30 ? '#' : '.'
    m.foes = []
    Object.assign(m, { y: (31 - tiles) * TILE, ground: false })
    run(m, 0, 1)
    while (!m.ground) m.step(0)
    return [m.dazed > 0, m.lost > 0]
  }
  it('is fine from low, dazes from higher, and costs a life from very high', () => {
    expect([2, 5, 10].map(t => drop(DOLLS.normal, t))).toEqual([[false, false], [true, false], [false, true]])
  })
  it('never hurts when you are light, and hurts sooner when heavy', () => {
    expect(drop(DOLLS.light, 25)).toEqual([false, false])
    expect([3, 6].map(t => drop(DOLLS.heavy, t))).toEqual([[true, false], [false, true]])
  })
})

describe('two thumbs', () => {
  const steps = (p: Pilot, n: number) => {
    let all = 0
    for (let i = 0; i < n; i++) all = p.next()
    return all
  }
  it('left: a swipe walks, resting or pushing up flies, sliding down stops that', () => {
    const p = new Pilot()
    p.down(1, 100, 200, 0, 800)
    p.move(1, 115, 202, 20)
    expect(steps(p, 30)).toBe(RIGHT)
    p.move(1, 120, 175, 60)
    expect(steps(p, 1)).toBe(RIGHT | BURN)
    p.move(1, 85, 178, 90)
    expect(steps(p, 1)).toBe(LEFT | BURN)
    p.move(1, 85, 200, 120)
    expect(steps(p, 1)).toBe(LEFT)
    p.up(1)
    expect(steps(p, 30)).toBe(0)
    p.down(1, 100, 200, 0, 800)
    expect(steps(p, 5)).toBe(0)
    expect(steps(p, 10)).toBe(BURN)
  })
  it('right: a tap shoots, a swipe down leaves dynamite, and nothing flies', () => {
    const p = new Pilot()
    p.down(2, 600, 100, 0, 800)
    expect(p.next()).toBe(HOP)
    p.move(2, 600, 125, 50)
    expect(p.next()).toBe(LEAVE)
    expect(steps(p, 60)).toBe(0)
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
    const [bat, other] = m.foes as [Foe, Foe]
    Object.assign(m, { x: bat.x - 100, y: bat.y - 4 })
    m.step(HOP)
    expect(m.foes).not.toContain(bat)
    Object.assign(m, { x: other.x, y: other.y })
    m.step(0)
    expect(m.lost).toBeGreaterThan(0)
  })
  /** one foe, and you in an empty hall */
  const hall = (kind: Foe['kind'], x: number, seed = 1) => {
    const m = new Mine(1, seed)
    m.tile = (col: number, row: number) => row > 8 || row < 0 || col < 0 || col > 60 ? '#' : '.'
    m.foes = m.foes.filter(f => f.kind === kind).slice(0, 1)
    const foe = m.foes[0]!
    foe.home = { x, y: 360 }
    Object.assign(foe, foe.home)
    Object.assign(m, { x: 1000, y: 360 })
    return { m, foe }
  }
  it('a stalker sleeps until you are near, then comes after you; three shots stop it', () => {
    const far = hall('stalker', 1400)
    run(far.m, 0, 60)
    expect(far.foe.x).toBe(1400)
    const { m, foe } = hall('stalker', 1200)
    run(m, 0, 60)
    expect(foe.x).toBeLessThan(1130)
    for (let i = 0; i < MINE.tough; i++) {
      expect(m.foes).toHaveLength(1)
      m.step(HOP)
    }
    expect(m.foes).toHaveLength(0)
  })
  it('a jumper goes elsewhere each time, but stays near its home', () => {
    const ends = [1, 2, 3, 4].map(seed => {
      const { m, foe } = hall('jumper', 1600, seed)
      for (let i = 0; i < 1200; i++) {
        m.step(0)
        expect(Math.hypot(foe.x - 1600, foe.y - 360)).toBeLessThan(MINE.range + 20)
      }
      return Math.round(foe.x)
    })
    expect(new Set(ends).size).toBe(4)
  })
  it('a shot takes fuel, and an empty tank has none', () => {
    const m = new Mine()
    m.step(HOP)
    expect(m.fuel).toBeCloseTo(1 - MINE.shot)
    m.fuel = 0
    m.beam.left = 0
    m.step(HOP)
    expect(m.beam.left).toBe(0)
  })
})
