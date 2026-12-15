const MUTE_KEY = 'muted'

/**
 * Short sounds for a game, by name. Silent until the first tap, because browsers insist on that.
 * Muting is remembered for every game. Nothing may depend on sound: it can always fail to play.
 */
export function useSounds<Name extends string>(files: Record<Name, string>) {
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
      for (const [name, file] of Object.entries(files) as [Name, string][]) {
        fetch(file).then(r => r.arrayBuffer()).then(b => context!.decodeAudioData(b)).then(b => buffers.set(name, b)).catch(() => {})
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
