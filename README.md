# jaime games

New games for [jaime](https://jaime.stream), multiplayer first, on
Cloudflare Workers + Durable Objects. Same Cloudflare account as jaime,
separate app and deploy. `games.jaime.stream` is the entry point for
every available game.

## Status

Tic-Tac-Toe is live at `/tic-tac-toe`, Naval Battle at `/naval-battle` and Dots Chase at `/dots-chase`. Swipes, a one-player practice for the next game's controls, is at `/swipes`. One Dot Drop, for one player, is at `/dots-drop`; Two Dots Drop, the race for two, at `/two-dots-drop`. Stack: Nuxt + Nuxt UI + Cloudflare Workers (Nitro's
`cloudflare-durable` preset), deployed to `games.jaime.stream`. Avatars
are self-hosted via `@dicebear/core` (`server/api/avatar/critters/[seed]`), no
third-party API call.

Docs start at `docs/index.md`. The roadmap for all three jaime repos is in
jaime (`docs/04-roadmap/index.md`); what we learned from boterie's games is
in `docs/03-knowledge/pixijs-lessons.md`; free art and sounds are in
`docs/03-knowledge/assets.md`.

## Source of truth

Same OpenSpec convention as jaime:

- `openspec/specs/` — current behavior contracts, by capability
- `openspec/changes/` — in-flight and archived work

## Deploy

```
npm run deploy
```

Deploys the rooms Worker (`rooms/`), then builds and deploys the app.
Matches live in Durable Objects; there is no D1 database yet. For local
dev run both `npm run dev:rooms` and `npm run dev`; `npm test` covers the
rules.
