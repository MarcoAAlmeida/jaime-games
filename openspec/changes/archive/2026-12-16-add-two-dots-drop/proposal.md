## Why

Marco wants a two-player One Dot Drop where players get in each other's way.
Bouncing off each other is the heart of it, and the riskiest part online,
so it comes first and alone.

## What Changes

- **Two Dots Drop**, a new game beside the one-player One Dot Drop, which
  doesn't change. Two phones, joined by link or QR code.
- **A race.** Both fall down the same shaft. First to 300 m wins the round,
  first to 3 rounds wins the match.
- **Lava** comes down behind both at its own pace. Whoever it catches loses
  the round. The players don't have to be on the same screen.
- **Bounces.** From the side both fly apart. Landing on a head throws you
  up and the other down. A kick from below throws the other up.
- **Spikes** on parts of the walls. Touching them throws you off the wall,
  tumbling: no steering and no rocket for a moment.
- **Hitting a ledge too fast stuns** you for a moment; it doesn't end the
  round.
- Rocket, refuelling and fuel squares work as in One Dot Drop, but there is
  one of each square for both.
- Controls as in One Dot Drop, phone upright. An arrow shows where the other
  player is when off screen.

**Not in scope, in likely order:**
1. TNT: left on a ledge with a short timer. The blast throws everyone,
   destroys the ledge and drains the fuel of whoever it catches.
2. Moving gaps, breaking floors, gates and wind.
3. Flame push, fuel theft, help for whoever is behind.

## Capabilities

### New Capabilities
- `two-dots-drop`: the race, lava, bounces, spikes and stuns.

### Modified Capabilities
- `match-rooms`: a game may be played upright instead of in landscape.

## Impact

- `shared/`: rules for two bodies in one shaft. What One Dot Drop and Dots
  Chase already have is shared, not copied.
- `rooms/`: one more room class and migration.
- `app/`: a start page and a match page; the share and waiting screens must
  fit an upright phone.
