<script setup lang="ts">
useHead({ title: 'Two Dots Drop' })
const start = () => navigateTo(`/two-dots-drop/${newRoomId()}`)
</script>

<template>
  <GameScreen upright>
    <div class="h-full flex flex-col items-center justify-center gap-4 text-center">
      <TwoDropPicture class="h-36 rounded-lg" />
      <h1 class="text-3xl font-bold text-highlighted">
        Two Dots Drop
      </h1>
      <p class="text-muted max-w-xs">
        Race down the shaft, two players, two screens. Bump the other one into the spikes, or leave them some TNT.
      </p>
      <UButton size="xl" label="Start a match" @click="start" />
    </div>
  </GameScreen>
</template>
