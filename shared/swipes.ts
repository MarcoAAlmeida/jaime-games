// Thumbs to buttons: the left half of the screen steers, the right half jumps. Pure, so it can be
// tested and tuned without a phone. Distances are CSS px (about the same size on every phone).
import { JUMP, LEFT, RIGHT } from './dots-chase'

export const TUNING = {
  start: 10, // from where the thumb landed, to start running
  turn: 16, // back from the furthest point, to turn round
  rise: 18, // upwards...
  within: 150, // ...in at most this many ms, to jump
  fall: 12, // down from the highest point: ready to jump again
  flick: 167, // ms a jump is held at least: a quick flick still clears a shelf
  tap: 250 // ms: a touch this short that didn't swipe is a tap
}

/** hold: run while the thumb is down. keep: run until the next swipe; a tap stops. */
export type RunMode = 'hold' | 'keep'

export class Swipes {
  mode: RunMode = 'hold'
  dir: -1 | 0 | 1 = 0
  steer: { id: number, x: number, y: number, far: number, at: number, swiped: boolean } | null = null
  jump: { id: number, x: number, y: number, top: number, on: boolean, jumped: boolean, trail: { t: number, y: number }[], low: number, rose: number } | null = null
  private jumpUntil = 0
  private fresh = false // a jump nobody has read yet
  /** for tuning: how long the last swipe took to become a jump, and swipes up that didn't */
  took = 0
  missed = 0

  down(id: number, x: number, y: number, t: number, width: number) {
    if (x < width / 2) {
      if (!this.steer) this.steer = { id, x, y, far: x, at: t, swiped: false }
    } else if (!this.jump) {
      this.jump = { id, x, y, top: y, on: false, jumped: false, trail: [{ t, y }], low: y, rose: 0 }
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
      // the latest of the lowest points: where this swipe began
      const from = j.trail.reduce((low, p) => p.y >= low.y ? p : low)
      j.low = Math.max(j.low, y)
      j.rose = Math.max(j.rose, j.low - y)
      if (from.y - y < TUNING.rise) return
      j.on = true
      j.jumped = true
      j.top = y
      this.took = t - from.t
      this.fresh = true
      this.jumpUntil = t + TUNING.flick
    }
  }

  up(id: number, t: number) {
    if (this.steer?.id === id) {
      const tapped = !this.steer.swiped && t - this.steer.at < TUNING.tap
      if (this.mode === 'hold' || tapped) this.dir = 0
      this.steer = null
    }
    if (this.jump?.id === id) {
      if (!this.jump.jumped && this.jump.rose >= TUNING.start) this.missed++
      this.jump = null
    }
  }

  /** The phone took the touches away, or the page lost focus. */
  release() {
    this.steer = null
    this.jump = null
    this.dir = 0
    this.jumpUntil = 0
    this.fresh = false
  }

  /** The buttons held now. A flick too quick to be seen held still counts once. */
  keys(t: number): number {
    const jump = this.fresh || this.jump?.on || t < this.jumpUntil
    this.fresh = false
    return (this.dir === -1 ? LEFT : this.dir === 1 ? RIGHT : 0) | (jump ? JUMP : 0)
  }
}
