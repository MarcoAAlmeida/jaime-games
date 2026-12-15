// The rules. Pure: no network, storage or Vue. The room decides with them; the page only draws.

export type Mark = 'X' | 'O'
/** by seat */
export const MARKS: [Mark, Mark] = ['X', 'O']

export type TicTacToeMessage = { type: 'move', cell: number } | { type: 'again' }

export interface Game {
  board: (Mark | null)[]
  turn: Mark
  /** who started this round; the other one starts the next */
  starter: Mark
  over: boolean
  winner: Mark | null
  /** the three winning cells */
  line: number[] | null
  round: number
  score: { X: number, O: number, draws: number }
}

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
]

export const other = (m: Mark): Mark => (m === 'X' ? 'O' : 'X')

const emptyRound = (starter: Mark) => ({
  board: Array<Mark | null>(9).fill(null),
  turn: starter,
  starter,
  over: false,
  winner: null,
  line: null
})

export const newGame = (): Game => ({ ...emptyRound('X'), round: 1, score: { X: 0, O: 0, draws: 0 } })

/** The game after the move, or the same object when the move isn't allowed. */
export function move(game: Game, who: Mark, cell: unknown): Game {
  if (game.over || game.turn !== who) return game
  if (typeof cell !== 'number' || !Number.isInteger(cell) || cell < 0 || cell > 8 || game.board[cell]) return game

  const board = game.board.with(cell, who)
  const line = LINES.find(l => l.every(i => board[i] === who)) ?? null
  const draw = !line && board.every(Boolean)
  const score = { ...game.score }
  if (line) score[who]++
  else if (draw) score.draws++
  return { ...game, board, turn: other(who), over: !!line || draw, winner: line ? who : null, line, score }
}

/** The next round, or the same object while this one is still running. */
export function again(game: Game): Game {
  if (!game.over) return game
  return { ...emptyRound(other(game.starter)), round: game.round + 1, score: game.score }
}
