import PartySocket from 'partysocket'
import { AVATAR_SEED } from '#shared/rooms'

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

/** A live connection to a room: the latest state it sent, and whether we are connected. */
export function useRoom<State, Message>(party: string, room: string) {
  const state = shallowRef<State | null>(null)
  const online = ref(false)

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
      heard = Date.now()
    })
    socket.addEventListener('close', () => { online.value = false })
    socket.addEventListener('message', (e) => {
      heard = Date.now()
      if (e.data !== 'pong') state.value = JSON.parse(e.data)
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

  return { state, online, send: (message: Message) => socket?.send(JSON.stringify(message)) }
}
