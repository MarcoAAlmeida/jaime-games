import type { Connection } from 'partyserver'
import type { Seat } from '../../shared/rooms'
import { checkInput, type DotsGame, type DotsView, endRound, move, type MoveMessage, newGame, nextRound, Recorder, type ReplayMessage, type Role, STEP, touching } from '../../shared/dots-chase'
import { LiveRoom } from './live-room'

export class DotsChaseRoom extends LiveRoom<DotsGame> {
  bodies = newGame().bodies
  recorder = new Recorder()

  newGame = newGame
  next = nextRound
  rest = (game: DotsGame) => game.left

  view = (game: DotsGame): DotsView => ({
    ...game,
    phase: this.phase,
    ms: Math.max(0, this.until - Date.now()),
    run: this.run,
    left: this.phase === 'play' ? Math.max(0, this.until - Date.now()) : game.left,
    bodies: this.bodies
  })

  place(game: DotsGame) {
    if (!game.bodies) this.match.game = game = newGame() // saved by the movement test
    this.bodies = game.bodies
  }

  paused = (game: DotsGame): DotsGame => ({ ...game, left: Math.max(0, this.until - Date.now()), bodies: this.bodies })

  begin() {
    this.recorder = new Recorder()
  }

  timeUp() {
    void this.finish('time')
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
    const now = Date.now()
    const steps = this.accept(connection, seat, input, now)
    if (!input || this.phase !== 'play' || input.run !== this.run || this.playing[seat] !== connection) return true

    const role: Role = seat === this.match.game.chaser ? 0 : 1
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
