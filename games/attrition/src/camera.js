// The camera looks down on the map from above, like a tactical screen. The
// tilt follows the zoom (straight down from far away, slanted up close) and
// both stay within limits. Input, written here rather than Babylon's own so
// that a tap and a drag are told apart:
//   one finger, or a mouse drag: pan        two fingers: pinch to zoom, and pan
//   two fingers up or down together: tilt   twist two fingers: turn the map
//   (which of the two is settled once, early in the gesture, and kept: readTwo in src/view.js)
//   wheel: zoom toward the pointer          right-drag: up/down tilts, sideways turns
//   (tilt stays within limits; turning is free)
// While a gesture lasts, `camera.onGesture` (if set) hears what it was read
// as and where the fingers are, for the on-screen feedback; null at the end.
// `camera.faceNorth()` turns the map back to north-up; `camera.flyTo(view)`
// flies to a view (the start, the whole map, a thing on it), and any gesture
// takes over again at once; `camera.view()` says where it stands.
// `camera.drive(by)` moves it a step, for keys held down (src/keys.js).
//   a short tap or click without moving: `onTap` with the ground point
//   a long press (LONG_PRESS ms, one finger or the left button, without moving): `camera.onLongPress`, if set, with the ground point
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import '@babylonjs/core/Culling/ray.js' // scene.createPickingRay
import { heightAt } from './terrain.js'
import { FOV, alphaOf, azimuthOf, readTwo } from './view.js'

const TILT_FAR = 0.12, TILT_NEAR = 0.85 // radians from straight down, before the player tilts
const TILT_MIN = 0.06, TILT_MAX = 1.35 // the limits whatever the player does (1.35: about 77°, the horizon in view)
const TILT_SPEED = 0.005 // radians per px of right-drag
const TILT_TOUCH = 0.0095 // radians per px of two fingers (about 0.54°): a third of a phone's height is the whole range
const TWIST = 0.17 // radians two fingers twist (about 10°) before the map starts turning
const TURN_SPEED = 0.006 // radians per px of sideways right-drag
const TAP_MOVE = 10, TAP_TIME = 450 // a tap moves less (px) and lasts less (ms)
const LONG_PRESS = 500 // ms held still: a long press
const PAN_SPEED = 1.5 // the map moves this many times as far as the finger (Marco: a little faster)

export function makeCamera(scene, canvas, t, onTap) {
  const half = t.size / 2
  const near = 60, far = Math.max(400, t.size * 1.3) // far enough to see the whole map on a landscape screen
  const camera = new ArcRotateCamera('camera', -Math.PI / 2, 0.5, far * 0.55, new Vector3(0, 0, 0), scene)
  camera.minZ = 1
  camera.maxZ = far * 4
  camera.fov = FOV
  let tiltOffset = 0 // added by the player's tilt, kept within the limits

  const ground = (x, z) => heightAt(t, x + half, z + half)

  function settle() {
    camera.radius = Math.min(far, Math.max(near, camera.radius))
    camera.minZ = Math.max(1, camera.radius * 0.02) // keeps depth precise on big maps
    const zoom = (Math.log(camera.radius) - Math.log(near)) / (Math.log(far) - Math.log(near)) // 0 near, 1 far
    const tilt = TILT_NEAR + (TILT_FAR - TILT_NEAR) * zoom + tiltOffset
    camera.beta = Math.min(TILT_MAX, Math.max(TILT_MIN, tilt))
    tiltOffset = camera.beta - (tilt - tiltOffset) // so tilting past a limit doesn't store up
    // The centre stays on the map, and far enough in that the view, turned any way,
    // stays on the map plus its one map width of mirrored desert: never a void.
    const hv = camera.radius * Math.tan(camera.fov / 2), aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
    const reach = Math.hypot(hv, hv * aspect) // the view's half-diagonal on the ground, from above
    const room = Math.max(0, Math.min(half, 3 * half - reach))
    camera.target.x = Math.min(room, Math.max(-room, camera.target.x))
    camera.target.z = Math.min(room, Math.max(-room, camera.target.z))
    camera.target.y = ground(camera.target.x, camera.target.z)
  }
  settle()

  /** The ground point under a screen point (CSS px), by marching the ray over the heightmap. */
  function pick(px, py) {
    const ray = scene.createPickingRay(px, py, null, camera)
    const o = ray.origin, d = ray.direction
    const step = t.cell * 0.5, max = camera.maxZ
    let prev = 0
    for (let s = 0; s < max; s += step) {
      const x = o.x + d.x * s, z = o.z + d.z * s
      if (Math.abs(x) > half + t.cell * 4 || Math.abs(z) > half + t.cell * 4) {
        if (s > camera.radius * 3) return null
        prev = s
        continue
      }
      if (o.y + d.y * s <= ground(x, z)) {
        let lo = prev, hi = s // narrow it down between the last step above ground and this one
        for (let k = 0; k < 12; k++) {
          const m = (lo + hi) / 2
          if (o.y + d.y * m <= ground(o.x + d.x * m, o.z + d.z * m)) hi = m
          else lo = m
        }
        return new Vector3(o.x + d.x * hi, 0, o.z + d.z * hi)
      }
      prev = s
    }
    return null
  }

  /** Zooms by `factor`, keeping the ground under (px, py) where it is. */
  function zoomAt(factor, px, py) {
    const before = pick(px, py)
    const r0 = camera.radius
    camera.radius = Math.min(far, Math.max(near, r0 * factor))
    if (before) {
      const k = 1 - camera.radius / r0
      camera.target.x += (before.x - camera.target.x) * k
      camera.target.z += (before.z - camera.target.z) * k
    }
    settle()
  }

  /** Tilts by a drag of dy px: down tilts toward the horizon. */
  function tilt(dy, speed = TILT_SPEED) {
    tiltOffset += dy * speed
    settle()
  }

  /** Turns the map by `angle` (radians, clockwise on screen) around the ground under (px, py), or the centre. */
  function turn(angle, px, py) {
    const p = px === undefined ? null : pick(px, py)
    camera.alpha += angle
    if (p) { // the camera and its target circle p together, so p stays under the fingers
      const c = Math.cos(angle), s = Math.sin(angle)
      const x = camera.target.x - p.x, z = camera.target.z - p.z
      camera.target.x = p.x + x * c - z * s
      camera.target.z = p.z + x * s + z * c
    }
    settle()
  }

  /** Moves the map with the finger: screen px to ground metres, along the camera's heading. */
  function pan(dx, dy) {
    const perPx = PAN_SPEED * (2 * camera.radius * Math.tan(camera.fov / 2)) / canvas.clientHeight
    const side = dx * perPx, ahead = dy * perPx / Math.max(0.35, Math.cos(camera.beta))
    const a = camera.alpha // screen right is (-sin a, cos a) on the ground, screen up is (-cos a, -sin a)
    camera.target.x += -side * -Math.sin(a) + ahead * -Math.cos(a)
    camera.target.z += -side * Math.cos(a) + ahead * -Math.sin(a)
    settle()
  }

  // Pointer bookkeeping: every finger (or the mouse) by id.
  const down = new Map()
  let gesture = null // { start, t0, multi, button }
  let pinch = null // { dist, mid, angle, mode: null until read, then 'tilt' or 'pinch' to the end, from: where the two came down }
  let held = false // after a tilt, the finger left behind only holds the map

  const local = e => {
    const r = canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const twoFinger = () => {
    const [a, b] = [...down.values()]
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angle: Math.atan2(b.y - a.y, b.x - a.x) }
  }
  // What the current gesture was read as, for the feedback overlay.
  const deg = r => Math.round(r * 180 / Math.PI)
  const heading = () => ((deg(camera.alpha + Math.PI / 2) % 360) + 360) % 360 // 0 is north up, clockwise
  let reading = null
  function report(kind) {
    if (kind) reading = kind
    if (!camera.onGesture) return
    if (!down.size) { reading = null; camera.onGesture(null); return }
    const label = reading === 'tilt' ? `tilt ${deg(camera.beta)}°`
      : reading === 'look' ? `tilt ${deg(camera.beta)}° · turn ${heading()}°`
      : reading === 'zoom' ? 'zoom'
      : reading === 'turn' ? `zoom · turn ${heading()}°`
      : reading === 'pan' ? 'pan' : ''
    camera.onGesture({ fingers: [...down.values()], label })
  }
  let wheelTimer = 0

  /** Turns the map back to north-up, over a moment. */
  camera.faceNorth = () => {
    const from = camera.alpha
    let to = -Math.PI / 2
    while (to - from > Math.PI) to -= 2 * Math.PI
    while (from - to > Math.PI) to += 2 * Math.PI
    const t0 = performance.now(), ms = 450
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms), e = 1 - (1 - k) ** 3
      turn(from + (to - from) * e - camera.alpha)
      if (k < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  /** The tilt the camera takes by itself at radius r, before the player tilts. */
  const baseTilt = (r) => {
    const zoom = (Math.log(r) - Math.log(near)) / (Math.log(far) - Math.log(near))
    return TILT_NEAR + (TILT_FAR - TILT_NEAR) * zoom
  }
  let flight = null // the preset being flown to; any gesture ends it

  /** Flies to a view: { x, z } the ground point to centre (world metres), az the azimuth to look
   *  along in degrees (omitted: as it looks now), radius the distance from it (clamped to the zoom limits), tilt in radians from straight
   *  down (omitted: the tilt that radius takes by itself). Gestures take over at once. */
  camera.flyTo = ({ x = camera.target.x, z = camera.target.z, radius = camera.radius, tilt = null, az = null, ms = 700 }) => {
    const from = { x: camera.target.x, z: camera.target.z, r: camera.radius, off: tiltOffset, a: camera.alpha }
    let toA = az === null ? from.a : alphaOf(az)
    while (toA - from.a > Math.PI) toA -= 2 * Math.PI
    while (from.a - toA > Math.PI) toA += 2 * Math.PI
    const r = Math.min(far, Math.max(near, radius))
    const off = tilt === null ? 0 : tilt - baseTilt(r)
    const t0 = performance.now(), me = {}
    flight = me
    const step = () => {
      if (flight !== me) return
      const k = Math.min(1, (performance.now() - t0) / ms), e = 1 - (1 - k) ** 3
      camera.target.x = from.x + (x - from.x) * e
      camera.target.z = from.z + (z - from.z) * e
      camera.radius = Math.exp(Math.log(from.r) + (Math.log(r) - Math.log(from.r)) * e)
      tiltOffset = from.off + (off - from.off) * e
      camera.alpha = from.a + (toA - from.a) * e
      settle()
      if (k < 1) requestAnimationFrame(step)
      else flight = null
    }
    requestAnimationFrame(step)
  }
  /** A step from the keyboard: x right and y ahead in screen heights, turn (right) and tilt (to the horizon) in radians, zoom (in) in e-folds. */
  camera.drive = ({ x, y, turn: a, tilt: up, zoom }) => {
    flight = null; camera.touched = true
    if (x || y) pan(-x * canvas.clientHeight / PAN_SPEED, y * canvas.clientHeight / PAN_SPEED)
    if (a) turn(-a)
    if (up) tilt(up, 1)
    if (zoom) { camera.radius *= Math.exp(-zoom); settle() }
  }
  camera.limits = { near, far }
  /** Where it stands: { az, tilt } in degrees, radius and the target (x, z) in metres; the readout's numbers (src/view.js). */
  camera.view = () => ({ az: azimuthOf(camera.alpha), tilt: camera.beta * 180 / Math.PI, radius: camera.radius, x: camera.target.x, z: camera.target.z })
  camera.touched = false // whether the player has moved it yet
  /** The player's own tilt, on top of what the zoom gives (radians): for the tutorial to watch. */
  camera.tilted = () => tiltOffset

  canvas.addEventListener('pointerdown', (e) => {
    flight = null; camera.touched = true
    try { canvas.setPointerCapture(e.pointerId) } catch { } // not every pointer can be captured
    const p = local(e)
    down.set(e.pointerId, p)
    if (down.size === 1) {
      const g = gesture = { start: p, t0: performance.now(), multi: false, button: e.button, moved: 0, long: false }
      if (e.button === 0) g.timer = setTimeout(() => { // still there, one finger, not moved: a long press
        if (gesture !== g || g.multi || g.moved >= TAP_MOVE || !camera.onLongPress) return
        const hit = pick(g.start.x, g.start.y)
        if (hit) { g.long = true; camera.onLongPress(hit.x + half, hit.z + half) }
      }, LONG_PRESS)
    }
    else if (gesture) gesture.multi = true
    if (down.size === 2) pinch = { ...twoFinger(), mode: null, from: [...down.values()], twist: 0, turning: false }
    if (down.size === 1) { reading = null; held = false }
    report(down.size === 1 ? (e.button === 2 ? 'look' : null) : 'reading')
  })

  canvas.addEventListener('pointermove', (e) => {
    const last = down.get(e.pointerId)
    if (!last) return
    const p = local(e)
    down.set(e.pointerId, p)
    if (gesture) gesture.moved = Math.max(gesture.moved, Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y))
    if (down.size === 1) {
      if (gesture?.button === 2) {
        tilt(p.y - last.y)
        turn((p.x - last.x) * TURN_SPEED)
        report('look')
      }
      else if (!held) {
        pan(p.x - last.x, p.y - last.y)
        report(gesture && gesture.moved >= TAP_MOVE && !gesture.multi ? 'pan' : null)
      }
    }
    else if (down.size === 2 && pinch) {
      const now = twoFinger()
      if (!pinch.mode) pinch.mode = readTwo(...pinch.from, ...down.values(), pinch.last === e.pointerId)
      pinch.last = e.pointerId
      if (pinch.mode === 'tilt') { held = true; tilt(now.mid.y - pinch.mid.y, TILT_TOUCH) }
      else if (pinch.mode === 'pinch') {
        pan(now.mid.x - pinch.mid.x, now.mid.y - pinch.mid.y)
        if (now.dist > 0) zoomAt(pinch.dist / now.dist, now.mid.x, now.mid.y)
        let d = now.angle - pinch.angle
        d = Math.atan2(Math.sin(d), Math.cos(d)) // the short way round
        if (pinch.turning) turn(d, now.mid.x, now.mid.y)
        else if (Math.abs(pinch.twist += d) > TWIST) { pinch.turning = true; turn(pinch.twist, now.mid.x, now.mid.y) }
      }
      Object.assign(pinch, { dist: now.dist, mid: now.mid, angle: now.angle })
      report(pinch.mode === 'tilt' ? 'tilt' : pinch.mode === 'pinch' ? (pinch.turning ? 'turn' : 'zoom') : 'reading')
    }
  })

  const up = (e) => {
    if (!down.has(e.pointerId)) return
    const p = local(e)
    down.delete(e.pointerId)
    if (down.size < 2) pinch = null
    if (down.size === 1) reading = null // the finger left behind only holds the map
    report()
    if (down.size === 0 && gesture) {
      const tap = !gesture.multi && !gesture.long && gesture.button === 0 && gesture.moved < TAP_MOVE && performance.now() - gesture.t0 < TAP_TIME
      clearTimeout(gesture.timer)
      gesture = null
      if (tap) {
        const hit = pick(p.x, p.y)
        if (hit) onTap(hit.x + half, hit.z + half)
      }
    }
  }
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', (e) => { down.delete(e.pointerId); clearTimeout(gesture?.timer); gesture = null; pinch = null; report() })
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    flight = null; camera.touched = true
    const p = local(e)
    zoomAt(Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), p.x, p.y)
    camera.onGesture?.({ fingers: [], label: 'zoom' })
    clearTimeout(wheelTimer)
    wheelTimer = setTimeout(() => { if (!down.size) camera.onGesture?.(null) }, 500)
  }, { passive: false })

  return camera
}
