<script setup lang="ts">
// jah's head in a cream disc, the same mark as jaime.stream. Source art:
// design/assets/jah-logo-disc.png.
withDefaults(defineProps<{ size?: 'sm' | 'md' }>(), { size: 'md' })
</script>

<template>
  <img
    src="/jah/logo-disc.png"
    alt="jaime"
    draggable="false"
    class="shrink-0 select-none rounded-full"
    :class="size === 'sm' ? 'size-7' : 'size-9'"
    width="36"
    height="36"
  >
</template>
