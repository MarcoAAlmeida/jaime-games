## Why

The next game is a deeper Dots Chase: same early console look, a larger
level, and characters. Before any of that, it needs better controls. The
buttons in Dots Chase take a fifth of the screen, and thumbs have to find
them without looking.

## What Changes

- **Left half of the screen: direction.** The thumb can land anywhere.
  Swipe left or right to run that way; swipe back to turn round.
- **Right half: jump.** A light tap is a short hop. A swipe up is a high
  jump.
- **Up to three jumps in one leap:** from the ground, once more in the air
  (tap or swipe again), and one kick off a wall.
- You run while the left thumb is down and stop when it lifts (Marco chose
  this over "keep going", 2026-12-15).
- **No buttons on screen.** The map gets that space back. A faint trace
  under each thumb shows what the game understood.
- **A practice page** to tune this on a real phone, alone, on a map with
  tall walls and high ledges.

**Not in scope:** the new game itself, its level and characters (the next
proposals), and Dots Chase, which keeps its buttons.

## Capabilities

### New Capabilities
- `swipe-controls`: how thumbs steer a game without buttons, and the three
  jumps.

### Modified Capabilities
(none)

## Impact

- `shared/`: from finger movements to signals, and new movement rules with
  three jumps. Dots Chase keeps its own.
- `app/`: a composable any game can use, and the practice page, on the
  games list as "Swipes" since 2026-12-16. No room: it runs on one device.
