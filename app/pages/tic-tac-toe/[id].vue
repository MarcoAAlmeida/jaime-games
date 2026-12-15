<script setup lang="ts">
import { ROOM_ID } from '#shared/rooms'
import { type Mark, other } from '#shared/tic-tac-toe'
import type { TicTacToeMessage, TicTacToeState } from '#shared/tic-tac-toe-room'

definePageMeta({ validate: route => ROOM_ID.test(String(route.params.id)), key: route => route.fullPath })
useHead({ title: 'Tic-Tac-Toe', meta: [{ name: 'robots', content: 'noindex' }] })

const { state, online, send } = useRoom<TicTacToeState, TicTacToeMessage>('tic-tac-toe-room', String(useRoute().params.id))

const url = ref('')
onMounted(() => { url.value = location.origin + location.pathname })

const game = computed(() => state.value?.game)
const you = computed(() => state.value?.you ?? null)
const full = computed(() => !!state.value && state.value.seats.X !== 'free' && state.value.seats.O !== 'free')
const yourTurn = computed(() => online.value && full.value && !game.value!.over && game.value!.turn === you.value)

// the popup opens by itself while you wait alone, and closes when someone joins
const sharing = ref(false)
const alone = computed(() => !!you.value && !full.value)
watch(alone, (now) => { sharing.value = now })

const status = computed(() => {
  if (!state.value) return 'Connecting...'
  if (!online.value) return 'Reconnecting...'
  if (!full.value) return 'Waiting for another player'
  const { over, winner, turn } = state.value.game
  if (over && !winner) return 'It\'s a draw'
  if (over) return you.value ? (winner === you.value ? 'You won!' : 'You lost') : `${winner} won!`
  if (!you.value) return `${turn}'s turn`
  return turn === you.value ? 'Your turn' : 'Their turn'
})
const opponentAway = computed(() => !!you.value && state.value?.seats[other(you.value)] === 'away')

const seatLabel = (m: Mark) => {
  const seat = state.value?.seats[m]
  const who = m === you.value ? 'you' : you.value ? 'them' : ''
  return seat === 'free' ? 'free' : seat === 'away' && m !== you.value ? 'offline' : who
}
const cellLabel = (i: number) => `Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}: ${game.value?.board[i] ?? 'empty'}`
</script>

<template>
  <GameScreen>
    <div class="h-full flex items-center justify-center gap-4 lg:gap-8">
      <section class="w-36 lg:w-56 shrink-0 flex flex-col gap-3">
        <p class="text-xl lg:text-3xl font-bold text-highlighted" role="status" data-testid="status">
          {{ status }}
        </p>
        <p v-if="opponentAway" class="text-sm text-muted" data-testid="away">
          They're disconnected. Their seat is kept.
        </p>
        <p v-if="state && !you" class="text-sm text-muted" data-testid="watching">
          You're watching
        </p>
        <UButton
          v-if="you && game?.over"
          size="lg"
          block
          icon="i-lucide-rotate-ccw"
          label="Play again"
          :disabled="!online"
          @click="send({ type: 'again' })"
        />
      </section>

      <div class="board grid grid-cols-3 gap-2 shrink-0" data-testid="board">
        <button
          v-for="i in 9"
          :key="i"
          type="button"
          class="rounded-lg bg-elevated border-2 border-accented enabled:cursor-pointer enabled:hover:bg-accented focus-visible:outline-3 outline-primary"
          :class="{ 'ring-4 ring-primary': game?.line?.includes(i - 1) }"
          :aria-label="cellLabel(i - 1)"
          :disabled="!yourTurn || !!game?.board[i - 1]"
          @click="send({ type: 'move', cell: i - 1 })"
        >
          <TicTacToeMark v-if="game?.board[i - 1]" :key="game.round" :mark="game.board[i - 1]!" class="size-full" />
        </button>
      </div>

      <section class="w-36 lg:w-56 shrink-0 flex flex-col gap-3">
        <ul v-if="state && game" class="flex flex-col gap-1" data-testid="players">
          <li
            v-for="m in (['X', 'O'] as const)"
            :key="m"
            class="flex items-center gap-2 rounded-xl pr-2 border-2"
            :class="full && !game.over && game.turn === m ? 'border-primary' : 'border-transparent'"
          >
            <button
              v-if="m === you"
              type="button"
              class="relative shrink-0 p-0.5 cursor-pointer rounded-lg focus-visible:outline-3 outline-primary"
              aria-label="Change your avatar"
              title="Change your avatar"
              :disabled="!online"
              data-testid="my-avatar"
              @click="send({ type: 'avatar', seed: newAvatar() })"
            >
              <PlayerAvatar :seed="state.avatars[m]" class="size-10 lg:size-16" />
              <span class="absolute -right-1 -bottom-0.5 rounded-full bg-primary text-inverted p-0.5">
                <UIcon name="i-lucide-refresh-cw" class="block size-3" />
              </span>
            </button>
            <PlayerAvatar v-else :seed="state.avatars[m]" :away="state.seats[m] === 'away'" class="size-10 lg:size-16 m-0.5 shrink-0" />
            <span class="flex flex-col items-start">
              <TicTacToeMark :mark="m" class="size-5 lg:size-7" />
              <span class="text-xs lg:text-sm text-muted">{{ seatLabel(m) }}</span>
            </span>
            <span class="ml-auto text-xl font-bold tabular-nums">{{ game.score[m] }}</span>
          </li>
          <li class="px-1 text-xs text-muted whitespace-nowrap">
            Draws: {{ game.score.draws }}<template v-if="state.watching">
              · {{ state.watching }} watching
            </template>
          </li>
        </ul>
        <UButton block variant="soft" icon="i-lucide-qr-code" label="Share" @click="sharing = true" />
        <UButton block variant="ghost" color="neutral" label="New match" to="/tic-tac-toe" />
      </section>
    </div>
    <ShareMatch v-model:open="sharing" :url="url" title="Play Tic-Tac-Toe with me" />
  </GameScreen>
</template>

<style scoped>
.board {
  /* as big as the screen allows, leaving room for the two side panels */
  width: min(calc(100dvh - 1.5rem), calc(100vw - 22rem - env(safe-area-inset-left) - env(safe-area-inset-right)));
  aspect-ratio: 1;
  grid-template-rows: repeat(3, 1fr);
}
@media (min-width: 64rem) {
  .board { width: min(calc(100dvh - 1.5rem), calc(100vw - 34rem)); }
}
</style>
