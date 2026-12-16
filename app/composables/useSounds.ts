const MUTE_KEY = 'muted'

/** One note of a sound made in code: pitch in Hz (sliding to `to`), start and length in seconds. */
export interface Beep { hz: number, to?: number, at?: number, long: number }

/** An old console's square wave. */
function beeps(context: AudioContext, notes: Beep[]): AudioBuffer {
  const rate = context.sampleRate
  const buffer = context.createBuffer(1, Math.ceil(Math.max(...notes.map(n => (n.at ?? 0) + n.long)) * rate), rate)
  const out = buffer.getChannelData(0)
  for (const { hz, to = hz, at = 0, long } of notes) {
    const length = Math.floor(long * rate)
    let turn = 0
    for (let i = 0; i < length; i++) {
      turn += (hz + (to - hz) * i / length) / rate
      const edge = Math.min(1, i / 100, (length - i) / (rate * 0.02)) // no clicks
      out[Math.floor(at * rate) + i]! += (turn % 1 < 0.5 ? 0.12 : -0.12) * edge
    }
  }
  return buffer
}

/**
 * Short sounds for a game, by name: a file, or notes. Silent until the first tap, because browsers insist on that.
 * Muting is remembered for every game. Nothing may depend on sound: it can always fail to play.
 */
export function useSounds<Name extends string>(sounds: Record<Name, string | Beep[]>) {
  const muted = useState('muted', () => false)
  const buffers = new Map<Name, AudioBuffer>()
  let context: AudioContext | undefined

  async function unlock() {
    if (!context) {
      try {
        context = new AudioContext()
      } catch {
        return
      }
      for (const [name, sound] of Object.entries(sounds) as [Name, string | Beep[]][]) {
        if (typeof sound !== 'string') buffers.set(name, beeps(context, sound))
        else fetch(sound).then(r => r.arrayBuffer()).then(b => context!.decodeAudioData(b)).then(b => buffers.set(name, b)).catch(() => {})
      }
    }
    if (context.state !== 'running') await context.resume().catch(() => {}) // also after a phone was locked
  }

  onMounted(() => {
    try {
      muted.value = localStorage.getItem(MUTE_KEY) === '1'
    } catch {
      // storage blocked: not remembered
    }
    addEventListener('pointerup', unlock)
    addEventListener('keydown', unlock)
  })
  onBeforeUnmount(() => {
    removeEventListener('pointerup', unlock)
    removeEventListener('keydown', unlock)
    context?.close()
  })

  const playing = new Set<AudioBufferSourceNode>()

  /** Plays a sound, `delay` seconds from now. */
  function play(name: Name, delay = 0) {
    const buffer = buffers.get(name)
    if (muted.value || !buffer || context?.state !== 'running') return
    const source = new AudioBufferSourceNode(context, { buffer })
    source.connect(context.destination)
    source.onended = () => playing.delete(source)
    playing.add(source)
    source.start(context.currentTime + delay)
  }

  function toggleMute() {
    muted.value = !muted.value
    if (muted.value) playing.forEach(s => s.stop())
    try {
      localStorage.setItem(MUTE_KEY, muted.value ? '1' : '0')
    } catch {
      // storage blocked
    }
  }

  return { muted, play, toggleMute }
}
