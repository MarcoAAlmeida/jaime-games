## Context

The rooms Worker (`rooms/`) runs PartyServer with one Durable Object per
room and takes `games.jaime.stream/parties/*`. The Nuxt Worker serves
the pages. See `docs/roadmap.md`, and `docs/pixijs-lessons.md` ("Phones").

## Goals / Non-Goals

**Goals:** a match two people can play from a scanned QR code, surviving
locked phones; parts the next game can reuse.

**Non-Goals:** a general game engine. Battleship will show what is really
common; until then, reuse means small modules, not a framework.

## Decisions

**Pure rules.** `shared/tic-tac-toe.ts` holds the state and the functions
that apply a move or start a round. No network, storage or Vue. The
server uses it to decide and the page only to draw.

**Whole state, every time.** Clients send `{ type: 'move', cell }` or
`{ type: 'again' }`. The room answers everyone with the complete state,
plus each person's own seat. It is tiny, and a returning phone needs no
catch-up logic. An invalid message changes nothing.

**Seats belong to a secret player id.** The browser makes a random id,
keeps it in `localStorage`, and sends it when connecting. The room stores
the two seat ids and never sends them to anyone: knowing an id means
owning the seat. `localStorage` (not the lab's `sessionStorage`) so that
closing the tab and opening the link again still returns the seat. So two
tabs in one browser are the same player; testing alone needs a private
window or a second device.

**Seats are held for the life of the match.** No timeout hands a seat to
someone else: a locked phone looks the same as someone who left. The
other player sees "disconnected" and can start a new match.

**Sitting down happens on connect.** Opening the link is enough. Link
previews in chat apps normally don't run the page's script, so they
shouldn't take the seat.

**Matches expire a day after the last activity.** An alarm deletes the
stored match, as in the lab. Opening an expired link starts an empty
match at the same address.

**Reconnecting** keeps the lab's approach: PartySocket retries, a
heartbeat finds dead connections, and the page reconnects when it
becomes visible again.

**The QR code is made in the browser** with `uqr`, dark on a white card
in both themes. Copy and share come from jaime's `useShareLink`, copied.

**Removing the lab** needs a `deleted_classes` migration for `LabRoom`.
It is the last step, after the game works live.

## Risks / Trade-offs

- **iPhone has no full screen in the browser.** The home-screen
  workaround doesn't help someone arriving from a QR code. The board and
  popup must fit a landscape phone with Safari's bars showing: design for
  about 660 x 330.
- **The match link is the only key.** Anyone with it can watch, or take
  the free seat. Fine for this game; ids are random.
- **Anyone can create rooms.** Each is tiny and expires in a day.
