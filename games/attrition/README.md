# Attrition

Turn-based artillery on a desert front you can scar. The concept and the
plan are in [concepts/attrition/README.md](../../concepts/attrition/README.md).

## Now: slice 4, two players (on slices 2 to 3c: the battery, playable, voices and smoke, the front, sound, advisors)

A seeded desert seen from above, full screen, with slice 0's gestures (pan,
pinch, twist to turn, two-finger tilt, the compass, and a button beside it
that centres the map) and the tactical screen over it.

- **Splash.** While the map is made, the title, then TUTORIAL, SANDBOX (the
  enemy battery holds its fire) and MATCH: against the built-in AI, easy,
  normal or hard, or against a person (see "Two players" below).
- **Tutorial: the map and your staff.** Eight steps, each waiting until you
  have done it: drag, pinch (or the wheel), twist (or right-drag sideways),
  two-finger tilt (or right-drag up and down), the compass, the centre button,
  an advisor's chip (opens their dossier), MAP (closes it). SKIP or the last
  step's SANDBOX goes on to the game; Help's REPLAY THE TUTORIAL runs it again
  mid-match, paused, and comes back. The full tutorial waits until the round
  settles.

- **Setup.** Before round 1 you lay out your sector (the west third): your
  battery, and a barracks and a fuel depot in each segment (the map's thirds,
  north, centre and south). The seed gives a first layout; pick a piece and
  tap where it goes, then START. The enemy's layout, in the east third, comes
  from the seed too and stays hidden.
- **Advisors.** Your staff is the interface: a column of five chips at the
  left, FIRE (fire control), INTEL (intelligence), FRONT (the barracks
  sergeant), SUPPLY (the quartermaster) and HELP (the drill instructor). Each
  shows its officer's portrait, whose face follows how things stand, and a
  count of the events routed to them since you last looked (one table,
  `ROUTE` in `src/advisors.js`: red for bad news, orange otherwise). A chip
  opens its dossier over the map, right of the chips and under the band,
  never scrolling on a phone held sideways; the same chip again, or MAP,
  closes it, and SHOW ON MAP flies the camera to its subject. The clock keeps
  running while you read. Their remarks queue beside the chips and go by
  themselves; none blocks the game.
- **Orders** stand until you change them, round after round. Fire control's
  dossier: FIRE ON PRIMARY (the top of Intelligence's list), MANUAL (a spot
  you long-press on the map) or HOLD; the target and its note; SHOOT, or
  SHOOT & MOVE toward a spot you tap; the bracket and the shots walking in;
  the battery's XP, position, wind read and shells; and OVERRIDE, which
  sets azimuth, elevation and charge yourself (− and + step by 0.01, −− and
  ++ by 0.1, or type the value). Intelligence's dossier holds the target
  list, ranked battery, barracks, depot, emplacement and then by distance:
  new sightings go in by rank, ▲▼ reorder it and your order is kept, a
  destroyed target drops to the bottom, struck through. A tap on a target on
  the map makes it the primary. The battery moves 250 m a round, only inside
  a segment whose fuel depot stands; it is hit where it started the round and
  stands at its new place when the round ends.
- **The crew** works out elevation and charge and walks its shells in, long
  and short in turn. Its XP (from shots and hits) reads the wind more often
  and closes the bracket faster; a battery that stayed put last round gets a
  better solution, and always hits a fixed spot by its level's shot N;
  moving starts the bracket again; any shot has a slim lucky chance. The
  panel shows the crew's level, whether it moved, and how far the bracket has
  closed.
- **Fog.** A shell clears the fog 200 m either side of its path and 600 m
  all round where it lands (the mint strip and circle); the enemy structures
  under them are detected, drawn in red and given a panel. The shell camera
  sees through the fog: whatever of the enemy's layout it flies over shows.
- **The round** resolves every shell in one simulation, with a large shell
  camera while yours flies and a smaller INCOMING one in its corner on the
  enemy's (or the large one, if you held fire). No confirmations: the order
  goes in when the 30 s run out, or on NEXT PHASE (the red ▸▸| beside PAUSE),
  which skips any wait; the report phase counts 5 s and goes on by itself.
  The round's report is in Intelligence's dossier, a tab per round (OUR SHOT,
  INCOMING, FOUND, the front), built from the event log; the cast says the
  gist beside the chips. PAUSE (❚❚) stops the clock, always granted against
  the AI; auto-pause on a loss or a pushed segment is a Help setting, on by
  default. The top band reads QASR v AI · HARD, the round, the phase and its
  countdown (ORDERS 0:17, RESOLVE, REPORT 0:05), and the wind.
- **Help.** Volumes for effects, voices and ambience, sound on or off (all
  remembered), auto-pause, replay the tutorial, restart the match, and
  SURRENDER (tap twice), which ends the match as lost.
- **The front.** Across the middle of no man's land each segment has a strip
  of hexes, 250 m across, four deep on each side of the line. A side's
  barracks, together, keep its front: each sends 2 replacements a round and
  lets it hold 4 emplacements where the fight is, and replacements go where
  it is most outnumbered. Emplacements fire at the nearest enemy one within
  3.5 km (neighbouring segments too); two hits knock one out, and so does a
  shell of yours. Each segment has a line that leans toward whoever is
  outnumbered there: equal barracks hold, and a side with one fewer is
  pushed back until, about 8 rounds later, its segments collapse, one after
  another. Destroying one of their barracks in time evens it out and saves
  what is left; a lost segment stays lost, its emplacements overrun, and the
  enemy pushes onto that half and fires into the flanks. The front is always
  visible to both sides; each segment's balance is on the line ("4 v 4 ·
  HOLDING", "YOURS COLLAPSING 60%"), tracers fly across it all the time, and
  the report warns while you're outnumbered. Every number is in `FRONT`.
- **The AI** commands the enemy battery in a match, in a Web Worker, from its
  side's view alone and with the same crew. It shoots at what it has
  detected (battery first) and otherwise hunts; normal and hard hunt where
  the layout puts things and move when a shell lands near them, easy
  searches at random and stays put. Its crew starts green, seasoned or elite.
- **The end.** You lose when your battery is destroyed or all three of your
  segments have collapsed, and win when that happens to the enemy; both in
  one round is a draw.
- **Two nations.** On the splash you pick the Emirate of Qasr (teal and gold,
  a gold tower) or the Republic of the Dunes (olive, rust red and off-white, a
  spade over a dune), remembered between visits; the AI plays the other. Your
  pieces and your half of the front take your colour, the enemy's theirs, and
  your emblem is in the top band. The splash says that all of it is invented.
- **Your cast talks.** Lines come from one plain-text file per nation,
  `script/qasr.txt` and `script/dunes.txt` (the format is at the top of each),
  each with its speaker's portrait; while a line types out, the mouth flaps
  between neutral and talking. Fire control speaks beside the map while you
  aim (the round, a target picked, the order going in); the intelligence
  officer sums up each round, with the quartermaster and the barracks
  sergeant when a depot or barracks is lost or the front is pushed back; all
  of them as remarks beside the chips, queued, never blocking; the drill instructor runs the
  tutorial and, at its end, explains the front's stalemate. Tap one of your
  own pieces and whoever runs it explains it (the barracks sergeant: the count
  rule). The enemy has no cast yet.
- **Portraits** are `portraits/desert/<qasr|dunes>/<role>/<expression>.webp`
  in the game's media (`import.meta.env.MEDIA`), as boterie delivers them;
  until `game.json` has `"media"`, and for any file that doesn't load, a
  placeholder by the same names stands in.
- **Sound.** Silent until the first touch (the one that also goes full screen),
  then Web Audio; mute and the volumes for effects, voices and ambience in
  Help, remembered; every volume in `VOLUME` (`src/sound.js`). The shells: a launch, a
  whistle as one comes down, and its burst after its flash, at the speed of
  sound scaled to the fast playback, quieter and duller the further it is from
  where you look. The front, all the time: a far-off battle, a rumble made in
  code, crackle along each segment's line, denser as it is pushed back and
  quiet where it has collapsed; the desert wind following the round's wind;
  fire at burning depots (`src/ambience.js`). The cast speaks in a gibberish
  voice per character, made in code, over a radio squelch (`src/voice.js`).
  Buttons click, an order confirms, the fire button's last 5 seconds tick.
  Recordings are CC0, listed with their sources in `sounds.json` and
  `docs/03-knowledge/assets.md`, cut by `scripts/cut-sounds.mjs`; one-shots in
  `public/sounds/`, the long loops in the media bucket. On an iPhone the sound
  follows the silent switch.
- **Smoke and fire.** A fresh crater smokes in a column that thins out over 3
  rounds; a destroyed fuel depot (yours, or theirs once detected) burns, with
  flames, a black column and the odd flare-up; the wind leans them. At most 6
  columns on a phone and 14 on a desktop (fires first, then the newest
  craters), and fewer puffs far from the camera (`SMOKE` in `src/smoke.js`).

**Two players.** MATCH → AGAINST A PERSON picks the orders' clock (30, 45
or 60 s) and INVITE opens a room (`?room=<id>`, the rooms Worker's
`AttritionRoom`, `rooms/src/attrition.ts`) on the map you are looking at,
with your nation; a panel gives its link, a QR code, COPY and the phone's
SHARE. Whoever opens the link takes the other seat, sector (the east third)
and nation; a third person gets nothing (`null`), even after the end, and
the splash says the match is full. The room keeps the rules, the clocks and
every hidden thing; the page (`src/net.js`, and the `net` path in
`src/screen.js`) sends your layout and order as they change and "ready",
and plays back what the room sends, with the same screen, dossiers, sound
and cast.

- Setup is hidden and at once, 90 s; START is "ready", and the round starts
  when both are ready or the clock runs out (a missing layout is the seed's).
  The same goes for the orders and the report: NEXT PHASE is "ready", and the
  band shows ENEMY READY under it. A side that sends no order repeats its last.
- The round's report starts when both pages have played the shells back, or
  after 25 s, then runs its own 5 s.
- PAUSE asks the other player, who may agree or not; again before they
  answer withdraws it. A pause stops both clocks for at least 15 s, then
  either side may RESUME, and the other is told. There is no limit on pauses.
- A page that loses the room says so with the time left; the other side
  sees the same countdown. Back within 60 s, the match goes on where it is;
  later, that side loses ("you left the match"). Closing the page is the same.
- Every message carries `RULES_VERSION`; a page on other rules reloads once,
  and a match whose rules change under it ends with a note.
- When the match ends the room writes it to the R2 bucket
  `jaime-games-matches`, at `matches/<yyyy>/<mm>/<id>.json.gz` (rules version,
  settings, nations, input and event logs, outcome), and a row to the D1
  database `jaime-games-matches` (table in `rooms/migrations/0001_matches.sql`),
  after the players are told, retrying once on failure.

How a match differs from solo, kept small: the room, not the page, resolves
and keeps the clocks; your side may be the east one; auto-pause and Help's
tutorial don't stop the room's clocks; SURRENDER asks the room; SAME MAP and
NEW MAP go back to the splash. Solo, the tutorial and the sandbox run in the
page as before (the AI moves into the room in slice 5).

Locally: `npm run dev:rooms` (the rooms Worker on 8787, with local R2 and
D1; once, `npx wrangler d1 migrations apply jaime-games-matches --local -c
rooms/wrangler.jsonc`) beside the game's Vite server; the page talks to
`<host>:8787` in dev. `test/attrition-room.test.ts` plays whole matches
through the room's rules headless.

**The rules the room runs.** `src/rules.js` is the one entry to the rules
(controller, simulation, crew, front, ballistics, terrain, layout) that the
page and the match room (`rooms/src/attrition.ts`) both use; the rooms Worker
bundles these files where they are, with no copy. `RULES_VERSION` is in it.
`scripts/check.mjs` fails if anything it reaches imports Babylon or touches
the DOM. Measured in workerd (wrangler dev, 2026-12-24): making the 10 km
terrain takes 0.8–0.9 s, done once when a room wakes; the busiest resolve of
a hard-against-hard match took 19 ms, most take 4–6 ms. The Workers limit is
30 s of CPU per request, so a round is far from it.

On a phone held sideways, the first touch goes full screen; installed to the
home screen (the manifest), it starts full screen. iPhone Safari can't, so it
gets a one-time hint to add it to the home screen. On a desktop, F toggles it.

- `?seed=` digits or any text; the same seed always gives the same map (kept in the address).
- `?size=` the square map's width in metres, in whole tiles of 32 cells (default 10240, 10 km, 40 tiles; capped by the GPU's largest texture, 64 km on most).
- `?cell=` metres between height samples (default 8).
- `?reveal` shows the enemy's layout on the map (grey tags with a ?), to try things out without the hunt.
- `?xp=` your crew's starting experience (0 green, 6 trained, 15 seasoned, 28 veteran, 45 elite), to try the levels.
- `?play=sandbox` or `?play=match` straight into the game, past the splash, this once (the address then drops it); `?ai=easy|normal|hard` the AI in a match. What you pick on the splash is kept for the tab, not in the address: a reload shows the splash again, SAME MAP and NEW MAP play the same way past it. The top band says which you're in (QASR · SANDBOX, or QASR v AI · NORMAL).
- `?debug` slice 0's readout (seed, frame rate, tiles, triangles, timings), and a tap drops a crater.

| File | What |
| --- | --- |
| `src/terrain.js` | the heightmap from the seed (hills, ridges, dunes, one dry riverbed) and craters; no Babylon, so it runs in the worker and can run on the server |
| `src/worker.js` | makes the map off the main thread and hands the arrays over |
| `src/ground.js` | the terrain on screen: heights and marks as GPU textures; one 32×32 grid reused as tiles, fine near the camera and coarser far away (a quadtree), stitched where sizes meet; flat shading and colours in the shader; a crater uploads only its patch |
| `src/camera.js` | the camera from above, tilt following zoom within limits; pan, pinch, twist to turn, two-finger or right-drag tilt and turn, wheel, tap, long press; `flyTo` |
| `src/overlay.js` | on top of the map: a compass that turns with it (tap: north up), a ring under each finger, a label naming the gesture |
| `src/sim.js` | the flight simulation: bodies with flight models, one fixed-step integrator (1/50 s) over the heightmap, events (impact, lost). No Babylon, no DOM |
| `src/ballistics.js` | shells on the simulation, the wind for each round, a first solution, a solution walked in on the real ground, how far a shot missed |
| `src/layout.js` | what a side lays out: the pieces, the segments, where a piece may stand, a layout from the seed |
| `src/crew.js` | crew gunnery: the bracketing model, XP levels, the stationary bonus, the sure shot, luck; every number in `CREW` |
| `src/controller.js` | the controller contract (version 4): each side's view, its standing order (fire on the primary, a manual target or hold; the ranked target list), a round resolved from the orders alone (gunnery, one simulation, damage, fog, the front, movement, the outcome); the event log with who may see each event, the input log, the dice; surrender |
| `src/front.js` | the front's rules: the hex strip, emplacements placed, firing and knocked out, segments holding, collapsing and collapsed; every number in `FRONT`. No Babylon, no DOM |
| `src/ai.js` | the built-in AI: an order from its side's view, at a difficulty (`DIFFICULTY`). No Babylon, no DOM |
| `src/aiworker.js` | the AI's seat in the browser, a Web Worker |
| `src/frontview.js` | the front on screen: the strip, emplacements, each segment's balance, tracers |
| `src/screen.js`, `src/screen.css` | the tactical screen: the top band, PAUSE and NEXT PHASE, setup, the advisor chips and their dossiers, the standing order, the shell camera, the end, labels pinned to the ground, long press and taps, and the round flowing on |
| `src/advisors.js` | the five advisors, `ROUTE` (which advisor each event goes to, and whether it is bad news) and the unread counts; no Babylon, no DOM |
| `src/dossiers.js` | each advisor's dossier as HTML from the side's view and events: fire control, intelligence (the list and the report by round), the front, logistics, help; no Babylon |
| `src/choice.js` | what was picked on the splash, kept for the tab |
| `src/nation.js`, `src/emblems/` | the two nations: names, colours, the emblems (SVG, drawn by hand); your pick, remembered |
| `script/qasr.txt`, `script/dunes.txt` | every line the cast says, one file per nation, plain text to edit without touching code |
| `src/script.js` | reads a script file, and lists the events and the values each fills in; no Babylon, no DOM |
| `src/dialog.js` | the cast talking: a blocking panel (the tutorial only), remarks beside the chips (queued, never blocking), the typing and the mouth flap |
| `src/portraits.js` | where a portrait is: the media file, or a placeholder drawn for the nation, role and expression |
| `src/sound.js` | the sound engine: unlocking, mute, the volumes, loading, one-shots, loops, how far away a sound is heard |
| `src/ambience.js` | the front, the wind and burning depots, heard all the time |
| `src/voice.js` | the cast's gibberish voices and the radio squelch, made in code |
| `sounds.json`, `scripts/cut-sounds.mjs` | every recorded sound with its source, and the script that cuts them to short mono WAVs |
| `src/smoke.js` | smoke from craters and fire from depots, particle systems, capped on phones |
| `src/tutorial.js` | the first tutorial: eight steps that teach the map and the chips, each waiting until you have done it |
| `src/fullscreen.js` | full screen with no button |
| `src/main.js` | the page: engine, the splash, the debug readout, the URL parameters |
| `public/manifest.webmanifest` | installed to the home screen: full screen, landscape |
| `scripts/check.mjs` | runs with `npm run check`: same seed, same map; a crater digs and scorches; a shell lands where the textbook says, stops at a ridge, drifts with the wind, plays back within 6 s; bodies fly the same together or alone; a headless match ends the same from the same seed and orders, and a view holds nothing hidden; movement needs a depot; a moving battery is hit where it started; a path detects only what it flew over; the front holds with equal barracks and is overwhelmed with fewer, and losing it all loses; both nations' scripts have every event, a name for every role, and only the values each event gives; an AI-against-AI match ends, the same way from the same seed; a stationary crew hits within N at every level; win, lose, draw, surrender; every event kind has a route, every dossier renders every round of an AI match and opening them leaves nothing unread |
| `scripts/tune.mjs` | `npm run tune -w games/attrition [-- trials seed]`: many crews walk shells in at each XP level, stationary and moving; prints the shots they needed |

`npm run dev -w games/attrition` serves it on port 5176, also to phones on
the local network.
