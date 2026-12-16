import { JUMP, LEFT, RIGHT } from '#shared/dots-chase'

const KEYS: Record<string, number> = { ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT, ArrowUp: JUMP, KeyW: JUMP, Space: JUMP }

/**
 * Left, right and jump, from the keyboard and from any number of fingers. Put `down`, `move` and
 * `up` on the pads; each finger is followed by itself, and a thumb can slide from left to right.
 */
export function useDotsControls(enabled: () => boolean) {
  const keyboard = new Set<string>()
  const fingers = ref(new Map<number, number>())
  const touched = computed(() => [...fingers.value.values()].reduce((all, k) => all | k, 0))

  /** the buttons held right now */
  const held = () => {
    let all = touched.value
    for (const code of keyboard) all |= KEYS[code]!
    return enabled() ? all : 0
  }

  const side = (e: PointerEvent) => {
    const r = (e.currentTarget as Element).getBoundingClientRect()
    return e.clientX < r.left + r.width / 2 ? LEFT : RIGHT
  }
  function down(e: PointerEvent, pad: 'walk' | 'jump') {
    (e.currentTarget as Element).setPointerCapture(e.pointerId)
    fingers.value.set(e.pointerId, pad === 'jump' ? JUMP : side(e))
  }
  function slide(e: PointerEvent) {
    if (fingers.value.has(e.pointerId)) fingers.value.set(e.pointerId, side(e))
  }
  const up = (e: PointerEvent) => fingers.value.delete(e.pointerId)

  const press = (e: KeyboardEvent) => {
    if (!(e.code in KEYS) || e.ctrlKey || e.metaKey || e.altKey || !enabled()) return
    e.preventDefault() // no scrolling, and Space doesn't press a focused button
    keyboard.add(e.code)
  }
  const release = (e: KeyboardEvent) => {
    if (keyboard.delete(e.code)) e.preventDefault()
  }
  const releaseAll = () => {
    keyboard.clear()
    fingers.value.clear()
  }

  onMounted(() => {
    addEventListener('keydown', press)
    addEventListener('keyup', release)
    addEventListener('blur', releaseAll)
    document.addEventListener('visibilitychange', releaseAll)
  })
  onBeforeUnmount(() => {
    removeEventListener('keydown', press)
    removeEventListener('keyup', release)
    removeEventListener('blur', releaseAll)
    document.removeEventListener('visibilitychange', releaseAll)
  })

  return { held, touched, down, slide, up }
}
