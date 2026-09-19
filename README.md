# jaime games

Multiplayer board games, backed by Cloudflare Workers + Durable Objects.
A sibling of [jaime](https://jaime.stream) — same visual identity and
Cloudflare account, separate app and deploy.

## Status

Scaffold only. Stack: Nuxt + Nuxt UI + Cloudflare Workers (Nitro's
`cloudflare-durable` preset), deployed to `games.jaime.stream`. Avatars
are self-hosted via `@dicebear/core` (`server/api/avatar/[seed]`), no
third-party API call.

First game (staging plan, easiest to hardest): DOM-only Tic-Tac-Toe to
validate the room/turn/DO plumbing, then the same game re-skinned in
PixiJS, then Battleship (hidden per-player state), then Stratego.

## Source of truth

Same OpenSpec convention as jaime:

- `openspec/specs/` — current behavior contracts, by capability
- `openspec/changes/` — in-flight and archived work

## Deploy

```
npm run deploy
```

Builds and runs `wrangler deploy`. No D1 database yet — added if/when a
feature needs persistence beyond a Durable Object's own storage.
