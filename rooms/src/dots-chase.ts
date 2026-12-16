import type { Connection, ConnectionContext } from 'partyserver'
import type { Seat } from '../../shared/rooms'
import { Allowance, type Body, checkInput, type DotsView, move, type MoveMessage, newBody } from '../../shared/dots-chase'
import { MatchRoom } from './match-room'

/**
 * Step 1: only movement. Positions live in memory; nothing about them is saved. There is no clock:
 * a player's steps are applied, and passed on, the moment they arrive.
 */
export class DotsChaseRoom extends MatchRoom<object> {
  bodies: [Body, Body] = [newBody(0), newBody(1)]
  allowances = [new Allowance(Date.now()), new Allowance(Date.now())]
  /** the connection each seat plays from: the newest, when a phone briefly has two */
  playing: [string | null, string | null] = [null, null]
  sockets = new WeakMap<Connection, string>()

  newGame = () => ({})
  apply = (game: object) => game
  view = (): DotsView => ({ bodies: this.bodies })

  async onConnect(connection: Connection, context: ConnectionContext) {
    await super.onConnect(connection, context)
    const seat = this.seatOf(connection.id)
    if (seat !== null) this.playing[seat] = this.keyOf(connection)
  }

  onClose(connection: Connection) {
    const seat = this.seatOf(connection.id)
    if (seat !== null && this.playing[seat] === this.keyOf(connection)) this.playing[seat] = null
    super.onClose(connection)
  }

  keyOf(connection: Connection) {
    let key = this.sockets.get(connection)
    if (!key) this.sockets.set(connection, key = crypto.randomUUID())
    return key
  }

  live(connection: Connection, seat: Seat, message: Record<string, unknown>) {
    if (message.type !== 'input') return false
    const input = checkInput(message)
    if (!input) return true
    this.playing[seat] ??= this.keyOf(connection)
    if (this.playing[seat] !== this.keyOf(connection)) return true

    const here = new Set([...this.getConnections()].map(c => c.id))
    if (this.match.seats.every(s => s !== null && here.has(s))) {
      const steps = this.allowances[seat]!.take(input.keys.length, Date.now())
      for (const keys of input.keys.slice(0, steps)) this.bodies[seat] = move(this.bodies[seat], keys, seat)
    }
    const answer: MoveMessage = { type: 'move', seat, n: input.n, body: this.bodies[seat] }
    this.broadcast(JSON.stringify(answer))
    return true
  }
}
