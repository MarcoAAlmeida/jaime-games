import type { Connection } from 'partyserver'
import { checkInput } from '../../shared/dots-chase'
import { SIZE } from '../../shared/drop'
import { otherSeat, type Seat } from '../../shared/rooms'
import { type Bomb, bounce, bumping, cellAt, endTwoRound, explode, FINISH, lavaAt, LONGEST, newRacer, newTwoGame, nextTwoRound, type Progress, RACE, race, type RaceMove, type Racer, type Shaft, shaftFrom, take, type TntMessage, type TwoGame, type TwoView, without } from '../../shared/two-drop'
import { LiveRoom } from './live-room'

const ANY_KEYS = 63
const newSeed = () => Math.floor(Math.random() * 2 ** 31)

export class TwoDropRoom extends LiveRoom<TwoGame> {
  bodies: [Racer, Racer] = [newRacer(0), newRacer(1)]
  taken: number[] = []
  bombs: Bomb[] = []
  gone: number[] = []
  shaft: Shaft = { rows: [], cells: [], spikes: [] }
  /** each player's latest step */
  steps: [number, number] = [0, 0]

  newGame = () => newTwoGame(newSeed())
  next = (game: TwoGame) => nextTwoRound(game, newSeed())
  rest = (game: TwoGame) => LONGEST - game.elapsed

  elapsed = () => this.phase === 'play' ? LONGEST - Math.max(0, this.until - Date.now()) : this.match.game.elapsed

  progress = (): Progress => ({ bodies: this.bodies, taken: this.taken, bombs: this.bombs, gone: this.gone, elapsed: this.elapsed() })

  view = (game: TwoGame): TwoView => ({
    ...game,
    ...this.progress(),
    phase: this.phase,
    ms: Math.max(0, this.until - Date.now()),
    run: this.run
  })

  place(game: TwoGame) {
    this.bodies = game.bodies
    this.taken = game.taken
    this.bombs = game.bombs ?? [] // matches from before TNT
    this.gone = game.gone ?? []
    this.shaft = without(shaftFrom(game.seed), this.gone)
  }

  paused = (game: TwoGame): TwoGame => ({ ...game, ...this.progress() })

  begin() {
    this.steps = [0, 0]
  }

  timeUp() {
    void this.finish(this.lower(), 'lava')
  }

  lower = (): Seat => this.bodies[1].y > this.bodies[0].y ? 1 : 0

  async finish(winner: Seat, how: 'line' | 'lava') {
    if (this.phase !== 'play') return
    this.match.game = endTwoRound(this.match.game, winner, how, this.progress())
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
    const elapsed = this.elapsed()
    let bumped = false
    let left = false
    for (let i = 0; i < steps; i++) {
      let body = race(this.bodies[seat], input.keys[i]!, this.shaft)
      if (this.bodies[seat].tnt && !body.tnt) {
        this.bombs = [...this.bombs, { row: this.shaft.rows.findIndex(r => r.y === body.y), x: body.x, at: elapsed + RACE.fuse }]
        left = true
      }
      const cell = cellAt(body, this.shaft.cells, this.taken)
      if (cell !== -1) {
        this.taken = [...this.taken, cell]
        body = take(body, this.shaft.cells[cell]!)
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

    const blast = explode(this.bodies, this.bombs, this.shaft, elapsed)
    if (blast) {
      const at = this.bombs.filter(b => !blast.bombs.includes(b)).map(b => ({ x: b.x, y: this.shaft.rows[b.row]!.y }))
      this.bodies = blast.bodies
      this.bombs = blast.bombs
      this.gone = [...this.gone, ...blast.rows]
      this.shaft = without(this.shaft, blast.rows)
      bumped ||= blast.hit[other]!
      this.tell({ type: 'tnt', run: this.run, bombs: this.bombs, gone: this.gone, rows: blast.rows, at })
    } else if (left) this.tell({ type: 'tnt', run: this.run, bombs: this.bombs, gone: this.gone })

    const lava = lavaAt(elapsed)
    const burnt = this.bodies.map(b => lava > b.y - SIZE)
    if (this.bodies[seat].y >= FINISH) this.ctx.waitUntil(this.finish(seat, 'line'))
    else if (burnt[0] || burnt[1]) this.ctx.waitUntil(this.finish(burnt[0] && burnt[1] ? this.lower() : burnt[0] ? 1 : 0, 'lava'))
    else {
      this.tell({ type: 'move', run: this.run, seat, n: input.n, body: this.bodies[seat], ...(this.taken !== before && { taken: this.taken }) })
      if (bumped) this.tell({ type: 'move', run: this.run, seat: other, n: this.steps[other], body: this.bodies[other], bumped: true })
    }
    return true
  }

  tell(message: RaceMove | TntMessage) {
    this.broadcast(JSON.stringify(message))
  }
}
