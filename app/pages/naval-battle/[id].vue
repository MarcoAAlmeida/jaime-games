<script setup lang="ts">
import { otherSeat, ROOM_ID } from '#shared/rooms'
import { type Fleet, type NavalMessage, type NavalView, randomFleet, type ShipKind } from '#shared/naval-battle'

definePageMeta({ validate: route => ROOM_ID.test(String(route.params.id)), key: route => route.fullPath })
useHead({ title: 'Naval Battle', meta: [{ name: 'robots', content: 'noindex' }] })

const { state, online, live, you, full, opponentAway, sharing, send } = useRoom<NavalView, NavalMessage>('naval-battle-room', String(useRoute().params.id))
const { muted, play, toggleMute } = useSounds({
  shot: '/naval-battle/sounds/shot.wav',
  splash: '/naval-battle/sounds/splash.wav',
  hit: '/naval-battle/sounds/hit.wav',
  sink: '/naval-battle/sounds/sink.wav',
  ready: '/naval-battle/sounds/ready.wav',
  win: '/naval-battle/sounds/win.wav',
  lose: '/naval-battle/sounds/lose.wav'
})

const game = computed(() => state.value?.game)
const enemy = computed(() => you.value === null ? null : otherSeat(you.value))
const yourTurn = computed(() => online.value && full.value && game.value?.phase === 'battle' && game.value.turn === you.value)
const youAreReady = computed(() => you.value !== null && !!game.value?.ready[you.value])

// your layout stays here until you press Ready; after that the server's copy counts
const fleet = ref<Fleet>([])
const aim = ref<number | null>(null)
const sent = ref(false) // a shot or fleet on its way, so a second press does nothing

const shotCount = (g: NavalView) => g.seas[0].shots.length + g.seas[1].shots.length

watch(state, (now, before) => {
  if (!now) return
  sent.value = false
  const g = now.game
  const old = before?.game
  if (!old || old.round !== g.round || !fleet.value.length) fleet.value = randomFleet()
  const mine = now.you === null ? [] : g.seas[now.you].ships
  if (mine.length) fleet.value = mine.map(({ sunk: _, ...ship }) => ship)

  const newShot = !!old && old.round === g.round && shotCount(g) > shotCount(old)
  // keep an aim made while the last shot's answer was on its way
  const aimedAtShot = now.you !== null && g.seas[otherSeat(now.you)].shots.some(s => s.cell === aim.value)
  if (aimedAtShot || g.phase !== 'battle' || g.turn !== now.you) aim.value = null
  if (!live.value || !old) return // we weren't here when it happened
  if (newShot && g.last) {
    play('shot')
    play(g.last.sunk ? 'sink' : g.last.hit ? 'hit' : 'splash', 0.4)
    if (g.phase === 'over') play(now.you === null || g.winner === now.you ? 'win' : 'lose', 1.6)
  } else if (old.round === g.round && g.ready.filter(Boolean).length > old.ready.filter(Boolean).length) {
    play('ready')
  }
})

function confirm() {
  sent.value = true
  send({ type: 'ready', fleet: fleet.value })
}
function fire(cell = aim.value) {
  if (cell === null || !yourTurn.value || sent.value) return
  sent.value = true
  send({ type: 'fire', cell })
}
watch(online, () => { sent.value = false })

const NAMES: Record<ShipKind, string> = { battleship: 'battleship', submarine: 'submarine', cruiser: 'cruiser', patrol: 'patrol boat' }

const status = computed(() => {
  if (!state.value || !game.value) return 'Connecting...'
  if (!online.value) return 'Reconnecting...'
  const { phase, winner, turn } = game.value
  if (you.value === null) {
    if (phase === 'placing') return 'Placing ships'
    return phase === 'over' ? `Player ${winner! + 1} won!` : `Player ${turn + 1}'s turn`
  }
  if (phase === 'placing') return !youAreReady.value ? 'Place your ships' : full.value ? 'They\'re placing ships' : 'Waiting for another player'
  if (phase === 'over') return winner === you.value ? 'You won!' : 'You lost'
  return turn === you.value ? 'Your turn' : 'Their turn'
})

/** What just happened, in words: sound is never the only sign. */
const news = computed(() => {
  const g = game.value
  if (!g) return ''
  if (g.phase === 'placing') {
    if (you.value === null || youAreReady.value) return ''
    return g.ready[enemy.value!] ? 'They\'re ready!' : 'Drag to move, tap to turn.'
  }
  if (!g.last) return ''
  const { by, hit, sunk } = g.last
  if (you.value === null) return `Player ${by + 1} ${sunk ? `sank a ${NAMES[sunk]}` : hit ? 'hit a ship' : 'missed'}.`
  if (by === you.value) return sunk ? `You sank their ${NAMES[sunk]}!` : hit ? 'Hit! Shoot again.' : 'You missed.'
  return sunk ? `They sank your ${NAMES[sunk]}.` : hit ? 'They hit your ship.' : 'They missed.'
})

const latestAt = (owner: 0 | 1) => game.value?.last && game.value.last.by !== owner ? game.value.last.cell : null
</script>

<template>
  <GameScreen>
    <div class="h-full flex items-center justify-center gap-4 lg:gap-8">
      <!-- watching: both seas, same size -->
      <section v-if="state && game && you === null" class="flex flex-col gap-2">
        <p class="flex items-baseline gap-3" role="status">
          <span class="text-xl lg:text-3xl font-bold text-highlighted" data-testid="status">{{ status }}</span>
          <span class="text-sm text-muted" data-testid="news">{{ news }}</span>
        </p>
        <div class="flex gap-4">
          <div v-for="owner in ([0, 1] as const)" :key="owner">
            <NavalSea :sea="game.seas[owner]" :label="`Player ${owner + 1}'s sea`" :latest="latestAt(owner)" class="watched" :data-testid="`sea-${owner}`" />
            <p class="text-xs text-muted text-center mt-1">
              Player {{ owner + 1 }}'s sea
            </p>
          </div>
        </div>
        <p class="sr-only" data-testid="watching">
          You're watching
        </p>
      </section>

      <template v-else>
        <section class="w-36 lg:w-56 shrink-0 flex flex-col gap-2 lg:gap-3">
          <div role="status">
            <p class="text-xl lg:text-3xl leading-tight font-bold text-highlighted" data-testid="status">
              {{ status }}
            </p>
            <p class="text-sm text-muted min-h-5" data-testid="news">
              {{ news }}
            </p>
          </div>
          <p v-if="opponentAway" class="text-xs text-muted" data-testid="away">
            They're disconnected.
          </p>
          <template v-if="game?.phase === 'placing' && !youAreReady">
            <UButton size="lg" block variant="soft" icon="i-lucide-shuffle" label="Shuffle" @click="fleet = randomFleet()" />
            <UButton size="lg" block icon="i-lucide-check" label="Ready" :disabled="!online || sent" @click="confirm" />
          </template>
          <UButton v-else-if="game?.phase === 'over'" size="lg" block icon="i-lucide-rotate-ccw" label="Play again" :disabled="!online" @click="send({ type: 'again' })" />
          <UButton v-else-if="game?.phase === 'battle'" size="xl" block color="error" icon="i-lucide-crosshair" label="Fire" :disabled="!yourTurn || aim === null || sent" @click="fire()" />
          <NavalSea v-if="game && you !== null && game.phase !== 'placing'" :sea="game.seas[you]" label="Your sea" :latest="latestAt(you)" class="own" data-testid="own-sea" />
        </section>

        <div class="big shrink-0">
          <NavalSetup v-if="!game || game.phase === 'placing'" v-model="fleet" :locked="youAreReady || sent" />
          <NavalSea
            v-else-if="enemy !== null"
            :sea="game.seas[enemy]"
            label="Their sea"
            :aiming="yourTurn"
            :aim="aim"
            :latest="latestAt(enemy)"
            data-testid="enemy-sea"
            @aim="cell => aim = cell"
            @fire="fire"
          />
        </div>
      </template>

      <PlayersPanel
        :state="state"
        :online="online"
        :scores="game?.score ?? [0, 0]"
        :turn="full && game?.phase === 'battle' ? game.turn : null"
        new-match="/naval-battle"
        @avatar="seed => send({ type: 'avatar', seed })"
        @share="sharing = true"
      >
        <template #mark="{ seat }">
          <span v-if="you === null" class="text-xs lg:text-sm text-muted">Player {{ seat + 1 }}</span>
        </template>
        <template #sound>
          <UButton
            variant="soft"
            color="neutral"
            :icon="muted ? 'i-lucide-volume-x' : 'i-lucide-volume-2'"
            :aria-label="muted ? 'Turn sound on' : 'Mute'"
            :title="muted ? 'Turn sound on' : 'Mute'"
            data-testid="mute"
            @click="toggleMute"
          />
        </template>
      </PlayersPanel>
    </div>
    <ShareMatch v-model:open="sharing" title="Play Naval Battle with me" />
  </GameScreen>
</template>

<style scoped>
.big { width: min(calc(100dvh - 1.5rem), calc(100vw - 22rem - env(safe-area-inset-left) - env(safe-area-inset-right))); }
.own { width: min(100%, calc(100dvh - 11.5rem)); }
.watched { width: min(calc(100dvh - 6rem), calc((100vw - 13rem - env(safe-area-inset-left) - env(safe-area-inset-right)) / 2)); }
@media (min-width: 64rem) {
  .big { width: min(calc(100dvh - 1.5rem), calc(100vw - 34rem)); }
  .watched { width: min(calc(100dvh - 8rem), calc((100vw - 20rem) / 2)); }
  .big :deep(img) { image-rendering: pixelated; }
}
</style>
