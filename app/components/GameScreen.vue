<script setup lang="ts">
// Every game page sits in one of these. On phones: full screen and landscape on a finger lift
// (the only moment browsers allow it), and a cover while the phone is held upright.
// `upright` is for the games that are played the other way round.
// iPhone Safari allows neither, so games must also fit a landscape screen with the bars showing.
const { upright = false } = defineProps<{ upright?: boolean }>()
useHead({
  meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' }]
})

async function goFullscreen(e: PointerEvent) {
  if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement) return
  // asking uses up the tap, and the share menu needs it
  if ((e.target as Element | null)?.closest?.('[data-keep-tap]')) return
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.(upright ? 'portrait' : 'landscape')
  } catch {
    // not supported here: the cover below still asks
  }
}

onMounted(() => addEventListener('pointerup', goFullscreen))
onBeforeUnmount(() => removeEventListener('pointerup', goFullscreen))
</script>

<template>
  <div>
    <main class="game-screen h-dvh overflow-hidden touch-manipulation select-none">
      <slot />
    </main>
    <Teleport to="body">
      <div class="turn-phone" :class="{ upright }" role="alert" data-testid="turn-phone">
        <UIcon name="i-lucide-smartphone" class="size-16" :class="{ 'rotate-90': !upright }" />
        <p class="text-xl font-semibold">
          {{ upright ? 'Hold your phone upright' : 'Turn your phone sideways' }}
        </p>
      </div>
    </Teleport>
  </div>
</template>

<style>
/* keep clear of notches and rounded corners */
.game-screen {
  padding: max(0.75rem, env(safe-area-inset-top)) max(0.75rem, env(safe-area-inset-right))
    max(0.75rem, env(safe-area-inset-bottom)) max(0.75rem, env(safe-area-inset-left));
}
.turn-phone { display: none; }
.turn-phone {
  position: fixed;
  inset: 0;
  z-index: 1000;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.5rem;
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
}
@media (orientation: portrait) and (pointer: coarse) {
  .turn-phone:not(.upright) { display: flex; }
}
@media (orientation: landscape) and (pointer: coarse) {
  .turn-phone.upright { display: flex; }
}
</style>
