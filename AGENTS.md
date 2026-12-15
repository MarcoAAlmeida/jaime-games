# jaime-games

New games for jaime, multiplayer first, on Cloudflare Workers + Durable
Objects. `games.jaime.stream` is the entry point for every available
game. A sibling project to [jaime](https://jaime.stream) (separate repo,
separate Worker, same zone) — not a feature of jaime, and not a monorepo
with it. Games that started in `../boterie` stay there; it is also the
art studio.

Read `docs/roadmap.md` before planning work, and `docs/pixijs-lessons.md`
before writing a PixiJS game. Free art, icons and sounds with their
licences are listed in `docs/assets.md`: look there first, and add what
you find.

## Screens

Games run full screen in landscape, as in boterie. On phones: fullscreen
and landscape lock on the first finger lift, a "Turn your phone sideways"
overlay when held upright, and a manifest so iPhone gets fullscreen from
the home screen. See "Phones" in `docs/pixijs-lessons.md`; it applies to
DOM games too.

## Shared with jaime, on purpose

- **Visual identity, for now** — the scaffold copied jaime's palette
  (`design/tokens/`), `app/components/Logo.vue`, favicons and fonts. It
  is only a starting point: the look here is open to change, palette
  included, and doesn't need to follow jaime's.
- **Auth cookie domain** — the session cookie, once wired, is scoped to
  the parent `.jaime.stream` domain so a jaime login carries over.
  Session *validation* (reading jaime's `sessions` table) is not wired
  yet — decide D1 cross-binding vs. a service-binding call to jaime's
  Worker when that becomes real work, not before.

## Not shared with jaime

Everything else: no Composition Room / Yjs code, no `PATTERNS_DB`
schema, no shared npm package. The multiplayer transport is PartyServer
(`partyserver`), one Durable Object per room, in its own Worker under
`rooms/`; see `docs/roadmap.md` for why, and for dev and deploy notes.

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
