// Draws Dotrioska's mine on a small canvas that is then enlarged, like the other dot games.
// Only reads; never changes the game.
import { LENGTH, type Mine, MINE, SEEN, SIZE, TILE } from '#shared/dotrioska'

export interface MineScene {
  mine: Mine
  /** where the square is between two steps */
  at: Place
  /** left edge of the view */
  left: number
  /** recent blasts; age from 0 to 1 */
  blasts: { x: number, y: number, age: number }[]
}
const even = (n: number) => Math.round(n / 2) * 2
/** the view keeps you in the middle, and stops at both ends */
export const viewFrom = (x: number) => Math.min(LENGTH - SEEN.width, Math.max(0, x - SEEN.width / 2))

export function drawMine(c: CanvasRenderingContext2D, { mine, at, left: from, blasts }: MineScene) {
  c.setTransform(0.5, 0, 0, 0.5, 0, 0)
  c.fillStyle = '#000'
  c.fillRect(0, 0, SEEN.width, SEEN.height)
  const left = even(from)
  const t = mine.t
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color
    c.fillRect(even(x) - left, even(y), even(w), even(h))
  }

  for (let row = 0; row < mine.tiles.length; row++) {
    for (let col = Math.floor(left / TILE); col * TILE < left + SEEN.width; col++) {
      const x = col * TILE
      const y = row * TILE
      const kind = mine.tile(col, row)
      const open = (dx: number, dy: number) => !'#'.includes(mine.tile(col + dx, row + dy))
      if (kind === '#') {
        box('#1e1b4b', x, y, TILE, TILE)
        if ((col * 7 + row * 5) % 4 === 0) box('#312e81', x + 12, y + 14, 12, 8)
        // painted edges, like the rim of a wooden doll
        if (row > 0 && open(0, -1)) {
          box('#a855f7', x, y, TILE, 8)
          for (const dx of [4, 24]) box('#fde047', x + dx, y + 2, 8, 4)
        }
        if (row < 9 && open(0, 1)) box('#6d28d9', x, y + TILE - 6, TILE, 6)
        if (open(-1, 0) && col > 0) box('#6d28d9', x, y, 6, TILE)
        if (open(1, 0)) box('#6d28d9', x + TILE - 6, y, 6, TILE)
      } else if (kind === '%') {
        // loose bricks: this is where dynamite goes
        for (let i = 0; i < 4; i++) {
          box('#d4d4d8', x + (i % 2 ? 0 : 2), y + i * 10 + 1, i % 2 ? 16 : 24, 8)
          box('#a1a1aa', x + (i % 2 ? 20 : 30), y + i * 10 + 1, i % 2 ? 18 : 8, 8)
        }
      } else if (kind === '~') {
        box('#dc2626', x, y + 12, TILE, TILE - 12)
        for (let i = 0; i < TILE; i += 10) {
          const wave = Math.sin((x + i) / 18 + t / 20) * 4
          box('#f97316', x + i, y + 10 + wave, 10, 12)
          box('#fde047', x + i, y + 8 + wave, 10, 4)
        }
      }
    }
  }

  mine.lamps.forEach((s, i) => {
    const on = i < mine.lit
    box('#71717a', s.x - 2, s.y - 36, 4, 36)
    box(on ? '#fde047' : '#3f3f46', s.x - 8, s.y - 48, 16, 14)
    if (on) box('#fff', s.x - 4, s.y - 44, 8, 6)
  })

  // the lost dot, waving until you come
  if (mine.over !== 'saved') {
    const y = mine.dot.y - 4 - Math.abs(Math.sin(t / 14)) * 10
    disc(c, mine.dot.x - left, y - 12, 12, '#22d3ee')
    box('#000', mine.dot.x - 6, y - 16, 4, 6)
    box('#000', mine.dot.x + 2, y - 16, 4, 6)
  }

  for (const b of mine.bats) {
    const up = t % 20 < 10 ? -8 : 4
    const y = b.y - TILE / 2
    box('#ec4899', b.x - 8, y - 8, 16, 16)
    box('#be185d', b.x - 22, y + up, 14, 6)
    box('#be185d', b.x + 8, y + up, 14, 6)
    box('#fff', b.x - 6, y - 4, 4, 4)
    box('#fff', b.x + 2, y - 4, 4, 4)
  }
  for (const b of mine.bombs) {
    box('#dc2626', b.x - 5, b.y - 24, 10, 24)
    box('#fff', b.x - 5, b.y - 16, 10, 4)
    const long = (b.at - t) / MINE.fuse * 18
    box('#d4d4d8', b.x - 1, b.y - 24 - long, 2, long)
    box(t % 10 < 5 ? '#fde047' : '#f97316', b.x - 4, b.y - 30 - long, 8, 8)
  }
  if (mine.beam.left) {
    const { x, to, y } = mine.beam
    box('#ef4444', Math.min(x, to), y - 4, Math.abs(to - x), 6)
    box('#fff', Math.min(x, to), y - 2, Math.abs(to - x), 2)
  }

  if (!mine.lost && mine.over !== 'lives') {
    const { x, y } = at
    // the pack: a mast and a blade that turns
    const blade = mine.flying ? [44, 28, 12, 28][t >> 1 & 3]! : 36
    box('#a1a1aa', x - 2, y - SIZE - 8, 4, 8)
    box('#e4e4e7', x - blade / 2, y - SIZE - 12, blade, 4)
    box('#f97316', x - SIZE / 2, y - SIZE, SIZE, SIZE)
    box('#431407', x - SIZE / 2, y - SIZE + 6, SIZE, 4) // helmet
    box('#fde047', x + mine.face * 12 - 4, y - SIZE + 4, 8, 8) // lamp
    box('#fff', x + mine.face * 6 - 3, y - 18, 6, 8) // eye
    if (mine.ground && Math.abs(mine.vx) > 20) box('#000', x - 4 + (t >> 2 & 1) * 8 - 4, y - 4, 8, 4) // steps
  } else {
    const age = mine.lost ? 1 - mine.lost / MINE.lost : 1
    for (let i = 0; i < 12 && age < 1; i++) {
      const size = (1 - age) * 12
      box(i % 2 ? '#fff' : '#f97316', mine.x + Math.cos(i * 0.52) * age * 90 - size / 2, mine.y - 16 + Math.sin(i * 0.52) * age * 90, size, size)
    }
  }

  for (const b of blasts) {
    for (let i = 0; i < 28; i++) {
      const far = b.age ** 0.6 * MINE.deadly * (0.5 + i % 4 * 0.2)
      const size = (1 - b.age) * (10 + i % 3 * 6)
      box(['#fde047', '#f97316', '#ef4444', '#d4d4d8'][i % 4]!, b.x + Math.cos(i / 28 * 6.283) * far - size / 2, b.y + Math.sin(i / 28 * 6.283) * far - size / 2, size, size)
    }
  }
}

/** a circle of big pixels */
function disc(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  for (let dy = -r; dy < r; dy += 2) {
    const half = even(Math.sqrt(r * r - (dy + 1) ** 2))
    c.fillRect(even(x) - half, even(y) + dy, half * 2, 2)
  }
}
