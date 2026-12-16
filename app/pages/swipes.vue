<script setup lang="ts">
// Practice for the swipe controls, alone, on the Dots Chase map. Not on the games list.
import { JUMP, LEFT, MAP, move, newBody, RIGHT, SOLIDS, STEP, touching, way, wrap } from '#shared/dots-chase'
import type { RunMode } from '#shared/swipes'

useHead({ title: 'Swipe practice', meta: [{ name: 'robots', content: 'noindex' }] })

const MODES: { value: RunMode, label: string, how: string }[] = [
  { value: 'hold', label: 'Hold', how: 'Lift your thumb to stop' },
  { value: 'keep', label: 'Keep going', how: 'Tap on the left to stop' }
]
const mode = ref<RunMode>('hold')
const surface = useTemplateRef('surface')
const { held, thumbs, tuning } = useSwipes(surface, mode)

// without buttons the ground can be thin, so everything else is larger
const SEEN = { width: 840, height: 420 }
const canvas = useTemplateRef('canvas')
let me = newBody(0)
let before = me
let target: Place = { x: 700, y: MAP.floor }
const touched = ref(0)
const learned = reactive({ run: false, jump: false })

/** a new spot for the circle: the ground or a shelf, not too near */
function hide() {
  const shelves = SOLIDS.filter(s => s.y <= MAP.floor - 80).map(s => ({ x: s.x + s.w / 2, y: s.y }))
  const ground = Array.from({ length: 12 }, (_, i) => ({ x: 130 + i * 320, y: MAP.floor })).filter(p => !SOLIDS.some(s => !s.thin && Math.abs(p.x - s.x - s.w / 2) < s.w / 2 + 30))
  const far = [...shelves, ...ground].filter(p => Math.abs(way(me.x, p.x)) > 350)
  target = far[Math.floor(Math.random() * far.length)]!
}

let frame = 0
let last = 0
let owed = 0
function loop(now: number) {
  frame = requestAnimationFrame(loop)
  owed += Math.min(0.1, (now - last) / 1000)
  last = now
  while (owed >= STEP) {
    owed -= STEP
    const keys = held()
    if (keys & (LEFT | RIGHT)) learned.run = true
    if (keys & JUMP) learned.jump = true
    before = me
    me = move(me, keys, 0)
    if (touching(me, target)) {
      touched.value++
      hide()
    }
  }
  const part = owed / STEP
  const at = { x: wrap(before.x + way(before.x, me.x) * part), y: before.y + (me.y - before.y) * part }
  const c = canvas.value?.getContext('2d')
  if (c) drawDots(c, { places: [at, target], eye: at, you: 0, view: SEEN })
}
onMounted(() => {
  last = performance.now()
  frame = requestAnimationFrame(loop)
  ;(globalThis as unknown as { __game: unknown }).__game = { get me() { return me } } // for tests
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
</script>

<template>
  <GameScreen>
    <div class="fixed inset-0 bg-black text-white flex items-center justify-center">
      <div class="stage">
        <canvas ref="canvas" :width="SEEN.width / 2" :height="SEEN.height / 2" class="block size-full" style="image-rendering: pixelated" aria-label="The map" />
      </div>

      <div ref="surface" class="absolute inset-0 touch-none" data-testid="surface" @contextmenu.prevent>
        <span v-if="thumbs.steer" class="thumb" :style="{ left: `${thumbs.steer.x}px`, top: `${thumbs.steer.y}px` }">
          <UIcon v-if="thumbs.dir" :name="thumbs.dir < 0 ? 'i-lucide-chevron-left' : 'i-lucide-chevron-right'" />
        </span>
        <span v-if="thumbs.jump" class="thumb" :class="{ on: thumbs.jump.on }" :style="{ left: `${thumbs.jump.x}px`, top: `${thumbs.jump.y}px` }">
          <UIcon v-if="thumbs.jump.on" name="i-lucide-chevron-up" />
        </span>
        <p v-if="!learned.run" class="hint left-[25%]" data-testid="hint-run">
          <UIcon name="i-lucide-move-horizontal" class="size-8" />
          Swipe to run
        </p>
        <p v-if="!learned.jump" class="hint left-[75%]" data-testid="hint-jump">
          <UIcon name="i-lucide-move-up" class="size-8" />
          Swipe up to jump
        </p>
      </div>

      <div class="corner flex flex-col gap-1 items-start">
        <div class="flex" role="radiogroup" aria-label="How running works">
          <button
            v-for="m in MODES"
            :key="m.value"
            type="button"
            role="radio"
            :aria-checked="mode === m.value"
            class="px-2.5 py-2 text-xs font-mono font-bold cursor-pointer focus-visible:outline-2 outline-white"
            :class="mode === m.value ? 'bg-white text-black' : 'bg-zinc-800 text-white'"
            @click="mode = m.value"
          >
            {{ m.label }}
          </button>
        </div>
        <p class="text-[0.6875rem] font-mono text-zinc-300 pointer-events-none">
          {{ MODES.find(m => m.value === mode)!.how }}
        </p>
      </div>
      <p class="corner right text-right text-[0.6875rem] font-mono text-zinc-300 pointer-events-none" data-testid="tuning">
        touched <b class="text-white text-base">{{ touched }}</b><br>
        swipe {{ tuning.took }} ms, missed {{ tuning.missed }}
      </p>
    </div>
  </GameScreen>
</template>

<style scoped>
.stage { aspect-ratio: 2; width: min(100dvw, 200dvh); }
.corner { position: absolute; top: max(0.5rem, env(safe-area-inset-top)); left: max(0.5rem, env(safe-area-inset-left)); }
.corner.right { left: auto; right: max(0.5rem, env(safe-area-inset-right)); }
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
.thumb.on { background: rgb(255 255 255 / 0.2); }
.hint {
  position: absolute;
  top: 45%;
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
