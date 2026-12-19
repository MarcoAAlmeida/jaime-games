# Architecture

How jaime-games is built. Current behaviour is in the code and its tests;
when this page and the code disagree, the code wins.

## Where things live

- **jaime-games** (here): all new games, and the entry point for every
  available game at `games.jaime.stream`.
- **boterie**: the art studio. Games that started there stay there and are
  served from `jaime.stream/<game>/`.
- **jaime**: the site; its header links to `games.jaime.stream`.

## Building a game

The home page lists every available game from `app/utils/games.ts`
(newest first). For a turn-based game, reuse `GameScreen`, `ShareMatch`,
`PlayersPanel`, `useRoom`, `useSounds` and `shared/rooms.ts`, and add a
`MatchRoom` subclass in `rooms/`. Rooms that hide state send each person
their own view (`viewFor`, as in Naval Battle). For a real-time game,
start from `shared/dots-chase-net.ts` (guessing ahead, smoothing),
`rooms/src/dots-chase.ts` and `rooms/src/live-room.ts`; `?stats` in a
match's address shows delay and corrections. Swipe controls: jumps in
`shared/leaps.ts`.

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
- A push to `main` deploys. Cloudflare Workers Builds is connected to
  this repo once per Worker, with these settings:

  | Worker | Build command | Deploy command | Build watch paths |
  | --- | --- | --- | --- |
  | `jaime-games` (the app) | `npm run typecheck && npm test` | `npm run build && npx wrangler deploy` | everything |
  | `jaime-games-rooms` | `npm run typecheck && npm test` | `npx wrangler deploy -c rooms/wrangler.jsonc` | `rooms/*`, `shared/*`, `package.json`, `package-lock.json` |

  A failing type check or test stops that Worker's deploy. The two
  builds run independently, so their order is not guaranteed: a change
  the app needs from the rooms Worker (a new room class, a protocol
  change) ships in two pushes, rooms first.
- `npm run deploy` does the same by hand: it stops if the type check or
  tests fail, ships the rooms first, then the app, and waits until the
  live site serves the new build id.
- After any deploy, test the live site only once it serves the new
  build: for a while some requests still get the old version, and a 200
  alone proves nothing.
- `npm run test:e2e` plays the games in real browsers, locally. With
  `E2E_URL=https://games.jaime.stream` it tests the live site.
- A locked phone's connection can look open while dead: reconnect when the
  page becomes visible, and count people by id, not by connection.

## URLs

- `/`: the games list
- `/<game>`: create a match, for example `/tic-tac-toe`
- `/<game>/<match id>`: one match, the link in the QR code
