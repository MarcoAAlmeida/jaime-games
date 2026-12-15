<script setup lang="ts">
// A ship on a sea: placed by its squares, drawn from a picture that points up.
import { cellsOf, type Ship, SIZE } from '#shared/naval-battle'

const props = defineProps<{ ship: Ship, sunk?: boolean }>()

const length = computed(() => cellsOf(props.ship).length)
const box = computed(() => {
  const unit = 100 / SIZE
  const { x, y, vertical } = props.ship
  return {
    left: `${x * unit}%`,
    top: `${y * unit}%`,
    width: `${(vertical ? 1 : length.value) * unit}%`,
    height: `${(vertical ? length.value : 1) * unit}%`
  }
})
const picture = computed(() => props.ship.vertical
  ? { width: '100%', height: '100%', transform: 'translate(-50%, -50%)' }
  : { width: `${100 / length.value}%`, height: `${100 * length.value}%`, transform: 'translate(-50%, -50%) rotate(90deg)' })
</script>

<template>
  <span class="absolute block" :style="box">
    <img
      :src="`/naval-battle/${ship.kind}.png`"
      alt=""
      draggable="false"
      class="absolute left-1/2 top-1/2 max-w-none object-contain p-[6%] pointer-events-none"
      :class="{ 'brightness-50 sepia': sunk }"
      :style="picture"
    >
  </span>
</template>
