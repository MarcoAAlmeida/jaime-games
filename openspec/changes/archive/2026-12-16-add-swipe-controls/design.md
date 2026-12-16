## Context

Dots Chase turns fingers into three buttons held per step. The new
controls give left and right the same way, plus two signals that last one
step: *hop*, and *make it high*. That is all a room would need to receive,
so the next game can work online like Dots Chase.

## Decisions

**Turning counts from the furthest point.** 10 px from where the thumb
landed starts a run. After that, the furthest point reached is
remembered, and 16 px back from it turns round. So turning always takes
the same short swipe, however far the thumb has drifted.

**The hop starts when the thumb lands.** Waiting to learn whether it is a
tap or a swipe would be felt as delay. If the thumb then rises 18 px
within 150 ms, the same jump becomes a high one, always to the same height
(about 180 px; a hop is about 73; raised on 2026-12-16 at Marco's request). So resting the right thumb on the
screen costs one hop. Moving down and up again is a new, high jump.

**Three jumps at most.** Ground, air, wall: the air and wall jumps come
back on landing. The wall jump also works before the air jump. It goes up
and away, and steering can't cancel the push for 0.15 s. Pushing against a
wall slows the fall, which leaves time to tap. A jump asked for up to 0.1 s
too early or too late still counts.

**A rocket for the big jumps.** High and mid-air jumps light a flame under
the shape and leave sparks; a hop doesn't, so you see which one you got.
The view rises with the shape once it is high. With reduced motion there
are no sparks.

**Distances are real ones.** They are in CSS pixels, which are about the
same size on every phone, not in parts of the map. All numbers sit in one
place and are starting points, to be tuned on Marco's phone.

**Each half keeps its finger.** A thumb that slides past the middle keeps
its job until it lifts. A second finger in the same half is ignored.

**Free for later:** swipe down on the right (drop through a shelf).
Not built now.

## Risks / Trade-offs

- **The phone's own gestures.** iPhone Safari goes back on a swipe from
  the left edge, and phones go home on a swipe up from the bottom edge. A
  web page can't fully prevent either. Thumbs usually land further in; the
  practice page is where we find out.
- **Three jumps make walls matter**, so the next map must be built for them.
- **Invisible controls must be learned** → a short hint at the start, gone
  after the first run and jump.
