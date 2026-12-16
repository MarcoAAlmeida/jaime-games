// Draws Dots Chase on a canvas. Only reads; never changes the game.
import { MAP, SOLIDS, SPECS, VIEW, way, wrap } from '#shared/dots-chase'

export interface Place { x: number, y: number }

const COLORS = ['#f97316', '#22d3ee'] as const // square, circle
const GROUND = '#3f3f46'
const BLOCK = '#a3a3a3'
const MINI = { x: (VIEW.width - 480) / 2, y: 12, w: 480, h: 48 }

function shape(c: CanvasRenderingContext2D, role: 0 | 1, x: number, y: number, size: number) {
  c.fillStyle = COLORS[role]
  if (role === 0) {
    c.fillRect(x - size / 2, y - size, size, size)
  } else {
    c.beginPath()
    c.arc(x, y - size / 2, size / 2, 0, Math.PI * 2)
    c.fill()
  }
}

/** `follow`: the shape in the middle of the view. `you`: the one to label, if any. */
export function drawDots(c: CanvasRenderingContext2D, places: [Place, Place], follow: 0 | 1, you: 0 | 1 | null) {
  const scale = c.canvas.width / VIEW.width
  c.setTransform(scale, 0, 0, scale, 0, 0)
  c.fillStyle = '#000'
  c.fillRect(0, 0, VIEW.width, VIEW.height)

  const eye = places[follow].x
  // where something at map x is on screen: the nearest way round
  const screen = (x: number) => VIEW.width / 2 + way(eye, x)

  c.fillStyle = GROUND
  c.fillRect(0, MAP.floor, VIEW.width, VIEW.height - MAP.floor)
  c.fillStyle = '#52525b' // marks on the ground, so you can see yourself move
  for (let x = 0; x < MAP.width; x += 120) c.fillRect(screen(x), MAP.floor, 60, 8)

  for (const s of SOLIDS) {
    const left = screen(s.x + s.w / 2) - s.w / 2
    if (left > VIEW.width || left + s.w < 0) continue
    c.fillStyle = BLOCK
    c.fillRect(left, s.y, s.w, s.h)
  }
  for (const role of [0, 1] as const) shape(c, role, screen(places[role].x), places[role].y, SPECS[role].w)
  if (you !== null) {
    c.fillStyle = '#fff'
    c.font = 'bold 16px ui-monospace, monospace'
    c.textAlign = 'center'
    c.fillText('you', screen(places[you].x), places[you].y - SPECS[you].h - 8)
  }

  // the whole map in small
  const sx = MINI.w / MAP.width
  const sy = MINI.h / MAP.floor
  c.save()
  c.translate(MINI.x, MINI.y)
  c.fillStyle = '#18181b'
  c.fillRect(0, 0, MINI.w, MINI.h)
  c.beginPath()
  c.rect(0, 0, MINI.w, MINI.h)
  c.clip()
  c.fillStyle = '#71717a'
  for (const s of SOLIDS) c.fillRect(s.x * sx, s.y * sy, s.w * sx, Math.max(2, s.h * sy))
  // the part on screen; drawn twice where it crosses the ends
  c.strokeStyle = '#fff'
  c.lineWidth = 2
  const from = wrap(eye - VIEW.width / 2) * sx
  for (const x of [from, from - MINI.w]) c.strokeRect(x, 1, VIEW.width * sx, MINI.h - 2)
  for (const role of [0, 1] as const) shape(c, role, places[role].x * sx, Math.max(10, places[role].y * sy), 10)
  c.restore()
}
