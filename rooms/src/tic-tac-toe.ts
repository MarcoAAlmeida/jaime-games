import { type Connection, type ConnectionContext, Server } from 'partyserver'
import { AVATAR_SEED, type Seats, type SeatStatus, takeSeat } from '../../shared/rooms'
import { again, type Game, type Mark, move, newGame } from '../../shared/tic-tac-toe'
import type { TicTacToeState } from '../../shared/tic-tac-toe-room'

const DAY = 24 * 60 * 60 * 1000
const MARKS: [Mark, Mark] = ['X', 'O']

interface Match {
  game: Game
  seats: Seats
  avatars: [string | null, string | null]
}

const newMatch = (): Match => ({ game: newGame(), seats: [null, null], avatars: [null, null] })

/** One match. A connection's id is its player's secret: it owns the seat, so it is never sent out. */
export class TicTacToeRoom extends Server {
  static options = { hibernate: true }
  match = newMatch()

  async onStart() {
    // matches saved before avatars existed don't have them
    this.match = { ...newMatch(), ...await this.ctx.storage.get<Match>('match') }
    // answers heartbeats without waking a hibernating room
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async onConnect(connection: Connection, { request }: ConnectionContext) {
    const seat = takeSeat(this.match.seats, connection.id)
    const seed = new URL(request.url).searchParams.get('avatar')
    if (seat !== null && seed && AVATAR_SEED.test(seed)) this.match.avatars[seat] = seed
    await this.save()
    this.sync()
  }

  async onMessage(connection: Connection, raw: string | ArrayBuffer) {
    const who = this.markOf(connection.id)
    if (!who) return
    let message: { type?: unknown, cell?: unknown, seed?: unknown } | null
    try {
      message = JSON.parse(String(raw))
    } catch {
      return
    }
    if (message?.type === 'avatar') {
      if (typeof message.seed !== 'string' || !AVATAR_SEED.test(message.seed)) return
      this.match.avatars[MARKS.indexOf(who)] = message.seed
      await this.save()
      this.sync()
      return
    }
    if (this.match.seats.includes(null)) return
    const before = this.match.game
    if (message?.type === 'move') this.match.game = move(before, who, message.cell)
    else if (message?.type === 'again') this.match.game = again(before)
    if (this.match.game === before) return
    await this.save()
    this.sync()
  }

  onClose(connection: Connection) {
    this.sync(connection)
  }

  // a day after the last activity the match is forgotten, unless someone is still here
  async onAlarm() {
    if ([...this.getConnections()].length) {
      await this.ctx.storage.setAlarm(Date.now() + DAY)
      return
    }
    this.match = newMatch()
    await this.ctx.storage.deleteAll()
  }

  markOf(player: string): Mark | null {
    const seat = this.match.seats.indexOf(player)
    return MARKS[seat] ?? null
  }

  async save() {
    await this.ctx.storage.put('match', this.match)
    await this.ctx.storage.setAlarm(Date.now() + DAY)
  }

  // Everyone gets the whole state plus their own seat. A returning phone may briefly have two
  // connections, so people are counted by id.
  sync(leaving?: Connection) {
    const open = [...this.getConnections()].filter(c => c !== leaving)
    const here = new Set(open.map(c => c.id))
    const status = (player: string | null): SeatStatus => player === null ? 'free' : here.has(player) ? 'here' : 'away'
    const [x, o] = this.match.seats
    const watching = [...here].filter(id => id !== x && id !== o).length
    for (const c of open) {
      const state: TicTacToeState = {
        type: 'state',
        game: this.match.game,
        you: this.markOf(c.id),
        seats: { X: status(x), O: status(o) },
        avatars: { X: this.match.avatars[0], O: this.match.avatars[1] },
        watching
      }
      c.send(JSON.stringify(state))
    }
  }
}
