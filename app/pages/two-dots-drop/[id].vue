<script setup lang="ts">
import { BATCH, type InputMessage, LEFT, RIGHT, STEP } from '#shared/dots-chase'
import { Playback, Predicted } from '#shared/dots-chase-net'
import { METRE, WIDTH } from '#shared/drop'
import { otherSeat, ROOM_ID, type Seat } from '#shared/rooms'
import { type Bomb, lavaAt, matchOver, newRacer, race, type RaceMove, type Racer, shaftFrom, type TntMessage, type TwoView, without } from '#shared/two-drop'

definePageMeta({ validate: route => ROOM_ID.test(String(route.params.id)), key: route => route.fullPath })
useHead({ title: 'Two Dots Drop', meta: [{ name: 'robots', content: 'noindex' }] })

const { state, online, live, you, full, opponentAway, sharing, send } = useRoom<TwoView, InputMessage | { type: 'next' }>('two-drop-room', String(useRoute().params.id), m => onOther(m as RaceMove | TntMessage))
const surface = useTemplateRef('surface')
const { next, thumbs } = useSwipes(surface, { rocket: true, leave: true })

const { muted, play, toggleMute } = useSounds({
  burn: [{ hz: 70, to: 55, long: 0.07 }],
  kick: [{ hz: 160, to: 620, long: 0.2 }],
  land: [{ hz: 180, to: 120, long: 0.06 }],
  full: [{ hz: 523, long: 0.06 }, { hz: 784, at: 0.07, long: 0.08 }],
  cell: [{ hz: 660, long: 0.06 }, { hz: 990, at: 0.06, long: 0.1 }],
  bump: [{ hz: 240, to: 480, long: 0.06 }, { hz: 480, to: 200, at: 0.06, long: 0.08 }],
  stun: [{ hz: 300, to: 60, long: 0.3 }],
  tumble: [{ hz: 700, to: 300, long: 0.1 }, { hz: 600, to: 250, at: 0.12, long: 0.1 }, { hz: 500, to: 200, at: 0.24, long: 0.12 }],
  crate: [{ hz: 330, long: 0.06 }, { hz: 330, at: 0.09, long: 0.1 }],
  leave: [{ hz: 440, to: 220, long: 0.1 }],
  tick: [{ hz: 1200, long: 0.03 }],
  blast: [{ hz: 160, to: 30, long: 0.6 }, { hz: 90, to: 35, long: 0.5 }],
  count: [{ hz: 440, long: 0.1 }],
  go: [{ hz: 880, long: 0.25 }],
  win: [{ hz: 523, long: 0.1 }, { hz: 659, at: 0.11, long: 0.1 }, { hz: 784, at: 0.22, long: 0.25 }],
  lose: [{ hz: 392, long: 0.14 }, { hz: 330, at: 0.15, long: 0.14 }, { hz: 262, at: 0.3, long: 0.3 }]
})

const game = computed(() => state.value?.game)
const phase = computed(() => game.value?.phase ?? 'waiting')
const playing = computed(() => online.value && phase.value === 'play' && you.value !== null)

// One run is a stretch of uninterrupted play. Each starts from the room's places, counting from 1.
let run = -1
let until = 0
let began = 0 // when the round's clock was at zero, by this browser's
let shaft = shaftFrom(0)
let taken: number[] = []
let bombs: Bomb[] = []
let blasts: { x: number, y: number, age: number }[] = []
let me: Predicted<Racer> | null = null
let racers: [Racer, Racer] = [newRacer(0), newRacer(1)]
let shown: [Playback, Playback] = [new Playback(racers[0]), new Playback(racers[1])]
let batch: number[] = []
let sentAt = new Map<number, number>()
let owed = 0
let t = 0
const stats = reactive({ delay: 0, bumps: 0, blasts: 0, biggest: 0 })
const showStats = 'stats' in useRoute().query

watch(state, (now, before) => {
  if (!now) return
  const g = now.game
  until = performance.now() + g.ms
  if (g.run === run && live.value && g.phase === before?.game.phase) return
  if (live.value && g.phase === 'play') play('go')
  if (live.value && g.phase === 'over' && before?.game.phase === 'play') play(now.you === null || g.result?.winner === now.you ? 'win' : 'lose')
  run = g.run
  began = performance.now() - g.elapsed
  shaft = without(shaftFrom(g.seed), g.gone)
  taken = g.taken
  bombs = g.bombs
  blasts = []
  racers = [...g.bodies]
  me = now.you === null ? null : new Predicted(g.bodies[now.you], (body, keys) => race(body, keys, shaft), x => x)
  shown = [new Playback(g.bodies[0]), new Playback(g.bodies[1])]
  batch = []
  sentAt = new Map()
  owed = 0
  heard = me?.body ?? null
})

/** What just happened to you, told by how your shape changed since the last picture. */
let heard: Racer | null = null
const spoken = new Map<string, number>()
function listen(now: Racer) {
  const was = heard
  heard = now
  if (!was || was === now) return
  // a correction from the room can make the same thing happen twice
  const say = (name: Parameters<typeof play>[0]) => {
    if (t - (spoken.get(name) ?? -99) < 12) return
    spoken.set(name, t)
    play(name)
  }
  if (now.kicked < was.kicked) say('kick')
  if (now.stun > was.stun) say('stun')
  else if (now.ground && !was.ground && !now.stun) say('land')
  if (now.tumble > was.tumble) say('tumble')
  if (now.apart > was.apart) say('bump')
  if (now.tnt && !was.tnt) say('crate')
  if (!now.tnt && was.tnt) say('leave')
  if (now.fuel > was.fuel + 0.1) say('cell')
  else if (now.ground && now.fuel === 1 && was.fuel < 1) say('full')
  if (now.burning && t - (spoken.get('burn') ?? -99) >= 5) {
    spoken.set('burn', t)
    play('burn')
  }
}

function onOther(m: RaceMove | TntMessage) {
  if (m.run !== run) return
  if (m.type === 'tnt') {
    bombs = m.bombs
    shaft = without(shaft, m.gone)
    for (const at of m.at ?? []) blasts.push({ ...at, age: 0 })
    stats.blasts += m.at?.length ?? 0
    if (m.at) play('blast')
    return
  }
  if (m.taken) taken = m.taken
  if (m.bumped) stats.bumps++
  if (m.seat !== you.value || !me) {
    racers[m.seat] = m.body
    // a bump is told between two steps; their next step shows where it took them
    if (!m.bumped) shown[m.seat].push(m.n, m.body)
    return
  }
  const left = sentAt.get(m.n)
  sentAt.delete(m.n)
  if (left !== undefined) stats.delay = Math.round(stats.delay ? stats.delay * 0.9 + (performance.now() - left) * 0.1 : performance.now() - left)
  stats.biggest = Math.max(stats.biggest, Math.round(me.confirm(m.n, m.body)))
}

// as much of the shaft as the screen is tall, within reason so that it stays fair
const height = ref(760)
const measure = () => {
  height.value = Math.round(Math.min(910, Math.max(640, WIDTH * innerHeight / innerWidth)) / 2) * 2
}
const depth = ref(0)
/** carrying TNT, until the first one was left */
const hint = ref(false)
const learned = reactive({ steer: false, brake: false, kick: false, refuel: false })
let ticked = 0
let knows = false
/** the other one, while off screen */
const away = reactive({ where: '' as '' | 'up' | 'down', metres: 0, x: 0 })

const canvas = useTemplateRef('canvas')
let frame = 0
let last = 0
function loop(now: number) {
  frame = requestAnimationFrame(loop)
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  t += dt * 60
  if (me && playing.value) {
    owed += dt
    while (owed >= STEP) {
      owed -= STEP
      const keys = next()
      const had = me.body.tnt
      me.step(keys)
      if (had && !me.body.tnt) knows = true
      if (keys & (LEFT | RIGHT)) learned.steer = true
      if (me.body.burning) learned.brake = true
      if (me.body.kicked === 0) learned.kick = true
      if (me.body.ground && me.body.y > 1 && me.body.fuel === 1) learned.refuel = true
      batch.push(keys)
      if (batch.length === BATCH) {
        sentAt.set(me.n, performance.now())
        send({ type: 'input', run, n: me.n, keys: batch })
        batch = []
      }
    }
  } else next() // taps made while waiting don't count

  const c = canvas.value?.getContext('2d')
  if (!c || !game.value) return
  const at = [shown[0].frame(dt), shown[1].frame(dt)] as [Place, Place]
  const seat = you.value
  if (me && seat !== null) {
    racers[seat] = me.body
    at[seat] = me.at(playing.value ? owed / STEP : 1)
  }
  if (me && playing.value) listen(me.body)
  hint.value = !!me?.body.tnt && !knows && playing.value
  blasts = blasts.map(b => ({ ...b, age: b.age + dt / 0.6 })).filter(b => b.age < 1)
  const follow = seat ?? (at[1].y > at[0].y ? 1 : 0)
  const other = otherSeat(follow)
  const gap = at[other].y - at[follow].y
  away.where = gap < -height.value * EYE ? 'up' : gap > height.value * (1 - EYE) + 44 ? 'down' : ''
  away.metres = Math.round(Math.abs(gap) / METRE)
  away.x = Math.min(85, Math.max(15, at[other].x / WIDTH * 100))
  depth.value = Math.max(0, Math.floor(at[follow].y / METRE))
  const elapsed = phase.value === 'play' ? now - began : game.value.elapsed
  // a tick for every second of the countdown, and quicker ones for a fuse
  const beat = phase.value === 'countdown' ? Math.ceil((until - now) / 1000) : phase.value === 'play' && bombs.length ? -Math.floor(now / 250) : 0
  if (beat !== ticked && beat && online.value) play(beat > 0 ? 'count' : 'tick')
  ticked = beat
  drawTwo(c, {
    shaft, taken, racers, at, follow, you: seat, height: height.value, t: Math.floor(t),
    lava: lavaAt(elapsed), bombs, elapsed, blasts,
    count: phase.value === 'countdown' ? Math.ceil(Math.max(0, until - now) / 1000) : 0
  })
}
onMounted(() => {
  measure()
  addEventListener('resize', measure)
  last = performance.now()
  frame = requestAnimationFrame(loop)
  // for tests and the console
  const g = { stats, get phase() { return phase.value }, get me() { return me?.body }, get racers() { return racers }, get shaft() { return shaft } }
  ;(globalThis as unknown as { __game: unknown }).__game = g
})
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  removeEventListener('resize', measure)
})

const over = computed(() => phase.value === 'over' && !!game.value?.result)
const finished = computed(() => over.value && matchOver(game.value!))
const status = computed(() => {
  const g = game.value
  if (!state.value || !g) return 'Connecting...'
  if (!online.value) return 'Reconnecting...'
  if (over.value) {
    const { winner, how } = g.result!
    const won = winner === you.value
    if (you.value === null) return `The ${winner ? 'circle' : 'square'} wins${finished.value ? ' the match' : ''}`
    if (finished.value) return won ? 'You win the match!' : 'They win the match'
    if (how === 'lava') return won ? 'The lava got them!' : 'The lava got you'
    return won ? 'You got there first!' : 'They got there first'
  }
  if (phase.value === 'waiting') {
    if (!full.value) return 'Waiting for another player'
    return opponentAway.value ? 'They\'re disconnected. Paused.' : 'A player is disconnected. Paused.'
  }
  if (phase.value === 'countdown') return you.value === null ? 'Get ready' : `You're the ${you.value ? 'circle' : 'square'}`
  return ''
})
const who = (seat: Seat) => {
  const there = state.value!.players[seat].seat
  if (there === 'free') return 'free'
  if (there === 'away' && seat !== you.value) return 'offline'
  return seat === you.value ? 'you' : you.value === null ? '' : 'them'
}
const seats = computed(() => (you.value === null ? [0, 1] : [you.value, otherSeat(you.value)]) as Seat[])
</script>

<template>
  <GameScreen upright>
    <div class="fixed inset-0 bg-zinc-900 text-white flex items-center justify-center font-mono font-bold">
      <div class="relative" :style="{ aspectRatio: `${WIDTH} / ${height}`, width: `min(100dvw, ${100 * WIDTH / height}dvh)` }">
        <canvas ref="canvas" :width="WIDTH / 2" :height="height / 2" class="block size-full" style="image-rendering: pixelated" aria-label="The shaft, with both shapes" />
      </div>

      <div ref="surface" class="absolute inset-0 touch-none" data-testid="surface" @contextmenu.prevent>
        <span v-if="thumbs.steer" class="thumb" :style="{ left: `${thumbs.steer.x}px`, top: `${thumbs.steer.y}px` }">
          <UIcon v-if="thumbs.dir" :name="thumbs.dir < 0 ? 'i-lucide-chevron-left' : 'i-lucide-chevron-right'" />
        </span>
        <span v-if="thumbs.jump" class="thumb" :style="{ left: `${thumbs.jump.x}px`, top: `${thumbs.jump.y}px` }">
          <UIcon name="i-lucide-flame" class="text-3xl" />
        </span>
      </div>

      <ul v-if="state" class="corner left-4 flex flex-col gap-1 text-sm pointer-events-none" data-testid="players">
        <li v-for="seat in seats" :key="seat" class="flex items-center gap-2">
          <button
            v-if="seat === you"
            type="button"
            class="pointer-events-auto shrink-0 cursor-pointer rounded-md focus-visible:outline-2 outline-white"
            aria-label="Change your avatar"
            title="Change your avatar"
            :disabled="!online"
            data-testid="my-avatar"
            @click="send({ type: 'avatar', seed: newAvatar() })"
          >
            <PlayerAvatar :seed="state.players[seat].avatar" class="size-7 rounded" />
          </button>
          <PlayerAvatar v-else :seed="state.players[seat].avatar" :away="state.players[seat].seat === 'away'" class="size-7 rounded shrink-0" />
          <span class="size-4" :class="{ 'rounded-full': seat === 1 }" :style="{ background: COLORS[seat] }" role="img" :aria-label="seat ? 'circle' : 'square'" />
          <span class="w-14">{{ who(seat) }}</span>
          <span class="text-lg leading-none" data-testid="score">{{ game!.score[seat] }}</span>
        </li>
      </ul>
      <div class="corner right-4 flex flex-col items-end gap-1">
        <div class="flex gap-1.5">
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
        <p class="text-sm pointer-events-none" data-testid="depth">
          {{ depth }} / 300 m
        </p>
      </div>

      <p v-if="away.where && full" class="away" :class="away.where" :style="{ left: `${away.x}%` }" data-testid="away">
        <UIcon :name="away.where === 'up' ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'" />
        {{ away.metres }} m
      </p>

      <RocketHints v-if="playing || (phase === 'countdown' && you !== null)" class="absolute inset-0" :learned="learned" :tnt="hint" />

      <div v-if="status" class="absolute inset-x-4 top-[38%] flex flex-col items-center gap-3 text-center pointer-events-none">
        <p class="bg-black border-2 border-white px-4 py-2 text-lg" role="status" data-testid="status">
          {{ status }}
        </p>
        <ul v-if="phase === 'countdown' && you !== null && !game!.score.some(Boolean)" class="bg-black/80 px-3 py-2 text-sm font-normal" data-testid="rules">
          <li>First to 300 m wins the round</li>
          <li>Bump them into ledges and spikes</li>
          <li>White corners: slow enough to land</li>
        </ul>
        <div v-if="over" class="flex gap-2 pointer-events-auto">
          <UButton v-if="you !== null" class="bg-white text-black hover:bg-zinc-200 active:bg-zinc-300" size="xl" color="neutral" variant="solid" :label="finished ? 'Play again' : 'Next round'" :disabled="!online" @click="send({ type: 'next' })" />
        </div>
      </div>
      <p v-if="showStats" class="absolute bottom-3 left-4 text-xs font-normal pointer-events-none" data-testid="stats">
        delay {{ stats.delay }} ms, bumps {{ stats.bumps }}, blasts {{ stats.blasts }}, biggest correction {{ stats.biggest }}
      </p>
    </div>
    <ShareMatch v-model:open="sharing" title="Play Two Dots Drop with me" art="tnt" />
  </GameScreen>
</template>

<style scoped>
.corner { position: absolute; top: max(0.75rem, env(safe-area-inset-top)); text-shadow: 0 0 4px #000, 0 0 4px #000; }
.away {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem 0.5rem;
  background: #000;
  border: 2px solid currentColor;
  transform: translateX(-50%);
  white-space: nowrap;
  pointer-events: none;
}
.away.up { top: calc(max(0.75rem, env(safe-area-inset-top)) + 4.5rem); }
.away.down { bottom: max(1.5rem, env(safe-area-inset-bottom)); }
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
</style>
