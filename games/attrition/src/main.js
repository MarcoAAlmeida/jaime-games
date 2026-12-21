// Attrition, slice 0: the desert sandbox. A seeded map seen from above;
// pan, zoom, and tap to drop a crater. The corner shows the seed and the
// frame rate, to measure the largest map a phone pans smoothly.
//   ?seed=<digits or text>   the same seed always gives the same map
//   ?size=<metres>           the map's width (default 8192: 8 km, measured smooth on a phone)
//   ?cell=<metres>           the distance between height samples (default 8)
import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { makeTerrain, seedFrom, crater } from './terrain.js'
import { makeChunks, CHUNK } from './chunks.js'
import { makeCamera } from './camera.js'

const params = new URLSearchParams(location.search)
const seedText = params.get('seed') || String(Math.floor(Math.random() * 1e6))
const cell = Math.min(32, Math.max(2, Number(params.get('cell')) || 8))
const step = cell * CHUNK // the map grows by whole chunks
const size = Math.min(32768, Math.max(step, Math.round((Number(params.get('size')) || 8192) / step) * step))
// Keep the seed in the address, so a reload or a shared link shows the same map.
if (params.get('seed') !== seedText) {
  params.set('seed', seedText)
  history.replaceState(null, '', `${location.pathname}?${params}`)
}

const canvas = document.getElementById('map')
const engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false, powerPreference: 'high-performance' }, false)
engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2))
const scene = new Scene(engine)
scene.clearColor = new Color4(0.91, 0.82, 0.65, 1)
scene.skipPointerMovePicking = true
scene.fogMode = Scene.FOGMODE_LINEAR
scene.fogColor = new Color3(0.91, 0.82, 0.65)
scene.fogStart = size * 1.2
scene.fogEnd = size * 2.6

const sky = new HemisphericLight('sky', new Vector3(0, 1, 0), scene)
sky.intensity = 0.38
sky.diffuse = new Color3(1, 0.96, 0.88)
sky.groundColor = new Color3(0.45, 0.33, 0.25)
const sun = new DirectionalLight('sun', new Vector3(-0.85, -0.55, 0.4), scene) // low, so slopes read
sun.intensity = 1.05
sun.diffuse = new Color3(1, 0.93, 0.8)

const material = new StandardMaterial('ground', scene)
material.specularColor = new Color3(0, 0, 0)
material.diffuseColor = new Color3(1, 1, 1)

const started = performance.now()
const terrain = makeTerrain(seedFrom(seedText), size, cell)
const chunks = makeChunks(scene, terrain, material)
const built = Math.round(performance.now() - started)
material.freeze()

let craters = 0
makeCamera(scene, canvas, terrain, (x, z) => {
  chunks.rebuild(crater(terrain, x, z))
  craters++
})

const hud = document.getElementById('hud')
const km = size >= 10000 ? `${(size / 1000).toFixed(1)} km` : `${size} m`
function drawHud() {
  hud.innerHTML = `seed ${seedText}  ·  ${Math.round(engine.getFps())} fps\n`
    + `${km} · ${cell} m cells · ${chunks.count} chunks · ${Math.round(chunks.triangles / 1000)}k tris\n`
    + `built in ${built} ms · ${craters} craters\n`
    + '<span class="hint">drag to pan · pinch or wheel to zoom · tap for a crater</span>'
}
drawHud()
setInterval(drawHud, 500)

engine.runRenderLoop(() => scene.render())
addEventListener('resize', () => engine.resize())
// for the smoke test and for measuring from the console
window.attrition = { scene, terrain, chunks }
