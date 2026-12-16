<script setup lang="ts">
// Dots Drop: one player, on this device only. The rules are in shared/drop.ts.
import { LEFT, RIGHT, STEP } from '#shared/dots-chase'
import { Drop, type Event, metres, WIDTH } from '#shared/drop'

useHead({ title: 'Dots Drop' })

const surface = useTemplateRef('surface')
const { next, thumbs } = useSwipes(surface, { rocket: true })
const { muted, play, toggleMute } = useSounds<Event | 'burn'>({
  burn: [{ hz: 70, to: 55, long: 0.07 }],
  kick: [{ hz: 160, to: 620, long: 0.2 }],
  empty: [{ hz: 120, long: 0.05 }, { hz: 90, at: 0.08, long: 0.08 }],
  cell: [{ hz: 660, long: 0.06 }, { hz: 990, at: 0.06, long: 0.1 }],
  full: [{ hz: 523, long: 0.06 }, { hz: 784, at: 0.07, long: 0.08 }],
  land: [{ hz: 180, to: 120, long: 0.06 }],
  crumble: [{ hz: 240, to: 90, long: 0.3 }],
  zone: [{ hz: 392, long: 0.09 }, { hz: 523, at: 0.1, long: 0.09 }, { hz: 784, at: 0.2, long: 0.16 }],
  best: [{ hz: 784, long: 0.08 }, { hz: 1047, at: 0.09, long: 0.2 }],
  crash: [{ hz: 300, to: 40, long: 0.45 }],
  burnt: [{ hz: 110, to: 35, long: 0.5 }]
})

// as much of the shaft as the screen is tall, within reason so that it stays fair
const height = ref(760)
const measure = () => {
  height.value = Math.round(Math.min(910, Math.max(640, WIDTH * innerHeight / innerWidth)) / 2) * 2
}

const BEST = 'dots-drop-best'
const best = ref(0)
const depth = ref(0)
const over = ref<Drop['over']>('')
const record = ref(false)
const learned = reactive({ steer: false, brake: false, kick: false, refuel: false })
const hint = computed(() => !learned.brake ? { icon: 'i-lucide-flame', text: 'Hold to brake' } : !learned.kick ? { icon: 'i-lucide-move-up', text: 'Swipe up to kick' } : !learned.refuel ? { icon: 'i-lucide-fuel', text: 'Land to refuel' } : null)
/** shown the first time the lava comes into view */
const warning = ref(false)
let warned = false

const canvas = useTemplateRef('canvas')
let game = new Drop(1)
let before = { x: game.x, y: game.y }
let sparks: Spark[] = []
let ended = 0 // when the run ended

function start() {
  game = new Drop(Math.floor(Math.random() * 2 ** 31), best.value)
  before = { x: game.x, y: game.y }
  sparks = []
  over.value = ''
  record.value = false
  depth.value = 0
}
/** any tap or jump key, once there has been time to see what happened */
function again() {
  if (over.value && performance.now() - ended > 600) start()
}
function end() {
  ended = performance.now()
  over.value = game.over
  depth.value = metres(game.deepest)
  if (depth.value <= best.value) return
  record.value = true
  best.value = depth.value
  try {
    localStorage.setItem(BEST, String(best.value))
  } catch {
    // storage blocked: not remembered
  }
}

let calm = false
let sideways: MediaQueryList | undefined
function tick() {
  const keys = next()
  if (game.over) return
  before = { x: game.x, y: game.y }
  game.step(keys)
  if (keys & (LEFT | RIGHT)) learned.steer = true
  if (game.burning) learned.brake = true
  if (game.kicked === 0) learned.kick = true
  if (game.ground && game.started && game.fuel === 1) learned.refuel = true
  if (!warned && game.lava > game.y - height.value * EYE) {
    warned = warning.value = true
    setTimeout(() => (warning.value = false), 2500)
  }
  for (const e of game.events) play(e)
  if (game.burning && game.t % 5 === 0) play('burn')

  sparks = sparks.map(p => ({ ...p, x: p.x + p.vx * STEP, y: p.y + p.vy * STEP, age: p.age + STEP / 0.5 })).filter(p => p.age < 1)
  const lit = game.kicked === 0 ? 10 : game.kicked < 14 || (game.burning && game.t % 2) ? 1 : 0
  for (let i = 0; i < lit && !calm; i++) {
    sparks.push({ x: game.x + (Math.random() - 0.5) * 24, y: game.y + 8, vx: (Math.random() - 0.5) * (lit > 1 ? 320 : 100), vy: game.vy + 120 + Math.random() * 160, age: 0 })
  }
  depth.value = metres(game.deepest)
  if (game.over) end()
}

let frame = 0
let last = 0
let owed = 0
function loop(now: number) {
  frame = requestAnimationFrame(loop)
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (!sideways?.matches) owed += dt // a phone held sideways shows the cover: wait
  while (owed >= STEP) {
    owed -= STEP
    tick()
  }
  const part = game.over ? 1 : owed / STEP
  const at = { x: before.x + (game.x - before.x) * part, y: before.y + (game.y - before.y) * part }
  const c = canvas.value?.getContext('2d')
  if (c) drawDrop(c, { game, at, height: height.value, sparks, burst: game.over ? Math.min(1, (now - ended) / 700) : undefined })
}
const key = (e: KeyboardEvent) => {
  if (['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(e.code) && !e.repeat) again()
}

onMounted(() => {
  try {
    best.value = Number(localStorage.getItem(BEST)) || 0
  } catch {
    // storage blocked
  }
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  sideways = matchMedia('(orientation: landscape) and (pointer: coarse)')
  measure()
  start()
  addEventListener('resize', measure)
  addEventListener('keydown', key)
  last = performance.now()
  frame = requestAnimationFrame(loop)
  ;(globalThis as unknown as { __game: unknown }).__game = { get drop() { return game } } // for tests
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  removeEventListener('resize', measure)
  removeEventListener('keydown', key)
})
</script>

<template>
  <GameScreen upright>
    <div class="fixed inset-0 bg-zinc-900 text-white flex items-center justify-center">
      <div class="stage" :style="{ aspectRatio: `${WIDTH} / ${height}`, width: `min(100dvw, ${100 * WIDTH / height}dvh)` }">
        <canvas ref="canvas" :width="WIDTH / 2" :height="height / 2" class="block size-full" style="image-rendering: pixelated" aria-label="The shaft" />

        <p class="score" data-testid="depth">
          {{ depth }} m
          <span v-if="best" class="block text-xs font-normal text-yellow-300">best {{ best }} m</span>
        </p>

        <div v-if="over" class="absolute inset-x-0 top-[42%] flex justify-center">
          <div role="status" class="bg-black border-2 border-white px-6 py-4 text-center font-mono" data-testid="over">
            <p class="text-sm">
              {{ over === 'crash' ? 'Too fast!' : 'The lava got you' }}
            </p>
            <p class="text-4xl font-bold my-1">
              {{ depth }} m
            </p>
            <p v-if="record" class="text-sm text-yellow-300">
              Your best so far
            </p>
            <p class="text-sm mt-2">
              Tap to fall again
            </p>
          </div>
        </div>
      </div>

      <div ref="surface" class="absolute inset-0 touch-none" data-testid="surface" @pointerdown="again" @contextmenu.prevent>
        <span v-if="thumbs.steer" class="thumb" :style="{ left: `${thumbs.steer.x}px`, top: `${thumbs.steer.y}px` }">
          <UIcon v-if="thumbs.dir" :name="thumbs.dir < 0 ? 'i-lucide-chevron-left' : 'i-lucide-chevron-right'" />
        </span>
        <span v-if="thumbs.jump" class="thumb" :style="{ left: `${thumbs.jump.x}px`, top: `${thumbs.jump.y}px` }">
          <UIcon name="i-lucide-flame" class="text-3xl" />
        </span>
        <template v-if="!over">
          <p v-if="warning" class="hint left-1/2 top-[45%]! text-orange-400" role="status" data-testid="warning">
            Don't stop for long!
          </p>
          <p v-if="!learned.steer" class="hint left-[25%]" data-testid="hint-steer">
            <UIcon name="i-lucide-move-horizontal" class="size-8" />
            Swipe to steer
          </p>
          <p v-if="hint" class="hint left-[75%]" data-testid="hint-rocket">
            <UIcon :name="hint.icon" class="size-8" />
            {{ hint.text }}
          </p>
        </template>
      </div>

      <UButton
        class="mute"
        color="neutral"
        variant="ghost"
        size="xl"
        :icon="muted ? 'i-lucide-volume-x' : 'i-lucide-volume-2'"
        :aria-label="muted ? 'Turn sound on' : 'Mute'"
        @click="toggleMute"
      />
    </div>
  </GameScreen>
</template>

<style scoped>
.stage { position: relative; }
.score {
  position: absolute;
  top: max(0.75rem, env(safe-area-inset-top));
  left: 1.25rem;
  font: 700 1.5rem ui-monospace, monospace;
  text-shadow: 0 0 4px #000, 0 0 4px #000;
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
  top: 62%;
  white-space: nowrap;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.5rem 0.75rem;
  background: rgb(0 0 0 / 0.8);
  font: 700 0.875rem ui-monospace, monospace;
  pointer-events: none;
}
</style>
