import { LEFT, RIGHT } from '#shared/dots-chase'
import { BURN } from '#shared/drop'
import { BOOST, HOP, LEAVE } from '#shared/leaps'
import { Pilot } from '#shared/pilot'
import { Swipes } from '#shared/swipes'

const SIDES: Record<string, number> = { ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT }
const JUMPS = ['ArrowUp', 'KeyW', 'Space']
const BRAKES = { Space: BURN, ArrowDown: BURN, KeyS: BURN }
const HIGH = 6 // steps a jump key must be held to make the jump a high one

/**
 * Play with two thumbs and no buttons; see shared/swipes.ts. `surface` is the element that covers
 * the screen. On a keyboard: tap a jump key for a hop, hold it for a high jump. `thumbs` says where
 * to draw each thumb's trace. With `rocket`, Space brakes and Up or W kicks (BOOST) at once;
 * with `leave`, Down or S is the swipe down. With `pack`, the left thumb flies too: see
 * shared/pilot.ts; Up or W flies, and Space is a tap.
 */
export function useSwipes(surface: Readonly<Ref<HTMLElement | null>>, { rocket = false, leave = false, pack = false } = {}) {
  const holds: Record<string, number> = rocket ? { ...SIDES, ...BRAKES } : pack ? { ...SIDES, ArrowUp: BURN, KeyW: BURN } : SIDES
  const leaves = leave ? ['ArrowDown', 'KeyS'] : []
  let leaving = false
  const jumps = rocket ? ['ArrowUp', 'KeyW'] : pack ? ['Space'] : JUMPS
  const swipes = pack ? new Pilot() : new Swipes()
  const keyboard = new Set<string>()
  let pressed = 0 // steps since a jump key went down, or 0
  const thumbs = shallowRef<{ steer: { x: number, y: number } | null, jump: { x: number, y: number, on: boolean } | null, dir: number, fly: boolean }>({ steer: null, jump: null, dir: 0, fly: false })

  const show = () => {
    const { steer, jump, dir } = swipes
    thumbs.value = { steer: steer && { x: steer.x, y: steer.y }, jump: jump && { x: jump.x, y: jump.y, on: jump.on }, dir, fly: swipes instanceof Pilot && swipes.fly }
  }

  /** the signals for the next step; call once per step */
  const next = () => {
    let all = swipes.next()
    if (pack && !!(all & BURN) !== thumbs.value.fly) show()
    for (const code of keyboard) all |= holds[code]!
    if (swipes.jump && !pack) all |= BURN
    if (leaving) all |= LEAVE
    leaving = false
    if (pressed) {
      if (pressed === 1) all |= rocket ? BOOST : HOP
      if (pressed === HIGH && !rocket) all |= BOOST
      pressed++
    }
    return all
  }

  const down = (e: PointerEvent) => {
    surface.value!.setPointerCapture(e.pointerId)
    swipes.down(e.pointerId, e.clientX, e.clientY, e.timeStamp, innerWidth)
    show()
  }
  const move = (e: PointerEvent) => {
    // browsers bundle quick movements into one event per frame: look at each
    const all = e.getCoalescedEvents?.() ?? []
    for (const p of all.length ? all : [e]) swipes.move(e.pointerId, p.clientX, p.clientY, p.timeStamp)
    show()
  }
  const up = (e: PointerEvent) => {
    swipes.up(e.pointerId)
    show()
  }
  const release = () => {
    keyboard.clear()
    pressed = 0
    swipes.release()
    show()
  }
  // at the sides, ask the phone not to take the swipe as "back"
  const edge = (e: TouchEvent) => {
    const x = e.changedTouches[0]!.clientX
    if (e.cancelable && (x < 30 || x > innerWidth - 30)) e.preventDefault()
  }
  const press = (e: KeyboardEvent) => {
    const jump = jumps.includes(e.code)
    if ((!jump && !(e.code in holds) && !leaves.includes(e.code)) || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    if (leaves.includes(e.code)) leaving ||= !e.repeat
    else if (!jump) keyboard.add(e.code)
    else if (!e.repeat) pressed = 1
  }
  const letGo = (e: KeyboardEvent) => {
    keyboard.delete(e.code)
    if (jumps.includes(e.code) && pressed > 1) pressed = 0
  }

  onMounted(() => {
    const el = surface.value!
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', release)
    el.addEventListener('touchstart', edge, { passive: false })
    addEventListener('keydown', press)
    addEventListener('keyup', letGo)
    addEventListener('blur', release)
    document.addEventListener('visibilitychange', release)
  })
  onBeforeUnmount(() => {
    removeEventListener('keydown', press)
    removeEventListener('keyup', letGo)
    removeEventListener('blur', release)
    document.removeEventListener('visibilitychange', release)
  })

  return { next, thumbs }
}
