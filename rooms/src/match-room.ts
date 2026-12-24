import { type Connection, type ConnectionContext, Server } from 'partyserver'
import { AVATAR_SEED, type MatchState, type Seat, type Seats, type SeatStatus, takeSeat } from '../../shared/rooms'

const DAY = 24 * 60 * 60 * 1000

interface Match<Game> {
  game: Game
  seats: Seats
  avatars: [string | null, string | null]
  /** when it was last saved: a day later, with nobody here, it is forgotten */
  active?: number
}

/**
 * What every match shares: two seats, watchers, avatars, saving and expiry. A game says how it
 * starts, what a message does, and what each person may see.
 * A connection's id is its player's secret: it owns the seat, so it is never sent out.
 */
export abstract class MatchRoom<Game> extends Server {
  static options = { hibernate: true }
  match!: Match<Game>

  abstract newGame(): Game
  /** The game after a seated player's message, or the same object when it isn't allowed. `full`: both seats are taken. */
  abstract apply(game: Game, seat: Seat, message: Record<string, unknown>, full: boolean): Game
  /** What the person in this seat may see; null for a watcher. */
  abstract view(game: Game, seat: Seat | null): unknown

  /**
   * For games with a clock (Attrition): when the game next needs waking, in ms since the epoch, or
   * null. The room's one alarm serves this and the day-long expiry, whichever comes first.
   */
  wakeAt(_game: Game): number | null {
    return null
  }

  /** The game when the alarm rings at `now`; the same object when nothing is due. */
  tick(game: Game, _now: number): Game {
    return game
  }

  /** Who is connected changed (`here`: per seat); the same object when that changes nothing. */
  presence(game: Game, _here: [boolean, boolean], _now: number): Game {
    return game
  }

  /** Anything every state message should carry besides the game (Attrition: its rules version). */
  stamp(): Record<string, unknown> {
    return {}
  }

  /** For real-time games: true when the message was dealt with here, with nothing to save or sync. */
  live(_connection: Connection, _seat: Seat, _message: Record<string, unknown>): boolean {
    return false
  }

  newMatch(): Match<Game> {
    return { game: this.newGame(), seats: [null, null], avatars: [null, null] }
  }

  async onStart() {
    // matches saved before a field existed get its default
    this.match = { ...this.newMatch(), ...await this.ctx.storage.get<Match<Game>>('match') }
    // answers heartbeats without waking a hibernating room
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async onConnect(connection: Connection, { request }: ConnectionContext) {
    const seat = takeSeat(this.match.seats, connection.id)
    const seed = new URL(request.url).searchParams.get('avatar')
    if (seat !== null && seed && AVATAR_SEED.test(seed)) this.match.avatars[seat] = seed
    this.match.game = this.presence(this.match.game, this.here(), Date.now())
    await this.save()
    this.sync()
  }

  async onMessage(connection: Connection, raw: string | ArrayBuffer) {
    const seat = this.seatOf(connection.id)
    if (seat === null) return
    let message: Record<string, unknown> | null
    try {
      message = JSON.parse(String(raw))
    } catch {
      return
    }
    if (typeof message !== 'object' || message === null) return
    if (this.live(connection, seat, message)) return

    if (message.type === 'avatar') {
      if (typeof message.seed !== 'string' || !AVATAR_SEED.test(message.seed)) return
      this.match.avatars[seat] = message.seed
    } else {
      const game = this.apply(this.match.game, seat, message, !this.match.seats.includes(null))
      if (game === this.match.game) return
      this.match.game = game
    }
    await this.save()
    this.sync()
  }

  async onClose(connection: Connection) {
    const game = this.presence(this.match.game, this.here(connection), Date.now())
    if (game !== this.match.game) {
      this.match.game = game
      await this.save()
    }
    this.sync(connection)
  }

  // the game's own clock when it is due; a day after the last activity the match is forgotten, unless someone is still here
  async onAlarm() {
    const now = Date.now()
    const game = this.tick(this.match.game, now)
    if (game !== this.match.game) {
      this.match.game = game
      await this.save()
      this.sync()
      return
    }
    const wake = this.wakeAt(this.match.game)
    if (now < (this.match.active ?? 0) + DAY || [...this.getConnections()].length) {
      await this.ctx.storage.setAlarm(Math.min(wake ?? Infinity, Math.max(now, this.match.active ?? 0) + DAY))
      return
    }
    this.match = this.newMatch()
    await this.ctx.storage.deleteAll()
  }

  /** Per seat: is its player connected (by id, so a phone briefly connected twice counts once). */
  here(leaving?: Connection): [boolean, boolean] {
    const open = new Set([...this.getConnections()].filter(c => c !== leaving).map(c => c.id))
    return [this.match.seats[0] !== null && open.has(this.match.seats[0]), this.match.seats[1] !== null && open.has(this.match.seats[1])]
  }

  seatOf(player: string): Seat | null {
    const seat = this.match.seats.indexOf(player)
    return seat === -1 ? null : seat as Seat
  }

  async save() {
    const now = Date.now()
    this.match.active = now
    await this.ctx.storage.put('match', this.match)
    await this.ctx.storage.setAlarm(Math.min(this.wakeAt(this.match.game) ?? Infinity, now + DAY))
  }

  // Everyone gets the whole state as they may see it. A returning phone may briefly have two
  // connections, so people are counted by id.
  sync(leaving?: Connection) {
    const { game, seats, avatars } = this.match
    const open = [...this.getConnections()].filter(c => c !== leaving)
    const here = new Set(open.map(c => c.id))
    const status = (player: string | null): SeatStatus => player === null ? 'free' : here.has(player) ? 'here' : 'away'
    const watching = [...here].filter(id => !seats.includes(id)).length
    for (const c of open) {
      const you = this.seatOf(c.id)
      const state: MatchState<unknown> = {
        ...this.stamp(),
        type: 'state',
        you,
        players: [{ seat: status(seats[0]), avatar: avatars[0] }, { seat: status(seats[1]), avatar: avatars[1] }],
        watching,
        game: this.view(game, you)
      }
      c.send(JSON.stringify(state))
    }
  }
}
