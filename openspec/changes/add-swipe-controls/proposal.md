## Why

The next game is a deeper Dots Chase: same early console look, a larger
level, and characters. Before any of that, it needs better controls. The
buttons in Dots Chase take a fifth of the screen, and thumbs have to find
them without looking.

## What Changes

- **Left half of the screen: direction.** The thumb can land anywhere.
  Swipe left or right to run that way; swipe back to turn round.
- **Right half: jump.** Swipe up, anywhere. Keep the thumb down for a full
  jump, lift early for a low one.
- **No buttons on screen.** The map gets that space back. A faint trace
  under each thumb shows what the game understood.
- **A practice page** to tune this on a real phone, alone, on the Dots
  Chase map. It offers two ways of running to compare:
  - *Hold:* you run while the thumb is down, and stop when it lifts.
  - *Keep going:* a swipe sets the direction and you run until the next
    swipe; a tap stops you.

**Not in scope:** the new game itself, its level and characters (the next
proposals), and Dots Chase, which keeps its buttons.

## Capabilities

### New Capabilities
- `swipe-controls`: how thumbs steer a game without buttons.

### Modified Capabilities
(none)

## Impact

- `shared/`: the rules that turn finger movements into left, right, jump.
- `app/`: a composable any game can use, and the practice page, not on the
  games list. No room: it runs on one device.
