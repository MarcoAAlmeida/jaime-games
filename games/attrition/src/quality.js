// Quality levels: what the look costs. Chosen automatically from a short
// measurement at load (start at medium; a steady 55+ fps tries high, a slow
// one drops to low), kept for the next visit, and changed by hand in Help
// (AUTO, LOW, MEDIUM, HIGH). Each level sets the shadow map's size, ambient
// occlusion, depth of field, glow, multisampling, how many point lights the
// fires may add at night, how dense the decoration is, and the rendering
// scale on high-density screens.
export const LEVELS = {
  low: { name: 'low', shadow: 1024, ssao: false, dof: false, glow: false, msaa: 1, lights: 0, decor: 0.45, scale: 1.25 },
  medium: { name: 'medium', shadow: 2048, ssao: false, dof: 'low', glow: true, msaa: 1, lights: 2, decor: 0.75, scale: 1 },
  high: { name: 'high', shadow: 4096, ssao: true, dof: 'high', glow: true, msaa: 4, lights: 4, decor: 1, scale: 1 },
}
const KEY = 'attrition.quality'

/** The setting in Help: 'auto' or a level's name. */
export function qualitySetting() {
  try { const v = localStorage.getItem(KEY); return LEVELS[v] || v === 'auto' ? v : 'auto' } catch { return 'auto' }
}
export function setQualitySetting(v) { try { localStorage.setItem(KEY, v) } catch { /* private mode */ } }
/** What auto chose last time on this device, to start from. */
const lastAuto = () => { try { return LEVELS[localStorage.getItem(KEY + '.auto')] ? localStorage.getItem(KEY + '.auto') : null } catch { return null } }

/** The level to start with: the setting, or auto's last choice, or medium. */
export function startLevel() {
  const s = qualitySetting()
  return LEVELS[s] || LEVELS[lastAuto()] || LEVELS.medium
}

/**
 * Auto: measures `ms` of frames at the current level and steps once: up to
 * high if it holds 55 fps, down to low under 32. Calls `apply(level)` on a
 * change and `done(level, fps)` at the end. Does nothing unless the setting is auto.
 */
export function measure(engine, scene, current, apply, done = () => { }, ms = 1500) {
  if (qualitySetting() !== 'auto') return done(current, null)
  let frames = 0, t0 = 0
  const o = scene.onAfterRenderObservable.add(() => {
    const now = performance.now()
    if (!t0) { t0 = now; return }
    frames++
    if (now - t0 < ms) return
    scene.onAfterRenderObservable.remove(o)
    const fps = frames * 1000 / (now - t0)
    let next = current
    if (fps >= 55 && current.name !== 'high') next = current.name === 'low' ? LEVELS.medium : LEVELS.high
    else if (fps < 32 && current.name !== 'low') next = current.name === 'high' ? LEVELS.medium : LEVELS.low
    try { localStorage.setItem(KEY + '.auto', next.name) } catch { }
    if (next !== current) apply(next)
    done(next, fps)
  })
}
