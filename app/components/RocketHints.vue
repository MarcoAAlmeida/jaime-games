<script setup lang="ts">
// How to play with a rocket, one thing at a time, each until it was done once.
// Says it for thumbs or for a keyboard, whichever this person has.
const { learned, tnt = false } = defineProps<{
  learned: { steer: boolean, brake: boolean, kick: boolean, refuel: boolean }
  /** carrying TNT for the first time: more urgent than the rest */
  tnt?: boolean
}>()
const keys = ref(false)
onMounted(() => { keys.value = !matchMedia('(any-pointer: coarse)').matches })

const rocket = computed(() => {
  const k = keys.value
  if (tnt) return { icon: 'i-lucide-bomb', text: k ? 'On a ledge, press ↓ to leave the TNT' : 'On a ledge, swipe down to leave the TNT' }
  if (!learned.brake) return { icon: 'i-lucide-flame', text: k ? 'Hold Space to brake' : 'Hold to brake' }
  if (!learned.kick) return { icon: 'i-lucide-move-up', text: k ? 'Press ↑ to kick' : 'Swipe up to kick' }
  if (!learned.refuel) return { icon: 'i-lucide-fuel', text: 'Land to refuel' }
  return null
})
</script>

<template>
  <div class="pointer-events-none">
    <p v-if="!learned.steer" class="hint left-[25%]" data-testid="hint-steer">
      <UIcon name="i-lucide-move-horizontal" class="size-8" />
      {{ keys ? '← → to steer' : 'Swipe to steer' }}
    </p>
    <p v-if="rocket" class="hint left-[75%]" data-testid="hint-rocket">
      <UIcon :name="rocket.icon" class="size-8" />
      {{ rocket.text }}
    </p>
  </div>
</template>

<style scoped>
.hint {
  position: absolute;
  top: 62%;
  width: max-content;
  max-width: 45%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.5rem 0.75rem;
  background: rgb(0 0 0 / 0.8);
  text-align: center;
  font: 700 0.875rem ui-monospace, monospace;
}
</style>
