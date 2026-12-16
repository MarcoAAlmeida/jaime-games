## Why

Marco liked the swipe controls and the rocket, and wants a new game around
them: a fall down a shaft, where a rocket with limited fuel sets how fast
you go down. Same abstract shapes and early console look.

## What Changes

- **One Dot Drop** (first called Dots Drop), a one-player game at
  `/dots-drop`, on the games list. The
  phone is held upright. The score is how deep you get.
- **Falling is free, slowing down costs fuel.** Left thumb steers. Right
  thumb: hold to brake, swipe up for a kick.
- **Standing on a ledge refills the tank** in about 2 seconds. Fuel cells in
  the shaft are the quick way: half a tank each.
- **Hitting a ledge too fast ends the run**; a gentle landing doesn't. Lava
  follows you down, so you can refuel, but not for long.
- **Spikes** on parts of the walls make you tumble, and **TNT** blows up a
  ledge and stops the lava for 5 seconds (added 2026-12-16, after Two Dots
  Drop).
- **Every 250 m** the colours change and something new appears: moving
  gaps, crumbling floors, gates, wind.
- The best depth is kept on the device and drawn across the shaft.

**Not in scope:** the two-player race down the same shaft (later), logins,
shared high scores. Swipes and Dots Chase don't change.

## Capabilities

### New Capabilities
- `dots-drop`: the one-player falling game.

### Modified Capabilities
(none)

## Impact

- `shared/drop.ts`: the rules, pure and repeatable from a seed.
- `app/`: one page, its drawing, `GameScreen` can ask for an upright phone,
  `useSwipes` also says when the right thumb is down.
- No server part: it runs on one device.
