<script setup lang="ts">
// Not on the games list yet: the first version to try with someone.
useHead({ title: 'Two Dots Drop', meta: [{ name: 'robots', content: 'noindex' }] })
const start = () => navigateTo(`/two-dots-drop/${newRoomId()}`)
</script>

<template>
  <GameScreen upright>
    <div class="h-full flex flex-col items-center justify-center gap-4 text-center">
      <h1 class="text-3xl font-bold text-highlighted">
        Two Dots Drop
      </h1>
      <p class="text-muted max-w-xs">
        Race down the shaft, two phones. Bump the other one into the ledges and the spikes. Mind the lava.
      </p>
      <UButton size="xl" label="Start a match" @click="start" />
    </div>
  </GameScreen>
</template>
