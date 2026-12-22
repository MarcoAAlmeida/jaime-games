# Attrition

Turn-based artillery on a desert front you can scar. The concept and the
plan are in [concepts/attrition/README.md](../../concepts/attrition/README.md).

## Now: the tactical screen on the desert

A seeded desert seen from above, full screen, with slice 0's gestures (pan,
pinch, twist to turn, two-finger tilt, the compass) and the tactical screen
over it. A turn runs aim, resolve, report: the aiming dock opens only while
you aim; then the panels close, the view pulls back and the shells fly, played
back fast, with a shell camera; then the damage report opens. Until slice 1
the shot is a stand-in (a plain arc, no wind) and so is the opponent.

On a phone held sideways, the first touch goes full screen; installed to the
home screen (the manifest), it starts full screen. iPhone Safari can't, so it
gets a one-time hint to add it to the home screen. On a desktop, F toggles it.

- `?seed=` digits or any text; the same seed always gives the same map (kept in the address).
- `?size=` the square map's width in metres, in whole tiles of 32 cells (default 10240, 10 km, 40 tiles; capped by the GPU's largest texture, 64 km on most).
- `?cell=` metres between height samples (default 8).
- `?debug` slice 0's readout (seed, frame rate, tiles, triangles, timings), and a tap drops a crater.

| File | What |
| --- | --- |
| `src/terrain.js` | the heightmap from the seed (hills, ridges, dunes, one dry riverbed) and craters; no Babylon, so it runs in the worker and can run on the server |
| `src/worker.js` | makes the map off the main thread and hands the arrays over |
| `src/ground.js` | the terrain on screen: heights and marks as GPU textures; one 32×32 grid reused as tiles, fine near the camera and coarser far away (a quadtree), stitched where sizes meet; flat shading and colours in the shader; a crater uploads only its patch |
| `src/camera.js` | the camera from above, tilt following zoom within limits; pan, pinch, twist to turn, two-finger or right-drag tilt and turn, wheel, tap; `flyTo` for the preset views |
| `src/overlay.js` | on top of the map: a compass that turns with it (tap: north up), a ring under each finger, a label naming the gesture |
| `src/screen.js`, `src/screen.css` | the tactical screen: status, preset views, the aiming dock, the damage report, the shell camera, labels pinned to the ground, and the turn |
| `src/fullscreen.js` | full screen with no button |
| `src/main.js` | the page: engine, the debug readout, the URL parameters |
| `public/manifest.webmanifest` | installed to the home screen: full screen, landscape |
| `scripts/check.mjs` | runs with `npm run check`: same seed, same map; a crater digs and scorches |

`npm run dev -w games/attrition` serves it on port 5176, also to phones on
the local network.
