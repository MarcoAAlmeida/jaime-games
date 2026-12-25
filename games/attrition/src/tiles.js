// The board on screen: one flat-topped hexagonal prism per hex of the rules'
// board (src/hex.js), at its terrace's height (src/terrain.js), all of them
// thin instances of one flat-shaded mesh with one material and a colour per
// instance. No textures and no grid lines: the tiles' slight colour
// variation and the terrace steps are the grid. The board stands on a dark
// plinth on a table, so zoomed out it reads as a miniature.
//
// Colours: each side's sand in its holder's shade (Qasr pale, the Dunes
// warmer), a little brighter a level up; rock in two shades by height; the
// dry riverbed darker; the front drained to bleak browns and greys with
// ragged edges. `colours` is the base; src/fog.js darkens covered enemy
// ground on top of it.
// Positions are centred on the map (−half..half), as on the rest of the screen.
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import '@babylonjs/core/Meshes/thinInstanceMesh.js'
import { gridFor } from './hex.js'
import { tileTop, TILE, random } from './terrain.js'

export const BOARD_LOOK = {
  bottom: -40, // m: where every tile starts, the plinth's top
  plinth: { depth: 420, margin: 260 }, // m: the plinth's thickness, and how far it reaches past the outermost tiles
  front: { drained: 1150, ragged: 450 }, // m from the centre line: the front's bleak ground, and how ragged its edges are
}

export const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] }
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
export const mul = (a, k) => a.map(v => Math.min(1, v * k))
const sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t) }

export const PALETTE = {
  sand: { qasr: hex('#e4c795'), dunes: hex('#e2b07c') },
  rock: hex('#a06a4a'), rockHi: hex('#b48160'), bed: hex('#b98c5a'),
  bleak: hex('#6f6358'), torn: hex('#a38d72'), ash: hex('#55504b'),
  plinth: '#3e2c20', table: '#241a15',
}

/** A hexagonal prism, pointy side up (corners at ±z), corner radius 1, from y = 0 to 1, flat shaded. */
export function hexPrism(scene, name = 'hex') {
  const pos = [], idx = [], nor = [], corner = k => [Math.cos(Math.PI / 2 + k * Math.PI / 3), Math.sin(Math.PI / 2 + k * Math.PI / 3)]
  const face = (pts, n) => { const b = pos.length / 3; for (const p of pts) { pos.push(...p); nor.push(...n) } for (let k = 1; k < pts.length - 1; k++) idx.push(b, b + k, b + k + 1) } // counter-clockwise seen from outside: Babylon's front face
  face([0, 1, 2, 3, 4, 5].map(k => { const [x, z] = corner(k); return [x, 1, z] }), [0, 1, 0]) // top
  for (let k = 0; k < 6; k++) {
    const [ax, az] = corner(k), [bx, bz] = corner(k + 1), mx = (ax + bx) / 2, mz = (az + bz) / 2, l = Math.hypot(mx, mz)
    face([[ax, 0, az], [ax, 1, az], [bx, 1, bz], [bx, 0, bz]], [mx / l, 0, mz / l])
  }
  const m = new Mesh(name, scene), vd = new VertexData()
  vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.applyToMesh(m)
  return m
}

/**
 * Each tile's base colour, [r, g, b] per hex: by what it is, its height, who
 * holds its side of the map (`nations[1]` the west, `nations[2]` the east),
 * and how near the front it is. The same seed gives the same colours.
 */
export function tileColours(terrain, nations) {
  const g = gridFor(terrain.size), rnd = random((terrain.seed ^ 0x7111e5) >>> 0), half = terrain.size / 2, F = BOARD_LOOK.front
  const out = new Float32Array(g.count * 4)
  for (let i = 0; i < g.count; i++) {
    const t = tileTop(terrain, i), holder = nations[t.x < half ? 1 : 2]
    const sand = PALETTE.sand[holder] || PALETTE.sand.qasr
    let col = t.tile === TILE.rock ? (t.y > 60 ? PALETTE.rockHi : PALETTE.rock)
      : t.tile === TILE.bed ? mix(PALETTE.bed, sand, 0.15)
        : mul(sand, 0.95 + 0.035 * Math.max(0, t.y) / 8)
    // the front: drained to browns and greys, ragged at its edges
    const d = Math.abs(t.x - half), rag = (rnd() - 0.5) * F.ragged, b = sstep(F.drained + rag, F.drained * 0.45 + rag * 0.5, d)
    if (b > 0) col = mix(col, b > 0.75 ? mix(rnd() < 0.3 ? PALETTE.ash : PALETTE.bleak, PALETTE.torn, rnd() * 0.35) : PALETTE.torn, Math.min(1, b * 1.15))
    col = mul(col, 1 + (rnd() - 0.5) * (b > 0.6 ? 0.16 : 0.05))
    out.set([col[0], col[1], col[2], 1], i * 4)
  }
  return out
}

/** The board: tiles, plinth and table. `colours` per hex as tileColours gives them; set() replaces them (the fog). */
export function makeTiles({ scene, terrain, colours }) {
  const g = gridFor(terrain.size), half = terrain.size / 2, B = BOARD_LOOK.bottom
  const mesh = hexPrism(scene, 'tiles')
  const mat = new StandardMaterial('tiles', scene)
  mat.diffuseColor = new Color3(1, 1, 1); mat.specularColor = new Color3(0, 0, 0)
  mesh.material = mat; mesh.isPickable = false; mesh.receiveShadows = true
  const m = new Float32Array(g.count * 16)
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (let i = 0; i < g.count; i++) {
    const t = tileTop(terrain, i), x = t.x - half, z = t.z - half, k = i * 16, r = g.r * 1.002 // a hair wider: no seams between neighbours
    m[k] = r; m[k + 5] = t.y - B; m[k + 10] = r; m[k + 15] = 1
    m[k + 12] = x; m[k + 13] = B; m[k + 14] = z
    x0 = Math.min(x0, x - g.w / 2); x1 = Math.max(x1, x + g.w / 2); z0 = Math.min(z0, z - g.r); z1 = Math.max(z1, z + g.r)
  }
  mesh.thinInstanceSetBuffer('matrix', m, 16, true)
  mesh.thinInstanceSetBuffer('color', colours, 4, false)
  mesh.alwaysSelectAsActiveMesh = true
  // the plinth and the table
  const P = BOARD_LOOK.plinth
  const plinth = CreateBox('plinth', { width: x1 - x0 + 2 * P.margin, depth: z1 - z0 + 2 * P.margin, height: P.depth }, scene)
  plinth.position.set((x0 + x1) / 2, B - P.depth / 2, (z0 + z1) / 2)
  const pm = new StandardMaterial('plinth', scene); pm.diffuseColor = Color3.FromHexString(PALETTE.plinth); pm.specularColor = new Color3(0.04, 0.03, 0.02)
  plinth.material = pm; plinth.receiveShadows = true; plinth.isPickable = false
  const table = CreateBox('table', { width: terrain.size * 9, depth: terrain.size * 9, height: 60 }, scene)
  table.position.set(0, B - P.depth - 30, 0)
  const tm = new StandardMaterial('table', scene); tm.diffuseColor = Color3.FromHexString(PALETTE.table); tm.specularColor = new Color3(0, 0, 0)
  table.material = tm; table.receiveShadows = true; table.isPickable = false
  return {
    mesh, plinth, table, count: g.count, colours,
    bounds: { x0: x0 - P.margin, x1: x1 + P.margin, z0: z0 - P.margin, z1: z1 + P.margin },
    set(c) { mesh.thinInstanceSetBuffer('color', c, 4, false) },
  }
}
