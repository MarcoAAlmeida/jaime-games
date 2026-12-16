<script setup lang="ts">
useHead({ title: 'Dots Chase' })
const start = () => navigateTo(`/dots-chase/${newRoomId()}`)
</script>

<template>
  <GameScreen>
    <div class="h-full flex flex-col items-center justify-center gap-3 text-center">
      <DotsPicture class="h-24 rounded-lg" />
      <h1 class="text-3xl font-bold text-highlighted">
        Dots Chase
      </h1>
      <p class="text-muted max-w-md">
        The square has 45 seconds to touch the circle. Two players, two screens.
      </p>
      <UButton size="xl" label="Start a match" @click="start" />
    </div>
  </GameScreen>
</template>
