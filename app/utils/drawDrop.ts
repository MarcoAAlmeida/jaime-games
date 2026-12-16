// Draws One Dot Drop on a small canvas that is then enlarged, so everything has big square pixels.
// Only reads; never changes the game.
import { broken, type Drop, DROP, METRE, middle, SIZE, spans, type Spikes, WIDTH, ZONE, zoneAt } from '#shared/drop'

export interface DropScene {
  game: Drop
  /** where the shape is between two steps */
  at: Place
  /** how much of the shaft is on screen; the canvas is half of it */
  height: number
  sparks: Spark[]
  /** squares flying from a crash: 0 to 1 */
  burst?: number
  /** recent TNT; age from 0 to 1 */
  blasts: { x: number, y: number, age: number }[]
}

/** where on the screen the shape is: high up, to see what is coming */
export const EYE = 0.28
const COLORS_BY_ZONE = ['#a855f7', '#22c55e', '#ec4899', '#38bdf8', '#a3a3a3']
const zoneColor = (y: number) => COLORS_BY_ZONE[zoneAt(y) % COLORS_BY_ZONE.length]!
const even = (n: number) => Math.round(n / 2) * 2

export function drawDrop(c: CanvasRenderingContext2D, { game, at, height, sparks, burst, blasts }: DropScene) {
  c.setTransform(0.5, 0, 0, 0.5, 0, 0)
  c.fillStyle = '#000'
  c.fillRect(0, 0, WIDTH, height)
  const top = even(at.y - height * EYE)
  const t = game.t
  const block = (x: number, y: number, w: number, h: number) => c.fillRect(even(x), even(y) - top, even(w), h)

  drawWalls(c, top, height)
  // a new zone, and your best so far
  for (let z = Math.max(1, zoneAt(top)); z * ZONE * METRE < top + height; z++) {
    c.fillStyle = zoneColor(z * ZONE * METRE)
    for (let x = 12; x < WIDTH - 12; x += 24) block(x, z * ZONE * METRE, 12, 4)
  }
  if (game.best) {
    c.fillStyle = '#fde047'
    for (let x = 12; x < WIDTH - 12; x += 12) block(x, (game.best + 1) * METRE, 6, 4)
  }

  // past the ordinary speed: lines rushing by, longer and more of them the faster it gets
  const wild = Math.min(1, Math.max(0, (game.vy - 650) / 1300))
  c.fillStyle = '#52525b'
  for (let i = 0; i < Math.ceil(wild * 22) && burst === undefined; i++) {
    const long = even(40 + wild * 150)
    const y = ((i * 211 - at.y * 1.6) % (height + long) + height + long) % (height + long) - long
    c.fillRect(even(20 + (i * 137) % (WIDTH - 40)), even(y), 2, long)
  }

  let above = -Infinity
  for (const row of game.rows) {
    if (row.wind && row.y > top && above < top + height) {
      // streaks going the way the wind pushes
      c.fillStyle = '#52525b'
      for (let i = 0; i < 12; i++) {
        const x = (((i * 97 + t * row.wind / 30) % (WIDTH + 40)) + WIDTH + 40) % (WIDTH + 40) - 40
        block(x, above + 30 + (row.y - above - 50) * ((i * 5 % 12) / 12), 30, 4)
      }
    }
    above = row.y
    if (row.y < top - 20 || row.y > top + height) continue
    const x = middle(row, t)
    const color = zoneColor(row.y)
    for (const [a, b] of spans(row, t)) {
      if (row.crumble && a >= x - row.w / 2 - 1 && b <= x + row.w / 2 + 1) {
        // a floor that breaks: loose bricks, shaking once you stand on them
        c.fillStyle = '#d4d4d8'
        for (let i = 0, brick = a; brick < b - 4; i++, brick += 20) block(brick + 2, row.y + (row.landed >= 0 ? (i + t >> 1) % 2 * 4 : 0), Math.min(16, b - brick - 2), 10)
        continue
      }
      c.fillStyle = color
      block(a, row.y, b - a, 14)
      if (row.gate) {
        // the doors are the part that covers the opening
        c.fillStyle = '#fde047'
        const from = Math.max(a, x - row.w / 2)
        const to = Math.min(b, x + row.w / 2)
        if (to > from) block(from, row.y, to - from, 14)
      }
    }
    if (row.crumble && broken(row, t) && t - row.landed < 60) {
      const fall = (t - row.landed - DROP.crumble) ** 2 * 0.25
      c.fillStyle = '#71717a'
      for (let i = 0; i < 6; i++) block(x - row.w / 2 + (i + 0.5) * row.w / 6, row.y + fall * (1 + i % 3 * 0.3), 10, 10)
    }
  }

  for (const s of game.spikes) drawSpikes(c, s, top)
  for (const cell of game.cells) {
    if (cell.taken) continue
    if (cell.tnt) drawTnt(c, cell.x, cell.y - top + 14, 28)
    else drawCell(c, cell.x, cell.y - top, t)
  }
  for (const b of game.bombs) drawFuse(c, b.x, b.row.y - top, (b.at - t) / DROP.fuse, t)

  for (const p of sparks) {
    const size = Math.max(2, Math.round((1 - p.age) * 4) * 2)
    c.fillStyle = p.age < 0.25 ? '#fde047' : p.age < 0.6 ? '#ef4444' : '#71717a'
    block(p.x - size / 2, p.y, size, size)
  }

  if (burst === undefined) {
    const x = even(at.x)
    const y = even(at.y) - top
    // low fuel sputters
    const flame = game.kicked < 14 ? 1 : game.burning && (game.fuel > 0.25 || t % 8 < 5) ? 0.3 + 0.6 * game.fuel : 0
    if (flame) fire(c, x, y, flame)
    // the shape is the tank; white means slow enough to land
    const safe = game.ground || game.vy <= DROP.safe
    c.save()
    c.translate(x, y - SIZE / 2)
    if (game.tumble) c.rotate(Math.floor(t / 4) * Math.PI / 4)
    if (game.protected) c.globalAlpha = 0.6
    c.fillStyle = safe ? '#fff' : '#f97316'
    c.fillRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE)
    const empty = even((SIZE - 8) * (1 - game.fuel))
    c.fillStyle = safe ? '#3f3f46' : '#431407'
    c.fillRect(-SIZE / 2 + 4, -SIZE / 2 + 4, SIZE - 8, empty)
    c.restore()
    if (game.tnt) drawTnt(c, x, y - SIZE, 18)
  } else if (burst < 1) {
    for (let i = 0; i < 16; i++) {
      const angle = i / 16 * Math.PI * 2
      const far = 10 + burst * (70 + i % 3 * 40)
      const size = Math.max(2, Math.round((1 - burst) * 7) * 2)
      c.fillStyle = i % 2 ? '#fff' : '#f97316'
      block(at.x + Math.cos(angle) * far - size / 2, at.y - SIZE / 2 + Math.sin(angle) * far, size, size)
    }
  }

  for (const b of blasts) drawBlast(c, b.x, b.y - top, b.age)
  drawLava(c, even(game.lava) - top, t, game.cold > 0)
}

/** Marks down both walls, so you can see how fast you fall. */
export function drawWalls(c: CanvasRenderingContext2D, top: number, height: number) {
  for (let y = Math.max(0, Math.floor(top / 80) * 80); y < top + height; y += 80) {
    c.fillStyle = zoneColor(y)
    for (const x of [0, WIDTH - 8]) c.fillRect(x, y - top, 8, 40)
  }
}

/** A fuel square; y on the screen. */
export function drawCell(c: CanvasRenderingContext2D, x: number, y: number, t: number) {
  c.fillStyle = '#fde047'
  c.fillRect(even(x) - 12, even(y) - 12, 24, 24)
  c.fillStyle = t % 50 < 25 ? '#fff' : '#f97316'
  c.fillRect(even(x) - 6, even(y) - 6, 12, 12)
}

/** The lava with its edge at `lava` on the screen, or a glow that widens as it gets near. Grey while it stands still. */
export function drawLava(c: CanvasRenderingContext2D, lava: number, t: number, cold = false) {
  if (lava > 0) {
    // three layers with a slow wave, the lowest the brightest: its edge is what burns
    for (const [up, color] of (cold ? [[0, '#a1a1aa'], [8, '#71717a'], [20, '#3f3f46']] : [[0, '#fde047'], [8, '#f97316'], [20, '#dc2626']]) as [number, string][]) {
      c.fillStyle = color
      for (let x = 0; x < WIDTH; x += 12) {
        const wave = even(Math.sin(x / 34 + t / 22 + up) * 5 + Math.sin(x / 13 - t / 31) * 3)
        c.fillRect(x, 0, 12, Math.max(0, lava - 8 - up + wave))
      }
    }
    if (cold) return
    // drips, only for show
    for (let i = 0; i < 5; i++) {
      const fall = (t * 1.5 + i * 37) % 120
      c.fillStyle = fall < 50 ? '#f97316' : '#dc2626'
      c.fillRect(even((i * 97 + 40) % WIDTH), lava - 10 + even(fall), 6, 10)
    }
  } else if (lava > -400) {
    const wide = even(WIDTH * (1 + lava / 400))
    c.fillStyle = cold ? '#71717a' : '#f97316'
    c.fillRect((WIDTH - wide) / 2, 0, wide, 6)
  }
}

/** A crate of TNT standing at y. */
export function drawTnt(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const left = even(x - size / 2)
  const up = even(y - size)
  c.fillStyle = '#dc2626'
  c.fillRect(left, up, size, size)
  c.fillStyle = '#fff'
  c.fillRect(left, up + even(size / 3), size, even(size / 3))
  c.fillStyle = '#18181b'
  for (const part of [0.2, 0.45, 0.7]) c.fillRect(left + even(size * part), up + even(size / 3) + 2, 2, even(size / 3) - 4)
}

/** TNT on a ledge: the fuse gets shorter, from 1 to 0. */
export function drawFuse(c: CanvasRenderingContext2D, x: number, y: number, left: number, t: number) {
  drawTnt(c, x, y, 28)
  const long = even(Math.max(0, left) * 24)
  c.fillStyle = '#d4d4d8'
  c.fillRect(even(x) - 2, even(y) - 28 - long, 4, long)
  c.fillStyle = t % 12 < 6 ? '#fde047' : '#f97316'
  c.fillRect(even(x) - 5, even(y) - 34 - long, 10, 10)
}

/** Flying squares, no flash. */
export function drawBlast(c: CanvasRenderingContext2D, x: number, y: number, age: number) {
  for (let i = 0; i < 28; i++) {
    const angle = i / 28 * Math.PI * 2
    const far = age ** 0.6 * DROP.blast * (0.5 + i % 4 * 0.2)
    const size = even((1 - age) * (10 + i % 3 * 6))
    c.fillStyle = ['#fde047', '#f97316', '#ef4444', '#a855f7'][i % 4]!
    c.fillRect(even(x + Math.cos(angle) * far) - size / 2, even(y + Math.sin(angle) * far) - size / 2, size, size)
  }
}

/** White teeth on a red strip, unlike anything else here. */
export function drawSpikes(c: CanvasRenderingContext2D, s: Spikes, top: number) {
  const left = s.side < 0
  c.fillStyle = '#ef4444'
  c.fillRect(left ? 0 : WIDTH - 8, even(s.from) - top, 8, even(s.to - s.from))
  c.fillStyle = '#fff'
  for (let y = even(s.from); y + 16 <= s.to; y += 20) {
    for (let i = 0; i < 4; i++) {
      const long = 14 - i * 4 // longest in the middle
      for (const dy of [6 - i * 2, 8 + i * 2]) c.fillRect(left ? 8 : WIDTH - 8 - long, y - top + dy, long, 2)
    }
  }
}
