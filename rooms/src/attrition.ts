import type { Connection } from 'partyserver'
import type { Seat } from '../../shared/rooms'
import { apply, type Game, newGame, presence, record, RULES_VERSION, tick, view, wakeAt } from './attrition-game'
import { MatchRoom } from './match-room'

interface Env {
  /** the match logs: one gzipped JSON file per match, and a row per match to find it again */
  MATCHES?: R2Bucket
  MATCHES_DB?: D1Database
}

/**
 * Attrition between two people (./attrition-game.ts has the rules of the room). This class wires
 * it to the Durable Object: the clock and grace periods on the alarm, orders saved without
 * telling anyone, and the logs written to R2 and D1 once the match is over.
 */
export class AttritionRoom extends MatchRoom<Game> {
  newGame = () => newGame(this.name)
  apply = (game: Game, seat: Seat, message: Record<string, unknown>) => this.ended(apply(game, seat, message, Date.now()), game)
  view = (game: Game, seat: Seat | null) => view(game, seat, Date.now())
  wakeAt = (game: Game) => wakeAt(game)
  tick = (game: Game, now: number) => this.ended(tick(game, now), game)
  presence = (game: Game, here: [boolean, boolean], now: number) => this.ended(presence(game, here, now), game)

  // An order changes nothing anyone sees, so it is kept without a sync (the other side's ready mark is).
  live(_connection: Connection, seat: Seat, message: Record<string, unknown>) {
    if (message.type !== 'order') return false
    const game = apply(this.match.game, seat, message, Date.now())
    if (game !== this.match.game) {
      this.match.game = game
      this.ctx.waitUntil(this.save())
    }
    return true
  }

  // Every message from the room carries the match's rules version: a page with other rules reloads.
  stamp() {
    return { rules: this.match.game.rules ?? RULES_VERSION }
  }

  /** A match that just ended, whose logs are written once the players have been told. */
  over: Game | null = null

  ended(game: Game, before: Game): Game {
    if (game.phase === 'over' && before.phase !== 'over' && game.match) this.over = game
    return game
  }

  sync(leaving?: Connection) {
    super.sync(leaving)
    if (this.over) {
      this.ctx.waitUntil(this.keep(this.over))
      this.over = null
    }
  }

  async keep(game: Game) {
    const env = this.env as Env
    if (!env.MATCHES || !env.MATCHES_DB) return console.log('attrition: no MATCHES bindings, logs not kept', game.id)
    const { file, row } = record(game)
    const d = new Date(game.ended)
    const key = `matches/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${game.id}.json.gz`
    const body = await new Response(new Blob([JSON.stringify(file)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
    const write = async () => {
      await env.MATCHES!.put(key, body, { httpMetadata: { contentType: 'application/json', contentEncoding: 'gzip' } })
      await env.MATCHES_DB!.prepare('INSERT OR REPLACE INTO matches (id, started, ended, nations, result, reason, rounds, rules_version, r2_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(row.id, row.started, row.ended, row.nations, row.result, row.reason, row.rounds, row.rules_version, key).run()
    }
    try {
      await write()
    } catch (e) {
      console.log('attrition: keeping the logs failed, once more', game.id, String(e))
      try {
        await write()
      } catch (e2) {
        console.log('attrition: keeping the logs failed again', game.id, String(e2))
      }
    }
  }
}

export { RULES_VERSION }
