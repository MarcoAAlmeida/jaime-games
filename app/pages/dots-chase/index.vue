<script setup lang="ts">
useHead({ title: 'Dots Chase', meta: [{ name: 'robots', content: 'noindex' }] })
const start = () => navigateTo(`/dots-chase/${newRoomId()}`)
</script>

<template>
  <GameScreen>
    <div class="h-full flex flex-col items-center justify-center gap-4 text-center">
      <h1 class="text-3xl font-bold text-highlighted">
        Dots Chase
      </h1>
      <p class="text-muted">
        Movement test: run and jump together on two screens. There's no game yet.
      </p>
      <UButton size="xl" label="Start a match" @click="start" />
    </div>
  </GameScreen>
</template>
