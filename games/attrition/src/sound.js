// Attrition's sound: Web Audio, silent until the first touch (the same one
// that goes full screen; browsers allow sound only after one), with a mute
// button remembered between visits, and every volume in VOLUME.
//
// Files are short mono WAVs (Ogg isn't safe on every iPhone), cut from their
// sources by scripts/cut-sounds.mjs (sounds.json): one-shots from public/sounds/,
// long loops from the media bucket's sounds/. A file that doesn't load stays silent.
//
//   play(name, { bus, gain, rate, at, lowpass })   a one-shot; at: seconds from now
//   loop(name, bus)                                a looping sound: .gain(v, seconds), .stop()
//   ctx(), bus(name)                               for sounds made in code (src/sounds/*.js)

/** Sounds switched off for now, by name, until the sound design is redone. Nothing is deleted:
 *  take a name out to hear it again. Made-in-code sounds have names too (rumble, pops: src/ambience.js). */
export const OFF = new Set([
  'front', 'rumble', 'pops', 'crackle-1', 'crackle-2', 'wind', 'fire', // the front and the land, all the time
  'impact-far-1', 'impact-far-2', // the far-off roll under a distant burst
])
export const on = name => !OFF.has(name)

/** Every volume, 0..1. The buses multiply into master. Help's sliders scale effects, voices and ambience (remembered). */
export const VOLUME = { master: 0.9, effects: 0.85, ambience: 0.5, voices: 0.55, ui: 0.45, music: 0.6 }
const LEVELS = 'attrition.levels'
const levels = (() => { try { return JSON.parse(localStorage.getItem(LEVELS)) || {} } catch { return {} } })()
/** A bus's level as the player set it, 0..1 (1: as VOLUME has it). */
export const levelOf = name => levels[name] ?? 1
export function setLevel(name, v) {
  levels[name] = Math.min(1, Math.max(0, v))
  try { localStorage.setItem(LEVELS, JSON.stringify(levels)) } catch { }
  if (buses[name]) buses[name].gain.setTargetAtTime(VOLUME[name] * levels[name], audio.currentTime, 0.05)
}

const MEDIA = import.meta.env.MEDIA || ''
const BASE = import.meta.env.BASE_URL || '/'
const LOOPS = new Set(['front', 'wind', 'fire']) // in the media bucket; everything else in public/
const MUTED = 'attrition.muted'

let audio = null, master = null
const buses = {}, buffers = new Map(), loading = new Map()
let muted = (() => { try { return localStorage.getItem(MUTED) === '1' } catch { return false } })()
const listeners = new Set()

/** The first touch: make the context (or wake it), and start loading the files. */
export function unlock() {
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    // iPhone: 'ambient' respects the silent switch and mixes with the phone's own audio
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient' } catch { }
    audio = new AC({ latencyHint: 'interactive' })
    master = audio.createGain(); master.connect(audio.destination)
    for (const [name, v] of Object.entries(VOLUME)) if (name !== 'master') { buses[name] = audio.createGain(); buses[name].gain.value = v * levelOf(name); buses[name].connect(master) }
    setMuted(muted)
    for (const l of listeners) l()
  }
  if (audio.state !== 'running') audio.resume().catch(() => { })
}
/** Calls back once sound has been unlocked (at once if it already is). */
export function onUnlock(f) { if (audio) f(); else listeners.add(f) }
export const ctx = () => audio
export const bus = name => buses[name] || master
export const isMuted = () => muted
export function setMuted(m) {
  muted = m
  try { localStorage.setItem(MUTED, m ? '1' : '0') } catch { }
  if (master) master.gain.setTargetAtTime(m ? 0 : VOLUME.master, audio.currentTime, 0.05)
}
// quiet while the page is hidden
document.addEventListener('visibilitychange', () => {
  if (!audio) return
  if (document.hidden) audio.suspend().catch(() => { }); else audio.resume().catch(() => { })
})

/** A decoded file, loaded once; null if it couldn't be. */
export function load(name) {
  if (!audio) return Promise.resolve(null)
  if (buffers.has(name)) return Promise.resolve(buffers.get(name))
  if (!loading.has(name)) {
    const url = LOOPS.has(name) ? (MEDIA ? `${MEDIA}sounds/${name}.wav` : '') : `${BASE}sounds/${name}.wav`
    loading.set(name, (url ? fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))).then(b => audio.decodeAudioData(b)) : Promise.reject(new Error('no media')))
      .then(b => { buffers.set(name, b); return b })
      .catch(e => { console.warn(`sound ${name}: ${e.message}`); buffers.set(name, null); return null }))
  }
  return loading.get(name)
}
/** Loads files ahead, so the first time they play there is no wait. */
export const preload = names => onUnlock(() => names.filter(on).forEach(load))

/** A one-shot. `lowpass` in Hz dulls it (distance); `at` delays it (seconds). Returns nothing if sound is off. */
export async function play(name, { bus: b = 'effects', gain = 1, rate = 1, at = 0, lowpass = 0 } = {}) {
  if (!audio || muted || OFF.has(name)) return
  const buf = await load(name)
  if (!buf) return
  const src = audio.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate
  const g = audio.createGain(); g.gain.value = gain
  let head = src
  if (lowpass) { const f = audio.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; head.connect(f); head = f }
  head.connect(g); g.connect(bus(b))
  src.start(audio.currentTime + Math.max(0, at))
}

/** A looping sound on a bus, faded in; .gain(v, s) moves its level over s seconds, .stop() fades it out. */
export function loop(name, b = 'ambience', level = 1) {
  const handle = { level, node: null, gain(v, s = 1) { handle.level = v; if (handle.node) handle.node.gain.setTargetAtTime(v, audio.currentTime, s / 3) }, stop() { handle.stopped = true; if (handle.node) { handle.node.gain.setTargetAtTime(0, audio.currentTime, 0.3); const n = handle.src; setTimeout(() => n?.stop(), 1500) } } }
  onUnlock(async () => {
    if (OFF.has(name)) return
    const buf = await load(name)
    if (!buf || handle.stopped) return
    const src = audio.createBufferSource(); src.buffer = buf; src.loop = true
    const g = audio.createGain(); g.gain.value = 0; src.connect(g); g.connect(bus(b))
    src.start(audio.currentTime, Math.random() * buf.duration) // each starts somewhere in its loop
    g.gain.setTargetAtTime(handle.level, audio.currentTime, 0.6)
    handle.node = g; handle.src = src
  })
  return handle
}

/** How a sound at `metres` from the listener is heard: quieter, duller, and later at the speed of sound scaled to the playback (`scale`: playback seconds per real second). */
export const SPEED_OF_SOUND = 343
export function heard(metres, scale = 1, ground = metres) { // ground: the distance along the ground, which sets the delay
  const d = Math.max(1, metres)
  return {
    gain: Math.min(1, Math.pow(700 / d, 0.75)),
    lowpass: Math.max(450, Math.min(18000, 18000 * Math.pow(350 / d, 0.8))),
    at: Math.max(0, ground) / SPEED_OF_SOUND * scale,
  }
}
