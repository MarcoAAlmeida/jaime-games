## Decisions

**Turning the phone is part of the game** (Marco, 2026-12-16): dives are
portrait and fast, mines are landscape. A phone with rotation locked can't
play, and nothing is built for that.

**One thumb shoots and flies.** Pressing shoots at once, holding flies, a
swipe down leaves dynamite. On the ground the pack needs 5 steps to lift
you, so a tap only shoots.

**You can't get stuck.** Touching a lamp fills the dynamite up, and 12
shots bring down a weak wall.

**Drawn by hand, for now** (2026-12-16): "see it now, reach it later" needs
a plan, which a shuffle of rooms doesn't have. The rooms are text, 20 by 10
tiles. The tests check that the keys are needed in order and that a robot
finds its own way through at each gravity: a generator can use both later.

**The pack catches a fall harder than it climbs.** Without that, stopping a
fall at heavy gravity took three screens.

## Risks

- Keeping a height means pressing again and again, which also shoots. If
  that annoys, shoot only on a short tap.
