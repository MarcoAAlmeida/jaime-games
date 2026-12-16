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
/** By role: the square chases (a little faster), the circle runs (turns quicker, fits low gaps). */
export const SPECS: [Spec, Spec] = [
  { w: 44, h: 44, speed: 255, accel: 1300, air: 900, jump: 720 },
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

export const newBody = (role: 0 | 1): Body =>
  ({ x: role === 0 ? 200 : 200 + MAP.width / 2, y: MAP.floor, vx: 0, vy: 0, ground: true, held: false, press: 0, edge: 0, cut: false })

export const wrap = (x: number) => ((x % MAP.width) + MAP.width) % MAP.width
/** The short way from one x to another, across the ends if that is nearer. */
export const way = (from: number, to: number) => wrap(to - from + MAP.width / 2) - MAP.width / 2

const approach = (v: number, to: number, d: number) => v < to ? Math.min(v + d, to) : Math.max(v - d, to)

/** One step (1/60 s) of one shape. The same body and keys always give the same result. */
export function move(b: Body, keys: number, role: 0 | 1): Body {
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

/** browser to room: the buttons of a few steps; n is the number of the last one */
export interface InputMessage { type: 'input', n: number, keys: number[] }
/** room to everyone, as soon as an input arrives: where that player is after their step n */
export interface MoveMessage { type: 'move', seat: 0 | 1, n: number, body: Body }

export interface DotsView { bodies: [Body, Body] }

export const BATCH = 3 // steps per message: 20 messages a second
const SAVED = 60 // steps a player can have in hand after a hiccup: one second

/** The message if it is well formed, else null. */
export function checkInput(m: Record<string, unknown>): InputMessage | null {
  const { n, keys } = m
  if (m.type !== 'input' || !Number.isSafeInteger(n) || !Array.isArray(keys) || !keys.length || keys.length > SAVED) return null
  return keys.every(k => Number.isInteger(k) && k >= 0 && k <= 7) ? { type: 'input', n: n as number, keys } : null
}

/** Time is earned: 60 steps a second, so sending faster doesn't move faster. */
export class Allowance {
  private steps = SAVED
  constructor(private last: number) {}

  /** how many of these steps may be used at this time (ms) */
  take(wanted: number, now: number): number {
    this.steps = Math.min(SAVED, this.steps + Math.max(0, now - this.last) * 0.06)
    this.last = now
    const given = Math.min(wanted, Math.floor(this.steps))
    this.steps -= given
    return given
  }
}
