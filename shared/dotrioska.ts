// Dotrioska, the mine: walk, hover, shoot, blow up walls and find keys on the way to the big shaft.
// One mine for now. `gravity` is the one number that changes from doll to doll.
// y grows downwards; a body's y is its bottom, its x the middle. One call of `step` is 1/60 s.
import { LEFT, RIGHT, STEP } from './dots-chase'
import { BURN, clamp, randomFrom } from './drop'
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
  fallMore: 700,
  drift: 0.35, // steering in the air at no gravity; all of it from normal gravity on
  // the tank: seconds of flying at normal gravity; this part of it doesn't depend on the gravity
  tank: 4,
  even: 0.6,
  refill: 4, // seconds of standing to fill an empty tank
  cell: 0.5, // what a yellow square gives
  // landing faster than this...
  hard: 680, // ...leaves you dazed
  fatal: 850, // ...costs a life
  daze: 50, // steps without control
  sticks: 3, // dynamite; a lamp fills it up again
  fuse: 90, // steps
  breaks: 90, // how near the blast must be to a weak wall
  deadly: 100, // and to you
  soon: 12, // steps a swipe down waits for a landing
  laser: 170, // how far
  shot: 0.05, // of the tank
  beam: 7, // steps it shows
  hits: 12, // shots that bring down a weak wall, for whoever is out of dynamite
  lives: 5,
  lost: 50, // steps before you are back at the lamp
  bob: 50, // how far a bat flies up and down
  // the stalker: wakes when it sees you this near, gives up when you are this far
  wake: 240,
  forget: 480,
  chase: 100,
  angrier: 32, // faster, after each hit
  tough: 4, // hits
  armour: 26, // steps after a hit in which shots bounce off
  pushed: 26, // back, by each
  // the jumper: sits for a while, trembles, then darts anywhere
  sit: [15, 70],
  tremble: 14,
  dart: 430,
  darts: [10, 24],
  range: 160 // no further from home than this
}
export const DOLLS = { light: 0.3, normal: 1, heavy: 1.6 }
export type Doll = keyof typeof DOLLS

// # rock, % weak wall, = bars, ~ lava, b bat, h stalker, j jumper, s lamp, p fuel, @ start, E the big shaft.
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
      '.s...##.....h.....Y.',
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
      '..........j........#',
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
      '######.....j.....###',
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
      '####.h......s......#',
      '####...#############'
    ]
  ],
  [
    [
      '##...###############',
      '#..................#',
      '#..............h...#',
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
      '#............j.....#',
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
      '=...........h......#',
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
      '..............h....#',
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
      '####......j....#####',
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
      '#####.......j......#',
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
/** like everything here, y is the bottom of its tile */
export interface Foe extends Place {
  kind: 'bat' | 'stalker' | 'jumper'
  home: Place
  hp: number
  awake: boolean
  /** steps left in which shots bounce off */
  armour: number
  vx: number
  vy: number
  /** jumper: steps until it trembles, darts, and stops */
  wait: number
  dart: number
}
export type Event = 'zap' | 'hit' | 'hurt' | 'clank' | 'wake' | 'dart' | 'leave' | 'blast' | 'lamp' | 'daze' | 'empty' | 'cell' | 'key' | 'door' | 'locked' | 'lost' | 'saved' | 'over'

/** every place with this mark: the middle of its tile, at the bottom */
const marks = (c: string): Place[] => MAP.flatMap((line, row) =>
  [...line].flatMap((m, col) => m === c ? [{ x: (col + 0.5) * TILE, y: (row + 1) * TILE }] : []))
const MARKS = { bat: 'b', stalker: 'h', jumper: 'j' }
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
  foes: Foe[] = (['bat', 'stalker', 'jumper'] as const).flatMap(kind => marks(MARKS[kind]).map(home => ({
    kind, ...home, home, hp: kind === 'stalker' ? MINE.tough : 1, awake: false, armour: 0, vx: 0, vy: 0, wait: 40, dart: 0
  })))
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

  private random: () => number

  constructor(public gravity = 1, seed = 1) {
    ({ x: this.x, y: this.y } = marks('@')[0]!)
    this.random = randomFrom(seed)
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
    for (const f of this.foes) this.prowl(f)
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

  /** is nothing solid between these two, seen from their middles? */
  private sees(a: Place, b: Place) {
    const far = Math.hypot(b.x - a.x, b.y - a.y)
    for (let d = 0; d < far; d += 10) if (this.solid(a.x + (b.x - a.x) * d / far, a.y - 18 + (b.y - a.y) * d / far)) return false
    return true
  }

  /** moves a foe as far as the walls let it; says which way it was stopped */
  private shift(f: Foe, dx: number, dy: number) {
    const x = !dx || this.stuck(f.x + dx, f.y - 4)
    if (!x) f.x += dx
    const y = !dy || this.stuck(f.x, f.y - 4 + dy)
    if (!y) f.y += dy
    return { x: x && !!dx, y: y && !!dy }
  }

  private prowl(f: Foe) {
    if (f.kind === 'bat') {
      f.y = f.home.y + MINE.bob * Math.sin(this.t / 35 + f.x)
      return
    }
    const you = { x: this.x - f.x, y: this.y - f.y }
    const far = Math.hypot(you.x, you.y) || 1
    if (f.kind === 'stalker') {
      if (f.armour) f.armour--
      if (!f.awake) {
        if (this.lost || far > MINE.wake || !this.sees(f, this)) return
        f.awake = true
        this.events.push('wake')
      }
      if (far > MINE.forget) f.awake = false
      else if (!this.lost) {
        const speed = (MINE.chase + (MINE.tough - f.hp) * MINE.angrier) * STEP
        this.shift(f, you.x / far * speed, you.y / far * speed)
      }
      return
    }
    const between = ([low, high]: number[]) => Math.round(low! + (high! - low!) * this.random())
    if (f.dart) {
      f.dart--
      const hit = this.shift(f, f.vx * STEP, f.vy * STEP)
      if (hit.x) f.vx *= -1
      if (hit.y) f.vy *= -1
      const out = { x: f.x - f.home.x, y: f.y - f.home.y }
      if (Math.hypot(out.x, out.y) > MINE.range && out.x * f.vx + out.y * f.vy > 0) f.dart = 0
      if (!f.dart) f.wait = between(MINE.sit) + MINE.tremble
    } else if (--f.wait <= 0) {
      // mostly anywhere, sometimes at you; home when too far out
      const back = { x: f.home.x - f.x, y: f.home.y - f.y }
      const angle = Math.hypot(back.x, back.y) > MINE.range ? Math.atan2(back.y, back.x) : this.random() < 0.3 ? Math.atan2(you.y, you.x) : this.random() * Math.PI * 2
      f.vx = Math.cos(angle) * MINE.dart
      f.vy = Math.sin(angle) * MINE.dart
      f.dart = between(MINE.darts)
      if (far < 400) this.events.push('dart')
    }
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
    if (this.fuel < MINE.shot) {
      this.events.push('empty')
      return
    }
    this.fuel -= MINE.shot
    const y = this.y - SIZE / 2
    const from = this.x + this.face * SIZE / 2
    this.events.push('zap')
    let to = from
    for (let far = 0; far <= MINE.laser; far += 4) {
      to = from + this.face * far
      const foe = this.foes.find(f => Math.abs(f.x - to) < 16 && Math.abs(f.y - TILE / 2 - y) < 24)
      if (foe) {
        if (foe.armour) this.events.push('clank')
        else if (--foe.hp > 0) {
          foe.awake = true
          foe.armour = MINE.armour
          this.shift(foe, this.face * MINE.pushed, 0)
          this.events.push('hurt')
        } else {
          this.foes.splice(this.foes.indexOf(foe), 1)
          this.events.push('hit')
        }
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
      this.foes = this.foes.filter(f => Math.hypot(f.x - x, f.y - TILE / 2 - y) > MINE.deadly)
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
    if (!this.lost && (burning || this.foes.some(f => near(f, 28)))) this.lose()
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
    // whoever was waiting for you goes home
    for (const f of this.foes) Object.assign(f, f.home, { awake: false, armour: 0, hp: f.kind === 'stalker' ? MINE.tough : 1, dart: 0, wait: 60 })
    this.sticks = MINE.sticks
  }

  private end(how: 'shaft' | 'lives') {
    this.over = how
    this.flying = false
    this.events.push(how === 'shaft' ? 'saved' : 'over')
  }
}
