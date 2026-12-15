## Why

The next multiplayer game, and the first with secrets: each player must
get a different view from the server, so nobody finds the enemy's ships by
inspecting the page. Any later game with hidden pieces or cards needs the
same.

## What Changes

- `/naval-battle`: start a match. `/naval-battle/<match id>`: play it.
  Links, seats, watching, reconnecting, sharing, avatars and the landscape
  screen work as in Tic-Tac-Toe.
- An 8 x 8 sea and four ships each: battleship (4), submarine (3),
  cruiser (3) and patrol boat (2).
- **Setup:** both players place their ships at the same time, starting
  from a random layout. Shuffle, drag a ship to move it, tap it to turn
  it, then press Ready.
- **Firing:** tap a square to aim, then press Fire. A hit shoots again; a
  miss passes the turn. Sinking a ship shows it.
- The first to sink all four wins. Both fleets are then shown, and either
  player can start another round.
- Watchers see hits, misses and sunk ships, never hidden ones.
- **Sound**, for the first time here: shots, splashes, hits, sinking and
  the result, with a mute button that is remembered.
- A card on the landing page.

**Not in scope:** a turn timer, playing against the computer, special
weapons, bigger boards, sounds for Tic-Tac-Toe, and online pet-chase.

## Capabilities

### New Capabilities
- `naval-battle`: setup, firing, secrecy, how a round ends.
- `game-sounds`: what every game with sound here shares.

### Modified Capabilities
(none; `match-rooms` and `player-avatars` already apply to any game)

## Impact

- `rooms/`: what both games share moves from `TicTacToeRoom` into a base
  class; new `NavalBattleRoom`.
- `app/`: the players panel moves out of the Tic-Tac-Toe page so both
  games use it. Tic-Tac-Toe's behaviour doesn't change.
- `test/`: the browser checks used so far were temporary scripts; they
  become part of the repo (Playwright) before the shared code moves.
- New art and sounds under `public/`, all CC0.
