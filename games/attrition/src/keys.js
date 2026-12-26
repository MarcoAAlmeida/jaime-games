// The keyboard, for playing on a desktop. Held keys move the camera, each
// frame, as long as they are down; the others press the button they stand
// for, so they do what it does, when it can be pressed. Full screen's F is in
// src/fullscreen.js. KEYS is what Help shows.
const RATE = { pan: 0.7, turn: 1.3, tilt: 0.7, zoom: 1.3 } // a second held: screen heights, radians, radians, e-folds
// by the key's place on the keyboard, so WASD is a cross on any layout
const HELD = {
  ArrowLeft: ['x', -1], KeyA: ['x', -1], ArrowRight: ['x', 1], KeyD: ['x', 1],
  ArrowUp: ['y', 1], KeyW: ['y', 1], ArrowDown: ['y', -1], KeyS: ['y', -1],
  KeyQ: ['turn', -1], KeyE: ['turn', 1], PageUp: ['tilt', 1], PageDown: ['tilt', -1],
}
const SIGN = { '+': 1, '=': 1, '-': -1, _: -1 } // by what they type: they move about between layouts
const PRESS = { ' ': '#pauseBtn', Enter: '#skipBtn', Escape: '#mapBtn, #unit.picked #unitClose' } // Escape: the dossier, or the unit picked
export const KEYS = [
  ['ARROWS · W A S D', 'move over the map'], ['Q · E', 'turn left, right'], ['PAGE UP · DOWN', 'tilt toward the horizon, back'], ['+ · −', 'zoom in, out'],
  ['SPACE', 'pause, resume'], ['ENTER', 'next phase; START in setup'], ['1 – 5', 'an advisor; again closes it'], ['ESC', 'dismiss the dossier, or the unit'], ['F', 'full screen'],
]
/** What a held key does to the camera: [axis, direction], or null. */
export const heldBy = e => HELD[e.code] || (SIGN[e.key] ? ['zoom', SIGN[e.key]] : null)
/** The button a key presses, as a selector, or null. */
export const pressedBy = (e, setup) => /^[1-5]$/.test(e.key) ? `#chips button:nth-of-type(${e.key})` : setup && e.key === 'Enter' ? '#startBtn' : PRESS[e.key] || null

/** `moves()`: whether the camera takes keys now; `plays()`: whether the buttons do. */
export function makeKeys({ scene, camera, moves, plays }) {
  const down = new Map() // code → [axis, direction]
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea')) return // the browser's, or typing
    const held = heldBy(e)
    if (held) { if (moves()) { e.preventDefault(); down.set(e.code, held) } return }
    if (!plays() || (e.key === ' ' || e.key === 'Enter') && e.target.closest?.('button, a, [role=button]')) return // a button reached with Tab takes its own
    const el = [...document.querySelectorAll(pressedBy(e, document.body.dataset.phase === 'setup') || '#none')].find(b => b.getClientRects().length)
    if (!el) return
    e.preventDefault()
    if (!e.repeat && !el.disabled) el.click()
  })
  addEventListener('keyup', e => down.delete(e.code))
  addEventListener('blur', () => down.clear())
  document.addEventListener('visibilitychange', () => down.clear())
  // a button clicked keeps the focus, and would take the next SPACE or ENTER for itself
  addEventListener('click', e => { if (e.detail) document.activeElement?.closest?.('button, [role=button]')?.blur() })
  scene.onBeforeRenderObservable.add(() => {
    if (!down.size) return
    if (!moves()) return down.clear()
    const go = { x: 0, y: 0, turn: 0, tilt: 0, zoom: 0 }, dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000)
    for (const axis of new Set([...down.values()].map(h => h[0]))) go[axis] = Math.sign([...down.values()].reduce((a, [x, d]) => a + (x === axis ? d : 0), 0))
    const k = go.x && go.y ? Math.SQRT1_2 : 1 // no faster on the diagonal
    camera.drive({ x: go.x * k * RATE.pan * dt, y: go.y * k * RATE.pan * dt, turn: go.turn * RATE.turn * dt, tilt: go.tilt * RATE.tilt * dt, zoom: go.zoom * RATE.zoom * dt })
  })
}
