// The pieces' 3D models: placeholders made in code from simple shapes, in
// each nation's colours, until boterie makes real ones. Everything about how
// a piece looks is in this file, so swapping in boterie's models later
// touches only here: piece() hands the screen a handle (place, state,
// visibility), whatever the model is made of.
//
// Models are built in real metres and drawn PIECE_SCALE times that, which
// fills the rules' footprints (src/cards.js: already drawn at that size; the
// rules keep their true positions and footprints). Each kind, nation and
// state is one merged mesh with vertex colours, drawn as instances of it.
// States: 'ok', 'lost' (wrecked: dark, low, rubble), 'burning' (wrecked,
// with flames; the smoke is src/smoke.js's), 'ghost' (washed out: where the
// enemy battery was last seen). Far out, where a model is a few
// pixels, pieces hide and their pins carry them (MARKER_DISTANCE).
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { NATIONS } from './nation.js'
import { hex, mix, mul } from './tiles.js'

export const PIECE_SCALE = 4 // pieces are drawn this many times their real size
export const PROP_SCALE = 3.5 // decoration (houses, palms, tanks, tents), the same way
// Who sees what (Babylon's layer masks): everything is drawn for every camera unless it says otherwise.
// `map`: only the map camera (marks laid over the board); `shell`, `drone`: only those cameras (src/pip.js)
export const LAYER = { all: 0x0fffffff, map: 0x20000000, shell: 0x10000000, drone: 0x40000000 }
export const MARKER_DISTANCE = 9000 // m of camera distance past which pieces show as pins only

const steel = hex('#5b6164'), dark = hex('#33302c'), bag = hex('#b5a07e'), wall = hex('#ded0b2'), white = hex('#e6e4dc'), crate = hex('#8a7552')
const colourOf = nation => hex(NATIONS[nation]?.map || NATIONS.qasr.map)

// sandbags in a ring of radius r (m), with a gap facing the rear
function bags(rec, r, n, layers = 2, gap = [1.2, 1.9]) {
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2
    if (a > gap[0] && a < gap[1]) continue
    for (let l = 0; l < layers; l++) rec.put('box', Math.cos(a) * r, l * 0.55, Math.sin(a) * r, 1.3, 0.6, 0.8, -a + Math.PI / 2 + (l % 2) * 0.1, mul(bag, 0.92 + ((k * 7 + l * 3) % 5) * 0.035))
  }
}
const o0 = { x: 0, y: 0, z: 0, yaw: 0 }

// each model, facing +z (the enemy, once the piece is turned), in real metres
const BUILD = {
  battery(rec, c) {
    rec.part('box', o0, 0, 0.9, -0.5, 4.6, 1.6, 7.2, c) // hull
    rec.part('box', o0, 2.6, 0, -0.5, 1.0, 1.4, 7.6, dark); rec.part('box', o0, -2.6, 0, -0.5, 1.0, 1.4, 7.6, dark) // tracks
    rec.part('box', o0, 0, 2.5, 0.2, 3.4, 1.5, 3.6, mul(c, 0.9)) // turret
    rec.part('cyl', o0, 0, 3.2, 1.6, 0.55, 7.5, 0.55, steel, Math.PI / 2 - 0.5) // barrel, raised
    rec.part('box', o0, 0, 2.7, 2.2, 3.8, 0.7, 0.25, mul(c, 0.8), -0.2) // shield
    for (let k = 0; k < 3; k++) rec.part('box', o0, 4.6, 0, -2.4 + k * 1.3, 1.1, 0.8, 1.0, crate) // ammunition
    bags(rec, 7.2, 46)
  },
  barracks(rec, c) { // a walled compound, 40 × 25 m: three long huts, a yard, a gate and a flag
    const o = { ...o0 }
    for (const [dx, dz] of [[-12, 5], [2, 5], [-5, -4.5]]) { rec.part('box', o, dx, 0, dz, 13, 3.4, 6.5, wall); rec.part('wedge', o, dx, 3.4, dz, 13.8, 2.4, 7.4, c) }
    rec.part('box', o, 0, 0, 0, 39, 0.25, 24, mul(wall, 0.78)) // yard
    for (const [dx, dz, w, d] of [[0, 12, 40, 0.8], [0, -12, 40, 0.8], [-19.6, 0, 0.8, 24], [19.6, 6.5, 0.8, 11], [19.6, -6.5, 0.8, 11]]) rec.part('box', o, dx, 0, dz, w, 2, d, mul(wall, 0.9)) // the wall, a gate toward the front
    rec.part('box', o, 12, 0, -3, 7, 2.6, 5, mul(c, 0.75)) // the guard house
    rec.part('box', o, 12, 0, 6, 0.3, 11, 0.3, dark) // flagpole
    rec.part('box', o, 13.8, 9.2, 6, 3.4, 2, 0.12, c) // flag
  },
  depot(rec, c) { // a fuel farm, 30 × 20 m: tanks in a berm, crates, a pipe
    for (const [dx, dz] of [[-9, -3.5], [0, 3.5], [9, -3.5]]) { rec.part('cyl', o0, dx, 0, dz, 8, 6, 8, white); rec.part('cyl', o0, dx, 3.6, dz, 8.1, 1.1, 8.1, c) }
    for (const [dx, dz, w, d] of [[0, 9.6, 30, 1], [0, -9.6, 30, 1], [-14.6, 0, 1, 20], [14.6, 0, 1, 20]]) rec.part('box', o0, dx, 0, dz, w, 1.2, d, hex('#a68a64')) // the berm
    for (let k = 0; k < 6; k++) rec.part('box', o0, -12 + (k % 3) * 2.6, 0, 6 + Math.floor(k / 3) * 2.4, 2.3, 1.8, 2.1, crate)
    rec.part('box', o0, 0, 0.5, -8.2, 26, 0.6, 0.7, steel) // pipe
  },
  base(rec, c) {
    rec.part('box', o0, 0, 0, 0, 20, 0.4, 20, hex('#6c6a66')) // pad
    rec.part('box', o0, 0, 0.4, 0, 13, 0.06, 0.8, white); rec.part('box', o0, 0, 0.4, 0, 0.8, 0.06, 13, white) // the cross on it
    rec.part('wedge', o0, -6.5, 0.4, -5.5, 7, 4.5, 8, c) // hangar
    rec.part('box', o0, 7.5, 0, 7, 0.3, 11, 0.3, steel); rec.part('box', o0, 7.5, 10.5, 7, 2.2, 0.3, 0.3, steel) // mast
    drone(rec, { x: 3, y: 0.6, z: 1.5, yaw: 0.6, s: 0.8 }, c)
  },
  emplacement(rec, c) {
    rec.part('box', o0, 0, 0, 0, 5, 2.2, 4, hex('#7a6a52')) // bunker
    rec.part('box', o0, 0, 2.2, 0, 5.4, 0.5, 4.4, mul(c, 0.7))
    rec.part('cyl', o0, 0, 1.4, 2.6, 0.35, 4, 0.35, steel, Math.PI / 2 - 0.12)
    bags(rec, 4.6, 26, 2, [3.6, 5.8])
  },
  drone(rec, c) { drone(rec, { ...o0 }, c) },
}
function drone(rec, o, c) {
  rec.part('box', o, 0, 0, 0, 0.7, 0.6, 3.4, mul(c, 1.1)) // body
  rec.part('box', o, 0, 0.3, 0.2, 5.2, 0.12, 0.9, white) // wings
  rec.part('box', o, 0, 0.3, -1.6, 1.8, 0.1, 0.5, white) // tail
  rec.part('box', o, 0, 0.3, -1.6, 0.1, 0.8, 0.5, c)
}
// a ghost (where the enemy battery was last seen): the same parts, washed out to a pale grey
function washed(rec) {
  const w = { put: (shape, x, y, z, sx, sy, sz, ry, col, rx, rz) => rec.put(shape, x, y, z, sx, sy, sz, ry, mix(col, [0.78, 0.76, 0.74], 0.7), rx, rz) }
  w.part = (shape, o, dx, dy, dz, sx, sy, sz, col, rx = 0, rz = 0, dry = 0) => rec.part(shape, o, dx, dy, dz, sx, sy, sz, mix(col, [0.78, 0.76, 0.74], 0.7), rx, rz, dry)
  return w
}
// the wreck: the same parts, burnt dark and slumped, with rubble around
function wreck(kind, rec, c) {
  const burnt = { put: (shape, x, y, z, sx, sy, sz, ry, col, rx = 0, rz = 0) => rec.put(shape, x * 1.05, y * 0.45, z * 1.05, sx, sy * 0.45, sz, ry + 0.15, mix(mul(col, 0.32), hex('#2b2521'), 0.4), rx + 0.12, rz - 0.1) }
  burnt.part = (shape, o, dx, dy, dz, sx, sy, sz, col, rx = 0, rz = 0, dry = 0) => burnt.put(shape, dx, dy, dz, sx, sy, sz, dry, col, rx, rz)
  BUILD[kind](burnt, c)
  for (let k = 0; k < 9; k++) { const a = k * 2.4, d = 3 + (k % 4) * 2; rec.put('ico', Math.cos(a) * d, 0.3, Math.sin(a) * d, 1.6 + (k % 3), 0.9, 1.4 + (k % 2), a, mul(hex('#4a3f36'), 0.9 + (k % 3) * 0.08)) }
}

export function makeModels({ scene, kit, look, camera }) {
  const sources = new Map(), handles = new Set()
  let cameras = false // whether a picture-in-picture is on (src/pip.js)
  function source(kind, nation, state) {
    const key = `${kind}:${nation}:${state}`
    if (sources.has(key)) return sources.get(key)
    const c = colourOf(nation)
    const m = kit.merge(key, rec => state === 'ok' ? BUILD[kind](rec, c) : state === 'ghost' ? BUILD[kind](washed(rec), c) : wreck(kind, rec, c))
    m.position.y = -1e5 // the source itself is never seen: only its instances
    look?.caster(m)
    let flames = null
    if (state === 'burning') { // flames: an unlit glowing mesh of cones over the wreck
      flames = kit.merge(`${key}:fire`, rec => { for (const [dx, dz, h] of [[-5, -2, 9], [2, 3, 12], [7, -3, 8], [0, 0, 6]]) { rec.put('cone', dx * 1.4, 1, dz * 1.4, 5, h, 5, 0, hex('#ff7a1c')); rec.put('cone', dx * 1.4, 1, dz * 1.4, 2.8, h * 0.6, 2.8, 0, hex('#ffd45a')) } }, { fire: true })
      flames.position.y = -1e5; look?.glow(flames)
    }
    const s = { mesh: m, flames }
    sources.set(key, s)
    return s
  }

  /** A piece on the board: kind (battery, barracks, depot, base, emplacement, drone), its nation, the layers it is drawn on (LAYER; every camera's if not given). */
  function piece({ kind, nation, layer = null, yaw = 0, scale = PIECE_SCALE }) {
    let state = 'ok', inst = null, fire = null, pos = new Vector3(0, 0, 0), on = true, far = false
    const h = {
      kind,
      get state() { return state },
      get position() { return pos },
      place(x, y, z, turn = yaw) { pos = new Vector3(x, y, z); yaw = turn; sync() },
      setState(s) { if (s !== state) { state = s; make() } },
      setNation(n) { nation = n; make() },
      setLayer(l) { layer = l; sync() },
      setVisible(v) { on = v; sync() },
      dispose() { inst?.dispose(); fire?.dispose(); handles.delete(h) },
      set far(v) { if (v !== far) { far = v; sync() } },
      sync,
      get drawn() { return on ? { kind, nation, state, x: pos.x, z: pos.z } : null },
    }
    function make() {
      inst?.dispose(); fire?.dispose()
      const s = source(kind, nation, state)
      inst = s.mesh.createInstance(`${kind}`); inst.isPickable = false
      fire = s.flames ? s.flames.createInstance(`${kind}:fire`) : null
      sync()
    }
    function sync() {
      for (const m of [inst, fire]) {
        if (!m) continue
        m.position.copyFrom(pos); m.rotation.y = yaw; m.scaling.setAll(scale)
        // far out, the map has only its pin; the other cameras, while one is on, still draw it
        m.layerMask = (layer ?? LAYER.all) === LAYER.all ? (far ? LAYER.shell | LAYER.drone : LAYER.all) : far ? layer & ~LAYER.map : layer
        m.setEnabled(on && (!far || cameras) && m.layerMask !== 0)
      }
    }
    make()
    handles.add(h)
    return h
  }
  // far out, the models hide and the pins carry the pieces
  scene.onBeforeRenderObservable.add(() => { const far = camera.radius > MARKER_DISTANCE; for (const h of handles) h.far = far })
  return {
    piece,
    set cameras(v) { if (v !== cameras) { cameras = v; for (const h of handles) h.sync() } },
    /** Every piece there is a model of, as any camera could draw it: for the checks. */
    list: () => [...handles].map(h => h.drawn).filter(Boolean),
    get count() { return handles.size },
    get sources() { return sources.size },
  }
}
