// Draws Dotrioska's mine on a small canvas that is then enlarged, like the other dot games.
// Only reads; never changes the game.
import { HEIGHT, LENGTH, type Mine, MINE, SEEN, SIZE, TILE } from '#shared/dotrioska'

export interface MineScene {
  mine: Mine
  /** where the square is between two steps */
  at: Place
  /** top left corner of the view */
  view: Place
  /** recent blasts; age from 0 to 1 */
  blasts: { x: number, y: number, age: number }[]
}
const even = (n: number) => Math.round(n / 2) * 2
/** a key and its door have the same colour */
export const KEYS: Record<string, string> = { Y: '#fde047', C: '#22d3ee' }
/** the view keeps you in the middle, and stops at the edges of the mine */
export const viewOf = ({ x, y }: Place): Place => ({
  x: Math.min(LENGTH - SEEN.width, Math.max(0, x - SEEN.width / 2)),
  y: Math.min(HEIGHT - SEEN.height, Math.max(0, y - SIZE / 2 - SEEN.height / 2))
})

export function drawMine(c: CanvasRenderingContext2D, { mine, at, view, blasts }: MineScene) {
  c.setTransform(0.5, 0, 0, 0.5, 0, 0)
  c.fillStyle = '#000'
  c.fillRect(0, 0, SEEN.width, SEEN.height)
  const left = even(view.x)
  const top = even(view.y)
  const t = mine.t
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color
    c.fillRect(even(x) - left, even(y) - top, even(w), even(h))
  }

  for (let row = Math.floor(top / TILE); row * TILE < top + SEEN.height; row++) {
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
        if (open(0, 1)) box('#6d28d9', x, y + TILE - 6, TILE, 6)
        if (open(-1, 0) && col > 0) box('#6d28d9', x, y, 6, TILE)
        if (open(1, 0)) box('#6d28d9', x + TILE - 6, y, 6, TILE)
      } else if (kind === '%') {
        // loose bricks: this is where dynamite goes
        for (let i = 0; i < 4; i++) {
          box('#d4d4d8', x + (i % 2 ? 0 : 2), y + i * 10 + 1, i % 2 ? 16 : 24, 8)
          box('#a1a1aa', x + (i % 2 ? 20 : 30), y + i * 10 + 1, i % 2 ? 18 : 8, 8)
        }
      } else if (kind === '=' || kind === 'g') {
        // bars: you see what is behind them
        const color = kind === 'g' ? '#ca8a04' : '#52525b'
        const flat = '=g'.includes(mine.tile(col - 1, row)) && '=g'.includes(mine.tile(col + 1, row))
        for (const d of [4, 18, 32]) box(color, x + d, y, 4, TILE)
        if (flat || kind === 'g') box(color, x, y + 18, TILE, 4)
      } else if (kind === 'Y' || kind === 'C') {
        box(KEYS[kind]!, x + 4, y, 32, TILE)
        box('#000', x + 8, y + 4, 24, TILE - 8)
        box(KEYS[kind]!, x + 16, y + 12, 8, 8)
        box(KEYS[kind]!, x + 18, y + 20, 4, 8)
      } else if (kind === 'E') {
        // the big shaft: arrows falling away
        const fall = (t * 1.2 + row * TILE) % TILE
        c.save()
        c.beginPath()
        c.rect(x - left, y - top, TILE, TILE)
        c.clip()
        for (const d of [fall - TILE, fall]) {
          box('#22c55e', x + 8, y + d + 8, 8, 6)
          box('#22c55e', x + 16, y + d + 14, 8, 6)
          box('#22c55e', x + 24, y + d + 8, 8, 6)
        }
        c.restore()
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

  for (const s of mine.lamps) {
    const on = s === mine.lamp
    box('#71717a', s.x - 2, s.y - 36, 4, 36)
    box(on ? '#fde047' : '#3f3f46', s.x - 8, s.y - 48, 16, 14)
    if (on) box('#fff', s.x - 4, s.y - 44, 8, 6)
  }

  for (const p of mine.cells) drawCell(c, p.x - left, p.y - 18 - top, t)
  for (const k of mine.keys) {
    const y = k.y - 20 + Math.sin(t / 16) * 4
    key(box, KEYS[k.opens]!, k.x, y)
    if (t % 90 < 8) box('#fff', k.x + 10, y - 12, 4, 4)
  }

  for (const f of mine.foes) {
    const y = f.y - TILE / 2
    const side = Math.sign(mine.x - f.x) || 1
    if (f.kind === 'bat') {
      const up = t % 20 < 10 ? -8 : 4
      box('#ec4899', f.x - 8, y - 8, 16, 16)
      box('#be185d', f.x - 22, y + up, 14, 6)
      box('#be185d', f.x + 8, y + up, 14, 6)
      box('#fff', f.x - 6, y - 4, 4, 4)
      box('#fff', f.x + 2, y - 4, 4, 4)
    } else if (f.kind === 'stalker') {
      // one big eye that follows you, over a mouth full of teeth; shrinks as it is hit, and flashes like metal while armoured
      const half = 12 + f.hp * 2
      const skin = f.armour ? (t % 6 < 3 ? '#fff' : '#a1a1aa') : f.awake ? '#b91c1c' : '#450a0a'
      box(skin, f.x - half, y - half, half * 2, half * 2)
      for (const dx of [-half, half - 6]) box(skin, f.x + dx, y - half - 8, 6, 8) // horns
      if (f.awake) {
        box('#fff', f.x - 10, y - 12, 20, 14)
        box('#000', f.x - 4 + side * 5, y - 9, 8, 8)
        const open = t % 24 < 12 ? 10 : 4
        box('#000', f.x - half + 4, y + 6, half * 2 - 8, open)
        for (let x = f.x - half + 6; x < f.x + half - 8; x += 8) box('#fff', x, y + 6, 4, 4)
      } else box('#7f1d1d', f.x - 10, y - 4, 20, 4)
    } else {
      // all spikes; trembles before it darts
      const shake = !f.dart && f.wait <= MINE.tremble ? (t % 4 < 2 ? -4 : 4) : 0
      const x = f.x + shake
      const color = f.dart || shake ? '#d9f99d' : '#84cc16'
      if (f.dart) for (const n of [1, 2]) box('#3f6212', f.x - f.vx / 60 * n * 4 - 6, y - f.vy / 60 * n * 4 - 6, 12, 12)
      box(color, x - 10, y - 10, 20, 20)
      for (const [dx, dy] of [[-16, -2], [12, -2], [-2, -16], [-2, 12], [-14, -14], [10, -14], [-14, 10], [10, 10]] as const) box(color, x + dx, y + dy, 4, 4)
      box('#000', x - 6, y - 4, 4, 6)
      box('#000', x + 2, y - 4, 4, 6)
    }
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
    // blinks while falling fast enough to get hurt
    const fast = mine.vy > MINE.hard && t % 8 < 4
    box(fast ? (mine.vy > MINE.fatal ? '#ef4444' : '#fff') : '#f97316', x - SIZE / 2, y - SIZE, SIZE, SIZE)
    box('#431407', x - SIZE / 2, y - SIZE + 6, SIZE, 4) // helmet
    box('#fde047', x + mine.face * 12 - 4, y - SIZE + 4, 8, 8) // lamp
    box('#fff', x + mine.face * 6 - 3, y - 18, 6, 8) // eye
    if (mine.dazed) {
      for (let i = 0; i < 3; i++) box('#fde047', x + Math.cos(t / 8 + i * 2.1) * 22 - 3, y - SIZE - 16 + Math.sin(t / 8 + i * 2.1) * 6, 6, 6)
    }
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

type Box = (color: string, x: number, y: number, w: number, h: number) => void
function key(box: Box, color: string, x: number, y: number) {
  box(color, x - 14, y - 8, 16, 16)
  box('#000', x - 10, y - 4, 8, 8)
  box(color, x + 2, y - 2, 14, 4)
  box(color, x + 6, y + 2, 4, 6)
  box(color, x + 12, y + 2, 4, 6)
}
