# PixiJS lessons

Learned in boterie, 2026-11-22 to 2026-12-05. Paths are relative to
`../boterie/studio/`. Copy a module when a game needs it; a game never
imports from another game.

## Rules and drawing

- Keep the rules pure: `step(state, inputs, dt)` with no PixiJS and no
  browser, so the same file can run on a server. The renderer only reads
  the state. See `pet-chase/src/sim.js`.
- Computer players produce the same inputs a person does (`pet-chase/src/ai.js`).
- All tuning numbers go in one `config.js`, with units.

## Loop

- Fixed 60 Hz steps with an accumulator; cap a frame at 0.1 s so a
  background tab doesn't come back to a burst of steps.
- One-shot inputs (jump, swing) last exactly one step, then clear.
- Pause while a phone is held upright.

## Phones

All in `screen.js`, identical in `tiny-atelier`, `atelier-room` and
`pet-chase`.

- Fullscreen and landscape lock only work when the finger lifts
  (`pointerup`), not when it touches down. Ask again on later lifts, in
  case the player left fullscreen.
- iPhone Safari can't do either. The manifest gives fullscreen when the
  page is opened from the home screen; tell the player.
- Fixed view height (540), width from 960 to 1280 by screen shape, then
  scale the canvas with CSS. Lay out the UI again on every resize.
- Convert pointer positions through the canvas rectangle.

## Touch controls

See `pet-chase/src/band.js` and `input.js`.

- Put buttons in a band below the level, so thumbs never cover the game.
- Track each finger by `pointerId`: walk and jump together must work.
- Hit areas are much bigger than the drawn button.
- Let a thumb slide between left and right; release everything on `blur`
  and `pointercancel`.

## Art and levels

- Pixel art: `TextureSource.defaultOptions.scaleMode = 'nearest'`,
  `antialias: false`, `roundPixels: true`; round the camera position.
- Start with `Graphics` placeholders and get the feel right before art.
- Pack frames into spritesheets, with a JSON list of animations.
- Levels are Tiled maps. Small loaders were enough: `hub/src/hub/map.js`
  (tiles, doors) and `atelier-room/src/room.js` (object layers).
- Depth in a top-down map: set `zIndex` from the feet position.
- Anything that scrolls must be drawn for the widest view, not the current one.

## Tooling

- Expose `globalThis.__PIXI_APP__` for PixiJS DevTools and
  `globalThis.__game` for the console and tests.
- `H` shows the hitboxes.
- Vite `base: './'` makes a build work from any sub-path;
  `target: 'es2022'` allows top-level `await`.
