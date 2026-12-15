import { describe, expect, it } from 'vitest'
import { again, cellsOf, checkFleet, fire, type Fleet, fits, type NavalGame, newGame, randomFleet, ready, turnShip, viewFor } from '../shared/naval-battle'
import type { Seat } from '../shared/rooms'

// battleship 0-3, submarine 8-10, cruiser 16-18, patrol 24-25
const ROWS: Fleet = [
  { kind: 'battleship', x: 0, y: 0, vertical: false },
  { kind: 'submarine', x: 0, y: 1, vertical: false },
  { kind: 'cruiser', x: 0, y: 2, vertical: false },
  { kind: 'patrol', x: 0, y: 3, vertical: false }
]
const ALL = ROWS.flatMap(cellsOf)
const battle = () => ready(ready(newGame(), 0, ROWS), 1, ROWS)
const shoot = (g: NavalGame, seat: Seat, cells: number[]) => cells.reduce((g, c) => fire(g, seat, c), g)
const change = (i: number, with_: object) => ROWS.map((s, n) => n === i ? { ...s, ...with_ } : s)

describe('placing', () => {
  it('makes random fleets that follow the rules', () => {
    for (let i = 0; i < 500; i++) expect(checkFleet(randomFleet())).not.toBeNull()
  })

  it('lets ships touch', () => expect(checkFleet(ROWS)).toEqual(ROWS))

  it.each([
    ['overlapping', change(1, { y: 0 })],
    ['outside', change(0, { x: 5 })],
    ['outside, vertical', change(0, { x: 7, y: 5, vertical: true })],
    ['negative', change(3, { x: -1 })],
    ['fractions', change(3, { x: 0.5 })],
    ['a ship missing', ROWS.slice(1)],
    ['two of a kind', change(2, { kind: 'submarine' })],
    ['unknown ship', change(2, { kind: 'raft' })],
    ['an extra ship', [...ROWS, { kind: 'patrol', x: 0, y: 6, vertical: false }]],
    ['no direction', change(0, { vertical: 'yes' })],
    ['not a fleet', 'fleet'], ['nothing', null], ['empty entries', [null, null, null, null]]
  ])('refuses a fleet with ships %s', (_, fleet) => {
    expect(checkFleet(fleet)).toBeNull()
    const g = newGame()
    expect(ready(g, 0, fleet)).toBe(g)
  })

  it('drops unknown fields and order, which could give something away', () => {
    expect(checkFleet([...ROWS].reverse().map(s => ({ ...s, note: 'hi' })))).toEqual(ROWS)
  })

  it('cannot be changed after confirming', () => {
    const g = ready(newGame(), 0, ROWS)
    expect(ready(g, 0, randomFleet())).toBe(g)
  })

  it('turns a ship around the square it was grabbed by, or nudges it', () => {
    const ship = { kind: 'battleship', x: 2, y: 3, vertical: false } as const
    expect(turnShip(ship, [], 1)).toEqual({ kind: 'battleship', x: 3, y: 2, vertical: true })
    const edge = turnShip({ ...ship, y: 7 }, [], 0)!
    expect(edge.vertical && fits(edge, [])).toBe(true)
  })
})

describe('firing', () => {
  it('waits for both fleets', () => {
    const g = ready(newGame(), 0, ROWS)
    expect(fire(g, 0, 0)).toBe(g)
  })

  it('keeps the turn on a hit and passes it on a miss', () => {
    const hit = fire(battle(), 0, 0)
    expect(hit.turn).toBe(0)
    expect(fire(hit, 0, 63).turn).toBe(1)
  })

  it('changes nothing for shots that are not allowed', () => {
    const g = fire(battle(), 0, 0)
    expect(fire(g, 1, 5)).toBe(g)
    for (const bad of [0, -1, 64, 1.5, NaN, '5', null, undefined]) expect(fire(g, 0, bad)).toBe(g)
  })

  it('sinks a ship and keeps the turn', () => {
    const g = shoot(battle(), 0, [24, 25])
    expect(viewFor(g, 0).last).toEqual({ by: 0, cell: 25, hit: true, sunk: 'patrol' })
    expect(g.turn).toBe(0)
  })

  it('is won with the last ship, and then stops', () => {
    const g = shoot(battle(), 0, ALL)
    expect(g).toMatchObject({ winner: 0, score: [1, 0] })
    expect(fire(g, 0, 63)).toBe(g)
  })

  it('starts another round with the other player, once', () => {
    const g = battle()
    expect(again(g)).toBe(g)
    const next = again(shoot(g, 0, ALL))
    expect(next).toMatchObject({ round: 2, turn: 1, winner: null, score: [1, 0], fleets: [null, null], shots: [[], []], last: null })
    expect(again(next)).toBe(next)
  })
})

describe('secrets', () => {
  it('shows a player only their own fleet, and a watcher none', () => {
    const g = battle()
    expect(viewFor(g, 0).seas.map(s => s.ships.length)).toEqual([4, 0])
    expect(viewFor(g, 1).seas.map(s => s.ships.length)).toEqual([0, 4])
    expect(viewFor(g, null).seas.map(s => s.ships.length)).toEqual([0, 0])
  })

  it('says someone is ready, and nothing more', () => {
    const view = viewFor(ready(newGame(), 0, ROWS), 1)
    expect(view.ready).toEqual([true, false])
    expect(view.seas[0]).toEqual({ ships: [], shots: [] })
  })

  it('does not name a ship that was hit but not sunk', () => {
    const view = viewFor(fire(battle(), 0, 8), 0)
    expect(view.last).toEqual({ by: 0, cell: 8, hit: true, sunk: null })
    expect(view.seas[1].ships).toEqual([])
  })

  // The strongest check: what someone receives must be the same whatever the hidden layout is.
  it('gives identical views for different hidden fleets, through random games', () => {
    for (let n = 0; n < 200; n++) {
      const real = randomFleet()
      let g = ready(ready(newGame(), 0, randomFleet()), 1, real)
      for (let i = 0; i < 25 && g.winner === null; i++) g = fire(g, g.turn, Math.floor(Math.random() * 64))
      if (g.winner !== null) continue
      // another fleet that explains every shot so far, with the same ships sunk
      const sunk = viewFor(g, 0).seas[1].ships.map(({ sunk: _, ...s }) => s)
      const hits = viewFor(g, 0).seas[1].shots
      let other: Fleet | undefined
      for (let t = 0; t < 3000 && !other; t++) {
        const f = randomFleet().map(s => sunk.find(k => k.kind === s.kind) ?? s)
        const cells = f.flatMap(cellsOf)
        if (checkFleet(f) && JSON.stringify(f) !== JSON.stringify(real) && hits.every(h => cells.includes(h.cell) === h.hit)
          && f.every(s => sunk.some(k => k.kind === s.kind) || !cellsOf(s).every(c => g.shots[0].includes(c)))) other = f
      }
      if (!other) continue
      const alternative: NavalGame = { ...g, fleets: [g.fleets[0], other] }
      expect(viewFor(alternative, 0)).toEqual(viewFor(g, 0))
      expect(viewFor(alternative, null)).toEqual(viewFor(g, null))
      compared++
    }
    expect(compared).toBeGreaterThan(30)
  })
  let compared = 0

  it('shows both fleets to everyone when the round is over', () => {
    const g = shoot(battle(), 0, ALL)
    for (const who of [0, 1, null] as const) expect(viewFor(g, who).seas.map(s => s.ships.length)).toEqual([4, 4])
  })
})
