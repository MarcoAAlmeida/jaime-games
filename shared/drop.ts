// The rules of One Dot Drop: a fall down a shaft, braked by a rocket with little fuel.
// The shaft comes from a seed and everything that moves from the time, so a run can be repeated.
// y grows downwards; a body's y is its bottom, its x the middle. One call of `step` is 1/60 s.
import { LEFT, RIGHT, STEP } from './dots-chase'
import { BOOST, HOP, LEAVE } from './leaps'

/** Signal: the right thumb is down. */
export const BURN = 16

export const WIDTH = 420
export const SIZE = 44
/** units in a metre, and metres in a zone */
export const METRE = 40
export const ZONE = 250

export const DROP = {
  gravity: 1200,
  fastest: 460, // at the top...
  faster: 0.4, // ...plus this much per metre...
  limit: 860, // ...up to here
  // One Dot Drop only: past that speed you go on getting faster until you land, brake or kick
  pull: 1600, // its gravity up to there
  rush: 420, // and from there on
  wild: 2600, // no faster than this
  drift: 150, // falling speed while braking
  brake: 2200, // how quickly braking gets there
  tank: 2, // seconds of braking in a full tank
  kick: 420, // upwards: about 70 units high
  kickFuel: 1 / 3,
  cell: 0.5,
  refill: 2, // seconds of standing to fill an empty tank
  safe: 400, // landing faster than this ends the run
  speed: 320, // sideways
  accel: 2600,
  slide: 500, // how quickly a shape that can't steer stops sliding
  rub: 0.7, // against a wall: this part of the fastest fall
  inset: 6, // a corner this far over a ledge doesn't count
  crumble: 21, // steps before a floor gives way
  lava: 180, // its speed at the top...
  lavaFaster: 0.12, // ...plus this much per metre
  lavaLag: 850, // never further behind than this
  wind: 130,
  // spikes
  tumble: 48, // steps without steering or rocket
  protected: 60, // steps after it without another
  throw: 300, // off the wall
  // TNT
  fuse: 90, // steps
  blast: 190, // how far it reaches
  blown: 540, // upwards, or down for who is below
  aside: 360,
  knock: 20, // steps without steering
  soon: 12, // steps a swipe down waits for a landing
  cold: 300 // steps the lava stops after a blast
}

export interface Row {
  y: number
  /** gap: a floor with an opening at x, w wide. island: a ledge at x, w wide, open on both sides */
  kind: 'gap' | 'island'
  x: number
  w: number
  /** how far x moves either way, how fast, and from where */
  sway: number
  rate: number
  phase: number
  /** the opening closes and opens */
  gate: boolean
  /** the opening has a floor that breaks; -1 whole, else the step it was landed on */
  crumble: boolean
  landed: number
  /** pushes sideways between the row above and this one */
  wind: number
  /** blown up */
  gone?: boolean
}
/** fuel, or TNT */
export interface Cell { x: number, y: number, taken: boolean, tnt?: boolean }
export interface Spikes { side: -1 | 1, from: number, to: number }
export type Span = [from: number, to: number]
export type Event = 'tumble' | 'crate' | 'leave' | 'blast' | 'kick' | 'cell' | 'empty' | 'full' | 'land' | 'crumble' | 'zone' | 'best' | 'crash' | 'burnt'

/** Small repeatable random numbers (mulberry32). */
export function randomFrom(seed: number) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
const approach = (v: number, to: number, d: number) => v < to ? Math.min(v + d, to) : Math.max(v - d, to)
export const metres = (y: number) => Math.max(0, Math.floor(y / METRE))
export const zoneAt = (y: number) => Math.floor(metres(y) / ZONE)
export const fastest = (y: number) => Math.min(DROP.limit, DROP.fastest + metres(y) * DROP.faster)

/** where a row's opening (or island) is at a time */
export const middle = (r: Row, t: number) => r.x + r.sway * Math.sin(r.rate * t * STEP + r.phase)
/** how open a gate is, 0 to 1: closed about a quarter of the time */
export const openness = (r: Row, t: number) => r.gate ? clamp(0.7 + 1.5 * Math.sin(r.rate * t * STEP + r.phase), 0, 1) : 1
export const broken = (r: Row, t: number) => r.landed >= 0 && t - r.landed >= DROP.crumble

/** the solid parts of a row at a time; the last one is the breaking floor, when there is one */
export function spans(r: Row, t: number): Span[] {
  if (r.gone) return []
  const x = middle(r, t)
  const half = r.w / 2 * openness(r, t)
  if (r.kind === 'island') return [[x - half, x + half]]
  const all: Span[] = [[0, x - half], [x + half, WIDTH]]
  if (r.crumble && !broken(r, t)) all.push([x - half, x + half])
  return all.filter(([a, b]) => b - a > 1)
}

/** does this shape, pressed against this wall (-1 left, 1 right), touch spikes? */
export const spiked = (b: { y: number }, wall: -1 | 0 | 1, spikes: Spikes[]) =>
  !!wall && spikes.some(s => s.side === wall && b.y > s.from && b.y - SIZE < s.to)

/** What the nearest of these blasts does to a shape, or null when all are too far. */
export function blownBy(b: { x: number, y: number }, blasts: { x: number, y: number }[]) {
  const near = blasts.map(at => ({ dx: b.x - at.x, dy: b.y - at.y }))
    .filter(d => Math.hypot(d.dx, d.dy > 0 ? d.dy - SIZE : d.dy) < DROP.blast) // from below, its top counts
    .sort((p, q) => Math.abs(p.dx) - Math.abs(q.dx))[0]
  return near ? { vx: (near.dx < 0 ? -1 : 1) * DROP.aside, vy: near.dy > 0 ? DROP.blown : -DROP.blown, ground: false, fuel: 0, burning: false, knock: DROP.knock } : null
}

/** A shape with a rocket. */
export interface Flyer {
  x: number
  y: number
  vx: number
  vy: number
  ground: boolean
  fuel: number
  burning: boolean
  /** steps since the last kick */
  kicked: number
}

/**
 * Moves a shape one step: steering, walls, rocket, falling. Landing is up to the game: `ground`
 * is false afterwards. `loose`: thrown about, so it slides on without steering.
 * `rush`: never stops getting faster.
 */
export function fly(b: Flyer, keys: number, { wind = 0, loose = false, rush = false } = {}): { wall: -1 | 0 | 1, events: Event[] } {
  const events: Event[] = []
  b.kicked++
  const dir = (keys & RIGHT ? 1 : 0) - (keys & LEFT ? 1 : 0)
  b.vx = loose ? approach(b.vx, 0, DROP.slide * STEP) : approach(b.vx, dir * DROP.speed + (b.ground ? 0 : wind), DROP.accel * STEP)
  b.x += b.vx * STEP
  const inside = clamp(b.x, SIZE / 2, WIDTH - SIZE / 2)
  const wall = b.x < inside ? -1 : b.x > inside ? 1 : 0
  if (wall) b.vx = 0
  b.x = inside

  // the rocket; off while standing or rising, so a resting thumb wastes nothing
  b.burning = false
  if (keys & BOOST && b.fuel >= DROP.kickFuel) {
    b.fuel -= DROP.kickFuel
    b.vy = Math.min(b.vy, -DROP.kick)
    b.kicked = 0
    b.ground = false
    events.push('kick')
  } else if (keys & (BURN | HOP) && b.fuel > 0 && b.vy > 0 && !b.ground) {
    b.burning = true
    b.fuel = Math.max(0, b.fuel - STEP / DROP.tank)
  }
  if ((b.burning && !b.fuel) || (keys & BOOST && b.kicked)) events.push('empty')
  const rubbing = wall !== 0 && dir !== 0
  const free = rush && !rubbing && !b.burning
  const top = free ? DROP.wild : fastest(b.y) * (rubbing ? DROP.rub : 1)
  const gravity = !rush ? DROP.gravity : free && b.vy >= fastest(b.y) ? DROP.rush : DROP.pull
  if (b.burning && b.vy > DROP.drift) b.vy = approach(b.vy, DROP.drift, DROP.brake * STEP)
  else if (b.vy > top) b.vy = approach(b.vy, top, gravity * STEP)
  else b.vy = Math.min(b.burning ? DROP.drift : top, b.vy + gravity * STEP)
  b.y += b.vy * STEP
  b.ground = false
  return { wall, events }
}

export class Drop implements Flyer {
  t = 0
  x = WIDTH / 2
  y = 0
  vx = 0
  vy = 0
  ground = true
  fuel = 1
  burning = false
  /** steps since the last kick */
  kicked = 999
  lava = -520
  /** the clock and the lava wait until the player leaves the first ledge */
  started = false
  over: '' | 'crash' | 'burnt' = ''
  deepest = 0
  /** in metres, from earlier runs */
  best: number
  rows: Row[] = []
  cells: Cell[] = []
  spikes: Spikes[] = []
  /** steps left of tumbling, of being safe from spikes, of being thrown */
  tumble = 0
  protected = 0
  knock = 0
  /** carries TNT; steps in which a swipe down still counts */
  tnt = false
  leave = 0
  /** TNT on ledges; it blows up at step `at` */
  bombs: { row: Row, x: number, at: number }[] = []
  /** where it blew up in the last step */
  blasts: { x: number, y: number }[] = []
  /** steps for which the lava stands still */
  cold = 0
  /** what happened in the last step, for sounds and sparks */
  events: Event[] = []
  private random: () => number
  private count = 0
  private last = WIDTH / 2

  constructor(seed: number, best = 0) {
    this.best = best
    this.random = randomFrom(seed)
    this.rows.push({ y: 0, kind: 'island', x: WIDTH / 2, w: 150, sway: 0, rate: 0, phase: 0, gate: false, crumble: false, landed: -1, wind: 0 })
    this.grow()
  }

  /** adds rows until well past the bottom of any screen, and forgets those far above */
  private grow() {
    const { random } = this
    while (this.rows.at(-1)!.y < this.y + 1600) {
      const above = this.rows.at(-1)!
      const n = ++this.count
      const zone = zoneAt(above.y)
      const hard = Math.min(1, metres(above.y) / 1500)
      const space = 540 - 170 * hard + random() * 80
      const y = above.y + space
      const row: Row = { y, kind: 'gap', x: 0, w: 0, sway: 0, rate: 0, phase: random() * 6.28, gate: false, crumble: false, landed: -1, wind: 0 }
      // the newest obstacle of a zone comes first and often; older ones stay around
      const fresh = n % 2 === 0 || random() < 0.3
      const special = zone === 0 || !fresh ? 0 : zone <= 4 && random() < 0.6 ? zone : 1 + Math.floor(random() * Math.min(zone, 4))
      if (special === 0 && random() < 0.35) {
        row.kind = 'island'
        row.w = 110 + random() * 60
        const beside = 120 - 30 * hard // room to pass on either side
        row.x = clamp(this.last + (random() - 0.5) * 80, row.w / 2 + beside, WIDTH - row.w / 2 - beside)
      } else {
        row.w = 190 - 75 * hard + random() * 25
        // never further than you can steer on the way down, with some braking
        const reach = space / fastest(above.y) * DROP.speed * (1 + 0.3 * hard)
        row.x = clamp(this.last + (random() * 2 - 1) * reach, row.w / 2, WIDTH - row.w / 2)
        this.last = row.x
      }
      if (special === 1) {
        row.sway = 50 + 30 * hard
        row.rate = 1.2 + 0.6 * hard
        row.x = clamp(row.x, row.w / 2 + row.sway, WIDTH - row.w / 2 - row.sway)
      } else if (special === 2) {
        row.crumble = true
      } else if (special === 3) {
        row.gate = true
        row.rate = 2.4
        row.w += 20
      } else if (special === 4) {
        row.wind = random() < 0.5 ? -DROP.wind : DROP.wind
      }
      this.rows.push(row)
      // spikes between two floors, never on a side where either is open next to the wall
      const shut = (side: -1 | 1, r: Row) => r.kind === 'gap' && (side < 0 ? r.x - r.sway - r.w / 2 > 60 : r.x + r.sway + r.w / 2 < WIDTH - 60)
      const sides = ([-1, 1] as const).filter(side => shut(side, row) && shut(side, above))
      const long = 80 + random() * (60 + 60 * hard)
      const from = above.y + 110 + random() * (space - 210 - long)
      const side = sides[Math.floor(random() * sides.length)]
      if (side && n > 3 && random() < 0.95) this.spikes.push({ side, from, to: from + long })
      // TNT on the far side: you have to want it
      if (n % 6 === 4) this.cells.push({ x: this.last > WIDTH / 2 ? 80 : WIDTH - 80, y: y - space * 0.5, taken: false, tnt: true })
      // one on the way at least every third row; others where you have to go and get them
      if (n % 3 === 1 || row.crumble) this.cells.push({ x: clamp(row.kind === 'gap' ? row.x : this.last, 30, WIDTH - 30), y: y - space * 0.42, taken: false })
      else if (random() < 0.4) this.cells.push({ x: this.last > WIDTH / 2 ? 34 : WIDTH - 34, y: y - 60 - random() * 60, taken: false })
    }
    const gone = this.y - 1400
    if (this.spikes[0] && this.spikes[0].to < gone) this.spikes = this.spikes.filter(s => s.to >= gone)
    if (this.rows[0]!.y < gone) this.rows = this.rows.filter(r => r.y >= gone)
    if (this.cells[0] && this.cells[0].y < gone) this.cells = this.cells.filter(c => c.y >= gone)
  }

  /** is there something solid of this row under the shape? */
  private under(r: Row, t: number) {
    const left = this.x - SIZE / 2 + DROP.inset
    const right = this.x + SIZE / 2 - DROP.inset
    return spans(r, t).some(([a, b]) => right > a && left < b)
  }

  /** TNT rides on its ledge, and blows up when its time comes or the floor under it goes */
  private burst() {
    for (const b of this.bombs) {
      if (b.row.sway) b.x += middle(b.row, this.t) - middle(b.row, this.t - 1)
      if (!spans(b.row, this.t).some(([from, to]) => b.x > from - 10 && b.x < to + 10)) b.at = this.t
    }
    const rows = this.bombs.filter(b => b.at <= this.t).map(b => b.row)
    if (!rows.length) return
    this.blasts = this.bombs.filter(b => rows.includes(b.row)).map(b => ({ x: b.x, y: b.row.y }))
    this.bombs = this.bombs.filter(b => !rows.includes(b.row))
    for (const r of rows) r.gone = true
    Object.assign(this, blownBy(this, this.blasts))
    this.cold = DROP.cold
    this.events.push('blast')
  }

  step(keys: number) {
    this.events = []
    if (this.over) return
    this.t++
    const next = this.rows.find(r => r.y > this.y + 0.5)
    const was = this.y
    const stood = this.ground
    this.blasts = []
    const less = (n: number) => Math.max(0, n - 1)
    const tumbling = this.tumble > 0
    this.tumble = less(this.tumble)
    this.protected = tumbling && !this.tumble ? DROP.protected : less(this.protected)
    this.knock = less(this.knock)
    this.leave = keys & LEAVE && !tumbling ? DROP.soon : less(this.leave)
    const { wall, events } = fly(this, tumbling ? 0 : this.knock ? keys & ~(LEFT | RIGHT) : keys, { wind: this.started ? next?.wind : 0, loose: tumbling || this.knock > 0, rush: true })
    this.events = events
    if (!tumbling && !this.protected && spiked(this, wall, this.spikes)) {
      this.tumble = DROP.tumble
      this.vx = -wall * DROP.throw
      this.vy *= 0.5
      this.events.push('tumble')
    }
    if (this.kicked === 0) this.started = true
    if (this.vy > 0) {
      const hit = this.rows.find(r => was <= r.y + 0.5 && this.y >= r.y && this.under(r, this.t))
      if (hit) {
        this.y = hit.y
        if (this.vy > DROP.safe) {
          this.over = 'crash'
          this.deepest = Math.max(this.deepest, this.y)
          this.events.push('crash')
          return
        }
        this.vy = 0
        this.ground = true
        if (!stood) this.events.push('land')
        if (this.fuel < 1) {
          this.fuel = Math.min(1, this.fuel + STEP / DROP.refill)
          if (this.fuel === 1) this.events.push('full')
        }
        if (this.tnt && this.leave && !this.tumble) {
          this.tnt = false
          this.bombs.push({ row: hit, x: this.x, at: this.t + DROP.fuse })
          this.events.push('leave')
        }
        if (hit.sway) this.x = clamp(this.x + middle(hit, this.t) - middle(hit, this.t - 1), SIZE / 2, WIDTH - SIZE / 2)
        // only the part over the opening breaks
        const x = middle(hit, this.t)
        if (hit.crumble && hit.landed < 0 && Math.abs(this.x - x) < hit.w / 2 + SIZE / 2 - DROP.inset) {
          hit.landed = this.t
          this.events.push('crumble')
        }
      }
    }
    if (this.y > 1) this.started = true

    for (const c of this.cells) {
      if (c.taken || (c.tnt && this.tnt) || Math.abs(c.x - this.x) > SIZE / 2 + 14 || c.y < this.y - SIZE - 14 || c.y > this.y + 14) continue
      c.taken = true
      if (c.tnt) {
        this.tnt = true
        this.leave = 0
        this.events.push('crate')
        continue
      }
      this.fuel = Math.min(1, this.fuel + DROP.cell)
      this.events.push('cell')
    }

    this.burst()
    if (this.y > this.deepest) {
      if (zoneAt(this.y) > zoneAt(this.deepest)) this.events.push('zone')
      if (this.best && metres(this.deepest) <= this.best && metres(this.y) > this.best) this.events.push('best')
      this.deepest = this.y
    }
    if (this.started) {
      if (this.cold) this.cold--
      else this.lava = Math.max(this.lava + (DROP.lava + metres(this.y) * DROP.lavaFaster) * STEP, this.y - DROP.lavaLag)
      if (this.lava > this.y - SIZE) {
        this.over = 'burnt'
        this.events.push('burnt')
      }
    }
    this.grow()
  }
}
