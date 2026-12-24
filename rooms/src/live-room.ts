import type { Connection, ConnectionContext } from 'partyserver'
import { Allowance, COUNTDOWN, type InputMessage, type Phase } from '../../shared/dots-chase'
import type { Seat } from '../../shared/rooms'
import { MatchRoom } from './match-room'

/**
 * A real-time game for two. A round runs in memory; storage only gets what must survive: rounds,
 * score, and where play stopped. Shapes have no clock: a player's steps are applied, and passed
 * on, the moment they arrive. The only timers end the countdown and the round, so an idle room
 * can sleep.
 */
export abstract class LiveRoom<Game extends { result: unknown }> extends MatchRoom<Game> {
  phase: Phase = 'waiting'
  /** when the phase ends by itself */
  until = 0
  run = 0
  timer: ReturnType<typeof setTimeout> | null = null
  allowances = [new Allowance(0), new Allowance(0)]
  /** the connection each seat plays from: the newest, when a phone briefly has two */
  playing: [Connection | null, Connection | null] = [null, null]

  /** the next round, or the same object while one is on */
  abstract next(game: Game): Game
  /** puts everything that moves where this game says */
  abstract place(game: Game): void
  /** the game as it stands in the middle of play */
  abstract paused(game: Game): Game
  /** how long play may go on, in ms */
  abstract rest(game: Game): number
  abstract timeUp(): void
  /** play starts */
  begin() {}

  async onStart() {
    await super.onStart()
    this.stop()
  }

  apply(game: Game, _seat: Seat, message: Record<string, unknown>) {
    if (message.type !== 'next') return game
    const next = this.next(game)
    if (next !== game) {
      this.stop(next)
      if (this.bothHere()) this.countDown()
    }
    return next
  }

  async onConnect(connection: Connection, context: ConnectionContext) {
    await super.onConnect(connection, context)
    const seat = this.seatOf(connection.id)
    if (seat === null) return
    this.playing[seat] = connection
    if (this.phase === 'waiting' && this.bothHere()) {
      this.countDown()
      this.sync()
    }
  }

  async onClose(connection: Connection) {
    const seat = this.seatOf(connection.id)
    if (seat !== null && this.playing[seat] === connection) this.playing[seat] = null
    if ((this.phase === 'play' || this.phase === 'countdown') && !this.bothHere(connection)) {
      if (this.phase === 'play') this.match.game = this.paused(this.match.game)
      this.stop()
      await this.save()
    }
    await super.onClose(connection)
  }

  async onAlarm() {
    await super.onAlarm()
    if (![...this.getConnections()].length) this.stop()
  }

  bothHere(leaving?: Connection) {
    const here = new Set([...this.getConnections()].filter(c => c !== leaving).map(c => c.id))
    return this.match.seats.every(s => s !== null && here.has(s))
  }

  /** Nobody moves: waiting for someone, or the round is over. */
  stop(game = this.match.game) {
    clearTimeout(this.timer)
    this.phase = game.result ? 'over' : 'waiting'
    this.until = 0
    this.place(game)
    this.run = Math.max(this.run + 1, Date.now()) // also new after the room was asleep
  }

  countDown() {
    clearTimeout(this.timer)
    this.phase = 'countdown'
    this.until = Date.now() + COUNTDOWN
    this.run++
    this.timer = setTimeout(() => {
      const now = Date.now()
      const rest = this.rest(this.match.game)
      this.phase = 'play'
      this.until = now + rest
      this.allowances = [new Allowance(now), new Allowance(now)]
      this.begin()
      this.timer = setTimeout(() => this.timeUp(), rest)
      this.sync()
    }, COUNTDOWN)
  }

  /** How many of these steps this connection may play now. */
  accept(connection: Connection, seat: Seat, input: InputMessage | null, now: number): number {
    if (!input || this.phase !== 'play' || input.run !== this.run) return 0
    this.playing[seat] ??= connection
    return this.playing[seat] === connection ? this.allowances[seat]!.take(input.keys.length, now) : 0
  }
}
