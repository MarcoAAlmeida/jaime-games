<script setup lang="ts">
// The interlocked "ja" monogram, same mark as jaime — shared family
// identity. Source art: jaime's design/assets/logo.png.
withDefaults(defineProps<{ size?: 'sm' | 'md' }>(), { size: 'md' })
</script>

<template>
  <img
    src="/logo.png"
    alt="jaime"
    draggable="false"
    class="shrink-0 select-none"
    :class="size === 'sm' ? 'size-7' : 'size-9'"
    width="36"
    height="36"
  >
</template>
