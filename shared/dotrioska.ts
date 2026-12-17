// Dotrioska, the mine: walk, hover, shoot and blow up walls on the way to a lost dot.
// One mine for now. `gravity` is the one number that changes from doll to doll.
// y grows downwards; a body's y is its bottom, its x the middle. One call of `step` is 1/60 s.
import { LEFT, RIGHT, STEP } from './dots-chase'
import { BURN, clamp } from './drop'
import { HOP, LEAVE } from './leaps'

export const TILE = 40
export const SIZE = 32
export const SEEN = { width: 800, height: 400 }

export const MINE = {
  speed: 210,
  accel: 1800,
  gravity: 900, // times the doll's own
  lift: 1650, // the pack, against it
  // no faster up than the first, nor down than the second; each changes with the doll's gravity
  rise: 330,
  riseLess: 110,
  fall: 90,
  fallMore: 400,
  drift: 0.35, // steering in the air at no gravity; all of it from normal gravity on
  spin: 5, // steps of holding before the pack lifts you off the ground: a tap only shoots
  power: 100, // one a second...
  flying: 1.1, // ...and this many more while flying, times the gravity
  sticks: 3, // dynamite; a lamp fills it up again
  fuse: 90, // steps
  breaks: 90, // how near the blast must be to a weak wall
  deadly: 100, // and to you
  soon: 12, // steps a swipe down waits for a landing
  laser: 170, // how far
  beam: 7, // steps it shows
  hits: 12, // shots that bring down a weak wall, for whoever is out of dynamite
  lives: 4,
  lost: 50, // steps before you are back at the lamp
  bob: 50 // how far a bat flies up and down
}
export const DOLLS = { light: 0.3, normal: 1, heavy: 1.6 }
export type Doll = keyof typeof DOLLS

// # rock, % weak wall, ~ lava, b bat, s lamp, @ start, D the lost dot. Five screens side by side.
const SCREENS = [[
  '####################',
  '#...................',
  '#...................',
  '#...................',
  '#.........##........',
  '#.........##........',
  '#.........##......##',
  '#.@.......##......##',
  '####################',
  '####################'
], [
  '####################',
  '####################',
  '.........##.........',
  '.........##.........',
  '..............b.....',
  '.s..................',
  '####.............###',
  '####~~~~~###~~~~~###',
  '####################',
  '####################'
], [
  '####################',
  '####################',
  '........%%........##',
  '........%%........##',
  '........%%........##',
  '.s......%%........##',
  '#############%%%####',
  '############........',
  '############........',
  '####################'
], [
  '####################',
  '#####...............',
  '#####...............',
  '#####......b........',
  '#####...........####',
  '#####....##...b.####',
  '#####....##.....####',
  '.........##.....####',
  '.s.......##.....####',
  '#######~~##~~~~~####'
], [
  '####################',
  '.............%%....#',
  '.............%%....#',
  '.s...........%%....#',
  '#####........%%....#',
  '#####....b...%%....#',
  '#####........%%....#',
  '#####........%%....#',
  '#####..#.....%%..D.#',
  '#####~~#############'
]]
export const MAP = SCREENS[0]!.map((_, row) => SCREENS.map(s => s[row]).join(''))
export const LENGTH = MAP[0]!.length * TILE

export interface Place { x: number, y: number }
export interface Bat { x: number, y: number, home: number }
export type Event = 'zap' | 'hit' | 'leave' | 'blast' | 'lamp' | 'lost' | 'saved' | 'over'

/** every place with this mark: the middle of its tile, at the bottom */
const marks = (c: string): Place[] => MAP.flatMap((line, row) =>
  [...line].flatMap((m, col) => m === c ? [{ x: (col + 0.5) * TILE, y: (row + 1) * TILE }] : []))
const approach = (v: number, to: number, d: number) => v < to ? Math.min(v + d, to) : Math.max(v - d, to)

export class Mine {
  t = 0
  x: number
  y: number
  vx = 0
  vy = 0
  face: -1 | 1 = 1
  ground = true
  flying = false
  power = MINE.power
  sticks = MINE.sticks
  lives = MINE.lives
  /** steps until you are back at the lamp */
  lost = 0
  over: '' | 'saved' | 'power' | 'lives' = ''
  bombs: (Place & { at: number })[] = []
  /** blasts of this step */
  blasts: Place[] = []
  bats: Bat[] = marks('b').map(b => ({ x: b.x, y: b.y, home: b.y }))
  lamps = marks('s').sort((a, b) => a.x - b.x)
  /** lamps reached, the last one is where you come back */
  lit = 0
  dot = marks('D')[0]!
  /** the last shot: where it started and ended, and steps it still shows */
  beam = { x: 0, y: 0, to: 0, left: 0 }
  events: Event[] = []
  tiles = MAP.map(line => [...line])
  private held = 0
  private leaving = 0
  private used = false // this hold was a swipe down: it doesn't fly
  private hits = new Map<string, number>()

  constructor(public gravity = 1) {
    ({ x: this.x, y: this.y } = marks('@')[0]!)
  }

  tile(col: number, row: number) {
    return this.tiles[row]?.[col] ?? '#'
  }

  private solid(x: number, y: number) {
    return '#%'.includes(this.tile(Math.floor(x / TILE), Math.floor(y / TILE)))
  }

  /** would the square, standing here, be inside a wall? */
  private stuck(x: number, y: number) {
    const a = SIZE / 2 - 0.01
    return [x - a, x + a].some(px => [y - SIZE + 0.01, y - 0.01].some(py => this.solid(px, py)))
  }

  step(keys: number) {
    this.events = []
    this.blasts = []
    if (this.over) return
    this.t++
    if (this.beam.left) this.beam.left--
    for (const b of this.bats) b.y = b.home + MINE.bob * Math.sin(this.t / 35 + b.x)
    this.burst()
    if (this.lost) {
      if (--this.lost === 0) this.back()
      return
    }
    this.move(keys)
    if (keys & HOP) this.shoot()
    this.leave(keys)
    this.look()
    this.power = Math.max(0, this.power - STEP * (1 + (this.flying ? MINE.flying * this.gravity : 0)))
    if (!this.power && !this.over) this.end('power')
  }

  private move(keys: number) {
    const dir = (keys & RIGHT ? 1 : 0) - (keys & LEFT ? 1 : 0)
    if (dir) this.face = dir as -1 | 1
    this.vx = approach(this.vx, dir * MINE.speed, MINE.accel * (this.ground ? 1 : Math.min(1, MINE.drift + (1 - MINE.drift) * this.gravity ** 2)) * STEP)

    if (keys & LEAVE) this.used = true
    if (keys & BURN) this.held++
    else {
      this.held = 0
      this.used = false
    }
    this.flying = !this.used && this.held > (this.ground ? MINE.spin : 0)
    const pull = MINE.gravity * this.gravity
    this.vy = clamp(this.vy + (pull - (this.flying ? MINE.lift : 0)) * STEP, -(MINE.rise - MINE.riseLess * this.gravity), MINE.fall + MINE.fallMore * this.gravity)

    const x = this.x + this.vx * STEP
    if (!this.stuck(x, this.y)) this.x = x
    else {
      const edge = this.vx > 0 ? Math.floor((x + SIZE / 2) / TILE) * TILE - SIZE / 2 : Math.ceil((x - SIZE / 2) / TILE) * TILE + SIZE / 2
      if (!this.stuck(edge, this.y)) this.x = edge
      this.vx = 0
    }
    const y = this.y + this.vy * STEP
    this.ground = false
    if (!this.stuck(this.x, y)) this.y = y
    else {
      this.ground = this.vy > 0
      this.y = this.vy > 0 ? Math.floor(y / TILE) * TILE : Math.ceil((y - SIZE) / TILE) * TILE + SIZE
      this.vy = 0
    }
  }

  private shoot() {
    const y = this.y - SIZE / 2
    const from = this.x + this.face * SIZE / 2
    this.events.push('zap')
    let to = from
    for (let far = 0; far <= MINE.laser; far += 4) {
      to = from + this.face * far
      const bat = this.bats.find(b => Math.abs(b.x - to) < 16 && Math.abs(b.y - TILE / 2 - y) < 24)
      if (bat) {
        this.bats.splice(this.bats.indexOf(bat), 1)
        this.events.push('hit')
        break
      }
      const col = Math.floor(to / TILE)
      const row = Math.floor(y / TILE)
      if (this.tile(col, row) === '%') {
        const n = (this.hits.get(`${col},${row}`) ?? 0) + 1
        this.hits.set(`${col},${row}`, n)
        if (n >= MINE.hits) {
          this.open(col, row)
          this.events.push('hit')
        }
        break
      }
      if (this.solid(to, y)) break
    }
    this.beam = { x: from, y, to, left: MINE.beam }
  }

  private leave(keys: number) {
    if (keys & LEAVE) this.leaving = MINE.soon
    else if (this.leaving) this.leaving--
    if (!this.leaving || !this.ground || !this.sticks) return
    this.leaving = 0
    this.sticks--
    this.bombs.push({ x: this.x, y: this.y, at: this.t + MINE.fuse })
    this.events.push('leave')
  }

  /** a weak wall goes as a whole */
  private open(col: number, row: number) {
    if (this.tile(col, row) !== '%') return
    this.tiles[row]![col] = '.'
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) this.open(col + dx, row + dy)
  }

  private burst() {
    const due = this.bombs.filter(b => b.at <= this.t)
    if (!due.length) return
    this.bombs = this.bombs.filter(b => b.at > this.t)
    for (const { x, y: bottom } of due) {
      const y = bottom - TILE / 2
      this.blasts.push({ x, y })
      this.events.push('blast')
      // measured to the nearest point of each tile
      this.tiles.forEach((line, row) => line.forEach((_, col) => {
        const dx = x - clamp(x, col * TILE, (col + 1) * TILE)
        const dy = y - clamp(y, row * TILE, (row + 1) * TILE)
        if (Math.hypot(dx, dy) < MINE.breaks) this.open(col, row)
      }))
      this.bats = this.bats.filter(b => Math.hypot(b.x - x, b.y - TILE / 2 - y) > MINE.deadly)
      if (!this.lost && Math.hypot(this.x - x, this.y - SIZE / 2 - y) < MINE.deadly) this.lose()
    }
  }

  /** what you touch */
  private look() {
    const near = (p: Place, d: number) => Math.hypot(p.x - this.x, p.y - TILE / 2 - this.y + SIZE / 2) < d
    const next = this.lamps[this.lit]
    if (next && this.x >= next.x) {
      this.lit++
      this.sticks = MINE.sticks
      this.events.push('lamp')
    }
    if (near(this.dot, 34)) return this.end('saved')
    const a = SIZE / 2 - 4
    const burning = [this.x - a, this.x + a].some(x => this.tile(Math.floor(x / TILE), Math.floor((this.y - 8) / TILE)) === '~')
    if (!this.lost && (burning || this.bats.some(b => near(b, 28)))) this.lose()
  }

  private lose() {
    this.lives--
    this.events.push('lost')
    this.flying = false
    if (!this.lives) this.end('lives')
    else this.lost = MINE.lost
  }

  private back() {
    ({ x: this.x, y: this.y } = this.lamps[this.lit - 1] ?? marks('@')[0]!)
    this.vx = this.vy = this.held = this.leaving = 0
    this.used = true // a thumb still down from before doesn't fly
    this.ground = true
    this.face = 1
    this.bombs = []
    this.sticks = MINE.sticks
  }

  private end(how: 'saved' | 'power' | 'lives') {
    this.over = how
    this.flying = false
    this.events.push(how === 'saved' ? 'saved' : 'over')
  }
}
