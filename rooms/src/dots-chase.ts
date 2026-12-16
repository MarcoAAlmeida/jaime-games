import type { Connection, ConnectionContext } from 'partyserver'
import type { Seat } from '../../shared/rooms'
import { Allowance, checkInput, COUNTDOWN, type DotsGame, type DotsView, endRound, move, type MoveMessage, newGame, nextRound, type Phase, Recorder, type ReplayMessage, type Role, STEP, touching } from '../../shared/dots-chase'
import { MatchRoom } from './match-room'

/**
 * A round runs in memory; storage only gets what must survive: rounds, score, and where play
 * stopped. Shapes have no clock: a player's steps are applied, and passed on, the moment they
 * arrive. The only timers end the countdown and the round, so an idle room can sleep.
 */
export class DotsChaseRoom extends MatchRoom<DotsGame> {
  phase: Phase = 'waiting'
  /** when the phase ends by itself */
  until = 0
  run = 0
  timer: ReturnType<typeof setTimeout> | null = null
  bodies = newGame().bodies
  allowances = [new Allowance(0), new Allowance(0)]
  recorder = new Recorder()
  /** the connection each seat plays from: the newest, when a phone briefly has two */
  playing: [Connection | null, Connection | null] = [null, null]

  newGame = newGame

  view = (game: DotsGame): DotsView => ({
    ...game,
    phase: this.phase,
    ms: Math.max(0, this.until - Date.now()),
    run: this.run,
    left: this.phase === 'play' ? Math.max(0, this.until - Date.now()) : game.left,
    bodies: this.bodies
  })

  async onStart() {
    await super.onStart()
    if (!this.match.game.bodies) this.match.game = newGame() // saved by the movement test
    this.stop()
  }

  apply(game: DotsGame, _seat: Seat, message: Record<string, unknown>) {
    if (message.type !== 'next') return game
    const next = nextRound(game)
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
      if (this.phase === 'play') this.match.game = { ...this.match.game, left: Math.max(0, this.until - Date.now()), bodies: this.bodies }
      this.stop()
      await this.save()
    }
    super.onClose(connection)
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
    this.bodies = game.bodies
    this.run = Math.max(this.run + 1, Date.now()) // also new after the room was asleep
  }

  countDown() {
    clearTimeout(this.timer)
    this.phase = 'countdown'
    this.until = Date.now() + COUNTDOWN
    this.run++
    this.timer = setTimeout(() => {
      const now = Date.now()
      this.phase = 'play'
      this.until = now + this.match.game.left
      this.allowances = [new Allowance(now), new Allowance(now)]
      this.recorder = new Recorder()
      this.timer = setTimeout(() => this.finish('time'), this.match.game.left)
      this.sync()
    }, COUNTDOWN)
  }

  async finish(how: 'touch' | 'time') {
    if (this.phase !== 'play') return
    const now = Date.now()
    this.match.game = endRound(this.match.game, how, this.bodies, Math.max(0, this.until - now))
    this.stop()
    if (how === 'touch') this.broadcast(JSON.stringify({ type: 'replay', trails: this.recorder.finish(now) } satisfies ReplayMessage))
    this.sync()
    await this.save()
  }

  live(connection: Connection, seat: Seat, message: Record<string, unknown>) {
    if (message.type !== 'input') return false
    const input = checkInput(message)
    if (!input || this.phase !== 'play' || input.run !== this.run) return true
    this.playing[seat] ??= connection
    if (this.playing[seat] !== connection) return true

    const now = Date.now()
    const role: Role = seat === this.match.game.chaser ? 0 : 1
    const steps = this.allowances[seat]!.take(input.keys.length, now)
    let caught = false
    for (let i = 0; i < steps && !caught; i++) {
      const body = move(this.bodies[role], input.keys[i]!, role)
      this.bodies = role === 0 ? [body, this.bodies[1]] : [this.bodies[0], body]
      this.recorder.add(role, now, (steps - 1 - i) * STEP * 1000, body)
      caught = touching(...this.bodies)
    }
    if (caught) this.ctx.waitUntil(this.finish('touch'))
    else this.broadcast(JSON.stringify({ type: 'move', run: this.run, role, n: input.n, body: this.bodies[role] } satisfies MoveMessage))
    return true
  }
}
