<script setup lang="ts">
// Invite someone to a match, or (solo) pass a one-player game on: QR code, copy link, the phone's share menu.
import { renderSVG } from 'uqr'

const props = defineProps<{
  title: string
  /** draws the code with the dots' shapes, around this picture */
  art?: keyof typeof QR_PICTURES
  /** a one-player game: the link is the game, not a match */
  solo?: boolean
}>()
const open = defineModel<boolean>('open', { default: false })

const url = ref('') // the match we are in
const qr = computed(() => !url.value ? '' : props.art ? artQr(url.value, QR_PICTURES[props.art]) : renderSVG(url.value, { border: 2 }))
const canShare = ref(false)
const copied = ref(false)
onMounted(() => {
  url.value = location.origin + location.pathname
  canShare.value = typeof navigator.share === 'function'
})

async function copy() {
  try {
    await navigator.clipboard.writeText(url.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1500)
  } catch {
    // clipboard blocked: the link is on screen
  }
}

async function share() {
  try {
    await navigator.share({ url: url.value, title: props.title })
  } catch {
    // dismissed
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="solo ? 'Share this game' : 'Invite a player'"
    description="Scan the code or send the link"
    :ui="{ content: 'w-auto max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-1.5rem)]' }"
  >
    <template #content>
      <div class="flex portrait:flex-col items-center gap-5 portrait:gap-3 p-4" data-keep-tap data-testid="share">
        <!-- dark on white in both themes: some cameras can't read inverted codes -->
        <div
          class="size-[min(18rem,calc(100dvh-4.5rem))] portrait:size-[min(18rem,calc(100vw-4.5rem),calc(100dvh-18rem))] shrink-0 bg-white rounded-lg overflow-hidden"
          role="img"
          :aria-label="solo ? 'QR code of the game link' : 'QR code of the match link'"
          v-html="qr"
        />
        <div class="flex flex-col gap-3 w-56">
          <p class="text-lg font-semibold text-highlighted">
            {{ solo ? 'Scan to play' : 'Scan to join' }}
          </p>
          <p class="text-xs text-muted break-all select-text" data-testid="link">
            {{ url }}
          </p>
          <UButton
            block
            :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
            :label="copied ? 'Copied' : 'Copy link'"
            @click="copy"
          />
          <UButton v-if="canShare" block variant="soft" icon="i-lucide-share-2" label="Share" @click="share" />
          <UButton block variant="ghost" color="neutral" label="Close" @click="open = false" />
        </div>
      </div>
    </template>
  </UModal>
</template>
