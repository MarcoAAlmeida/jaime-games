## Decisions

**Turning the phone is part of the game** (Marco, 2026-12-16): dives are
portrait and fast, mines are landscape. A phone with rotation locked can't
play, and nothing is built for that.

**One thumb shoots and flies.** Pressing shoots at once, holding flies, a
swipe down leaves dynamite. On the ground the pack needs 5 steps to lift
you, so a tap only shoots.

**You can't get stuck.** Every lamp fills the dynamite up, and 12 shots
bring down a weak wall.

**The mine is text**, 10 rows of `#%~bs@D`, so that new ones are quick to
draw. A robot in the tests finishes it at each gravity.

## Risks

- Keeping a height means pressing again and again, which also shoots. If
  that annoys, shoot only on a short tap.
