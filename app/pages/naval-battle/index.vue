<script setup lang="ts">
useHead({ title: 'Naval Battle' })
const start = () => navigateTo(`/naval-battle/${newRoomId()}`)
</script>

<template>
  <GameScreen>
    <div class="h-full flex flex-col items-center justify-center gap-4 text-center">
      <NavalPicture class="w-64 h-20 rounded-lg" />
      <h1 class="text-3xl font-bold text-highlighted">
        Naval Battle
      </h1>
      <p class="text-muted">
        Hide your fleet, hunt theirs. Two players, two screens.
      </p>
      <UButton size="xl" label="Start a match" @click="start" />
    </div>
  </GameScreen>
</template>
