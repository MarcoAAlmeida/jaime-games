// The browser's side of playing online: your own shape moves at once, the other one smoothly.
import { STEP, way, wrap } from './dots-chase'

const SMOOTH = 0.1 // seconds in which a correction fades
const JUMPY = 200 // px: further than this, go there at once

/** Your own shape: moves with your buttons now, and is put right when the room answers. */
export class Predicted<Body extends { x: number, y: number }> {
  private before: Body
  private offset = { x: 0, y: 0 }
  private pending: { n: number, keys: number }[] = []
  n = 0

  body: Body
  private move: (body: Body, keys: number) => Body
  private round: (x: number) => number

  /** `move` is one step of the game; `round` keeps x on a map that has no ends */
  constructor(body: Body, move: (body: Body, keys: number) => Body, round = wrap) {
    this.body = this.before = body
    this.move = move
    this.round = round
  }

  step(keys: number) {
    this.n++
    this.before = this.body
    this.body = this.move(this.body, keys)
    this.pending.push({ n: this.n, keys })
    if (this.pending.length > 300) this.pending.shift() // five seconds without an answer
    const fade = 1 - STEP / SMOOTH
    this.offset = { x: this.offset.x * fade, y: this.offset.y * fade }
  }

  /** The room says where we are after step n. Returns how far off we were, in px. */
  confirm(n: number, truth: Body): number {
    this.pending = this.pending.filter(p => p.n > n)
    const guess = this.body
    let before = truth
    let body = truth
    for (const p of this.pending) {
      before = body
      body = this.move(body, p.keys)
    }
    const dx = way(guess.x, body.x)
    const dy = body.y - guess.y
    const off = Math.hypot(dx, dy)
    this.body = body
    if (off < 0.01) return 0
    this.before = this.pending.length ? before : body
    this.offset = off > JUMPY ? { x: 0, y: 0 } : { x: this.offset.x - dx, y: this.offset.y - dy }
    return off
  }

  /** Where to draw it: `part` (0 to 1) of the way from the last step to this one. */
  at(part: number) {
    const { before: a, body: b } = this
    return { x: this.round(a.x + way(a.x, b.x) * part + this.offset.x), y: a.y + (b.y - a.y) * part + this.offset.y }
  }
}

interface Sample { n: number, x: number, y: number }

/**
 * The other shape, drawn a little in the past, between places we already know. Counted in its
 * owner's steps, so messages arriving unevenly don't make it uneven. Waits longer on bad networks.
 */
export class Playback {
  private samples: Sample[] = []
  private now = 0
  private spare = 6 // steps to stay behind the newest
  private lead = 6 // how far behind we really are, smoothed
  /** times it ran out of known places and had to stand still */
  gaps = 0
  private dry = false

  constructor(private still: { x: number, y: number }) {}

  get behind() {
    return this.lead * STEP * 1000
  }

  push(n: number, { x, y }: { x: number, y: number }) {
    const newest = this.samples.at(-1)
    // the first place, or its owner reconnected and counts from the start again
    if (!newest || n <= newest.n || n - newest.n > 120) {
      this.samples = [{ n, x, y }]
      this.now = n - this.spare
      this.lead = this.spare
      this.dry = false
      return
    }
    if (this.dry) {
      this.gaps++
      this.spare = Math.min(24, this.spare + 2)
      this.dry = false
    }
    this.samples.push({ n, x, y })
    this.lead += (n - this.now - this.lead) * 0.15
  }

  /** Moves on by dt seconds and says where to draw it. */
  frame(dt: number) {
    const newest = this.samples.at(-1)
    if (!newest) return this.still
    this.spare = Math.max(6, this.spare - dt * 0.2)
    const error = this.lead - this.spare
    if (newest.n - this.now > 90) this.now = newest.n - this.spare // far behind: catch up at once
    const speed = 1 + Math.max(-0.1, Math.min(0.25, error * 0.03))
    this.now += dt / STEP * speed
    this.lead += dt / STEP * (1 - speed) // what this speed is expected to do to it
    if (this.now >= newest.n) {
      this.now = newest.n
      this.dry = true
    }
    while (this.samples.length > 2 && this.samples[1]!.n <= this.now) this.samples.shift()
    const [a, b = a] = this.samples as [Sample, Sample?]
    const part = b.n === a.n ? 1 : Math.max(0, Math.min(1, (this.now - a.n) / (b.n - a.n)))
    const dx = way(a.x, b.x)
    this.still = Math.abs(dx) > 200 ? b : { x: wrap(a.x + dx * part), y: a.y + (b.y - a.y) * part }
    return this.still
  }
}
