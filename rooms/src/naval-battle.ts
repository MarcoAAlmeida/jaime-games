import type { Seat } from '../../shared/rooms'
import { again, fire, type NavalGame, newGame, ready, viewFor } from '../../shared/naval-battle'
import { MatchRoom } from './match-room'

export class NavalBattleRoom extends MatchRoom<NavalGame> {
  newGame = newGame
  view = viewFor

  apply(game: NavalGame, seat: Seat, message: Record<string, unknown>) {
    if (message.type === 'ready') return ready(game, seat, message.fleet) // also while waiting alone
    if (message.type === 'fire') return fire(game, seat, message.cell)
    if (message.type === 'again') return again(game)
    return game
  }
}
