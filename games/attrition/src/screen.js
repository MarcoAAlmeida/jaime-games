// The tactical screen: the map stays full screen, and a round runs
//   setup:   before round 1, lay out your battery, barracks and fuel depots
//   aim:     the battery panel is open, the round's timer runs
//   locked:  your order is in; the stand-in opponent takes a moment
//   resolve: the panels close and every shell flies (fast playback), with a large shell camera
//   report:  closing the shell camera, or its shell landing, opens the damage report; NEXT ROUND starts the next
// Your sector is the left third, the enemy's the right third; its layout is
// hidden, from the seed. The map's thirds north to south are the segments.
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
import { aimAt, miss, windFor } from './ballistics.js'
import { sectorsFor, seededLayout, pieces, nameOf, whyNot, KINDS } from './layout.js'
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
  const ownMat = mat('#9cc3d9'), enemy = mat('#d6313b')
  const s = size
  // your sector: the pieces you lay out, starting from the seed's layout (src/layout.js)
  const sectors = sectorsFor(size)
  const start = seededLayout(seed, terrain, sectors[0])
  const own = pieces().map(p => {
    const c = fromMap(start[p.id]), k = KINDS[p.kind]
    const q = { ...p, ...nameOf(p), x: c.x, z: c.z }
    q.mesh = box(q.x, q.z, k.w, k.d, k.h, ownMat)
    return q
  })
  const gun = own[0]
  const mapped = () => own.map(q => ({ ...q, ...toMap(q) }))
  function place(q, x, z) { q.x = x; q.z = z; q.mesh.position = at(x, z, KINDS[q.kind].h / 2); q.pin.move(x, z) }
  // the enemy's, from the seed too, and hidden: never drawn
  const theirs = seededLayout(seed, terrain, sectors[1])
  const target = { x: 0, z: 0, mesh: box(0, 0, TARGET_W, TARGET_D, 14, enemy) }
  function newTarget() {
    target.x = (0.22 + rnd() * 0.22) * s; target.z = (rnd() - 0.5) * 0.6 * s
    target.mesh.position = at(target.x, target.z, 7); target.mesh.isVisible = true
    pins.target.move(target.x, target.z); pins.target.off = false
    drawIntel(); showTarget()
  }
  // the sector borders and the segments' edges, draped over the ground
  const drape = (pts, hex) => { CreateLines('border', { points: pts }, scene).color = Color3.FromHexString(hex) }
  const along = [], across = []
  for (let v = -half; v <= half; v += terrain.cell * 4) along.push(v)
  for (const x of [-s / 6, s / 6]) drape(along.map(z => at(x, z, 3)), '#16110f')
  for (const z of [-s / 6, s / 6]) drape(along.map(x => at(x, z, 3)), '#6b5a4c')

  // ---------- labels pinned to the ground (HTML, placed every frame) ----------
  const layer = $('#pins'), list = []
  function pin(x, z, html, cls = 'pin') {
    const el = document.createElement('div'); el.className = cls; el.innerHTML = html; layer.append(el)
    const p = { el, pos: at(x, z, 2), move(nx, nz) { p.pos = at(nx, nz, 2) } }
    list.push(p); return p
  }
  const pins = { target: pin(0, 0, '<span class="tag r">TARGET</span>') }
  pins.target.off = true; target.mesh.isVisible = false // the practice target shows once the match starts
  own.forEach(q => { q.pin = pin(q.x, q.z, `<span class="tag b">${q.tag}</span>`) })
  for (const [name, z] of [['NORTH', s / 3], ['CENTRE', 0], ['SOUTH', -s / 3]]) pin(-half + 0.04 * s, z, `<span class="tag k sector">${name}</span>`)
  pin(-s / 3, 0.37 * s, '<span class="tag sector">YOUR SECTOR</span>')
  pin(0, 0.37 * s, '<span class="tag sector">NO MAN’S LAND</span>')
  pin(s / 3, 0.37 * s, '<span class="tag k sector">ENEMY SECTOR · HIDDEN</span>')
  const vp = new Viewport(0, 0, 1, 1), m = new Matrix()
  scene.onAfterRenderObservable.add(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    camera.getViewMatrix().multiplyToRef(camera.getProjectionMatrix(), m)
    const g = vp.toGlobal(w, h)
    for (const p of list) {
      if (p.off) { p.el.style.display = 'none'; continue }
      const q = Vector3.Project(p.pos, Matrix.IdentityReadOnly, m, g)
      const show = q.z > 0 && q.z < 1 && q.x > -50 && q.x < w + 50 && q.y > -50 && q.y < h + 50
      p.el.style.display = show ? '' : 'none'
      if (show) p.el.style.translate = `${q.x}px ${q.y}px`
    }
  })

  // ---------- the match: your side (1) and the stand-in opponent (2), made when you start ----------
  let match = null, myView = { wind: windFor(seed, 1) }
  function begin() {
    match = makeMatch({ seed, size, sides: [
      { id: 1, sector: sectors[0], gun: toMap(gun), buildings: mapped().slice(1).map(q => ({ tag: q.tag, name: q.name, x: q.x, z: q.z })) },
      { id: 2, sector: sectors[1], gun: theirs.battery, buildings: pieces().slice(1).map(p => ({ ...nameOf(p), ...theirs[p.id] })) },
    ] })
    newTarget()
    const a = aimAt(toMap(gun), toMap(target), 38) // a first aim that lands short and a little right of the target, to walk in from
    setAim({ az: Math.round(a.az * 2) / 2 + 1.5, el: 38, ch: Math.round(a.charge * Math.sqrt(0.92)) })
    $('#sector').innerHTML = own.map(q => `<li><span>${q.name}</span><span class="m">STANDING</span></li>`).join('')
    setPhase('aim')
  }

  // ---------- setup: pick a piece, tap where it goes ----------
  let picked = gun
  const NOTE = $('#setupNote').textContent
  const say = (t, no = false) => { $('#setupNote').textContent = t || NOTE; $('#setupNote').classList.toggle('no', no) }
  function drawPieces() {
    $('#pieces').innerHTML = own.map(q => `<button role="radio" data-id="${q.id}" aria-checked="${q === picked}">${q.tag}</button>`).join('')
    own.forEach(q => q.pin.el.querySelector('.tag').classList.toggle('sel', q === picked && phase === 'setup'))
  }
  $('#pieces').onclick = e => {
    const b = e.target.closest('button'); if (!b) return
    picked = own.find(q => q.id === b.dataset.id); drawPieces(); say('')
    camera.flyTo({ x: picked.x, z: picked.z, radius: Math.max(camera.radius * 0.8, 0.25 * s) })
  }
  $('#startBtn').onclick = () => { drawPieces(); begin(); drawPieces() }
  function setupTap(c) {
    const near = own.find(q => q !== picked && Math.hypot(q.x - c.x, q.z - c.z) < 100)
    if (near) { picked = near; drawPieces(); say(''); return } // a tap on another piece picks it
    const why = whyNot(terrain, sectors[0], picked, c.x + half, c.z + half, mapped())
    if (why) return say(`${picked.name}: ${why}.`, true)
    place(picked, c.x, c.z)
    say(`${picked.name} moved. Pick another, or START.`)
  }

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
  let phase = 'setup', turn = 1, secs = TURN_SECONDS, flights = [], holding = 0
  const PHASE = { setup: 'SETUP', aim: 'ORDERS', locked: 'ORDER IN', resolve: 'SHELLS IN FLIGHT', report: 'DAMAGE REPORT' }
  const report = $('#report')
  const pill = t => { $('#pill').textContent = t; $('#pill').hidden = !t }
  const openPanel = on => { panel.classList.toggle('closed', !on); $('#aimBtn').hidden = on || phase !== 'aim' }
  const openReport = on => { report.classList.toggle('closed', !on); $('#reportBtn').hidden = on || phase === 'resolve' || phase === 'setup' }
  function setPhase(p) {
    phase = p
    $('#phase').textContent = PHASE[p]
    openPanel(p === 'aim')
    $('#setup').hidden = p !== 'setup'
    $('#intel').hidden = p === 'resolve' || p === 'setup'
    $('#nextBtn').hidden = p !== 'report'
    if (p === 'setup') { pill(''); openReport(false); drawPieces() }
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
        const near = own.map(b => ({ b, d: Math.hypot(x.impact.x - half - b.x, x.impact.z - half - b.z) })).sort((a, b) => a.d - b.d)[0]
        return li('!!', `Incoming: a crater ${Math.round(near.d)} m from ${near.b.tag}. Nothing lost.`)
      }).join('')
    $('#bdrTurn').textContent = turn
    if (hit) { target.mesh.isVisible = false; setTimeout(newTarget, 50) }
  }

  setPhase('setup')
  centre(1)

  // a tap on the map, in map metres
  function tap(x, z) {
    if (phase === 'setup') setupTap(fromMap({ x, z }))
  }
  return { tap }
}
