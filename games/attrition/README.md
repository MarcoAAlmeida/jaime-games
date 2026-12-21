# Attrition

Turn-based artillery on a desert front you can scar. The concept and the
plan are in [concepts/attrition/README.md](../../concepts/attrition/README.md).

## Slice 0: the desert sandbox

A seeded desert seen from above: pan, zoom, tap to drop a crater. The corner
shows the seed, the frame rate, the map size, the chunks and the triangles,
to find the largest map a phone pans smoothly.

- `?seed=` digits or any text; the same seed always gives the same map (kept in the address).
- `?size=` the map's width in metres, in whole chunks (default 8192, 8 km).
- `?cell=` metres between height samples (default 8).

| File | What |
| --- | --- |
| `src/terrain.js` | the heightmap from the seed (hills, ridges, dunes, one dry riverbed), craters, colours; no Babylon, so it can run in a worker or on the server |
| `src/chunks.js` | the terrain on screen: flat-shaded chunks of 32×32 cells; a crater rebuilds only the chunks it touches |
| `src/camera.js` | the camera from above, tilt following zoom within limits; pan, pinch, wheel, tap |
| `src/main.js` | the page: engine, lights, the corner readout, the URL parameters |
| `scripts/check.mjs` | runs with `npm test`: same seed, same map; a crater digs and scorches |

`npm run dev -w games/attrition` serves it on port 5176, also to phones on
the local network.
