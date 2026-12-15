// The rules of Naval Battle. Pure: no network, storage or Vue.
// The whole game holds both fleets, so it never leaves the server: `viewFor` decides what does.
import { otherSeat, type Seat } from './rooms'

export const SIZE = 8

export const SHIPS = [
  { kind: 'battleship', length: 4 },
  { kind: 'submarine', length: 3 },
  { kind: 'cruiser', length: 3 },
  { kind: 'patrol', length: 2 }
] as const
export type ShipKind = typeof SHIPS[number]['kind']

/** x and y: the ship's top left square */
export interface Ship { kind: ShipKind, x: number, y: number, vertical: boolean }
/** one of each, in the order of SHIPS */
export type Fleet = Ship[]

export interface NavalGame {
  fleets: [Fleet | null, Fleet | null]
  /** squares each seat has shot at, in order */
  shots: [number[], number[]]
  last: { by: Seat, cell: number } | null
  starter: Seat
  turn: Seat
  winner: Seat | null
  round: number
  score: [number, number]
}

export type NavalMessage = { type: 'ready', fleet: Fleet } | { type: 'fire', cell: number } | { type: 'again' }

const lengthOf = (kind: ShipKind) => SHIPS.find(s => s.kind === kind)!.length

export const cellsOf = (ship: Ship): number[] =>
  Array.from({ length: lengthOf(ship.kind) }, (_, i) => ship.vertical ? (ship.y + i) * SIZE + ship.x : ship.y * SIZE + ship.x + i)

/** Inside the sea and clear of these other ships. Touching is fine. */
export function fits(ship: Ship, others: Ship[]): boolean {
  const { x, y, vertical } = ship
  const end = (vertical ? y : x) + lengthOf(ship.kind)
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || end > SIZE) return false
  const taken = new Set(others.flatMap(cellsOf))
  return cellsOf(ship).every(c => !taken.has(c))
}

/** The fleet if it follows the rules, rebuilt from only the known fields; else null. */
export function checkFleet(value: unknown): Fleet | null {
  if (!Array.isArray(value) || value.length !== SHIPS.length) return null
  const fleet: Fleet = []
  for (const { kind } of SHIPS) {
    const s = value.find(v => v?.kind === kind)
    if (!s || !Number.isInteger(s.x) || !Number.isInteger(s.y) || typeof s.vertical !== 'boolean') return null
    const ship: Ship = { kind, x: s.x, y: s.y, vertical: s.vertical }
    if (!fits(ship, fleet)) return null
    fleet.push(ship)
  }
  return fleet
}

export function randomFleet(random = Math.random): Fleet {
  const fleet: Fleet = []
  for (const { kind } of SHIPS) {
    let ship: Ship
    do {
      ship = { kind, x: Math.floor(random() * SIZE), y: Math.floor(random() * SIZE), vertical: random() < 0.5 }
    } while (!fits(ship, fleet))
    fleet.push(ship)
  }
  return fleet
}

/** The ship turned around the square it was grabbed by, nudged along if needed; null if nowhere fits. */
export function turnShip(ship: Ship, others: Ship[], grabbed = 0): Ship | null {
  const length = lengthOf(ship.kind)
  const x = ship.x + (ship.vertical ? 0 : grabbed)
  const y = ship.y + (ship.vertical ? grabbed : 0)
  const offsets = Array.from({ length }, (_, i) => i).sort((a, b) => Math.abs(a - grabbed) - Math.abs(b - grabbed))
  for (const o of offsets) {
    const turned: Ship = ship.vertical
      ? { kind: ship.kind, x: x - o, y, vertical: false }
      : { kind: ship.kind, x, y: y - o, vertical: true }
    if (fits(turned, others)) return turned
  }
  return null
}

const newRound = (starter: Seat) => ({
  fleets: [null, null] as NavalGame['fleets'],
  shots: [[], []] as NavalGame['shots'],
  last: null,
  starter,
  turn: starter,
  winner: null
})

export const newGame = (): NavalGame => ({ ...newRound(0), round: 1, score: [0, 0] })

const withSeat = <T>(pair: [T, T], seat: Seat, value: T): [T, T] => seat === 0 ? [value, pair[1]] : [pair[0], value]
const battling = (g: NavalGame) => !!g.fleets[0] && !!g.fleets[1] && g.winner === null
const isSunk = (ship: Ship, shots: number[]) => cellsOf(ship).every(c => shots.includes(c))

// Each of these returns the same object when the action isn't allowed.

export function ready(game: NavalGame, seat: Seat, fleet: unknown): NavalGame {
  if (game.fleets[seat]) return game
  const checked = checkFleet(fleet)
  return checked ? { ...game, fleets: withSeat(game.fleets, seat, checked) } : game
}

export function fire(game: NavalGame, seat: Seat, cell: unknown): NavalGame {
  if (!battling(game) || game.turn !== seat) return game
  if (typeof cell !== 'number' || !Number.isInteger(cell) || cell < 0 || cell >= SIZE * SIZE) return game
  if (game.shots[seat].includes(cell)) return game

  const enemy = game.fleets[otherSeat(seat)]!
  const mine = [...game.shots[seat], cell]
  const hit = enemy.some(s => cellsOf(s).includes(cell))
  const won = enemy.every(s => isSunk(s, mine))
  return {
    ...game,
    shots: withSeat(game.shots, seat, mine),
    last: { by: seat, cell },
    turn: hit ? seat : otherSeat(seat),
    winner: won ? seat : null,
    score: won ? withSeat(game.score, seat, game.score[seat] + 1) : game.score
  }
}

export function again(game: NavalGame): NavalGame {
  if (game.winner === null) return game
  return { ...newRound(otherSeat(game.starter)), round: game.round + 1, score: game.score }
}

/** One player's sea, as someone else or they themselves may see it. */
export interface Sea {
  /** the ships you may see: your own, sunk ones, and all once the round is over */
  ships: (Ship & { sunk: boolean })[]
  /** shots fired at this sea, in order */
  shots: { cell: number, hit: boolean }[]
}

export interface NavalView {
  phase: 'placing' | 'battle' | 'over'
  ready: [boolean, boolean]
  /** by owner */
  seas: [Sea, Sea]
  last: { by: Seat, cell: number, hit: boolean, sunk: ShipKind | null } | null
  turn: Seat
  winner: Seat | null
  round: number
  score: [number, number]
}

/**
 * What the person in this seat (null: a watcher) may see. Built up from nothing rather than by
 * deleting secrets, so a field added to the game later stays hidden until it is added here.
 */
export function viewFor(game: NavalGame, viewer: Seat | null): NavalView {
  const over = game.winner !== null
  const sea = (owner: Seat): Sea => {
    const fleet = game.fleets[owner] ?? []
    const shots = game.shots[otherSeat(owner)]
    const occupied = new Set(fleet.flatMap(cellsOf))
    return {
      ships: fleet.map(s => ({ ...s, sunk: isSunk(s, shots) })).filter(s => owner === viewer || over || s.sunk),
      shots: shots.map(cell => ({ cell, hit: occupied.has(cell) }))
    }
  }
  const seas: [Sea, Sea] = [sea(0), sea(1)]
  let last: NavalView['last'] = null
  if (game.last) {
    const { by, cell } = game.last
    const target = seas[otherSeat(by)]
    last = {
      by,
      cell,
      hit: target.shots.some(s => s.cell === cell && s.hit),
      sunk: target.ships.find(s => s.sunk && cellsOf(s).includes(cell))?.kind ?? null
    }
  }
  return {
    phase: over ? 'over' : battling(game) ? 'battle' : 'placing',
    ready: [!!game.fleets[0], !!game.fleets[1]],
    seas,
    last,
    turn: game.turn,
    winner: game.winner,
    round: game.round,
    score: game.score
  }
}
