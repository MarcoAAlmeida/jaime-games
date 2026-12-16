<script setup lang="ts">
// Step 1: only movement, with measurements on screen. The game itself comes after it feels right.
import { otherSeat, ROOM_ID } from '#shared/rooms'
import { BATCH, type DotsView, type InputMessage, JUMP, LEFT, type MoveMessage, newBody, RIGHT, STEP } from '#shared/dots-chase'
import { Playback, Predicted } from '#shared/dots-chase-net'

definePageMeta({ validate: route => ROOM_ID.test(String(route.params.id)), key: route => route.fullPath })
useHead({ title: 'Dots Chase', meta: [{ name: 'robots', content: 'noindex' }] })

const { state, online, live, you, full, opponentAway, sharing, send } = useRoom<DotsView, InputMessage>('dots-chase-room', String(useRoute().params.id), m => onMove(m as MoveMessage))
const playing = computed(() => online.value && full.value && you.value !== null && !opponentAway.value)
const { held, touched, down, slide, up } = useDotsControls(() => playing.value && !sharing.value)

let me: Predicted | null = null
let shown: [Playback, Playback] = [new Playback(newBody(0)), new Playback(newBody(1))]
let batch: number[] = []
let sentAt = new Map<number, number>() // step number -> when it left

// measurements
let delays: { at: number, ms: number }[] = []
const stats = reactive({ delay: 0, worst: 0, corrections: 0, biggest: 0, behind: 0, gaps: 0 })

// after every new connection the room's places are the truth, and our step count starts again
watch(state, (now) => {
  if (!now || live.value) return
  me = now.you === null ? null : new Predicted(now.game.bodies[now.you], now.you)
  shown = [new Playback(now.game.bodies[0]), new Playback(now.game.bodies[1])]
  batch = []
  sentAt = new Map()
})

function onMove(m: MoveMessage) {
  if (m.type !== 'move') return
  if (m.seat !== you.value || !me) return shown[m.seat].push(m.n, m.body)
  const left = sentAt.get(m.n)
  if (left === undefined) return // answers to an earlier connection
  sentAt.delete(m.n)
  delays.push({ at: performance.now(), ms: performance.now() - left })
  const off = me.confirm(m.n, m.body)
  if (off >= 1) {
    stats.corrections++
    stats.biggest = Math.max(stats.biggest, Math.round(off))
  }
}

const canvas = useTemplateRef('canvas')
let frame = 0
let last = 0
let owed = 0

function loop(now: number) {
  frame = requestAnimationFrame(loop)
  const dt = Math.min(0.1, (now - last) / 1000) // a page coming back doesn't rush to catch up
  last = now
  if (me && playing.value) {
    owed += dt
    while (owed >= STEP) {
      owed -= STEP
      const keys = held()
      me.step(keys)
      batch.push(keys)
      if (batch.length === BATCH) {
        sentAt.set(me.n, performance.now())
        send({ type: 'input', n: me.n, keys: batch })
        batch = []
      }
    }
  }
  const places = [shown[0].frame(dt), shown[1].frame(dt)] as [Place, Place]
  if (me && you.value !== null) places[you.value] = me.at(owed / STEP)
  const c = canvas.value?.getContext('2d')
  if (c) drawDots(c, places, you.value ?? 1, you.value)
  view.places = places
}
const view = { places: [newBody(0), newBody(1)] as [Place, Place] }

function resize() {
  const el = canvas.value
  if (!el) return
  el.width = Math.round(el.clientWidth * Math.min(2, devicePixelRatio))
  el.height = el.width / 2
}

let timer: ReturnType<typeof setInterval> | undefined
let watcher: ResizeObserver | undefined
onMounted(() => {
  resize()
  watcher = new ResizeObserver(resize)
  watcher.observe(canvas.value!)
  last = performance.now()
  frame = requestAnimationFrame(loop)
  timer = setInterval(() => {
    delays = delays.filter(d => d.at > performance.now() - 5000)
    const sorted = delays.map(d => d.ms).sort((a, b) => a - b)
    stats.delay = Math.round(sorted[Math.floor(sorted.length / 2)] ?? 0)
    stats.worst = Math.round(sorted.at(-1) ?? 0)
    const other = you.value === null ? null : shown[otherSeat(you.value)]
    stats.behind = Math.round(other?.behind ?? 0)
    stats.gaps = other?.gaps ?? 0
  }, 500)
  ;(globalThis as unknown as { __game: unknown }).__game = { view, stats } // for tests and the console
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  clearInterval(timer)
  watcher?.disconnect()
})

const status = computed(() => {
  if (!state.value) return 'Connecting...'
  if (!online.value) return 'Reconnecting...'
  if (you.value === null) return 'Watching'
  if (!full.value) return 'Waiting for another player'
  if (opponentAway.value) return 'They\'re disconnected'
  return you.value === 0 ? 'You\'re the square' : 'You\'re the circle'
})
</script>

<template>
  <GameScreen>
    <div class="fixed inset-0 bg-black flex items-center justify-center">
      <div class="stage">
        <canvas ref="canvas" class="block size-full" aria-label="The map, with both shapes" />

        <p class="absolute left-3 top-3 w-[22%] text-white text-sm lg:text-xl font-semibold leading-tight" role="status" data-testid="status">
          {{ status }}
        </p>
        <UButton class="absolute right-3 top-3" size="sm" color="neutral" variant="solid" icon="i-lucide-qr-code" label="Share" @click="sharing = true" />

        <dl v-if="you !== null" class="stats" data-testid="stats">
          <div><dt>delay</dt><dd>{{ stats.delay }} ms, worst {{ stats.worst }}</dd></div>
          <div><dt>corrected</dt><dd>{{ stats.corrections }}x, up to {{ stats.biggest }} px</dd></div>
          <div><dt>other shown</dt><dd>{{ stats.behind }} ms late</dd></div>
          <div><dt>stops</dt><dd>{{ stats.gaps }}</dd></div>
        </dl>

        <template v-if="you !== null">
          <div class="pad left-0 w-[40%]" data-testid="walk" @pointerdown="down($event, 'walk')" @pointermove="slide" @pointerup="up" @pointercancel="up" @contextmenu.prevent>
            <span class="key left-3" :class="{ on: touched & LEFT }"><UIcon name="i-lucide-arrow-left" /></span>
            <span class="key left-[calc(50%+0.375rem)]" :class="{ on: touched & RIGHT }"><UIcon name="i-lucide-arrow-right" /></span>
          </div>
          <div class="pad right-0 w-[30%]" data-testid="jump" @pointerdown="down($event, 'jump')" @pointerup="up" @pointercancel="up" @contextmenu.prevent>
            <span class="key right-3" :class="{ on: touched & JUMP }"><UIcon name="i-lucide-arrow-up" /></span>
          </div>
        </template>
      </div>
    </div>
    <ShareMatch v-model:open="sharing" title="Play Dots Chase with me" />
  </GameScreen>
</template>

<style scoped>
/* always 2:1, so nobody sees more of the map than anyone else; clear of notches */
.stage {
  position: relative;
  aspect-ratio: 2;
  width: min(100dvw - env(safe-area-inset-left) - env(safe-area-inset-right), 200dvh);
}
.stats {
  position: absolute;
  top: 13.5%;
  left: 0;
  right: 0;
  display: flex;
  justify-content: center;
  gap: 0.25rem 1rem;
  color: #d4d4d8;
  font: 0.625rem/1.25 ui-monospace, monospace;
  pointer-events: none;
}
.stats div { display: flex; gap: 0.375rem; }
.stats dt { color: #a1a1aa; }
/* the pads reach higher than the buttons you see, for thumbs that don't look */
.pad { position: absolute; bottom: 0; height: 45%; touch-action: none; display: none; }
@media (any-pointer: coarse) { .pad { display: block; } }
.key {
  position: absolute;
  bottom: 0.625rem;
  width: calc(50% - 1.125rem);
  height: calc(46% - 1.25rem);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 0.5rem;
  background: #18181b;
  color: #fff;
  font-size: 1.5rem;
}
.right-3.key { width: calc(100% - 1.5rem); }
.key.on { background: #fff; color: #000; }
@media (min-width: 64rem) { .stats { font-size: 0.875rem; } }
</style>
