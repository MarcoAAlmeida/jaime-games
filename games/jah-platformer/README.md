# jah platformer (v0.1)

A small side-scroller in PixiJS v8, moved here from boterie `studio/game`.
It stays as it was on purpose: a bad example of sprites under 2D
deformation (jah's frames stretch and squash). The re-hash starts from a
new character pipeline.

## Run

    npm install                       # at the repository root, first time only
    npm run dev -w games/jah-platformer   # on its own, http://localhost:5173

On the site it is built at /jah-platformer/ (scripts/games.ts).

Keys:
- left/right or A/D: run
- Space/W/up: jump (hold for higher)
- Shift/X: dash (one dash in the air)
- F2: hitboxes

On a phone (held sideways): ◀ ▶ run, jump, dash buttons over the game; ☰ opens the panel.
Android goes full screen on the first tap; an upright phone is asked to turn.

Panel (right, Tweakpane), in three tabs:
- Music: track, Play/Stop, volume, mute, autoplay (first key or click starts the music), credit
- Player: live tuning of config.js numbers; "Log values" prints them for copying back
- Debug: hitboxes, state, position, respawn

## Music

Strudel patterns in public/music/<id>.strudel, listed with credits in public/music/index.json.
Copied from jaime (content/patterns). Strudel itself is AGPL-3.0; Caverave and Dinofunk
(Felix Roos) are CC BY-NC-SA 4.0: credit, non-commercial, share-alike.
Adding a track: drop the code into a .strudel file and add a line to index.json.

PixiJS DevTools (browser extension) finds the app automatically. In the browser console,
`__game.player` shows the player state.

## Art pipeline (in boterie, from studio/)

    python scripts/make-placeholders.py   # placeholders only: crops -> characters/jah/anim/raw/
    python scripts/clean-frames.py        # raw/ -> frames/ (transparent, 64x64 cell, shared palette, outline)
    python scripts/pack-atlas.py          # frames/ + anim.json -> game/public/atlas/jah.png + jah.json

Real frames replace the files in `characters/jah/anim/raw/<anim>/`; then rerun the last two steps.
Animation settings (fps, loop, next, motion) live in `characters/jah/anim/anim.json`.

## Code

- src/config.js: all tuning numbers (speeds, gravity, jump, dash, coyote time)
- src/input.js: keys -> actions (left, right, jump, dash)
- src/level.js: tile level from public/levels/*.json ('#' ground, '=' platform, 'P' start)
- src/player.js: physics, collision, state machine (idle, run, jump, fall, dash), animation
- src/music.js: Strudel engine, play/stop, master volume (Strudel's output gain)
- src/panel.js: the Tweakpane panel
- src/main.js: app, fixed 60 Hz step, camera, parallax background
