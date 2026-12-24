// A match between two people: the page's connection to its room
// (rooms/src/attrition.ts, party "attrition-room"). The room runs the rules;
// this sends orders, layouts and "ready", and hands every state the room sends
// to the screen. As the other jaime-games rooms (app/composables/useRoom.ts):
// the browser's secret player id owns the seat (the same localStorage key, so
// one id across the site), a public avatar seed, a heartbeat, a fresh
// connection when a locked phone wakes, and nothing queued while offline.
import PartySocket from 'partysocket'
import { RULES_VERSION } from './rules.js'

const PLAYER_KEY = 'player-id', AVATAR_KEY = 'avatar', AVATAR_SEED = /^[a-z0-9]{6,16}$/
const RELOADED = 'attrition.reloadedFor'

function playerId() {
  try {
    const known = localStorage.getItem(PLAYER_KEY)
    if (known) return known
    const id = crypto.randomUUID()
    localStorage.setItem(PLAYER_KEY, id)
    return id
  } catch { return crypto.randomUUID() } // storage blocked: the seat lasts as long as the page
}
let avatar = ''
function myAvatar() {
  try {
    const known = localStorage.getItem(AVATAR_KEY)
    if (known && AVATAR_SEED.test(known)) return known
  } catch { }
  if (!avatar) {
    avatar = crypto.randomUUID().replaceAll('-', '').slice(0, 12)
    try { localStorage.setItem(AVATAR_KEY, avatar) } catch { }
  }
  return avatar
}

export const newRoomId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 12)
/** The address that opens a match straight into the guest's seat. */
export const matchUrl = (room, seedText) => `${location.origin}${location.pathname}?seed=${encodeURIComponent(seedText)}&room=${room}`

/**
 * Connects to room `room`. `onState(state)` gets every state the room sends
 * ({ you, players, watching, rules, game: the seat's view, see view() in
 * rooms/src/attrition-game.ts }); `onLink(online)` hears the connection come and go.
 */
export function connect(room, { onState, onLink = () => { } }) {
  const socket = new PartySocket({
    host: import.meta.env.DEV ? `${location.hostname}:8787` : location.host,
    party: 'attrition-room',
    room,
    id: playerId(),
    query: () => ({ avatar: myAvatar() }), // asked again on every reconnect
    maxEnqueuedMessages: 0, // an order made while offline must not arrive later as a surprise
  })
  let online = false, heard = 0, offset = 0
  socket.addEventListener('open', () => { online = true; heard = Date.now(); onLink(true) })
  socket.addEventListener('close', () => { online = false; onLink(false) })
  socket.addEventListener('message', e => {
    heard = Date.now()
    if (e.data === 'pong') return
    const message = JSON.parse(e.data)
    if (message.type !== 'state') return
    // other rules than this page's: reload once for the new page (never in a loop)
    if (message.rules !== undefined && message.rules !== RULES_VERSION) {
      const key = `${room}:${message.rules}`
      let done = null
      try { done = sessionStorage.getItem(RELOADED) } catch { }
      if (done !== key) { try { sessionStorage.setItem(RELOADED, key) } catch { } location.reload(); return }
    }
    if (message.game?.now) offset = message.game.now - Date.now() // the room's clock, as near as the message is quick
    onState(message)
  })
  const timer = setInterval(() => {
    if (!online) return
    if (Date.now() - heard > 25_000) socket.reconnect()
    else socket.send('ping')
  }, 10_000)
  const onVisible = () => { if (document.visibilityState === 'visible') socket.reconnect() }
  document.addEventListener('visibilitychange', onVisible)
  return {
    send: message => { if (online) socket.send(JSON.stringify(message)) },
    /** the room's time now, in ms since the epoch: its clocks are in it */
    now: () => Date.now() + offset,
    get online() { return online },
    close() { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); socket.close() },
  }
}
