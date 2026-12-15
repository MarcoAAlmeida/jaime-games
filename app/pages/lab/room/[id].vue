<script setup lang="ts">
// Two-phone test: a shared counter over the rooms Worker. Deleted once Tic-Tac-Toe works.
import PartySocket from 'partysocket'
import { renderSVG } from 'uqr'
import { type LabState, ROOM_ID } from '#shared/rooms'

definePageMeta({ validate: route => ROOM_ID.test(String(route.params.id)) })
useHead({ title: 'lab: room', meta: [{ name: 'robots', content: 'noindex' }] })

const id = String(useRoute().params.id)
const count = ref<number | null>(null)
const people = ref(0)
const online = ref(false)
const reconnects = ref(-1)
const qr = ref('')
const link = ref('')

let socket: PartySocket | undefined
let timer: ReturnType<typeof setInterval> | undefined
let heard = 0

const tap = () => socket?.send('tap')
// A locked phone's connection can look open while it is dead, so start a fresh one on return.
const onVisible = () => {
  if (document.visibilityState === 'visible') socket?.reconnect()
}

onMounted(() => {
  link.value = location.href
  qr.value = renderSVG(location.href, { border: 2 })

  // one id per tab, kept across reloads, so coming back doesn't count twice
  const me = sessionStorage.getItem('lab-id') ?? crypto.randomUUID()
  sessionStorage.setItem('lab-id', me)

  socket = new PartySocket({
    host: import.meta.dev ? `${location.hostname}:8787` : location.host,
    party: 'lab-room',
    room: id,
    id: me
  })
  socket.addEventListener('open', () => {
    online.value = true
    reconnects.value++
    heard = Date.now()
  })
  socket.addEventListener('close', () => { online.value = false })
  socket.addEventListener('message', (e) => {
    heard = Date.now()
    if (e.data === 'pong') return
    const state = JSON.parse(e.data) as LabState
    count.value = state.count
    people.value = state.people
  })
  timer = setInterval(() => {
    if (!online.value) return
    if (Date.now() - heard > 25_000) socket?.reconnect()
    else socket?.send('ping')
  }, 10_000)
  document.addEventListener('visibilitychange', onVisible)
})

onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisible)
  socket?.close()
})
</script>

<template>
  <main class="min-h-dvh flex flex-wrap items-center justify-center gap-8 p-4">
    <div class="flex flex-col items-center gap-3">
      <p data-testid="status">
        {{ online ? `connected, ${people} here` : 'connecting...' }}
      </p>
      <p class="text-7xl font-bold tabular-nums" data-testid="count">
        {{ count ?? '-' }}
      </p>
      <UButton size="xl" class="px-12 py-6 text-2xl touch-manipulation" :disabled="!online" @click="tap">
        Tap
      </UButton>
      <p class="text-sm text-muted">
        reconnected {{ Math.max(0, reconnects) }} times
      </p>
    </div>
    <div class="flex flex-col items-center gap-2">
      <!-- dark on white in both themes: some cameras can't read inverted codes -->
      <div class="size-56 bg-white rounded-lg overflow-hidden" v-html="qr" />
      <p class="text-xs text-muted break-all max-w-56">
        {{ link }}
      </p>
    </div>
  </main>
</template>
