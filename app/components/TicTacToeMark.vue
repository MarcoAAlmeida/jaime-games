<script setup lang="ts">
import type { Mark } from '#shared/tic-tac-toe'

defineProps<{ mark: Mark }>()
</script>

<template>
  <svg viewBox="0 0 100 100" class="mark" :class="mark === 'X' ? 'text-primary' : 'text-amber-600 dark:text-amber-400'" aria-hidden="true">
    <template v-if="mark === 'X'">
      <path d="M24 24 L76 76" pathLength="1" />
      <path d="M76 24 L24 76" pathLength="1" style="animation-delay: 0.12s" />
    </template>
    <circle v-else cx="50" cy="50" r="28" pathLength="1" transform="rotate(-90 50 50)" />
  </svg>
</template>

<style scoped>
.mark * {
  fill: none;
  stroke: currentColor;
  stroke-width: 12;
  stroke-linecap: round;
}
@media (prefers-reduced-motion: no-preference) {
  .mark * {
    stroke-dasharray: 1 2;
    animation: draw 0.2s ease-out backwards;
  }
}
@keyframes draw {
  from { stroke-dashoffset: 1; }
}
</style>
