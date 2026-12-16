## Why

The first game here where both players move at the same time. The aim is
online movement that feels good on a phone, with rules anyone understands
at once: touch the pet. It is pet-chase reduced to shapes, so no time goes
into art before the movement is proven.

## What Changes

- `/dots-chase`: start a match. `/dots-chase/<match id>`: play it. Links, seats,
  watching, sharing, avatars and the landscape screen work as in the
  other games.
- **One rule:** the square chases, the circle runs. The square wins by
  touching the circle; the circle wins if time runs out (45 seconds).
- **Three controls:** left, right, jump. No net, sprint, stamina or exit.
- **A wide map:** four screens across, with blocks and platforms. Running
  off one end brings you in at the other, so nobody gets cornered.
- **A mini-map** at the top shows the whole map and both players.
- After each round the players swap roles. The score belongs to the
  player, not the role.
- **Early console look:** black background, few flat colours, big square
  pixels and digits, simple beeps made in code.

**Built in two steps.** Step 1 is only movement: both shapes on the real
map, between two devices, with the delay shown. Marco tries it on a phone
with mobile data. Step 2, the game itself, starts only if that feels good.

**Not in scope:** playing against the computer, more than two players,
power-ups, choosing or editing maps, real art, and any change to
pet-chase in boterie.

## Capabilities

### New Capabilities
- `dots-chase`: movement, the map, the mini-map, rounds and the online feel.

### Modified Capabilities
(none; `match-rooms`, `player-avatars` and `game-sounds` already apply)

## Impact

- `shared/`: the movement rules and the map, run by both server and browser.
- `rooms/`: `DotsChaseRoom`, the first real-time room. `MatchRoom` lets a
  game handle a message without saving and sending everything.
- `app/`: the pages, the drawing, touch controls, generated sounds and a
  card on the games list.
- No new dependencies.
