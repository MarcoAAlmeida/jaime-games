## Context

Dots Chase already plays online: your shape moves at once, the room decides,
and the other shape is drawn slightly in the past. From Brazil the room is
about 150 ms away and back. In Dots Chase a touch ends the round; here play
goes on after it, which is new.

## Decisions

**The room decides bounces.** It applies each player's steps as they
arrive. When a step makes the two overlap, it changes both bodies and tells
both players. Each browser then replays its own newer steps on top, as it
already does for corrections. A bump is therefore seen about 150 ms late.
Guessing bumps in the browser would look quicker but be wrong often, since
the other shape is drawn in the past. Try the simple way first, on two
phones.

**A shaft that stands still.** Plain ledges and spikes only. The shaft comes
from a seed, so the room sends one number.

**The lava keeps its own pace.** Its height depends only on how long the
round has run, and it speeds up. It follows nobody, so a leader can't drag
it onto the other and nobody has to stay on one screen. It is slow enough
to refuel a few times and fast enough to punish being stunned often. The
room decides who is caught; browsers draw it from the round's start time,
a little off at worst.

**What a bounce does.** Side: apart, the faster one passing on more. Head:
the upper one up, the lower one down. Then neither can be bounced for 0.5 s,
so nobody is trapped. A stunned player slides when bumped.

**Spikes.** Short stretches of wall, never right beside an opening, and
drawn unlike anything else. A tumble lasts about 0.8 s: thrown off the wall,
spinning, no steering, no rocket. Falling goes on, so it often ends in a
stun. A stun lasts 1.5 s. For a second after either, neither can happen
again: one mistake must not become a chain. That protection is visible.

**Both reach the line.** The room decides the winner by who arrives first
there; on the same step, the lower one.

**First playable first.** Stage 1 is the race with bounces and spikes and
little else, on an address that is not on the games list. Two people
play it on two phones before anything is added.

## Risks

- **Bounces may feel late.** The reason for stage 1. If so: guess only your
  own part of a bump, or make bumps softer.
- **One gets ahead and they never meet.** The same openings, shared fuel and
  refuelling stops pull them together. If that isn't enough, a small speed
  boost for whoever is behind.
- **Tumbling may annoy more than amuse.** Its length is one number.
