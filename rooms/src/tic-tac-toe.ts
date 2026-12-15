import type { Seat } from '../../shared/rooms'
import { again, type Game, MARKS, move, newGame } from '../../shared/tic-tac-toe'
import { MatchRoom } from './match-room'

export class TicTacToeRoom extends MatchRoom<Game> {
  newGame = newGame

  apply(game: Game, seat: Seat, message: Record<string, unknown>, full: boolean) {
    if (!full) return game
    if (message.type === 'move') return move(game, MARKS[seat], message.cell)
    if (message.type === 'again') return again(game)
    return game
  }

  // nothing is secret here
  view(game: Game) {
    return game
  }
}
