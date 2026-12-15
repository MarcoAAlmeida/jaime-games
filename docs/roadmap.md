# Roadmap

Updated 2026-12-15.

## Where things live

- **jaime-games** (here): all new games, and the entry point for every
  available game at `games.jaime.stream`.
- **boterie**: the art studio. Games that started there stay there.
- **jaime**: its site links to `games.jaime.stream`. Its own `/games`
  gallery goes away once the list here is live.

## 1. Tic-Tac-Toe, online

The goal is multiplayer, so the game itself stays tiny: plain DOM, no
PixiJS. Create a match, share the link, play as guests.

- Rules are a pure module (`docs/pixijs-lessons.md`, "Rules and drawing").
- The server decides: clients send moves, the room validates them and
  broadcasts the state.
- One Durable Object per match. State survives a restart.
- Reconnecting gets you your seat back; a third visitor watches.
- Share popup, reusable by later games: a QR code of the match link (dark
  on a white card, made in the browser), copy link, and the phone's share
  menu. Opens by itself while you wait alone, closes when someone joins.
- Full screen, landscape. The popup has to fit a short landscape screen.

The old plan had a separate PixiJS re-skin as the next stage. Dropped:
boterie's games already taught us that part.

## 2. The games list

The home page lists the available games, replacing jaime's `/games`.
Order matters, so no game loses its link:

1. List the games here, linking to the existing ones at their current
   `jaime.stream/<game>/` URLs.
2. In jaime: point the header's "Games" link here, redirect `/games`,
   and retire the `games-gallery` spec.

A push to jaime's `main` is a deploy.

## 3. Later

- **Battleship**: hidden state per player, so the server sends each
  player a different view.
- **Stratego**: the same, with a bigger board and richer rules.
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

Proven live on 2026-12-15 with `/lab/room`, a shared counter between two
browsers: the rooms Worker (`rooms/`) takes `games.jaime.stream/parties/*`
by route, and the Nuxt Worker keeps the custom domain for everything else.
Delete the lab page once Tic-Tac-Toe works; keep the Worker.

- Local dev needs both: `npm run dev:rooms` (port 8787) and `npm run dev`.
- `npm run deploy` ships the rooms first, then the app.
- After a deploy, compare the live page's `buildId` with
  `.output/public/_nuxt/builds/latest.json`; a 200 alone proves nothing.
- A locked phone's connection can look open while dead: reconnect when the
  page becomes visible, and count people by id, not by connection.

## URLs

- `/`: the games list
- `/<game>`: create a match, for example `/tic-tac-toe`
- `/<game>/<match id>`: one match, the link in the QR code
