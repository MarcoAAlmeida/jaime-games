/** Room and player ids are nanoid-style: letters, digits, - and _. */
export const ROOM_ID = /^[\w-]{6,32}$/
export const PLAYER_ID = /^[\w-]{16,64}$/
/** What an avatar is drawn from. Public, so never derived from a player id. */
export const AVATAR_SEED = /^[a-z0-9]{6,16}$/

/** Two seats, each holding a player's secret id. Never send these to anyone. */
export type Seats = [string | null, string | null]

/** The player's own seat, else a free one, else null: they watch. Changes `seats` when they sit down. */
export function takeSeat(seats: Seats, player: string): 0 | 1 | null {
  if (seats[0] === player) return 0
  if (seats[1] === player) return 1
  if (seats[0] === null) { seats[0] = player; return 0 }
  if (seats[1] === null) { seats[1] = player; return 1 }
  return null
}

/** free: nobody sat down yet; away: the player's connection is gone, the seat is still theirs */
export type SeatStatus = 'free' | 'here' | 'away'
