import { describe, expect, it } from 'vitest'
import { again, type Game, move, newGame } from '../shared/tic-tac-toe'

/** plays the cells in order, each by whoever's turn it is */
const play = (cells: number[], from: Game = newGame()) => cells.reduce((g, c) => move(g, g.turn, c), from)

describe('move', () => {
  it('places the mark and passes the turn', () => {
    const g = move(newGame(), 'X', 4)
    expect(g.board[4]).toBe('X')
    expect(g.turn).toBe('O')
  })

  it('changes nothing out of turn, on a taken cell or off the board', () => {
    const g = move(newGame(), 'X', 4)
    expect(move(g, 'X', 0)).toBe(g)
    expect(move(g, 'O', 4)).toBe(g)
    for (const bad of [-1, 9, 1.5, NaN, '0', null, undefined, {}]) expect(move(g, 'O', bad)).toBe(g)
  })

  it.each([[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]])('wins on %i %i %i', (...line) => {
    const g = line.reduce((g, c) => move({ ...g, turn: 'O' }, 'O', c), newGame())
    expect(g).toMatchObject({ over: true, winner: 'O', line, score: { X: 0, O: 1, draws: 0 } })
    const free = g.board.indexOf(null)
    expect(move(g, g.turn, free)).toBe(g)
  })

  it('is a draw when the board fills without a line', () => {
    expect(play([0, 1, 2, 4, 3, 5, 7, 6, 8])).toMatchObject({ over: true, winner: null, line: null, score: { draws: 1 } })
  })

  it('counts a line made by the ninth mark as a win', () => {
    expect(play([0, 1, 2, 3, 4, 5, 7, 6, 8])).toMatchObject({ over: true, winner: 'X' })
  })
})

describe('again', () => {
  it('changes nothing while the round is running', () => {
    const g = play([0, 1])
    expect(again(g)).toBe(g)
  })

  it('clears the board, keeps the score and alternates who starts', () => {
    const second = again(play([0, 3, 1, 4, 2]))
    expect(second).toMatchObject({ round: 2, turn: 'O', over: false, winner: null, line: null, score: { X: 1 } })
    expect(second.board.every(c => c === null)).toBe(true)
    expect(again(play([0, 3, 1, 4, 2], second))).toMatchObject({ round: 3, turn: 'X', score: { X: 1, O: 1 } })
  })

  it('starts one round when both ask', () => {
    const second = again(play([0, 3, 1, 4, 2]))
    expect(again(second)).toBe(second)
  })
})
