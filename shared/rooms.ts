/** Room ids are nanoid-style: letters, digits, - and _. */
export const ROOM_ID = /^[\w-]{6,32}$/

export interface LabState {
  type: 'state'
  count: number
  people: number
}
