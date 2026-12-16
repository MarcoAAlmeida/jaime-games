// Movement with up to three jumps: from the ground, once more in the air, and off a wall.
// For the game after Dots Chase, which keeps its own rules. Pure, in steps of 1/60 s, like those.
import { LEFT, MAP, RIGHT, type Solid, SPECS, STEP, wrap } from './dots-chase'

/** Signals that last one step: a jump, and "make the jump I just started a high one". */
export const HOP = 4
export const BOOST = 8
/** A swipe down; only Two Dots Drop uses it. */
export const LEAVE = 32

export const LEAP = {
  hop: 540, // a tap: about 73 px high, clears a crate
  high: 850, // a swipe: about 180 px, however late in the hop it comes
  wall: 780, // off a wall: up...
  kick: 300, // ...and away from it
  locked: 9, // steps in which steering can't cancel the kick
  late: 14, // steps after a hop in which a swipe still makes it high
  grace: 6, // steps: a jump still counts this long after an edge or wall, or before landing
  rocket: 16, // steps the flame burns after a high or mid-air jump
  slide: 240 // falling speed while pushing against a wall
}
const GRAVITY = 2000
const MAX_FALL = 900
const { w: W, h: H, speed: SPEED, accel: ACCEL, air: AIR } = SPECS[0]

export interface Leaper {
  x: number
  y: number
  vx: number
  vy: number
  ground: boolean
  /** steps left: a waiting jump, the edge just left, the wall just touched, the kick, the boost */
  press: number
  edge: number
  wall: number
  locked: number
  boost: number
  /** where that wall is: -1 left, 1 right */
  side: -1 | 0 | 1
  /** height at which the last jump began */
  from: number
  /** steps left of the flame */
  rocket: number
  /** a waiting jump is to be a high one */
  high: boolean
  /** jumps still to be had before landing */
  second: boolean
  third: boolean
  /** the last jump, for drawing and tests */
  last: '' | 'ground' | 'air' | 'wall'
}

export const newLeaper = (x: number): Leaper =>
  ({ x, y: MAP.floor, vx: 0, vy: 0, ground: true, press: 0, edge: 0, wall: 0, locked: 0, boost: 0, side: 0, from: MAP.floor, rocket: 0, high: false, second: true, third: true, last: '' })

const approach = (v: number, to: number, d: number) => v < to ? Math.min(v + d, to) : Math.max(v - d, to)

export function leap(before: Leaper, keys: number, solids: Solid[]): Leaper {
  const b = { ...before }
  const dir = (keys & RIGHT ? 1 : 0) - (keys & LEFT ? 1 : 0)
  const less = (n: number) => Math.max(0, n - 1)

  if (b.locked > 0) b.locked--
  else b.vx = approach(b.vx, dir * SPEED, (b.ground ? ACCEL : AIR) * STEP)

  b.edge = b.ground ? LEAP.grace : less(b.edge)
  b.wall = less(b.wall)
  b.boost = less(b.boost)
  b.rocket = less(b.rocket)
  if (b.ground) b.second = b.third = true

  if (keys & HOP) {
    b.press = LEAP.grace
    b.high = false
  } else b.press = less(b.press)
  if (keys & BOOST) {
    if (b.press > 0) b.high = true
    else if (b.boost > 0) {
      // just enough to end up as high as a jump that was high from the start
      const left = LEAP.high ** 2 / (2 * GRAVITY) - (b.from - b.y)
      b.vy = Math.min(b.vy, -Math.sqrt(2 * GRAVITY * Math.max(0, left)))
      b.rocket = LEAP.rocket
      b.boost = 0
    }
  }

  const jump = (last: Leaper['last'], up: number) => {
    b.vy = -(b.high ? Math.max(up, LEAP.high) : up)
    b.from = b.y
    b.rocket = b.high || last === 'air' ? LEAP.rocket : 0
    b.boost = b.high || last === 'wall' ? 0 : LEAP.late
    b.press = b.edge = b.wall = 0
    b.high = false
    b.last = last
  }
  if (b.press > 0) {
    if (b.edge > 0) jump('ground', LEAP.hop)
    else if (b.wall > 0 && b.third) {
      b.third = false
      b.vx = -b.side * LEAP.kick
      b.locked = LEAP.locked
      jump('wall', LEAP.wall)
    } else if (b.second) {
      b.second = false
      jump('air', LEAP.hop)
    }
  }
  b.vy = Math.min(b.vy + GRAVITY * STEP, MAX_FALL)
  if (b.wall > 0 && dir === b.side && b.vy > LEAP.slide) b.vy = LEAP.slide

  const overlaps = (o: Solid) => b.x + W / 2 > o.x && b.x - W / 2 < o.x + o.w
  b.x += b.vx * STEP
  for (const o of solids) {
    if (o.thin || !overlaps(o) || b.y <= o.y + 0.5 || b.y - H >= o.y + o.h) continue
    const right = b.x < o.x + o.w / 2 // the wall is on our right
    b.x = right ? o.x - W / 2 : o.x + o.w + W / 2
    b.vx = 0
    b.side = right ? 1 : -1
    b.wall = LEAP.grace
  }

  const was = b.y
  b.y += b.vy * STEP
  b.ground = false
  for (const o of solids) {
    if (!overlaps(o)) continue
    if (b.vy >= 0 && was <= o.y + 0.5 && b.y >= o.y) {
      b.y = o.y
      b.vy = 0
      b.ground = true
    } else if (!o.thin && b.vy < 0 && was - H >= o.y + o.h && b.y - H < o.y + o.h) {
      b.y = o.y + o.h + H
      b.vy = 0
    }
  }
  if (b.y >= MAP.floor) {
    b.y = MAP.floor
    b.vy = 0
    b.ground = true
  }
  if (b.ground) b.wall = 0
  b.x = wrap(b.x)
  return b
}

const block = (x: number, h: number, w = 48): Solid => ({ x, y: MAP.floor - h, w, h })
const ledge = (x: number, h: number, w: number): Solid => ({ x, y: MAP.floor - h, w, h: 12, thin: true })
/** To practise on: crates for a hop, shelves for a high jump, then ledges for two and three jumps. */
export const PRACTICE: Solid[] = [
  block(420, 50), block(620, 50), ledge(760, 140, 160),
  ledge(1060, 290, 160), block(1400, 240),
  ledge(1640, 140, 140), ledge(1860, 290, 140),
  ledge(2140, 430, 150), block(2390, 380), // off the wall, back to the high ledge
  block(2640, 50), ledge(2780, 290, 180), block(3080, 380), ledge(3210, 430, 150), block(3500, 140)
]
/** how far above y = 0 the practice map goes */
export const SKY = 200
