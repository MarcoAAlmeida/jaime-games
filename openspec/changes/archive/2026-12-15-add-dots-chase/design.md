## Context

The other rooms wait for a message, change the game, save it and send it
to everyone. Here both players move all the time, in 60 steps a second.
pet-chase's `sim.js` (boterie) has tested running, jumping and landing
rules that don't depend on a browser. It also has the net, stamina and an
exit, which go.

## Goals / Non-Goals

**Goals:** your own shape reacts at once; the other one moves smoothly;
nobody can cheat on position or on a touch; learn early if it feels bad.
**Non-Goals:** a general real-time engine.

## Decisions

**Server in charge, browser guesses ahead.**
- The rules are pure and shared: `step(state, inputs)`, fixed 60 Hz.
- The browser sends only which buttons were down in each step, three steps
  at a time, 20 times a second. It never sends positions.
- The server applies them as they arrive and passes the result on at once.
  It has no movement clock: waiting for one would add delay.
- Each player earns 60 steps per second, with at most one second saved up.
  Anything beyond that is dropped, so sending more doesn't make anyone
  faster, while a short hiccup on mobile data costs nothing.
- Your own shape moves at once in your browser. When the server's answer
  arrives, the browser goes back to it and replays the inputs since then.
  Small differences are smoothed, not jumped.
- The other shape is drawn slightly in the past (about 100 ms), between
  two known positions.

**The server decides a touch.** The circle's player may see themselves
just clear and still be caught. That can't be removed, only kept small.
Nothing shows a catch before the server says so.

**Photo finish** (Marco's idea). The room remembers about the last 1.5
seconds of both shapes, in the order it judged them, and sends them once
with the catch. Each screen plays them at about a third of the speed, with
the view on the touch, and stops on the still. It shows what the server
saw, which may differ a little from what the player saw. Pausing at every
possible touch, until the server answers, was rejected: near misses would
keep interrupting the chase.

**A map that wraps.** 3840 x 480, seen through a 960 x 480 window that
follows your own shape. With walls at the ends, the runner would be
trapped there. Wrapping affects distance, drawing and the touch, so one
shared function handles it, and no block stands on the seam.

**Everyone sees the same amount.** The window is always 2:1 with black
bars if needed, so a wide screen is no advantage. 660 x 330 is exactly 2:1.

**The mini-map shows both players, always.** With four screens of map,
the circle would otherwise be hard to find, and the runner couldn't see
the square coming. It also has marks for the part on screen.

**Balance.** The square is bigger and a little faster (260 against 235);
the circle turns quicker, fits through low gaps and starts 700 px ahead.
Chosen with two simple computer players: at 255 the square seldom caught
a good runner, at 280 nearly always. Real people decide the final numbers.

**Phone controls.** Left and right under the left thumb, jump under the
right, drawn over the ground strip at the bottom, where nothing happens.
Each finger is tracked by itself (`docs/pixijs-lessons.md`). Keyboard:
arrows or A/D, and Space or Up.

**Plain canvas, no PixiJS.** Some rectangles and a circle don't need it.
Drawing only reads the state, so PixiJS can replace it if art ever comes.

**Losing a player pauses the round.** It continues with a countdown when
they return. The running game stays in memory; only the score, round and
roles are saved. If the server restarts mid-round, that round starts over.

**Cost.** A room in play can't sleep. A minute is 7.7 GB-s of time and, at
20 messages a second from each player, 120 billed requests (20 messages
count as one). On Cloudflare's free plan requests run out first: 100,000 a
day is about 14 hours of play, shared with the other games. On the paid
plan, 1 million a month is about 139 hours, then $0.15 per million (docs
read 2026-12-15). Nothing is sent unless both players are present.

**Name.** Marco's, 2026-12-15. `pet-chase` is already on the games list.
No "Atari" anywhere: it's a trademark.

## Risks / Trade-offs

- **Delay on mobile data may spoil it** → step 1 shows delay and
  corrections on screen. If it's bad: slower shapes, a wider reach for
  the touch, or a turn-based game instead.
- **Where the room runs matters.** Cloudflare puts it near the first
  player, best effort, and it doesn't move. Step 1 measures the real delay.
- **Chasing may be dull with so few rules** → short rounds and map
  shortcuts first; add rules only if playing shows the need.
- **Changing `MatchRoom` could break two live games** → their browser
  checks must still pass.
