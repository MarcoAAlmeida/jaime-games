// Two thumbs for Dotrioska: the left one moves you and works the helicopter, the right one shoots
// on a tap and leaves dynamite on a swipe down. Pure, like shared/swipes.ts.
import { LEFT, RIGHT } from './dots-chase'
import { BURN } from './drop'
import { HOP, LEAVE } from './leaps'
import { Swipes } from './swipes'

export const PILOT = {
  dead: 10, // px from the middle of the stick before it steers
  reach: 28, // the middle follows the thumb, never further behind than this: turning round is quick
  push: 20, // px up for the helicopter, and down again to stop it
  still: 9 // steps a thumb rests where it landed before the helicopter starts
}

export class Pilot extends Swipes {
  fly = false
  private middle = 0
  private edge = 0 // the lowest point while walking, the highest while flying
  private rest = 0 // steps since the thumb landed, while it hasn't moved

  override down(id: number, x: number, y: number, t: number, width: number) {
    const before = this.steer
    super.down(id, x, y, t, width)
    if (this.steer === before) return
    this.middle = x
    this.edge = y
    this.rest = 1
  }

  override move(id: number, x: number, y: number, t: number) {
    const s = this.steer
    if (s?.id !== id) return super.move(id, x, y, t)
    s.x = x
    s.y = y
    this.middle = Math.min(x + PILOT.reach, Math.max(x - PILOT.reach, this.middle))
    const off = x - this.middle
    this.dir = Math.abs(off) < PILOT.dead ? 0 : off > 0 ? 1 : -1
    if (this.dir) this.rest = 0
    this.edge = this.fly ? Math.min(this.edge, y) : Math.max(this.edge, y)
    if (Math.abs(y - this.edge) < PILOT.push) return
    this.fly = !this.fly
    this.edge = y
    this.rest = 0
  }

  override up(id: number) {
    if (this.steer?.id === id) this.fly = false
    super.up(id)
  }

  override release() {
    super.release()
    this.fly = false
  }

  override next(): number {
    if (this.steer && this.rest && !this.fly && ++this.rest > PILOT.still) {
      this.fly = true
      this.rest = 0
      this.edge = this.steer.y
    }
    const shots = super.next() & (HOP | LEAVE)
    return (this.dir < 0 ? LEFT : this.dir > 0 ? RIGHT : 0) | (this.fly ? BURN : 0) | shots
  }
}
