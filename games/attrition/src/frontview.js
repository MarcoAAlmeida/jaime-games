// The front on screen: the hex strip draped over the ground (each half in its
// owner's colour, a collapsed half in the colour of whoever took it), the
// emplacements (dimmer as they take hits), a status label per segment, and
// tracers across the strip all the time, so the battle always goes on. What
// happens is decided by the rules (src/front.js); the tracers between rounds
// only show who is firing at whom.
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder.js'
import { myNation, theirNation } from './nation.js'
import { FRONT, HEX_R, cellsFor } from './front.js'
import { SEGMENTS, bandOf } from './layout.js'

const RATE = 90 // ms between tracers
const FLIGHT = 0.7 // s a tracer takes to cross

export function makeFrontView({ scene, camera, size, at, pin, me = 1 }) {
  const them = 3 - me // side ids: yours (1, or 2 as a match's guest) and theirs
  const COLOUR = { [me]: myNation().map, [them]: theirNation().map } // your nation's colour and the enemy's
  const half = size / 2
  const mat = (hex, k = 1) => {
    const m = new StandardMaterial('front', scene); m.disableLighting = true
    m.emissiveColor = Color3.FromHexString(hex).scale(k); return m
  }
  // an emplacement's colour by side and hits left
  const mats = { 1: [], 2: [] }
  for (const s of [1, 2]) for (let hp = 1; hp <= FRONT.hp; hp++) mats[s][hp] = mat(COLOUR[s], 0.45 + 0.55 * hp / FRONT.hp)
  const cells = cellsFor(size)

  // ---------- the strip ----------
  let strip = null, drawnStates = ''
  function drawStrip(owner) { // owner(cell) → side id whose colour it takes
    strip?.dispose()
    const lines = [], colors = []
    for (const c of cells) {
      const x = c.x - half, z = c.z - half, ring = []
      for (let k = 0; k <= 6; k++) { const a = k * Math.PI / 3; ring.push(at(x + HEX_R * 0.94 * Math.cos(a), z + HEX_R * 0.94 * Math.sin(a), 4)) }
      lines.push(ring)
      const col = Color3.FromHexString(COLOUR[owner(c)]).toColor4(1)
      colors.push(ring.map(() => col))
    }
    strip = CreateLineSystem('strip', { lines, colors }, scene)
    strip.isPickable = false
    strip.alpha = 0.55
  }

  // ---------- the emplacements ----------
  const boxes = new Map() // id → mesh
  function drawEmplacements(list) {
    const seen = new Set()
    for (const e of list) {
      seen.add(e.id)
      let b = boxes.get(e.id)
      if (!b) {
        b = CreateBox('emplacement', { width: FRONT.size.w, depth: FRONT.size.d, height: FRONT.size.h }, scene)
        b.position = at(e.x - half, e.z - half, FRONT.size.h / 2); b.isPickable = false
        boxes.set(e.id, b)
      }
      b.material = mats[e.side][Math.max(1, e.hp)]
    }
    for (const [id, b] of boxes) if (!seen.has(id)) { b.dispose(); boxes.delete(id) }
  }

  // ---------- each segment's balance, on the line ----------
  const WORD = { holding: 'HOLDING', collapsing: 'COLLAPSING', collapsed: 'COLLAPSED' }
  const labels = Object.fromEntries(SEGMENTS.map(seg => {
    const b = bandOf(size, seg)
    return [seg, pin(0, (b.z0 + b.z1) / 2 - half, '<span class="tag front"></span>')]
  }))
  function drawLabels(segments) {
    for (const g of segments) {
      const tag = labels[g.segment].el.querySelector('.tag')
      const worst = g.state !== 'holding' ? g.state : g.theirState
      const who = g.state !== 'holding' ? 'YOURS ' : g.theirState !== 'holding' ? 'THEIRS ' : ''
      const pct = worst === 'collapsing' ? ` ${Math.round(100 * (g.state === 'collapsing' ? g.pushed : g.pushing))}%` : ''
      tag.innerHTML = `<b class="b">${g.mine}</b> v <b class="r">${g.theirs}</b> · ${who}${WORD[worst]}${pct}`
      tag.className = `tag front ${worst}${g.state !== 'holding' ? ' mine' : ''}`
    }
  }

  // ---------- tracers: who fires at whom, all the time ----------
  const tracerMat = mat('#fff2b0'), flashMat = mat('#feb168')
  let pairs = [] // [{ from: Vector3, to: Vector3 }]
  const flying = [], pool = [], flashes = []
  let wait = 0
  scene.onBeforeRenderObservable.add(() => {
    const dt = scene.getEngine().getDeltaTime() / 1000
    const k = Math.min(8, Math.max(1, camera.radius / 1500)) // drawn bigger from far away, so the battle shows at any zoom
    wait -= dt * 1000
    if (pairs.length && wait <= 0) {
      wait = RATE * (0.5 + Math.random())
      const p = pairs[Math.floor(Math.random() * pairs.length)]
      const m = pool.pop() || Object.assign(CreateSphere('tracer', { diameter: 16, segments: 4 }, scene), { material: tracerMat, isPickable: false })
      m.setEnabled(true)
      flying.push({ m, p, t: 0, hit: Math.random() < FRONT.hit })
    }
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i]
      f.t += dt / FLIGHT
      const u = Math.min(1, f.t)
      f.m.position.copyFrom(Vector3.Lerp(f.p.from, f.p.to, u)).addInPlaceFromFloats(0, Math.sin(u * Math.PI) * 120, 0)
      f.m.scaling.setAll(k)
      if (u < 1) continue
      f.m.setEnabled(false); pool.push(f.m); flying.splice(i, 1)
      if (f.hit) {
        const fl = Object.assign(CreateSphere('flash', { diameter: 60, segments: 6 }, scene), { material: flashMat, isPickable: false })
        fl.position.copyFrom(f.p.to)
        flashes.push({ m: fl, t: 0 })
      }
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]
      f.t += dt / 0.35
      f.m.scaling.setAll((0.3 + 0.7 * f.t) * k * 0.6)
      if (f.t >= 1) { f.m.dispose(); flashes.splice(i, 1) }
    }
  })

  /** Shows the front as the view has it (view.front). */
  function update(front) {
    const states = front.segments.map(g => g.state + g.theirState).join()
    if (states !== drawnStates) { // a half that collapsed takes the colour of whoever took it
      drawnStates = states
      const st = Object.fromEntries(front.segments.map(g => [g.segment, g]))
      drawStrip(c => c.half === me ? (st[c.segment].state === 'collapsed' ? them : me) : (st[c.segment].theirState === 'collapsed' ? me : them))
    }
    drawEmplacements(front.emplacements)
    drawLabels(front.segments)
    // the same pairs the rules use: each emplacement at the nearest enemy one in range
    pairs = []
    for (const e of front.emplacements) {
      let best = null, bd = FRONT.range
      for (const o of front.emplacements) if (o.side !== e.side) { const d = Math.hypot(o.x - e.x, o.z - e.z); if (d <= bd) { bd = d; best = o } }
      if (best) pairs.push({ from: at(e.x - half, e.z - half, FRONT.size.h), to: at(best.x - half, best.z - half, FRONT.size.h / 2) })
    }
  }
  // your nation picked on the splash after the map was made: its colours
  function recolour() {
    COLOUR[me] = myNation().map; COLOUR[them] = theirNation().map
    for (const s of [1, 2]) for (let hp = 1; hp <= FRONT.hp; hp++) mats[s][hp].emissiveColor = Color3.FromHexString(COLOUR[s]).scale(0.45 + 0.55 * hp / FRONT.hp)
    drawnStates = '' // the strip is drawn again at the next update
  }
  return { update, labels, recolour }
}
