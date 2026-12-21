# Attrition: vision and plan

Concept, drafted in the Claude Doc [Attrition: vision and plan](https://claude.ai/artifact/YD92Q1KssnJ95cDUd4uXLT) (2026-12-21). This copy is the one that counts; change it here.

## Pitch and pillars

Attrition (a working title) is a turn-based artillery game in low-poly 3D, played in the browser by two or more sides, human or AI. It takes the classic 90s artillery-duel loop (aim, set the charge, fire, watch the arc, crater the ground) and puts it in a front-line war of attrition. You can’t see the enemy until you find them, and every shot leaves its mark on the map.

Each side starts by hiding its battery and a few buildings in its own sector, as in Battleship, then shells the other’s.

It keeps the genre’s mechanics, not any one game’s name, art or look.

**Tone:** darkly comic. Bright, toy-like low-poly art and cheerful sound, set against the waste of the war they show.

**Look:** a desert front in low-poly 3D, seen from above like a tactical screen, with the targets as buildings and terrain features rather than individual units. [Battlegrounds: Tanks Warfare](https://forum.babylonjs.com/t/battlegrounds-tanks-warfare-browser-multiplayer-tank-combat/64070) is the reference for the desert look, at a grander scale.

**Pillars**

- **The arc is the game.** Direction, elevation and charge, with gravity, wind and terrain doing the rest. A good shot feels earned.
- **You fight what you can see.** Fog of war is the core tension. Information is something you buy with turns: spotting, recon drones, and the flash of a shot that gives your gun away.
- **The land remembers.** Craters, scorched ground, collapsed banks, burnt forest. By turn 30 the no man’s land looks like a no man’s land.
- **Big, quiet front.** A wide map you have to search, not a small arena where everyone is in view.
- **Plays anywhere.** A normal browser, on a phone or a mid-range laptop. No install, no account, no login.

## Core loop: one gun, aim, fire, watch

The first playable has one weapon, a towed howitzer, with three inputs and one result: where the shell lands.

1. **Aim.** Azimuth (0–360°), elevation (0–85°) and charge (0–100%). Use sliders (touch or mouse) or arrow keys, with exact numbers shown. You can type a value, as on a real firing table.
2. **Fire.** The shell flies a ballistic arc with gravity and wind. There is no air drag at first; drag comes later.
3. **Watch.** Your shell’s track is drawn live and its crater appears where it lands, seen or not. A Battle Damage Report then tells you whether you hit something, and what.
4. **Result.** A crater is cut into the terrain. A gun or building inside the blast radius is destroyed: one hit kills in v0, with no hit points. Damage models come later. Your own can be hit too.
5. **Remember.** Each of your impacts stays on the minimap as a numbered marker with the settings that fired it. You walk shots onto a target the way real gunners do: “last one 80 m long, drop 1°”.

**Win condition (v0):** a side is out when its gun is destroyed, or when all its buildings are. The last side left wins. If the last sides go out on the same turn, the match is a draw. Later modes can add other ways to win, such as outlasting the enemy’s supply.

**Wind** changes every turn and is shown as an arrow and a speed. It is the main source of skill beyond geometry.

## The world

Each match is played on a map generated from a seed, so the same seed always gives the same map. A seed can be shared, replayed and tested.

**Layout.** Each side gets a home sector. A no man’s land band about 2 km wide runs between them. With three or more sides the sectors sit around a shared middle. Before turn 1, each side lays out its own sector without seeing the others, as in Battleship:

- **The battery**: one gun, placed where the player likes.
- **A few buildings**, such as fuel depots and barracks, arranged as the player likes. How many, and their sizes, are to tune once it is playable.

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

- You can pan over the whole map from above, and craters always show. Only the enemy’s gun and buildings are hidden: you see them only where your own have a clear view, out to a set range.
- Elsewhere, what you have seen appears as last-known markers that fade over time.
- Firing reveals you. A muzzle flash shows the enemy roughly where you are, for a few turns. Every shot trades information for damage.
- **Enemy shells show only their crater.** Seeing their full flight track, which leads back to the gun, is an enhancement to unlock much later through research.
- **Battle Damage Report.** After each turn, each side learns whether its shells hit something, and what. It starts simple and gains detail as new elements arrive; a recon drone, for example, can reveal the true extent of damage in a region.
- Fog is enforced by the server, as Naval Battle already does with `viewFor`. Every browser has the terrain and craters, but it receives the enemy’s gun and buildings, enemy shell tracks and damage only when that player is allowed to see them, so a client can’t cheat by reading the data.

## Scale and tech

The target is a map of about 8 × 6 km, sized so a player needs 1–2 minutes of panning to sweep the enemy’s whole sector. All of these numbers are starting points, to tune once it is playable.

| Item | Starting value | Why |
| --- | --- | --- |
| Map | 8 × 6 km | Two 8 × 2 km home sectors with a 2 km no man’s land between |
| Heightmap | one sample per 4 m, 2000 × 1500 (3 M samples) | Fine enough for craters about 10 m across, and about 12 MB as floats |
| Terrain chunks | 256 m square, about 750 of them | Only the chunks a crater touches are rebuilt; distant chunks use coarser meshes (LOD) |
| Gun range | about 10 km at full charge | The map is 10 km corner to corner, so any gun can reach any target; finding it is the hard part |
| Sight range | about 1.5 km from a gun, more from high ground | You can pan the whole map, but you have to search for the enemy’s gun and buildings |

**Stack**

- **Three.js** for rendering, built as a static Vite game in `games/<id>/` like Tia’s Atelier, with WebGL2 and flat-shaded meshes. Babylon.js would also work, but Three.js is lighter and fits the repo’s “bring your own build” games.
- **Our own ballistics**, not a physics engine: a fixed-step integration of gravity and wind (drag later), plus a ray-march against the heightmap to find the impact. It is a few dozen lines, and the same code runs in the browser and on the server.
- **Map generation in a Web Worker** in the browser, so the page doesn’t freeze while it builds. The map is rebuilt from the seed plus the list of craters so far; it is never sent as data.
- **A `MatchRoom` on PartyServer** in `rooms/`, holding the turn order, seats, the crater list and each side’s gun and buildings. The server computes every shot and sends each player only their own view, as Naval Battle does. Clients animate the track the server sends, so small floating-point differences between browsers never decide a hit.
- **AI players run in the room**, on the server, so they obey the same fog as people.

**Performance budget:** 60 fps on a 2020-era laptop with integrated graphics, and under 3 seconds from opening the page to seeing the map. Phones count from Phase 0: panning the map by touch has to feel smooth, tested on a real phone.

## Players, turns and AI

Turns are simultaneous: every side sets up its shot at the same time, and all shells fly together when the last side commits or the timer runs out. With 2–6 sides, taking turns one at a time would leave most players waiting most of the time.

- **Seats:** 2 to 6 sides. Each seat is a person or an AI. Teams come later.
- **Turn timer:** 30 s by default, adjustable per match. A side that runs out of time fires with its current settings.
- **Joining:** the usual jaime-games flow. Create a match, share the link or QR code, and fill empty seats with AI. Nobody needs an account or a login.
- **Reconnecting:** the match lives in its room, so a closed tab rejoins where it left off.

**AI opponents** play like a gun crew: they bracket.

1. They pick a target from what their side can see, or from last-known markers.
2. They fire a first estimate with a deliberate error.
3. They watch their own impact and correct, halving the miss each time.
4. They move or hide after firing, once moving exists.

Difficulty is set by three numbers: the size of the first error, how fast it shrinks, and how well wind is read. An easy AI walks its shots in slowly; a hard one is on target by its third round. The AI never sees through the fog.

## Later: shell camera, drones, missiles

Each addition either buys information or spends it, which keeps fog of war at the centre.

| Addition | What it does | Its cost or counter |
| --- | --- | --- |
| Shell camera | Rides the shell from muzzle to impact, then cuts back to the gun | None; it is presentation. Fog still applies, so hidden enemy gun and buildings stay hidden on the way |
| Recon drone | Flies a path you draw and lifts the fog under it for a turn or two, showing enemy buildings and guns, and the true extent of damage there | Short endurance; it can be shot down; it is seen while it flies |
| Strike drone | Flies to a point you choose and hits precisely, with no ballistics to solve | Slow, so it may arrive after the target has moved; small warhead; limited stock |
| Missile | Long range, large blast, guided to a fixed point | Very limited stock; the launch reveals the launcher at long range |
| Counter-battery radar | Back-traces an enemy shell to its gun | Must be placed and protected; it turns every enemy shot into intel |
| Moving guns (shoot and scoot) | Relocate a gun a short way after firing | Costs a turn, during which the gun can’t fire |
| Supply and attrition | Each side has limited shells and builds more each turn | Turns long matches into an economy, the attrition war of the theme |
| Ammunition types | Each shell behaves differently: napalm that runs downhill and pools (faked, no liquid simulation), multiple re-entry vehicles that split over the target, gliding bombs | Far in the future; each type needs its own counter and its own cost |
| Research (tech tree) | Spends resources to unlock enhancements, such as seeing the full flight track of enemy shells | Uses resources the front also needs; far in the future, beyond the six phases |

All but research are in the plan below. The shell camera comes first because it adds the most feel for the least work.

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

The work runs in six phases. Each ends with something you can play and test on a phone as well as a desktop.

| Phase | What it adds | Gate (checked by playing, on a phone and a desktop) |
| --- | --- | --- |
| 0 · Terrain sandbox | Seeded heightmap with hills and ridges, rivers carved downhill, low-poly chunks with coarser meshes in the distance, minimap, whole-map panning by touch or mouse | Panning feels good on a phone; 60 fps on a laptop; the same seed gives the same map |
| 1 · One gun, solo | Azimuth, elevation and charge; ballistics with wind; craters that reshape the ground; live shell track and numbered impacts on the minimap; dummy targets to hit | Walking three shots onto a target feels good |
| 2 · Versus | Match room with 2–6 seats, simultaneous turns, hidden layout of battery and buildings; bracketing AI in empty seats; out when the gun or all buildings are destroyed; first Battle Damage Report | A full match against AI, and one between two people |
| 3 · Fog of war | The enemy’s gun and buildings hidden outside line of sight, fading last-known markers, craters always visible; a muzzle flash gives a gun away; enemy shells show only their crater | Nothing hidden is in the data a player's browser receives |
| 4 · Feel | Shell camera, sound, falling trees and props, scorched ground; wind shown in the world (smoke, grass), not only as an arrow | A match is fun to watch, not only to play |
| 5 · Recon and strike | Recon and strike drones, missiles, counter-battery radar, guns that move; limited shells and supply each turn: the attrition economy | |

Solo play is possible after phase 1; versus after phase 2.

Phases 0 and 1 need no server: a static Vite game in `games/<id>/` with a fixed seed is enough to prove the terrain, the arc and the craters. The room arrives in Phase 2. Fog comes after a full match works, because it is easier to hide information in a game that already runs than to build both at once.
