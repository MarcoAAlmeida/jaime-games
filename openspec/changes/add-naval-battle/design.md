## Context

`TicTacToeRoom` sends everyone the same game plus their own seat. Here
that would leak the ships. See `match-rooms` for what is already settled.

## Goals / Non-Goals

**Goals:** secrets that hold up against someone reading the network
traffic; a board that is comfortable to tap on a phone.
**Non-Goals:** a general engine. Only what two games really share moves.

## Decisions

**One function decides what each person may see.** `shared/naval-battle.ts`
has the pure rules and `viewFor(game, seat)`, which builds a new object
with only the allowed facts. The room sends nothing else. It never starts
from the full game and deletes things, so a field added later is hidden
until someone chooses to show it. Tests look for hidden ships in views.

| | Own ships | Enemy's hidden ships | Shots and sunk ships |
| --- | --- | --- | --- |
| Player | yes | after the round ends | yes |
| Watcher | - | after the round ends | yes |

**A layout stays in the browser until Ready.** Then the whole fleet is
sent once and the server checks it: the right ships, inside the sea, not
overlapping. Ships may touch. Until both are ready, the other player is
told only whether you are. Reloading before Ready gives a new random
layout. Ready can't be undone.

**Aim, then Fire.** Aiming is local and free to change. Only Fire sends
the shot. On a desktop, double-clicking a square also fires.

**8 x 8.** On a 660 x 330 screen a square is about 38 px, against about 30
for the classic 10 x 10. Fingers want about 44, hence aim and Fire.

**Layout.** The enemy's sea is the large board, your own fleet a small one
beside it. During setup your own sea is the large one. Nothing swaps when
the turn passes; a shot at you is marked on the small board. To check with
Marco on a phone, where the small board is about 130 px wide.

**Plain DOM, no PixiJS.** 64 squares and a few pictures need no canvas,
and buttons keep working with keyboards and screen readers. Splashes and
explosions are short CSS animations. PixiJS is for pet-chase.

**Art.** The Sea Warfare Set (CC0, `docs/assets.md`). Opened on
2026-12-15: hulls and guns are separate pictures, with the hulls pointing
up: battleship 31 x 209, submarine 35 x 142, cruiser 23 x 128, patrol boat
13 x 55. Put together once by a script, and drawn without smoothing.

**Sounds.** Kenney's CC0 packs (Impact, Interface, Sci-fi). A water
splash still has to be found, also CC0. Browsers only allow sound after a
tap, so it unlocks on the first one. No music.

**Shared room class.** `MatchRoom` takes seats, avatars, saving, expiry
and reconnecting. A game supplies its messages and its view. The saved
format of Tic-Tac-Toe matches doesn't change.

**Name.** "Naval Battle", because "Battleship" is a trademark.

## Risks / Trade-offs

- **Moving shared code could break Tic-Tac-Toe** → its browser checks go
  into the repo first and must still pass.
- **Shooting again after a hit favours whoever starts** → the starter
  alternates between rounds.
- **A player can stall.** No timer, as in Tic-Tac-Toe. A locked phone
  shouldn't lose the match.
- **Two people sharing one screen's information** can't be prevented, but
  the watch link gives nothing away.
