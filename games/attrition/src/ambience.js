// The land's sound, all the time: the front, the wind, burning depots.
//   - the front: a far-off recorded battle (loop), a low rumble made in code, and
//     crackle (recorded shots and noise pops) along each segment's line, denser
//     where a segment is being pushed back, quiet where one has collapsed
//   - the wind: a loop whose level follows the round's wind speed
//   - fire: a crackling loop at each burning depot, louder as you look closer
// Everything is placed on the map and heard from where the camera looks (src/sound.js heard).
import { ctx, bus, play, loop, heard, onUnlock, preload, on } from './sound.js'

export const AMBIENCE = {
  pops: 0.6, // crackles a second on a holding segment's line…
  pushedPops: 4, // …and more, up to this many, as it is pushed back
  rumble: 0.35, // the made rumble's level at a calm front
  wind: [0.12, 0.9], // the wind's level at calm and at 12 m/s
  fire: 0.9,
}

export function makeAmbience({ camera, size }) {
  const half = size / 2, s = size
  const SEGMENT_Z = { north: s / 3, centre: 0, south: -s / 3 } // centred metres, along the front (x = 0)
  const gap = (x, z) => Math.hypot(x - camera.target.x, z - camera.target.z, camera.radius * 0.35)
  preload(['crackle-1', 'crackle-2'])
  let segments = [], started = false
  const front = loop('front', 'ambience', 0), wind = loop('wind', 'ambience', 0)
  const fires = new Map() // key → { x, z, handle }

  // a rumble made in code: brown noise under a low-pass, its level moved with the front's heat
  let rumble = null
  onUnlock(() => {
    if (!on('rumble') && !on('pops')) return
    const a = ctx(), n = a.sampleRate * 4, buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0)
    let last = 0
    for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5 }
    const src = a.createBufferSource(); src.buffer = buf; src.loop = true
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140
    const g = a.createGain(); g.gain.value = 0
    src.connect(lp); lp.connect(g); g.connect(bus('ambience')); src.start()
    rumble = { g, lp }
    noise = a.createBuffer(1, Math.floor(a.sampleRate * 0.25), a.sampleRate)
    noise.getChannelData(0).forEach((_, i, arr) => { arr[i] = Math.random() * 2 - 1 })
  })
  let noise = null
  // one gunshot-like pop made in code: a short burst of filtered noise
  function pop(gain, lowpass, at) {
    const a = ctx(); if (!a || !noise || !on('pops')) return
    const src = a.createBufferSource(); src.buffer = noise; src.playbackRate.value = 0.7 + Math.random() * 0.8
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600 + Math.random() * 1400; bp.Q.value = 0.8
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lowpass
    const g = a.createGain(), t = a.currentTime + at
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09 + Math.random() * 0.1)
    src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(bus('ambience'))
    src.start(t); src.stop(t + 0.3)
  }

  // ~4 times a second: crackle along each segment's line, and every level set from where you look
  setInterval(() => {
    if (!started || !ctx() || document.hidden) return
    let heat = 0
    for (const g of segments) {
      if (g.state === 'collapsed' && g.theirState === 'collapsed') continue
      const pushed = Math.max(g.pushed || 0, g.pushing || 0)
      const fallen = g.state === 'collapsed' || g.theirState === 'collapsed'
      const rate = fallen ? AMBIENCE.pops * 0.3 : AMBIENCE.pops + (AMBIENCE.pushedPops - AMBIENCE.pops) * pushed
      heat += fallen ? 0.1 : 0.3 + 0.7 * pushed
      const z = SEGMENT_Z[g.segment] + (Math.random() - 0.5) * s / 3, x = (Math.random() - 0.5) * 300
      const h = heard(gap(x, z))
      // this tick's share of the rate: a few pops, now and then a recorded shot
      for (let k = 0; k < 3; k++) if (Math.random() < rate * 0.25 / 3) pop(0.5 * h.gain, h.lowpass, Math.random() * 0.25)
      if (Math.random() < rate * 0.25 * 0.15) play(Math.random() < 0.6 ? 'crackle-1' : 'crackle-2', { bus: 'ambience', gain: 0.7 * h.gain, lowpass: h.lowpass, at: Math.random() * 0.25, rate: 0.9 + Math.random() * 0.25 })
    }
    heat = Math.min(1.5, heat)
    const toFront = heard(gap(0, camera.target.z))
    front.gain(Math.min(1, 0.25 + 0.5 * heat) * Math.max(0.25, toFront.gain), 1.5)
    if (rumble && on('rumble')) {
      rumble.g.gain.setTargetAtTime(AMBIENCE.rumble * (0.5 + heat) * Math.max(0.3, toFront.gain), ctx().currentTime, 0.8)
      rumble.lp.frequency.setTargetAtTime(110 + 90 * heat, ctx().currentTime, 0.8)
    }
    for (const f of fires.values()) { const h = heard(gap(f.x, f.z)); f.handle.gain(AMBIENCE.fire * h.gain, 0.5) }
  }, 250)

  return {
    /** the front's segments, as the view has them (src/front.js frontView) */
    front(list) { segments = list || []; started = true },
    /** the round's wind ({ speed }) */
    wind(w) { const k = Math.min(1, w.speed / 12); wind.gain(AMBIENCE.wind[0] + (AMBIENCE.wind[1] - AMBIENCE.wind[0]) * k, 3) },
    /** a burning depot, in centred metres */
    fire(key, x, z) { if (!fires.has(key)) fires.set(key, { x, z, handle: loop('fire', 'ambience', 0) }) },
  }
}
