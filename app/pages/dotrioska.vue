<script setup lang="ts">
// Dotrioska: one big mine, one player, on this device only. The rules are in shared/dotrioska.ts.
import { LEFT, RIGHT, STEP } from '#shared/dots-chase'
import { type Event, Mine, MINE, SEEN } from '#shared/dotrioska'

useHead({ title: 'Dotrioska' })

const surface = useTemplateRef('surface')
const { next, thumbs } = useSwipes(surface, { pack: true, leave: true })
const { muted, play, toggleMute } = useSounds<Event | 'fly' | 'tick' | 'open'>({
  daze: [{ hz: 200, to: 70, long: 0.15 }, { hz: 900, to: 700, at: 0.18, long: 0.08 }, { hz: 900, to: 700, at: 0.3, long: 0.08 }],
  empty: [{ hz: 120, long: 0.05 }, { hz: 90, at: 0.08, long: 0.08 }],
  cell: [{ hz: 660, long: 0.06 }, { hz: 990, at: 0.06, long: 0.1 }],
  key: [{ hz: 784, long: 0.08 }, { hz: 988, at: 0.09, long: 0.08 }, { hz: 1319, at: 0.18, long: 0.2 }],
  door: [{ hz: 130, to: 260, long: 0.25 }, { hz: 523, at: 0.26, long: 0.12 }],
  locked: [{ hz: 140, long: 0.07 }, { hz: 110, at: 0.1, long: 0.1 }],
  open: [{ hz: 98, to: 392, long: 0.5 }, { hz: 523, at: 0.5, long: 0.1 }, { hz: 784, at: 0.62, long: 0.2 }],
  zap: [{ hz: 1400, to: 500, long: 0.07 }],
  hit: [{ hz: 500, to: 900, long: 0.06 }, { hz: 300, to: 80, at: 0.06, long: 0.12 }],
  hurt: [{ hz: 260, to: 140, long: 0.1 }],
  clank: [{ hz: 1900, to: 1700, long: 0.04 }, { hz: 1300, at: 0.04, long: 0.05 }],
  wake: [{ hz: 70, to: 160, long: 0.35 }, { hz: 110, to: 60, at: 0.36, long: 0.3 }],
  dart: [{ hz: 500, to: 1500, long: 0.08 }],
  leave: [{ hz: 440, to: 220, long: 0.1 }],
  tick: [{ hz: 1200, long: 0.03 }],
  blast: [{ hz: 160, to: 30, long: 0.6 }, { hz: 90, to: 35, long: 0.5 }],
  fly: [{ hz: 95, to: 80, long: 0.04 }],
  lamp: [{ hz: 523, long: 0.06 }, { hz: 784, at: 0.07, long: 0.1 }],
  lost: [{ hz: 400, to: 60, long: 0.4 }],
  over: [{ hz: 220, long: 0.15 }, { hz: 165, at: 0.18, long: 0.15 }, { hz: 110, at: 0.36, long: 0.35 }],
  saved: [{ hz: 523, long: 0.1 }, { hz: 659, at: 0.11, long: 0.1 }, { hz: 784, at: 0.22, long: 0.1 }, { hz: 1047, at: 0.33, long: 0.3 }]
})

const ENDS = { '': '', 'shaft': 'You found the big shaft!', 'lives': 'Out of lives' }

const canvas = useTemplateRef('canvas')
let mine = new Mine()
let before: Place = { x: mine.x, y: mine.y }
let blasts: { x: number, y: number, age: number }[] = []
const playing = ref(false)
/** the start screen, until the first run */
const splash = ref(true)
const leaving = ref(false)
let opened = 0 // when the start screen came, and when it was tapped
let tapped = 0
let calm = false
/** on phones the first tap is only for full screen (GameScreen asks on the same tap); the second one starts */
const asked = ref(true)
let askedAt = 0
const sharing = ref(false)
function begin() {
  if (!splash.value || leaving.value || sharing.value) return
  if (!asked.value) {
    asked.value = true
    askedAt = performance.now()
    return
  }
  if (performance.now() - askedAt < 600) return // the click that follows the same tap
  leaving.value = true
  tapped = performance.now()
  play('open')
}
const full = () => {
  if (document.fullscreenElement && !asked.value) asked.value = true
}
const key = (e: KeyboardEvent) => {
  if (['Enter', 'Space', 'ArrowUp', 'KeyW'].includes(e.code) && !e.repeat) begin()
}
/** a few words in the middle */
const message = ref('')
let told: ReturnType<typeof setTimeout> | undefined
function tell(text: string) {
  message.value = text
  clearTimeout(told)
  told = setTimeout(() => (message.value = ''), 3000)
}
const shown = reactive({ fuel: 100, sticks: MINE.sticks, lives: MINE.lives, over: '' as Mine['over'], held: '' })
const learned = reactive({ walk: false, fly: false, stop: false, shoot: false, leave: false })
/** near a weak wall: time to say how dynamite works */
const wall = ref(false)
const keyboard = ref(false)
const moving = computed(() => {
  const k = keyboard.value
  if (!learned.walk) return k ? '← → to walk' : 'Swipe to walk'
  if (!learned.fly) return k ? 'Hold ↑ to fly' : 'Press and hold to fly'
  if (!learned.stop && !k) return 'Slide down to stop flying'
  return ''
})
const hint = computed(() => {
  const k = keyboard.value
  if (wall.value && !learned.leave) return k ? 'Press ↓ to leave dynamite, then run!' : 'Swipe down to leave dynamite, then run!'
  if (!learned.shoot) return k ? 'Space to shoot' : 'Tap to shoot'
  return ''
})

// the buttons listen to `pointerup` too: after a quick swipe, phones can swallow the next click
function start() {
  if (playing.value) return
  mine = new Mine(1, Math.floor(Math.random() * 2 ** 31))
  before = { x: mine.x, y: mine.y }
  blasts = []
  show()
  playing.value = true
}
function show() {
  shown.fuel = Math.ceil(mine.fuel * 100)
  shown.sticks = mine.sticks
  shown.lives = mine.lives
  shown.over = mine.over
  shown.held = mine.held.join('')
}

let taps = 0
function tick() {
  const keys = next()
  if (!playing.value) return
  before = { x: mine.x, y: mine.y }
  mine.step(keys)
  if (Math.abs(mine.x - before.x) + Math.abs(mine.y - before.y) > 60) before = { x: mine.x, y: mine.y } // back at the lamp: no sliding there
  if (keys & (LEFT | RIGHT)) learned.walk = true
  if (mine.flying && mine.vy < -100) learned.fly = true
  if (mine.events.includes('zap') && ++taps > 1) learned.shoot = true
  if (learned.fly && !mine.flying && thumbs.value.steer) learned.stop = true
  if (mine.events.includes('daze')) tell('Ouch! Fly a little before you land.')
  if (mine.events.includes('empty')) tell('Out of fuel. Stand still to fill up.')
  if (mine.events.includes('leave')) learned.leave = true
  const col = Math.floor(mine.x / 40)
  const row = Math.floor((mine.y - 4) / 40)
  wall.value = mine.tile(col, row + 1) === '%' || [-3, -2, -1, 1, 2, 3].some(d => mine.tile(col + d, row) === '%')
  for (const e of mine.events) play(e)
  if (mine.events.includes('locked')) tell(`Locked. It needs the ${mine.locked === 'Y' ? 'yellow' : 'blue'} key.`)
  if (mine.events.includes('key')) tell(mine.held.length === 1 ? 'The yellow key! Some bars opened.' : 'The blue key!')
  if (mine.flying && mine.t % 5 === 0) play('fly')
  if (mine.bombs.length && mine.t % 15 === 0) play('tick')
  blasts.push(...mine.blasts.map(b => ({ ...b, age: 0 })))
  show()
  if (mine.over && mine.events.length) setTimeout(() => (playing.value = false), 900)
}

let frame = 0
let last = 0
let owed = 0
let upright: MediaQueryList | undefined
function loop(now: number) {
  frame = requestAnimationFrame(loop)
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (!upright?.matches) owed += dt // a phone held upright shows the cover: wait
  while (owed >= STEP) {
    owed -= STEP
    tick()
  }
  blasts = blasts.map(b => ({ ...b, age: b.age + dt / 0.6 })).filter(b => b.age < 1)
  const part = mine.over || mine.lost ? 1 : owed / STEP
  const at = { x: before.x + (mine.x - before.x) * part, y: before.y + (mine.y - before.y) * part }
  const c = canvas.value?.getContext('2d')
  if (c) drawMine(c, { mine, at, view: viewOf(at), blasts })
  if (!splash.value) return
  const gone = leaving.value ? (now - tapped) / 1000 : null
  if (gone !== null && gone >= (calm ? 0 : OPENING)) {
    splash.value = false
    start()
  } else if (c) drawSplash(c, (now - opened) / 1000, gone, calm)
}

onMounted(() => {
  keyboard.value = !matchMedia('(any-pointer: coarse)').matches
  upright = matchMedia('(orientation: portrait) and (pointer: coarse)')
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  asked.value = keyboard.value || !document.fullscreenEnabled || !!document.fullscreenElement
  document.addEventListener('fullscreenchange', full) // a tap on the share button goes full screen too
  addEventListener('keydown', key)
  opened = last = performance.now()
  frame = requestAnimationFrame(loop)
  ;(globalThis as unknown as { __game: unknown }).__game = { get mine() { return mine } } // for tests
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  removeEventListener('keydown', key)
  document.removeEventListener('fullscreenchange', full)
  clearTimeout(told)
})
</script>

<template>
  <GameScreen>
    <div class="fixed inset-0 bg-black text-white flex items-center justify-center font-mono">
      <div class="stage">
        <canvas ref="canvas" :width="SEEN.width / 2" :height="SEEN.height / 2" class="block size-full" style="image-rendering: pixelated" aria-label="The mine" />
      </div>

      <div ref="surface" class="absolute inset-0 touch-none" data-testid="surface" @contextmenu.prevent>
        <span v-if="thumbs.steer" class="thumb" :style="{ left: `${thumbs.steer.x}px`, top: `${thumbs.steer.y}px` }">
          <UIcon v-if="thumbs.fly" name="i-lucide-fan" class="absolute -top-8 text-2xl animate-spin" />
          <UIcon v-if="thumbs.dir" :name="thumbs.dir < 0 ? 'i-lucide-chevron-left' : 'i-lucide-chevron-right'" />
        </span>
        <span v-if="thumbs.jump" class="thumb" :style="{ left: `${thumbs.jump.x}px`, top: `${thumbs.jump.y}px` }" />
        <template v-if="playing && !shown.over">
          <p v-if="moving" class="hint left-[25%]" data-testid="hint-walk">
            {{ moving }}
          </p>
          <p v-if="message" class="hint left-1/2 top-[70%]! text-yellow-300" role="status" data-testid="message">
            {{ message }}
          </p>
          <p v-if="hint" class="hint left-[72%]" data-testid="hint">
            {{ hint }}
          </p>
        </template>
      </div>

      <div v-if="!splash" class="status" data-testid="status">
        <span class="flex items-center gap-1.5" :aria-label="`Fuel ${shown.fuel}%`">
          <UIcon name="i-lucide-fuel" class="text-yellow-300" />
          <span class="block w-28 h-3 border-2 border-white">
            <span class="block h-full" :class="shown.fuel < 30 ? 'bg-red-500' : 'bg-yellow-300'" :style="{ width: `${shown.fuel}%` }" />
          </span>
        </span>
        <span class="flex items-center gap-1"><UIcon name="i-lucide-bomb" class="text-red-400" aria-label="Dynamite" />{{ shown.sticks }}</span>
        <span class="flex items-center gap-1"><UIcon name="i-lucide-heart" class="text-orange-400" aria-label="Lives" />{{ shown.lives }}</span>
        <UIcon v-for="k in shown.held" :key="k" name="i-lucide-key-round" :style="{ color: KEYS[k] }" :aria-label="k === 'Y' ? 'Yellow key' : 'Blue key'" />
      </div>

      <div v-if="splash && !leaving" class="absolute inset-0 flex flex-col items-center justify-end pb-[5dvh] text-center" data-testid="splash" @pointerup="begin">
        <div class="bg-black/80 px-5 py-2">
          <h1 class="text-3xl font-bold tracking-widest">
            DOTRIOSKA
          </h1>
          <p class="text-xs text-zinc-300 my-1">
            Two keys, two doors, and the big shaft to the next doll
          </p>
          <button type="button" class="px-4 py-1 font-bold text-yellow-300" @click="begin">
            {{ keyboard ? 'Press Enter to start' : asked ? 'Tap to start' : 'Tap for full screen' }}
          </button>
        </div>
      </div>

      <div v-if="!playing && !splash" class="absolute inset-0 flex items-center justify-center bg-black/60">
        <div class="bg-black border-2 border-white px-6 py-4 text-center max-w-[26rem]" role="status" data-testid="panel">
          <p class="text-xl font-bold">
            {{ ENDS[shown.over] }}
          </p>
          <p class="text-sm mt-1 mb-3">
            {{ shown.over === 'shaft' ? 'It leads to the next doll. That part is still being built.' : 'The big shaft is still down there.' }}
          </p>
          <UButton size="lg" color="neutral" @pointerup="start" @click="start">
            Play again
          </UButton>
        </div>
      </div>

      <div class="mute flex gap-1">
        <UButton v-if="!playing" color="neutral" variant="ghost" size="lg" icon="i-lucide-qr-code" aria-label="Share this game" class="text-white" data-testid="share-game" @click="sharing = true" />
        <UButton color="neutral" variant="ghost" size="lg" :icon="muted ? 'i-lucide-volume-x' : 'i-lucide-volume-2'" :aria-label="muted ? 'Turn sound on' : 'Mute'" class="text-white" @click="toggleMute" />
      </div>
    </div>
    <ShareMatch v-model:open="sharing" title="Play Dotrioska" art="doll" solo />
  </GameScreen>
</template>

<style scoped>
.stage { aspect-ratio: 2; width: min(100dvw, 200dvh); }
.status {
  position: absolute;
  top: max(0.5rem, env(safe-area-inset-top));
  left: max(0.75rem, env(safe-area-inset-left));
  display: flex;
  gap: 1rem;
  padding: 0.25rem 0.5rem;
  background: rgb(0 0 0 / 0.8);
  font-weight: 700;
  font-size: 0.875rem;
  pointer-events: none;
}
.mute {
  position: absolute;
  top: max(0.5rem, env(safe-area-inset-top));
  right: max(0.75rem, env(safe-area-inset-right));
  color: #fff;
}
.thumb {
  position: absolute;
  width: 4rem;
  height: 4rem;
  margin: -2rem;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2.5rem;
  border: 2px solid rgb(255 255 255 / 0.35);
  color: rgb(255 255 255 / 0.7);
  pointer-events: none;
}
.hint {
  position: absolute;
  top: 18%;
  width: max-content;
  max-width: 45%;
  transform: translateX(-50%);
  padding: 0.5rem 0.75rem;
  background: rgb(0 0 0 / 0.8);
  text-align: center;
  font-weight: 700;
  font-size: 0.875rem;
  pointer-events: none;
}
</style>
