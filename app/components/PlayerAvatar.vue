<script setup lang="ts">
// A player's face. `seed` is public; it has nothing to do with the player's secret id.
defineProps<{ seed: string | null, away?: boolean }>()
</script>

<template>
  <img
    v-if="seed"
    :src="`/api/avatar/critters/${seed}`"
    alt=""
    draggable="false"
    class="rounded-lg transition-opacity"
    :class="{ 'opacity-40 grayscale': away }"
  >
  <span v-else class="block rounded-lg border-2 border-dashed border-accented" />
</template>
