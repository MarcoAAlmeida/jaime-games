// Attrition: a seeded desert map seen from above, with the tactical screen
// over it (src/screen.js). The gestures and compass are slice 0's.
//   ?debug                   the slice 0 readout (seed, fps, tiles, timings), and tap to drop a crater
//   ?seed=<digits or text>   the same seed always gives the same map
//   ?size=<metres>           the square map's width (default 10240: 10 km, 40 tiles)
//   ?cell=<metres>           the distance between height samples (default 8)
//   ?play=sandbox|match      straight into the game, past the splash, this once (then the address drops it)
//   ?ai=easy|normal|hard     the AI's difficulty in a match (default normal)
// What you picked on the splash is kept for the tab (sessionStorage, src/choice.js),
// not in the address: a reload shows the splash again; SAME MAP and NEW MAP skip it.
// The splash covers the map while it is made, then offers the tutorial
// (src/tutorial.js), the sandbox (the enemy holds its fire) and a match
// against the built-in AI (src/ai.js) at a difficulty.
// The map is made in a worker (src/worker.js) and drawn by src/ground.js.
import { Engine } from '@babylonjs/core/Engines/engine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { Color4 } from '@babylonjs/core/Maths/math.color.js'
import { seedFrom, crater } from './terrain.js'
import { makeGround, TILE } from './ground.js'
import { makeCamera } from './camera.js'
import { makeOverlay } from './overlay.js'
import { makeScreen } from './screen.js'
import { autoFullscreen } from './fullscreen.js'
import { makeTutorial } from './tutorial.js'
import { startChoice, setChoice } from './choice.js'
import { NATIONS, myNation, setNation, paint } from './nation.js'
import { unlock, ctx as audioCtx } from './sound.js' // mute and the volumes are in Help (src/dossiers.js)
import 'augmented-ui/augmented-ui.min.css'
import '@fontsource/chakra-petch/500.css'
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/600.css'
import '@fontsource/jetbrains-mono/700.css'
import './screen.css'

// each item kept on one line when the hint wraps
const HINT = ['drag: pan', 'pinch: zoom', 'twist: turn', '2 fingers ↕: tilt', 'tap: crater', 'compass: north']
  .map(h => h.replaceAll(' ', '\u00a0')).join(' · ')

const params = new URLSearchParams(location.search)
const seedText = params.get('seed') || String(Math.floor(Math.random() * 1e6))
const cell = Math.min(32, Math.max(2, Number(params.get('cell')) || 8))
const chosen = startChoice(params) // ?play= this once, or SAME MAP / NEW MAP carrying the last pick
// Keep the seed in the address, so a reload or a shared link shows the same map (and not ?play=, which would skip the splash for good).
if (params.get('seed') !== seedText || params.has('play') || params.has('ai')) {
  params.set('seed', seedText); params.delete('play'); params.delete('ai')
  history.replaceState(null, '', `${location.pathname}?${params}`)
}

const canvas = document.getElementById('map')
const hud = document.getElementById('hud')
const debug = params.has('debug')
const splash = document.getElementById('splash')
// your nation, picked on the splash and remembered: its colours go into the page before anything is drawn
paint()
const nations = document.getElementById('nations')
const drawNations = () => {
  nations.innerHTML = Object.values(NATIONS).map(n => `<button role="radio" data-nation="${n.id}" aria-checked="${n.id === myNation().id}">${n.emblem}<b>${n.name.replace(/^The /, '').toUpperCase()}</b><small>${n.about}</small></button>`).join('')
}
drawNations()
nations.onclick = e => { const b = e.target.closest('[data-nation]'); if (b) { setNation(b.dataset.nation); drawNations(); window.attrition?.screen.recolour() } }
if (debug || chosen) splash.hidden = true
// the first touch goes full screen (on a phone held sideways) and unlocks the sound
autoFullscreen(unlock)
const engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false, powerPreference: 'high-performance' }, false)
engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2))

// The heights are one texture, so the map can't have more samples per side
// than the GPU's largest texture.
const step = cell * TILE // the map grows by whole tiles
const most = Math.floor((engine.getCaps().maxTextureSize - 1) / TILE) * step
const asked = Number(params.get('size')) || 10240
const size = Math.min(most, Math.max(step, Math.round(asked / step) * step))

const scene = new Scene(engine)
scene.clearColor = new Color4(0.91, 0.82, 0.65, 1) // the desert haze, the same as the far fog
scene.skipPointerMovePicking = true

const km = size >= 10000 ? `${(size / 1000).toFixed(1)} km` : `${size} m`
hud.textContent = `seed ${seedText}\nmaking a ${km} map…`

const started = performance.now()
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
worker.postMessage({ seed: seedFrom(seedText), size, cell })
worker.onmessage = ({ data: terrain }) => {
  worker.terminate()
  let craters = 0
  let ground, screen, tour
  const camera = makeCamera(scene, canvas, terrain, (x, z) => {
    if (tour?.active || !splash.hidden) return // the tutorial and the splash leave the map's taps alone
    if (!debug) return screen?.tap(x, z) // a tap on the map is the screen's: a place, a target, a move
    ground.update(crater(terrain, x, z)) // in the debug sandbox it drops a crater
    craters++
  })
  // a long press on the map: a manual target (src/screen.js)
  camera.onLongPress = (x, z) => { if (!tour?.active && splash.hidden && !debug) screen?.longPress(x, z) }
  ground = makeGround(scene, camera, terrain)
  makeOverlay(camera)
  screen = makeScreen({ scene, canvas, camera, terrain, ground, seed: seedFrom(seedText) })
  hud.hidden = !debug // the readout stays only with ?debug, once the map is made
  // the splash's choices, now that there is a map to show
  const home = () => camera.flyTo({ x: 0, z: 0, radius: camera.limits.far * 0.55 })
  const play = (mode, ai) => { setChoice({ mode, ai }); splash.hidden = true } // kept for the tab, so SAME MAP and NEW MAP play the same way
  tour = makeTutorial({ camera, scene, onDone: () => { play('sandbox'); home() } })
  document.getElementById('tutorialBtn').onclick = () => { splash.hidden = true; tour.start() }
  screen.hooks.tutorial = back => tour.start(back) // Help's REPLAY THE TUTORIAL: back to the match after
  document.getElementById('sandboxBtn').onclick = () => play('sandbox')
  document.getElementById('matchBtn').onclick = () => { document.getElementById('levels').hidden = false }
  document.querySelectorAll('#levels [data-level]').forEach(b => { b.onclick = () => play('match', b.dataset.level) })
  for (const id of ['tutorialBtn', 'sandboxBtn', 'matchBtn']) document.getElementById(id).disabled = false
  document.getElementById('splashNote').textContent = `Map ${seedText} · ${km} across`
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
  window.attrition = { scene, terrain, ground, screen, tour, camera, audio: audioCtx }
}
addEventListener('resize', () => engine.resize())
