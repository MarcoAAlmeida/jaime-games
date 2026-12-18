# Roadmap

Updated 2026-12-16.

## Where things live

- **jaime-games** (here): all new games, and the entry point for every
  available game at `games.jaime.stream`.
- **boterie**: the art studio. Games that started there stay there.
- **jaime**: its site links to `games.jaime.stream`. Its own `/games`
  gallery goes away once the list here is live.

## 1. Online games: Tic-Tac-Toe, Naval Battle, Dots Chase

Live since 2026-12-15 at `/tic-tac-toe`; behaviour in `openspec/specs/`
(`match-rooms`, `tic-tac-toe`). For the next game, reuse `GameScreen`,
`ShareMatch`, `PlayersPanel`, `useRoom`, `useSounds` and `shared/rooms.ts`,
and add a `MatchRoom` subclass in `rooms/`.

**Naval Battle** is live too, at `/naval-battle`. Its rooms send each
person their own view (`viewFor`), so hidden ships never reach the other
player's browser.

**Dots Chase** is live at `/dots-chase`, the first real-time game: the
browser moves your own shape at once and the room decides. For another
one, start from `shared/dots-chase-net.ts` (guessing ahead, smoothing) and
`rooms/src/dots-chase.ts`. `?stats` in a match's address shows delay and
corrections; `node scripts/balance-dots.ts` checks the balance. From
Brazil the room is about 150 ms away and back: Cloudflare doesn't run
Durable Objects in South America yet (2026-12-15).

## 2. The games list: live

The home page lists every available game from `app/utils/games.ts`; add
new games there, newest first. Games made in boterie are still served
from `jaime.stream/<game>/`.

Left to do in jaime: point the header's "Games" link here, redirect
`/games`, and retire the `games-gallery` spec. Keep the game folders. A
push to jaime's `main` is a deploy.

## 3. Later

- **Still to learn from playing** (numbers are in `DROP` and `RACE`): do bumps
  feel late, do the two meet often enough, does TNT catch anyone, does the
  lava matter, are spikes fair in One Dot Drop, is the fuel right?
- **Two Dots Drop**, live with bumps and TNT. Possible next: moving gaps and
  gates, flame push, fuel theft, help for whoever is behind. Real-time rooms
  share `rooms/src/live-room.ts`; `?stats` shows delay and corrections.
- **A deeper Dots Chase**, beside the first one: same look, larger
  level, characters. The controls are ready: `openspec/specs/swipe-controls/`,
  with jumps in `shared/leaps.ts`.
- **Stratego**: hidden pieces like Naval Battle, with a bigger board and
  richer rules.
- **Login shared with jaime**: waits on jaime's
  `fix-session-cookie-domain`. Guests are enough until then.

## Multiplayer transport: PartyServer

Decided 2026-12-15, replacing `bgio-partykit`. npm, same day:

| Package | Latest release | Notes |
| --- | --- | --- |
| `partyserver` | 0.5.10, Aug 2026 | Maintained by Cloudflare; a library over Durable Objects |
| `bgio-partykit` | 0.1.0, May 2026 | Depends on the two below |
| `boardgame.io` | 0.50.2, Nov 2022 | Brings koa, socket.io, redux and svelte |
| `partykit` | 0.0.115, May 2025 | The older platform and CLI |

The cost: turns, seats and hidden state are ours to write. They are small
for these games.

**Rooms need their own Worker.** Nitro's `cloudflare-durable` preset
(nitropack 2.13.4) sends every WebSocket upgrade to a single Durable
Object instance named `server`. So the plan is a small second Worker in
this repo that holds the rooms, with the Nuxt app serving the pages.

Proven live on 2026-12-15: the rooms Worker (`rooms/`) takes `games.jaime.stream/parties/*`
by route, and the Nuxt Worker keeps the custom domain for everything else.

- Local dev needs both: `npm run dev:rooms` (port 8787) and `npm run dev`.
- `npm run deploy` stops if the type check or tests fail, ships the rooms
  first, then the app, and waits until the live site serves the new build
  id. Test the live site only after that: for a while some requests still
  get the old version, and a 200 alone proves nothing.
- `npm run test:e2e` plays the games in real browsers, locally. With
  `E2E_URL=https://games.jaime.stream` it tests the live site.
- A locked phone's connection can look open while dead: reconnect when the
  page becomes visible, and count people by id, not by connection.

## URLs

- `/`: the games list
- `/<game>`: create a match, for example `/tic-tac-toe`
- `/<game>/<match id>`: one match, the link in the QR code
