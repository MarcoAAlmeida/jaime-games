// What the Tic-Tac-Toe page and its room say to each other.
import type { SeatStatus } from './rooms'
import type { Game, Mark } from './tic-tac-toe'

export type TicTacToeMessage = { type: 'move', cell: number } | { type: 'again' } | { type: 'avatar', seed: string }

export interface TicTacToeState {
  type: 'state'
  game: Game
  /** your mark, or null when you are watching */
  you: Mark | null
  seats: Record<Mark, SeatStatus>
  /** avatar seeds; null while the seat is free */
  avatars: Record<Mark, string | null>
  watching: number
}
