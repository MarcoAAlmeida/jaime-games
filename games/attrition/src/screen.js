// The tactical screen: the map stays full screen, and a turn runs
//   aim:     the aiming dock is open, the turn timer runs
//   locked:  your shot is in; the stand-in opponent takes a moment
//   resolve: the panels close, the view pulls back, every shell flies (fast playback)
//   report:  the damage report opens; NEXT TURN starts the next one
// Your gun and buildings sit in the left third, the enemy in the right third.
// The shot is a stand-in until slice 1: a plain physics arc with no wind,
// landing on the ground height at the end. The opponent's shells are a
// stand-in too; under fog you only ever see where they land.
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { Viewport } from '@babylonjs/core/Maths/math.viewport.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder.js'
import { heightAt, crater, random } from './terrain.js'

const G = 9.81, MUZZLE = 380 // m/s at full charge: any point of a 10 km map is in reach
const TURN_SECONDS = 30
const PLAYBACK = 9 // the flight plays this many times faster than real time…
const LONGEST = 6, SHORTEST = 2.5 // …and lasts between these many seconds on screen
const HIT = 40 // metres: a shell this close to the marked target destroys it

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]

export function makeScreen({ scene, canvas, camera, terrain, ground, seed }) {
  const size = terrain.size, half = size / 2
  const rnd = random(seed ^ 0x5eed)
  const groundY = (x, z) => heightAt(terrain, Math.min(size, Math.max(0, x + half)), Math.min(size, Math.max(0, z + half)))
  const at = (x, z, up = 0) => new Vector3(x, groundY(x, z) + up, z)
  const dig = (x, z, r = 20, d = 6) => ground.update(crater(terrain, x + half, z + half, r, d))

  // ---------- things on the map ----------
  const mat = (hex) => { const m = new StandardMaterial(hex, scene); m.disableLighting = true; m.emissiveColor = Color3.FromHexString(hex); return m }
  const box = (x, z, w, d, h, m) => { const b = CreateBox('b', { width: w, depth: d, height: h }, scene); b.position = at(x, z, h / 2); b.material = m; return b }
  const own = mat('#9cc3d9'), lost = mat('#4d5b63'), enemy = mat('#d6313b')
  const s = size
  const gun = { name: 'Gun', x: -0.36 * s, z: -0.02 * s }
  const mine = [
    { name: 'Fuel depot F1', tag: 'F1', x: -0.42 * s, z: 0.09 * s },
    { name: 'Fuel depot F2', tag: 'F2', x: -0.28 * s, z: 0.11 * s },
    { name: 'Barracks B', tag: 'B', x: -0.43 * s, z: -0.13 * s },
  ]
  box(gun.x, gun.z, 60, 60, 22, own)
  mine.forEach(b => { b.mesh = box(b.x, b.z, 160, 100, 40, own) })
  const target = { x: 0, z: 0, mesh: box(0, 0, 160, 100, 14, enemy) }
  function newTarget() {
    target.x = (0.22 + rnd() * 0.22) * s; target.z = (rnd() - 0.5) * 0.6 * s
    target.mesh.position = at(target.x, target.z, 7); target.mesh.isVisible = true
    pins.target.move(target.x, target.z); pins.target.el.querySelector('.tag').textContent = 'TARGET'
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
    gun: pin(gun.x, gun.z, '<span class="tag b">GUN</span>'),
    target: pin(0, 0, '<span class="tag o">TARGET</span>'),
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
  newTarget()

  // ---------- preset views ----------
  const { far } = camera.limits
  const PRESETS = {
    'Map': { x: 0, z: 0, radius: far },
    'Oblique': { x: 0, z: -0.12 * s, radius: far * 0.7, tilt: 0.95 },
    'My sector': { x: -s / 3, z: 0, radius: 0.5 * s, tilt: 0.15 },
    'No man’s land': { x: 0, z: 0, radius: 0.5 * s, tilt: 0.15, wide: true },
    'Enemy sector': { x: s / 3, z: 0, radius: 0.5 * s, tilt: 0.15 },
  }
  const views = $('#views')
  views.innerHTML = Object.entries(PRESETS).map(([n, p]) =>
    `<button data-p="${n}" class="${p.wide ? 'wide' : ''}" aria-pressed="false">${n.toUpperCase()}</button>`).join('')
  const showPreset = n => $$('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === n))
  function view(n, ms) { camera.flyTo({ ...PRESETS[n], ms }); showPreset(n) }
  views.addEventListener('click', e => { const b = e.target.closest('button'); if (b) view(b.dataset.p) })
  canvas.addEventListener('pointerdown', () => showPreset(null)) // a gesture leaves the preset
  canvas.addEventListener('wheel', () => showPreset(null))

  // ---------- aiming ----------
  const aim = { az: 90, el: 38, ch: 70 }
  const fmt = { az: v => v.toFixed(1).padStart(5, '0') + '°', el: v => v.toFixed(1) + '°', ch: v => Math.round(v) + '%' }
  function paint(i) {
    i.style.setProperty('--p', (i.value - i.min) / (i.max - i.min) * 100 + '%')
    i.closest('label').querySelector('output').textContent = fmt[i.dataset.k](+i.value)
  }
  const sliders = $$('#fire input[type=range]')
  sliders.forEach(i => { i.oninput = () => { aim[i.dataset.k] = +i.value; paint(i) } })
  function setAim(a) { Object.assign(aim, a); sliders.forEach(i => { i.value = aim[i.dataset.k]; paint(i) }) }
  { // a first aim that lands short of the target, to walk in from
    const dx = target.x - gun.x, dz = target.z - gun.z, dist = Math.hypot(dx, dz) * 0.92
    const v = Math.sqrt(dist * G / Math.sin(2 * 38 * Math.PI / 180))
    setAim({ az: Math.round(((Math.atan2(dx, dz) * 180 / Math.PI) + 360) % 360 * 2) / 2 + 1.5, el: 38, ch: Math.round(v / MUZZLE * 100) })
  }

  /** Where a shot lands and how it flies: no wind or drag yet (slice 1 brings both). */
  function solve(from, { az, el, ch }) {
    const v = Math.max(30, MUZZLE * ch / 100), e = el * Math.PI / 180, a = az * Math.PI / 180
    const range = v * v * Math.sin(2 * e) / G
    const x = Math.min(half, Math.max(-half, from.x + range * Math.sin(a)))
    const z = Math.min(half, Math.max(-half, from.z + range * Math.cos(a)))
    const apex = v * v * Math.sin(e) ** 2 / (2 * G), seconds = 2 * v * Math.sin(e) / G
    const p0 = at(from.x, from.z, 20), p1 = at(x, z, 1), pts = []
    for (let i = 0; i <= 120; i++) { const u = i / 120, p = Vector3.Lerp(p0, p1, u); p.y += apex * 4 * u * (1 - u); pts.push(p) }
    return { x, z, pts, seconds, playback: Math.min(LONGEST, Math.max(SHORTEST, seconds / PLAYBACK)) }
  }

  // ---------- shell camera ----------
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
    scene.activeCameras = on ? [camera, shellCam] : [camera]
    scene.cameraToUseForPointers = camera
    placeShellView()
  }
  $('#shellClose').onclick = () => shellCamera(false)
  shellCamera(false)

  // ---------- the turn ----------
  let phase = 'aim', turn = 1, shots = 0, secs = TURN_SECONDS, flights = []
  const PHASE = { aim: 'AIMING', locked: 'SHOT LOCKED', resolve: 'SHELLS IN FLIGHT', report: 'DAMAGE REPORT' }
  const fire = $('#fire'), report = $('#report')
  const pill = t => { $('#pill').textContent = t; $('#pill').hidden = !t }
  const openFire = on => { fire.classList.toggle('closed', !on); $('#aimBtn').hidden = on || phase !== 'aim' }
  const openReport = on => { report.classList.toggle('closed', !on); $('#reportBtn').hidden = on }
  function setPhase(p) {
    phase = p
    $('#phase').textContent = PHASE[p]
    openFire(p === 'aim')
    $('#nextBtn').hidden = p !== 'report'
    if (p === 'aim') { secs = TURN_SECONDS; pill(''); openReport(false); shellCamera(false) }
    if (p === 'locked') { pill('SHOT LOCKED · WAITING FOR THE OPPONENT'); openReport(false); setTimeout(() => setPhase('resolve'), 1200) }
    if (p === 'resolve') { pill('ALL SHELLS IN FLIGHT'); view('Map'); launch() }
    if (p === 'report') { pill(''); openReport(true) }
  }
  $('#fireBtn').onclick = () => phase === 'aim' && setPhase('locked')
  $('#aimHide').onclick = () => openFire(false)
  $('#aimBtn').onclick = () => openFire(true)
  $('#reportBtn').onclick = () => openReport(true)
  $('#report .band').onclick = () => openReport(false)
  $('#nextBtn').onclick = () => { turn++; $('#turnN').textContent = turn; setPhase('aim') }
  setInterval(() => {
    if (phase !== 'aim') { $('#clock').textContent = '–:––'; return }
    secs = Math.max(0, secs - 1)
    $('#clock').textContent = '0:' + String(secs).padStart(2, '0')
    if (!secs) setPhase('locked') // out of time: fire with the current settings
  }, 1000)

  const shellMat = mat('#feb168'), trackColor = Color3.FromHexString('#feb168')
  function launch() {
    shots++
    const mineShot = solve(gun, aim)
    // the stand-in opponent fires at one of your buildings and misses by a few hundred metres
    const b = mine[Math.floor(rnd() * mine.length)], ang = rnd() * Math.PI * 2, off = 150 + rnd() * 400
    const theirs = { x: b.x + Math.cos(ang) * off, z: b.z + Math.sin(ang) * off, near: b }
    const shell = CreateSphere('shell', { diameter: 40 }, scene); shell.material = shellMat
    CreateLines('track', { points: mineShot.pts }, scene).color = trackColor
    flights = [{ ...mineShot, shell, t: 0, theirs }]
    $('#camShot').textContent = shots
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
    const back = ahead.subtract(p); back.normalize()
    shellCam.position = p.subtract(back.scale(260)).add(new Vector3(0, 60, 0))
    shellCam.setTarget(ahead)
    if (f.t < 1) return
    f.shell.dispose(); flights = []
    land(f, f.theirs)
  })

  function land(f, theirs) {
    dig(f.x, f.z)
    const dx = f.x - target.x, dz = f.z - target.z, a = aim.az * Math.PI / 180
    const along = dx * Math.sin(a) + dz * Math.cos(a), side = dx * Math.cos(a) - dz * Math.sin(a)
    const hit = Math.hypot(dx, dz) < HIT
    pin(f.x, f.z, `<span><i>${shots}</i></span>`, `pin hitmark${hit ? ' hit' : ''}`)
    const said = hit ? 'Hit. The marked target is destroyed; a new one is marked.'
      : `Miss: ${Math.round(Math.abs(along))} m ${along > 0 ? 'long' : 'short'}, ${Math.round(Math.abs(side))} m ${side > 0 ? 'right' : 'left'}.`
    const flew = `${Math.round(f.seconds)} s in the air.`
    $('#note').textContent = `Last shot, no. ${shots}: ${said}`
    // theirs lands too; under fog you see only the crater
    dig(theirs.x, theirs.z)
    const inc = Math.round(Math.hypot(theirs.x - theirs.near.x, theirs.z - theirs.near.z))
    const li = (n, text, cls = '') => `<li class="${cls}" data-augmented-ui="tl-clip"><span>${n}</span><span>${text}</span></li>`
    $('#bdr').innerHTML = li(String(shots).padStart(2, '0'), `Your shot: ${said} ${flew}`, hit ? 'hit' : '')
      + li('!!', `Incoming: a crater ${inc} m from ${theirs.near.tag}. Nothing lost.`)
    $('#bdrTurn').textContent = turn
    if (hit) { target.mesh.isVisible = false; setTimeout(newTarget, 50) }
    setPhase('report')
  }

  $('#sector').innerHTML = [gun, ...mine].map(b => `<li><span>${b.name}</span><span class="m">STANDING</span></li>`).join('')
  setPhase('aim')
  view('Map', 1)
}
