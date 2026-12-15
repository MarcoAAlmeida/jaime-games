# jaime games

New games for [jaime](https://jaime.stream), multiplayer first, on
Cloudflare Workers + Durable Objects. Same Cloudflare account as jaime,
separate app and deploy. `games.jaime.stream` is the entry point for
every available game.

## Status

Scaffold only. Stack: Nuxt + Nuxt UI + Cloudflare Workers (Nitro's
`cloudflare-durable` preset), deployed to `games.jaime.stream`. Avatars
are self-hosted via `@dicebear/core` (`server/api/avatar/[seed]`), no
third-party API call.

First game: online Tic-Tac-Toe. The plan is in `docs/roadmap.md`; what
we learned from boterie's games is in `docs/pixijs-lessons.md`; free art
and sounds are in `docs/assets.md`.

## Source of truth

Same OpenSpec convention as jaime (not set up here yet; the first
change creates these folders):

- `openspec/specs/` — current behavior contracts, by capability
- `openspec/changes/` — in-flight and archived work

## Deploy

```
npm run deploy
```

Builds and runs `wrangler deploy`. No D1 database yet — added if/when a
feature needs persistence beyond a Durable Object's own storage.
