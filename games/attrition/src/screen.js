// The tactical screen: the map stays full screen, your advisors are the
// interface (see "Advisors are the interface" in the concept), and a round
// flows on by itself:
//   setup:   before round 1, lay out your battery, drone base, barracks and fuel depots
//   orders:  the round's clock runs (ORDERS 0:30); your standing order is kept from round to round
//   resolve: at zero, or on NEXT PHASE, the order goes in; every shell flies (fast playback) while the drones fly and a
//            battery drives, with the shell camera and the drone camera as pictures-in-pictures (src/pip.js)
//   report:  a short countdown (REPORT 0:05), then the next round; the cast sums it up beside the chips
//   over:    a battery is destroyed, a whole front collapsed, or you surrendered: you won, lost or drew
// Nothing waits on a confirmation: NEXT PHASE skips any wait, PAUSE stops the
// clock (against the AI it is always granted; auto-pause on big events is a
// setting in Help). The advisor chips at the left open full-screen dossiers
// (src/advisors.js, src/dossiers.js); the clock keeps running while you read.
// On the map: a tap on a target you can see makes it your primary; a long
// press sets a manual target and fires on it; with MOVE picked, a tap
// says where the battery goes; a tap on your own piece has its advisor
// explain it. SHOW ON MAP (SUPPLY's assets, Intelligence's targets) flies to a
// thing, marks it and shows its reach a while (src/reaches.js, src/drape.js). Pan, pinch and the rest are the camera's (src/camera.js).
// Your sector is the left third, the enemy's the right third; its layout is
// hidden, from the seed. The map's thirds north to south are the segments.
// Each round the screen builds your side's view (src/controller.js), turns
// your standing order into its order, and the round is resolved from the
// orders alone.
// Solo (the sandbox, against the AI) runs that here, in the page. In a match
// between people (`net`, src/net.js) the room runs it (rooms/src/attrition.ts):
// the screen sends its order, layout and "ready", follows the room's phases and
// clocks, and plays back the round the room sends; that path is marked
// "in a match" below. Both play back the same shape: playedFor in the rules,
// what this side may see of the round. Only drones uncover the enemy: the
// enemy sector's ground no drone has covered is darkened on its tiles
// (src/fog.js), and the enemy battery shows where it was last seen. An enemy
// piece has a model only once your view holds it (src/sight.js), so no camera
// can show one you haven't found.
// Everything drawn of the board is src/world.js's: the tiles, the pieces'
// models, the trenches, the decoration, craters, light and the day.
// Positions here are centred on the map (−half..half); the shared modules use
// map metres (0..size).
import { LEVELS, qualitySetting, setQualitySetting, startLevel } from './quality.js'
import { fogMode, setFogMode } from './fog.js'
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { Viewport } from '@babylonjs/core/Maths/math.viewport.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder.js'
import { CreateGreasedLine } from '@babylonjs/core/Meshes/Builders/greasedLineBuilder.js'
import { aimAt, miss, windFor } from './ballistics.js'
import { sectorsFor, seededLayout, pieces, nameOf, whyNot, KINDS } from './layout.js'
import { makeMatch, viewFor, resolveRound, playedFor, toOrder, surrender, logsOf } from './controller.js'
import { CARDS, ROUND } from './cards.js'
import { DIFFICULTY } from './ai.js'
import { choice, keepChoice } from './choice.js'
import { myNation, theirNation } from './nation.js'
import { lines, bark, hush, holdBarks, onLine, castName, face, BARK_QUEUE } from './dialog.js'
import { makeSmoke } from './smoke.js'
import { play, heard, preload, isMuted, setMuted, levelOf, setLevel } from './sound.js'
import { makeAmbience } from './ambience.js'
import { ADVISORS, unread } from './advisors.js'
import { makeDossiers, targetName } from './dossiers.js'
import { makeDrape } from './drape.js'
import { SPOT } from './view.js'
import { reachesOf, reachOf } from './reaches.js'
import { sightOf, myLoop, enemyLoop, stretchOf, headingOn } from './sight.js'
import { makePips, shellCamSetting, setShellCamSetting, droneCamSetting, setDroneCamSetting, repeatSetting, setRepeatSetting, foldSetting, setFoldSetting } from './pip.js'
import { LAYER } from './models.js'

const TURN_SECONDS = 30
const RECENT = 3 // the last few impacts show their settings on the map
const HOLD = 1200 // ms the cameras stay on the impact before the report
const REPORT_SECONDS = 5 // the report phase's countdown, then the next round by itself
const PLAYBACK_MIN = 4 // s: a round with no shell in it still shows its drones and drives

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]

export function makeScreen({ scene, canvas, camera, terrain, world, seed, side = 1, net = null, nations: nationsNow }) {
  const me = side, them = 3 - side // side ids: 1 plays the west sector; a match's guest plays 2, the east
  let duel = null // in a match between people: the room's side of things (below)
  const size = terrain.size, half = size / 2, s = size
  const groundY = world.groundY
  const nationOf = id => nationsNow()[id]
  const yawOf = id => id === 1 ? Math.PI / 2 : -Math.PI / 2 // pieces face the enemy
  const stateOf = (kind, alive) => alive ? 'ok' : kind === 'depot' ? 'burning' : 'lost'
  const at = (x, z, up = 0) => new Vector3(x, groundY(x, z) + up, z)
  const toMap = p => ({ x: p.x + half, z: p.z + half }), fromMap = p => ({ x: p.x - half, z: p.z - half })
  const km = m => m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`
  const deg = v => `${v.toFixed(2).padStart(6, '0')}°`
  const cap = t => t[0].toUpperCase() + t.slice(1)
  const bearing = (a, b) => ((Math.atan2(b.x - a.x, b.z - a.z) * 180 / Math.PI) + 360) % 360

  // ---------- things on the map ----------
  const mat = (hex) => { const m = new StandardMaterial(hex, scene); m.disableLighting = true; m.emissiveColor = Color3.FromHexString(hex); return m }
  // a piece's model (src/models.js); the square ones face the enemy, buildings keep their footprint's sides along x and z
  const model = (kind, id, layer = null) => world.models.piece({ kind, nation: nationOf(id), yaw: kind === 'battery' ? yawOf(id) : 0, layer })
  // your sector: the pieces you lay out, starting from the seed's layout (src/layout.js)
  const sectors = sectorsFor(size)
  const mySector = sectors[me - 1], theirSector = sectors[them - 1]
  const start = seededLayout(seed, terrain, mySector)
  const own = pieces().map(p => {
    const c = fromMap(start[p.id]), k = KINDS[p.kind]
    const q = { ...p, ...nameOf(p), x: c.x, z: c.z }
    q.model = model(p.kind, me); q.model.place(q.x, groundY(q.x, q.z), q.z)
    void k
    return q
  })
  const gun = own[0]
  const mapped = () => own.map(q => ({ ...q, ...toMap(q) }))
  function place(q, x, z, keep = false) { q.x = x; q.z = z; q.model.place(x, groundY(x, z), z); q.pin.move(x, z); if (!keep) keepClear() }
  // the enemy's, from the seed too: only for the match to begin with. Nothing of it is drawn until your view holds it
  // (in a match the enemy's layout is theirs to choose and the room's to keep: nothing of it here)
  const theirs = net ? null : seededLayout(seed, terrain, theirSector)
  const reveal = !net && new URLSearchParams(location.search).has('reveal') // ?reveal: show the enemy layout on the map too
  // decoration keeps off every building's footprint: yours, and the enemy's once found (a gap in it would tell on one that isn't)
  function keepClear() {
    const fp = (kind, x, z) => ({ x, z, w: KINDS[kind].w, d: KINDS[kind].d })
    const list = own.map(q => fp(q.kind, q.x + half, q.z + half))
    for (const d of myView.detected || []) list.push(fp(d.kind, d.x, d.z))
    if (myView.me?.base) list.push(fp('base', myView.me.base.x, myView.me.base.z))
    world.decor.set(list)
  }

  // ---------- labels pinned to the ground (HTML, placed every frame) ----------
  const layer = $('#pins'), list = []
  function pin(x, z, html, cls = 'pin') {
    const el = document.createElement('div'); el.className = cls; el.innerHTML = html; layer.append(el)
    const p = { el, pos: at(x, z, 2), move(nx, nz) { p.pos = at(nx, nz, 2) } }
    list.push(p); return p
  }
  own.forEach(q => { q.pin = pin(q.x, q.z, `<span class="tag b">${q.tag}</span>`) })
  camera.layerMask = LAYER.all | LAYER.map
  if (reveal) { // a look behind the fog, for trying things out: the enemy layout on the map (and only there), tagged grey
    pieces().forEach(p => { const c = fromMap(theirs[p.id]); model(p.kind, them, LAYER.map).place(c.x, groundY(c.x, c.z), c.z); pin(c.x, c.z, `<span class="tag k">${nameOf(p).tag} ?</span>`) })
  }
  for (const [name, z] of [['NORTH', s / 3], ['CENTRE', 0], ['SOUTH', -s / 3]]) pin(-half + 0.04 * s, z, `<span class="tag k sector">${name}</span>`)
  const east = me === 1 ? 1 : -1 // where the enemy is
  pin(-east * s / 3, 0.45 * s, '<span class="tag sector">YOUR SECTOR</span>')
  pin(0, 0.45 * s, '<span class="tag sector">NO MAN’S LAND</span>')
  pin(east * s / 3, 0.45 * s, '<span class="tag k sector">ENEMY SECTOR · HIDDEN</span>')
  // the front across no man's land (src/trenches.js): shown once the match starts
  const frontView = world.front({ pin, me })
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
      if (p.head !== undefined) { // the way it flies, as it looks from here
        const a = p.head, r = Vector3.Project(p.pos.add(new Vector3(Math.sin(a) * 60, 0, Math.cos(a) * 60)), Matrix.IdentityReadOnly, m, g)
        p.el.querySelector('.way').setAttribute('transform', `rotate(${Math.round(Math.atan2(r.x - q.x, q.y - r.y) * 180 / Math.PI)})`)
        p.el.classList.toggle('near', camera.radius < 1500) // close in, off the drone itself
      }
      const show = q.z > 0 && q.z < 1 && q.x > -50 && q.x < w + 50 && q.y > -50 && q.y < h + 50
      p.el.style.display = show ? '' : 'none'
      if (show) p.el.style.translate = `${q.x}px ${q.y}px`
    }
  })

  // ---------- the match: your side (1) and the stand-in opponent (2), made when you start ----------
  let match = null, myView = { wind: windFor(seed, 1) }
  keepClear()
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
    $('#vs').innerHTML = myNation().emblem + (ai ? `${myNation().short.toUpperCase()} v AI · ${level.toUpperCase()}` : `${myNation().short.toUpperCase()} · SANDBOX`)
    match = makeMatch({ seed, size, terrain, sides: [
      { id: 1, sector: sectors[0], layout: Object.fromEntries(mapped().map(q => [q.id, { x: q.x, z: q.z }])), xp: xpStart },
      { id: 2, sector: sectors[1], layout: theirs, xp: ai ? DIFFICULTY[level].xp : 0 },
    ] })
    // a dev hook: the match's event and input logs, as JSON, and where the screen stands (the smoke checks read it)
    window.__attrition = { logs: () => logsOf(match), view: () => structuredClone(myView), state: () => ({ phase, turn, secs, paused, open, order: structuredClone(order), outcome: myView.outcome }) }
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
    camera.flyTo({ x: picked.x, z: picked.z, radius: Math.max(camera.radius * 0.8, 0.25 * s), tilt: camera.beta })
  }
  $('#startBtn').onclick = () => { if (net) return duel.start(); begin(); drawPieces() }
  function setupTap(c) {
    const near = own.find(q => q !== picked && Math.hypot(q.x - c.x, q.z - c.z) < 100)
    if (near) { picked = near; drawPieces(); say(''); return } // a tap on another piece picks it
    const why = whyNot(terrain, mySector, picked, c.x + half, c.z + half, mapped())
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
  const centre = () => camera.flyTo({ x: 0, z: 0, radius: far, az: 0 })
  $('#centreBtn').onclick = () => centre()

  // ---------- the order: standing until you change it (src/controller.js) ----------
  // fire: what the battery fires on (the primary of your list, your manual spot, or nothing);
  // prio: your own order of the list, or null for the view's; arm: 'move' while the next tap says where the battery goes
  const order = { fire: 'primary', manual: null, prio: null, mode: 'shoot', move: null, drone: null, override: false } // drone: this round's drone order, or null
  let arm = null
  const battery = () => myView.me.battery // map metres, as the view has it
  // the override: azimuth, elevation and charge, in steps of 0.01 and 0.1, or an exact value typed in
  const aim = { az: 0, el: 40, ch: 60 }
  const LIMIT = { el: [1, 85], ch: [5, 100] }
  const keep = (k, v) => Math.round((k === 'az' ? ((v % 360) + 360) % 360 : Math.min(LIMIT[k][1], Math.max(LIMIT[k][0], v))) * 100) / 100
  function setAim(a) { Object.assign(aim, a); for (const e of $$('#dossier input.exact')) if (document.activeElement !== e) e.value = aim[e.dataset.k].toFixed(2) }
  // the override starts from the last shot at what the battery fires on, or from its bearing and plotted range with no wind
  function overrideFrom() {
    const c = dossiers.current(), b = battery()
    if (!c) return
    const last = [...myView.myShots].reverse().find(x => c.key ? x.key === c.key : x.target && Math.hypot(x.target.x - c.point.x, x.target.z - c.point.z) < 1)
    if (last) return setAim({ az: last.aim.az, el: last.aim.el, ch: last.aim.charge })
    setAim({ az: keep('az', bearing(b, c.point)), el: 40, ch: keep('ch', aimAt(b, c.point, 40).charge) })
  }
  const orderNow = () => toOrder({ fire: order.fire, manual: order.manual, priorities: order.prio, mode: order.mode, move: order.move, drone: order.drone,
    override: order.override ? { az: aim.az, el: aim.el, charge: aim.ch } : null })
  const settings = a => `${deg(a.az)} · ${a.el.toFixed(2)}° · ${a.charge.toFixed(2)}%`
  /** A long-press: fire on that spot of the ground, until you set another. */
  function setManual(p) {
    order.manual = { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 }
    order.fire = 'manual'
    if (order.override) overrideFrom()
    changed()
    bark(lines('aim.target', { target: 'the manual target', distance: km(Math.hypot(p.x - battery().x, p.z - battery().z)) }))
  }
  /** A tap on a target you can see: it goes on top of your list, and the battery fires on the primary. */
  function makePrimary(key) {
    order.prio = [key, ...dossiers.targets().map(t => t.key).filter(k => k !== key)]
    order.fire = 'primary'
    if (order.override) overrideFrom()
    changed()
    const t = dossiers.targets()[0], b = battery()
    if (t) bark(lines('aim.target', { target: targetName(t).toLowerCase(), distance: km(Math.hypot(t.x - b.x, t.z - b.z)) }))
  }
  /** Intelligence's ▲▼: a row (one target, or a segment's emplacements) up or down the list. */
  function reorder(i, d) {
    const rows = dossiers.targetRows(), j = i + d
    if (j < 0 || j >= rows.length) return
    ;[rows[i], rows[j]] = [rows[j], rows[i]]
    order.prio = rows.flatMap(r => r.keys)
    if (order.fire === 'primary' && order.override) overrideFrom()
  }
  function setMove(p) { // inside your own sector only, as the rules keep it
    const m = CARDS.battery.margin, x = Math.min(mySector.x1 - m, Math.max(mySector.x0 + m, p.x)), z = Math.min(size - m, Math.max(m, p.z))
    order.move = { x: Math.round(x), z: Math.round(z) }; order.mode = 'move'; arm = null
    pill(x !== p.x || z !== p.z ? 'ONLY INSIDE YOUR SECTOR · MOVING TO ITS EDGE' : 'MOVING · NO SHOT WHILE IT DRIVES', 2200); changed()
  }
  /** The order changed, or what you know: the marks on the map, the chips and the open dossier follow. */
  function changed() {
    duel?.changed() // in a match: the room hears your order (or layout) as it stands
    if (match && !order.override && battery().alive) overrideFrom() // the override's fields show where the crew would start from
    drawOrderMarks(); drawChips(); drawDossier(); drawUnit()
  }
  function drawOrderMarks() {
    const c = match ? dossiers.current() : null
    const onTag = !!(c?.key && seenOnMap.has(c.key)) // a detected structure shows it on its own tag
    aimPin.off = !c || onTag
    for (const [key, it] of seenOnMap) it.pin.el.querySelector('.tag').classList.toggle('aimed', key === c?.key)
    if (c && !onTag) {
      const q = fromMap(c.point); aimPin.move(q.x, q.z)
      aimPin.el.querySelector('.tag').textContent = order.fire === 'manual' ? '✛ MANUAL' : '✛ PRIMARY'
    }
    const moving = !!(match && order.mode === 'move' && order.move)
    movePin.off = !moving
    moveLine?.dispose(); moveLine = null
    if (moving) {
      const a = fromMap(battery()), c = fromMap(order.move)
      movePin.move(c.x, c.z)
      const pts = []
      for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push(at(a.x + (c.x - a.x) * u, a.z + (c.z - a.z) * u, 6)) }
      moveLine = CreateLines('move', { points: pts }, scene); moveLine.color = Color3.FromHexString(myNation().light)
    }
    drawReaches()
  }

  // ---------- the advisors: chips at the left, a dossier each (src/advisors.js, src/dossiers.js) ----------
  const read = {} // advisor id → the last event seq read in their dossier
  const faces = {} // role → the expression their last line ended on
  const ui = { round: 0, past: false, help: 'settings', reaches: false } // Intelligence's report tab; past shots shown on the map; Help's tab; REACHES ALL
  let open = null // the open dossier's advisor
  const AUTOPAUSE = 'attrition.autopause'
  let autopause = (() => { try { return localStorage.getItem(AUTOPAUSE) !== '0' } catch { return true } })()
  let surrendering = 0 // SURRENDER asks once more, for 3 s
  const hooks = { tutorial: null, pause: null, quality: null } // main.js: replay the tutorial, set the picture's quality level; slice 4: ask the other player to pause
  const dossiers = makeDossiers({
    view: () => match ? myView : null, order, aim, arm: () => arm, size, ui,
    own: () => own.map(q => ({ name: q.name, tag: q.tag, ...toMap(q) })),
    settings: () => ({ levels: { effects: levelOf('effects'), voices: levelOf('voices'), ambience: levelOf('ambience') }, muted: isMuted(), autopause, surrendering: !!surrendering, quality: qualitySetting(), qualityNow: world.level.name, fog: fogMode(), shellCam: shellCamSetting(), droneCam: droneCamSetting(), mouse: matchMedia('(any-pointer: fine)').matches }),
  })
  const chipsEl = $('#chips')
  chipsEl.innerHTML = ADVISORS.map(a => `<button class="chip" data-id="${a.id}" aria-pressed="false"><img alt="" width="54" height="54"><span class="tag">${a.tag}</span><b class="count" hidden></b></button>`).join('')
    + '<button id="mapBtn" hidden>DISMISS</button>'
  function drawChips() {
    const counts = match ? unread(myView.events, me, read) : {}
    for (const a of ADVISORS) {
      const el = chipsEl.querySelector(`[data-id=${a.id}]`), u = counts[a.id] || { count: 0 }
      el.setAttribute('aria-pressed', String(open === a.id))
      const n = el.querySelector('.count'); n.hidden = !u.count; n.textContent = u.count; n.classList.toggle('bad', !!u.bad)
      el.setAttribute('aria-label', `${a.title}, ${castName(a.role)}${u.count ? `, ${u.count} new` : ''}`)
      // the face: how things stand for the front, else how their last line ended
      const mood = a.id === 'front' && myView.front?.segments.some(g => g.state === 'collapsing') ? 'alarmed' : faces[a.role] || 'neutral'
      const key = `${myNation().id}/${mood}`
      if (el.dataset.face !== key) { el.dataset.face = key; face(el.querySelector('img'), myNation(), a.role, mood) }
    }
    $('#mapBtn').hidden = !open
  }
  function openDossier(id) {
    open = id
    drawCameras()
    if (id && match) read[id] = unread(myView.events, me, read)[id].last // opening marks its events read
    document.body.classList.toggle('dossier', !!id)
    $('#dossier').hidden = !id
    if (id) { play('ui-open', { bus: 'ui' }); arm = null }
    drawChips(); drawDossier()
    onOpen.forEach(f => f(id))
  }
  const onOpen = new Set() // the tutorial listens
  function drawDossier() {
    if (!open) return
    if (document.activeElement?.matches?.('#dossier input.exact')) return // not while a value is being typed
    if (open && match) read[open] = Math.max(read[open] ?? -1, unread(myView.events, me, read)[open].last) // what you can see is read
    const a = ADVISORS.find(x => x.id === open)
    $('#dosTitle').textContent = a.title; $('#dosWho').textContent = castName(a.role)
    $('#dosBody').innerHTML = dossiers.render(open)
    $('#dossier').dataset.id = open
  }
  chipsEl.onclick = e => {
    const b = e.target.closest('button'); if (!b) return
    if (b.id === 'mapBtn') return openDossier(null)
    openDossier(open === b.dataset.id ? null : b.dataset.id) // the open chip again closes it
  }
  /** SHOW ON MAP: closes the dossier, flies to the thing, marks it and shows its reach a while. */
  function showOnMap(key) {
    const p = dossiers.find(key); openDossier(null)
    if (!p) return
    const c = fromMap(p), reach = p.kind === 'battery' || p.kind === 'drone' ? 0 : reachOf(p.kind)?.r ?? 0 // the gun's reach would be most of the board
    camera.flyTo({ x: c.x, z: c.z, radius: Math.max(2400, 2.2 * reach), tilt: Math.min(1, camera.beta) })
    focusOn(key, c)
  }
  holdBarks(() => !!open) // remarks wait while a dossier covers the map
  // a remark sits beside its speaker's chip, and the chip's face follows what they said
  onLine((line, when) => {
    if (when === 'start') {
      const a = ADVISORS.find(x => x.role === line.role), el = a && chipsEl.querySelector(`[data-id=${a.id}]`)
      const top = el && getComputedStyle(chipsEl).display !== 'none' ? el.getBoundingClientRect().top : 0
      $('#bark').style.top = top ? `${Math.round(Math.min(top, innerHeight - 110))}px` : ''
    } else { faces[line.role] = line.expression; drawChips() }
  })
  // the dossiers' buttons
  const body = $('#dosBody')
  const onAct = e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return
    const act = b.dataset.act, v = b.dataset.v
    if (act === 'fire') {
      order.fire = v
      if (v === 'manual' && !order.manual) pill('LONG-PRESS THE MAP FOR A MANUAL TARGET', 2400)
      if (order.override) overrideFrom()
    } else if (act === 'mode') {
      order.mode = v
      if (v === 'move') { openDossier(null); arm = 'move'; pill('TAP WHERE THE BATTERY GOES') } else { order.move = null; arm = null }
    } else if (act === 'drone') {
      const d = myView.me.drone
      order.drone = v === d.order && v !== 'recall' ? null : v // its standing segment again: nothing to change
      pill(v === 'recall' ? 'DRONE RECALLED · HOME THIS ROUND' : v === 'follow' ? 'DRONE FOLLOWS THE PRIMARY' : `DRONE TO THEIR ${v.toUpperCase()}`, 1800)
    } else if (act === 'helptab') ui.help = v
    else if (act === 'override') { order.override = !order.override; if (order.override) overrideFrom() }
    else if (act === 'nudge') { if (e.detail === 0 && order.override) nudge(b) } // the keyboard's Enter; a finger is pointerdown's
    else if (act === 'up' || act === 'down') reorder(+b.dataset.i, act === 'up' ? -1 : 1)
    else if (act === 'show') return showOnMap(b.dataset.key)
    else if (act === 'cam') setDroneCamSetting(!droneCamSetting())
    else if (act === 'shellcam') { setShellCamSetting(v); drawCameras() }
    else if (act === 'advisor') return openDossier(v)
    else if (act === 'primary') return makePrimary(v)
    else if (act === 'reaches') ui.reaches = !ui.reaches
    else if (act === 'round') ui.round = +v
    else if (act === 'past') { ui.past = !ui.past; showShots() }
    else if (act === 'mute') setMuted(!isMuted())
    else if (act === 'quality') { setQualitySetting(v); hooks.quality?.(v === 'auto' ? LEVELS[startLevel().name] : LEVELS[v]) }
    else if (act === 'fog') { setFogMode(v); world.refog(v) }
    else if (act === 'autopause') { autopause = !autopause; try { localStorage.setItem(AUTOPAUSE, autopause ? '1' : '0') } catch { } }
    else if (act === 'tutorial') { openDossier(null); const was = paused; setPaused(true); hooks.tutorial?.(() => setPaused(was)); return }
    else if (act === 'restart') return restart(new URLSearchParams(location.search).get('seed'))
    else if (act === 'surrender') {
      if (!surrendering) surrendering = setTimeout(() => { surrendering = 0; drawDossier() }, 3000)
      else { clearTimeout(surrendering); surrendering = 0; return giveUp() }
    }
    changed()
  }
  body.addEventListener('click', onAct); $('#unitBody').addEventListener('click', onAct)
  // − and + step by 0.01, −− and ++ by 0.1; hold one down and it repeats
  const nudge = b => { const k = b.dataset.k; setAim({ [k]: keep(k, aim[k] + Number(b.dataset.by)) }) }
  body.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-act=nudge]'); if (!b || !order.override) return
    e.preventDefault(); nudge(b)
    let again = 0
    const wait = setTimeout(() => { again = setInterval(() => nudge(b), 70) }, 400)
    const stop = () => { clearTimeout(wait); clearInterval(again); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop) }
    addEventListener('pointerup', stop); addEventListener('pointercancel', stop)
  })
  body.addEventListener('focusin', e => { if (e.target.matches('input.exact')) e.target.select() })
  body.addEventListener('keydown', e => {
    const i = e.target.closest('input.exact')
    if (i && (e.key === 'Enter' || e.key === 'Escape')) { if (e.key === 'Escape') i.value = aim[i.dataset.k].toFixed(2); i.blur() }
  })
  body.addEventListener('focusout', e => {
    const i = e.target.closest('input.exact'); if (!i) return
    const v = parseFloat(i.value.replace(',', '.'))
    if (Number.isFinite(v)) setAim({ [i.dataset.k]: keep(i.dataset.k, v) })
    i.value = aim[i.dataset.k].toFixed(2)
  })
  body.addEventListener('input', e => {
    const r = e.target.closest('input[data-level]'); if (!r) return
    setLevel(r.dataset.level, r.value / 100); r.style.setProperty('--p', r.value + '%')
  })

  // ---------- PAUSE and NEXT PHASE, beside the centre button ----------
  let paused = false
  function setPaused(on) {
    paused = on
    $('#pauseBtn').setAttribute('aria-pressed', String(on)); $('#pauseBtn').setAttribute('aria-label', on ? 'Resume' : 'Pause')
    $('#paused').hidden = !on
    drawClock()
  }
  // against the AI, pausing is always granted; with two players (slice 4) the room will ask the other side first: hooks.pause
  $('#pauseBtn').onclick = () => (hooks.pause || setPaused)(!paused)
  $('#skipBtn').onclick = () => nextPhase()
  /** NEXT PHASE: on past anything waiting. */
  function nextPhase() {
    if (phase === 'setup') return $('#startBtn').click()
    if (phase === 'aim') return setPhase('locked')
    if (phase === 'locked') return net ? null : setPhase('resolve') // in a match: the room resolves when both are ready
    if (phase === 'resolve') return flights.length ? finish(true) : toReport()
    if (phase === 'report') return nextRound()
  }

  // ---------- fog: what your shells' paths have shown, on the map and one panel each ----------
  const seenOnMap = new Map() // "side:id" → { mesh, pin }
  const enemyName = d => d.kind === 'battery' ? 'Enemy battery' : d.name
  function drawSeen() {
    for (const d of sightOf(myView)) {
      if (d.side === me || !KINDS[d.kind] || d.kind === 'battery') continue // the front draws its own, drawGhost the battery
      const c = fromMap(d), tagText = nameOf(d).tag, ok = d.state === 'ok'
      let it = seenOnMap.get(d.key)
      if (!it) {
        it = { model: model(d.kind, them), pin: pin(c.x, c.z, '<span class="tag r"></span>') }
        it.model.place(c.x, groundY(c.x, c.z), c.z)
        seenOnMap.set(d.key, it)
        keepClear()
      }
      it.model.setState(d.state)
      const tag = it.pin.el.querySelector('.tag')
      tag.className = `tag ${ok ? 'r' : 'k'}`; tag.textContent = ok ? tagText : `${tagText} ✕`
    }
  }
  // ---------- what the drones know: your drone and its pattern, the enemy's over your ground, covered ground, the enemy battery ----------
  const ALOFT = 120 // m above the ground a drone is drawn (it flies higher; drawn there it would leave the view)
  const DRONE_SCALE = 9 // drawn this many times its size, so it reads from above
  const LOOP = { near: 700, points: 40 } // m each way of the drone its loop is bright, and in how many points
  // a drone on the map: its model, a mark in its side's colour with an arrow for the way it flies, and its loop
  const drape = makeDrape({ scene, canvas, camera, groundY, size })
  const marker = (id, cls) => {
    const make = () => world.models.piece({ kind: 'drone', nation: nationOf(id), scale: DRONE_SCALE, layer: id === me ? LAYER.map | LAYER.shell : null }) // your drone's camera doesn't see your drone
    const m = make(); m.setVisible(false)
    const p = pin(0, 0, '<svg viewBox="-17 -17 34 34" aria-hidden="true"><path class="way" d="M0 -16 L5.5 -8.5 H-5.5 Z"/><circle class="disc" r="8.5"/><path class="craft" d="M-4 -4 L4 4 M4 -4 L-4 4"/></svg><b></b>', `pin dronemark ${cls}`)
    p.off = true
    let last = null, from = null, loop = null, lines = null, drawnLoop = null // from: where its heading was last taken
    // the loop, faint, and bright where the drone is now
    function setLoop(l) {
      const key = l ? JSON.stringify(l) + nationOf(id) : null
      if (key === drawnLoop) return
      drawnLoop = key; loop = l; lines?.forEach(x => x.dispose()); lines = null
      if (!l) return
      const colour = (id === me ? myNation() : theirNation()).map, all = []
      l.forEach((a, i) => { const b = l[(i + 1) % l.length], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 80); for (let k = 0; k < n; k++) all.push(fromMap({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n })) })
      lines = [drape.edge(all.length, { colour, alpha: 0.45, px: 1.5, closed: true }), drape.edge(LOOP.points, { colour, px: 3.5 })]
      lines[0].set(all); lines[1].show(false)
    }
    return {
      model: m, pin: p, setLoop,
      get at() { return last },
      show(x, z) {
        const way = from ? Math.hypot(x - from.x, z - from.z) : 0, turned = way > 3 && way < 1500, yaw = turned ? Math.atan2(x - from.x, z - from.z) : last?.yaw ?? headingOn(loop, toMap({ x, z }))
        if (!from || way > 3) from = { x, z }
        m.setVisible(true); m.place(x, groundY(x, z) + ALOFT, z, yaw); last = { x, z, yaw }
        p.off = false; p.head = yaw; p.pos = at(x, z, ALOFT)
        const near = loop && stretchOf(loop, toMap({ x, z }), LOOP.near, LOOP.points)
        if (near) lines[1].set(near.map(fromMap))
        lines?.[1].show(!!near)
      },
      hide() { m.setVisible(false); p.off = true; last = from = null; lines?.[1].show(false) },
    }
  }
  const myDrone = marker(me, 'mine'), enemyDrone = marker(them, 'theirs')
  // the enemy sector's ground no drone of yours has covered: darker, tinted toward the enemy, on the tiles themselves (src/fog.js)
  let coverCount = -1
  function drawCover(force = false) {
    const open = new Set(myView.uncovered)
    if (open.size === coverCount && !force) return
    coverCount = open.size
    world.fog(open, theirSector, theirNation().map)
  }
  // the enemy battery: solid while a drone sees it, a ghost where it was last seen otherwise, with its round
  const ghost = { model: null, pin: pin(0, 0, '<span class="tag k">BATTERY?</span>') }
  ghost.pin.off = true
  function drawGhost() {
    const g = myView.enemy.battery
    if (!g) { ghost.pin.off = true; ghost.model?.setVisible(false); return }
    const c = fromMap(g)
    if (!ghost.model) ghost.model = model('battery', them)
    ghost.model.setVisible(true); ghost.model.place(c.x, groundY(c.x, c.z), c.z)
    ghost.model.setState(g.seen ? 'ok' : 'ghost')
    ghost.pin.off = false; ghost.pin.move(c.x, c.z)
    const tag = ghost.pin.el.querySelector('.tag')
    tag.className = `tag ${g.seen ? 'r' : 'k'}`; tag.textContent = g.seen ? 'ENEMY BATTERY' : `BATTERY? R${g.round}`
  }
  // your drone where it flies, with its loop; the enemy's over your ground
  function drawDrones() {
    const d = myView.me.drone, c = fromMap(d), e = myView.enemy.drones[0]
    myDrone.setLoop(myLoop(myView))
    myDrone.pin.el.querySelector('b').textContent = d.hp < CARDS.drone.hits ? `${d.hp}/${CARDS.drone.hits}` : ''
    if (d.flying) myDrone.show(c.x, c.z); else myDrone.hide()
    enemyDrone.setLoop(e ? enemyLoop(myView, e) : null)
    if (e) { const q = fromMap(e); enemyDrone.show(q.x, q.z) } else enemyDrone.hide()
    drawCameras()
  }
  function drawIntel() {
    if (!match || !myView.me) return
    drawCover(); drawGhost(); drawDrones(); drawReaches()
  }
  // ---------- how far things reach (src/reaches.js), in their side's colour ----------
  const circles = new Map() // key → { drawn, sig }
  let focus = null // { key }: the unit picked: tapped on the map, or by SHOW ON MAP
  const FILL = { battery: 0.05, drone: 0.12, depot: 0.09, barracks: 0.14, emplacement: 0.035 } // the wider and the more of them, the fainter
  function drawReaches() {
    const list = match && myView.me && phase !== 'setup'
      ? reachesOf(playing(), { all: ui.reaches, focus: focus?.key, supply: arm === 'move' || order.mode === 'move' || (myView.me.battery.alive && !myView.me.battery.supplied) }) : []
    const want = new Set(), many = list.filter(r => r.kind === 'emplacement' || r.kind === 'depot')
    for (const r of list) {
      // neighbours of a kind share one outline
      const near = many.filter(o => o !== r && o.side === r.side && o.kind === r.kind)
      const sig = [r.x, r.z, r.r, r.side === me ? myNation().id : theirNation().id, ...near.map(o => o.key)].join()
      want.add(r.key)
      if (circles.get(r.key)?.sig === sig) continue
      circles.get(r.key)?.drawn.dispose()
      const c = fromMap(r), rest = near.map(o => ({ ...fromMap(o), r2: (o.r - 1) ** 2 }))
      circles.set(r.key, { sig, drawn: drape.circle({ x: c.x, z: c.z, r: r.r, inner: r.inner, colour: (r.side === me ? myNation() : theirNation()).map, alpha: FILL[r.kind],
        under: rest.length ? (x, z) => rest.some(o => (x - o.x) ** 2 + (z - o.z) ** 2 < o.r2) : null }) })
    }
    for (const [key, c] of circles) if (!want.has(key)) { c.drawn.dispose(); circles.delete(key) }
  }
  /** The view, with the drones the playback shows in the air (one may take off, or come over, in this round). */
  function playing() {
    if (!movers.length) return myView
    const first = t => ({ x: t[0][0], z: t[0][2] }), d = result.drone?.track, e = result.enemyDrone?.track
    return { ...myView, me: { ...myView.me, drone: d ? { ...myView.me.drone, ...first(d), flying: true } : myView.me.drone }, enemy: { ...myView.enemy, drones: e ? [first(e)] : myView.enemy.drones } }
  }
  /** During the playback a reach goes along with its battery or drone. */
  function moveReach(key, x, z) { const c = circles.get(key); if (c) { c.sig = ''; c.drawn.move(x, z) } }
  // the mark on what you opened or asked to see: four corners round it, pulsing, wherever the camera is
  const mark = pin(0, 0, '<i></i>', 'pin focusmark')
  mark.off = true
  function focusOn(key, c) {
    focus = { key, fold: false }
    mark.move(c.x, c.z); mark.off = false
    drawReaches(); drawUnit()
  }
  function dropFocus() { if (!focus) return; focus = null; mark.off = true; drawReaches(); drawUnit() }
  /** The unit the panel shows: the one picked, else your drone (unless switched off); its key, or null. */
  const shown = () => focus?.key ?? (droneCamSetting() ? `${me}:drone` : null)
  /** A unit as the view has it now (a drone where it flies): in map metres, or null when it is out of sight. */
  function unitNow(key = shown()) {
    const d = key === `${me}:drone` ? myDrone : key === `${them}:drone` ? enemyDrone : null
    const p = sightOf(myView).find(p => p.key === key), side = d === enemyDrone ? them : me
    if (d?.at) return { key, side, kind: 'drone', state: 'ok', ...p, ...toMap(d.at) }
    if (key === `${me}:battery`) return { ...p, ...toMap(gun) } // it may be driving
    return p || dossiers.assets().find(a => a.key === key) || null
  }
  /** The unit panel: its camera, what you know of it, its orders. */
  function drawUnit() {
    if (!match || !myView.me) return drawCameras()
    if (focus && !unitNow()) { focus = null; mark.off = true; drawReaches() } // out of sight: back to your drone
    const key = shown(), u = key && dossiers.unit(key, unitNow())
    if (u) {
      const fold = focus ? focus.fold : foldSetting()
      $('#unitName').textContent = u.name
      $('#unit').classList.toggle('theirs', !u.mine); $('#unit').classList.toggle('picked', !!focus); $('#unit').classList.toggle('fold', fold)
      $('#unitFold').textContent = fold ? '▲' : '▼'; $('#unitFold').setAttribute('aria-expanded', String(!fold))
      $('#unitLoop').hidden = !(key === `${me}:drone` && clip); $('#unitLoop').setAttribute('aria-pressed', String(repeatSetting()))
      if ($('#unitBody').innerHTML !== u.html) $('#unitBody').innerHTML = u.html
    }
    drawCameras()
  }
  $('#unitSpot').innerHTML = SPOT
  $('#unitClose').onclick = () => { if (focus) return dropFocus(); setDroneCamSetting(false); drawUnit() } // a unit picked: back to your drone; your drone: off, and back from SUPPLY's CAM
  $('#unitFold').onclick = () => { if (focus) focus.fold = !focus.fold; else setFoldSetting(!foldSetting()); drawUnit() }
  $('#unitLoop').onclick = () => { setRepeatSetting(!repeatSetting()); drawUnit() }
  $('#unitSpot').onclick = () => {
    const key = shown(), p = unitNow(); if (!p) return
    const c = fromMap(p), fold = focus ? focus.fold : foldSetting()
    camera.flyTo({ x: c.x, z: c.z, radius: Math.min(camera.radius, 3600), tilt: Math.min(1, camera.beta) })
    focusOn(key, c); focus.fold = fold; drawUnit()
  }
  // during the playback: the battery drives and the drones fly along their tracks, in step with the shells
  let movers = []
  let clip = null // your drone's last flight, to repeat: { pts (world), round, t, lost }
  let fallen = false // shot down in this playback: its camera has no signal from there
  function startMovers(dur) {
    movers = []; fallen = false
    const share = track => Math.min(1, (track.length - 1) * 5 / Math.max(1, result.seconds)) // tracks keep a point every 5 s
    const each = [[result.moved?.track, (x, z) => { place(gun, x, z); moveReach(`${me}:battery`, x, z) }], [result.drone?.track, (x, z) => { myDrone.show(x, z); moveReach(`${me}:drone`, x, z) }], [result.enemyDrone?.track, (x, z) => { enemyDrone.setLoop(enemyLoop(myView, toMap({ x, z }))); enemyDrone.show(x, z); moveReach(`${them}:drone`, x, z) }]]
    for (const [track, put] of each) if (track?.length > 1) movers.push({ put, pts: track.map(p => fromMap({ x: p[0], z: p[2] })), t: 0, dur: Math.max(0.5, dur * share(track)), lost: track === result.drone?.track && !!result.drone.lost })
    if (result.drone?.track.length > 1) clip = { lost: !!result.drone.lost, pts: result.drone.track.map(p => fromMap({ x: p[0], z: p[2] })), round: result.round, t: 0 }
    drawReaches()
  }
  function stepMovers(dt) {
    for (const m of movers) {
      m.t = Math.min(1, m.t + dt / m.dur)
      const n = m.pts.length - 1, i = m.t * n, k = Math.min(n - 1, Math.floor(i)), u = i - k, a = m.pts[k], b = m.pts[k + 1]
      m.put(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u)
      if (m.lost && m.t >= 1) fallen = true
    }
  }
  function stopMovers() { stepMovers(1e9); movers = [] }

  // ---------- the cameras: in the corner, the drone's while it is in the air and the shell's while shells fly (src/pip.js) ----------
  // The labels belong to the map: they are cut away where a picture stands.
  const cut = boxes => {
    layer.style.clipPath = boxes.length ? `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${boxes.map(b => `M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}Z`).join('')}")` : ''
  }
  const pips = makePips({ scene, canvas, look: world.look, models: world.models, size, onLayout: cut })
  const sharp = () => scene.getEngine().getRenderWidth() / Math.max(1, canvas.clientWidth)
  const shellPip = pips.pip({ name: 'shell', el: $('#shellView'), layer: LAYER.shell, density: sharp, samples: 4 })
  const enemyPip = pips.pip({ name: 'incoming', el: $('#incomingView'), layer: LAYER.shell, density: sharp, z: 1 })
  const unitPip = pips.pip({ name: 'unit', el: $('#unitView'), layer: LAYER.shell, every: 2, density: () => 1, fov: 1, small: true })
  let shells = null // while shells fly: { title, short, both, enemy }
  let droneLost = false // shot down this round: its camera stays on where, until the next orders
  /** What is on screen now, from what flies and what you picked. */
  function drawCameras() {
    const how = shells && !open ? shellCamSetting() : 'off', big = how === 'big', el = $('#shell')
    el.hidden = how === 'off'; el.classList.toggle('big', big); el.classList.toggle('enemy', !!shells?.enemy)
    if (shells) $('#camTitle').textContent = big ? shells.title : shells.short
    $('#incoming').hidden = !(big && shells.both)
    shellPip.show(how !== 'off'); enemyPip.show(big && shells.both)
    // the unit panel has the corner; the shell's picture stands beside it. An open dossier covers both
    const unit = !!match && !!shown() && !open && !big && phase !== 'setup' && (phase !== 'over' || !!focus)
    $('#unit').hidden = !unit; el.classList.toggle('beside', unit); unitPip.show(unit)
  }
  function shellCamera(now) { shells = now || null; drawCameras() }
  $('#shell').onclick = () => { setShellCamSetting(shellCamSetting() === 'big' ? 'small' : 'big'); drawCameras() } // big and small, on a tap
  $('#shell').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') $('#shell').click() }
  // your drone's camera flies where the drone does, looking down and ahead; it turns a corner over a moment.
  // Between playbacks it flies the last flight over and over (REPEAT), or hangs where the drone is
  const CLIP = { seconds: 10, hold: 0.8, snow: 2.5 } // s: hold, after its end; snow, instead, when it was shot down there
  const droneAt = { y: 0, yaw: 0, to: null, live: true }
  const repeating = () => !!clip && repeatSetting() && !movers.length && phase !== 'resolve'
  function clipPose(dt) {
    clip.t += dt
    if (clip.t > CLIP.seconds + (clip.lost ? CLIP.snow : CLIP.hold)) { clip.t = 0; droneAt.to = null } // a cut, back to its start
    const n = clip.pts.length - 1, i = Math.min(1, clip.t / CLIP.seconds) * n, k = Math.min(n - 1, Math.floor(i)), a = clip.pts[k], b = clip.pts[k + 1]
    return { x: a.x + (b.x - a.x) * (i - k), z: a.z + (b.z - a.z) * (i - k), yaw: a.x === b.x && a.z === b.z ? droneAt.yaw : Math.atan2(b.x - a.x, b.z - a.z) }
  }
  function flyCameras(dt) {
    if (!unitPip.on) return
    const mine = shown() === `${me}:drone`, again = mine && repeating(), d = again ? clipPose(dt) : mine ? myDrone.at : null
    followUnit(!!d || (mine && droneLost))
    // no signal: shot down in the playback, at the end of that flight's repeat, or no drone up until the next is ready
    const snow = mine && (again ? clip.lost && clip.t > CLIP.seconds : (fallen && phase === 'resolve') || (!d && (droneLost || myView.me.drone.state === 'down')))
    unitPip.snow = snow ? 1 : 0
    const tag = !mine ? '' : snow ? 'LOST' : again ? `REPLAY R${clip.round}` : d ? 'LIVE' : ''
    if ($('#unitTag').textContent !== tag) { $('#unitTag').textContent = tag; $('#unitTag').classList.toggle('lost', tag === 'LOST') }
    unitPip.every(movers.length || again ? 2 : 4)
    if (!d) return
    if (droneAt.live === again) { droneAt.live = !again; droneAt.to = null }
    const k = droneAt.to ? 1 - Math.exp(-dt * 5) : 1, y = groundY(d.x, d.z) + CARDS.drone.altitude
    droneAt.y += (y - droneAt.y) * k; droneAt.to = d
    droneAt.yaw += Math.atan2(Math.sin(d.yaw - droneAt.yaw), Math.cos(d.yaw - droneAt.yaw)) * k
    unitPip.camera.position.set(d.x, droneAt.y, d.z)
    unitPip.camera.rotation.set(0.62, droneAt.yaw, 0) // 36° below the horizon
  }
  // any other unit is seen from behind and above, looking the way your side does, and followed as it goes
  const VIEW = { battery: 130, emplacement: 130, drone: 160, other: 210 } // m behind it
  let toldAt = 0
  function followUnit(ridden) {
    const p = unitNow()
    if (!p) return drawUnit()
    const c = fromMap(p), air = p.kind === 'drone' && (p.side === them || !!myDrone.at), y = groundY(c.x, c.z) + (air ? ALOFT : 0)
    if (focus) mark.pos = at(c.x, c.z, air ? ALOFT : 0)
    const now = performance.now()
    if (now - toldAt > 250) { toldAt = now; const el = $('#unitPos'), t = dossiers.spot(p); if (el && el.textContent !== t) el.textContent = t }
    unitPip.camera.layerMask = LAYER.all | (ridden ? LAYER.drone : LAYER.shell) // its camera doesn't see your drone itself
    if (ridden) return
    const back = VIEW[p.kind || p.key.split(':')[1]] ?? VIEW.other, x = c.x - east * back, up = Math.max(y, groundY(x, c.z)) + back * 0.6
    unitPip.camera.position.set(x, up, c.z); unitPip.camera.setTarget(new Vector3(c.x, y + 10, c.z))
  }

  // ---------- the round ----------
  const shots = [] // your shots on the map: { lines: [edge, core], pin, flying }
  let phase = 'setup', turn = 1, secs = TURN_SECONDS, flights = [], holding = 0, reportLeft = 0, setupLeft = null
  const PHASE = { setup: 'SETUP', aim: 'ORDERS', locked: 'RESOLVE', resolve: 'RESOLVE', report: 'REPORT', over: 'OVER' }
  const pill = (t, ms = 0) => { $('#pill').textContent = t; $('#pill').hidden = !t; clearTimeout(pill.t); if (t && ms) pill.t = setTimeout(() => pill(''), ms) }
  const clock = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
  /** The top band: the phase and, when it has one, its countdown. */
  function drawClock() {
    $('#phase').textContent = PHASE[phase]
    const counting = phase === 'aim' || (phase === 'report' && !myView.outcome) || (net && phase === 'setup' && setupLeft !== null)
    $('#clock').textContent = !counting ? '' : paused ? '❚❚' : clock(phase === 'aim' ? secs : phase === 'setup' ? setupLeft : reportLeft)
    const box = $('#phaseBox')
    box.dataset.phase = phase; box.classList.toggle('paused', paused && counting)
    box.classList.toggle('urgent', phase === 'aim' && !paused && secs <= 5)
  }
  // with each second of a countdown the box's background flashes, faintly; in the orders' last 5 s, red, with the tick
  function flash() {
    const box = $('#phaseBox')
    box.classList.remove('tick'); void box.offsetWidth; box.classList.add('tick')
  }
  function setPhase(p) {
    phase = p
    $('#setup').hidden = p !== 'setup'
    document.body.dataset.phase = p
    if (p === 'setup') { pill(''); drawPieces(); changed() }
    if (p === 'aim') {
      secs = TURN_SECONDS; pill(''); droneLost = false; shellCamera(false)
      myView = net ? duel.view : viewFor(match, me, secs * 1000) // the screen is your side's controller: it reads your view…
      showFront(myView.front)
      smoke.round(turn, myView.wind)
      world.look.setTime(turn) // the cosmetic day: one every 20 rounds (src/look.js)
      ambience.front(myView.front.segments); ambience.wind(myView.wind)
      showWind(myView.wind); drawOwn(); drawIntel(); changed()
      // fire control on the round, and the barracks sergeant if the front is being pushed
      const worst = myView.front.segments.filter(g => g.state === 'collapsing').sort((a, b) => b.pushed - a.pushed)[0]
      bark([...lines(turn === 1 ? 'aim.first' : 'aim.start', { round: turn, wind: `${myView.wind.speed.toFixed(1)} m/s` }),
        ...(worst ? lines('aim.pushed', { segment: worst.segment, pct: `${Math.round(worst.pushed * 100)}%` }) : [])])
    }
    if (p === 'locked') { // …and turns your standing order into the round's
      play('ui-confirm', { bus: 'ui' })
      const c = battery().alive ? dossiers.current() : null
      bark(secs === 0 ? lines('aim.timeout') : c ? lines('aim.fire', { target: c.name.toLowerCase() }) : lines('aim.hold'))
      locked = { order: orderNow(), fired: { name: c?.name || '', prio: order.prio } }
      arm = null; pill('')
      if (net) duel.ready(locked.order) // in a match: to the room, which moves on when both are ready
      else askEnemy()
    }
    if (p === 'resolve') { pill(''); launch() }
    if (p === 'report') {
      pill(''); shellCamera(false); reportLeft = REPORT_SECONDS
      if (net) { duel.played(); myView = duel.view } // the match may have ended while the shells flew
      if (myView.outcome) showEnd()
    }
    if (p !== 'resolve') shots.forEach(x => { x.flying = false }) // the shell has landed: it is the last shot now
    showShots(); drawClock(); drawReaches()
  }
  // ---------- the end of the match ----------
  const END = { won: 'VICTORY', lost: 'DEFEAT', draw: 'DRAW', stalemate: 'STALEMATE' }
  $('#turnMax').textContent = `/${ROUND.max}` // the round cap: the match ends in a stalemate after it
  function showEnd() {
    const o = myView.outcome
    phase = 'over'; document.body.dataset.phase = 'over'; drawClock()
    $('#end').className = `ui glass ${o.result}`
    $('#endTitle').textContent = END[o.result]
    droneLost = false; drawCameras()
    $('#endWhy').textContent = `${cap(o.reason)}, in round ${o.round}.`
    $('#end').hidden = false
  }
  /** SURRENDER, in Help: the match ends at once, lost. */
  function giveUp() {
    if (net) return net.send({ type: 'surrender' }) // in a match: the room ends it, and says so
    if (!match || match.outcome) return
    surrender(match, me)
    myView = viewFor(match, me)
    openDossier(null); shellCamera(false); hush()
    bark(lines('end.lost', { reason: myView.outcome.reason }))
    changed(); showEnd()
  }
  const restart = seedText => { const q = new URLSearchParams(location.search); q.set('seed', seedText); q.delete('room'); if (!net) keepChoice(); location.search = q.toString() }
  // the enemy's order for the round: the AI's answer, at least a moment after yours (or, if it never answers, its last order again)
  let enemyOrder = null
  function askEnemy() {
    enemyOrder = null
    const ask = turn, t0 = performance.now(), go = () => { if (phase === 'locked' && turn === ask) setPhase('resolve') }
    if (!ai) return setTimeout(go, 500)
    const late = setTimeout(go, 5000)
    ai.onmessage = ({ data }) => {
      if (data.ask !== ask) return
      enemyOrder = data.order; clearTimeout(late)
      setTimeout(go, Math.max(0, 600 - (performance.now() - t0)))
    }
    ai.postMessage({ view: viewFor(match, 2), ask })
  }
  $('#lookBtn').onclick = () => { $('#end').hidden = true }
  $('#againBtn').onclick = () => restart(new URLSearchParams(location.search).get('seed'))
  $('#newBtn').onclick = () => restart(String(Math.floor(Math.random() * 1e6)))
  function nextRound() {
    if (net) return duel.ready() // in a match: ready, and the room starts the next round when both are
    if (myView.outcome) return showEnd() // the match is over: no next round
    turn++; $('#turnN').textContent = turn; setPhase('aim')
  }
  // the clock: the orders' countdown, then the report's; PAUSE stops both
  setInterval(() => {
    if (net) return duel.tick() // in a match the room keeps the clocks
    if (paused) return
    if (phase === 'report' && !myView.outcome) { reportLeft = Math.max(0, reportLeft - 1); if (!reportLeft) return nextRound() }
    if (phase === 'aim') {
      secs = Math.max(0, secs - 1)
      if (secs > 0 && secs <= 5) play('ui-tick', { bus: 'ui', rate: secs <= 2 ? 1.25 : 1 }) // the last seconds
      if (!secs) return setPhase('locked') // out of time: the order goes in as it stands
    }
    drawClock()
    if (phase === 'aim' || phase === 'report') flash()
  }, 1000)

  const shellMat = mat('#ffffff'), enemyShellMat = mat('#ff5a4f')
  // ---------- the shells heard: launch, the whistle coming down, the burst after its flash ----------
  // The listener is where the map camera looks, raised by part of its height, so zooming out puts
  // everything further off; sound travels at its real speed, scaled like the fast playback.
  // the interface: every button clicks, an order going in confirms, the panel's last seconds tick
  preload(['ui-click', 'ui-confirm', 'ui-tick', 'ui-open'])
  addEventListener('click', e => { if (e.target.closest('button')) play('ui-click', { bus: 'ui' }) }, true)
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
      const on = s.flying || (phase !== 'resolve' && (i === last || (ui.past && phase === 'aim')))
      s.lines.forEach(m => m.setEnabled(on))
      s.lines[1].greasedLineMaterial.color = i === last ? CORE.last : CORE.past
      if (s.pin) s.pin.off = !on
    })
  }
  let result = null, landed = false, fired = null, before = null, locked = null
  function launch() {
    // …and turns the panel into its order; the stand-in answers from its own view
    fired = locked.fired // the order as it was when it went in: taps since are for the next round
    before = myView.front
    if (net) result = duel.result() // in a match: the round the room resolved, as this side may see it
    else {
      const orders = { [me]: locked.order }
      if (ai && enemyOrder) orders[them] = enemyOrder
      const r = resolveRound(match, terrain, orders)
      result = playedFor(match, r, me) // solo plays back what a seat in the room would see
    }
    order.drone = null // the drone's order was for this round
    landed = false
    const mineShot = result.mine, theirShot = result.theirs
    flights = []
    if (mineShot) {
      const shell = CreateSphere('shell', { diameter: 40 }, scene); shell.material = shellMat
      const path = pts(mineShot.track)
      shots.push({ lines: trackLines(path), pin: null, flying: true })
      showShots()
      flights.push({ pts: path, playback: mineShot.playback, shell, t: 0, wait: 0, cam: shellPip.camera, mine: true, scale: mineShot.playback / Math.max(1, mineShot.seconds) })
    }
    if (theirShot && theirShot.track.length > 1) { // the enemy's, only over your sector, landing as yours does
      const shell = CreateSphere('incoming', { diameter: 40 }, scene); shell.material = enemyShellMat
      shell.setEnabled(false)
      const playback = theirShot.playback, mine = flights[0]
      flights.push({ pts: pts(theirShot.track), playback, shell, t: 0, wait: mine ? Math.max(0, mine.playback - playback) : 0, cam: mine ? enemyPip.camera : shellPip.camera, mine: false, scale: playback / Math.max(1, theirShot.seconds) })
    }
    startMovers(Math.max(flights.length ? 0 : PLAYBACK_MIN, ...flights.map(f => f.playback + f.wait)))
    stepMovers(0); droneLost = !!result.drone?.lost; drawUnit()
    if (flights.length) shellCamera(mineShot ? { title: `SHELL CAM · SHOT ${mineShot.n}`, short: `#${mineShot.n}`, both: flights.length > 1 } : { title: 'INCOMING · NO SHOT OF YOURS THIS ROUND', short: 'INCOMING', both: false, enemy: true })
    else {
      drawCameras()
      pill('NO SHOT THIS ROUND', 2000)
      holding = setTimeout(() => { land(); toReport() }, movers.length ? PLAYBACK_MIN * 1000 : 1500)
    }
  }
  scene.onBeforeRenderObservable.add(() => {
    if (!flights.length) return
    const dt = scene.getEngine().getDeltaTime() / 1000
    for (const f of flights) {
      if (f.wait > 0) { f.wait -= dt; if (f.wait > 0) { follow(f, 0); continue } }
      f.shell.setEnabled(true)
      if (!f.heard) { f.heard = 'launch'; if (f.mine) { launchSound(f); world.look.flash(f.pts[0], 1) } } // the enemy's launch is out of earshot, in its own sector
      f.t = Math.min(1, f.t + dt / f.playback)
      f.left = (1 - f.t) * f.playback
      if (f.heard === 'launch' && f.left < 2) { f.heard = 'whistle'; whistleSound(f) }
      if (f.heard !== 'burst' && f.t >= 1) { f.heard = 'burst'; impactSound(f); world.look.flash(f.pts[f.pts.length - 1], 1.4) }
      follow(f, f.t)
    }
    if (flights.every(f => f.t >= 1)) finish()
  })
  scene.onBeforeRenderObservable.add(() => { const dt = scene.getEngine().getDeltaTime() / 1000; stepMovers(dt); flyCameras(dt) })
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
  // every shell has landed (or NEXT PHASE landed them): the craters, then the report
  function finish(now = false) {
    for (const f of flights) { if (f.heard !== 'burst') { f.heard = 'burst'; impactSound(f) } f.shell.dispose() }
    flights = []
    land()
    clearTimeout(holding)
    holding = setTimeout(toReport, now ? 0 : HOLD)
  }
  function toReport() { clearTimeout(holding); if (phase === 'resolve') setPhase('report') }

  const pinsShot = []
  // craters: marks on the tiles, every one the view knows of (yours and the enemy's), as they land
  let cratersDrawn = 0
  function drawCraters() {
    const all = myView.map?.craters || []
    for (const c of all.slice(cratersDrawn)) { const q = fromMap(c); world.crater(q.x, q.z) }
    cratersDrawn = all.length
  }
  // the miss is measured along the line from where the battery fired
  const fromBattery = sh => ({ x: sh.track[0][0], z: sh.track[0][2] })
  let told = [] // what the cast says once the shells have landed
  function land() {
    if (landed) return
    landed = true
    const prior = myView.me
    myView = net ? duel.view : viewFor(match, me) // what you know now
    drawCraters() // every crater of the round appears as the shells land
    told = toldOf(prior)
    // this round's craters smoke, and any fuel depot destroyed burns
    if (result.mine?.impact) { const c = fromMap(result.mine.impact); smoke.crater(c.x, c.z) }
    for (const x of myView.incoming.filter(i => i.round === result.round)) { const c = fromMap(x.impact); smoke.crater(c.x, c.z) }
    for (const d of myView.me.depots.filter(d => !d.alive)) { const q = own.find(o => o.id === d.id); smoke.burn(`${me}:${d.id}`, q.x, q.z); ambience.fire(`${me}:${d.id}`, q.x, q.z) }
    for (const d of myView.detected.filter(d => d.kind === 'depot' && !d.alive)) { const c = fromMap(d); smoke.burn(`${them}:${d.id}`, c.x, c.z); ambience.fire(`${them}:${d.id}`, c.x, c.z) }
    const burning = [...myView.me.depots.filter(d => !d.alive), ...myView.detected.filter(d => d.kind === 'depot' && !d.alive)].map(d => { const c = fromMap(d); return { x: c.x, y: groundY(c.x, c.z), z: c.z } })
    world.look.setFires(burning) // at dusk and night they light the ground around them
    ambience.front(myView.front.segments)
    showFront(myView.front)
    const shot = result.mine
    if (shot) {
      if (shot.impact) { // its number on the map, with the settings that fired it
        const record = myView.myShots.find(x => x.n === shot.n), c = fromMap(shot.impact)
        const enemyHits = record.hits.filter(h => h.side !== me)
        shots[shots.length - 1].pin = pinsShot[pinsShot.length] = pin(c.x, c.z, `<span><i>${shot.n}</i></span><em><b>${enemyHits.length ? 'HIT' : 'MISS'}</b> ${settings(shot.aim)}</em>`, `pin hitmark recent${enemyHits.length ? ' hit' : ''}`)
        pinsShot.slice(0, -RECENT).forEach(p => p.el.classList.remove('recent'))
      }
    }
    // the round ends: the battery stands at its new place, the drones where they flew
    stopMovers()
    const mv = result.moved
    if (mv) {
      const c = fromMap(mv.to)
      place(gun, c.x, c.z)
      if (order.move && Math.hypot(order.move.x - mv.to.x, order.move.z - mv.to.z) < 1) { order.move = null; order.mode = 'shoot' } // arrived
    }
    if (locked && order.prio === locked.fired.prio) order.prio = null // the list you sent is the view's now, new sightings ranked in
    ui.round = result.round // Intelligence's report opens on this round
    drawSeen(); drawOwn(); drawIntel(); changed()
    bark(told.slice(0, BARK_QUEUE))
    // auto-pause on big events: something of yours lost, or a segment of yours pushed back or collapsing
    const big = myView.events.filter(e => e.round === result.round && e.touched?.side === me && ['lost', 'collapsing', 'collapsed', 'drone-lost'].includes(e.type))
    if (big.length && autopause && !net && !myView.outcome && !paused) { setPaused(true); pill('AUTO-PAUSED · ▸ TO GO ON', 3000) }
  }

  // the round in the cast's words: the shot, what the fog showed, what was lost, the front, and the end
  function toldOf(was) {
    const out = [], say = (event, values) => out.push(...lines(event, values))
    if (myView.outcome) say(`end.${myView.outcome.result}`, { reason: myView.outcome.reason })
    const shot = result.mine
    if (shot) {
      const record = myView.myShots.find(x => x.n === shot.n), hits = record.hits.filter(h => h.side !== me)
      const target = fired.name.toLowerCase()
      if (hits.length) say('report.hit', { target, what: hits.map(h => h.name.toLowerCase()).join(', ') })
      else if (shot.impact) {
        const mm = miss(fromBattery(shot), shot.target, shot.impact)
        const told = `${Math.round(Math.abs(mm.long))} m ${mm.long > 0 ? 'long' : 'short'}, ${Math.round(Math.abs(mm.right))} m ${mm.right > 0 ? 'right' : 'left'}`
        say(Math.hypot(mm.long, mm.right) < 60 ? 'report.close' : 'report.miss', { target, miss: told })
      } else say('report.miss', { target, miss: 'off the map' })
      for (const h of hits.filter(h => h.kind === 'barracks')) say('report.enemyBarracksLost', { segment: h.id.split('-')[1] })
    } else say('report.held')
    const found = myView.events.filter(e => e.round === result.round && e.type === 'detected')
    if (found.length) say('report.found', { what: found.map(e => e.touched.name.toLowerCase()).join(', ') })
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
    for (const c of result.collapsed) say(c.side === me ? 'report.collapsed' : 'report.enemyCollapsed', { segment: c.segment })
    return out
  }

  function drawOwn() {
    const alive = { battery: myView.me.battery.alive, base: myView.me.base.alive }
    for (const x of [...myView.me.barracks, ...myView.me.depots]) alive[x.id] = x.alive
    const base = own.find(q => q.kind === 'base'), bc = fromMap(myView.me.base)
    if (Math.hypot(base.x - bc.x, base.z - bc.z) > 1) place(base, bc.x, bc.z) // rebuilt elsewhere
    for (const q of own) {
      const ok = alive[q.id] !== false, tag = q.pin.el.querySelector('.tag')
      q.model.setState(stateOf(q.kind, ok))
      tag.className = `tag ${ok ? 'b' : 'k'}`
      tag.textContent = ok ? q.tag : `${q.tag} ✕`
    }
  }

  // ---------- in a match between people: the room's phases, clocks and flights ----------
  // The room (rooms/src/attrition.ts) runs the rules and sends this seat's view
  // in every state: the screen follows its phase, shows its clocks, plays back
  // the flights it sends, and sends your layout, order and "ready" back.
  if (net) duel = (() => {
    let g = null, before = null, sent = '', timer = 0, launched = 0, played = 0, lostAt = 0, said = ''
    // the dev hook the smoke checks read, as solo's (no logs here: the room keeps them)
    window.__attrition = { logs: () => null, view: () => structuredClone(myView), state: () => ({ phase, turn, secs, paused, open, order: structuredClone(order), outcome: myView.outcome, room: g?.phase, pause: g?.pause.state, side: me, away: g?.away, roomNow: net.now() }) }
    const send = m => net.send(m)
    const layoutNow = () => Object.fromEntries(mapped().map(q => [q.id, { x: Math.round(q.x), z: Math.round(q.z) }]))
    // what you say goes in a moment after you stop changing it, and again if it never arrived
    function sendSoon() {
      clearTimeout(timer)
      timer = setTimeout(() => {
        const m = phase === 'setup' ? { type: 'layout', layout: layoutNow() } : match && phase === 'aim' && battery().alive ? { type: 'order', order: orderNow() } : null
        if (!m) return
        const j = JSON.stringify(m)
        if (j !== sent && net.online) { send(m); sent = j }
      }, 250)
    }
    function start() { // START in setup: your layout as it stands, and ready
      send({ type: 'layout', layout: layoutNow() }); send({ type: 'ready' })
      $('#startBtn').disabled = true; $('#startBtn').textContent = 'WAITING FOR THE ENEMY…'
    }
    function ready(o) {
      if (o) { clearTimeout(timer); send({ type: 'order', order: o }); sent = '' }
      send({ type: 'ready' })
    }
    // the round the room resolved, as this side may see it, in the shape the screen plays back
    function result() { return g.last } // the craters come with the view (drawCraters)
    const view = () => g.view && { ...g.view, outcome: g.outcome || g.view.outcome }
    // the match begins (or, after a reload, is joined where it stands): your pieces where the room has them
    function begin() {
      match = { room: true } // the screen's "a match is on"; the match itself is the room's
      const v = g.view.me, all = [...v.barracks, ...v.depots]
      for (const q of own) {
        const at2 = q.kind === 'battery' ? v.battery : q.kind === 'base' ? v.base : all.find(d => d.id === q.id)
        if (at2) { const c = fromMap(at2); place(q, c.x, c.z) }
      }
      drawCraters()
      launched = g.phase === 'resolve' ? g.last.round - 1 : g.last?.round ?? 0 // a round still playing is played; one past, not again
      played = launched
      turn = g.view.round; $('#turnN').textContent = turn
      myView = view()
      setPhase('aim'); tick()
    }
    function playback() { // the room resolved a round: play it as solo plays its own
      launched = g.last.round
      if (phase === 'aim') setPhase('locked')
      setPhase('resolve')
    }
    function onState(s) {
      before = g; g = s.game
      if (!g) return
      if (g.phase === 'waiting' || g.phase === 'setup') {
        if (g.phase === 'setup') { $('#startBtn').disabled = g.ready.mine; if (!g.ready.mine) $('#startBtn').textContent = 'START ▸' }
        return marks()
      }
      if (!match) begin()
      if (g.phase === 'orders') {
        if (phase === 'resolve' || phase === 'report' || g.view.round !== turn) {
          if (phase === 'resolve' && flights.length) finish(true)
          turn = g.view.round; $('#turnN').textContent = turn
          setPhase('aim'); tick()
        } else myView = view()
      } else if ((g.phase === 'resolve' || g.phase === 'over' || g.phase === 'report') && g.last && g.last.round > launched) playback()
      else if (g.phase === 'over' && phase !== 'over' && phase !== 'resolve') { // (a playback under way ends in the report, which shows the end)
        myView = view(); openDossier(null); shellCamera(false); hush()
        bark(lines(`end.${myView.outcome.result}`, { reason: myView.outcome.reason }))
        changed(); showEnd()
      }
      marks()
    }
    // the band: who you play and whether they are ready; the room's pause; a link down, either side's
    function marks() {
      const pz = g.pause
      if ((pz.state === 'on') !== paused) setPaused(pz.state === 'on')
      $('#readyMark').hidden = !(g.ready.theirs && moving() && g.phase !== 'resolve')
      $('#vs').innerHTML = `${myNation().emblem}${myNation().short.toUpperCase()} v ${theirNation().short.toUpperCase()}`
      $('#skipBtn').dataset.mine = g.ready.mine ? 'ready' : ''
      if (before?.pause.state === 'asked' && before.pause.mine && pz.state === 'none') notice('The enemy declined the pause.', 4000)
      if (g.resumed && g.resumed.at !== before?.resumed?.at && !g.resumed.byMe) notice('The enemy resumed the match.', 4000)
      panel()
    }
    let note = null, noteUntil = 0
    function notice(text, ms) { note = text; noteUntil = Date.now() + ms; panel() }
    const mmss = ms => clock(Math.max(0, Math.ceil(ms / 1000)))
    // one panel under the band, for whatever needs saying or answering now
    function panel() {
      if (!g) return
      const now = net.now(), pz = g.pause, el = $('#duel')
      let text = '', buttons = ''
      if (!net.online && lostAt && moving()) text = `Your link is down: reconnecting… Back within ${mmss(lostAt + g.settings.grace * 1000 - Date.now())}, or the match is lost.`
      else if (g.away.theirs && moving()) text = `The enemy's link is down. They lose the match in ${mmss(g.away.theirs - now)} unless they come back.`
      else if (pz.state === 'asked' && !pz.mine) { text = 'The enemy asks for a pause.'; buttons = '<button data-act="yes">PAUSE</button><button data-act="no">NO</button>' }
      else if (pz.state === 'asked') { text = 'Pause asked: waiting for the enemy to agree.'; buttons = '<button data-act="withdraw">NEVER MIND</button>' }
      else if (pz.state === 'on') {
        const left = pz.until - now
        text = left > 0 ? `PAUSED, the clocks stopped. Either side may resume in ${mmss(left)}.` : 'PAUSED, the clocks stopped. Either side may resume.'
        buttons = `<button data-act="resume"${left > 0 ? ' disabled' : ''}>RESUME ▸</button>`
      } else if (note && Date.now() < noteUntil) text = note
      const key = text + buttons
      if (key === said) return
      said = key; el.hidden = !text
      $('#duelText').textContent = text; $('#duelBtns').innerHTML = buttons
    }
    $('#duelBtns').onclick = e => {
      const act = e.target.closest('[data-act]')?.dataset.act
      if (act === 'yes' || act === 'no') send({ type: 'pause-answer', accept: act === 'yes' })
      if (act === 'withdraw' || act === 'resume') send({ type: 'resume' })
    }
    const moving = () => g && ['setup', 'orders', 'resolve', 'report'].includes(g.phase)
    // PAUSE: asks the enemy; again, withdraws the asking, or (once the minimum is past) resumes
    hooks.pause = () => {
      const pz = g?.pause
      if (!pz || !moving()) return
      if (pz.state === 'none') { send({ type: 'pause' }); notice('Pause asked.', 1500) }
      else if (pz.state === 'asked') send(pz.mine ? { type: 'resume' } : { type: 'pause-answer', accept: true })
      else if (net.now() >= pz.until) send({ type: 'resume' })
    }
    // every second: the room's clocks, as near as the room's time is known
    function tick() {
      panel()
      if (!g || paused || !g.until) return drawClock()
      const left = Math.max(0, Math.ceil((g.until - net.now()) / 1000))
      if (phase === 'aim') {
        if (left > 0 && left <= 5 && left !== secs) play('ui-tick', { bus: 'ui', rate: left <= 2 ? 1.25 : 1 })
        secs = left
      } else if (phase === 'report') reportLeft = left
      else if (phase === 'setup') setupLeft = g.phase === 'setup' ? left : null // no clock while the other player is awaited
      drawClock()
      if (['aim', 'report', 'setup'].includes(phase)) flash()
    }
    return {
      changed: sendSoon, start, ready, result, tick, onState,
      get view() { return view() },
      played() { if (played < launched) { played = launched; send({ type: 'played' }) } },
      link(on) { lostAt = on ? 0 : lostAt || Date.now(); if (on) { sent = ''; sendSoon() } panel() },
    }
  })()

  setPhase('setup')

  const explained = new Set() // what has been explained this match
  // a tap on the map, in map metres
  function tap(x, z) {
    if (phase === 'setup') return setupTap(fromMap({ x, z }))
    if (arm === 'move' && battery().alive) return setMove({ x, z })
    // a tap on one of your own pieces: whoever runs it explains it, at length the first time in a match
    const c = fromMap({ x, z }), hit = match && unitAt(c)
    if (hit) {
      focusOn(hit.key, fromMap(hit))
      const all = hit.side === me ? lines(`explain.${hit.kind}`) : []
      if (all.length) bark(explained.has(hit.kind) ? all.slice(0, 1) : (explained.add(hit.kind), all))
      // a tap on a target you can see also makes it your primary
      if (battery().alive && phase !== 'over' && dossiers.targets().some(t => t.key === hit.key)) makePrimary(hit.key)
      return
    }
    if (focus) return dropFocus() // a tap on open ground lets the unit go
    if (!match || !battery().alive || phase === 'over') return
    pill('LONG-PRESS FOR A MANUAL TARGET', 1600)
  }
  /** The piece a tap at c (world metres) is on: near it on the screen (a drone is drawn above its ground), or on the ground. */
  function unitAt(c) {
    const onScreen = v => Vector3.Project(v, Matrix.IdentityReadOnly, camera.getViewMatrix().multiply(camera.getProjectionMatrix()), new Viewport(0, 0, canvas.clientWidth, canvas.clientHeight))
    const tapped = onScreen(at(c.x, c.z)), px = v => { const q = onScreen(v); return Math.hypot(q.x - tapped.x, q.y - tapped.y) }
    const near = []
    for (const p of sightOf(myView)) {
      if (p.kind === 'drone') continue
      const q = fromMap(p), gap = Math.hypot(q.x - c.x, q.z - c.z), d = px(at(q.x, q.z))
      if (gap < (p.kind === 'emplacement' ? 80 : 120) || d < (p.kind === 'emplacement' ? 10 : 18)) near.push({ ...p, d })
    }
    for (const [side, m] of [[me, myDrone], [them, enemyDrone]]) if (m.at) { const d = Math.min(px(m.pin.pos), px(m.pin.pos.add(new Vector3(0, 40, 0)))); if (d < 30) near.push({ key: `${side}:drone`, side, kind: 'drone', ...toMap(m.at), d: d - 12 }) }
    return near.sort((a, b) => a.d - b.d)[0]
  }
  // a long press on the map: a manual target, and the battery fires on it
  function longPress(x, z) {
    if (!match || phase === 'setup' || phase === 'over' || open || !battery().alive) return
    setManual({ x, z })
    pill('MANUAL TARGET · FIRE ON MANUAL', 1600)
  }
  // your nation, picked on the splash after the map was made
  function recolour() {
    world.setNations(nationsNow())
    for (const q of own) q.model.setNation(nationOf(me))
    for (const it of seenOnMap.values()) it.model.setNation(nationOf(them))
    ghost.model?.setNation(nationOf(them))
    myDrone.model.setNation(nationOf(me)); enemyDrone.model.setNation(nationOf(them))
    frontView.setNations(nationsNow())
    if (match) drawCover(true)
    drawChips()
  }
  // for the checks and for measuring: the pieces there are models of, and the drone camera held on
  const cams = { drawn: () => world.models.list().map(p => ({ ...p, ...toMap(p) })), drone(on) { setDroneCamSetting(on); drawUnit() }, unit: () => focus?.key ?? null, picks: () => ({ unit: unitPip.on, shell: shellPip.on, incoming: enemyPip.on, drone: unitPip.on && shown() === `${me}:drone` }), pose: () => unitPip.camera.position.asArray() }
  return { cams, tap, longPress, recolour, smoke, ambience, hooks, pause: setPaused, isOpen: () => !!open, open: openDossier, room: s => duel?.onState(s), link: on => duel?.link(on) }
}
