# Attrition

Turn-based artillery on a desert front you can scar. The concept and the
plan are in [concepts/attrition/README.md](../../concepts/attrition/README.md).

## Slice 0: the desert sandbox

A seeded desert seen from above: pan, zoom, tap to drop a crater. The corner
shows the seed, the frame rate, the map size, the tiles and triangles drawn,
and how long the map took to make.

- `?seed=` digits or any text; the same seed always gives the same map (kept in the address).
- `?size=` the square map's width in metres, in whole tiles of 32 cells (default 10240, 10 km, 40 tiles; capped by the GPU's largest texture, 64 km on most).
- `?cell=` metres between height samples (default 8).

| File | What |
| --- | --- |
| `src/terrain.js` | the heightmap from the seed (hills, ridges, dunes, one dry riverbed) and craters; no Babylon, so it runs in the worker and can run on the server |
| `src/worker.js` | makes the map off the main thread and hands the arrays over |
| `src/ground.js` | the terrain on screen: heights and marks as GPU textures; one 32×32 grid reused as tiles, fine near the camera and coarser far away (a quadtree), stitched where sizes meet; flat shading and colours in the shader; a crater uploads only its patch |
| `src/camera.js` | the camera from above, tilt following zoom within limits; pan, pinch, twist to turn, two-finger or right-drag tilt and turn, wheel, tap |
| `src/overlay.js` | on top of the map: a compass that turns with it (tap: north up), a ring under each finger, a label naming the gesture |
| `src/main.js` | the page: engine, the corner readout, the URL parameters |
| `scripts/check.mjs` | runs with `npm test`: same seed, same map; a crater digs and scorches |

`npm run dev -w games/attrition` serves it on port 5176, also to phones on
the local network.

## Screen mock

`public/mock/index.html` (live at `/attrition/mock/`) is a throwaway mock of the
tactical screen: a full-screen map and a turn that runs aim, resolve, report.
It is one plain page that loads Babylon.js and augmented-ui from a CDN, kept
apart from the game's own code; slice 1 builds the real screen from it.
