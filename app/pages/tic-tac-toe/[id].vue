<script setup lang="ts">
import { ROOM_ID } from '#shared/rooms'
import { type Game, MARKS, type TicTacToeMessage } from '#shared/tic-tac-toe'

definePageMeta({ validate: route => ROOM_ID.test(String(route.params.id)), key: route => route.fullPath })
useHead({ title: 'Tic-Tac-Toe', meta: [{ name: 'robots', content: 'noindex' }] })

const { state, online, you, full, opponentAway, sharing, send } = useRoom<Game, TicTacToeMessage>('tic-tac-toe-room', String(useRoute().params.id))

const game = computed(() => state.value?.game)
const mark = computed(() => you.value === null ? null : MARKS[you.value])
const yourTurn = computed(() => online.value && full.value && !game.value!.over && game.value!.turn === mark.value)

const status = computed(() => {
  if (!state.value) return 'Connecting...'
  if (!online.value) return 'Reconnecting...'
  if (!full.value) return 'Waiting for another player'
  const { over, winner, turn } = state.value.game
  if (over && !winner) return 'It\'s a draw'
  if (over) return mark.value ? (winner === mark.value ? 'You won!' : 'You lost') : `${winner} won!`
  if (!mark.value) return `${turn}'s turn`
  return turn === mark.value ? 'Your turn' : 'Their turn'
})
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
        <p v-if="state && !mark" class="text-sm text-muted" data-testid="watching">
          You're watching
        </p>
        <UButton
          v-if="mark && game?.over"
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

      <PlayersPanel
        :state="state"
        :online="online"
        :scores="game ? [game.score.X, game.score.O] : [0, 0]"
        :turn="full && game && !game.over ? (game.turn === 'X' ? 0 : 1) : null"
        new-match="/tic-tac-toe"
        @avatar="seed => send({ type: 'avatar', seed })"
        @share="sharing = true"
      >
        <template #mark="{ seat }">
          <TicTacToeMark :mark="MARKS[seat]" class="size-5 lg:size-7" />
        </template>
        <template #note>
          Draws: {{ game?.score.draws ?? 0 }}
        </template>
      </PlayersPanel>
    </div>
    <ShareMatch v-model:open="sharing" title="Play Tic-Tac-Toe with me" />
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
