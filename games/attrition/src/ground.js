// The terrain on screen. The heights live on the GPU as a texture (one float
// per sample) next to a second one with the riverbed and scorch (two bytes
// per sample), so the map costs about 6 bytes per sample however it is
// drawn. A crater uploads only the patch it changed.
//
// What is drawn is one small grid of TILE×TILE cells, reused as many tiles
// (thin instances). A quadtree picks them each frame: tiles near the camera
// step one sample at a time, tiles farther away skip 2, 4, 8... samples, so
// the triangle count stays about the same whatever the map's size. Where a
// tile meets a coarser neighbour, the in-between corners on that edge are
// moved onto the coarse edge (stitching), so the two meet without a crack.
// Each tile's instance matrix carries its corner and step (world0.x,
// world3.xz) and, in world1, which of its four sides has a coarser neighbour.
//
// The flat-shaded look comes from the shader: each pixel's normal is the
// slope of its own triangle (from screen-space derivatives), and each
// triangle takes one colour from one of its corners (a flat varying).
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js'
import { Vector2, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector.js'
import { Frustum } from '@babylonjs/core/Maths/math.frustum.js'
import '@babylonjs/core/Meshes/thinInstanceMesh.js'

export const TILE = 32 // cells across one tile
const LOD = 5 // a tile splits when the camera is closer than LOD × its width
const MAX_TILES = 4096
const FLOAT = 1, UNSIGNED_BYTE = 0, RED = 6, RG = 7, NEAREST = 1 // Babylon's constants

const vertexSource = /* glsl */`
precision highp float;
precision highp sampler2D;
attribute vec3 position;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
uniform mat4 viewProjection;
uniform sampler2D heights;
uniform sampler2D marks;
uniform vec4 map; // cell, last sample index, half the map's width, cells per tile
varying vec3 vPos;
flat varying vec4 vInfo; // height, riverbed, scorch, a little random per corner
// past the map's edge the desert goes on as a mirror of the map, so the view never ends in a void
vec2 mirror(vec2 xz) { float s = 2.0 * map.z; vec2 m = mod(xz, 2.0 * s); return mix(m, 2.0 * s - m, step(s, m)); }
ivec2 sampleAt(vec2 xz) { return ivec2(clamp(floor(mirror(xz) / map.x + 0.5), vec2(0.0), vec2(map.y))); }
float heightAt(vec2 xz) { return texelFetch(heights, sampleAt(xz), 0).r; }
void main(void) {
  float step = world0.x;
  vec2 g = position.xz; // corner index in the tile, 0..cells per tile
  vec2 xz = world3.xz + g * step; // map metres from the map's corner
  ivec2 s = sampleAt(xz);
  float h = texelFetch(heights, s, 0).r;
  // stitching: on a side whose neighbour is coarser, odd corners sit on the coarse edge
  vec2 along = vec2(step, 0.0), across = vec2(0.0, step);
  bool oddX = mod(g.x, 2.0) > 0.5, oddZ = mod(g.y, 2.0) > 0.5;
  if ((g.y < 0.5 && world1.x > 0.5 || g.y > map.w - 0.5 && world1.y > 0.5) && oddX) h = 0.5 * (heightAt(xz - along) + heightAt(xz + along));
  if ((g.x < 0.5 && world1.z > 0.5 || g.x > map.w - 0.5 && world1.w > 0.5) && oddZ) h = 0.5 * (heightAt(xz - across) + heightAt(xz + across));
  bool inside = all(greaterThanEqual(xz, vec2(0.0))) && all(lessThanEqual(xz, vec2(2.0 * map.z)));
  vec2 m = inside ? texelFetch(marks, s, 0).rg : vec2(0.0); // craters and riverbed only on the map itself
  vInfo = vec4(h, m.x, m.y, fract(sin(dot(vec2(s), vec2(12.9898, 78.233))) * 43758.5453));
  vPos = vec3(xz.x - map.z, h, xz.y - map.z);
  gl_Position = viewProjection * vec4(vPos, 1.0);
}`

const fragmentSource = /* glsl */`
precision highp float;
varying vec3 vPos;
flat varying vec4 vInfo;
uniform vec4 map;
uniform vec3 eye;
uniform vec2 fog; // start, end
const vec3 SAND = vec3(0.91, 0.76, 0.53), CREST = vec3(0.96, 0.84, 0.62), HOLLOW = vec3(0.82, 0.64, 0.42);
const vec3 ROCK = vec3(0.62, 0.45, 0.31), DARKROCK = vec3(0.5, 0.36, 0.26), SCRUB = vec3(0.66, 0.62, 0.38);
const vec3 CLAY = vec3(0.79, 0.7, 0.58), SOOT = vec3(0.2, 0.15, 0.12), HAZE = vec3(0.91, 0.82, 0.65);
const vec3 SUN = normalize(vec3(0.85, 0.55, -0.4)); // toward the sun: low, so slopes read
void main(void) {
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  if (n.y < 0.0) n = -n;
  float h = vInfo.x, bed = vInfo.y, burn = vInfo.z, jitter = vInfo.w;
  vec3 c = n.y < 0.8 ? (n.y < 0.66 ? DARKROCK : ROCK)
    : h > 30.0 ? CREST
    : (h < -2.0 && bed < 0.2 && jitter > 0.9) ? SCRUB
    : h < 4.0 ? HOLLOW : SAND;
  c = mix(c, CLAY, bed);
  c = mix(c, SOOT, burn * 0.85);
  c *= 0.97 + jitter * 0.05;
  vec3 sky = mix(vec3(0.45, 0.33, 0.25), vec3(1.0, 0.96, 0.88), 0.5 + 0.5 * n.y) * 0.38;
  vec3 sun = vec3(1.0, 0.93, 0.8) * 1.05 * max(dot(n, SUN), 0.0);
  vec3 lit = c * (sky + sun);
  if (abs(vPos.x) > map.z || abs(vPos.z) > map.z) lit = mix(lit, vec3(dot(lit, vec3(0.33))), 0.35) * 0.6; // beyond the map: dimmed
  float f = clamp((distance(eye, vPos) - fog.x) / (fog.y - fog.x), 0.0, 1.0);
  gl_FragColor = vec4(mix(lit, HAZE, f), 1.0);
}`

/** One tile's grid: (TILE+1)² corners, two triangles per cell, the diagonals alternating. */
function tileGrid() {
  const n = TILE, row = n + 1
  const pos = []
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(i, 0, j)
  const idx = []
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1
      if ((i + j) & 1) idx.push(a, c, b, b, c, d)
      else idx.push(a, c, d, a, d, b)
    }
  }
  const data = new VertexData()
  data.positions = pos
  data.indices = idx
  return data
}

export function makeGround(scene, camera, t) {
  const engine = scene.getEngine()
  engine._gl?.pixelStorei(engine._gl.UNPACK_ALIGNMENT, 1) // rows of 2-byte samples need not be 4-byte aligned
  const heights = new RawTexture(t.height, t.side, t.side, RED, scene, false, false, NEAREST, FLOAT)
  const marks = new RawTexture(t.marks, t.side, t.side, RG, scene, false, false, NEAREST, UNSIGNED_BYTE)
  heights.wrapU = heights.wrapV = marks.wrapU = marks.wrapV = 0 // clamp

  const material = new ShaderMaterial('ground', scene, { vertexSource, fragmentSource }, {
    attributes: ['position', 'world0', 'world1', 'world2', 'world3'],
    uniforms: ['viewProjection', 'map', 'eye', 'fog'],
    samplers: ['heights', 'marks'],
  })
  material.backFaceCulling = false // the winding doesn't matter from above
  material.setTexture('heights', heights)
  material.setTexture('marks', marks)
  const half = t.size / 2
  material.setVector4('map', new Vector4(t.cell, t.n, half, TILE))

  const mesh = new Mesh('ground', scene)
  tileGrid().applyToMesh(mesh, false)
  mesh.material = material
  mesh.isPickable = false
  mesh.alwaysSelectAsActiveMesh = true // the quadtree culls tiles itself
  mesh.doNotSyncBoundingInfo = true
  const matrices = new Float32Array(MAX_TILES * 16)
  mesh.thinInstanceSetBuffer('matrix', matrices, 16, false)

  // Height range for the tiles' boxes: the whole map's, with room for craters.
  let low = Infinity, high = -Infinity
  for (const h of t.height) { if (h < low) low = h; if (h > high) high = h }
  low -= 10
  high += 5

  // The quadtree covers the map and one map width of mirrored desert around it.
  const O = -t.size, END = 2 * t.size
  const leaf = TILE * t.cell
  let root = leaf
  while (root < END - O) root *= 2
  let frustum = []
  const eye = new Vector3()
  let count = 0

  // Is the box min..max at least partly inside the view?
  function visible(x0, z0, x1, z1) {
    for (const p of frustum) {
      const x = p.normal.x > 0 ? x1 : x0, y = p.normal.y > 0 ? high : low, z = p.normal.z > 0 ? z1 : z0
      if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.d < 0) return false
    }
    return true
  }
  // Does the tile at (x, z), w wide, split into four? Near the camera, yes.
  function splits(x, z, w) {
    if (w <= leaf) return false
    const x0 = x - half, z0 = z - half, x1 = Math.min(x + w, END) - half, z1 = Math.min(z + w, END) - half
    const dx = Math.max(x0 - eye.x, 0, eye.x - x1), dy = Math.max(low - eye.y, 0, eye.y - high), dz = Math.max(z0 - eye.z, 0, eye.z - z1)
    return Math.hypot(dx, dy, dz) < LOD * w
  }
  // The width of the drawn tile holding a map point, or 0 off the map.
  function widthAt(px, pz) {
    if (px < O || pz < O || px >= END || pz >= END) return 0
    let x = O, z = O, w = root
    while (splits(x, z, w)) {
      w /= 2
      if (px >= x + w) x += w
      if (pz >= z + w) z += w
    }
    return w
  }
  const tiles = [] // x, z, w of the tiles to draw this frame
  function visit(x, z, w) {
    if (x >= END || z >= END || tiles.length >= MAX_TILES * 3) return
    if (!visible(x - half, z - half, Math.min(x + w, END) - half, Math.min(z + w, END) - half)) return
    if (splits(x, z, w)) {
      const h = w / 2
      visit(x, z, h); visit(x + h, z, h); visit(x, z + h, h); visit(x + h, z + h, h)
      return
    }
    tiles.push(x, z, w)
  }
  function select() {
    tiles.length = 0
    visit(O, O, root)
    count = tiles.length / 3
    const e = 0.5 * t.cell
    for (let k = 0; k < count; k++) {
      const x = tiles[k * 3], z = tiles[k * 3 + 1], w = tiles[k * 3 + 2], m = k * 16
      matrices.fill(0, m, m + 16)
      matrices[m] = w / TILE // the step
      matrices[m + 12] = x; matrices[m + 14] = z; matrices[m + 15] = 1
      // which sides meet a coarser tile: south, north, west, east
      matrices[m + 4] = widthAt(x + w / 2, z - e) > w ? 1 : 0
      matrices[m + 5] = widthAt(x + w / 2, z + w + e) > w ? 1 : 0
      matrices[m + 6] = widthAt(x - e, z + w / 2) > w ? 1 : 0
      matrices[m + 7] = widthAt(x + w + e, z + w / 2) > w ? 1 : 0
    }
  }

  let lastKey = ''
  material.setVector2('fog', new Vector2(t.size * 1.2, t.size * 2.6))
  scene.onBeforeRenderObservable.add(() => {
    eye.copyFrom(camera.position)
    const key = `${eye.x.toFixed(1)},${eye.y.toFixed(1)},${eye.z.toFixed(1)},${camera.target.x.toFixed(1)},${camera.target.z.toFixed(1)}`
    material.setVector3('eye', eye)
    if (key === lastKey) return
    lastKey = key
    frustum = Frustum.GetPlanes(camera.getTransformationMatrix(true))
    select()
    mesh.thinInstanceCount = count
    mesh.thinInstanceBufferUpdated('matrix')
  })

  return {
    get tiles() { return count },
    get triangles() { return count * TILE * TILE * 2 },
    /** Uploads the samples i0..i1, j0..j1 (a crater's range) to the GPU. */
    update({ i0, i1, j0, j1 }) {
      const w = i1 - i0 + 1, h = j1 - j0 + 1
      const hs = new Float32Array(w * h), ms = new Uint8Array(w * h * 2)
      for (let j = 0; j < h; j++) {
        const from = (j0 + j) * t.side + i0
        hs.set(t.height.subarray(from, from + w), j * w)
        ms.set(t.marks.subarray(from * 2, (from + w) * 2), j * w * 2)
      }
      engine.updateTextureData(heights.getInternalTexture(), hs, i0, j0, w, h)
      engine.updateTextureData(marks.getInternalTexture(), ms, i0, j0, w, h)
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const v = t.height[j * t.side + i]
        if (v < low) low = v - 5
        if (v > high) high = v + 5
      }
      lastKey = '' // boxes may have grown
    },
  }
}
