## Context

`server/api/avatar/[seed].get.ts` draws an SVG from a seed and caches it
forever. Seats belong to a secret player id (`match-rooms`), which must
never be sent to anyone.

## Goals / Non-Goals

**Goals:** a face per player, reusable by the next game.
**Non-Goals:** identity. An avatar proves nothing about who someone is.

## Decisions

**A separate random seed, never the player id.** The seed is public: it
is in the image address everyone loads. Using the player id, or anything
computed from it, as the seed could give away the seat. The browser makes
a short random seed and keeps it in `localStorage` beside the player id.

**The room passes seeds, not images.** The browser sends its seed when it
connects and `{ type: 'avatar', seed }` when it changes. The room accepts
only a short seed of letters and digits, stores it with the seat, and
includes both seats' seeds in the state. Pages load
`/api/avatar/critters/<seed>`.

**The style is part of the address.** Images are cached forever, so the
same address must always give the same picture. `/api/avatar/<seed>` is
removed; nothing uses it. The endpoint checks the seed the same way.

**Critters.** Compared with seven other DiceBear styles on 2026-12-15: it
has the most varied shapes and expressions and is CC0. Fun Emoji is as
lively but CC BY 4.0, so it needs a visible credit.

**Random swap, not a picker.** One tap, no extra screen on a short
landscape phone. The old one can't be brought back; acceptable for now.

**The mark stays.** X and O remain beside the avatar: the avatar says
who, the mark says what they play.

## Risks / Trade-offs

- **The score panel is narrow on phones** (9rem). The avatar replaces the
  "you" and "them" text width as needed, but which one is you must stay
  clear. Check at 568 x 250.
- **Two players may look alike.** Seeds are random; either can swap.
- **Fast tapping** sends one small message per tap. Each is valid only
  from a seated player.
