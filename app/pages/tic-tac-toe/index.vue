<script setup lang="ts">
useHead({ title: 'Tic-Tac-Toe' })
const start = () => navigateTo(`/tic-tac-toe/${newRoomId()}`)
</script>

<template>
  <GameScreen>
    <div class="h-full flex flex-col items-center justify-center gap-5 text-center">
      <div class="flex gap-2">
        <TicTacToeMark mark="X" class="size-16" />
        <TicTacToeMark mark="O" class="size-16" />
      </div>
      <h1 class="text-3xl font-bold text-highlighted">
        Tic-Tac-Toe
      </h1>
      <p class="text-muted">
        Two players, two screens. Start a match and share it.
      </p>
      <UButton size="xl" label="Start a match" @click="start" />
    </div>
  </GameScreen>
</template>
