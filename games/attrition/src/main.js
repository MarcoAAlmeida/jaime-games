// Attrition, slice 0: the desert sandbox. A seeded map seen from above;
// pan, zoom, and tap to drop a crater. The corner shows the seed and the
// frame rate, to measure the largest map a phone pans smoothly.
//   ?seed=<digits or text>   the same seed always gives the same map
//   ?size=<metres>           the map's width (default 8192: 8 km, measured smooth on a phone)
//   ?cell=<metres>           the distance between height samples (default 8)
// The map is made in a worker (src/worker.js) and drawn by src/ground.js.
import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { Color4 } from '@babylonjs/core/Maths/math.color.js'
import { seedFrom, crater } from './terrain.js'
import { makeGround, TILE } from './ground.js'
import { makeCamera } from './camera.js'
import { makeOverlay } from './overlay.js'

// each item kept on one line when the hint wraps
const HINT = ['drag: pan', 'pinch: zoom', 'twist: turn', '2 fingers ↕: tilt', 'tap: crater', 'compass: north']
  .map(h => h.replaceAll(' ', '\u00a0')).join(' · ')

const params = new URLSearchParams(location.search)
const seedText = params.get('seed') || String(Math.floor(Math.random() * 1e6))
const cell = Math.min(32, Math.max(2, Number(params.get('cell')) || 8))
// Keep the seed in the address, so a reload or a shared link shows the same map.
if (params.get('seed') !== seedText) {
  params.set('seed', seedText)
  history.replaceState(null, '', `${location.pathname}?${params}`)
}

const canvas = document.getElementById('map')
const hud = document.getElementById('hud')
const engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false, powerPreference: 'high-performance' }, false)
engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2))

// The heights are one texture, so the map can't have more samples per side
// than the GPU's largest texture.
const step = cell * TILE // the map grows by whole tiles
const most = Math.floor((engine.getCaps().maxTextureSize - 1) / TILE) * step
const asked = Number(params.get('size')) || 8192
const size = Math.min(most, Math.max(step, Math.round(asked / step) * step))

const scene = new Scene(engine)
scene.clearColor = new Color4(0.91, 0.82, 0.65, 1)
scene.skipPointerMovePicking = true

const km = size >= 10000 ? `${(size / 1000).toFixed(1)} km` : `${size} m`
hud.textContent = `seed ${seedText}\nmaking a ${km} map…`

const started = performance.now()
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
worker.postMessage({ seed: seedFrom(seedText), size, cell })
worker.onmessage = ({ data: terrain }) => {
  worker.terminate()
  let craters = 0
  let ground
  const camera = makeCamera(scene, canvas, terrain, (x, z) => {
    ground.update(crater(terrain, x, z))
    craters++
  })
  ground = makeGround(scene, camera, terrain)
  makeOverlay(camera)
  const ready = Math.round(performance.now() - started)
  const capped = size < Math.round(asked / step) * step ? ` (largest this GPU allows)` : ''

  function drawHud() {
    hud.innerHTML = `seed ${seedText}  ·  ${Math.round(engine.getFps())} fps\n`
      + `${km}${capped} · ${cell} m cells · ${ground.tiles} tiles · ${Math.round(ground.triangles / 1000)}k tris\n`
      + `made in ${terrain.ms} ms, ready in ${ready} ms · ${craters} craters\n`
      + `<span class="hint">${HINT}</span>`
  }
  drawHud()
  setInterval(drawHud, 500)
  engine.runRenderLoop(() => scene.render())
  // for the smoke test and for measuring from the console
  window.attrition = { scene, terrain, ground }
}
addEventListener('resize', () => engine.resize())
