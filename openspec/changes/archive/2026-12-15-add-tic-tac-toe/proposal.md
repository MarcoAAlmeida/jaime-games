## Why

jaime-games has no game yet. Tic-Tac-Toe is the smallest game that needs
everything a multiplayer game here will need: a room, seats, turns,
reconnecting and a way to invite someone. `/lab/room` proved the
connection (`docs/roadmap.md`); this turns it into something to play.

## What Changes

- `/tic-tac-toe`: start a match. `/tic-tac-toe/<match id>`: play it.
- Two guests play, no login. The first two people get the seats; anyone
  after that watches.
- The server owns the match: clients ask for moves, the room checks them.
- A dropped player gets their own seat back.
- After a round, either player starts another. The starting player
  alternates, and the match keeps score.
- A share popup with a QR code, copy link and the phone's share menu. It
  opens by itself while a player waits alone and closes when someone joins.
- Full screen in landscape on phones, with a "Turn your phone sideways"
  screen when held upright.
- X and O are drawn as simple SVG shapes, with no PixiJS and a plain look.
- `/lab/room` and its Durable Object are removed at the end.

**Not in scope:** the games list at `/`, jaime's `/games` link, login,
playing against the computer, chat, matchmaking with strangers, sound, and
the final visual style.

## Capabilities

### New Capabilities
- `match-rooms`: what every multiplayer game here shares: match links,
  seats, watching, reconnecting, the share popup, and the phone screen.
- `tic-tac-toe`: the game's rules, rounds and score.

### Modified Capabilities
(none)

## Impact

- `rooms/`: a new `TicTacToeRoom` Durable Object class; `LabRoom` removed.
- `shared/`: the rules, as a pure module used by the server and the page.
- `app/`: two pages, the share popup, the room connection, the phone screen.
- New dev dependency: Vitest, for the rules and the seats.
- Every deploy is public at once on games.jaime.stream, but nothing links
  to the game until the games list exists.
