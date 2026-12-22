// The tactical screen: the map stays full screen, and a round runs
//   aim:     the battery panel is open, the round's timer runs
//   locked:  your order is in; the stand-in opponent takes a moment
//   resolve: the panels close and every shell flies (fast playback), with a large shell camera
//   report:  closing the shell camera, or its shell landing, opens the damage report; NEXT ROUND starts the next
// Your battery and buildings sit in the left third, the enemy in the right third.
// Each round the screen builds your side's view (src/controller.js), turns
// the battery panel into an order, and the round is resolved from the orders
// alone. Positions here are centred on the map (−half..half); the shared
// modules use map metres (0..size).
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { Viewport } from '@babylonjs/core/Maths/math.viewport.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder.js'
import { heightAt, random } from './terrain.js'
import { aimAt, miss } from './ballistics.js'
import { makeMatch, viewFor, resolveTurn, standIn, toOrder, CRATER } from './controller.js'

const TURN_SECONDS = 30
const TARGET_W = 160, TARGET_D = 100 // metres: the marked target's footprint, east-west and north-south
const RECENT = 3 // the last few impacts show their settings on the map
const HOLD = 1200 // ms the shell camera stays on the impact before the report opens

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]

export function makeScreen({ scene, canvas, camera, terrain, ground, seed }) {
  const size = terrain.size, half = size / 2
  const rnd = random(seed ^ 0x5eed)
  const groundY = (x, z) => heightAt(terrain, Math.min(size, Math.max(0, x + half)), Math.min(size, Math.max(0, z + half)))
  const at = (x, z, up = 0) => new Vector3(x, groundY(x, z) + up, z)
  const toMap = p => ({ x: p.x + half, z: p.z + half }), fromMap = p => ({ x: p.x - half, z: p.z - half })
  const km = m => m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`

  // ---------- things on the map ----------
  const mat = (hex) => { const m = new StandardMaterial(hex, scene); m.disableLighting = true; m.emissiveColor = Color3.FromHexString(hex); return m }
  const box = (x, z, w, d, h, m) => { const b = CreateBox('b', { width: w, depth: d, height: h }, scene); b.position = at(x, z, h / 2); b.material = m; return b }
  const own = mat('#9cc3d9'), enemy = mat('#d6313b')
  const s = size
  const gun = { name: 'Battery', x: -0.36 * s, z: -0.02 * s }
  const mine = [
    { name: 'Fuel depot F1', tag: 'F1', x: -0.42 * s, z: 0.09 * s },
    { name: 'Fuel depot F2', tag: 'F2', x: -0.28 * s, z: 0.11 * s },
    { name: 'Barracks B', tag: 'B', x: -0.43 * s, z: -0.13 * s },
  ]
  box(gun.x, gun.z, 60, 60, 22, own)
  mine.forEach(b => { b.mesh = box(b.x, b.z, 160, 100, 40, own) })
  const target = { x: 0, z: 0, mesh: box(0, 0, TARGET_W, TARGET_D, 14, enemy) }
  function newTarget() {
    target.x = (0.22 + rnd() * 0.22) * s; target.z = (rnd() - 0.5) * 0.6 * s
    target.mesh.position = at(target.x, target.z, 7); target.mesh.isVisible = true
    pins.target.move(target.x, target.z)
    drawIntel(); showTarget()
  }
  // the sector borders, draped over the ground
  for (const x of [-s / 6, s / 6]) {
    const pts = []
    for (let z = -half; z <= half; z += terrain.cell * 4) pts.push(at(x, z, 3))
    CreateLines('border', { points: pts }, scene).color = Color3.FromHexString('#16110f')
  }

  // ---------- labels pinned to the ground (HTML, placed every frame) ----------
  const layer = $('#pins'), list = []
  function pin(x, z, html, cls = 'pin') {
    const el = document.createElement('div'); el.className = cls; el.innerHTML = html; layer.append(el)
    const p = { el, pos: at(x, z, 2), move(nx, nz) { p.pos = at(nx, nz, 2) } }
    list.push(p); return p
  }
  const pins = {
    gun: pin(gun.x, gun.z, '<span class="tag b">BATTERY</span>'),
    target: pin(0, 0, '<span class="tag r">TARGET</span>'),
  }
  mine.forEach(b => { b.pin = pin(b.x, b.z, `<span class="tag b">${b.tag}</span>`) })
  pin(-s / 3, 0.37 * s, '<span class="tag sector">YOUR SECTOR</span>')
  pin(0, 0.37 * s, '<span class="tag sector">NO MAN’S LAND</span>')
  pin(s / 3, 0.37 * s, '<span class="tag k sector">ENEMY SECTOR · HIDDEN</span>')
  const vp = new Viewport(0, 0, 1, 1), m = new Matrix()
  scene.onAfterRenderObservable.add(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    camera.getViewMatrix().multiplyToRef(camera.getProjectionMatrix(), m)
    const g = vp.toGlobal(w, h)
    for (const p of list) {
      const q = Vector3.Project(p.pos, Matrix.IdentityReadOnly, m, g)
      const show = q.z > 0 && q.z < 1 && q.x > -50 && q.x < w + 50 && q.y > -50 && q.y < h + 50
      p.el.style.display = show ? '' : 'none'
      if (show) p.el.style.translate = `${q.x}px ${q.y}px`
    }
  })

  // ---------- the match: your side (1) and the stand-in opponent (2) ----------
  const enemyGun = { x: (0.28 + rnd() * 0.14) * s, z: (rnd() - 0.5) * 0.6 * s } // hidden: never drawn
  const match = makeMatch({ seed, size, sides: [
    { id: 1, sector: { x0: 0, x1: size / 3 }, gun: toMap(gun), buildings: mine.map(b => ({ tag: b.tag, name: b.name, ...toMap(b) })) },
    { id: 2, sector: { x0: size * 2 / 3, x1: size }, gun: toMap(enemyGun), buildings: [] },
  ] })
  let myView = viewFor(match, 1, TURN_SECONDS * 1000)

  // ---------- wind, in the top band: the arrow turns with the map, as the compass does ----------
  const windEl = $('#wind'), windArrow = $('#wind svg'), windSpeed = $('#windSpeed')
  function showWind(w) {
    windSpeed.textContent = `${w.speed.toFixed(1)} m/s`
    windEl.title = `Wind ${w.speed.toFixed(1)} m/s, blowing toward ${w.dir}°`
  }
  let lastWindTurn = NaN
  scene.onBeforeRenderObservable.add(() => {
    const d = Math.round(((camera.alpha + Math.PI / 2) * 180 / Math.PI + myView.wind.dir) * 10) / 10
    if (d !== lastWindTurn) { lastWindTurn = d; windArrow.style.rotate = `${d}deg` }
  })
  showWind(myView.wind)

  // ---------- the centre button, beside the compass: the whole map in view ----------
  const { far } = camera.limits
  const centre = ms => camera.flyTo({ x: 0, z: 0, radius: far, ms })
  $('#centreBtn').onclick = () => centre()

  // ---------- the battery panel ----------
  const panel = $('#battery')
  function showTarget() {
    const d = Math.hypot(target.x - gun.x, target.z - gun.z)
    $('#tgt').textContent = `Marked target · ${km(d)}`
    $('#tgt').classList.add('set')
  }
  $('#crew').textContent = 'Not yet: you aim the gun yourself'
  $('#bracket').textContent = '–'
  $('#overrideBtn').setAttribute('aria-pressed', 'true'); $('#overrideBtn').textContent = 'ON'; $('#overrideBtn').disabled = true
  $('#sliders').hidden = false
  $('[data-mode="shoot-and-move"]').disabled = true

  // the override: sliders, steps of 0.01 and 0.1, or an exact value typed in, as on a firing table
  const aim = { az: 90, el: 38, ch: 70 }
  const LIMIT = { az: [0, 360], el: [1, 85], ch: [5, 100] }
  const fmt = { az: v => v.toFixed(2).padStart(6, '0'), el: v => v.toFixed(2), ch: v => v.toFixed(2) }
  const keep = (k, v) => { // within the limits (azimuth goes round), to a hundredth
    const [lo, hi] = LIMIT[k]
    return Math.round((k === 'az' ? ((v % 360) + 360) % 360 : Math.min(hi, Math.max(lo, v))) * 100) / 100
  }
  const sliders = $$('#battery input[type=range]')
  const exact = k => $(`#battery input.exact[data-k=${k}]`)
  function paint(i) {
    i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%')
    const e = exact(i.dataset.k)
    if (document.activeElement !== e) e.value = fmt[i.dataset.k](+i.value)
  }
  sliders.forEach(i => { i.oninput = () => { aim[i.dataset.k] = +i.value; paint(i) } })
  function setAim(a) { Object.assign(aim, a); sliders.forEach(i => { i.value = aim[i.dataset.k]; paint(i) }) }
  $$('#battery input.exact').forEach(e => {
    const k = e.dataset.k
    e.onfocus = () => { panel.classList.add('typing'); e.select() }
    e.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === 'Escape') { if (ev.key === 'Escape') e.value = fmt[k](aim[k]); e.blur() } }
    e.onblur = () => {
      panel.classList.remove('typing')
      const v = parseFloat(e.value.replace(',', '.'))
      if (Number.isFinite(v)) setAim({ [k]: keep(k, v) })
      e.value = fmt[k](aim[k])
    }
  })
  // − and + step by 0.01, −− and ++ by 0.1; hold one down and it repeats
  $$('#battery .step').forEach(btn => {
    const k = btn.dataset.k, by = +btn.dataset.by
    let wait = 0, again = 0
    const nudge = () => setAim({ [k]: keep(k, aim[k] + by) })
    const stop = () => { clearTimeout(wait); clearInterval(again) }
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); nudge(); stop()
      wait = setTimeout(() => { again = setInterval(nudge, 70) }, 400)
    })
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop)
    btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nudge() } })
  })
  const orderNow = () => toOrder({ az: aim.az, el: aim.el, charge: aim.ch })
  const settings = o => `${fmt.az(o.az)}° · ${fmt.el(o.el)}° · ${fmt.ch(o.charge)}%`

  // ---------- one panel per detected structure ----------
  function drawIntel() {
    $('#intel').innerHTML = `<div class="card glass aimed" data-augmented-ui="tl-clip border">
      <div class="head"><span>MARKED TARGET</span><span class="k">STANDING</span></div>
      <p>A practice target, ${km(Math.hypot(target.x - gun.x, target.z - gun.z))} from your battery.</p>
      <button data-fly>SHOW IT</button></div>`
  }
  $('#intel').addEventListener('click', e => {
    if (e.target.closest('[data-fly]')) camera.flyTo({ x: target.x, z: target.z, radius: 0.35 * s })
  })

  { // a first aim that lands short and a little right of the target, to walk in from
    newTarget()
    const a = aimAt(toMap(gun), toMap(target), 38)
    setAim({ az: Math.round(a.az * 2) / 2 + 1.5, el: 38, ch: Math.round(a.charge * Math.sqrt(0.92)) })
  }

  // ---------- the shell camera: large, only while shells fly ----------
  const shellCam = new FreeCamera('shell', at(0, 0, 400), scene)
  shellCam.minZ = 2; shellCam.maxZ = size * 4; shellCam.fov = 0.9
  let camOn = false
  function placeShellView() {
    if (!camOn) return
    const r = $('#shellView').getBoundingClientRect(), w = canvas.clientWidth, h = canvas.clientHeight
    shellCam.viewport = new Viewport(r.left / w, 1 - r.bottom / h, r.width / w, r.height / h)
  }
  function shellCamera(on) {
    camOn = on; $('#shell').hidden = !on
    layer.hidden = on // the labels belong to the map, not to the shell's view
    scene.activeCameras = on ? [camera, shellCam] : [camera]
    scene.cameraToUseForPointers = camera
    placeShellView()
  }
  // dismissing it lands every shell now and opens the damage report
  $('#shellClose').onclick = () => { if (flights.length) finish(true); else toReport() }
  shellCamera(false)

  // ---------- the round ----------
  let phase = 'aim', turn = 1, secs = TURN_SECONDS, flights = [], holding = 0
  const PHASE = { aim: 'ORDERS', locked: 'ORDER IN', resolve: 'SHELLS IN FLIGHT', report: 'DAMAGE REPORT' }
  const report = $('#report')
  const pill = t => { $('#pill').textContent = t; $('#pill').hidden = !t }
  const openPanel = on => { panel.classList.toggle('closed', !on); $('#aimBtn').hidden = on || phase !== 'aim' }
  const openReport = on => { report.classList.toggle('closed', !on); $('#reportBtn').hidden = on || phase === 'resolve' }
  function setPhase(p) {
    phase = p
    $('#phase').textContent = PHASE[p]
    openPanel(p === 'aim')
    $('#intel').hidden = p === 'resolve'
    $('#nextBtn').hidden = p !== 'report'
    if (p === 'aim') {
      secs = TURN_SECONDS; pill(''); openReport(false); shellCamera(false)
      myView = viewFor(match, 1, secs * 1000) // the screen is your side's controller: it reads your view…
      showWind(myView.wind)
    }
    if (p === 'locked') { pill('ORDER IN · WAITING FOR THE OPPONENT'); openReport(false); setTimeout(() => setPhase('resolve'), 1200) }
    if (p === 'resolve') { pill(''); openReport(false); launch() }
    if (p === 'report') { pill(''); shellCamera(false); openReport(true) }
  }
  $('#fireBtn').onclick = () => phase === 'aim' && setPhase('locked')
  $('#aimHide').onclick = () => openPanel(false)
  $('#aimBtn').onclick = () => openPanel(true)
  $('#reportBtn').onclick = () => openReport(true)
  $('#report .band').onclick = () => openReport(false)
  $('#nextBtn').onclick = () => { turn++; $('#turnN').textContent = turn; setPhase('aim') }
  setInterval(() => {
    if (phase !== 'aim') { $('#clock').textContent = '–:––'; return }
    secs = Math.max(0, secs - 1)
    $('#clock').textContent = '0:' + String(secs).padStart(2, '0')
    if (!secs) setPhase('locked') // out of time: the order stands as it is
  }, 1000)

  const shellMat = mat('#feb168'), trackColor = Color3.FromHexString('#feb168')
  const pts = track => track.map(([x, y, z]) => new Vector3(x - half, y, z - half))
  // a hit: the blast reaches the target's footprint
  const judge = (side, impact) => {
    if (side !== 1) return null
    const dx = Math.max(0, Math.abs(impact.x - half - target.x) - TARGET_W / 2), dz = Math.max(0, Math.abs(impact.z - half - target.z) - TARGET_D / 2)
    return Math.hypot(dx, dz) <= CRATER.radius ? 'hit:target' : null
  }
  let turnResult = null, landed = null
  function launch() {
    // …and turns the panel into its order; the stand-in answers from its own view
    const orders = { 1: orderNow(), 2: standIn(viewFor(match, 2), rnd) }
    turnResult = resolveTurn(match, terrain, orders, judge)
    const mineShot = turnResult.shots.find(x => x.side === 1)
    const shell = CreateSphere('shell', { diameter: 40 }, scene); shell.material = shellMat
    const path = pts(mineShot.track)
    CreateLines('track', { points: path }, scene).color = trackColor
    flights = [{ pts: path, playback: mineShot.playback, shell, t: 0, shot: mineShot }]
    $('#camShot').textContent = mineShot.n
    shellCamera(true)
  }
  scene.onBeforeRenderObservable.add(() => {
    placeShellView()
    const f = flights[0]
    if (!f) return
    f.t = Math.min(1, f.t + scene.getEngine().getDeltaTime() / 1000 / f.playback)
    const n = f.pts.length - 1, i = f.t * n, k = Math.floor(i)
    const p = Vector3.Lerp(f.pts[k], f.pts[Math.min(n, k + 1)], i - k), ahead = f.pts[Math.min(n, k + 6)]
    f.shell.position = p
    const back = ahead.subtract(p)
    if (back.lengthSquared() > 1e-6) {
      back.normalize()
      shellCam.position = p.subtract(back.scale(260)).add(new Vector3(0, 60, 0))
      shellCam.setTarget(ahead)
    }
    if (f.t < 1) return
    finish()
  })
  // every shell has landed (or the camera was dismissed): the craters, then the report
  function finish(now = false) {
    const f = flights[0]
    flights = []
    if (f) { f.shell.dispose(); land(f.shot) }
    clearTimeout(holding)
    holding = setTimeout(toReport, now ? 0 : HOLD)
  }
  function toReport() { clearTimeout(holding); if (phase === 'resolve') setPhase('report') }

  const pinsShot = []
  function land(shot) {
    if (landed === shot) return
    landed = shot
    for (const range of turnResult.dug) ground.update(range) // every crater of the round appears as the shells land
    const record = match.sides[0].shots.find(x => x.n === shot.n)
    const hit = record.result === 'hit:target'
    let told
    if (!shot.impact) told = 'lost off the map.'
    else if (hit) told = 'hit. The marked target is destroyed; a new one is marked.'
    else {
      const m = miss(toMap(gun), toMap(target), shot.impact)
      told = `${Math.round(Math.abs(m.long))} m ${m.long > 0 ? 'long' : 'short'}, ${Math.round(Math.abs(m.right))} m ${m.right > 0 ? 'right' : 'left'}.`
    }
    if (shot.impact) {
      const c = fromMap(shot.impact)
      pinsShot.push(pin(c.x, c.z, `<span><i>${shot.n}</i></span><em>${settings(shot.order)}</em>`, `pin hitmark recent${hit ? ' hit' : ''}`))
      pinsShot.slice(0, -RECENT).forEach(p => p.el.classList.remove('recent'))
    }
    const w = turnResult.wind
    const flew = `${Math.round(shot.seconds)} s in the air, wind ${w.speed.toFixed(1)} m/s.`
    $('#note').textContent = `Shot ${shot.n} (${settings(shot.order)}): ${told}`
    // theirs lands too; under fog you see only the crater
    const theirs = match.sides[0].incoming.filter(x => x.turn === record.turn)
    const li = (n, text, cls = '') => `<li class="${cls}" data-augmented-ui="tl-clip"><span>${n}</span><span>${text}</span></li>`
    $('#bdr').innerHTML = li(String(shot.n).padStart(2, '0'), `Your shot, ${settings(shot.order)}: ${told[0].toUpperCase() + told.slice(1)} ${flew}`, hit ? 'hit' : '')
      + theirs.map(x => {
        const near = mine.map(b => ({ b, d: Math.hypot(x.impact.x - half - b.x, x.impact.z - half - b.z) })).sort((a, b) => a.d - b.d)[0]
        return li('!!', `Incoming: a crater ${Math.round(near.d)} m from ${near.b.tag}. Nothing lost.`)
      }).join('')
    $('#bdrTurn').textContent = turn
    if (hit) { target.mesh.isVisible = false; setTimeout(newTarget, 50) }
  }

  $('#sector').innerHTML = [gun, ...mine].map(b => `<li><span>${b.name}</span><span class="m">STANDING</span></li>`).join('')
  setPhase('aim')
  centre(1)
}
