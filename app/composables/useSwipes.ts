import { JUMP, LEFT, RIGHT } from '#shared/dots-chase'
import { type RunMode, Swipes } from '#shared/swipes'

const KEYS: Record<string, number> = { ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT, ArrowUp: JUMP, KeyW: JUMP, Space: JUMP }

/**
 * Play with two thumbs and no buttons; see shared/swipes.ts. `surface` is the element that covers
 * the screen. Also takes the keyboard. `thumbs` says where to draw each thumb's trace.
 */
export function useSwipes(surface: Readonly<Ref<HTMLElement | null>>, mode: Ref<RunMode>) {
  const swipes = new Swipes()
  const keyboard = new Set<string>()
  const thumbs = shallowRef<{ steer: { x: number, y: number } | null, jump: { x: number, y: number, on: boolean } | null, dir: number }>({ steer: null, jump: null, dir: 0 })
  const tuning = reactive({ took: 0, missed: 0 })

  const show = () => {
    const { steer, jump, dir } = swipes
    thumbs.value = { steer: steer && { x: steer.x, y: steer.y }, jump: jump && { x: jump.x, y: jump.y, on: jump.on }, dir }
    tuning.took = Math.round(swipes.took)
    tuning.missed = swipes.missed
  }

  /** the buttons held right now */
  const held = () => {
    let all = swipes.keys(performance.now())
    for (const code of keyboard) all |= KEYS[code]!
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
    swipes.up(e.pointerId, e.timeStamp)
    show()
  }
  const release = () => {
    keyboard.clear()
    swipes.release()
    show()
  }
  // at the sides, ask the phone not to take the swipe as "back"
  const edge = (e: TouchEvent) => {
    const x = e.changedTouches[0]!.clientX
    if (e.cancelable && (x < 30 || x > innerWidth - 30)) e.preventDefault()
  }
  const press = (e: KeyboardEvent) => {
    if (!(e.code in KEYS) || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    keyboard.add(e.code)
  }
  const letGo = (e: KeyboardEvent) => keyboard.delete(e.code)

  watch(mode, (m) => {
    swipes.mode = m
    release()
  }, { immediate: true })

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

  return { held, thumbs, tuning }
}
