<script setup lang="ts">
import { otherSeat, ROOM_ID, type Seat } from '#shared/rooms'
import { along, BATCH, type Body, type DotsMessage, type DotsView, JUMP, LEFT, move, type MoveMessage, newBody, type ReplayMessage, RIGHT, type Role, STEP, way, wrap } from '#shared/dots-chase'
import { Playback, Predicted } from '#shared/dots-chase-net'

definePageMeta({ validate: route => ROOM_ID.test(String(route.params.id)), key: route => route.fullPath })
useHead({ title: 'Dots Chase', meta: [{ name: 'robots', content: 'noindex' }] })

const { state, online, live, you, full, opponentAway, sharing, send } = useRoom<DotsView, DotsMessage>('dots-chase-room', String(useRoute().params.id), m => onOther(m as MoveMessage | ReplayMessage))
const { muted, play, toggleMute } = useSounds({
  jump: [{ hz: 300, to: 620, long: 0.09 }],
  count: [{ hz: 440, long: 0.1 }],
  go: [{ hz: 880, long: 0.25 }],
  hurry: [{ hz: 660, long: 0.05 }],
  touch: [{ hz: 500, to: 90, long: 0.3 }],
  replay: [{ hz: 220, long: 0.08 }, { hz: 330, long: 0.08, at: 0.1 }, { hz: 220, long: 0.08, at: 0.2 }],
  win: [{ hz: 523, long: 0.1 }, { hz: 659, long: 0.1, at: 0.11 }, { hz: 784, long: 0.25, at: 0.22 }],
  lose: [{ hz: 392, long: 0.14 }, { hz: 330, long: 0.14, at: 0.15 }, { hz: 262, long: 0.3, at: 0.3 }]
})

const game = computed(() => state.value?.game)
const phase = computed(() => game.value?.phase ?? 'waiting')
const roleOf = (seat: Seat): Role => seat === game.value?.chaser ? 0 : 1
const role = computed(() => you.value === null || !game.value ? null : roleOf(you.value))
const playing = computed(() => online.value && phase.value === 'play' && role.value !== null)
const { held, touched, down, slide, up } = useDotsControls(() => playing.value && !sharing.value)

// One run is a stretch of uninterrupted play. Each starts from the room's places, counting from 1.
let run = -1
let until = 0 // when this phase ends, by this browser's clock
let me: Predicted<Body> | null = null
let shown: [Playback, Playback] = [new Playback(newBody(0)), new Playback(newBody(1))]
let batch: number[] = []
let sentAt = new Map<number, number>() // step number -> when it left
let owed = 0

let replay: { trails: ReplayMessage['trails'], from: number, spot: Place } | null = null
const replaying = ref(false)
const SLOW = 1 / 3
const BEFORE = 1500 // ms replayed
const STILL = 1200 // ms on the last picture
const calm = import.meta.client && matchMedia('(prefers-reduced-motion: reduce)').matches

watch(state, (now, before) => {
  if (!now) return
  const g = now.game
  const changed = g.run !== run || !live.value || g.phase !== before?.game.phase
  until = performance.now() + g.ms
  if (!changed) return
  const stopped = before?.game.phase === 'play'
  run = g.run
  me = now.you === null ? null : new Predicted(g.bodies[roleOf(now.you)], (body, keys) => move(body, keys, roleOf(now.you!)))
  shown = [new Playback(g.bodies[0]), new Playback(g.bodies[1])]
  batch = []
  sentAt = new Map()
  owed = 0
  if (g.phase !== 'over') endReplay()
  if (!live.value) return
  if (g.phase === 'play') play('go')
  if (g.phase === 'over' && stopped && !replaying.value) verdict()
})

function onOther(m: MoveMessage | ReplayMessage) {
  if (m.type === 'replay') {
    const [a, b] = [m.trails[0].at(-1), m.trails[1].at(-1)]
    if (!a || !b) return
    const spot = { x: wrap(a[1] + way(a[1], b[1]) / 2), y: (a[2] - 22 + b[2] - 15) / 2 }
    replay = { trails: m.trails, from: performance.now(), spot }
    replaying.value = true
    play('touch')
    play('replay', 0.35)
    return
  }
  if (m.type !== 'move' || m.run !== run) return
  if (m.role !== role.value || !me) return shown[m.role].push(m.n, m.body)
  const left = sentAt.get(m.n)
  sentAt.delete(m.n)
  if (left !== undefined) delays.push({ at: performance.now(), ms: performance.now() - left })
  const off = me.confirm(m.n, m.body)
  if (off >= 1) {
    stats.corrections++
    stats.biggest = Math.max(stats.biggest, Math.round(off))
  }
}

function endReplay() {
  replay = null
  replaying.value = false
}
function verdict() {
  play(you.value === null || game.value?.result?.winner === you.value ? 'win' : 'lose')
}

const canvas = useTemplateRef('canvas')
let frame = 0
let last = 0
let jumping = false
let ticked = 0 // the last second that beeped
let spoken = false // the touch was heard in this replay
const view = { places: [newBody(0), newBody(1)] as [Place, Place] }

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
        send({ type: 'input', run, n: me.n, keys: batch })
        batch = []
      }
    }
    const rising = !me.body.ground && me.body.vy < -400
    if (rising && !jumping) play('jump')
    jumping = rising
  }

  const c = canvas.value?.getContext('2d')
  if (!c || !game.value) return
  if (replay) return drawReplay(c, now)

  const places = [shown[0].frame(dt), shown[1].frame(dt)] as [Place, Place]
  if (me && role.value !== null) places[role.value] = me.at(playing.value ? owed / STEP : 1)
  view.places = places
  const left = Math.max(0, until - now)
  const second = Math.ceil(left / 1000)
  if (second !== ticked) {
    ticked = second
    if (online.value && phase.value === 'countdown' && second) play('count')
    if (online.value && phase.value === 'play' && second && second <= 10) play('hurry')
  }
  drawDots(c, {
    places,
    eye: places[role.value ?? 1],
    you: role.value,
    time: Math.ceil((phase.value === 'play' ? left : game.value.left) / 1000),
    count: phase.value === 'countdown' ? second : 0
  })
}

function drawReplay(c: CanvasRenderingContext2D, now: number) {
  const { trails, from, spot } = replay!
  const passed = now - from
  const ms = Math.min(0, passed * SLOW - BEFORE)
  const still = passed - BEFORE / SLOW // since the last picture
  if (ms < 0) spoken = false
  else if (!spoken) {
    spoken = true
    play('touch')
  }
  if (still > STILL) {
    endReplay()
    verdict()
    return
  }
  drawDots(c, { places: [along(trails[0], ms), along(trails[1], ms)], eye: spot, zoom: 2, you: null, burst: still > 0 && !calm ? still / 700 : undefined })
}

// measurements: on screen with ?stats in the address
let delays: { at: number, ms: number }[] = []
const stats = reactive({ delay: 0, worst: 0, corrections: 0, biggest: 0, behind: 0, gaps: 0 })
const showStats = 'stats' in useRoute().query
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  last = performance.now()
  frame = requestAnimationFrame(loop)
  timer = setInterval(() => {
    delays = delays.filter(d => d.at > performance.now() - 5000)
    if (!playing.value || role.value === null) return
    const sorted = delays.map(d => d.ms).sort((a, b) => a - b)
    stats.delay = Math.round(sorted[Math.floor(sorted.length / 2)] ?? 0)
    stats.worst = Math.round(sorted.at(-1) ?? 0)
    const other = shown[role.value === 0 ? 1 : 0]
    stats.behind = Math.round(other.behind)
    stats.gaps = other.gaps
  }, 500)
  const g = { view, stats }
  Object.defineProperty(g, 'phase', { get: () => phase.value, enumerable: true })
  Object.defineProperty(g, 'run', { get: () => run, enumerable: true })
  ;(globalThis as unknown as { __game: unknown }).__game = g // for tests and the console
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  clearInterval(timer)
})

const over = computed(() => phase.value === 'over' && !!game.value?.result)
const status = computed(() => {
  const g = game.value
  if (!state.value || !g) return 'Connecting...'
  if (!online.value) return 'Reconnecting...'
  if (replaying.value) return 'Photo finish'
  if (over.value) {
    const touch = g.result!.how === 'touch'
    if (role.value === null) return touch ? 'The square caught the circle' : 'The circle got away'
    if (role.value === 0) return touch ? 'You caught them!' : 'They got away'
    return touch ? 'Caught!' : 'You got away!'
  }
  if (phase.value === 'waiting') {
    if (!full.value) return 'Waiting for another player'
    return opponentAway.value ? 'They\'re disconnected. Paused.' : 'A player is disconnected. Paused.'
  }
  if (phase.value === 'countdown') {
    if (role.value === null) return 'Get ready'
    return role.value === 0 ? 'You\'re the square. Touch the circle!' : 'You\'re the circle. Run!'
  }
  return ''
})

// the score shown waits for the photo finish
const scores = computed(() => {
  const g = game.value
  if (!g) return [0, 0]
  return g.score.map((s, seat) => replaying.value && g.result?.winner === seat ? s - 1 : s)
})
const who = (seat: Seat) => {
  const there = state.value!.players[seat].seat
  if (there === 'free') return 'free'
  if (there === 'away' && seat !== you.value) return 'offline'
  return seat === you.value ? 'you' : you.value === null ? '' : 'them'
}
const seats = computed(() => (you.value === null ? [0, 1] : [you.value, otherSeat(you.value)]) as Seat[])
const next = () => {
  endReplay()
  send({ type: 'next' })
}
</script>

<template>
  <GameScreen>
    <div class="fixed inset-0 bg-black text-white flex items-center justify-center">
      <div class="stage">
        <canvas ref="canvas" :width="PIXELS.width" :height="PIXELS.height" class="block size-full" style="image-rendering: pixelated" aria-label="The map, with both shapes" />

        <ul v-if="state && !replaying" class="absolute left-2 top-2 w-[22%] flex flex-col gap-0.5" data-testid="players">
          <li v-for="seat in seats" :key="seat" class="flex items-center gap-1.5">
            <button
              v-if="seat === you"
              type="button"
              class="shrink-0 cursor-pointer rounded-md focus-visible:outline-2 outline-white"
              aria-label="Change your avatar"
              title="Change your avatar"
              :disabled="!online"
              data-testid="my-avatar"
              @click="send({ type: 'avatar', seed: newAvatar() })"
            >
              <PlayerAvatar :seed="state.players[seat].avatar" class="face" />
            </button>
            <PlayerAvatar v-else :seed="state.players[seat].avatar" :away="state.players[seat].seat === 'away'" class="face shrink-0" />
            <span class="size-3 lg:size-5 shrink-0" :class="{ 'rounded-full': roleOf(seat) === 1 }" :style="{ background: COLORS[roleOf(seat)] }" role="img" :aria-label="roleOf(seat) === 0 ? 'square' : 'circle'" />
            <span class="words text-xs lg:text-base">{{ who(seat) }}</span>
            <span class="words ml-auto text-lg lg:text-3xl leading-none" data-testid="score">{{ scores[seat] }}</span>
          </li>
        </ul>

        <div class="absolute right-2 top-2 flex gap-1.5">
          <UButton color="neutral" variant="solid" icon="i-lucide-qr-code" aria-label="Share" title="Share" @click="sharing = true" />
          <UButton
            color="neutral"
            variant="solid"
            :icon="muted ? 'i-lucide-volume-x' : 'i-lucide-volume-2'"
            :aria-label="muted ? 'Turn sound on' : 'Mute'"
            :title="muted ? 'Turn sound on' : 'Mute'"
            @click="toggleMute"
          />
        </div>

        <div class="absolute inset-x-[10%] flex flex-col items-center text-center pointer-events-none" :class="replaying ? 'top-[4%]' : over ? 'top-[30%]' : 'top-[58%]'">
          <p class="words text-lg lg:text-4xl" :class="{ 'bg-black/80 px-3 py-1': status }" role="status" data-testid="status">
            {{ status }}
          </p>
          <p v-if="over && !replaying && game!.result!.how === 'touch'" class="words text-sm lg:text-xl bg-black/80 px-3 pb-1 text-zinc-300">
            with {{ Math.ceil(game!.left / 1000) }} seconds left
          </p>
        </div>
        <div v-if="over" class="absolute bottom-3 left-[40.5%] w-[29%] flex gap-1.5 z-10">
          <UButton v-if="you !== null" class="grow justify-center font-mono" color="neutral" variant="solid" label="Next round" :disabled="!online" @click="next" />
          <UButton color="neutral" variant="soft" icon="i-lucide-plus" aria-label="New match" title="New match" to="/dots-chase" />
        </div>

        <dl v-if="showStats" class="stats" data-testid="stats">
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
.words { font-family: ui-monospace, monospace; font-weight: 700; text-transform: uppercase; }
.face { width: 1.375rem; height: 1.375rem; border-radius: 0.25rem; }
@media (min-width: 64rem) { .face { width: 2.25rem; height: 2.25rem; } }
.stats {
  position: absolute;
  top: 14%;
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
  background: #18181b;
  color: #fff;
  font-size: 1.5rem;
}
.right-3.key { width: calc(100% - 1.5rem); }
.key.on { background: #fff; color: #000; }
</style>
