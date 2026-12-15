import { expect, it } from 'vitest'
import { AVATAR_SEED, type Seats, takeSeat } from '../shared/rooms'

it('seats the first two people and lets the rest watch', () => {
  const seats: Seats = [null, null]
  expect(takeSeat(seats, 'ana')).toBe(0)
  expect(takeSeat(seats, 'bia')).toBe(1)
  expect(takeSeat(seats, 'caio')).toBe(null)
  expect(seats).toEqual(['ana', 'bia'])
})

it('returns a player to their own seat', () => {
  const seats: Seats = [null, null]
  takeSeat(seats, 'ana')
  expect(takeSeat(seats, 'ana')).toBe(0)
  expect(seats[1]).toBe(null)
  takeSeat(seats, 'bia')
  expect(takeSeat(seats, 'bia')).toBe(1)
})

it('accepts only short plain avatar seeds', () => {
  expect(AVATAR_SEED.test('a1b2c3d4e5f6')).toBe(true)
  for (const bad of ['', 'short', 'a'.repeat(17), 'abc/../def', 'abc def', '<svg>xx', 'ABCDEFGH']) expect(AVATAR_SEED.test(bad)).toBe(false)
})
