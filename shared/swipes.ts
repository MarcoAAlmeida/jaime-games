// Thumbs to signals: the left half of the screen steers, the right half jumps. Pure, so it can be
// tested and tuned without a phone. Distances are CSS px (about the same size on every phone).
import { LEFT, RIGHT } from './dots-chase'
import { BOOST, HOP, LEAVE } from './leaps'

export const TUNING = {
  start: 10, // from where the thumb landed, to start running
  turn: 16, // back from the furthest point, to turn round
  rise: 18, // upwards...
  within: 150, // ...in at most this many ms, for a high jump
  fall: 12, // down from the highest point: ready to swipe again
  grow: 200 // ms after landing in which a swipe makes the same jump higher; later it is a new jump
}

export class Swipes {
  dir: -1 | 0 | 1 = 0
  steer: { id: number, x: number, y: number, far: number, swiped: boolean } | null = null
  jump: { id: number, x: number, y: number, at: number, top: number, on: boolean, swipes: number, left: boolean, trail: { t: number, y: number }[] } | null = null
  private signals: number[] = []

  /** A thumb landing on the right is a hop at once: waiting to see whether it's a tap would be felt. */
  down(id: number, x: number, y: number, t: number, width: number) {
    if (x < width / 2) {
      if (!this.steer) this.steer = { id, x, y, far: x, swiped: false }
    } else if (!this.jump) {
      this.jump = { id, x, y, at: t, top: y, on: false, swipes: 0, left: false, trail: [{ t, y }] }
      this.signals.push(HOP)
    }
  }

  move(id: number, x: number, y: number, t: number) {
    const s = this.steer
    if (s?.id === id) {
      s.x = x
      s.y = y
      if (!s.swiped) {
        if (Math.abs(x - s.far) < TUNING.start) return
        s.swiped = true
        this.dir = x > s.far ? 1 : -1
        s.far = x
      } else if ((x - s.far) * this.dir > 0) {
        s.far = x
      } else if (Math.abs(x - s.far) >= TUNING.turn) {
        this.dir = this.dir === 1 ? -1 : 1
        s.far = x
      }
    }
    const j = this.jump
    if (j?.id === id) {
      j.x = x
      j.y = y
      if (j.on) {
        j.top = Math.min(j.top, y)
        if (y - j.top < TUNING.fall) return
        j.on = false
        j.trail = []
      }
      j.trail = [...j.trail.filter(p => p.t >= t - TUNING.within), { t, y }]
      // down, but only as the first thing a touch does: later it is the way back for another swipe up
      if (!j.swipes && !j.left && y - Math.min(...j.trail.map(p => p.y)) >= TUNING.rise) {
        j.left = true
        this.signals.push(LEAVE)
      }
      if (Math.max(...j.trail.map(p => p.y)) - y < TUNING.rise) return
      j.on = true
      j.top = y
      this.signals.push(j.swipes === 0 && t - j.at <= TUNING.grow ? BOOST : HOP | BOOST)
      j.swipes++
    }
  }

  up(id: number) {
    if (this.steer?.id === id) {
      this.steer = null
      this.dir = 0
    }
    if (this.jump?.id === id) this.jump = null
  }

  /** The phone took the touches away, or the page lost focus. */
  release() {
    this.steer = null
    this.jump = null
    this.dir = 0
    this.signals = []
  }

  /** What to do in the next step. Every jump is given out once, however quick the thumb was. */
  next(): number {
    return (this.dir === -1 ? LEFT : this.dir === 1 ? RIGHT : 0) | (this.signals.shift() ?? 0)
  }
}
