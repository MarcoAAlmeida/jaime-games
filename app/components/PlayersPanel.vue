<script setup lang="ts">
// The right-hand panel of every match: both players with their score, sharing, and a new match.
import type { MatchState, Seat } from '#shared/rooms'

const props = defineProps<{
  state: MatchState<unknown> | null
  online: boolean
  scores: [number, number]
  /** whose turn it is, or null when nobody's */
  turn: Seat | null
  newMatch: string
}>()
defineEmits<{ avatar: [seed: string], share: [] }>()
defineSlots<{ mark?: (p: { seat: Seat }) => unknown, note?: () => unknown, sound?: () => unknown }>()

const label = (seat: Seat) => {
  const { you, players } = props.state!
  if (players[seat].seat === 'free') return 'free'
  if (players[seat].seat === 'away' && seat !== you) return 'offline'
  return seat === you ? 'you' : you === null ? '' : 'them'
}
</script>

<template>
  <section class="w-36 lg:w-56 shrink-0 flex flex-col gap-3">
    <ul v-if="state" class="flex flex-col gap-1" data-testid="players" data-fits>
      <li
        v-for="seat in ([0, 1] as const)"
        :key="seat"
        class="flex items-center gap-2 rounded-xl pr-2 border-2"
        :class="turn === seat ? 'border-primary' : 'border-transparent'"
      >
        <button
          v-if="seat === state.you"
          type="button"
          class="relative shrink-0 p-0.5 cursor-pointer rounded-lg focus-visible:outline-3 outline-primary"
          aria-label="Change your avatar"
          title="Change your avatar"
          :disabled="!online"
          data-testid="my-avatar"
          @click="$emit('avatar', newAvatar())"
        >
          <PlayerAvatar :seed="state.players[seat].avatar" class="size-10 lg:size-16" />
          <span class="absolute -right-1 -bottom-0.5 rounded-full bg-primary text-inverted p-0.5">
            <UIcon name="i-lucide-refresh-cw" class="block size-3" />
          </span>
        </button>
        <PlayerAvatar v-else :seed="state.players[seat].avatar" :away="state.players[seat].seat === 'away'" class="size-10 lg:size-16 m-0.5 shrink-0" />
        <span class="flex flex-col items-start">
          <slot name="mark" :seat="seat" />
          <span class="text-xs lg:text-sm text-muted">{{ label(seat) }}</span>
        </span>
        <span class="ml-auto text-xl font-bold tabular-nums">{{ scores[seat] }}</span>
      </li>
      <li class="px-1 text-xs text-muted whitespace-nowrap">
        <slot name="note" /><template v-if="state.watching">
          {{ $slots.note ? '· ' : '' }}{{ state.watching }} watching
        </template>
      </li>
    </ul>
    <div class="flex gap-2">
      <UButton class="grow justify-center" variant="soft" icon="i-lucide-qr-code" label="Share" @click="$emit('share')" />
      <slot name="sound" />
    </div>
    <UButton block variant="ghost" color="neutral" label="New match" :to="newMatch" />
  </section>
</template>
