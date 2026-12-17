// Dotrioska, the mine: walk, hover, shoot, blow up walls and find keys on the way to the big shaft.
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
  lift: 1650, // the pack, against it...
  catch: 1500, // ...and this much more while you are falling
  // no faster up than the first, nor down than the second; each changes with the doll's gravity
  rise: 330,
  riseLess: 110,
  fall: 200,
  fallMore: 600,
  drift: 0.35, // steering in the air at no gravity; all of it from normal gravity on
  // the tank: seconds of flying at normal gravity; this part of it doesn't depend on the gravity
  tank: 4,
  even: 0.6,
  refill: 1.5, // seconds of standing to fill an empty tank
  cell: 0.5, // what a yellow square gives
  // landing faster than this...
  hard: 520, // ...leaves you dazed
  fatal: 780, // ...costs a life
  daze: 50, // steps without control
  sticks: 3, // dynamite; a lamp fills it up again
  fuse: 90, // steps
  breaks: 90, // how near the blast must be to a weak wall
  deadly: 100, // and to you
  soon: 12, // steps a swipe down waits for a landing
  laser: 170, // how far
  beam: 7, // steps it shows
  hits: 12, // shots that bring down a weak wall, for whoever is out of dynamite
  lives: 5,
  lost: 50, // steps before you are back at the lamp
  bob: 50 // how far a bat flies up and down
}
export const DOLLS = { light: 0.3, normal: 1, heavy: 1.6 }
export type Doll = keyof typeof DOLLS

// # rock, % weak wall, = bars, ~ lava, b bat, s lamp, p fuel, @ start, E the big shaft.
// y and c are keys, Y and C their doors; g are bars that open when the y key is taken.
// Four rows of four rooms. The way through: right along the top, down, left, up to the y key
// (seen from above at the start), back to its door, down the far side, left to the c key, and back.
const ROOMS = [
  [
    [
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
    ],
    [
      '####################',
      '......##............',
      '......##............',
      '......##......b.....',
      '......##............',
      '.s..................',
      '###............#####',
      '####~~~......#######',
      '#######======#######',
      '#######======#######'
    ],
    [
      '####################',
      '..................##',
      '..................##',
      '..................##',
      '..................Y.',
      '.s...##...........Y.',
      '########...#########',
      '########...#########',
      '########...#########',
      '########...#########'
    ],
    [
      '####################',
      '####################',
      '#####..............#',
      '#####..............#',
      '..........b........#',
      '.s.................#',
      '#######............#',
      '#########..........#',
      '#########~~~~#...###',
      '##############...###'
    ]
  ],
  [
    [
      '####################',
      '#..................#',
      '#....b.............#',
      '#...................',
      '#.p.................',
      '######...###########',
      '######...###########',
      '##.......###########',
      '##.......###########',
      '##...###############'
    ],
    [
      '#######......#######',
      '#........y.........#',
      '#......#####.......#',
      '....................',
      '....................',
      '######~~~~~~########',
      '####################',
      '####################',
      '####################',
      '####################'
    ],
    [
      '########...#########',
      '###..............###',
      '###..............###',
      'gg...............###',
      'gg..s............###',
      '##############...###',
      '##############...###',
      '######...........###',
      '######.....b.....###',
      '######...###########'
    ],
    [
      '##############...###',
      '####...............#',
      '####.p.............#',
      '####...#############',
      '####...#############',
      '####...............#',
      '####......b........#',
      '#############......#',
      '####........s......#',
      '####...#############'
    ]
  ],
  [
    [
      '##...###############',
      '#..................#',
      '#..................#',
      '#....#########.....#',
      '#....#########.....#',
      '#..................#',
      '#...................',
      '#.s.................',
      '#####~~~~~~~########',
      '####################'
    ],
    [
      '####################',
      '#.......%%.........#',
      '#.......%%..........',
      '#.......%%.......s..',
      '#.......%%....######',
      '#.......%%..b.######',
      '........%%....######',
      '........%%....######',
      '############~~######',
      '####################'
    ],
    [
      '######...###########',
      '#..................#',
      '..................##',
      '..................==',
      '##########......####',
      '##########......####',
      '##########.b....####',
      '##########....p.####',
      '####################',
      '####################'
    ],
    [
      '####...#############',
      '####...............#',
      '####...............#',
      '=..................#',
      '#..................#',
      '#..........b.......#',
      '###~~~~#...........#',
      '############.......#',
      '############......s#',
      '############%%%#####'
    ]
  ],
  [
    [
      '####################',
      '#..................#',
      '#...................',
      '#................s..',
      '#...################',
      '#...################',
      '#......%%..........#',
      '#......%%...b......#',
      '#......%%........c.#',
      '####~~##############'
    ],
    [
      '####################',
      '#..................#',
      '...................#',
      '...................#',
      '######....#....b...#',
      '######.p..#........#',
      '##########..........',
      '##########..........',
      '##########~~~~~~####',
      '####################'
    ],
    [
      '####################',
      '####................',
      '####................',
      '####...#############',
      '####...#############',
      '####......b....#####',
      '....................',
      '.................s..',
      '######~~~~##########',
      '####################'
    ],
    [
      '############%%%#####',
      '...................#',
      '...................#',
      '######==========####',
      '#####..............#',
      '#####..............#',
      '.C.................#',
      '.C.................#',
      '###########EEE######',
      '###########EEE######'
    ]
  ]
]
export const MAP = ROOMS.flatMap(line => line[0]!.map((_, row) => line.map(room => room[row]).join('')))
export const LENGTH = MAP[0]!.length * TILE
export const HEIGHT = MAP.length * TILE

const SOLID = '#%=gYC'
/** what a shot goes through, though you can't */
const BARS = '=g'

export interface Place { x: number, y: number }
export interface Bat { x: number, y: number, home: number }
export type Event = 'zap' | 'hit' | 'leave' | 'blast' | 'lamp' | 'daze' | 'empty' | 'cell' | 'key' | 'door' | 'locked' | 'lost' | 'saved' | 'over'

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
  /** 0 to 1 */
  fuel = 1
  /** steps left of being dazed by a hard landing */
  dazed = 0
  sticks = MINE.sticks
  lives = MINE.lives
  /** steps until you are back at the lamp */
  lost = 0
  over: '' | 'shaft' | 'lives' = ''
  bombs: (Place & { at: number })[] = []
  /** blasts of this step */
  blasts: Place[] = []
  bats: Bat[] = marks('b').map(b => ({ x: b.x, y: b.y, home: b.y }))
  lamps = marks('s')
  /** the lamp you touched last: where you come back */
  lamp: Place | null = null
  cells = marks('p')
  keys = [...marks('y').map(k => ({ ...k, opens: 'Y' })), ...marks('c').map(k => ({ ...k, opens: 'C' }))]
  /** doors you can open */
  held: string[] = []
  /** the door you are at and can't open */
  locked = ''
  /** the last shot: where it started and ended, and steps it still shows */
  beam = { x: 0, y: 0, to: 0, left: 0 }
  events: Event[] = []
  tiles = MAP.map(line => [...line])
  private leaving = 0
  private stale = false // flying since before you were lost: not until you start anew
  private hits = new Map<string, number>()

  constructor(public gravity = 1) {
    ({ x: this.x, y: this.y } = marks('@')[0]!)
  }

  tile(col: number, row: number) {
    return this.tiles[row]?.[col] ?? '#'
  }

  private solid(x: number, y: number) {
    return SOLID.includes(this.tile(Math.floor(x / TILE), Math.floor(y / TILE)))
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
    if (this.dazed) {
      this.dazed--
      keys = 0
    }
    this.move(keys)
    if (this.lost || this.over) return
    if (keys & HOP) this.shoot()
    this.leave(keys)
    this.look()
  }

  private move(keys: number) {
    const dir = (keys & RIGHT ? 1 : 0) - (keys & LEFT ? 1 : 0)
    if (dir) this.face = dir as -1 | 1
    this.vx = approach(this.vx, dir * MINE.speed, MINE.accel * (this.ground ? 1 : Math.min(1, MINE.drift + (1 - MINE.drift) * this.gravity ** 2)) * STEP)

    if (!(keys & BURN)) this.stale = false
    const had = this.fuel
    this.flying = !!(keys & BURN) && !this.stale && had > 0
    if (this.flying) {
      this.fuel = Math.max(0, had - STEP / MINE.tank * (MINE.even + (1 - MINE.even) * this.gravity))
      if (!this.fuel) this.events.push('empty')
    } else if (this.ground) this.fuel = Math.min(1, had + STEP / MINE.refill)
    const pull = MINE.gravity * this.gravity
    this.vy = clamp(this.vy + (pull - (this.flying ? MINE.lift + (this.vy > 0 ? MINE.catch : 0) : 0)) * STEP, -(MINE.rise - MINE.riseLess * this.gravity), MINE.fall + MINE.fallMore * this.gravity)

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
      const hit = this.vy
      this.y = this.vy > 0 ? Math.floor(y / TILE) * TILE : Math.ceil((y - SIZE) / TILE) * TILE + SIZE
      this.vy = 0
      if (hit > MINE.fatal) this.lose()
      else if (hit > MINE.hard) {
        this.dazed = MINE.daze
        this.vx = 0
        this.events.push('daze')
      }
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
      if (this.solid(to, y) && !BARS.includes(this.tile(col, row))) break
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

  /** a weak wall, a door or a gate goes as a whole */
  private open(col: number, row: number, kind = '%') {
    if (this.tile(col, row) !== kind) return
    this.tiles[row]![col] = '.'
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) this.open(col + dx, row + dy, kind)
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
      this.each((col, row) => {
        const dx = x - clamp(x, col * TILE, (col + 1) * TILE)
        const dy = y - clamp(y, row * TILE, (row + 1) * TILE)
        if (Math.hypot(dx, dy) < MINE.breaks) this.open(col, row)
      })
      this.bats = this.bats.filter(b => Math.hypot(b.x - x, b.y - TILE / 2 - y) > MINE.deadly)
      if (!this.lost && Math.hypot(this.x - x, this.y - SIZE / 2 - y) < MINE.deadly) this.lose()
    }
  }

  /** what you touch */
  private look() {
    const near = (p: Place, d: number) => Math.hypot(p.x - this.x, p.y - TILE / 2 - this.y + SIZE / 2) < d
    const lamp = this.lamps.find(s => near(s, 34))
    if (lamp && (lamp !== this.lamp || this.sticks < MINE.sticks)) {
      this.lamp = lamp
      this.sticks = MINE.sticks
      this.events.push('lamp')
    }
    const cell = this.cells.findIndex(p => near(p, 34))
    if (cell >= 0 && this.fuel < 0.9) {
      this.cells.splice(cell, 1)
      this.fuel = Math.min(1, this.fuel + MINE.cell)
      this.events.push('cell')
    }
    const key = this.keys.findIndex(k => near(k, 34))
    if (key >= 0) {
      this.held.push(this.keys.splice(key, 1)[0]!.opens)
      this.events.push('key')
      if (this.held.includes('Y')) this.each((col, row) => this.open(col, row, 'g'))
    }
    this.doors()
    if (this.tile(Math.floor(this.x / TILE), Math.floor((this.y - 4) / TILE)) === 'E') return this.end('shaft')
    const a = SIZE / 2 - 4
    const burning = [this.x - a, this.x + a].some(x => this.tile(Math.floor(x / TILE), Math.floor((this.y - 8) / TILE)) === '~')
    if (!this.lost && (burning || this.bats.some(b => near(b, 28)))) this.lose()
  }

  private each(look: (col: number, row: number) => void) {
    this.tiles.forEach((line, row) => line.forEach((_, col) => look(col, row)))
  }

  /** a door opens when you stand against it with its key */
  private doors() {
    const row = Math.floor((this.y - SIZE / 2) / TILE)
    const at = [-1, 1].map(side => Math.floor((this.x + side * (SIZE / 2 + 3)) / TILE)).find(col => 'YC'.includes(this.tile(col, row)))
    if (at === undefined) {
      this.locked = ''
      return
    }
    const door = this.tile(at, row)
    if (this.held.includes(door)) {
      this.open(at, row, door)
      this.events.push('door')
    } else if (!this.locked) {
      this.locked = door
      this.events.push('locked')
    }
  }

  private lose() {
    this.lives--
    this.events.push('lost')
    this.flying = false
    if (!this.lives) this.end('lives')
    else this.lost = MINE.lost
  }

  private back() {
    ({ x: this.x, y: this.y } = this.lamp ?? marks('@')[0]!)
    this.vx = this.vy = this.dazed = this.leaving = 0
    this.fuel = 1
    this.stale = true
    this.ground = true
    this.face = 1
    this.bombs = []
    this.sticks = MINE.sticks
  }

  private end(how: 'shaft' | 'lives') {
    this.over = how
    this.flying = false
    this.events.push(how === 'shaft' ? 'saved' : 'over')
  }
}
