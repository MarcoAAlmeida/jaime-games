// Dotrioska's start screen: dolls inside dolls, turning around you. On a tap they fly past, and the
// mine, already drawn underneath, shows through the innermost one. Draws on the mine's canvas.
import { SEEN, SIZE } from '#shared/dotrioska'

const DOLLS = ['#fde047', '#f97316', '#ec4899', '#a855f7', '#6d28d9', '#312e81'] // from the inside out
const MIDDLE = { x: SEEN.width / 2, y: 168 }
/** seconds from the tap to the mine */
export const OPENING = 1.2
const ease = (n: number) => 1 - (1 - Math.min(1, Math.max(0, n))) ** 3

/** `t` seconds since the screen opened, `gone` since the tap, if there was one; `calm` doesn't spin */
export function drawSplash(c: CanvasRenderingContext2D, t: number, gone: number | null, calm: boolean) {
  const zoom = gone === null ? 1 : 1 + (Math.max(0, gone) / OPENING) ** 2 * 24
  const rings = DOLLS.map((color, i) => ({
    color,
    half: (32 + i * 26) * (calm ? 1 : ease((t - i * 0.22) / 0.9)) * zoom,
    turn: calm ? 0 : t * (0.25 + i * 0.09) * (i % 2 ? -1 : 1)
  }))
  const at = (turn: number, draw: () => void) => {
    c.save()
    c.translate(MIDDLE.x, MIDDLE.y)
    c.rotate(turn)
    draw()
    c.restore()
  }
  c.setTransform(0.5, 0, 0, 0.5, 0, 0)
  c.fillStyle = '#000'
  if (gone === null) c.fillRect(0, 0, SEEN.width, SEEN.height)
  else {
    // black everywhere but inside the innermost doll
    at(rings[0]!.turn, () => {
      const h = rings[0]!.half
      c.beginPath()
      c.rect(-4000, -4000, 8000, 8000)
      c.rect(-h, -h, h * 2, h * 2)
      c.fill('evenodd')
    })
  }
  for (const { color, half, turn } of rings.reverse()) {
    if (half < 4) continue
    at(turn, () => {
      const wide = 8 * Math.min(3, zoom)
      c.strokeStyle = color
      c.lineWidth = wide
      c.strokeRect(-half, -half, half * 2, half * 2)
      c.fillStyle = '#fde047'
      const step = 24 * Math.min(4, zoom)
      for (let side = 0; side < 4; side++) {
        c.rotate(Math.PI / 2)
        for (let x = -half + step / 2; x < half - step / 4; x += step) c.fillRect(x, -half - wide / 4, step / 3, wide / 2)
      }
    })
  }
  if (gone !== null) return
  const { x, y } = MIDDLE
  const blade = calm ? 44 : [44, 28, 12, 28][Math.floor(t * 20) % 4]!
  const box = (color: string, dx: number, dy: number, w: number, h: number) => {
    c.fillStyle = color
    c.fillRect(x + dx, y + dy, w, h)
  }
  box('#a1a1aa', -2, -24, 4, 8)
  box('#e4e4e7', -blade / 2, -28, blade, 4)
  box('#f97316', -SIZE / 2, -SIZE / 2, SIZE, SIZE)
  box('#431407', -SIZE / 2, -10, SIZE, 4)
  box('#fde047', 8, -12, 8, 8)
  box('#fff', 3, -2, 6, 8)
}
