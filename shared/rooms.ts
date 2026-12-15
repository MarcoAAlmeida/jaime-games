/** Room and player ids are nanoid-style: letters, digits, - and _. */
export const ROOM_ID = /^[\w-]{6,32}$/
export const PLAYER_ID = /^[\w-]{16,64}$/
/** What an avatar is drawn from. Public, so never derived from a player id. */
export const AVATAR_SEED = /^[a-z0-9]{6,16}$/

/** Two seats, each holding a player's secret id. Never send these to anyone. */
export type Seats = [string | null, string | null]
export type Seat = 0 | 1

export const otherSeat = (seat: Seat): Seat => (seat === 0 ? 1 : 0)

/** The player's own seat, else a free one, else null: they watch. Changes `seats` when they sit down. */
export function takeSeat(seats: Seats, player: string): Seat | null {
  if (seats[0] === player) return 0
  if (seats[1] === player) return 1
  if (seats[0] === null) { seats[0] = player; return 0 }
  if (seats[1] === null) { seats[1] = player; return 1 }
  return null
}

/** free: nobody sat down yet; away: the player's connection is gone, the seat is still theirs */
export type SeatStatus = 'free' | 'here' | 'away'

export interface Player {
  seat: SeatStatus
  /** avatar seed; null while the seat is free */
  avatar: string | null
}

/** What a room sends each person, with the game as that person may see it. */
export interface MatchState<GameView> {
  type: 'state'
  /** your seat, or null when you are watching */
  you: Seat | null
  players: [Player, Player]
  watching: number
  game: GameView
}

export interface AvatarMessage { type: 'avatar', seed: string }
