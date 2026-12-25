// Makes the map off the main thread, so the page stays responsive while a
// large one is built. The arrays are handed over, not copied.
import { makeTerrain } from './terrain.js'

self.onmessage = ({ data: { seed, size, cell } }) => {
  const started = performance.now()
  const t = makeTerrain(seed, size, cell)
  t.ms = Math.round(performance.now() - started)
  self.postMessage(t, [t.height.buffer, t.marks.buffer, t.level.buffer, t.tile.buffer])
}
