import type { Connection } from 'partyserver'
import { checkInput } from '../../shared/dots-chase'
import { SIZE } from '../../shared/drop'
import { otherSeat, type Seat } from '../../shared/rooms'
import { bounce, bumping, cellAt, endTwoRound, FINISH, lavaAt, LONGEST, newRacer, newTwoGame, nextTwoRound, race, type RaceMove, type Racer, refuel, type Shaft, shaftFrom, type TwoGame, type TwoView } from '../../shared/two-drop'
import { LiveRoom } from './live-room'

const ANY_KEYS = 31
const newSeed = () => Math.floor(Math.random() * 2 ** 31)

export class TwoDropRoom extends LiveRoom<TwoGame> {
  bodies: [Racer, Racer] = [newRacer(0), newRacer(1)]
  taken: number[] = []
  shaft: Shaft = { rows: [], cells: [], spikes: [] }
  /** each player's latest step */
  steps: [number, number] = [0, 0]

  newGame = () => newTwoGame(newSeed())
  next = (game: TwoGame) => nextTwoRound(game, newSeed())
  rest = (game: TwoGame) => LONGEST - game.elapsed

  elapsed = () => this.phase === 'play' ? LONGEST - Math.max(0, this.until - Date.now()) : this.match.game.elapsed

  view = (game: TwoGame): TwoView => ({
    ...game,
    phase: this.phase,
    ms: Math.max(0, this.until - Date.now()),
    run: this.run,
    bodies: this.bodies,
    taken: this.taken,
    elapsed: this.phase === 'play' ? this.elapsed() : game.elapsed
  })

  place(game: TwoGame) {
    this.bodies = game.bodies
    this.taken = game.taken
    this.shaft = shaftFrom(game.seed)
  }

  paused = (game: TwoGame): TwoGame => ({ ...game, bodies: this.bodies, taken: this.taken, elapsed: this.elapsed() })

  begin() {
    this.steps = [0, 0]
  }

  timeUp() {
    void this.finish(this.lower(), 'lava')
  }

  lower = (): Seat => this.bodies[1].y > this.bodies[0].y ? 1 : 0

  async finish(winner: Seat, how: 'line' | 'lava') {
    if (this.phase !== 'play') return
    this.match.game = endTwoRound(this.match.game, winner, how, this.bodies, this.taken, this.elapsed())
    this.stop()
    this.sync()
    await this.save()
  }

  live(connection: Connection, seat: Seat, message: Record<string, unknown>) {
    if (message.type !== 'input') return false
    const input = checkInput(message, ANY_KEYS)
    const steps = this.accept(connection, seat, input, Date.now())
    if (!input || this.phase !== 'play' || input.run !== this.run || this.playing[seat] !== connection) return true

    const other = otherSeat(seat)
    const before = this.taken
    let bumped = false
    for (let i = 0; i < steps; i++) {
      let body = race(this.bodies[seat], input.keys[i]!, this.shaft)
      const cell = cellAt(body, this.shaft.cells, this.taken)
      if (cell !== -1) {
        this.taken = [...this.taken, cell]
        body = refuel(body)
      }
      let their = this.bodies[other]
      if (bumping(body, their)) {
        [body, their] = bounce(body, their)
        bumped = true
      }
      this.bodies = seat === 0 ? [body, their] : [their, body]
      if (body.y >= FINISH) break
    }
    this.steps[seat] = input.n

    const lava = lavaAt(this.elapsed())
    const burnt = this.bodies.map(b => lava > b.y - SIZE)
    if (this.bodies[seat].y >= FINISH) this.ctx.waitUntil(this.finish(seat, 'line'))
    else if (burnt[0] || burnt[1]) this.ctx.waitUntil(this.finish(burnt[0] && burnt[1] ? this.lower() : burnt[0] ? 1 : 0, 'lava'))
    else {
      this.tell({ type: 'move', run: this.run, seat, n: input.n, body: this.bodies[seat], ...(this.taken !== before && { taken: this.taken }) })
      if (bumped) this.tell({ type: 'move', run: this.run, seat: other, n: this.steps[other], body: this.bodies[other], bumped: true })
    }
    return true
  }

  tell(move: RaceMove) {
    this.broadcast(JSON.stringify(move))
  }
}
