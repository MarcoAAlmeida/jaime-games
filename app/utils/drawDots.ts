// Draws Dots Chase on a small canvas that is then enlarged, so everything has big square pixels.
// Only reads; never changes the game.
import { MAP, type Solid, SOLIDS, SPECS, VIEW, way, wrap } from '#shared/dots-chase'

export interface Place { x: number, y: number }
export interface Scene {
  /** by role */
  places: [Place, Place]
  /** what the view is centred on, and how much closer than normal */
  eye: Place
  zoom?: number
  /** your role, marked with an arrow */
  you: 0 | 1 | null
  /** seconds left, and the big number of a countdown */
  time?: number
  count?: number
  /** squares flying from the touch: 0 to 1 */
  burst?: number
  /** how much of the map to show, when not the usual 960 x 480; the canvas must be half of it */
  view?: { width: number, height: number }
  /** the map's blocks, when not Dots Chase's */
  solids?: Solid[]
  /** how far the view has risen, and how far the map goes above y = 0 */
  rise?: number
  sky?: number
  /** a rocket flame under your shape: 1 just lit, 0 out */
  flame?: number
  sparks?: Spark[]
}

/** left behind by a rocket jump; age goes from 0 to 1 */
export interface Spark { x: number, y: number, vx: number, vy: number, age: number }

export const PIXELS = { width: 480, height: 240 }
export const COLORS = ['#f97316', '#22d3ee'] as const // square, circle
const GROUND = '#3f3f46'
const ZONES = ['#a855f7', '#22c55e', '#ec4899', '#a3a3a3'] // one per screen of the map: you know where you are
const ZONE = VIEW.width
const MINI = { y: 12, w: 480, h: 48 }

// 3 x 5 digits, row by row
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111']
export function digits(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string) {
  c.fillStyle = color
  for (const d of text) {
    [...DIGITS[Number(d)]!].forEach((on, i) => {
      if (on === '1') c.fillRect(x + i % 3 * size, y + Math.floor(i / 3) * size, size, size)
    })
    x += 4 * size
  }
}

function shape(c: CanvasRenderingContext2D, role: 0 | 1, x: number, y: number, size: number) {
  c.fillStyle = COLORS[role]
  if (role === 0) return c.fillRect(x - size / 2, y - size, size, size)
  // a circle built from rows, so its edge is made of the same big pixels
  const r = size / 2
  for (let row = 0; row < size; row += 2) {
    const half = Math.round(Math.sqrt(Math.max(0, r * r - (row + 1 - r) ** 2)) / 2) * 2
    c.fillRect(x - half, y - size + row, half * 2, Math.min(2, size - row))
  }
}

const FLAME = ['#fff', '#fde047', '#ef4444'] as const
/** Three nested tongues of fire, longest when just lit. */
export function fire(c: CanvasRenderingContext2D, x: number, y: number, power: number) {
  const flicker = Math.floor(performance.now() / 50) % 2 * 4
  for (const [i, half] of [[2, 14], [1, 10], [0, 4]] as const) {
    const long = Math.round((power * (14 + i * 16) + flicker) / 2) * 2
    c.fillStyle = FLAME[i]
    for (let d = 0; d < long; d += 2) {
      const w = Math.round(half * (1 - d / long) / 2) * 2
      c.fillRect(x - w, y + d, w * 2, 2)
    }
  }
}

export function drawDots(c: CanvasRenderingContext2D, { places, eye, zoom = 1, you, time, count, burst, view = VIEW, solids = SOLIDS, rise = 0, sky = 0, flame = 0, sparks = [] }: Scene) {
  const scale = PIXELS.width / VIEW.width
  c.setTransform(scale, 0, 0, scale, 0, 0)
  c.fillStyle = '#000'
  c.fillRect(0, 0, view.width, view.height)

  // where something at map x is on screen: the nearest way round, on whole pixels
  const centre = Math.round(eye.x / 2) * 2
  const screen = (x: number) => Math.round((view.width / 2 + way(centre, x)) / 2) * 2
  c.save()
  if (zoom !== 1) {
    // closer, but never past the ground or the sky
    const high = view.height / zoom / 2
    const y = Math.round(Math.min(view.height - high, Math.max(high, eye.y))) // on whole pixels
    c.translate(view.width / 2, view.height / 2)
    c.scale(zoom, zoom)
    c.translate(-view.width / 2, -y)
  } else c.translate(0, Math.round(rise / 2) * 2)
  c.fillStyle = GROUND
  c.fillRect(0, MAP.floor, view.width, view.height - MAP.floor)
  for (let x = 0; x < MAP.width; x += 120) {
    c.fillStyle = ZONES[Math.floor(x / ZONE)]!
    c.fillRect(screen(x), MAP.floor, 60, 8) // marks, so you can see yourself move
  }
  for (const s of solids) {
    const left = screen(s.x + s.w / 2) - s.w / 2
    if (left > view.width || left + s.w < 0) continue
    c.fillStyle = ZONES[Math.floor(s.x / ZONE)]!
    c.fillRect(left, s.y, s.w, s.h)
  }
  c.restore()

  // the whole map in small
  if (zoom === 1) {
    const sx = MINI.w / MAP.width
    const sy = MINI.h / (MAP.floor + sky)
    c.save()
    c.translate((view.width - MINI.w) / 2, MINI.y)
    c.fillStyle = '#18181b'
    c.fillRect(0, 0, MINI.w, MINI.h)
    c.beginPath()
    c.rect(0, 0, MINI.w, MINI.h)
    c.clip()
    for (const s of solids) {
      c.fillStyle = ZONES[Math.floor(s.x / ZONE)]!
      c.fillRect(s.x * sx, (s.y + sky) * sy, s.w * sx, Math.max(2, s.h * sy))
    }
    // the part on screen; drawn twice where it crosses the ends
    c.strokeStyle = '#fff'
    c.lineWidth = 2
    const from = Math.round(wrap(eye.x - view.width / 2) * sx)
    for (const x of [from, from - MINI.w]) c.strokeRect(x, 1, view.width * sx, MINI.h - 2)
    for (const role of [0, 1] as const) shape(c, role, Math.round(places[role].x * sx), Math.max(12, Math.round((places[role].y + sky) * sy)), 12)
    c.restore()
  }

  c.save()
  if (zoom !== 1) {
    const high = view.height / zoom / 2
    const y = Math.round(Math.min(view.height - high, Math.max(high, eye.y))) // on whole pixels
    c.translate(view.width / 2, view.height / 2)
    c.scale(zoom, zoom)
    c.translate(-view.width / 2, -y)
  } else c.translate(0, Math.round(rise / 2) * 2)
  for (const p of sparks) {
    const size = Math.max(2, Math.round((1 - p.age) * 4) * 2)
    c.fillStyle = p.age < 0.25 ? '#fde047' : p.age < 0.6 ? '#ef4444' : '#71717a'
    c.fillRect(screen(p.x) - size / 2, Math.round(p.y / 2) * 2, size, size)
  }
  if (flame > 0 && you !== null) fire(c, screen(places[you].x), Math.round(places[you].y / 2) * 2, flame)
  for (const role of [0, 1] as const) {
    const x = screen(places[role].x)
    const y = Math.round(places[role].y / 2) * 2
    shape(c, role, x, y, SPECS[role].w)
    if (role === you) {
      c.fillStyle = '#fff'
      for (let i = 0; i < 4; i++) c.fillRect(x - 8 + i * 2, y - SPECS[role].h - 18 + i * 2, 16 - i * 4, 2)
    }
  }
  if (burst !== undefined && burst < 1) {
    for (let i = 0; i < 14; i++) {
      const angle = i / 14 * Math.PI * 2
      const far = 30 + burst * (50 + i % 3 * 30)
      const size = Math.max(2, Math.round((1 - burst) * 5) * 2)
      c.fillStyle = i % 2 ? '#fff' : COLORS[i % 4 === 0 ? 0 : 1]
      c.fillRect(Math.round((screen(eye.x) + Math.cos(angle) * far) / 2) * 2, Math.round((eye.y + Math.sin(angle) * far) / 2) * 2, size, size)
    }
  }
  c.restore()

  if (time !== undefined) digits(c, String(time).padStart(2, '0'), 738, 16, 8, time <= 10 ? '#facc15' : '#fff')
  if (count) digits(c, String(count), view.width / 2 - 36, 110, 24, '#fff')
}
