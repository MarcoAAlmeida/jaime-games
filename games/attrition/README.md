# Attrition

Turn-based artillery on a desert front, a miniature on a table. The concept and the
plan are in [concepts/attrition/README.md](../../concepts/attrition/README.md).

## Now: slice 7, following the battle (on slice 6, the look, and slices 2 to 5: the battery, playable, voices and smoke, the front, sound, advisors, two players, drones and real ranges)

A seeded desert seen from above, full screen, with slice 0's gestures (pan,
pinch, twist to turn, two-finger tilt, the compass, and a button beside it
that centres the map) and the tactical screen over it.

- **The miniature world (slice 6).** The board is the rules' hex board: one
  terraced tile per hex (pointy-top, 256 m across), flat-shaded, a colour
  each, no textures and no grid lines, on a dark plinth on a table. Sand
  steps in 8 m terraces, rock stands in cliffs at 44 and 76 m, the dry
  riverbed is a step down, and the front's band is flat. The rules' ground
  is the same terraces (rules 5), so a shell lands on what you see. Sun and
  sky, soft shadows fitted to what the camera sees, ambient occlusion, depth
  of field as tilt-shift (sharp at the camera's target, softer zoomed out,
  none close in), glow on fire and muzzle flashes, a graded picture. A day
  passes every 20 rounds from the morning; at night it is tinted, never
  dark, and burning depots light the ground around them. The time is only
  looks: the rules never see it.
- **Following the battle (slice 7).** No rule changed.
  - *Starting view.* Setup and match open behind your own sector, looking
    across the front with the whole board in frame, mirrored for the east
    seat (`START` in `src/view.js`). The centre button shows the whole map
    from above.
  - *Camera readout.* One line under the buttons, always on: `AZ 90° · TILT
    50° · R 9.0 KM · ⌖ −1.92, 0.00` (heading, degrees from straight down,
    distance, the point looked at in km from the map's middle, east and
    north). `?view=90,50,9.0,-1.92,0.00` opens on that view, so a screenshot
    is enough to get its view back.
  - *Drones.* A disc in the side's colour with an arrow for its heading, the
    1.2 km sensor circle moving with it, and its loop, faint, and bright
    700 m each way of where it is. The enemy's the same, only while your view
    has it.
  - *The unit panel*, always on in the bottom right corner: your drone, or the
    unit you pick (a tap on any piece you can see, or SHOW ON MAP). A bar with
    its name, REPEAT, ⌖ (flies the map to it and marks it), ▼ (folds the
    details; a phone starts folded) and ✕; its camera (your drone's own,
    looking down and ahead, or one that follows the unit from behind); then
    state, position in the readout's numbers, orders, supply and last hit,
    with buttons for the battery's and the drone's orders and MAKE PRIMARY on
    a target. ✕, Esc or a tap on open ground goes from a picked unit back to
    the drone; ✕ on the drone switches the panel off, and CAM in SUPPLY's
    drone row brings it back.
  - *REPEAT* (on unless you switch it off): between playbacks the drone's last
    flight plays over and over, 10 s long, tagged REPLAY and its round; LIVE
    while it flies, LOST, in white noise, from
    where it was shot down (each repeat of that flight ends in it too). Off, the camera hangs where
    the drone is.
  - *The shell camera* shows beside it while shells fly, small; a tap makes it
    big, another small; Help has BIG, SMALL and OFF. INCOMING is its corner
    only when big. All of these are remembered.
  - *What a camera may see.* An enemy piece has a model only once your view
    holds it (`src/sight.js`), so neither camera, nor the map, can show one
    you haven't found.
  - *SUPPLY's assets.* Every piece with its state, segment, distance to the
    front, rounds since it was hit and SHOW ON MAP, which flies there and picks it. Intelligence's targets have it too.
    DISMISS only closes the dossier.
  - *Reaches* (`src/reaches.js`), a dashed edge over a faint fill: always the
    gun's and the drone's sensor; a depot's 3 km, a barracks' 1 km (certain
    within 100 m) and an emplacement's 3.5 km while in focus; REACHES ALL in
    SUPPLY shows all of yours and the known enemy's.
- **Keyboard** (`src/keys.js`; Help lists them under KEYS where there is a
  mouse). Arrows or WASD move, Q and E turn, Page Up and Page Down tilt, + and
  − zoom; Space pauses, Enter is NEXT PHASE (START in setup), 1 to 5 open an
  advisor, Esc dismisses the dossier or the unit's panel, F is full screen (where Esc has to be
  held to leave it, in browsers that allow that).
- **The front.** Each side's trench line, square-wave fire bays with a dark
  cut and sandbag parapets, communication trenches back to dugouts, wire in
  front, shell holes in no man's land and the ground drained to browns and
  greys. Each segment's lines lean toward whoever is being pushed back, up
  to 700 m at the breaking point, and move as the front does. Emplacements
  are sandbagged forts where the rules put them, wrecked when knocked out;
  a collapsed segment's trench is broken and its wire gone.
- **Each side.** Decoration from the match's seed (both players see the same
  world), by who holds the side: Qasr has paved roads, an oil field and
  green irrigation circles, a white town with palms; the Dunes have dirt
  tracks, tent camps, more scrub and a mud-brick village. It is sparse, and
  never covers a building: it clears from your pieces and from the enemy's
  once found.
- **Pieces.** Placeholder models built in code (`src/models.js`), in the
  nation's colours, drawn 4 times their real size so they fill the rules'
  footprints; wrecked when destroyed, and a destroyed depot burns. Past 9 km
  of camera distance the models hide and the pins carry them.
- **Craters** are marks: a scorched disc, a darker centre and a few clods. The last shot's label says HIT or MISS; a crater's
  smoke is thin, so a thick column means something burns.
  The ground never changes.
- **Fog.** Enemy ground no drone has covered is darker and tinted toward the
  enemy's colour on the tiles themselves; Help switches between three looks
  (tint, half dark, both; both unless you pick).
- **Quality.** Low, medium or high (shadow size, ambient occlusion,
  tilt-shift, glow, antialiasing, night lights, decoration density), chosen
  by measuring the first seconds, or set in Help.

- **Splash.** While the map is made, the title, then TUTORIAL, SANDBOX (the
  enemy battery holds its fire) and MATCH: against the built-in AI, easy,
  normal or hard, or against a person (see "Two players" below).
- **Tutorial: the map and your staff.** Eight steps, each waiting until you
  have done it: drag, pinch (or the wheel), twist (or right-drag sideways),
  two-finger tilt (or right-drag up and down), the compass, the centre button,
  an advisor's chip (opens their dossier), DISMISS (closes it). SKIP or the last
  step's SANDBOX goes on to the game; Help's REPLAY THE TUTORIAL runs it again
  mid-match, paused, and comes back. The full tutorial waits until the round
  settles.

- **Setup.** Before round 1 you lay out your sector (the west third): your
  battery, your drone base (anywhere in your sector), and a barracks and a
  fuel depot in each segment (the map's thirds, north, centre and south); a
  barracks stands within 2.4 km of the front line (the map's centre, 0.7 km
  into your sector), so it is always within
  reach of the enemy's gun and can't hide in the rear. The seed gives a first layout; pick a piece and
  tap where it goes, then START. The enemy's layout, in the east third, comes
  from the seed too and stays hidden.
- **Advisors.** Your staff is the interface: a column of five chips at the
  left, FIRE (fire control), INTEL (intelligence), FRONT (the barracks
  sergeant), SUPPLY (the quartermaster) and HELP (the drill instructor). Each
  shows its officer's portrait, whose face follows how things stand, and a
  count of the events routed to them since you last looked (one table,
  `ROUTE` in `src/advisors.js`: red for bad news, orange otherwise). A chip
  opens its dossier over the map, right of the chips and under the band,
  never scrolling on a phone held sideways; the same chip again, or DISMISS, closes it. The clock keeps
  running while you read. Their remarks queue beside the chips and go by
  themselves; none blocks the game.
- **Orders** stand until you change them, round after round. Fire control's
  dossier: FIRE ON PRIMARY (the first target on Intelligence's list that is
  in reach: one out of reach is skipped, and the report says so), MANUAL (a spot
  you long-press on the map) or HOLD; the target and its note, with a red
  warning when it is out of range, the battery out of supply or driving;
  SHOOT, or MOVE to a spot you tap; the bracket and the shots walking in;
  the battery's XP, position and ground, supply, wind read and shells; and OVERRIDE, which
  sets azimuth, elevation and charge yourself (− and + step by 0.01, −− and
  ++ by 0.1, or type the value). Intelligence's dossier holds the target
  list, ranked battery, barracks, depot, emplacement and then by distance:
  new sightings go in by rank, ▲▼ reorder it and your order is kept, a
  destroyed target drops to the bottom, struck through. A tap on a target on
  the map makes it the primary. Intelligence also gives the drone its orders
  (below).
- **The battery** (its unit card): a 245 m/s gun that reaches about 6 km on
  flat ground, one shot a round. MOVE drives it straight to the spot, inside
  your own sector, at 15 km/h on sand and 5 on rock (750 or 250 m a round),
  and it fires no shot in a round it drives; it stops when it gets there.
  It fires only within 3 km of a standing fuel depot of yours, and never at
  a target out of its reach (only a full override, all three values, fires
  anyway): on the primary it takes the next target in reach on the list,
  and with none, or a manual spot too far, the round's report says "No
  shot: out of range"; out of supply, "no fuel depot in reach". The map always shows the gun's reach and, when you are moving or out of supply, each standing
  depot's 3 km. A shell hits whatever stands under it when it
  lands, so a battery that drives off in time gets away.
- **The crew** works out elevation and charge and walks its shells in, long
  and short in turn. Its XP (from shots and hits) reads the wind more often
  and closes the bracket faster; a battery that stayed put last round gets a
  better solution, and always hits a fixed spot by its level's shot N;
  moving starts the bracket again; any shot has a slim lucky chance. The
  panel shows the crew's level, whether it moved, and how far the bracket has
  closed.
- **Drones and the fog.** Only drones uncover the enemy. Intelligence sends
  yours to one of their segments (NORTH, CENTRE, SOUTH: the enemy third of
  that band) or RECALLs it home; the next round it takes off, or turns, by
  the shortest straight route, and flies a square loop 680 m inside the
  segment's edges, over and over, so its sensor covers every corner and the
  middle (one lap about 4.1 rounds at 40 km/h); the loop is drawn on the map and the drone flies along it in the
  playback. FOLLOW sends it round your primary
  instead, and anew each round as the primary moves or changes: at 400 m, or
  1,150 m from a barracks, out of its reach (`follow` on the drone's card). A
  battery that drives off stays in its sensor; one gone from sight is
  searched for 900 m round its last sighting for 3 rounds, then the drone
  goes on to the new primary. It uses only what your side knows.
  Every hex its 1.2 km sensor covers is uncovered for good (the
  enemy sector's ground no drone has covered is shaded, in 256 m hexes), and
  every enemy building it covers is known for good, drawn in red, and goes on
  the target list. The enemy battery is seen only while a drone covers it at
  the round's end (red, ENEMY BATTERY, a target); otherwise its ghost stays
  where it was last seen, grey, with the round (BATTERY? R12): shell it with
  a manual target. Each enemy barracks rolls once a round at a drone within
  1 km, surer the nearer, and kills one overhead (within 100 m); a drone
  takes 3 hits, and a new one is ready a round after a loss, flying to the
  same segment. Shells destroy the drone base, and its drone with it; it comes
  back in another of your segments 1, 2, 3… rounds later each time. The
  enemy's drone shows when it is over your ground. The front is always in
  plain view, and your own things always known. The cameras see no more than that.
- **The round** resolves every shell in one simulation, with the shell camera on
  yours (on the enemy's, INCOMING, if you held fire) and the drone camera. No confirmations: the order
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
  SURRENDER (tap twice), which ends the match as lost; and UNIT CARDS, every
  number in the game. Each dossier ends with the cards of what it commands.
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
- **The AI** commands the enemy in a match, in a Web Worker, from its side's
  view alone and with the same crew, and does all a player can. Its drone
  goes over the segment it knows least of until it has found the barracks and
  depot there (or flown two laps), then the next, then tours them a lap each
  for your battery, and stays over your battery's last sighting; normal and
  hard send a drone that was shot at elsewhere, easy picks one segment and
  keeps it. It fires on the best target in reach (battery, barracks, depot,
  base, then emplacements), shells a fresh ghost, drives back into supply
  when out of it, drives toward a target it can't reach (staying in supply),
  and (normal and hard) drives off a few hundred metres when a shell lands
  near. Its crew starts green, seasoned or elite.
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
page as before, and play back the same shape the room sends: `playedFor` in
the rules, only what that side may see (its own shell, the enemy's over its
own sector, its drive, its drone, the enemy drone over its ground). A match
that started on slice 4's rules ends with the note, as slice 4 decided.

Locally: `npm run dev:rooms` (the rooms Worker on 8787, with local R2 and
D1; once, `npx wrangler d1 migrations apply jaime-games-matches --local -c
rooms/wrangler.jsonc`) beside the game's Vite server; the page talks to
`<host>:8787` in dev. `test/attrition-room.test.ts` plays whole matches
through the room's rules headless.

**The rules the room runs.** `src/rules.js` is the one entry to the rules
(controller, simulation, crew, front, ballistics, terrain, layout, the unit
cards and the hex board) that the
page and the match room (`rooms/src/attrition.ts`) both use; the rooms Worker
bundles these files where they are, with no copy. `RULES_VERSION` is in it
(6 since the drone's FOLLOW order); raise it with any change to a unit card or to the ground.
`scripts/check.mjs` fails if anything it reaches imports Babylon or touches
the DOM. Measured in workerd (wrangler dev, 2026-12-24): making the 10 km
terrain takes 0.8–0.9 s, done once when a room wakes; the busiest resolve of
a hard-against-hard match took 19 ms, most take 4–6 ms. The Workers limit is
30 s of CPU per request, so a round is far from it.

**A match lasts at most 60 rounds** (`ROUND.max`, 3 hours of game time; the
counter at the top reads R12/60): with both sides still in after round 60,
it ends in a STALEMATE.

**Slice 5's numbers** (`npm run tune`, 2026-12-26, rules 4, seed dunes, 12
matches a pairing): a drone flies 2 km a round and laps a segment's 8.21 km
loop in 4.11 rounds; a battery drives 750 m a round on sand and 250 m on
rock (this map is 30% rock); the gun reaches 6.12 km on flat ground. Hard
against hard lasts 23 rounds (median of the decided matches; p90 31), normal
against hard 23, easy against hard 14; about half end with a battery
destroyed and half by the front; 1 of 12 is a stalemate. Easy against easy:
median 11, 4 of 12 stalemates. A side
loses about 2 drones a match against hard play, one every 26 rounds aloft:
the loop keeps 680 m in from the edges, and a single pass only kills
overhead (3 hits, one roll a round).

**The two-finger tilt** (`TWO` in `src/view.js`). Nothing is decided until a
finger has moved 6 px. It is a tilt when both move the same way, each more up
or down than sideways (45°), the slower at least 0.35 of the faster; a finger
still alone after 26 px makes it a pinch. Then it is locked until a finger
lifts: a tilt never pans or zooms. 100 px of drag tilt 54°. Tested with touch
emulation in Chromium, not yet on a phone.

**The drone camera's cost** (2026-12-25, 844×390 at 2x, seed solo6, headless
Chromium on a laptop's Intel Iris Xe, 60 Hz, median ms a frame, off → on;
about 260×146 pixels, every other frame, no post effects). Not a phone.

| Level | Whole board | One sector |
| --- | --- | --- |
| low | 16.5 → 16.6 | 16.6 → 16.6 |
| medium | 16.7 → 17.5 | 16.4 → 16.6 |
| high | p95 18.6 → 34 | 19.2 → 21.3–23.2 |

Low and medium hold 60 fps with it on. On high the whole board drops frames
with it. High also stalls for about half a second now and then with the
camera off; slice 6 does the same on the same laptop (one 480 ms gap in 7 s,
against 450 now), and the time isn't spent in the page's code.

**The unit panel's cost**, always on since (same laptop, 1440×810, 380×214
pixels, every other frame, slowest 5% of frames in ms, off → on): medium,
whole board 18–19 → 28–30, one sector 19–20 → 21–22; high, 19–20 → 36–40 and
22 → 24–26. Its camera leaves the trenches out (most of the triangles) when
the front is out of its view or over 2.6 km off (`TRENCHES` in `src/pip.js`).

**Slice 6's numbers** (2026-12-25, 844×390, seed solo6, headless Chromium on
a laptop's Intel Iris Xe with the frame cap off: not a phone, so read them as
relative). Whole board in view / one sector / trenches close:

| Level | fps | draw calls | thin instances | props |
| --- | --- | --- | --- | --- |
| low | 417 / 298 / 315 | 41 / 46 / 35 | 25 k | 1327 |
| medium | 185 / 166 / 136 | 69 / 79 / 62 | 34 k | 1784 |
| high | 77 / 85 / 63 | 118 / 117 / 84 | 42 k | 2155 |

The tiles are one draw call for 1880 hexes; most of the instances are
trench sandbags and decoration. Auto picked high on that laptop (60 fps capped
through a whole match against the AI). Any device starts at medium (or what auto chose
there last time), measures 1.5 s, and steps once: up to high at 55 fps, down
to low under 32 (`src/quality.js`).

On a phone held sideways, the first touch goes full screen; installed to the
home screen (the manifest), it starts full screen. iPhone Safari can't, so it
gets a one-time hint to add it to the home screen. On a desktop, F toggles it.

- `?seed=` digits or any text; the same seed always gives the same map (kept in the address).
- `?size=` the square map's width in metres, in whole hexes of 256 m (default 10240, 10 km, 40 hexes; 2 to 16 km).
- `?cell=` metres between samples of the field the terraces come from (default 8).
- `?quality=low|medium|high` the picture's level this once, past the automatic choice (Help keeps a setting).
- `?hour=` the time of day, held there whatever the round (dusk 18, night 22), to look at it.
- `?view=az,tilt,km,x,z` opens on a view, in the camera readout's numbers.
- `?reveal` shows the enemy's layout on the map, never in the cameras (grey tags with a ?), to try things out without the hunt.
- `?xp=` your crew's starting experience (0 green, 6 trained, 15 seasoned, 28 veteran, 45 elite), to try the levels.
- `?play=sandbox` or `?play=match` straight into the game, past the splash, this once (the address then drops it); `?ai=easy|normal|hard` the AI in a match. What you pick on the splash is kept for the tab, not in the address: a reload shows the splash again, SAME MAP and NEW MAP play the same way past it. The top band says which you're in (QASR · SANDBOX, or QASR v AI · NORMAL).
- `?debug` the readout (seed, frame rate, quality level, tiles, props, pieces, draw calls, frame time, timings), and a tap drops a crater.

| File | What |
| --- | --- |
| `src/terrain.js` | the field from the seed (hills, ridges, dunes, one dry riverbed) and the terraces made of it: each hex's level and kind (sand, rock, riverbed, front), `heightAt` for the rules; no Babylon, so it runs in the worker and can run on the server |
| `src/worker.js` | makes the map off the main thread and hands the arrays over |
| `src/world.js` | everything drawn of the board in one place: tiles, light, models, decoration, the front, fog, and craters as marks |
| `src/tiles.js` | the hex tiles as thin instances of one prism, their colours (by kind, height, holder and the drained front), the plinth and the table |
| `src/look.js` | sun, sky, shadows fitted to the camera, ambient occlusion, tilt-shift, glow, grading, the cosmetic day (`DAY`), fire lights at night, muzzle flashes |
| `src/quality.js` | the levels (`LEVELS`), the setting, and choosing one by measuring the frame rate |
| `src/kit.js` | shapes and batches of thin instances (one draw call a shape), merged vertex-coloured meshes |
| `src/models.js` | the pieces' placeholder models (battery, barracks, depot, drone base, emplacement, drone), their wrecked, burning and ghost states, models close and pins far; `PIECE_SCALE`, `PROP_SCALE`, `MARKER_DISTANCE` |
| `src/decorplan.js`, `src/decor.js` | the decoration plan from the seed and the terrain (no Babylon; the checks read it), and drawing it, clear of every footprint |
| `src/trenches.js` | the front on screen: the trench lines leaning with the front, wire, no man's land, the forts, each segment's balance, tracers |
| `src/fog.js` | covered enemy ground on the tiles: the three looks (`FOG`) and the setting |
| `src/camera.js` | the camera from above, tilt following zoom within limits; pan, pinch, twist to turn, two-finger or right-drag tilt and turn, wheel, tap, long press; `flyTo` |
| `src/view.js` | the camera's arithmetic: the starting view (`START`), the readout and back, what two fingers mean (`TWO`). No Babylon, no DOM |
| `src/sight.js` | the one list of what the map and the cameras may draw from a side's view, and the drones' loops. No Babylon, no DOM |
| `src/pip.js` | the unit panel's and the shell's cameras as pictures-in-pictures, and their settings |
| `src/reaches.js`, `src/drape.js` | which reaches show, from the cards and the view (no Babylon); circles and lines laid over the ground |
| `src/keys.js` | the keyboard: held keys move the camera, the others press the button they stand for |
| `src/overlay.js` | on top of the map: the camera readout, a compass that turns with it (tap: north up), a ring under each finger, a label naming the gesture |
| `src/cards.js` | the unit cards: every number of the rules in real units (battery, drone, drone base, barracks, fuel depot, emplacement, shell, the round's 3 minutes, the board's tile); everything else reads them. No Babylon, no DOM |
| `src/hex.js` | the board: pointy-top hexes 256 m across over the map (40 across 10 km), point ↔ hex, neighbours, distance, the hexes within a radius, sand and rock from the terrain. No Babylon, no DOM |
| `src/sim.js` | the simulation: shells with flight models and movers (drones along a route, vehicles at the speed of the ground under them), one fixed-step integrator (1/50 s) over the heightmap for a round's 3 minutes, events (impact, lost, arrived). No Babylon, no DOM |
| `src/ballistics.js` | shells on the simulation, the wind for each round, a first solution, a solution walked in on the real ground, whether a point is in reach, how far a shot missed |
| `src/layout.js` | what a side lays out: the pieces, the segments, where a piece may stand, a layout from the seed |
| `src/crew.js` | crew gunnery: the bracketing model, XP levels, the stationary bonus, the sure shot, luck; every number in `CREW` |
| `src/controller.js` | the controller contract (version 6): each side's view (what its drones uncovered, the buildings they found, the enemy battery seen or its ghost), its standing order (fire on the primary, a manual target or hold; the ranked target list; SHOOT or MOVE; the drone's segment, follow or recall), a round resolved from the orders alone (drones and bases, gunnery within reach and supply, one simulation of shells, drones and drives, barracks against drones, sensors, damage where things stood, the front, the outcome); `playedFor`, what a side may see of a round; the event log with who may see each event, the input log, the dice; surrender |
| `src/front.js` | the front's rules: the hex strip, emplacements placed, firing and knocked out, segments holding, collapsing and collapsed; every number in `FRONT`. No Babylon, no DOM |
| `src/ai.js` | the built-in AI: an order from its side's view, at a difficulty (`DIFFICULTY`). No Babylon, no DOM |
| `src/aiworker.js` | the AI's seat in the browser, a Web Worker |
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
| `scripts/checks.mjs` | `npm run check`: `check.mjs` (the rules) and `check-screen.mjs` at the same time |
| `scripts/check-screen.mjs` | the starting view frames the board and mirrors, a readout gives its view back, two-finger gestures, the reaches' radii are the unit cards', and over a whole match neither seat's cameras may draw an enemy piece its view doesn't hold |
| `scripts/check.mjs` | the rules: same seed, same map and terraces; the rules' height is the drawn terrace at hex centres and edges, the front's band is flat; craters leave the heights alone; the same seed gives the same decoration, none in the front band and none on a footprint; a shell lands where the textbook says, stops at a ridge, drifts with the wind, plays back within 6 s; bodies fly the same together or alone; a headless match ends the same from the same seed and orders, and a view holds nothing hidden; the gun reaches about 6 km; point ↔ hex both ways, neighbours and distance, sand and rock; a drone's lap is 4 to 5 rounds and its sensor reaches every corner of the segment, it flies its card's speed, uncovered ground never comes back, recall lands it, a barracks kills one overhead and its chance falls with distance, a new one a round later; the enemy battery seen, then a ghost; found buildings stay known; per-seat views and playbacks leak nothing, every round of an AI match; a battery drives 750 m on sand and 250 on rock, no shot that round, only inside its sector, no shot out of range or supply, the primary skipping to the next target in reach, barracks within 2.4 km of the front and in the enemy gun's reach, a stalemate after the round cap, and gets away from a shell by driving; the drone base comes back after 1, 2, 3 rounds in another segment; the front holds with equal barracks and is overwhelmed with fewer, and losing it all loses; both nations' scripts have every event, a name for every role, and only the values each event gives; an AI-against-AI match ends, the same way from the same seed; a stationary crew hits within N at every level; win, lose, draw, surrender; every event kind has a route, every dossier renders every round of an AI match and opening them leaves nothing unread |
| `scripts/tune.mjs` | `npm run tune -w games/attrition [-- trials seed matches]`: many crews walk shells in at each XP level, stationary and moving, out to the gun's reach; then the rules' numbers from the cards: a drone's lap, a battery's drive a round on sand and rock, matches between AIs (rounds, how they end, drone losses), and how often a drone dies passing a barracks by distance |

`npm run dev -w games/attrition` serves it on port 5176, also to phones on
the local network.
