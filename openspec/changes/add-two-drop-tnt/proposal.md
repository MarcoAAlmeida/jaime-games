## Why

Marco played Two Dots Drop, liked it, and wants the sabotage he had in mind
from the start: TNT. It builds on `add-two-dots-drop`.

## What Changes

- **TNT crates** in the shaft. Whoever touches one first carries it; one at
  a time, and both can see who has it.
- **Swipe down with the right thumb** leaves it on the ledge you stand on.
- **After 1.5 seconds it blows up:** the whole ledge is gone for both,
  everyone near is thrown away, also whoever left it, and their fuel is
  gone.

**Not in scope:** throwing TNT, TNT in the one-player game.

## Capabilities

### New Capabilities
- `two-drop-tnt`: finding, leaving and blowing up TNT.

### Modified Capabilities
(none)

## Impact

- `shared/two-drop.ts`, the room, drawing and page of Two Dots Drop.
- `shared/swipes.ts`: a new signal for a swipe down, which the other games
  ignore.
