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
3. **Watch.** Your shell’s track is drawn live and its crater appears where it lands, seen or not. Any gun can reach any point, so on a 10 km map a long shot is about a minute in the air (some 380 m/s at the muzzle). The physics runs in real seconds, but the flight plays back fast, about 8–10 times real speed, so even the longest shot lands within about 6 seconds on screen. Every shell in the turn lands in that window, and the turn timer does not run while shells fly. A Battle Damage Report then tells you whether you hit something, and what.
4. **Result.** A crater is cut into the terrain. A gun or building inside the blast radius is destroyed: one hit kills in v0, with no hit points. Damage models come later. Your own can be hit too.
5. **Remember.** Each of your impacts stays on the tactical map as a numbered marker with the settings that fired it. You walk shots onto a target the way real gunners do: “last one 80 m long, drop 1°”.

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

Turns are simultaneous: every side sets up its shot at the same time, and all shells fly together when the last side commits or the timer runs out. With 2–6 sides, taking turns one at a time would leave most players waiting most of the time.

- **Seats:** 2 to 6 sides. Each seat is played by a controller: a person, a built-in AI or an outside bot (see Controllers below). Teams come later.
- **Turn timer:** 30 s by default, adjustable per match. A side that runs out of time fires with its current settings.
- **Joining:** the usual jaime-games flow. Create a match, share the link or QR code, and fill empty seats with AI. Nobody needs an account or a login.
- **Reconnecting:** the match lives in its room, so a closed tab rejoins where it left off.

**AI opponents** play like a gun crew: they bracket.

1. They pick a target from what their side can see, or from last-known markers.
2. They fire a first estimate with a deliberate error.
3. They watch their own impact and correct, halving the miss each time.
4. They move or hide after firing, once moving exists.

Difficulty is set by three numbers: the size of the first error, how fast it shrinks, and how well wind is read. An easy AI walks its shots in slowly; a hard one is on target by its third round. The AI never sees through the fog.

## Controllers: every seat plugs in the same way

A seat is played by a **controller**, and a person is just one kind. Each turn a controller gets its side's **view** and must return an **order** before the timer runs out; a controller that doesn't answer fires with its last order.

```js
// the view: only what this side may know, never the hidden data
view = {
  turn: 7, timeLeftMs: 30000, wind: { speed: 6, dir: 45 },
  map: { seed: 74732, size: 10240, craters: [/* … */] },  // the terrain isn't secret
  me: { gun: { x, z, alive }, buildings: [/* … */] },
  myShots: [{ n: 4, aim: { az, el, charge }, impact: { x, z }, result: 'hit:depot' }],
  incoming: [{ impact: { x, z }, lost: 'F2' }],            // under fog, only craters
  enemies: [{ side: 2, buildingsLost: 1, gunFound: false }],
}
// the order: what the gun does this turn; later also ammunition, moves, drones
order = { az: 42.5, el: 38, charge: 72 }
```

Setting up is a turn of its own: a controller gets the map and its sector, and answers with a layout (where the gun and each building go).

**Kinds of controller, one interface:**

- **A person:** the screen turns the sliders into an order.
- **A built-in AI** in JavaScript, run in a Web Worker: in the browser at first, in the match room once it exists. The bracketing gun crew above is the first one; each difficulty is a set of parameters or a separate module.
- **An outside bot** that joins a match over a WebSocket, as a phone does: written in Python, Java or anything else, or an LLM such as Claude reading the view as JSON and replying with an order. "Bring your own AI" matches are a natural showcase for jaime.stream.

**Fair by construction.** A controller only ever gets the view a person on that seat would get. From slice 3 the server builds every view, so no controller can see through fog, however it is written. The view and order are versioned, so old bots keep working as the game grows.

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

## Flight simulation and the source of truth

Attrition does not need a physics engine. Physics engines solve contacts (rigid bodies colliding, stacking, joints); Attrition's moving things almost never touch each other. A shell, a drone or a missile is a point that flies under rules, and what matters are events: it reaches the ground, it comes within fuze range, an interceptor gets close, it runs out of fuel. That is a **flight simulation**, our own and small.

- **Bodies and flight models.** Every moving thing is a body with a position and a velocity, and a flight model that says how it moves: ballistic (shells, with gravity and wind, drag later), splitting (MIRVs), gliding (glide bombs), waypoints with speed and turn limits (drones), thrust with a fuel budget and guidance (missiles), proportional navigation (interceptors). A new kind of weapon is a new flight model, a few dozen lines.
- **One fixed-step integrator** moves every body, in fixed steps of simulated time (about 1/50 s). An environment gives it gravity, the wind and the ground (the heightmap); events report impacts, fuzes, intercepts and fuel running out. Intercept checks use a spatial grid, so they don't grow with the square of the number of bodies.
- **A pure function.** `simulate(state, orders, until)` takes the match state (bodies, craters, wind, the random-number state) and returns the new state, the tracks and the events. No clock, no I/O: whoever runs it gets the same answer.
- **The same function, several hosts.** In the browser (a Web Worker) for the sandbox, the tutorial and solo play; in Node for tests, bot-against-bot matches and training; in the match room for every multiplayer match. Node and Durable Objects both run V8.

**The match room is the source of truth.** From slice 3 each match is a Durable Object (PartyServer, `rooms/`):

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
| Moving guns (shoot and scoot) | Relocate a gun a short way after firing | Costs a turn, during which the gun can’t fire |
| Supply and attrition | Each side has limited shells and builds more each turn | Turns long matches into an economy, the attrition war of the theme |
| Ammunition types | Each shell behaves differently: napalm that runs downhill and pools (faked, no liquid simulation), multiple re-entry vehicles that split over the target, gliding bombs | Far in the future; each type needs its own counter and its own cost |
| Intercept phase | When a defender's radar detects certain kinds of incoming projectiles, the resolution pauses and the defender gets a short window to fire interceptors at them; then it resumes (the fixed step makes the pause exact) | High cost, tied to the tech tree; only some projectiles can be intercepted |
| Research (tech tree) | Spends resources to unlock enhancements, such as seeing the full flight track of enemy shells | Uses resources the front also needs; far in the future, after the slices in the plan |

**Story.** The tutorial may grow into a storyline, with characters on each side. Attrition is only beginning; that waits until the game itself is playable.

All but research, ammunition types and the intercept phase are in the plan below, as slice 5 (the shell camera) and the later slices.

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

From small to big, one slice at a time. Each slice ends with something you can play on a phone and a desktop, and a gate you check by playing it.

| Slice | What it adds | Gate |
| --- | --- | --- |
| 0 · Desert sandbox | A seeded desert heightmap (dunes, ridges, a dry riverbed), low-poly and flat-shaded, seen from above; pan and pinch-zoom; tap to drop a crater | Panning feels good on a phone; the same seed gives the same map; the largest smooth map size is measured |
| 1 · One gun, solo | Place a gun; azimuth, elevation and charge; ballistics with wind, in a shared module with no Babylon; live shell track played back fast; craters; numbered impacts on the tactical map; the view and order of a controller, which the screen already uses | Walking three shots onto a marked spot feels good |
| 1b · Playable | A splash screen (the title, then Tutorial or Sandbox; Match once slice 2 exists). A first tutorial that teaches only the map: pan, pinch, turn, tilt, the compass, the preset views; each step waits until you've done it. It runs in the browser. The full tutorial (aim, fire, read the report, walk shots in) waits until the turn cycle settles over the next slices | Someone who has never seen Attrition finds their way around the map without help |
| 2 · Hidden layout, solo | Lay out your gun and buildings Battleship-style; a hidden enemy layout to find; hit or miss in a first Battle Damage Report; out when the gun or all buildings are destroyed; the first built-in AI controller (bracketing, in a Web Worker) fires back; the rules run headless in Node | A whole match against the computer is worth finishing |
| 3 · Two players | The match room: two seats, simultaneous turns, shots computed on the server, each side sees only its own layout; the server builds every controller's view | A full match between two people, on two phones |
| 4 · AI and more seats | Built-in AI controllers in the room, one per difficulty; outside bots over WebSocket; up to 6 sides; match logs; the step interface for training | A match against AI is a fair fight at each difficulty, and a bot written outside the repo can play a match |
| 5 · Feel | Shell camera, sound, collapsing buildings and debris (Havok), scorched ground, wind you can see | A match is fun to watch, not only to play |
| 6 · Fog of war | Sight lines, fading last-known markers, a muzzle flash that gives a gun away, enemy shells that show only their crater | Nothing hidden is in the data a player’s browser receives |
| Later | Recon and strike drones, missiles, counter-battery radar, moving guns, supply, ammunition types, research | One addition per slice |

Slices 0 to 2 need no server: the enemy layout and its AI in slice 2 run in the browser, which is fine for solo play, even though a browser AI could peek. The room arrives in slice 3, and from then on the server holds every hidden layout.
