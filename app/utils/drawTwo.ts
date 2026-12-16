// Draws Two Dots Drop, with the same big pixels and pieces as Dots Drop. Only reads.
import { DROP, SIZE, WIDTH } from '#shared/drop'
import { FINISH, type Racer, type Shaft } from '#shared/two-drop'

export interface TwoScene {
  shaft: Shaft
  taken: number[]
  racers: [Racer, Racer]
  /** where to draw them, between two steps */
  at: [Place, Place]
  /** whom the view follows, and who you are */
  follow: 0 | 1
  you: 0 | 1 | null
  height: number
  lava: number
  /** steps, for things that blink and flicker */
  t: number
  count?: number
}

const even = (n: number) => Math.round(n / 2) * 2

export function drawTwo(c: CanvasRenderingContext2D, { shaft, taken, racers, at, follow, you, height, lava, t, count }: TwoScene) {
  c.setTransform(0.5, 0, 0, 0.5, 0, 0)
  c.fillStyle = '#000'
  c.fillRect(0, 0, WIDTH, height)
  const top = even(at[follow].y - height * EYE)
  const seen = (from: number, to: number) => to > top && from < top + height
  drawWalls(c, top, height)

  // the line: a chequered band
  if (seen(FINISH, FINISH + 40)) {
    for (let i = 0; i < WIDTH / 20; i++) {
      for (const row of [0, 1]) {
        c.fillStyle = (i + row) % 2 ? '#fff' : '#3f3f46'
        c.fillRect(i * 20, FINISH - top + row * 20, 20, 20)
      }
    }
  }
  for (const row of shaft.rows) {
    if (!seen(row.y, row.y + 14)) continue
    c.fillStyle = '#a855f7'
    for (const [a, b] of row.solid) c.fillRect(even(a), even(row.y) - top, even(b - a), 14)
  }
  // spikes: white teeth on a red strip, unlike anything else here
  for (const s of shaft.spikes) {
    if (!seen(s.from, s.to)) continue
    const x = s.side < 0 ? 0 : WIDTH
    c.fillStyle = '#ef4444'
    c.fillRect(s.side < 0 ? 0 : WIDTH - 8, even(s.from) - top, 8, even(s.to - s.from))
    c.fillStyle = '#fff'
    for (let y = even(s.from); y + 16 <= s.to; y += 20) {
      for (let i = 0; i < 4; i++) {
        const long = 20 - i * 5
        for (const dy of [6 - i * 2, 8 + i * 2]) c.fillRect(s.side < 0 ? x + 8 : x - 8 - (14 - Math.abs(20 - long) * 0.7), y - top + dy, even(14 - i * 3.5), 2)
      }
    }
  }
  shaft.cells.forEach((cell, i) => {
    if (!taken.includes(i) && seen(cell.y - 12, cell.y + 12)) drawCell(c, cell.x, cell.y - top, t)
  })

  // you on top of the other one
  for (const seat of you === 0 ? [1, 0] as const : [0, 1] as const) {
    const racer = racers[seat]
    const x = even(at[seat].x)
    const y = even(at[seat].y) - top
    if (y < -80 || y > height + 120) continue
    const flame = racer.kicked < 14 ? 1 : racer.burning ? 0.3 + 0.6 * racer.fuel : 0
    if (flame) fire(c, x, y, flame)
    c.save()
    c.translate(x, y - SIZE / 2)
    if (racer.tumble) c.rotate(Math.floor(t / 4) * Math.PI / 4)
    if (racer.protected) c.globalAlpha = 0.55
    const full = even((SIZE - 8) * (1 - racer.fuel)) // where the fuel begins
    for (let row = 0; row < SIZE; row += 2) {
      // seat 1 is the circle
      const half = seat === 0 ? SIZE / 2 : even(Math.sqrt(Math.max(0, (SIZE / 2) ** 2 - (row + 1 - SIZE / 2) ** 2)))
      c.fillStyle = racer.stun ? '#71717a' : COLORS[seat]
      c.fillRect(-half, row - SIZE / 2, half * 2, 2)
      if (row >= 4 && row < 4 + full && half > 4) {
        c.fillStyle = '#18181b'
        c.fillRect(-half + 4, row - SIZE / 2, half * 2 - 8, 2)
      }
    }
    c.restore()
    if (racer.stun) {
      // small squares going round its head
      c.fillStyle = '#fde047'
      for (let i = 0; i < 3; i++) {
        const angle = t / 10 + i * 2.1
        c.fillRect(even(x + Math.cos(angle) * 26) - 3, even(y - SIZE - 12 + Math.sin(angle) * 6) - 3, 6, 6)
      }
    } else if (seat === you && !racer.tumble && (racer.ground || racer.vy <= DROP.safe)) {
      // slow enough to land: white corners
      c.fillStyle = '#fff'
      for (const dx of [-1, 1]) {
        for (const dy of [0, 1]) {
          const cx = x + dx * (SIZE / 2 + 4)
          const cy = y - dy * (SIZE + 4)
          c.fillRect(cx - 2, cy + (dy ? 0 : -8), 4, 12)
          c.fillRect(dx < 0 ? cx - 2 : cx - 10, cy + (dy ? 0 : 0), 12, 4)
        }
      }
    }
  }
  drawLava(c, even(lava) - top, t)
  if (count) digits(c, String(count), WIDTH / 2 - 36, height * 0.45, 24, '#fff')
}
