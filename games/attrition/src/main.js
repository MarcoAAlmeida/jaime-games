// Attrition: a seeded desert map seen from above, with the tactical screen
// over it (src/screen.js). The gestures and compass are slice 0's.
//   ?debug                   the slice 0 readout (seed, fps, tiles, timings), and tap to drop a crater
//   ?seed=<digits or text>   the same seed always gives the same map
//   ?size=<metres>           the square map's width (default 10240: 10 km, 40 tiles)
//   ?cell=<metres>           the distance between height samples (default 8)
//   ?play=sandbox|match      straight into the game, past the splash, this once (then the address drops it)
//   ?ai=easy|normal|hard     the AI's difficulty in a match (default normal)
//   ?room=<id>               a match between two people, in that room (rooms/src/attrition.ts): the
//                            link MATCH → INVITE makes; whoever opens it second takes the other seat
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
import { NATIONS, myNation, setNation, forceNation, paint } from './nation.js'
import { connect, newRoomId, matchUrl } from './net.js'
import { renderSVG } from 'uqr'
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

// a match between people: the room is joined at once, while the map is made; the screen waits for
// the room's first word, which says which seat (and so which sector and nation) is yours
const $ = id => document.getElementById(id)
const CREATE = 'attrition.create' // the match INVITE is opening: its nation and clocks, for the room's creator
let room = /^[\w-]{6,32}$/.test(params.get('room') || '') ? params.get('room') : null
let link = null, first = null, onRoom = null
const leave = () => { location.search = `seed=${encodeURIComponent(seedText)}` }
if (room) {
  link = connect(room, {
    onState: s => { if (!first) { first = s; whenReady() } onRoom?.(s) },
    onLink: on => window.attrition?.screen.link(on),
  })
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
if (debug || chosen || room) splash.hidden = true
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
let made = null
worker.onmessage = ({ data }) => { worker.terminate(); made = data; whenReady() }
function whenReady() {
  if (!made || (room && !first)) return
  if (room && !first.game) { // the match has its two players already: the splash, with a word on it
    link.close(); link = null; room = null
    history.replaceState(null, '', `${location.pathname}?seed=${encodeURIComponent(seedText)}`)
    splash.hidden = false
    build(made)
    $('splashNote').textContent = 'That match already has its two players. Play here, or start one of your own.'
    return
  }
  if (room) forceNation(first.game.nation)
  build(made)
}
function build(terrain) {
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
  screen = makeScreen({ scene, canvas, camera, terrain, ground, seed: seedFrom(seedText), side: room ? first.game.side : 1, net: link })
  hud.hidden = !debug // the readout stays only with ?debug, once the map is made
  // the splash's choices, now that there is a map to show
  const home = () => camera.flyTo({ x: 0, z: 0, radius: camera.limits.far * 0.55 })
  const play = (mode, ai) => { setChoice({ mode, ai }); splash.hidden = true } // kept for the tab, so SAME MAP and NEW MAP play the same way
  tour = makeTutorial({ camera, scene, onDone: () => { play('sandbox'); home() } })
  document.getElementById('tutorialBtn').onclick = () => { splash.hidden = true; tour.start() }
  screen.hooks.tutorial = back => tour.start(back) // Help's REPLAY THE TUTORIAL: back to the match after
  document.getElementById('sandboxBtn').onclick = () => play('sandbox')
  document.getElementById('matchBtn').onclick = () => { $('levels').hidden = false; $('duelRow').hidden = false }
  // against a person: a new room, opened by you with your nation and clocks; then the link to send
  let orders = 30
  $('duelClock').onclick = e => {
    const b = e.target.closest('[data-orders]'); if (!b) return
    orders = Number(b.dataset.orders)
    for (const x of $('duelClock').children) x.setAttribute('aria-checked', String(x === b))
  }
  $('inviteBtn').onclick = () => {
    const id = newRoomId()
    try { sessionStorage.setItem(CREATE, JSON.stringify({ room: id, nation: myNation().id, settings: { orders } })) } catch { }
    location.search = `seed=${encodeURIComponent(seedText)}&room=${id}`
  }
  if (room) {
    onRoom = s => roomState(s, screen)
    roomState(first, screen)
  }
  document.querySelectorAll('#levels [data-level]').forEach(b => { b.onclick = () => play('match', b.dataset.level) })
  for (const id of ['tutorialBtn', 'sandboxBtn', 'matchBtn', 'inviteBtn']) document.getElementById(id).disabled = false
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

// ---------- a match between people: what the room says, beyond the screen's part ----------
let created = false
function roomState(s, screen) {
  const g = s.game
  if (!g) return
  // you opened this room from INVITE: set it up, once
  if (!g.created && s.you === 0 && !created) {
    let ask = null
    try { ask = JSON.parse(sessionStorage.getItem(CREATE)) } catch { }
    if (ask?.room === room) { created = true; link.send({ type: 'create', nation: ask.nation, settings: ask.settings, seed: seedFrom(seedText) }) }
  }
  if (g.created) try { sessionStorage.removeItem(CREATE) } catch { }
  // the match's map is the creator's: a link edited by hand gets it back
  if (g.created && g.seed !== seedFrom(seedText) && g.seed < 1e9) { location.search = `seed=${g.seed}&room=${room}`; return }
  if (g.nation && g.nation !== myNation().id) { forceNation(g.nation); screen.recolour() }
  // waiting for the other player: the invitation (theirs too, the moment before the room seats them)
  const share = $('share')
  share.hidden = g.phase !== 'waiting'
  if (!share.hidden && !share.dataset.done) {
    share.dataset.done = '1'
    const url = matchUrl(room, seedText)
    $('shareLink').value = url
    $('qr').innerHTML = s.you === 0 ? renderSVG(url, { border: 2 }) : ''
    if (s.you !== 0) $('shareNote').textContent = 'Opening the match…'
    $('shareBtn').hidden = typeof navigator.share !== 'function' || s.you !== 0
    $('copyBtn').hidden = s.you !== 0
    $('copyBtn').onclick = async () => { try { await navigator.clipboard.writeText(url); $('copyBtn').textContent = 'COPIED ✓' } catch { $('shareLink').select() } }
    $('shareBtn').onclick = () => navigator.share({ title: 'Attrition', text: 'A match of Attrition?', url }).catch(() => { })
    $('leaveBtn').onclick = leave
  }
  screen.room(s)
}
