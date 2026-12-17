## Why

Marco's next game: the world is a spinning Matrioska doll. Near the centre
you weigh little; each shell further out is heavier. You cross a shell on
foot, find the shaft, and dive to the next, bigger doll. This change builds
the part on foot first, on its own.

## What Changes

- **Dotrioska** at `/dotrioska`: one big mine of 16 connected rooms, one
  player, phone sideways. Small shafts and paths back, with the key in sight
  behind bars long before it can be reached (think Prince of Persia).
- The square walks, flies a helicopter, shoots a short laser and leaves
  dynamite that opens weak walls. Shots cost fuel. Lava, enemies and very long
  falls cost a life. Fuel runs out fast and fills up while standing. Two keys open two doors on the way to the big
  shaft, where the next doll will follow.
- A start screen: dolls inside dolls, spinning, that open onto the mine.
- On the games list, marked "Preview".
- **Three enemies:** bats that bob up and down, stalkers that wake and come
  after you, and jumpers that dart anywhere.
- **Gravity is one number** in the rules. Every run is at normal gravity for
  now; light and heavy are only in the tests (Marco, 2026-12-16).

**Not in scope, next:** the dive in portrait between mines, more mines (perhaps
generated), the circle with its own characteristics, two players, darkness.
One Dot Drop and the other games stay as they are.

## Capabilities

### New Capabilities
- `dotrioska`: the mine, what the square can do there, and how a run ends.

### Modified Capabilities
(none)

## Impact

- `shared/dotrioska.ts`, `app/pages/dotrioska.vue`, `app/utils/drawMine.ts`.
- `useSwipes` got an option, `pack`; nothing changes without it.
