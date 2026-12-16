// Dots Chase: how the two shapes move, and the map. Pure: the room and the browsers run this same
// file, so the browser can guess ahead and end up where the room does.
// Units: pixels of a 960 x 480 view, and seconds. x is a shape's middle, y its feet (down is +y).

export const STEP = 1 / 60
export const VIEW = { width: 960, height: 480 }
export const MAP = { width: 3840, floor: 380 } // below the floor: the strip for the touch buttons

/** Buttons held during one step, added together. */
export const LEFT = 1
export const RIGHT = 2
export const JUMP = 4

interface Spec { w: number, h: number, speed: number, accel: number, air: number, jump: number }
/** Tuned with scripts/balance-dots.ts. By role: the square chases (a little faster), the circle runs (turns quicker, fits low gaps). */
export const SPECS: [Spec, Spec] = [
  { w: 44, h: 44, speed: 260, accel: 1300, air: 900, jump: 720 },
  { w: 30, h: 30, speed: 235, accel: 2200, air: 1500, jump: 720 }
]
const GRAVITY = 2000
const MAX_FALL = 900
const CUT = 0.45 // letting go of jump early makes it lower
const GRACE = 5 // steps: a jump still counts this long after leaving an edge, or before landing

export interface Solid { x: number, y: number, w: number, h: number, /** solid only from above */ thin?: boolean }
const crate = (x: number, h = 42): Solid => ({ x, y: MAP.floor - h, w: 48, h })
const shelf = (x: number, level: number, w: number): Solid => ({ x, y: MAP.floor - level * 90, w, h: 12, thin: true })
/** stands on a 36 px gap: the circle runs under, the square climbs over */
const tunnel = (x: number, w: number): Solid => ({ x, y: MAP.floor - 90, w, h: 54 })

// Nothing stands within 100 px of the ends: that is where the map wraps.
export const SOLIDS: Solid[] = [
  crate(300), shelf(430, 1, 180), shelf(660, 2, 180), crate(780),
  tunnel(1060, 200), shelf(1380, 1, 160), shelf(1540, 2, 180), crate(1800, 84),
  shelf(1980, 1, 180), tunnel(2240, 240), shelf(2340, 2, 180), crate(2640),
  shelf(2800, 1, 160), shelf(2990, 2, 220), shelf(3250, 1, 160), tunnel(3500, 170)
]

export interface Body {
  x: number
  y: number
  vx: number
  vy: number
  ground: boolean
  /** jump was held in the last step */
  held: boolean
  /** steps left in which a press still counts, and in which leaving an edge is forgiven */
  press: number
  edge: number
  /** this jump was already cut short */
  cut: boolean
}

/** 0: the square, which chases. 1: the circle, which runs. */
export type Role = 0 | 1

/** how far ahead of the square the circle starts */
const HEAD_START = 700
export const newBody = (role: Role): Body =>
  ({ x: role === 0 ? 200 : 200 + HEAD_START, y: MAP.floor, vx: 0, vy: 0, ground: true, held: false, press: 0, edge: 0, cut: false })

export const wrap = (x: number) => ((x % MAP.width) + MAP.width) % MAP.width
/** The short way from one x to another, across the ends if that is nearer. */
export const way = (from: number, to: number) => wrap(to - from + MAP.width / 2) - MAP.width / 2

const approach = (v: number, to: number, d: number) => v < to ? Math.min(v + d, to) : Math.max(v - d, to)

/** One step (1/60 s) of one shape. The same body and keys always give the same result. */
export function move(b: Body, keys: number, role: Role): Body {
  const s = SPECS[role]
  let { x, y, vx, vy, press, edge, cut } = b
  const held = (keys & JUMP) !== 0
  const dir = (keys & RIGHT ? 1 : 0) - (keys & LEFT ? 1 : 0)
  vx = approach(vx, dir * s.speed, (b.ground ? s.accel : s.air) * STEP)

  press = held && !b.held ? GRACE : Math.max(0, press - 1)
  edge = b.ground ? GRACE : Math.max(0, edge - 1)
  if (press > 0 && edge > 0) {
    vy = -s.jump
    press = 0
    edge = 0
    cut = false
  }
  if (!held && vy < 0 && !cut) {
    vy *= CUT
    cut = true
  }
  vy = Math.min(vy + GRAVITY * STEP, MAX_FALL)

  const overlaps = (o: Solid) => x + s.w / 2 > o.x && x - s.w / 2 < o.x + o.w

  x += vx * STEP
  for (const o of SOLIDS) {
    if (o.thin || !overlaps(o) || y <= o.y + 0.5 || y - s.h >= o.y + o.h) continue
    x = x < o.x + o.w / 2 ? o.x - s.w / 2 : o.x + o.w + s.w / 2
    vx = 0
  }

  const was = y
  y += vy * STEP
  let ground = false
  for (const o of SOLIDS) {
    if (!overlaps(o)) continue
    if (vy >= 0 && was <= o.y + 0.5 && y >= o.y) {
      y = o.y
      vy = 0
      ground = true
    } else if (!o.thin && vy < 0 && was - s.h >= o.y + o.h && y - s.h < o.y + o.h) {
      y = o.y + o.h + s.h
      vy = 0
    }
  }
  if (y >= MAP.floor) {
    y = MAP.floor
    vy = 0
    ground = true
  }
  return { x: wrap(x), y, vx, vy, ground, held, press, edge, cut }
}

/** Do they touch? A real circle against a square, also where the map's ends meet. */
export function touching(square: { x: number, y: number }, circle: { x: number, y: number }): boolean {
  const half = SPECS[0].w / 2
  const r = SPECS[1].w / 2
  const dx = Math.max(0, Math.abs(way(square.x, circle.x)) - half)
  const dy = Math.max(0, Math.abs((square.y - half) - (circle.y - r)) - half)
  return dx * dx + dy * dy <= r * r
}

export const ROUND = 45_000 // ms the circle has to survive
export const COUNTDOWN = 3000

/** What is kept of a match. Everything else about a running round lives in memory. */
export interface DotsGame {
  round: number
  /** the seat that is the square this round */
  chaser: 0 | 1
  /** by seat */
  score: [number, number]
  /** how the round ended, or null while it hasn't */
  result: { winner: 0 | 1, how: 'touch' | 'time' } | null
  /** ms left, and where both were, when play last stopped */
  left: number
  /** by role */
  bodies: [Body, Body]
}

const fresh = () => ({ result: null, left: ROUND, bodies: [newBody(0), newBody(1)] as [Body, Body] })
export const newGame = (): DotsGame => ({ round: 1, chaser: 0, score: [0, 0], ...fresh() })

export function endRound(game: DotsGame, how: 'touch' | 'time', bodies: [Body, Body], left: number): DotsGame {
  const winner = how === 'touch' ? game.chaser : game.chaser === 0 ? 1 : 0
  return { ...game, result: { winner, how }, bodies, left, score: [game.score[0] + (winner === 0 ? 1 : 0), game.score[1] + (winner === 1 ? 1 : 0)] }
}

/** The next round, roles swapped; the same object while this one isn't over. */
export const nextRound = (game: DotsGame): DotsGame =>
  game.result ? { ...game, ...fresh(), round: game.round + 1, chaser: game.chaser === 0 ? 1 : 0 } : game

export type Phase = 'waiting' | 'countdown' | 'play' | 'over'

export interface DotsView extends DotsGame {
  phase: Phase
  /** ms until this phase ends by itself, when it does */
  ms: number
  /** changes whenever play starts or stops: steps are counted from 1 in each run */
  run: number
}

/** browser to room: the buttons of a few steps; n is the number of the last one */
export interface InputMessage { type: 'input', run: number, n: number, keys: number[] }
export type DotsMessage = InputMessage | { type: 'next' }
/** room to everyone, as soon as an input arrives: where that shape is after its player's step n */
export interface MoveMessage { type: 'move', run: number, role: Role, n: number, body: Body }
/** one place of a shape: ms before the touch (0 or less), x, y */
export type Trail = [ms: number, x: number, y: number][]
/** room to everyone at a catch: the last moments, as the room judged them; by role */
export interface ReplayMessage { type: 'replay', trails: [Trail, Trail] }

export const BATCH = 3 // steps per message: 20 messages a second
const SAVED = 60 // steps a player can have in hand after a hiccup: one second

/** The message if it is well formed, else null. */
export function checkInput(m: Record<string, unknown>, most = LEFT | RIGHT | JUMP): InputMessage | null {
  const { run, n, keys } = m
  if (m.type !== 'input' || !Number.isSafeInteger(run) || !Number.isSafeInteger(n) || !Array.isArray(keys) || !keys.length || keys.length > SAVED) return null
  return keys.every(k => Number.isInteger(k) && k >= 0 && k <= most) ? { type: 'input', run: run as number, n: n as number, keys } : null
}

/** Time is earned: 60 steps a second, so sending faster doesn't move faster. */
export class Allowance {
  private last: number
  private steps = 6 // a few to begin with: a new run starts with no second in hand

  constructor(now: number) {
    this.last = now
  }

  /** how many of these steps may be used at this time (ms) */
  take(wanted: number, now: number): number {
    this.steps = Math.min(SAVED, this.steps + Math.max(0, now - this.last) * 0.06)
    this.last = now
    const given = Math.min(wanted, Math.floor(this.steps))
    this.steps -= given
    return given
  }
}

const MEMORY = 1500 // ms

/** The last moments of both shapes, for the photo finish. */
export class Recorder {
  private trails: [Trail, Trail] = [[], []]

  /** Steps arrive a few at a time: `ago` says how many ms before now this one belongs. */
  add(role: Role, now: number, ago: number, { x, y }: { x: number, y: number }) {
    const trail = this.trails[role]
    const t = Math.max(now - ago, trail.at(-1)?.[0] ?? -Infinity)
    trail.push([t, x, y])
    while (trail.length > 2 && trail[1]![0] < now - MEMORY - 200) trail.shift()
  }

  /** Both trails, counted back from the touch, each ending exactly where the room judged it. */
  finish(now: number): [Trail, Trail] {
    const round = (v: number) => Math.round(v * 10) / 10
    return this.trails.map((trail) => {
      const places = trail.map(([t, x, y]): Trail[number] => [Math.round(t - now), round(x), round(y)])
      const end = places.at(-1)
      if (end) places.push([0, end[1], end[2]])
      return places
    }) as [Trail, Trail]
  }
}

/** Where a trail is at this moment (ms before the touch). */
export function along(trail: Trail, ms: number): { x: number, y: number } {
  const i = trail.findIndex(p => p[0] >= ms)
  const b = trail[i === -1 ? trail.length - 1 : i]!
  const a = trail[Math.max(0, (i === -1 ? trail.length : i) - 1)]!
  const part = b[0] > a[0] ? Math.max(0, Math.min(1, (ms - a[0]) / (b[0] - a[0]))) : 1
  return { x: wrap(a[1] + way(a[1], b[1]) * part), y: a[2] + (b[2] - a[2]) * part }
}
