<script setup lang="ts">
// Practice for the swipe controls and the three jumps, alone. Not on the games list.
import { LEFT, MAP, RIGHT, STEP, touching, way, wrap } from '#shared/dots-chase'
import { BOOST, HOP, leap, LEAP, newLeaper, PRACTICE, SKY } from '#shared/leaps'

useHead({ title: 'Swipe practice', meta: [{ name: 'robots', content: 'noindex' }] })

const surface = useTemplateRef('surface')
const { next, thumbs } = useSwipes(surface)

// without buttons the ground can be thin, so everything else is larger
const SEEN = { width: 840, height: 420 }
const canvas = useTemplateRef('canvas')
let me = newLeaper(200)
let before = me
let target: Place = { x: 700, y: MAP.floor }
const touched = ref(0)
const jumped = ref('')
const JUMPS = { '': '', 'ground': 'jump', 'air': 'double jump', 'wall': 'wall jump' }
const learned = reactive({ run: false, hop: false, high: false, air: false, wall: false })
/** one hint at a time, in the order they build on each other */
const hint = computed(() => !learned.hop ? 'Tap to hop' : !learned.high ? 'Swipe up to jump high' : !learned.air ? 'Tap again in the air' : !learned.wall ? 'Jump at a tall wall, then tap' : '')

/** a new spot for the circle: the ground or on top of something, not too near */
function hide() {
  const tops = PRACTICE.map(s => ({ x: s.x + s.w / 2, y: s.y }))
  const ground = Array.from({ length: 12 }, (_, i) => ({ x: 130 + i * 320, y: MAP.floor })).filter(p => !PRACTICE.some(s => !s.thin && Math.abs(p.x - s.x - s.w / 2) < s.w / 2 + 30))
  const far = [...tops, ...ground].filter(p => Math.abs(way(me.x, p.x)) > 350)
  target = far[Math.floor(Math.random() * far.length)]!
}

let rise = 0 // the view follows you up
let sparks: Spark[] = []
const calm = import.meta.client && matchMedia('(prefers-reduced-motion: reduce)').matches
/** one step of the rocket: a burst when lit, then a trail */
function burn() {
  sparks = sparks.map(p => ({ ...p, x: wrap(p.x + p.vx * STEP), y: Math.min(MAP.floor - 4, p.y + p.vy * STEP), age: p.age + STEP / 0.5 })).filter(p => p.age < 1)
  if (calm || !me.rocket) return
  const lit = me.rocket > before.rocket
  for (let i = 0; i < (lit ? 10 : 1); i++) {
    sparks.push({ x: wrap(me.x + (Math.random() - 0.5) * 24), y: me.y + 6, vx: (Math.random() - 0.5) * (lit ? 320 : 100), vy: 60 + Math.random() * 160, age: 0 })
  }
}

let frame = 0
let last = 0
let owed = 0
function loop(now: number) {
  frame = requestAnimationFrame(loop)
  const dt = Math.min(0.1, (now - last) / 1000)
  owed += dt
  last = now
  while (owed >= STEP) {
    owed -= STEP
    const keys = next()
    if (keys & (LEFT | RIGHT)) learned.run = true
    if (keys & HOP) learned.hop = true
    if (keys & BOOST) learned.high = true
    before = me
    me = leap(me, keys, PRACTICE)
    burn()
    if (me.last === 'air') learned.air = true
    if (me.last === 'wall') learned.wall = true
    jumped.value = me.ground ? '' : JUMPS[me.last]
    if (touching(me, target)) {
      touched.value++
      hide()
    }
  }
  const part = owed / STEP
  const at = { x: wrap(before.x + way(before.x, me.x) * part), y: before.y + (me.y - before.y) * part }
  // follow quickly, without snapping; the ground stays in view until you are high
  rise += (Math.max(0, 150 - at.y) - rise) * (1 - Math.exp(-dt * 10))
  const c = canvas.value?.getContext('2d')
  if (c) drawDots(c, { places: [at, target], eye: at, you: 0, view: SEEN, solids: PRACTICE, rise, sky: SKY, flame: me.rocket / LEAP.rocket, sparks })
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
        <p v-if="hint" class="hint left-[75%]" data-testid="hint-jump">
          {{ hint }}
        </p>
      </div>

      <p class="corner text-sm font-mono font-bold uppercase pointer-events-none" data-testid="jumped">
        {{ jumped }}
      </p>
      <p class="corner right text-right text-[0.6875rem] font-mono text-zinc-300 pointer-events-none">
        touched <b class="text-white text-base">{{ touched }}</b>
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
  top: 20%;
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
