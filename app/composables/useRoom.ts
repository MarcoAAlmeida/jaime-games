import PartySocket from 'partysocket'
import { AVATAR_SEED, type AvatarMessage, type MatchState, otherSeat } from '#shared/rooms'

const PLAYER_KEY = 'player-id'
const AVATAR_KEY = 'avatar'

/** This browser's secret player id: whoever has it owns the seat, so it only ever goes to the room. */
function playerId(): string {
  try {
    const known = localStorage.getItem(PLAYER_KEY)
    if (known) return known
    const id = crypto.randomUUID()
    localStorage.setItem(PLAYER_KEY, id)
    return id
  } catch {
    return crypto.randomUUID() // storage blocked: the seat lasts as long as the page
  }
}

let avatar = '' // also covers browsers that block storage

/** A new random avatar seed, remembered for every later match. */
export function newAvatar(): string {
  avatar = crypto.randomUUID().replaceAll('-', '').slice(0, 12)
  try {
    localStorage.setItem(AVATAR_KEY, avatar)
  } catch {
    // storage blocked: it lasts as long as the page
  }
  return avatar
}

function myAvatar(): string {
  try {
    const known = localStorage.getItem(AVATAR_KEY)
    if (known && AVATAR_SEED.test(known)) return known
  } catch {
    // storage blocked
  }
  return avatar || newAvatar()
}

export const newRoomId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 12)

/**
 * A live connection to a match: the latest state it sent, and whether we are connected.
 * `onOther` gets the messages of real-time games that aren't the whole state.
 */
export function useRoom<GameView, Message>(party: string, room: string, onOther?: (message: { type: string }) => void) {
  const state = shallowRef<MatchState<GameView> | null>(null)
  const online = ref(false)
  /** false when the latest state is the first after connecting: we didn't see what led to it */
  const live = ref(false)
  let firstState = true

  let socket: PartySocket | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let heard = 0

  // A locked phone's connection can look open while it is dead, so start a fresh one on return.
  const onVisible = () => {
    if (document.visibilityState === 'visible') socket?.reconnect()
  }

  onMounted(() => {
    socket = new PartySocket({
      host: import.meta.dev ? `${location.hostname}:8787` : location.host,
      party,
      room,
      id: playerId(),
      query: () => ({ avatar: myAvatar() }), // asked again on every reconnect
      maxEnqueuedMessages: 0 // a tap made while offline must not arrive later as a surprise
    })
    socket.addEventListener('open', () => {
      online.value = true
      firstState = true
      heard = Date.now()
    })
    socket.addEventListener('close', () => { online.value = false })
    socket.addEventListener('message', (e) => {
      heard = Date.now()
      if (e.data === 'pong') return
      const message = JSON.parse(e.data)
      if (message.type !== 'state') return onOther?.(message)
      live.value = !firstState
      firstState = false
      state.value = message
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

  const send = (message: Message | AvatarMessage) => socket?.send(JSON.stringify(message))

  const you = computed(() => state.value?.you ?? null)
  const full = computed(() => !!state.value && state.value.players.every(p => p.seat !== 'free'))
  const opponentAway = computed(() => you.value !== null && state.value?.players[otherSeat(you.value)].seat === 'away')

  // the share popup opens by itself while you wait alone, and closes when someone joins
  const sharing = ref(false)
  watch(() => you.value !== null && !full.value, (alone) => { sharing.value = alone })

  return { state, online, live, you, full, opponentAway, sharing, send }
}
