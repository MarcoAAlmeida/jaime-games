## Context

Dots Chase already turns fingers into three buttons held per step
(`useDotsControls`). The new controls produce the same three, so movement,
the room and the online part need no change.

## Decisions

**Turning counts from the furthest point.** 10 px from where the thumb
landed starts a run. After that, the furthest point reached is
remembered, and 16 px back from it turns round. So turning always takes
the same short swipe, however far the thumb has drifted.

**Jump on the way up, not on the lift.** The jump starts as soon as the
thumb has risen 18 px within 150 ms. Waiting for the end of the swipe
would add about a tenth of a second. Moving down and up again jumps again,
without lifting. A slow drift upward does nothing.

**A flick is a proper jump.** A quick swipe ends with the thumb in the air,
so "lift early for a low jump" would make most jumps low. A jump is held
for at least 167 ms: a flick clears a shelf (about 97 px), and keeping the
thumb down goes to the full 129 px.

**Distances are real ones.** They are in CSS pixels, which are about the
same size on every phone, not in parts of the map. All numbers sit in one
place and are starting points, to be tuned on Marco's phone.

**Two ways of running, side by side.** Hold allows stopping, waiting and
fake turns, which suit a chase; keep going rests the thumb. Which is
better can only be felt, so the practice page has a switch. The loser is
removed afterwards.

**Each half keeps its finger.** A thumb that slides past the middle keeps
its job until it lifts. A second finger in the same half is ignored.

**Free for later:** swipe down on the right (drop through a shelf) and a
tap on the right (a character's own move). Not built now.

## Risks / Trade-offs

- **The phone's own gestures.** iPhone Safari goes back on a swipe from
  the left edge, and phones go home on a swipe up from the bottom edge. A
  web page can't fully prevent either. Thumbs usually land further in; the
  practice page is where we find out.
- **A swipe is a little slower than a button**, by the time the thumb
  takes to travel 18 px. The page shows that time.
- **Invisible controls must be learned** → a short hint at the start, gone
  after the first run and jump.
