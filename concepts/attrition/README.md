# Attrition: vision and plan

Concept, drafted in the Claude Doc [Attrition: vision and plan](https://claude.ai/artifact/YD92Q1KssnJ95cDUd4uXLT) (2026-12-21). This copy is the one that counts; change it here.

## Glossary

| Term | Meaning |
| --- | --- |
| Side, nation | One of the two players; in the desert, the Emirate of Qasr or the Republic of the Dunes |
| Round | One cycle of orders, resolve and report |
| Phase | A part of a round: orders, resolve, report. The top band shows the phase and, when it has one, its countdown |
| Unit | Something that acts by itself: a battery, an emplacement; later drones, missiles, air defence |
| Structure | Something that stands: a barracks, a fuel depot |
| Advisor | A member of your staff who owns one domain (fire control, intelligence, the front, logistics, help; later the commander) |
| Dossier | An advisor's full-screen view: what they know about their domain and the decisions that belong there |
| Event | Something the simulation produced at a tick: a launch, an impact, a hit, a detection, a segment pushed back. Events are what a match is made of |
| Primary | The top of your target priority list; the battery fires on it unless told otherwise |

## Pitch and pillars

Attrition (a working title) is a turn-based artillery game in low-poly 3D, played in the browser, one side against another: for now a person against an AI. It takes the classic 90s artillery-duel loop (aim, set the charge, fire, watch the arc, crater the ground) and puts it in a front-line war of attrition. You can’t see the enemy until you find them, and every shot leaves its mark on the map.

The front is a stalemate that fights by itself: across three segments, gun emplacements trade fire without end, fed by each side's barracks. You command one artillery battery behind it. Its crew aims for you; you choose what it shoots and where it goes. Break the enemy's barracks, depots or battery and the stalemate tips.

It keeps the genre’s mechanics, not any one game’s name, art or look.

**Tone:** darkly comic. Bright, toy-like low-poly art and cheerful sound, set against the waste of the war they show.

**Look:** a desert front in low-poly 3D, seen from above like a tactical screen, with the targets as buildings and terrain features rather than individual units. [Battlegrounds: Tanks Warfare](https://forum.babylonjs.com/t/battlegrounds-tanks-warfare-browser-multiplayer-tank-combat/64070) is the reference for the desert look, at a grander scale.

**Pillars**

- **The arc is the game.** Direction, elevation and charge, with gravity, wind and terrain doing the rest. Your crew walks its shots in, and you can see it happen; a good shot feels earned.
- **The front never stops.** The stalemate is always fighting on screen. Your battery is what can tip it.
- **You fight what you can see.** Fog of war is the core tension. Information is something you buy with turns: spotting, recon drones, and the flash of a shot that gives your gun away.
- **The land remembers.** Craters, scorched ground, collapsed banks, burnt forest. By turn 30 the no man’s land looks like a no man’s land.
- **Big, quiet front.** A wide map you have to search, not a small arena where everyone is in view.
- **Plays anywhere.** A normal browser, on a phone or a mid-range laptop. No install, no account, no login.

## Direction: a game of strategic decisions

Attrition started as a 1v1 artillery shooter and is becoming a game of command (Marco, 2026-12-24). You decide at a higher level; your units carry it out on their own.

**UX guideline: you command, units act.** This guides gameplay decisions as well as the screen.

- **Units are autonomous.** Every unit works by itself from your standing orders: the battery's crew aims, barracks place emplacements, and later drones fly their patrols and air defence picks its targets. The game never needs your hands on a slider to keep going.
- **You make decisions, not inputs.** The player's choices are strategic: what to deploy, what to hunt, what to risk. Each choice is a trade-off, not a test of dexterity.
- **Direct control is always there as an override, never required.** Anything a unit decides by itself can be taken over, including the battery's azimuth.
- **Nothing hides below the fold.** Every panel, the Battle Damage Report included, fits a landscape phone (about 844 × 390) without scrolling: shorter text, tabs or pages, not a scroll bar.
- **The player sets the pace.** Panels may ask for confirmation, but a stylised NEXT PHASE button beside the centre-map button always moves the game on, past any waiting confirmation.

**A strategic setup phase.** At the start of a match each side makes a few strategic choices, before laying out its sector. For example: deploy a second artillery battery, or field aggressive attack drones. The options depend on the faction, so the two nations play differently from the first decision.

**Faction choices differ.** The setup phase offers each nation its own options, dictated by the units we decide to implement. For example, Qasr chooses which fancy foreign weapon it buys (stealth bombers or advanced artillery); the Dunes choose between tougher troops and extra makeshift artillery units.

**Advisors are the interface.** A commander doesn't read raw dials; they hear from their staff.

- **The advisor bar:** a column of small portraits along the left edge. Each advisor owns one domain; tapping a portrait opens their **dossier**, a panel about their field that fits the screen without scrolling.

  | Advisor | Domain | Their dossier |
  | --- | --- | --- |
  | Fire-control officer | The battery | Posture and priorities, the current target, the bracket, the full override (azimuth, elevation, charge) |
  | Intelligence officer | What we know | The Battle Damage Report, detected enemy structures, last-known positions, past rounds |
  | Barracks sergeant | The front | Each segment's balance, barracks counts, which segment is being pushed back and how long it has |
  | Quartermaster | Logistics | Fuel depots, where the battery can move; later budget and supply |
  | Drill instructor | Help | Hints, the tutorial, how things work |
  | Commander | Strategy | Setup choices, command decisions during the match; joins the bar with the strategic setup phase, since today there is nothing for them to decide |

- **Portraits show status at a glance:** a badge when an advisor has news (red when urgent); the expression follows how things stand (pleased after a hit, alarmed while a segment is pushed back); one short remark at a time beside the portrait, queued so it never becomes noise.
- **The round keeps flowing.** The report is no longer a modal to close: the intelligence officer gives a one-line summary and the full report waits in their dossier, by round. The next round starts by itself, and the clock keeps running while you read.
- **PAUSE and NEXT PHASE** beside centre-map. PAUSE stops the clock: always granted against the AI; in multiplayer everyone must agree (later). NEXT PHASE skips ahead past anything waiting. Auto-pause on big events (your battery hit, a segment collapsing) is a setting, on by default against the AI.
- **The same roles for both nations,** so the interface is identical; only faces, names and voices differ. The asymmetry lives in the options, not the layout.
- **It scales:** a new unit type brings a new advisor or a new tab in a dossier, not more buttons.

**After the MVP:** a visual overhaul (today the fog cleared along each shell leaves a green stain across the map), and a rework of the fog-of-war mechanics.

**Unit types to come:** artillery batteries (today), missiles, recon drones, attack drones, air defence, missile defence. Each one counters, or is countered by, another, so a strategy is a bet on what the enemy chose.

Open questions, still being discussed:

Decided for the dossiers (Marco, 2026-12-24):

- **The top band** shows the phase and its countdown and nothing more (`ORDERS 0:17`, `RESOLVE`, `REPORT 0:05`): no labels where a clock already says it.
- **Dossiers cover the map.** The top band and the advisor chips stay; each dossier has "Show on map", which closes it and flies the camera to the thing. The clock runs while you read; PAUSE is manual.
- **Advisor chips** show the number of unread events.
- **Targeting lives in Intelligence:** an ordered list of everything detected that can be targeted, ranked by type at first (battery above barracks above fuel depots), and reordered by you. The top of the list is the **primary**; when it is destroyed, the next becomes primary by itself.
- **A ground target:** a long-press on the map sets a coordinate as the manual target, until you set another.
- **Fire control** carries targeting out and keeps its setting until you change it: **fire on the primary**, **fire on the manual target**, or **hold**. It also has SHOOT or SHOOT & MOVE (movement lives here for now), the bracket, the walking-in log and the full override.
- **The front** and **logistics** are informative for now.
- **Help** is minimal: settings, replay the tutorial, restart, surrender.

Earlier recommendations (2026-12-24), to confirm: standing orders yes; setup by points per faction; a command decision every few rounds; air and missile defence fire by themselves, with manual interception as an optional override.

1. **Standing orders.** Does the battery keep needing a target each round, or does it get a posture and priorities ("hunt barracks", "support the front", "stay hidden") that it follows until told otherwise?
2. **How setup choices are made.** A budget of points per faction to spend on options (Qasr richer, the Dunes with more troops), or picking a few cards from a faction's hand?
3. **Decisions during the match.** Setup only, or also a command decision every few rounds (reinforcements, a new unit, a change of doctrine)?
4. **Interception.** Does air and missile defence fire by itself (fits the guideline), with the intercept phase in "Later" becoming an optional override?

## Setting: two nations, three theaters

**Everything in Attrition is invented.** The nations, people, symbols and events are fiction, not based on real events, people or facts, and any resemblance is coincidental. The game says so on its splash screen.

There are always two nations, and each theater has its own pair. Three theaters are planned: **desert**, snow and jungle. Only the desert is being made.

### The desert theater

Two invented Arab nations, each told apart by its own symbols, colours and uniform cut. Neither is drawn by face, beard or religious dress, nobody wears a balaclava, and their divide is political, not religious. Both casts are equally human and equally absurd: the war wastes both.

| | The Emirate of Qasr | The Republic of the Dunes |
| --- | --- | --- |
| In short | Rich, high-tech, short of people | Poor, numerous, zealous |
| Later advantages (none in the game yet) | More budget; fewer troops, lower morale | More troops, better morale; no access to the top of the tech tree |
| Colours | Pale sand, teal, gold | Olive, rust red, off-white |
| Emblem (placeholder) | A gold tower (qasr: a palace or fort) | A spade over a dune: they dig in |
| Uniform | Crisp pale-sand camouflage, teal berets, gold insignia; tablets, headsets, sunglasses | Worn olive drab, red neck scarves and armbands, mismatched and patched kit; pencils, binoculars, megaphones |
| Tone | Polished and overconfident; every shell has a price | Loud and sincere; every setback is a glorious victory |

The advantages above are for later. For now each side is one battery, a barracks and a fuel depot per segment, and the same rules.

### The cast

Each side has the same roles, so the dialog system can treat them alike. The names are placeholders.

| Role | Speaks when | Emirate of Qasr | Republic of the Dunes |
| --- | --- | --- | --- |
| Fire-control officer | Aiming: the crew's solution, the bracket, "drop 1°, we're long" | Lt. Yusuf Nasser, young, precise, trusts his tablet more than his eyes | Old Rashid, a grey-moustached veteran gunner who works the solution with a pencil and a wet finger in the wind |
| Intelligence officer | The Battle Damage Report | Maj. Leila Haddad, dry and sardonic, reads every loss as a line item | Comrade Samira, a zealous young officer with a notebook, who spins every report into a victory |
| Drill instructor | The tutorial, including how the front's stalemate works | Sgt. Maj. Karim, by the book, a whistle, endlessly disappointed | Sgt. Hamza, loud and cheerful, proud of his spade |
| Quartermaster | The fuel depot: what it does, what losing it means | Mr. Adel, a fussy accountant who knows what every shell cost | Auntie Noor, a scrounger who makes fuel out of anything |
| Barracks sergeant | The barracks and the front: emplacements, replacements, collapse | Sgt. Tariq, a tired conscript sergeant, low on men and morale | Sgt. Bilal, a big sergeant with an endless queue of volunteers |
| Commander | Story and briefings, later | Prince-General Mansour, all medals, seen only on a video call | Chairman Zayd, a megaphone and a wall of posters |

The first three are needed first. The quartermaster and barracks sergeant explain their structures in the dialog system. The commanders wait for the story.

**Art.** Flat vector portraits, big readable faces, in the spirit of stock "soldier avatar" sets but our own. Reference images are references only: never traced or used to train. Each character gets a master portrait and a set of expressions (neutral, talking, pleased, alarmed, grim). They are generated in boterie (`studio/characters/attrition/plan.md` there) and served from the media bucket at `/media/attrition/<version>/portraits/<theater>/<side>/<role>/<expression>.webp`. Flags and emblems are drawn by hand as SVG, since image models garble symbols.

### Dialog

- **Lines live in a script file**, triggered by game events (round start, impact, hit, a structure lost, a segment collapsing), with values filled in ("{distance} m long").
- **HTML over the canvas**, in the current style: portrait, name, text, tap to advance. It **blocks** for the tutorial and the report, and is **non-blocking** (a short line beside the map) during aiming.
- **Placeholder portraits** until the generated art arrives.
- **Your side speaks; the enemy's cast** appears later, in cut-ins and the story.
- **Voices** start as text. Gibberish voices or real voices are decided with the sound design.

### Smoke and fire

Smoke and fire are particle systems, not physics:

- **Recent craters smoke**, in columns that rise and thin out over a few rounds: a record of where the fighting has been.
- **A destroyed fuel depot burns**: flames, a black column of smoke, the odd flare-up.
- **Phones:** a cap on the number of columns, and simpler ones far away.

Havok comes later, for buildings collapsing (slice 6, Feel).

## Core loop: command the battery

You command one artillery battery; its crew aims. Each round lasts 30 s.

1. **Setup (before round 1).** Place your battery, and a barracks and a fuel depot in each of your three segments (see The front). You can rearrange them until the match starts.
2. **Choose a target.** Tap a detected target to point the battery at it. The azimuth comes free; the crew works out elevation and charge (see Crew gunnery). Every round is a shot.
3. **Give an order.** **SHOOT**: fire from where the battery stands. **SHOOT-AND-MOVE**: fire, then move toward a point you choose on the map. The battery moves slowly, and only inside a segment whose fuel depot stands.
4. **Override, if you like.** Until the round's time runs out you can set the crew's elevation and charge yourself, by sliders, steps or typed values, as on a firing table.
5. **Resolve.** All shells fly together. The physics runs in real seconds, but the flight plays back fast, about 8–10 times real speed, so even the longest shot (about a minute in the air, some 380 m/s at the muzzle) lands within about 6 seconds on screen. The front's fighting is decided in the same step. A moving battery counts as being where it started the round: if the enemy's shot was good enough, it doesn't get away. Its new position takes effect at the end of the round.
6. **Report.** Craters are cut into the terrain. A gun, emplacement or building inside the blast radius is destroyed: one hit kills in v0. The Battle Damage Report tells you what your shot did, what you lost, and how each segment of the front stands.
7. **Remember.** Each of your impacts stays on the tactical map as a numbered marker with the settings that fired it.

**Wind** changes every round and is shown as an arrow and a speed. It affects every shot; how well a crew accounts for it is what experience buys.

**Ways to lose:**

- **Your battery is destroyed.** The match is over: with nothing to oppose it, the enemy will find your barracks, and the front will fall.
- **All three segments of the front collapse.**

The match then ends; the map doesn't change hands. If both sides lose in the same round, it is a draw.

## Crew gunnery

The crew solves the shot, and you can see it walking its shells in: each shot at the same spot lands closer than the last. It is the same bracketing as the AI's (see Players, turns and AI), so your crew and the enemy's are the same code.

- **The first shot's miss** grows with distance, and with wind the crew failed to account for.
- **Experience (XP)** raises the chance that the crew accounts for the wind correctly, and how fast the bracket closes.
- **Staying put helps.** A battery that was stationary last round gets a better solution (about 50% better to start with; to tune). Moving resets the bracket.
- **A stationary battery always hits a fixed spot within a number of shots**, fewer as XP rises: once its miss is smaller than the blast radius, it hits.
- **Luck.** Any shot, moving or not, has a slim chance to hit anyway, smaller with distance.
- **An override** replaces the crew's elevation and charge with yours for that shot.

Every number here is a parameter, tuned by simulating many rounds headless before anyone plays them.

## The front: a stalemate that fights itself

The front runs across the map in three segments: **north, centre and south**. Each segment's front is a strip of hexagonal cells (about 250 m across, a few cells deep each side of the line; to tune), half yours and half the enemy's. Hexes keep ranges and fields of fire even in every direction.

- **Barracks**, one per segment, together keep their side's front. Each standing barracks sends replacements every round (2) and lets the side hold more emplacements where the fight is (4 each). Replacements go to wherever the side is most outnumbered. Emplacements are not yours to command.
- **Gun emplacements** fire at the nearest enemy emplacement in range (3.5 km), including those in the neighbouring segments, never wasting a hit on one already done for. Two hits knock one out, and so does a shell from a battery.
- **The count decides.** Each segment has a line that leans every round toward the side outnumbered there, and eases back a little. With equal barracks, 3 v 3, 2 v 2 or 1 v 1, losses are replaced and the front holds, fighting for ever. A side with one barracks fewer fields fewer emplacements, is pushed back round after round, and about 8 rounds later its segments collapse, one after another, until its whole front is gone.
- **The battery's answer.** That delay is the time to find and destroy one of the enemy's barracks. Evening the count (2 v 3 becomes 2 v 2) stops the push and saves what is left.
- **Collapse.** A line pushed all the way collapses that side's segment, for good: what it had left there is overrun, and evening the count later doesn't win it back. The winner's emplacements push onto that half and fire into the flanks of the neighbouring segments. All three segments collapsed is one of the two ways to lose.
- **Fuel depots**, one per segment, let your battery move inside that segment. Destroy the enemy's depot and its battery is stuck; once you've pinpointed it, it is almost over.

So your battery can help hold the line by shelling emplacements, but its strategic use is to hunt the enemy's barracks, fuel depots and battery. Every number is in `FRONT` in `games/attrition/src/front.js`, to tune.

**Decided at resolve, animated all the time.** The front's fight is decided in the resolve step, with the shells, from the seed. Between resolves it animates continuously, so there is always a sense of an ongoing battle. First animations will be crude; the rules come first and have to be sound.

**Readable at a glance.** Each segment shows its balance (emplacements on each side, and whether it is holding or how far it has been pushed back), and the report warns while you're outnumbered, so the front can be played by its status, not only watched.

## Interface

- **The map fills the screen**, moved by gestures (pan, pinch, twist, two-finger tilt; wheel and right-drag on a desktop). No preset-views bar. A button beside the compass centres the map.
- **The top band** stays across the top, see-through: the name, round, phase, timer and wind.
- **Panels, not docks.** One panel commands the battery: target, SHOOT or SHOOT-AND-MOVE, the override, XP, moving or stationary, how far the bracket has closed. Each detected structure (barracks, fuel depot, gun) has its own panel: what you know about it, and "target this".
- **Override steps:** − and + are the small step, −− and ++ the large one.
- **The shell camera** is large, and shows only while shells fly. Dismissing it brings up the Battle Damage Report.

## The world

Each match is played on a map generated from a seed, so the same seed always gives the same map. A seed can be shared, replayed and tested.

**Layout.** Two sides face each other across the map. Each has a home sector; the front's three segments (north, centre, south) run between them (see The front). Before round 1, each side lays out its own sector without seeing the other's, as in Battleship: its battery, and a barracks and a fuel depot per segment.

Water and steep slopes can’t be built on.

**Terrain**

- A heightmap made from layered noise: rolling hills, a few ridges, and valleys that give real cover behind a reverse slope.
- Rivers are traced downhill from high ground and carved into the heightmap, with banks and a few fords or bridges. In v0 water only blocks placement and swallows shells. Later it could slow movement.
- Low-poly look: flat-shaded triangles and a small, bright desert palette that changes with height and slope (sand, dunes, rock, dry scrub). There are no textures, which keeps it light and gives the style.
- Props: rock outcrops, scrub, ruins and trenches along the front, all low-poly and instanced so thousands cost little.

**Destruction**

- Every impact lowers the heightmap in a bowl and darkens the ground colour around it. Only the patch of terrain it touches is rebuilt, never the whole map.
- Trees and props in the blast are knocked down or removed.
- It stays heightmap-based: craters and collapsed banks, no tunnels or overhangs. That matches the genre and keeps it cheap.
- Later, dirt shells can raise ground, and craters near a river can flood.

**Fog of war**

- You can pan over the whole map from above, and craters always show. The front's emplacements are in plain view of both sides. The enemy's battery, barracks and fuel depots are hidden.
- **A shell clears the fog along its path**, and the shell camera gives hints of what lies below it. For now that is how targets get detected; spotting and recon come later.
- Elsewhere, what you have seen appears as last-known markers that fade over time.
- Firing reveals you. A muzzle flash shows the enemy roughly where you are, for a few turns. Every shot trades information for damage.
- **Enemy shells show only their crater.** Seeing their full flight track, which leads back to the gun, is an enhancement to unlock much later through research.
- **Battle Damage Report.** After each turn, each side learns whether its shells hit something, and what. It starts simple and gains detail as new elements arrive; a recon drone, for example, can reveal the true extent of damage in a region.
- Fog is enforced by the server, as Naval Battle already does with `viewFor`. Every browser has the terrain and craters, but it receives the enemy’s gun and buildings, enemy shell tracks and damage only when that player is allowed to see them, so a client can’t cheat by reading the data.

## Scale and tech

**Scale is measured, not guessed.** Slice 0 starts with a small map and grows it until panning on a real phone stops feeling smooth; that limit sets the map size, the height-sample spacing and the chunk size. Gun range and sight range follow from the map size: any gun can reach any point, so finding the target is the hard part.

**Measured in slice 0 (2026-12-21).** An 8 km map (8192 m, a height sample every 8 m, 2.1 million triangles as meshes) pans smoothly on Marco's phone, at 120 fps. Building every triangle as a mesh, memory was the wall: 330 MB for 8 km, 1.2 GB for 16 km, 4.7 GB for 32 km.

So the ground was rebuilt in three steps: the heights live on the GPU as a texture (about 6 bytes per sample), one small grid is drawn as tiles that get coarser away from the camera (a quadtree, 10k to 250k triangles whatever the map's size), and the map is made in a Web Worker. On a laptop (headless Chromium) the JavaScript memory is now 31 MB for 8 km, 126 MB for 32 km and 425 MB for 64 km, the largest an 8192-pixel texture holds at 8 m. Making the map is the new limit: 0.4 s for 8 km, 6 s for 32 km, 24 s for 64 km on the laptop, more on a phone. On Marco's phone both 32 km and 64 km took a while to make, then panned smoothly.

**Map size: about 10 km at most.** The phone can draw far more, so the limit is a game choice, not a technical one: at this scale (8 m between height samples) Marco's guess is that a map should not exceed about 10 km. Maps are square, and the default is 10 km (10240 m, 40 tiles of 256 m).

**Stack**

- **Babylon.js** for rendering, built as a static Vite game in `games/<id>/` like Tia’s Atelier, importing only the modules it uses from `@babylonjs/core`. Terrain is a GPU heightmap drawn as quadtree tiles, so a crater uploads only the patch it touches; props are thin instances, so thousands cost little. The camera looks down from above, with its tilt and zoom held within limits.
- **Havok** (`@babylonjs/havok`, free with Babylon.js) only for how things look when they break: a building collapsing, debris, a toppling mast. It never decides a hit.
- **The interface in HTML** over the canvas: the aiming controls, wind, the Battle Damage Report.
- **Our own ballistics**, not a physics engine: a fixed-step integration of gravity and wind (drag later), plus a ray-march against the heightmap to find the impact. It is a few dozen lines, and the same code runs in the browser and on the server.
- **The map comes from the seed.** It is rebuilt from the seed plus the list of craters so far, in a Web Worker so the page doesn’t freeze; whether the room sends the seed or a small binary heightmap is measured in slice 0.
- **A `MatchRoom` on PartyServer** in `rooms/`, holding the turn order, seats, the crater list and each side’s gun and buildings. The server computes every shot and sends each player only their own view, as Naval Battle does. Clients animate the track the server sends, so small floating-point differences between browsers never decide a hit.
- **AI players run in the room**, on the server, so they obey the same fog as people.

**Performance budget:** 60 fps on a 2020-era laptop with integrated graphics, and under 3 seconds from opening the page to seeing the map. Phones count from slice 0: panning the map by touch has to feel smooth, tested on a real phone.

## Players, turns and AI

Rounds are simultaneous: both sides give their orders at the same time, and everything resolves together when both have committed or the timer runs out.

- **Seats:** one against one. Each side is played by a controller: a person, a built-in AI or an outside bot (see Controllers below). For now it is a person against the AI. More players may join later through other unit types or extra emplacements (see Later).
- **Turn timer:** 30 s by default, adjustable per match. A side that runs out of time fires with its current settings.
- **Joining:** the usual jaime-games flow. Create a match, share the link or QR code, and fill empty seats with AI. Nobody needs an account or a login.
- **Reconnecting:** the match lives in its room, so a closed tab rejoins where it left off.

**AI opponents** command a battery as you do, and their crew brackets like yours:

1. They pick a target from what their side can see, or from last-known markers.
2. They fire a first estimate with a deliberate error.
3. They watch their own impact and correct, halving the miss each time.
4. They SHOOT-AND-MOVE when they think they've been found.

Difficulty is set by three numbers: the size of the first error, how fast it shrinks, and how well wind is read. An easy AI walks its shots in slowly; a hard one is on target by its third round. The AI never sees through the fog.

**Two players, decided for slice 4 (Marco, 2026-12-24):**

- **The room resolves.** Browsers send orders; the match room (a Durable Object, on the shared `MatchRoom` of `rooms/`) runs the rules, writes the event and input logs, and sends each side only its view and the parts of flights it may see. The browser draws the terrain from the seed, plays rounds back, and owns sound and dossiers.
- **A server clock.** The room's alarm ends each phase, so rounds end on time with both phones asleep.
- **Rounds:** simultaneous orders; a round resolves when both have committed or the clock runs out (a side that didn't answer repeats its last order). NEXT PHASE means "ready": a phase moves on when both are ready or its clock ends, and each side sees whether the other is ready.
- **Pause:** either side asks, and the pause starts only when the other agrees. No limit on how many. A pause lasts at least 15 s (set per match); after that either side may resume, and the other is told.
- **Setup:** both sides lay out their sectors at once, hidden from each other, on a setup clock. The match's creator picks the nation; the guest gets the other.
- **A disconnect is a forfeit**, after a short grace period for a locked phone or a dropped network (set per match). An AI taking the seat waits until realistic AI options have been discussed.
- **Finding a match:** a share link or a QR code, nothing else.
- **Logs kept:** when a match ends, one compressed file in R2 (bucket `jaime-games-matches`) and a row in D1 (date, nations, result, reason, rounds, rules version, the file's key).
- **One rules version:** the page and the room each carry it; on a mismatch the page reloads; a match keeps the version it started on.
- **Solo stays in the browser** for slice 4. In slice 5 solo also moves into the room, with the AI on the server, and the browser's own play code is cleaned up then.

## Controllers: every seat plugs in the same way

A seat is played by a **controller**, and a person is just one kind. Each turn a controller gets its side's **view** and must return an **order** before the timer runs out; a controller that doesn't answer fires with its last order.

```js
// the view: only what this side may know, never the hidden data
view = {
  turn: 7, timeLeftMs: 30000, wind: { speed: 6, dir: 45 },
  map: { seed: 74732, size: 10240, craters: [/* … */] },  // the terrain isn't secret
  me: { battery: { x, z, xp, moving, alive }, barracks: [/* per segment */], depots: [/* … */] },
  front: [{ segment: 'north', mine: 7, theirs: 6, state: 'holding' }, /* centre, south */],
  detected: [{ id: 'b2', kind: 'barracks', x, z }],          // what fog has let you see
  myShots: [{ n: 4, aim: { az, el, charge }, impact: { x, z }, result: 'hit:depot' }],
  incoming: [{ impact: { x, z }, lost: 'F2' }],            // under fog, only craters
}
// the order: what the battery does this round; later also ammunition and drones
order = { fire: 'primary', manual: null, priorities: ['2:barracks-centre', '2:depot-north'], mode: 'shoot-and-move', move: { x, z }, override: null } // contract 4; override: { az, el, charge }
```

Setting up is a turn of its own: a controller gets the map and its sector, and answers with a layout (where the battery and each barracks and depot go). Emplacements are placed by the barracks, by rules, not by any controller.

**Kinds of controller, one interface:**

- **A person:** the screen turns the advisors' dossiers, taps and long-presses on the map into an order.
- **A built-in AI** in JavaScript, run in a Web Worker: in the browser at first, in the match room once it exists. The bracketing gun crew above is the first one; each difficulty is a set of parameters or a separate module.
- **An outside bot** that joins a match over a WebSocket, as a phone does: written in Python, Java or anything else, or an LLM such as Claude reading the view as JSON and replying with an order. "Bring your own AI" matches are a natural showcase for jaime.stream.

**Fair by construction.** A controller only ever gets the view a person on that seat would get. From slice 4 the server builds every view, so no controller can see through fog, however it is written. The view and order are versioned, so old bots keep working as the game grows.

**Training AI models.** The same contract makes Attrition a training ground, for machine learning as well as for scripted AI:

- **A headless simulator.** The rules, ballistics and terrain live in shared modules with no Babylon and no browser, so a match runs in Node without drawing, thousands of turns a second, from a seed. The same seed and orders always give the same match.
- **A step interface** in the usual reinforcement-learning shape: reset with a seed, step with an order, get the next view, a reward and whether the match is over. A thin Python wrapper over it fits Gymnasium, so standard libraries (Stable-Baselines3, RLlib) can train against it.
- **Match logs.** Every match, a person's included, can be saved as view, order and outcome per turn: data for supervised learning and imitation.
- **Rewards** come from the rules: damage dealt and taken, the match won or lost, shots spent.

What each technique would learn:

| Technique | What it learns here |
| --- | --- |
| Regression (linear models, gradient boosting, small networks) | The firing solution: from target distance, height difference and wind to azimuth, elevation and charge |
| Bayesian optimisation or a Kalman filter | Smarter bracketing: where the next shot should go, given where the last ones landed |
| Clustering and probability maps | Where the enemy probably put its buildings, from the craters that hit and missed |
| Imitation learning | Playing like the people in the logs |
| Reinforcement learning (PPO, DQN) | The whole game: layout, target choice and aim, against built-in AIs or against itself |
| LLMs | Reading the view as text and reasoning about it, with no training at all |

A trained model then plays as a controller like any other: exported to ONNX and run in the Web Worker or the room, or served from outside as a bot.

## Events: what a match is made of

Everything that happens in a match is an **event**, produced by the simulation at a tick of its fixed step: a launch, an impact, a hit, a structure detected, a segment pushed back or collapsed, a depot lost. Events feed everything else.

**Two logs per match:**

- **The event log** is the truth of what happened. Each event carries its tick and round, its type, who caused it, what it touched, and **who may see it**. Replays read it; they never rerun the simulation.
- **The input log** is what was decided: the seed, the match settings, the setup choices and every side's order per round. It is what a fork starts from.

**Dice, not determinism.** Attrition is a tabletop game with dice: a crew's wind read, a lucky hit, the front's losses are rolls. Running the same decisions again need not give the same outcome.

- **Replay** shows a real match from its event log, so it needs neither determinism nor the same version of the rules: an old match plays back after the rules change.
- **Fork** starts from a match's state at any round, or from its starting conditions, and **rolls new dice by default**: the same position, new luck. That is what training wants: many outcomes from one decision, to learn which decisions are good on average.
- **The same dice on request.** Rolls come from seeded random streams, so a fork can reuse the original rolls when that helps (chasing a bug, or comparing two AIs on the same luck). Nothing depends on it.

**One stream, three uses:**

- **Fog:** a side's view is the event log filtered by visibility, so people, the built-in AI and outside bots all see exactly what they may.
- **The interface:** each kind of event is routed to an advisor. Unread events are the numbers on the advisor chips; the dossiers read the same stream; the remarks are written from it.
- **Training:** every match, a person's included, becomes data: views, orders and the events that followed.

**Where events are kept:**

- During a match, solo in the browser and later in the match room's storage.
- When a match ends, one compressed file per match in **R2**, and a row per match in **D1** (date, sides, difficulty, winner, rules version) to find it again.
- For training at scale, later, a pipeline into tables that can be queried.

## Flight simulation and the source of truth

Attrition does not need a physics engine. Physics engines solve contacts (rigid bodies colliding, stacking, joints); Attrition's moving things almost never touch each other. A shell, a drone or a missile is a point that flies under rules, and what matters are events: it reaches the ground, it comes within fuze range, an interceptor gets close, it runs out of fuel. That is a **flight simulation**, our own and small.

- **Bodies and flight models.** Every moving thing is a body with a position and a velocity, and a flight model that says how it moves: ballistic (shells, with gravity and wind, drag later), splitting (MIRVs), gliding (glide bombs), waypoints with speed and turn limits (drones), thrust with a fuel budget and guidance (missiles), proportional navigation (interceptors). A new kind of weapon is a new flight model, a few dozen lines.
- **One fixed-step integrator** moves every body, in fixed steps of simulated time (about 1/50 s). An environment gives it gravity, the wind and the ground (the heightmap); events report impacts, fuzes, intercepts and fuel running out. Intercept checks use a spatial grid, so they don't grow with the square of the number of bodies.
- **A pure function.** `simulate(state, orders, until)` takes the match state (bodies, craters, wind, the random-number state) and returns the new state, the tracks and the events. No clock, no I/O: whoever runs it gets the same answer.
- **The same function, several hosts.** In the browser (a Web Worker) for the sandbox, the tutorial and solo play; in Node for tests, bot-against-bot matches and training; in the match room for every match between people. Node and Durable Objects both run V8.

**The match room is the source of truth.** From slice 4 each match is a Durable Object (PartyServer, `rooms/`):

1. **Aim.** Players and bots send orders; the room stores them. A Durable Object alarm ends the turn when the timer runs out.
2. **Resolve.** The room runs the simulation once, from launch until everything has landed or expired: a few hundred bodies over a minute of flight is a few milliseconds.
3. **Fog.** The room cuts the timeline per side and sends each player only what they may see. Clients replay the tracks at fast playback; they never decide a hit, so browsers need not agree on floating-point results.
4. **Persist.** The new state goes to the room's storage, so a reconnecting phone, or a room waking from hibernation, picks up where the match was.

**Why the fixed step matters: it can pause.** The state at any step can be saved and resumed with exactly the same result as if it never stopped. That is what an intercept phase needs (see "Later"): the room simulates until a defender's radar detects an incoming body, saves that step, gives the defender a short window to commit interceptors, then resumes.

**Physics engines keep a cosmetic role.** Havok, on the client only, makes buildings collapse and debris fly; it never decides anything. If gameplay ever needs real contacts (ricochets, vehicles pushing each other), the server would take Rapier, whose cross-platform deterministic build suits a server that decides. Nothing planned needs it.

## Later: shell camera, drones, missiles

Each addition either buys information or spends it, which keeps fog of war at the centre.

| Addition | What it does | Its cost or counter |
| --- | --- | --- |
| Shell camera | Rides the shell from muzzle to impact, then cuts back to the gun | None; it is presentation. Fog still applies, so hidden enemy gun and buildings stay hidden on the way |
| Recon drone | Flies a path you draw and lifts the fog under it for a turn or two, showing enemy buildings and guns, and the true extent of damage there | Short endurance; it can be shot down; it is seen while it flies |
| Strike drone | Flies to a point you choose and hits precisely, with no ballistics to solve | Slow, so it may arrive after the target has moved; small warhead; limited stock |
| Missile | Long range, large blast, guided to a fixed point | Very limited stock; the launch reveals the launcher at long range |
| Counter-battery radar | Back-traces an enemy shell to its gun | Must be placed and protected; it turns every enemy shot into intel |
| Supply and attrition | Each side has limited shells and builds more each turn | Turns long matches into an economy, the attrition war of the theme |
| Ammunition types | Each shell behaves differently: napalm that runs downhill and pools (faked, no liquid simulation), multiple re-entry vehicles that split over the target, gliding bombs | Far in the future; each type needs its own counter and its own cost |
| Intercept phase | When a defender's radar detects certain kinds of incoming projectiles, the resolution pauses and the defender gets a short window to fire interceptors at them; then it resumes (the fixed step makes the pause exact) | High cost, tied to the tech tree; only some projectiles can be intercepted |
| Research (tech tree) | Spends resources to unlock enhancements, such as seeing the full flight track of enemy shells | Uses resources the front also needs; far in the future, after the slices in the plan |

| Named units | Batteries get names and keep their XP across maps and missions, growing more useful over time | Unit management, like the tech tree, is far in the future |
| More players | Extra gun emplacements or other unit types that further people can command in the same match | After 1v1 plays well |
| Campaign | Moving on to another map or mission after a match | Way in the future |

**Story.** The tutorial may grow into a storyline, with characters on each side. Attrition is only beginning; that waits until the game itself is playable.

Supply, drones, missiles and counter-battery radar are the later slices in the plan below; research, ammunition types, the intercept phase, named units, more players and the campaign wait beyond them.

## Similar games

Researched on 2026-12-21. No browser game we found has all four of
Attrition's traits: 3D, fog of war, simultaneous turns and craters that stay
on the map. Each one below shares some of them.

| Game | Engine, platform | Shares | Lacks |
| --- | --- | --- | --- |
| [Island Artillery](https://github.com/Joeppie/island-artillery) | Three.js (inlined), browser | Closest look and stack: low-poly 3D island, destructible terrain, rivers and a lake, phone controls (pinch zoom, tap to aim) | Real-time, not turn-based; no fog |
| [Scorched 3D](https://github.com/jomkz/scorched3d) | Own engine, desktop | Closest mechanics: 3D artillery in the Scorched Earth line, turn-based or real-time | No fog; not in a browser |
| [Tank Wars: Anniversary Edition](https://store.steampowered.com/app/697950) | Steam | A simultaneous mode: everyone sets a shot, then all tanks fire together | 2D; no fog |
| [Worms.js](https://discourse.threejs.org/t/worms-js-a-worms-inspired-browser-game-with-destructible-terrain-and-online-multiplayer/95129) | Three.js, browser | Destructible terrain, wind, a bot, online lobbies by invite link | 2D gameplay; one turn at a time |
| [ShellShock Live](https://en.wikipedia.org/wiki/ShellShock_Live) | Steam | The best-known modern artillery game, multiplayer | 2D; no fog |
| [Turn-based artillery on itch.io](https://itch.io/games/tag-artillery/tag-turn-based) | Various | Risky Salvo: find the enemy's hidden base in fog of war | Small projects; 3D not stated |

Outside the artillery genre (from general knowledge, not this search):

- **Battleship**: the hidden layout before the first shot, and calling hits
  and misses. The model for placement.
- **Foxhole**: a persistent war of attrition where artillery fires on what
  spotters find. The closest theme.
- **Frozen Synapse**: plan at the same time, then everything resolves
  together ("WEGO"). The model for simultaneous turns.

**Babylon.js.** No turn-based artillery game was found. The nearest are
[Battlegrounds: Tanks Warfare](https://forum.babylonjs.com/t/battlegrounds-tanks-warfare-browser-multiplayer-tank-combat/64070)
(a multiplayer tank shooter on Babylon.js 9 and Havok) and
[Razarion](https://forum.babylonjs.com/t/razarion-open-source-multiplayer-browser-rts-on-one-persistent-shared-world-babylon-js-java-wasm/63987)
(an open-source multiplayer RTS on one persistent world). Both show Babylon.js
carries a multiplayer 3D game in the browser; neither plays like Attrition.

## Plan

Reworked on 2026-12-24 (Marco), updated on 2026-12-25. Slices 0 to 4 bootstrapped the game from nothing: a terrain, a gun, a front, voices, sound, advisors and two players. What comes next is not a list of slices yet but four tracks, each of which **opens with a discussion** before anything is specified. The order matters: the rules decide how a match is won, so they come before the AI learns to play, and before the look is designed around them.

### Built

| Slice | What it added | Built |
| --- | --- | --- |
| 0 · Desert sandbox | A seeded low-poly desert seen from above, pan and pinch-zoom, craters | 2026-12-21 |
| 1 · One gun, solo | Ballistics with wind, the controller's view and order, fast playback, numbered impacts, exact values | 2026-12-21 |
| 2 · Command the battery | Setup of the battery, barracks and depots; crew gunnery with XP and luck; the override; SHOOT and SHOOT-AND-MOVE; fog cleared along shell paths | 2026-12-22 |
| 2b · Playable | Splash screen and a map tutorial | 2026-12-22 |
| 2c · Voices and smoke | The dialog system, the cast's portraits from boterie, smoke from craters and burning depots | 2026-12-22 |
| 3 · The front | Hex strips per segment, emplacements fighting by themselves, collapse, both ways to lose, the built-in AI in a Web Worker, the rules headless | 2026-12-22 |
| 3b · Sound | Launch, whistle and burst at the speed of sound, gibberish voices over the radio, interface sounds (the front and land sounds are muted until the sound design is redone) | 2026-12-23 |
| 3c · Advisors | Event and input logs; standing orders on a ranked target list; portrait chips and full-screen dossiers; rounds that flow on with PAUSE and NEXT PHASE | 2026-12-24 |
| 4 · Two players | The match room resolves; a server clock; agreed pauses; forfeit on disconnect; logs in R2 and D1 (see "Two players, decided for slice 4") | 2026-12-24 |
| 5 · Drones and real ranges | Unit cards in real units (every number in one table, rules version 4); a 256 m hex board with sand and rock; 3-minute rounds with drones and driving batteries in the same simulation as shells; surveillance drones as the only way to see (square loops that reach a segment's corners, barracks shooting them down, the drone base and its respawns, the enemy battery's ghost); a 6 km gun, the primary skipping to the next target in reach; barracks within 2.4 km of the front, never out of the enemy's reach; a stalemate after 60 rounds; fire only in a depot's supply and not while driving; the AI doing all of it; strict per-seat views (see "Slice 5, decided") | 2026-12-25 |
| 6 · The look | The miniature world on the hex board: one terraced tile per hex (sand in 8 m steps, rock cliffs at 44 and 76 m, the riverbed a step down) on a plinth on a table, and the rules on the same terraces (rules version 5, buildings on one level, craters as marks); sun, sky, shadows fitted to the camera, ambient occlusion, tilt-shift, glow, grading; a cosmetic day every 20 rounds with tinted nights and fire light; trenches that lean with the front, wire, no man's land, forts and their wrecks; seeded decoration by nation, never on a footprint; code placeholder models 4× true size with wrecked and burning states, pins past 9 km; fog on the tiles in three looks; quality levels chosen by measuring (screenshots in `look-test/slice-6/`) | 2026-12-25 |
| 7 · Following the battle | No rule changes. A starting view behind your own sector and a camera readout a screenshot can be rebuilt from; a two-finger tilt that locks; drones to follow (heading, sensor circle, loop); the drone camera and the shell camera as pictures-in-pictures that show only what your side has found; SUPPLY's assets with SHOW ON MAP; reaches on the map; DISMISS. Screenshots in [look-test/slice-7](look-test/slice-7) | 2026-12-25 |

### Slice 7, following the battle (decided and built 2026-12-25)

Agreed after playing slice 6. No rule changes, so the room isn't redeployed.
It splits in two if needed: points 1, 4–8 and 10 first (the interface and the
reaches), then 2, 3 and 9 (drones and the cameras).

1. **Fog:** BOTH becomes the default look.
2. **Drones you can follow:** their own pin in the side's colour with a heading
   arrow, the sensor's 1.2 km circle on the ground moving with the drone, and
   its square loop drawn faintly, brighter where it is now. The enemy drone
   the same, only while you can see it.
3. **Drone camera:** a picture-in-picture that shows whenever your drone flies
   (during playback), looking down and ahead. Switched off, it comes back from
   the drone's row in SUPPLY. Rendered at low resolution, every other frame,
   without post effects; it shares the corner with the shell camera.
4. **SUPPLY lists your assets:** battery, drone base, drone, each barracks and
   depot, with status (ok, burning, destroyed, moving), segment, distance to
   the front, rounds since last hit, and SHOW ON MAP (the camera flies there
   and highlights it). The drone's row has its CAM switch.
5. **Intelligence's targets** get SHOW ON MAP per row.
6. **Dossiers:** the button at the bottom becomes DISMISS and only closes the
   dossier; flying to a subject is the rows' SHOW ON MAP.
7. **Starting view:** oblique from behind your own sector, looking across the
   front with the whole board in frame (as Marco's screenshot of 2026-12-25),
   for setup and the match, mirrored for the east side.
8. **Camera readout:** one line under the compass row, always on, styled to
   match the game's look: heading, tilt, distance and the target's grid
   position (e.g. `AZ 225° · TILT 38° · R 9.1 KM · ⌖ −2.1, 0.4`), enough to
   rebuild any screenshot's view.
9. **Shell camera:** a small picture-in-picture by default, tap to make it big
   and again to make it small; Help gets BIG / SMALL / OFF. Both cameras show
   only what your side may see (today the shell camera shows hidden enemy
   pieces).
10. **Reaches on the map**, a dashed edge over a faint fill in the side's colour:
    - always: your battery's gun reach (as now) and your drone's sensor;
    - on focus (an opened asset or target, or its SHOW ON MAP), for a few
      seconds: a depot's supply (3 km), a barracks' anti-drone circle (1 km,
      certain within 100 m), an emplacement's 3.5 km;
    - REACHES ALL, a toggle at the top of SUPPLY: every reach at once, yours
      and the known enemy's (found barracks' anti-drone circles, the gun
      reach from the enemy battery's last known position), until turned off.
11. **Tilting on a phone is hard.** The gesture is still there (camera.js: two fingers moving up or down together, read as tilt after 12 px), but it competes with two-finger pan and pinch and is hard to hit. Make it reliable: lock a two-finger gesture to tilt when both fingers move mostly vertically and in the same direction, keep pinch and twist for when they don't, give it a clearer response (TILT_SPEED). No visible fallback (no slider, no draggable readout): the gesture alone must work. Test on a real phone in landscape.

### Next: four tracks

The order from here: **slice 5** opened track A (drones, range, movement, unit cards; decided below) and is tuned by play; **the look** (track C) was built as slice 6, with placeholder models until boterie's; **AI** (track B) opens its discussion once the rules have settled; **strategy** (track D) last. The boterie 3D model pipeline for the pieces can run alongside, since the game only needs its models when the look is built.

**A · Rules that decide the match.** First, because the AI and the look both depend on them. Three discussions, each changing how a match is won:

- **Fog of war, reworked from scratch.** Shell paths clearing the map was a first try; it is not how scouting will work. To discuss: what reveals what (observers, the front line, recon, muzzle flashes, sound), what is remembered and how it fades, and what each side's view contains.
- **Battery range.** Today a battery reaches the whole map, so where it stands hardly matters. A range should make placement a decision: barracks on the far side of the map are reachable only from a battery pushed close to the front, where it is easier to find.
- **Battery movement, redesigned around range.** Once range matters, moving does too: how far, how often, how long a battery is silent and exposed while it moves, and what depots have to do with it. Discussed when range is settled.

These may bring a change of board (the front's grid, hexes or not) that track C also cares about; decide the board once, with both in view. Matches played under the old rules stay in the logs under their rules version.

#### Slice 5, decided (Marco, 2026-12-25)

Track A's first slice: drones replace shell paths as the way to see the enemy, a battery's range and movement become real, and every number lives on a unit card.

- **Time.** A round is 3 minutes of game time. Every quantity is in real units: metres, km/h, minutes. Every value here is tentative and will be tuned over a few sessions of play, so all of them live in one table of unit cards in the rules, shown as such in the dossiers, and changing one bumps RULES_VERSION.
- **The board.** A hex grid over the whole map (256 m tiles, 40 across a 10 km map) records terrain types, building placement and what each side has uncovered. Ballistics, sensors, speeds and ranges stay in metres; one pure function maps a point to its hex and back. The 3D world (track C) will draw one tile per rules hex.
- **Fog of war.** Shell paths no longer clear the fog. Only surveillance drones uncover the enemy for now (agents, radar and attack drones come later). Ground and fixed buildings (barracks, depots, the drone base) once seen stay known for good; the enemy battery is seen only while a drone sees it, and otherwise leaves a last-known ghost. The front is known to both sides. Night is cosmetic only. The shell camera stays as it is for now.
- **Surveillance drone.** Assigned to an enemy front segment (the enemy third of one band, about 3.4 by 3.4 km). It flies a diamond through the midpoints of the segment's four sides, over and over, slowly: one lap takes 4 to 5 rounds. It can be reassigned (shortest route from where it is) or recalled (straight home, no evasion) at any time. The enemy sees a drone over its ground.
- **Drone base.** One per side, placed at setup in its own sector, hidden until an enemy drone sees it, destroyed by shells like any building. Its drone is lost with it. It reappears in a random other friendly segment after a delay one round longer than the last time. A new drone is ready one round after the previous one was lost.
- **Barracks against drones.** Each barracks rolls once a round against each enemy drone within its anti-drone radius, with a chance that falls with distance; directly overhead the drone is destroyed. A drone takes a few hits. Nothing else shoots drones yet (air defence later).
- **Battery range** comes from the physics: a lower muzzle velocity, not a separate rule. About 6 km: from the rear it reaches the front but not the enemy's depots, so hitting the enemy's rear means moving up into ground the enemy's drones scan.
- **Battery movement.** An order to a point; the battery travels straight there at the speed of the ground under it (sand, rock; no roads yet), and does not fire in a round it moves. It fires only within a fuel depot's supply radius.
- **AI.** The built-in AI does everything a player can: assigns, reassigns and recalls drones, places the base, moves the battery. How it should really play is track B.

First values (all tentative):

| Card | Values |
| --- | --- |
| Battery | muzzle 245 m/s (about 6 km); one shot a round; 15 km/h on sand, 5 km/h on rock; no fire in a round it moves; within 3 km of a standing depot to fire |
| Surveillance drone | 40 km/h (a 9.6 km lap in about 5 rounds); sensor radius 1.2 km; 3 hits; replaced one round after it is lost |
| Drone base | one per side; respawn delay one round longer each time it is destroyed |
| Barracks | anti-drone radius 1 km: certain kill within 100 m, a chance falling to zero at 1 km, one roll a round per drone; supplies the front as before |
| Fuel depot | supply radius 3 km |
| Front emplacement | as before (range 3.5 km) |

**B · AI.** The reason for this whole exercise: to understand how AI works by building opponents for a game we know inside out. It opens with a discussion of realistic options before any code: scripted and utility-based players, search (lookahead, Monte Carlo), learning from logged matches, reinforcement learning by self-play, language models as players or advisors, and what each would teach. It builds on what exists: the controller's view and order, the event and input logs, forks that roll new dice, the room. It also brings solo matches into the room with the AI on the server (the browser's play code cleaned up then), and an AI that can take a disconnected seat. It starts once track A has settled the rules, so nothing is learned on rules about to change.

**C · The look.** A separate discussion from rules and AI: how to make the game attractive. To explore, starting with what popular games of this kind use:

- the camera: free 3D as now, or a fixed isometric view;
- the board: a hexagonal grid as the natural shape for this kind of game, and a front that reads as a front instead of a grid laid over the map;
- the terrain: the generated heightmap bootstrapped the game but adds little to play; what the map should be instead;
- units and buildings with their own art, matching the look of the cast, made in boterie;
- what was planned as "Feel": debris and collapsing buildings, a livelier front, scorched ground, wind you can see; and the sound design redone.

Decided on 2026-12-25 (Marco): **the world becomes 3D, made in code** (many small terraced tiles, props from simple shapes, sun, shadows, tilt-shift), and **the pieces become 3D models in the game**, so the shell camera keeps working from any angle and the camera keeps all its moves. The pieces come from a 3D model pipeline in boterie. Far out, pieces show as markers; close in, as models. The research is in `jaime/research/attrition/`.

Also decided on 2026-12-25, after a 3D test scene (`look-test/`, written up in chapter 2 of the research line): pieces and props are drawn 3 to 4 times true size while the rules keep true distances; the desert stays sparse for now; the sectors are sunny and the front bleak, each side's ground telling who holds it (Qasr's paved roads, oil and irrigated fields; the Dunes' tracks, scrub and tents); and **a day and night cycle** goes in as a look first (sun, sky and exposure; fires and muzzle flashes light the night). What night changes in the rules is decided with the fog of war in track A.

The fog of war's look (no more green stain along shell paths) follows from track A.

**D · Strategy.** The game of strategic decisions in "Direction": a setup phase with choices that differ by faction, and new unit types (recon and attack drones, missiles, air and missile defence). It waits on A for the rules and on B for opponents that can cope with choices.

Later still: the other theaters (snow, jungle) with their own nations, music, and more seats.
