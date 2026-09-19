# jaime-games

Multiplayer board games on Cloudflare Workers + Durable Objects. A
sibling project to [jaime](https://jaime.stream) (separate repo,
separate Worker, deployed to `games.jaime.stream` on the same zone) —
not a feature of jaime, and not a monorepo with it.

## Shared with jaime, on purpose

- **Visual identity** — `design/tokens/palette.css` and `colors.css`
  are copied verbatim from jaime (pine/graphite, `#016630` primary),
  same for `app/components/Logo.vue`, the favicon set, and fonts. If
  jaime's identity changes, mirror the change here by hand — there is
  no shared package for this (too small a surface to justify one; see
  jaime's own `AGENTS.md` for why it isn't a monorepo).
- **Auth cookie domain** — the session cookie, once wired, is scoped to
  the parent `.jaime.stream` domain so a jaime login carries over.
  Session *validation* (reading jaime's `sessions` table) is not wired
  yet — decide D1 cross-binding vs. a service-binding call to jaime's
  Worker when that becomes real work, not before.

## Not shared with jaime

Everything else: no Composition Room / Yjs code, no `PATTERNS_DB`
schema, no shared npm package. `bgio-partykit` (boardgame.io's
authoritative game engine, running on Cloudflare's `party.io` /
PartyServer) is the intended multiplayer transport once a game beyond
Tic-Tac-Toe needs it — not wired yet.

## Avatars

Self-hosted via `@dicebear/core` + `@dicebear/styles`
(`server/api/avatar/[seed].get.ts`) — no call to `api.dicebear.com`.
Deterministic per seed, cached hard. Alternatives considered and
parked for later: Jdenticon, Multiavatar, Boring Avatars.

## Commits

Same convention as jaime — past tense, typed by SDD lifecycle stage:
`spec:` (planning artifacts landed, no code), `impl:` (implementation
done and tested locally), `fix:` (correction only testable after
deploy), `chore:` (anything outside the spec→impl→fix arc).
