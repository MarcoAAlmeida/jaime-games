// The cast's voices, made in code: no words, a few mumbled syllables while a
// line types out, pitched per character, the vowel coloured by the letters
// being typed. Lines over the radio start with a key-up and a squelch, and end
// with a squelch's tail.
import { ctx, bus, play, preload } from './sound.js'

/** Each character's voice: base pitch in Hz, how much it wanders, and a rasp (0..1). */
export const VOICES = {
  qasr: {
    'fire-control': { pitch: 165, wander: 0.08, rasp: 0.05 }, // young, precise
    intel: { pitch: 215, wander: 0.06, rasp: 0.05 }, // dry
    drill: { pitch: 118, wander: 0.04, rasp: 0.2 }, // by the book
    quartermaster: { pitch: 175, wander: 0.12, rasp: 0.05 }, // fussy
    barracks: { pitch: 108, wander: 0.05, rasp: 0.25 }, // tired
    commander: { pitch: 100, wander: 0.05, rasp: 0.1 },
  },
  dunes: {
    'fire-control': { pitch: 98, wander: 0.1, rasp: 0.45 }, // old, gravelly
    intel: { pitch: 245, wander: 0.16, rasp: 0.05 }, // zealous
    drill: { pitch: 135, wander: 0.18, rasp: 0.2 }, // loud and cheerful
    quartermaster: { pitch: 225, wander: 0.14, rasp: 0.15 }, // Auntie Noor
    barracks: { pitch: 92, wander: 0.1, rasp: 0.3 }, // big
    commander: { pitch: 112, wander: 0.2, rasp: 0.2 },
  },
}
// two formants per vowel (Hz): a, e, i, o, u
const FORMANT = { a: [800, 1200], e: [450, 1900], i: [300, 2300], o: [500, 900], u: [350, 750] }

preload(['radio'])
let noise = null
const noiseOf = a => {
  if (noise?.sampleRate === a.sampleRate) return noise
  noise = a.createBuffer(1, Math.floor(a.sampleRate * 0.4), a.sampleRate)
  noise.getChannelData(0).forEach((_, i, d) => { d[i] = Math.random() * 2 - 1 })
  return noise
}

/** One syllable, now: a buzzing tone through two vowel formants, with a short swell. */
export function syllable(nation, role, letters) {
  const a = ctx(); if (!a) return
  const v = VOICES[nation]?.[role] || { pitch: 150, wander: 0.1, rasp: 0.1 }
  const vowel = (letters.toLowerCase().match(/[aeiou]/) || ['a'])[0]
  const t = a.currentTime, len = 0.07 + Math.random() * 0.06
  const f0 = v.pitch * (1 + (Math.random() * 2 - 1) * v.wander)
  const osc = a.createOscillator(); osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(f0, t); osc.frequency.linearRampToValueAtTime(f0 * (0.92 + Math.random() * 0.12), t + len)
  const out = a.createGain(); out.gain.value = 0
  out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.32, t + 0.015); out.gain.setTargetAtTime(0, t + len * 0.6, len * 0.25)
  for (const [k, f] of FORMANT[vowel].entries()) {
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = k ? 9 : 6
    const g = a.createGain(); g.gain.value = k ? 0.6 : 1
    osc.connect(bp); bp.connect(g); g.connect(out)
  }
  if (v.rasp) { // a breathy, gravelly edge
    const n = a.createBufferSource(); n.buffer = noiseOf(a); n.playbackRate.value = 0.6
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.7
    const g = a.createGain(); g.gain.value = v.rasp * 0.5
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t, Math.random() * 0.2); n.stop(t + len + 0.1)
  }
  out.connect(bus('voices'))
  osc.start(t); osc.stop(t + len + 0.15)
}

/** A radio squelch: a hiss through the radio's narrow band, `long` for the end of a line. */
export function squelch(long = false) {
  const a = ctx(); if (!a) return
  const t = a.currentTime, len = long ? 0.22 : 0.12
  const n = a.createBufferSource(); n.buffer = noiseOf(a)
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600
  const g = a.createGain()
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.01); g.gain.setValueAtTime(0.22, t + len * 0.6); g.gain.linearRampToValueAtTime(0, t + len)
  n.connect(hp); hp.connect(lp); lp.connect(g); g.connect(bus('voices'))
  n.start(t); n.stop(t + len + 0.02)
}

/** The start of a line over the radio: the key-up click, and a squelch. */
export function keyUp() { play('radio', { bus: 'voices', gain: 0.5 }); squelch() }
