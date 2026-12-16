// The rules of Two Dots Drop: a race down one shaft, where the two bounce off each other.
// A player's own steps move only their own shape, so a browser can guess ahead. What happens
// between the two (bounces, fuel squares, the finish, the lava) is decided by the room.
import { LEFT, RIGHT, STEP } from './dots-chase'
import { type Cell as Square, clamp, DROP, fastest, fly, type Flyer, METRE, randomFrom, SIZE, type Span, WIDTH } from './drop'
import { LEAVE } from './leaps'
import type { Seat } from './rooms'

export const FINISH = 300 * METRE
export const WINS = 3

export const RACE = {
  tumble: 48, // steps
  stun: 90,
  protected: 60, // after either
  apart: 30, // after a bounce, until the next one
  knock: 20, // after a bounce, without steering
  throw: 300, // off the spikes
  side: 360, // apart, plus half of the other one's speed
  up: 380, // off a head
  down: 220, // what the head gets
  lift: 480, // kicked from below
  fuse: 1500, // ms
  blast: 190, // how far it reaches
  blown: 540, // upwards, or down for who is below
  soon: 12, // steps a swipe down waits for a landing
  lava: { from: -700, speed: 150, faster: 1.2 }
}

export interface Racer extends Flyer {
  /** steps left of each */
  tumble: number
  stun: number
  protected: number
  apart: number
  knock: number
  /** carries TNT; steps in which a swipe down still counts */
  tnt: boolean
  leave: number
}

/** fuel, or TNT */
export interface Cell extends Square { tnt: boolean }
/** TNT on a ledge; it blows up `at` ms into the round */
export interface Bomb { row: number, x: number, at: number }
export interface Ledges { y: number, solid: Span[] }
export interface Spikes { side: -1 | 1, from: number, to: number }
export interface Shaft { rows: Ledges[], cells: Cell[], spikes: Spikes[] }

export const newRacer = (seat: Seat): Racer =>
  ({ x: WIDTH / 2 + (seat ? 60 : -60), y: 0, vx: 0, vy: 0, ground: true, fuel: 1, burning: false, kicked: 999, tumble: 0, stun: 0, protected: 0, apart: 0, knock: 0, tnt: false, leave: 0 })

/** The whole shaft from a seed. Nothing in it moves. */
export function shaftFrom(seed: number): Shaft {
  const random = randomFrom(seed)
  const rows: Ledges[] = [{ y: 0, solid: [[WIDTH / 2 - 120, WIDTH / 2 + 120]] }]
  const cells: Cell[] = []
  const spikes: Spikes[] = []
  let way = WIDTH / 2 // the middle of the last opening
  let y = 0
  for (let n = 1; ; n++) {
    const space = 500 + random() * 90
    const above = y
    const before = rows.at(-1)!
    y += space
    if (y > FINISH - 350) break
    let solid: Span[]
    if (random() < 0.35) {
      const half = 55 + random() * 30
      const x = clamp(way + (random() - 0.5) * 100, half + 120, WIDTH - half - 120)
      solid = [[x - half, x + half]]
    } else {
      const half = 95 + random() * 20
      const reach = space / fastest(above) * DROP.speed
      way = clamp(way + (random() * 2 - 1) * reach, half, WIDTH - half)
      solid = [[0, way - half], [way + half, WIDTH]]
    }
    solid = solid.filter(([a, b]) => b - a > 1)
    rows.push({ y, solid })
    if (n % 2) cells.push({ x: clamp(way, 30, WIDTH - 30), y: y - space * 0.42, taken: false, tnt: false })
    // TNT on the far side: you have to want it
    if (n % 4 === 2) cells.push({ x: way > WIDTH / 2 ? 70 + random() * 60 : WIDTH - 70 - random() * 60, y: y - space * 0.45, taken: false, tnt: true })
    // never on the side where either floor is open next to the wall
    const open = (side: -1 | 1, r: Ledges) => !r.solid.some(([a, b]) => side < 0 ? a < 1 && b > 60 : b > WIDTH - 1 && a < WIDTH - 60)
    const sides = ([-1, 1] as const).filter(side => !open(side, { y, solid }) && (n === 1 || !open(side, before)))
    const side = sides[Math.floor(random() * sides.length)]
    const long = 110 + random() * 90
    const from = above + 120 + random() * (space - 230 - long)
    if (side && random() < 0.95) spikes.push({ side, from, to: from + long })
  }
  return { rows, cells, spikes }
}

/** One step of one player; the other one plays no part in it. */
export function race(before: Racer, keys: number, { rows, spikes }: Shaft): Racer {
  const b = { ...before }
  const less = (n: number) => Math.max(0, n - 1)
  b.knock = less(b.knock)
  b.apart = less(b.apart)
  b.protected = less(b.protected)
  const helpless = b.stun > 0 || b.tumble > 0
  if (helpless) {
    b.stun = less(b.stun)
    b.tumble = less(b.tumble)
    if (!b.stun && !b.tumble) b.protected = RACE.protected
  }
  b.leave = keys & LEAVE && !helpless ? RACE.soon : less(b.leave)
  const { wall } = fly(b, helpless ? 0 : b.knock ? keys & ~(LEFT | RIGHT) : keys, { loose: helpless || b.knock > 0 })

  if (wall && !b.stun && !b.tumble && !b.protected && spikes.some(s => s.side === wall && b.y > s.from && b.y - SIZE < s.to)) {
    b.tumble = RACE.tumble
    b.vx = -wall * RACE.throw
    b.vy *= 0.5
  }

  if (b.vy > 0) {
    const left = b.x - SIZE / 2 + DROP.inset
    const right = b.x + SIZE / 2 - DROP.inset
    const hit = rows.find(r => before.y <= r.y + 0.5 && b.y >= r.y && r.solid.some(([from, to]) => right > from && left < to))
    if (hit) {
      if (b.vy > DROP.safe && !b.protected && !b.stun) {
        b.stun = RACE.stun
        b.tumble = 0
        b.vx *= 0.3
      }
      b.y = hit.y
      b.vy = 0
      b.ground = true
      if (!b.stun && !b.tumble) {
        b.fuel = Math.min(1, b.fuel + STEP / DROP.refill)
        if (b.tnt && b.leave) b.tnt = false // the room puts it on the ledge
      }
    }
  }
  return b
}

export const bumping = (a: Racer, b: Racer) =>
  !a.apart && !b.apart && Math.abs(a.x - b.x) < SIZE && Math.abs(a.y - b.y) < SIZE

/** Both after touching; the order doesn't matter. */
export function bounce(one: Racer, two: Racer): [Racer, Racer] {
  const a = { ...one, apart: RACE.apart }
  const b = { ...two, apart: RACE.apart }
  if (Math.abs(a.y - b.y) > Math.abs(a.x - b.x)) {
    const [upper, lower] = a.y < b.y ? [a, b] : [b, a]
    if (lower.vy < -100) {
      // a kick from below
      upper.vy = -RACE.lift
      lower.vy = 60
    } else {
      upper.vy = -RACE.up
      lower.vy = Math.max(0, lower.vy) + RACE.down
    }
    upper.ground = false
  } else {
    const way = a.x < b.x ? -1 : 1
    const [va, vb] = [a.vx, b.vx]
    a.vx = way * (RACE.side + Math.abs(vb) / 2)
    b.vx = -way * (RACE.side + Math.abs(va) / 2)
    a.knock = b.knock = RACE.knock
  }
  return [a, b]
}

/** The fuel square or crate this shape can take, or -1. */
export const cellAt = (b: Racer, cells: Cell[], taken: number[]) =>
  cells.findIndex((c, i) => !taken.includes(i) && !(c.tnt && b.tnt) && Math.abs(c.x - b.x) <= SIZE / 2 + 14 && c.y >= b.y - SIZE - 14 && c.y <= b.y + 14)
export const take = (b: Racer, cell: Cell): Racer => cell.tnt ? { ...b, tnt: true, leave: 0 } : refuel(b)

/** the shaft without the ledges that were blown up */
export const without = (shaft: Shaft, gone: number[]): Shaft =>
  gone.length ? { ...shaft, rows: shaft.rows.map((r, i) => gone.includes(i) ? { ...r, solid: [] } : r) } : shaft

/** What blows up by this time: the ledges, and everyone near. Null when nothing does. */
export function explode(bodies: [Racer, Racer], bombs: Bomb[], shaft: Shaft, elapsed: number): { bodies: [Racer, Racer], bombs: Bomb[], rows: number[], hit: boolean[] } | null {
  const rows = [...new Set(bombs.filter(b => b.at <= elapsed).map(b => b.row))]
  if (!rows.length) return null
  const going = bombs.filter(b => rows.includes(b.row)) // two on one ledge go together
  const hit = [false, false]
  const thrown = bodies.map((before, seat) => {
    const near = going.map(b => ({ dx: before.x - b.x, dy: before.y - shaft.rows[b.row]!.y }))
      .filter(d => Math.hypot(d.dx, d.dy > 0 ? d.dy - SIZE : d.dy) < RACE.blast) // from below, its top counts
      .sort((a, b) => Math.abs(a.dx) - Math.abs(b.dx))[0]
    if (!near) return before
    hit[seat] = true
    return {
      ...before,
      vx: (near.dx < 0 ? -1 : 1) * RACE.side,
      vy: near.dy > 0 ? RACE.blown : -RACE.blown,
      ground: false, fuel: 0, burning: false, knock: RACE.knock
    }
  }) as [Racer, Racer]
  return { bodies: thrown, bombs: bombs.filter(b => !going.includes(b)), rows, hit }
}
export const refuel = (b: Racer): Racer => ({ ...b, fuel: Math.min(1, b.fuel + DROP.cell) })

/** where the lava is, this many ms into the round */
export const lavaAt = (ms: number) => {
  const { from, speed, faster } = RACE.lava
  return from + speed * ms / 1000 + faster * (ms / 1000) ** 2
}
/** the longest a round can last: then the lava is past the finish */
export const LONGEST = 65_000

/** how a round stands: what play starts from, and where it stopped */
export interface Progress {
  bodies: [Racer, Racer]
  taken: number[]
  bombs: Bomb[]
  /** ledges blown up */
  gone: number[]
  /** ms played in this round */
  elapsed: number
}
export interface TwoGame extends Progress {
  seed: number
  /** rounds won, by seat */
  score: [number, number]
  result: { winner: Seat, how: 'line' | 'lava' } | null
}
export interface TwoView extends TwoGame {
  phase: 'waiting' | 'countdown' | 'play' | 'over'
  ms: number
  run: number
}
/** Room to everyone: a shape after its player's step n. `bumped`: changed by the other one, not by a step. */
export interface RaceMove { type: 'move', run: number, seat: Seat, n: number, body: Racer, bumped?: boolean, taken?: number[] }
/** Room to everyone when TNT is left or blows up. `rows`: the ledges that just blew up. */
export interface TntMessage { type: 'tnt', run: number, bombs: Bomb[], gone: number[], rows?: number[], at?: { x: number, y: number }[] }

const round = (seed: number) => ({ seed, result: null, bodies: [newRacer(0), newRacer(1)] as [Racer, Racer], taken: [], bombs: [], gone: [], elapsed: 0 })
export const newTwoGame = (seed: number): TwoGame => ({ ...round(seed), score: [0, 0] })
export const matchOver = (g: TwoGame) => g.score.some(s => s >= WINS)
/** the next round, or a new match after the last; the same object while a round is on */
export const nextTwoRound = (g: TwoGame, seed: number): TwoGame =>
  !g.result ? g : { ...round(seed), score: matchOver(g) ? [0, 0] : g.score }
export const endTwoRound = (g: TwoGame, winner: Seat, how: 'line' | 'lava', progress: Progress): TwoGame =>
  ({ ...g, ...progress, result: { winner, how }, score: g.score.map((s, i) => i === winner ? s + 1 : s) as [number, number] })
