// The tactical screen: the map stays full screen, and a round runs
//   setup:   before round 1, lay out your battery, barracks and fuel depots
//   aim:     the battery panel is open, the round's timer runs: pick a target, SHOOT or SHOOT-AND-MOVE, override if you like
//   locked:  your order is in; in a match the AI, in its worker, decides its own (in the sandbox the enemy holds fire)
//   resolve: the panels close and every shell flies (fast playback), with a large shell camera
//   report:  closing the shell camera, or its shell landing, opens the damage report; NEXT ROUND, or its countdown, starts the next
// A tap on the map (or TARGET THIS) picks the target at any time: outside the
// order phase it is the next round's, and the order already in stays as it was.
//   over:    a battery is destroyed or a whole front collapsed: you won, lost or drew; play the same map again or a new one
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
import { CreateGreasedLine } from '@babylonjs/core/Meshes/Builders/greasedLineBuilder.js'
import { CreateRibbon } from '@babylonjs/core/Meshes/Builders/ribbonBuilder.js'
import { heightAt } from './terrain.js'
import { aimAt, miss, windFor } from './ballistics.js'
import { sectorsFor, seededLayout, pieces, nameOf, whyNot, segmentOf, KINDS } from './layout.js'
import { makeMatch, viewFor, resolveRound, toOrder, moveFor, logsOf, MOVE, FOG } from './controller.js'
import { DIFFICULTY } from './ai.js'
import { outlook, levelFor } from './crew.js'
import { makeFrontView } from './frontview.js'
import { choice, keepChoice } from './choice.js'
import { myNation, theirNation } from './nation.js'
import { lines, talk, bark, talking, hush } from './dialog.js'
import { makeSmoke } from './smoke.js'
import { play, heard, preload } from './sound.js'
import { makeAmbience } from './ambience.js'

const TURN_SECONDS = 30
const RECENT = 3 // the last few impacts show their settings on the map
const HOLD = 1200 // ms the shell camera stays on the impact before the report opens
const REPORT_SECONDS = 15 // the damage report goes on to the next round by itself after this
const INCOMING = 1 // how much of the enemy shell's flight its camera shows, from the end (all of it, until the fog of war rules come)

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]

export function makeScreen({ scene, canvas, camera, terrain, ground, seed }) {
  const size = terrain.size, half = size / 2, s = size
  const groundY = (x, z) => heightAt(terrain, Math.min(size, Math.max(0, x + half)), Math.min(size, Math.max(0, z + half)))
  const at = (x, z, up = 0) => new Vector3(x, groundY(x, z) + up, z)
  const toMap = p => ({ x: p.x + half, z: p.z + half }), fromMap = p => ({ x: p.x - half, z: p.z - half })
  const km = m => m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`
  const deg = v => `${v.toFixed(2).padStart(6, '0')}°`
  const cap = t => t[0].toUpperCase() + t.slice(1)
  const bearing = (a, b) => ((Math.atan2(b.x - a.x, b.z - a.z) * 180 / Math.PI) + 360) % 360

  // ---------- things on the map ----------
  const mat = (hex) => { const m = new StandardMaterial(hex, scene); m.disableLighting = true; m.emissiveColor = Color3.FromHexString(hex); return m }
  const box = (x, z, w, d, h, m) => { const b = CreateBox('b', { width: w, depth: d, height: h }, scene); b.position = at(x, z, h / 2); b.material = m; return b }
  const ownMat = mat(myNation().map), lostMat = mat('#4d5b63'), enemyMat = mat(theirNation().map) // your nation's colour and the enemy's (src/nation.js)
  const fogMat = mat('#4ed8af'); fogMat.alpha = 0.16; fogMat.backFaceCulling = false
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
  // the enemy's, from the seed too. Hidden from the map until detected, but
  // there in the world: the shell camera, flying over them, shows them
  const theirs = seededLayout(seed, terrain, sectors[1])
  const MAP = 0x0fffffff, HIDDEN = 0x10000000, MAP_ONLY = 0x20000000 // camera layers: both cameras', what only the shell camera sees, what only the map shows
  const reveal = new URLSearchParams(location.search).has('reveal') // ?reveal: show the enemy layout on the map too
  const theirMeshes = Object.fromEntries(pieces().map(p => {
    const c = fromMap(theirs[p.id]), k = KINDS[p.kind], b = box(c.x, c.z, k.w, k.d, k.h, enemyMat)
    b.layerMask = HIDDEN; b.isPickable = false
    return [`2:${p.id}`, b]
  }))
  // the sector borders and the segments' edges, draped over the ground
  const drape = (pts, hex) => { CreateLines('border', { points: pts }, scene).color = Color3.FromHexString(hex) }
  const along = []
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
  own.forEach(q => { q.pin = pin(q.x, q.z, `<span class="tag b">${q.tag}</span>`) })
  camera.layerMask = MAP | MAP_ONLY | (reveal ? HIDDEN : 0)
  if (reveal) { // a look behind the fog, for trying things out: the enemy layout on the map, tagged grey
    pieces().forEach(p => { const c = fromMap(theirs[p.id]); pin(c.x, c.z, `<span class="tag k">${nameOf(p).tag} ?</span>`) })
  }
  for (const [name, z] of [['NORTH', s / 3], ['CENTRE', 0], ['SOUTH', -s / 3]]) pin(-half + 0.04 * s, z, `<span class="tag k sector">${name}</span>`)
  pin(-s / 3, 0.45 * s, '<span class="tag sector">YOUR SECTOR</span>')
  pin(0, 0.45 * s, '<span class="tag sector">NO MAN’S LAND</span>')
  pin(s / 3, 0.45 * s, '<span class="tag k sector">ENEMY SECTOR · HIDDEN</span>')
  // the front across no man's land (src/frontview.js): shown once the match starts
  const frontView = makeFrontView({ scene, camera, size, at, pin })
  for (const l of Object.values(frontView.labels)) l.off = true
  const showFront = f => { frontView.update(f); for (const l of Object.values(frontView.labels)) l.off = false }
  // smoke from recent craters, fire from destroyed fuel depots (src/smoke.js)
  const smoke = makeSmoke({ scene, camera, at })
  // the front, the wind and burning depots heard all the time (src/ambience.js)
  const ambience = makeAmbience({ camera, size })
  // the order on the map: where the battery aims, and where it goes
  const aimPin = pin(0, 0, '<span class="tag r">✛ TARGET</span>'), movePin = pin(0, 0, '<span class="tag b">MOVE ▸</span>')
  aimPin.off = movePin.off = true
  let moveLine = null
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
  const xpStart = Math.max(0, Number(new URLSearchParams(location.search).get('xp')) || 0)
  // the opponent: in a match the built-in AI (src/ai.js) in a Web Worker, at ?ai= easy, normal or hard;
  // in the sandbox the enemy battery holds its fire (the front still fights)
  let ai = null, level = 'normal'
  function begin() {
    const c = choice() // what was picked on the splash (src/choice.js)
    if (c.mode === 'match') {
      level = DIFFICULTY[c.ai] ? c.ai : 'normal'
      ai = new Worker(new URL('./aiworker.js', import.meta.url), { type: 'module' })
      ai.postMessage({ level })
    }
    $('#vs').innerHTML = myNation().emblem + (ai ? `${myNation().short.toUpperCase()} VS AI · ${level.toUpperCase()}` : `${myNation().short.toUpperCase()} · SANDBOX · ENEMY HOLDS FIRE`)
    match = makeMatch({ seed, size, sides: [
      { id: 1, sector: sectors[0], layout: Object.fromEntries(mapped().map(q => [q.id, { x: q.x, z: q.z }])), xp: xpStart },
      { id: 2, sector: sectors[1], layout: theirs, xp: ai ? DIFFICULTY[level].xp : 0 },
    ] })
    window.__attrition = { logs: () => logsOf(match) } // a dev hook: the match's event and input logs, as JSON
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
  $('#startBtn').onclick = () => { begin(); drawPieces() }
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

  // ---------- the battery panel: the round's order ----------
  // order: target and move in map metres; arm: what the next tap on the map sets
  const panel = $('#battery')
  const order = { mode: 'shoot', target: null, targetName: '', targetId: null, move: null, override: false }
  let arm = 'target'
  const battery = () => myView.me.battery // map metres, as the view has it

  // the override: elevation and charge by sliders, steps of 0.01 and 0.1, or an exact value typed in
  const aim = { el: 40, ch: 60 }
  const LIMIT = { el: [1, 85], ch: [5, 100] }
  const fmt = { el: v => v.toFixed(2), ch: v => v.toFixed(2) }
  const keep = (k, v) => Math.round(Math.min(LIMIT[k][1], Math.max(LIMIT[k][0], v)) * 100) / 100 // within the limits, to a hundredth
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
  // the override starts from the last shot at this target, or from the plotted range with no wind
  function overrideFrom() {
    const last = [...myView.myShots].reverse().find(x => x.target && order.target && x.target.x === order.target.x && x.target.z === order.target.z)
    if (last) return setAim({ el: last.aim.el, ch: last.aim.charge })
    const a = aimAt(battery(), order.target, 40)
    setAim({ el: 40, ch: Math.round(a.charge * 100) / 100 })
  }
  $('#overrideBtn').onclick = () => {
    if (!order.target) return
    order.override = !order.override
    if (order.override) overrideFrom()
    drawPanel()
  }
  $$('#battery .seg button').forEach(b => b.onclick = () => {
    if (b.disabled) return
    order.mode = b.dataset.mode
    arm = order.mode === 'shoot-and-move' && !order.move ? 'move' : 'target'
    drawPanel()
  })
  $('#moveBtn').onclick = () => { arm = arm === 'move' ? 'target' : 'move'; drawPanel() }

  function setTarget(p, name, id = null) { // map metres; id: a detected structure's
    order.target = { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 }
    order.targetName = name; order.targetId = id
    if (order.override) overrideFrom()
    drawPanel()
    if (phase === 'aim' && battery().alive) bark(lines('aim.target', { target: name.toLowerCase(), distance: km(Math.hypot(p.x - battery().x, p.z - battery().z)) }))
    if (phase !== 'aim') { // picked ahead: say so, since the battery panel is closed
      pill(`NEXT ROUND'S TARGET · ${name.toUpperCase()}`)
      clearTimeout(setTarget.t); setTarget.t = setTimeout(() => { if (phase !== 'locked') pill('') }, 1800)
    }
  }
  function setMove(p) {
    order.move = { x: Math.round(p.x), z: Math.round(p.z) }
    arm = 'target'
    drawPanel()
  }
  const fuelHere = () => myView.me.depots.find(d => d.segment === segmentOf(size, battery().z))?.alive
  function drawPanel() {
    const b = battery()
    const tgt = $('#tgt')
    if (order.target) {
      const d = Math.hypot(order.target.x - b.x, order.target.z - b.z)
      tgt.textContent = `${order.targetName} · ${km(d)} · ${deg(bearing(b, order.target))}`
      $('#crewAz').textContent = `Azimuth ${deg(bearing(b, order.target))} from the target`
    } else {
      tgt.textContent = arm === 'target' ? 'None: tap the map, or a detected structure' : 'None'
      $('#crewAz').textContent = ''
    }
    tgt.classList.toggle('set', !!order.target)
    const fuel = fuelHere()
    const sm = $('[data-mode="shoot-and-move"]')
    sm.disabled = !fuel
    if (!fuel && order.mode === 'shoot-and-move') order.mode = 'shoot'
    sm.title = fuel ? '' : `No fuel: the ${segmentOf(size, b.z)} depot is lost`
    $$('#battery .seg button').forEach(x => x.setAttribute('aria-checked', x.dataset.mode === order.mode))
    $('#moveLine').hidden = order.mode !== 'shoot-and-move'
    if (order.move) {
      const mv = moveFor(match, 1, order.move)
      const left = Math.hypot(order.move.x - b.x, order.move.z - b.z)
      $('#moveTo').textContent = arm === 'move' ? 'Tap the map where the battery goes'
        : `${km(left)} away · ${Math.max(1, Math.ceil(left / MOVE.speed))} round${left > MOVE.speed ? 's' : ''}` + (mv.blocked ? ` · ${mv.blocked}` : '')
    } else $('#moveTo').textContent = 'Tap the map where the battery goes'
    $('#moveBtn').setAttribute('aria-pressed', arm === 'move')
    $('#overrideBtn').setAttribute('aria-pressed', order.override); $('#overrideBtn').textContent = order.override ? 'ON' : 'OFF'
    $('#overrideBtn').disabled = !order.target
    $('#sliders').hidden = !order.override
    // the crew: its experience, whether it stayed put, and how far its bracket has closed
    const lv = levelFor(b.xp)
    $('#batState').textContent = `XP ${b.xp} · ${lv.name.toUpperCase()} · ${b.moving ? 'MOVED' : 'STATIONARY'}`
    $('#crew').textContent = b.moving ? `${cap(lv.name)}; moved last round, so it starts a new bracket` : `${cap(lv.name)}; stationary, so a better solution`
    if (order.target && !order.override) {
      const o = outlook({ from: b, target: order.target, xp: b.xp, moved: b.moving, bracket: b.bracket })
      $('#bracket').textContent = o.sure ? `Shot ${o.k}: sure to hit` : `Shot ${o.k} · about ${Math.round(o.expected)} m off` + (o.sureBy ? ` · sure by shot ${o.sureBy}` : ' · none while moving')
      $('#bracketBar').style.width = (o.sure ? 100 : 100 * (1 - lv.close ** (o.k - 1))) + '%'
    } else {
      $('#bracket').textContent = order.override ? 'Your override: the crew only watches' : '–'
      $('#bracketBar').style.width = '0%'
    }
    const fires = !!order.target, moves = order.mode === 'shoot-and-move' && !!order.move
    $('#fireBtn').dataset.label = fires && moves ? 'SHOOT<br>&amp; MOVE' : fires ? 'SHOOT' : moves ? 'MOVE' : 'HOLD'
    paintFire()
    $('#note').textContent = !b.alive ? 'Your battery is destroyed.' : !fires ? 'No target: the battery holds its fire.' : ''
    drawOrderMarks()
    drawIntel()
  }
  function drawOrderMarks() {
    aimPin.off = !order.target || !!order.targetId // a detected structure shows it on its own tag
    for (const [key, it] of seenOnMap) it.pin.el.querySelector('.tag').classList.toggle('aimed', key === order.targetId)
    if (order.target) { const c = fromMap(order.target); aimPin.move(c.x, c.z) }
    const moving = order.mode === 'shoot-and-move' && order.move && phase === 'aim'
    movePin.off = !moving
    moveLine?.dispose(); moveLine = null
    if (moving) {
      const a = fromMap(battery()), c = fromMap(order.move)
      movePin.move(c.x, c.z)
      const pts = []
      for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(at(a.x + (c.x - a.x) * u, a.z + (c.z - a.z) * u, 6)) }
      moveLine = CreateLines('move', { points: pts }, scene); moveLine.color = Color3.FromHexString(myNation().light)
    }
  }
  // the round's time left, on the button too: at zero the order goes in as it stands
  function paintFire() { $('#fireBtn').innerHTML = `${$('#fireBtn').dataset.label || 'SHOOT'}<small>${phase === 'aim' ? `0:${String(secs).padStart(2, '0')}` : ''}</small>` }
  const orderNow = () => toOrder({ mode: order.mode, target: order.target, move: order.move, override: order.override ? { el: aim.el, charge: aim.ch } : null })
  const settings = a => `${deg(a.az)} · ${a.el.toFixed(2)}° · ${a.charge.toFixed(2)}%`

  // ---------- fog: what your shells' paths have shown, on the map and one panel each ----------
  const seenOnMap = new Map() // "side:id" → { mesh, pin }
  const keyOf = d => `${d.side}:${d.id}`
  const enemyName = d => d.kind === 'battery' ? 'Enemy battery' : d.name
  function drawSeen() {
    for (const d of myView.detected || []) {
      const c = fromMap(d), k = KINDS[d.kind]
      let it = seenOnMap.get(keyOf(d))
      if (!it) {
        it = { mesh: theirMeshes[keyOf(d)] || box(c.x, c.z, k.w, k.d, k.h, enemyMat), pin: pin(c.x, c.z, `<span class="tag r">${nameOf(d).tag}</span>`) }
        it.mesh.layerMask = MAP
        seenOnMap.set(keyOf(d), it)
      }
      it.mesh.material = d.alive ? enemyMat : lostMat
      const tag = it.pin.el.querySelector('.tag')
      tag.className = `tag ${d.alive ? 'r' : 'k'}`; tag.textContent = d.alive ? nameOf(d).tag : `${nameOf(d).tag} ✕`
      // a target that is gone is no target: the battery waits for a new one
      if (!d.alive && order.targetId === keyOf(d)) { order.target = null; order.targetId = null; order.targetName = ''; order.override = false }
    }
  }
  function drawIntel() {
    const b = battery(), seen = [...(myView.detected || [])].sort((p, q) => q.alive - p.alive || p.round - q.round)
    $('#intel').innerHTML = seen.map(d => {
      const aimed = order.targetId === keyOf(d), dist = Math.hypot(d.x - b.x, d.z - b.z)
      return `<div class="card glass${aimed ? ' aimed' : ''}${d.alive ? '' : ' gone'}" data-augmented-ui="tl-clip border" data-key="${keyOf(d)}">
        <div class="head"><span>${enemyName(d).toUpperCase()}</span><span class="k">${d.alive ? 'STANDING' : 'DESTROYED'}</span></div>
        <p>Seen in round ${d.round}, under the path of shot ${d.n}. ${km(dist)} away, bearing ${deg(bearing(b, d))}.</p>
        <button data-target>${aimed ? 'TARGETED' : 'TARGET THIS'}</button></div>`
    }).join('')
  }
  function targetSeen(d) {
    setTarget(d, enemyName(d), keyOf(d))
    if (phase === 'aim') openPanel(true)
  }
  $('#intel').addEventListener('click', e => {
    const card = e.target.closest('.card'); if (!card || phase === 'setup') return
    const d = myView.detected.find(x => keyOf(x) === card.dataset.key); if (!d) return
    if (e.target.closest('[data-target]') && d.alive) targetSeen(d)
    else camera.flyTo({ x: d.x - half, z: d.z - half, radius: Math.min(camera.radius, 0.3 * s) })
  })
  // a path's cleared strip, draped over the ground: FOG.reveal either side of where the shell flew
  function clearAlong(track, impact) {
    if (impact) { // and the circle round its burst, FOG.impact all round
      const c = fromMap(impact), rings = []
      for (let r = 0; r <= FOG.impact; r += FOG.impact / 6) {
        const ring = []
        for (let a = 0; a <= 360; a += 10) ring.push(at(c.x + r * Math.sin(a * Math.PI / 180), c.z + r * Math.cos(a * Math.PI / 180), 5))
        rings.push(ring)
      }
      const disc = CreateRibbon('burst', { pathArray: rings }, scene)
      disc.material = fogMat; disc.isPickable = false; disc.layerMask = MAP_ONLY // the shell camera shows this flight, not the past
    }
    const flat = [], STEP_M = 120
    let last = null
    for (const [x, , z] of track) if (!last || Math.hypot(x - last[0], z - last[1]) >= STEP_M) flat.push(last = [x - half, z - half])
    const end = track[track.length - 1]
    flat.push([end[0] - half, end[2] - half])
    if (flat.length < 2) return
    const lanes = [-1, -0.5, 0, 0.5, 1].map(() => [])
    flat.forEach((p, i) => {
      const a = flat[Math.max(0, i - 1)], b = flat[Math.min(flat.length - 1, i + 1)]
      let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l
      ;[-1, -0.5, 0, 0.5, 1].forEach((u, j) => { const x = p[0] + dz * FOG.reveal * u, z = p[1] - dx * FOG.reveal * u; lanes[j].push(at(x, z, 5)) })
    })
    const strip = CreateRibbon('cleared', { pathArray: lanes }, scene)
    strip.material = fogMat; strip.isPickable = false; strip.layerMask = MAP_ONLY
  }

  // ---------- the shell camera: large, only while shells fly ----------
  const shellCam = new FreeCamera('shell', at(0, 0, 400), scene)
  shellCam.minZ = 2; shellCam.maxZ = size * 4; shellCam.fov = 0.9
  shellCam.layerMask = MAP | HIDDEN // it sees what the fog keeps off the map
  // and a smaller one in its corner for the enemy's shell (INCOMING: how much of its flight)
  const enemyCam = new FreeCamera('incoming', at(0, 0, 400), scene)
  enemyCam.minZ = 2; enemyCam.maxZ = size * 4; enemyCam.fov = 0.9
  enemyCam.layerMask = MAP
  let camOn = false, insetOn = false
  const viewOf = el => { const r = el.getBoundingClientRect(), w = canvas.clientWidth, h = canvas.clientHeight; return new Viewport(r.left / w, 1 - r.bottom / h, r.width / w, r.height / h) }
  function placeShellView() {
    if (!camOn) return
    shellCam.viewport = viewOf($('#shellView'))
    if (insetOn) enemyCam.viewport = viewOf($('#incomingView'))
  }
  function shellCamera(on, inset = false) {
    camOn = on; insetOn = on && inset; $('#shell').hidden = !on; $('#incoming').hidden = !insetOn
    layer.hidden = on // the labels belong to the map, not to the shell's view
    scene.activeCameras = on ? (insetOn ? [camera, shellCam, enemyCam] : [camera, shellCam]) : [camera]
    scene.cameraToUseForPointers = camera
    placeShellView()
  }
  // dismissing it lands every shell now and opens the damage report
  $('#shellClose').onclick = () => { if (flights.length) finish(true); else toReport() }
  shellCamera(false)

  // ---------- the round ----------
  const shots = [] // your shots on the map: { lines: [edge, core], pin, flying }
  let pastOn = false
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
      showFront(myView.front)
      smoke.round(turn, myView.wind)
      ambience.front(myView.front.segments); ambience.wind(myView.wind)
      showWind(myView.wind); drawIntel(); drawPanel(); drawOwn()
      // fire control on the round, and the barracks sergeant if the front is being pushed
      const worst = myView.front.segments.filter(g => g.state === 'collapsing').sort((a, b) => b.pushed - a.pushed)[0]
      bark([...lines(turn === 1 ? 'aim.first' : 'aim.start', { round: turn, wind: `${myView.wind.speed.toFixed(1)} m/s` }),
        ...(worst ? lines('aim.pushed', { segment: worst.segment, pct: `${Math.round(worst.pushed * 100)}%` }) : [])])
    }
    if (p === 'locked') {
      play('ui-confirm', { bus: 'ui' })
      bark(secs === 0 ? lines('aim.timeout') : order.target ? lines('aim.fire', { target: order.targetName.toLowerCase() }) : lines('aim.hold'))
      locked = { order: orderNow(), fired: { ...order } }; pill(ai ? 'ORDER IN · THE ENEMY IS DECIDING' : 'ORDER IN'); openReport(false); drawOrderMarks(); askEnemy() }
    if (p === 'resolve') { pill(''); openReport(false); launch() }
    if (p === 'report') {
      pill(''); shellCamera(false); openReport(true); play('ui-open', { bus: 'ui' })
      reportLeft = REPORT_SECONDS; $('#nextBtn').textContent = `NEXT ROUND ▸ ${reportLeft}`
      hush()
      // the intelligence officer presents the report (and whoever else has news); the countdown waits for them
      talk(told).then(() => { if (myView.outcome && phase === 'report') showEnd() })
    }
    if (p !== 'resolve') shots.forEach(x => { x.flying = false }) // the shell has landed: it is the last shot now
    showShots()
  }
  // ---------- the end of the match ----------
  const END = { won: 'VICTORY', lost: 'DEFEAT', draw: 'DRAW' }
  function showEnd() {
    const o = myView.outcome
    $('#end').className = `ui glass ${o.result}`
    $('#endTitle').textContent = END[o.result]
    $('#endWhy').textContent = `${cap(o.reason)}, in round ${o.round}.`
    $('#end').hidden = false
    $('#nextBtn').textContent = 'MATCH OVER ▸'
  }
  const restart = seedText => { const q = new URLSearchParams(location.search); q.set('seed', seedText); keepChoice(); location.search = q.toString() }
  // the enemy's order for the round: the AI's answer, at least a moment after yours (or, if it never answers, its last order again)
  let enemyOrder = null
  function askEnemy() {
    enemyOrder = null
    const ask = turn, t0 = performance.now(), go = () => { if (phase === 'locked' && turn === ask) setPhase('resolve') }
    if (!ai) return setTimeout(go, 700)
    const late = setTimeout(go, 5000)
    ai.onmessage = ({ data }) => {
      if (data.ask !== ask) return
      enemyOrder = data.order; clearTimeout(late)
      setTimeout(go, Math.max(0, 900 - (performance.now() - t0)))
    }
    ai.postMessage({ view: viewFor(match, 2), ask })
  }
  $('#lookBtn').onclick = () => { $('#end').hidden = true }
  $('#againBtn').onclick = () => restart(new URLSearchParams(location.search).get('seed'))
  $('#newBtn').onclick = () => restart(String(Math.floor(Math.random() * 1e6)))
  $('#fireBtn').onclick = () => phase === 'aim' && setPhase('locked')
  $('#aimHide').onclick = () => openPanel(false)
  $('#aimBtn').onclick = () => openPanel(true)
  $('#reportBtn').onclick = () => openReport(true)
  $('#report .band').onclick = () => openReport(false)
  $('#nextBtn').onclick = () => {
    if (myView.outcome) return showEnd() // the match is over: no next round
    turn++; $('#turnN').textContent = turn; setPhase('aim')
  }
  let reportLeft = 0
  setInterval(() => {
    if (phase === 'report' && !myView.outcome && !talking()) { // the report's own countdown, on its button, once the cast has spoken
      reportLeft = Math.max(0, reportLeft - 1)
      $('#nextBtn').textContent = `NEXT ROUND ▸ ${reportLeft}`
      if (!reportLeft) $('#nextBtn').click()
    }
    if (phase !== 'aim') { $('#clock').textContent = '–:––'; return }
    secs = Math.max(0, secs - 1)
    $('#clock').textContent = '0:' + String(secs).padStart(2, '0')
    paintFire()
    if (secs > 0 && secs <= 5) play('ui-tick', { bus: 'ui', rate: secs <= 2 ? 1.25 : 1 }) // the fire button's last seconds
    if (!secs) setPhase('locked') // out of time: the order stands as it is
  }, 1000)

  const shellMat = mat('#ffffff'), enemyShellMat = mat('#ff5a4f')
  // ---------- the shells heard: launch, the whistle coming down, the burst after its flash ----------
  // The listener is where the map camera looks, raised by part of its height, so zooming out puts
  // everything further off; sound travels at its real speed, scaled like the fast playback.
  // the interface: every button clicks, an order going in confirms, the panel's last seconds tick
  preload(['ui-click', 'ui-confirm', 'ui-tick', 'ui-open'])
  addEventListener('click', e => { if (e.target.closest('button') && !e.target.closest('#fireBtn')) play('ui-click', { bus: 'ui' }) }, true)
  preload(['launch-1', 'launch-2', 'whistle-1', 'whistle-2', 'impact-1', 'impact-2', 'impact-3', 'impact-4', 'impact-far-1', 'impact-far-2'])
  const pick = (base, n) => `${base}-${1 + Math.floor(Math.random() * n)}`
  const listenerGap = p => Math.hypot(p.x - camera.target.x, p.z - camera.target.z, camera.radius * 0.35)
  function sound(name, p, scale, { gain = 1, ...o } = {}) {
    const h = heard(listenerGap(p), scale, Math.hypot(p.x - camera.target.x, p.z - camera.target.z)) // height dulls it; the ground distance delays it
    play(name, { gain: gain * h.gain, lowpass: h.lowpass, at: h.at, ...o })
    return h
  }
  function launchSound(f) { sound(pick('launch', 2), f.pts[0], f.scale, { gain: f.mine ? 1 : 0.8 }) }
  function whistleSound(f) { // heard where it will come down, loudest when that is near you
    const name = pick('whistle', 2), lead = name === 'whistle-1' ? 1.68 : 2.14
    sound(name, f.pts[f.pts.length - 1], 0, { gain: 0.8, rate: Math.min(1.6, Math.max(0.8, lead / Math.max(0.6, f.left))) })
  }
  function impactSound(f) {
    const p = f.pts[f.pts.length - 1], d = listenerGap(p)
    sound(pick('impact', 4), p, f.scale)
    if (d > 1800) sound(pick('impact-far', 2), p, f.scale, { gain: 0.9 }) // far off, the roll across the plain
  }
  const pts = track => track.map(([x, y, z]) => new Vector3(x - half, y, z - half))
  // your shots' tracks: wide lines, a dark edge round a bright core so they stand off the sand.
  // The last shot is white and always shown; past ones are orange, shown only with PAST SHOTS
  // while you give your order, and never while a shell flies.
  const CORE = { last: Color3.White(), past: Color3.FromHexString('#feb168') }, EDGE = Color3.FromHexString('#16110f')
  function trackLines(path) {
    const flat = path.flatMap(v => [v.x, v.y, v.z])
    const line = (w, color, z) => {
      const m = CreateGreasedLine('track', { points: flat }, { width: w, sizeAttenuation: true, color, materialType: 2 }, scene)
      m.isPickable = false; m.material.zOffset = z
      return m
    }
    return [line(7, EDGE, 0), line(3, CORE.last, -2)]
  }
  function showShots() {
    const last = shots.length - 1
    shots.forEach((s, i) => {
      const on = s.flying || (phase !== 'resolve' && (i === last || (pastOn && phase === 'aim')))
      s.lines.forEach(m => m.setEnabled(on))
      s.lines[1].greasedLineMaterial.color = i === last ? CORE.last : CORE.past
      if (s.pin) s.pin.off = !on
    })
    $('#pastBtn').hidden = shots.length < 2
    $('#pastBtn').setAttribute('aria-pressed', pastOn)
  }
  $('#pastBtn').onclick = () => { pastOn = !pastOn; showShots() }
  let result = null, landed = false, fired = null, before = null, locked = null
  function launch() {
    // …and turns the panel into its order; the stand-in answers from its own view
    fired = locked.fired // the order as it was when it went in: taps since are for the next round
    before = myView.front
    const orders = { 1: locked.order }
    if (ai && enemyOrder) orders[2] = enemyOrder
    result = resolveRound(match, terrain, orders)
    landed = false
    const mineShot = result.shots.find(x => x.side === 1), theirShot = result.shots.find(x => x.side !== 1)
    flights = []
    if (mineShot) {
      const shell = CreateSphere('shell', { diameter: 40 }, scene); shell.material = shellMat
      const path = pts(mineShot.track)
      shots.push({ lines: trackLines(path), pin: null, flying: true })
      showShots()
      flights.push({ pts: path, playback: mineShot.playback, shell, t: 0, wait: 0, cam: shellCam, mine: true, scale: mineShot.playback / Math.max(1, mineShot.seconds) })
    }
    if (theirShot && theirShot.track.length > 2) { // the enemy's, landing as yours does
      const all = pts(theirShot.track), tail = all.slice(Math.floor(all.length * (1 - INCOMING)))
      const shell = CreateSphere('incoming', { diameter: 40 }, scene); shell.material = enemyShellMat
      shell.setEnabled(false)
      const playback = Math.max(1.5, theirShot.playback * INCOMING), mine = flights[0]
      flights.push({ pts: tail, playback, shell, t: 0, wait: mine ? Math.max(0, mine.playback - playback) : 0, cam: mine ? enemyCam : shellCam, mine: false, scale: playback / Math.max(1, theirShot.seconds * INCOMING) })
    }
    if (flights.length) {
      $('#camTitle').textContent = mineShot ? `SHELL CAM · SHOT ${mineShot.n}` : 'INCOMING · NO SHOT OF YOURS THIS ROUND'
      shellCamera(true, !!(mineShot && flights.length > 1))
    } else {
      pill('NO SHOT THIS ROUND')
      holding = setTimeout(() => { land(); toReport() }, 1500)
    }
  }
  scene.onBeforeRenderObservable.add(() => {
    placeShellView()
    if (!flights.length) return
    const dt = scene.getEngine().getDeltaTime() / 1000
    for (const f of flights) {
      if (f.wait > 0) { f.wait -= dt; if (f.wait > 0) { follow(f, 0); continue } }
      f.shell.setEnabled(true)
      if (!f.heard) { f.heard = 'launch'; if (INCOMING === 1 || f.mine) launchSound(f) }
      f.t = Math.min(1, f.t + dt / f.playback)
      f.left = (1 - f.t) * f.playback
      if (f.heard === 'launch' && f.left < 2) { f.heard = 'whistle'; whistleSound(f) }
      if (f.heard !== 'burst' && f.t >= 1) { f.heard = 'burst'; impactSound(f) }
      follow(f, f.t)
    }
    if (flights.every(f => f.t >= 1)) finish()
  })
  // a camera rides behind its shell, looking along the way it flies
  function follow(f, t) {
    const n = f.pts.length - 1, i = t * n, k = Math.floor(i)
    const p = Vector3.Lerp(f.pts[k], f.pts[Math.min(n, k + 1)], i - k), ahead = f.pts[Math.min(n, k + 6)]
    f.shell.position = p
    const back = ahead.subtract(p)
    if (back.lengthSquared() > 1e-6) {
      back.normalize()
      f.cam.position = p.subtract(back.scale(260)).add(new Vector3(0, 60, 0))
      f.cam.setTarget(ahead)
    }
  }
  // every shell has landed (or the camera was dismissed): the craters, then the report
  function finish(now = false) {
    for (const f of flights) { if (f.heard !== 'burst') { f.heard = 'burst'; impactSound(f) } f.shell.dispose() }
    flights = []
    land()
    clearTimeout(holding)
    holding = setTimeout(toReport, now ? 0 : HOLD)
  }
  function toReport() { clearTimeout(holding); if (phase === 'resolve') setPhase('report') }

  const pinsShot = []
  const li = (n, text, cls = '') => `<li class="${cls}" data-augmented-ui="tl-clip"><span>${n}</span><span>${text}</span></li>`
  // the miss is measured along the line from where the battery fired
  const fromBattery = sh => ({ x: sh.track[0][0], z: sh.track[0][2] })
  let told = [] // what the cast says as the report opens
  function land() {
    if (landed) return
    landed = true
    for (const range of result.dug) ground.update(range) // every crater of the round appears as the shells land
    const prior = myView.me
    myView = viewFor(match, 1) // what you know now
    told = toldOf(prior)
    // this round's craters smoke, and any fuel depot destroyed burns
    for (const sh of result.shots) if (sh.side === 1 && sh.impact) { const c = fromMap(sh.impact); smoke.crater(c.x, c.z) }
    for (const x of myView.incoming.filter(i => i.round === result.round)) { const c = fromMap(x.impact); smoke.crater(c.x, c.z) }
    for (const d of myView.me.depots.filter(d => !d.alive)) { const q = own.find(o => o.id === d.id); smoke.burn(`1:${d.id}`, q.x, q.z); ambience.fire(`1:${d.id}`, q.x, q.z) }
    for (const d of myView.detected.filter(d => d.kind === 'depot' && !d.alive)) { const c = fromMap(d); smoke.burn(`2:${d.id}`, c.x, c.z); ambience.fire(`2:${d.id}`, c.x, c.z) }
    ambience.front(myView.front.segments)
    showFront(myView.front)
    const lines = []
    const shot = result.shots.find(x => x.side === 1)
    if (shot) {
      const record = myView.myShots.find(x => x.n === shot.n)
      const enemyHits = record.hits.filter(h => h.side !== 1), ownHits = record.hits.filter(h => h.side === 1)
      let told
      if (!shot.impact) told = 'lost off the map.'
      else {
        const mm = miss(fromBattery(shot), shot.order.target, shot.impact)
        told = `${Math.round(Math.abs(mm.long))} m ${mm.long > 0 ? 'long' : 'short'}, ${Math.round(Math.abs(mm.right))} m ${mm.right > 0 ? 'right' : 'left'} of the target.`
        if (enemyHits.length) told += ` Destroyed: enemy ${enemyHits.map(h => h.name.toLowerCase()).join(', ')}.`
        if (ownHits.length) told += ` It hit your own ${ownHits.map(h => h.name.toLowerCase()).join(', ')}.`
      }
      const c = shot.crew
      const by = shot.order.override ? 'your override' : `the crew, shot ${c.k} of its bracket${c.lucky ? ', a lucky one' : c.sure ? ', sure' : ''}${c.windRead ? '' : ', wind misread'}`
      const flew = `${Math.round(shot.seconds)} s in the air, wind ${result.wind.speed.toFixed(1)} m/s.`
      lines.push(li(String(shot.n).padStart(2, '0'), `Shot at ${fired.targetName.toLowerCase()}, ${settings(shot.aim)} (${by}): ${cap(told)} ${flew}`, record.hits.length ? 'hit' : ''))
      clearAlong(shot.track, shot.impact)
      if (shot.seen.length) {
        const names = shot.seen.map(x => myView.detected.find(d => d.side === x.side && d.id === x.id)).map(d => enemyName(d).toLowerCase())
        lines.push(li('◉', `Shot ${shot.n}'s path and burst cleared the fog: ${names.join(', ')}.`, 'seen'))
      }
      if (shot.impact) {
        const c = fromMap(shot.impact)
        shots[shots.length - 1].pin = pinsShot[pinsShot.length] = pin(c.x, c.z, `<span><i>${shot.n}</i></span><em>${settings(shot.aim)}</em>`, `pin hitmark recent${enemyHits.length ? ' hit' : ''}`)
        pinsShot.slice(0, -RECENT).forEach(p => p.el.classList.remove('recent'))
      }
    } else lines.push(li('––', 'No target given: the battery held its fire.'))
    // theirs lands too; under fog you see only the crater, and what you lost
    for (const x of myView.incoming.filter(i => i.round === result.round)) {
      const c = fromMap(x.impact)
      const near = own.map(q => ({ q, d: Math.hypot(c.x - q.x, c.z - q.z) })).sort((a, b) => a.d - b.d)[0]
      lines.push(li('!!', x.lost.length ? `Incoming: lost ${x.lost.map(n => n.toLowerCase()).join(', ')}.` : `Incoming: a crater ${Math.round(near.d)} m from ${near.q.tag}. Nothing lost.`, x.lost.length ? 'hit' : ''))
    }
    // the round ends: the battery stands at its new place
    const mv = result.moves[1]
    if (mv) {
      lines.push(li('▸', mv.moved > 0.5 ? `The battery moved ${Math.round(mv.moved)} m${mv.blocked ? `, then stopped: ${mv.blocked}` : ''}.` : `The battery couldn't move: ${mv.blocked || 'it is where it was sent'}.`))
      const c = fromMap(mv.to)
      place(gun, c.x, c.z)
      if (order.move && Math.hypot(order.move.x - mv.to.x, order.move.z - mv.to.z) < 1) { order.move = null; order.mode = 'shoot' } // arrived
    }
    // the front: what it lost and gained this round, and any segment that collapsed
    const now = new Set(myView.front.emplacements.map(e => e.id)), was = new Set(before.emplacements.map(e => e.id))
    const out = side => before.emplacements.filter(e => e.side === side && !now.has(e.id)).length
    const fresh = side => myView.front.emplacements.filter(e => e.side === side && !was.has(e.id)).length
    lines.push(li('⚔', `Front: lost ${out(1)} emplacement${out(1) === 1 ? '' : 's'}, knocked out ${out(2)} of theirs; ${fresh(1)} replacement${fresh(1) === 1 ? '' : 's'} came up, ${fresh(2)} of theirs.`))
    const pushed = myView.front.segments.filter(g => g.state === 'collapsing')
    if (pushed.length) lines.push(li('⚠', `Your front is outnumbered and being pushed back (${pushed.map(g => `${g.segment} ${Math.round(g.pushed * 100)}%`).join(', ')}): they have more barracks feeding it. Destroy one to even it out.`, 'hit'))
    for (const c of result.front.collapsed) {
      lines.push(li('⚑', c.side === 1 ? `Your ${c.segment} segment has collapsed: the enemy can push into it and fire into your flanks.`
        : `The enemy's ${c.segment} segment has collapsed: your emplacements push into it and fire into their flanks.`, c.side === 1 ? 'hit' : 'seen'))
    }
    if (myView.outcome) lines.unshift(li('★', `${END[myView.outcome.result]}: ${myView.outcome.reason}.`, 'hit'))
    $('#bdr').innerHTML = lines.join('')
    $('#bdrTurn').textContent = turn
    drawSeen()
    drawIntel()
    drawOwn()
    drawOrderMarks()
  }

  // the round in the cast's words: the shot, what the fog showed, what was lost, the front, and the end
  function toldOf(was) {
    const out = [], say = (event, values) => out.push(...lines(event, values))
    if (myView.outcome) say(`end.${myView.outcome.result}`, { reason: myView.outcome.reason })
    const shot = result.shots.find(x => x.side === 1)
    if (shot) {
      const record = myView.myShots.find(x => x.n === shot.n), hits = record.hits.filter(h => h.side !== 1)
      const target = fired.targetName.toLowerCase()
      if (hits.length) say('report.hit', { target, what: hits.map(h => h.name.toLowerCase()).join(', ') })
      else if (shot.impact) {
        const mm = miss(fromBattery(shot), shot.order.target, shot.impact)
        const told = `${Math.round(Math.abs(mm.long))} m ${mm.long > 0 ? 'long' : 'short'}, ${Math.round(Math.abs(mm.right))} m ${mm.right > 0 ? 'right' : 'left'}`
        say(Math.hypot(mm.long, mm.right) < 60 ? 'report.close' : 'report.miss', { target, miss: told })
      } else say('report.miss', { target, miss: 'off the map' })
      const seen = shot.seen.map(x => myView.detected.find(d => d.side === x.side && d.id === x.id)).filter(Boolean)
      if (seen.length) say('report.found', { what: seen.map(d => d.name.toLowerCase()).join(', ') })
      for (const h of hits.filter(h => h.kind === 'barracks')) say('report.enemyBarracksLost', { segment: h.id.split('-')[1] })
    } else say('report.held')
    for (const x of myView.incoming.filter(i => i.round === result.round)) {
      if (x.lost.length) { say('report.lost', { what: x.lost.map(n => n.toLowerCase()).join(', ') }); continue }
      const c = fromMap(x.impact), near = own.map(q => ({ q, d: Math.hypot(c.x - q.x, c.z - q.z) })).sort((a, b) => a.d - b.d)[0]
      if (near.d < 500) say('report.incoming', { distance: `${Math.round(near.d)} m`, near: near.q.name.toLowerCase() })
    }
    const lost = kind => myView.me[kind].filter(x => !x.alive && was[kind].find(y => y.id === x.id)?.alive)
    for (const d of lost('depots')) say('report.depotLost', { segment: d.segment })
    const barracksGone = lost('barracks')
    for (const b of barracksGone) say('report.barracksLost', { segment: b.segment, left: myView.me.barracks.filter(x => x.alive).length })
    const pushed = myView.front.segments.filter(g => g.state === 'collapsing')
    if (pushed.length && !barracksGone.length) say('report.pushed', { segments: pushed.map(g => `${g.segment} ${Math.round(g.pushed * 100)}%`).join(', ') })
    for (const c of result.front.collapsed) say(c.side === 1 ? 'report.collapsed' : 'report.enemyCollapsed', { segment: c.segment })
    return out
  }

  function drawOwn() {
    const alive = { battery: myView.me.battery.alive }
    for (const x of [...myView.me.barracks, ...myView.me.depots]) alive[x.id] = x.alive
    for (const q of own) {
      const ok = alive[q.id] !== false, tag = q.pin.el.querySelector('.tag')
      q.mesh.material = ok ? ownMat : lostMat
      tag.className = `tag ${ok ? 'b' : 'k'}`
      tag.textContent = ok ? q.tag : `${q.tag} ✕`
    }
    const fronts = (myView.front?.segments || []).map(g => `<li><span>Front, ${g.segment} · ${g.mine} v ${g.theirs}</span><span class="${g.state === 'holding' ? 'm' : 'd'}">${g.state.toUpperCase()}</span></li>`)
    $('#sector').innerHTML = fronts.join('') + own.map(q => `<li><span>${q.name}</span><span class="${alive[q.id] !== false ? 'm">STANDING' : 'd">DESTROYED'}</span></li>`).join('')
  }

  setPhase('setup')
  centre(1)

  const explained = new Set() // what has been explained this match
  // a tap on the map, in map metres
  function tap(x, z) {
    if (phase === 'setup') return setupTap(fromMap({ x, z }))
    if (arm === 'move' && battery().alive) return setMove({ x, z })
    // a tap on one of your own pieces: whoever runs it explains it, at length the first time in a match
    const c = fromMap({ x, z }), mine = own.map(q => ({ q, gap: Math.hypot(q.x - c.x, q.z - c.z) })).sort((a, b) => a.gap - b.gap)[0]
    if (mine.gap < 90) {
      const all = lines(`explain.${mine.q.kind}`)
      return explained.has(mine.q.kind) ? bark(all.slice(0, 1)) : (explained.add(mine.q.kind), talk(all))
    }
    if (!battery().alive) return
    // a tap on (or near) a detected structure aims at it; anywhere else, at that spot
    const near = (myView.detected || []).filter(d => d.alive).map(d => ({ d, gap: Math.hypot(d.x - x, d.z - z) })).sort((a, b) => a.gap - b.gap)[0]
    if (near && near.gap < 150) return targetSeen(near.d)
    // or an enemy emplacement on the front
    const em = myView.front.emplacements.filter(q => q.side !== 1).map(q => ({ q, gap: Math.hypot(q.x - x, q.z - z) })).sort((a, b) => a.gap - b.gap)[0]
    if (em && em.gap < 80) return setTarget({ x: em.q.x, z: em.q.z }, `Emplacement, ${em.q.segment}`)
    setTarget({ x, z }, 'Spot')
  }
  // your nation, picked on the splash after the map was made
  function recolour() {
    ownMat.emissiveColor = Color3.FromHexString(myNation().map); enemyMat.emissiveColor = Color3.FromHexString(theirNation().map)
    frontView.recolour()
  }
  return { tap, recolour, smoke, ambience }
}
