// Shapes made in code, and two ways to draw many of them:
//   batch(): thin instances, one mesh per shape used, a colour per instance:
//            for everything repeated (decoration, trenches, craters, wire)
//   merge(): parts baked into one mesh with vertex colours: a piece's model,
//            drawn as instances of it (src/models.js)
// Every shape is flat shaded, unit sized, standing on y = 0 (the ico and the
// disc are centred). One lit material for all of it, one unlit for fire.
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js'
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder.js'
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder.js'
import '@babylonjs/core/Meshes/thinInstanceMesh.js'
import '@babylonjs/core/Meshes/instancedMesh.js' // models are instances of one source per kind, nation and state

export function makeKit(scene, look) {
  const mat = new StandardMaterial('kit', scene)
  mat.diffuseColor = new Color3(1, 1, 1); mat.specularColor = new Color3(0, 0, 0)
  look?.lit(mat)
  const fireMat = new StandardMaterial('fire', scene)
  fireMat.disableLighting = true; fireMat.emissiveColor = new Color3(1, 1, 1)
  const vcMat = new StandardMaterial('models', scene) // vertex colours, for merged models
  vcMat.diffuseColor = new Color3(1, 1, 1); vcMat.specularColor = new Color3(0, 0, 0)
  look?.lit(vcMat)

  // the shapes, as vertex data
  const up = m => { m.position.y = 0.5; m.bakeCurrentTransformIntoVertices(); return m }
  const take = m => { m.convertToFlatShadedMesh(); const vd = VertexData.ExtractFromMesh(m); m.dispose(); return vd }
  const wedge = () => {
    const m = new Mesh('wedge', scene), vd = new VertexData()
    vd.positions = [-0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0]
    vd.indices = [0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3]
    const n = []; VertexData.ComputeNormals(vd.positions, vd.indices, n); vd.normals = n; vd.applyToMesh(m); return m
  }
  const SHAPES = {
    box: take(up(CreateBox('box', { size: 1 }, scene))),
    cyl: take(up(CreateCylinder('cyl', { height: 1, diameter: 1, tessellation: 10 }, scene))),
    cone: take(up(CreateCylinder('cone', { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 8 }, scene))),
    tent: take(up(CreateCylinder('tent', { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 4 }, scene))),
    ico: take(CreateIcoSphere('ico', { radius: 0.5, subdivisions: 1 }, scene)),
    disc: take(CreateCylinder('disc', { height: 1, diameter: 1, tessellation: 18 }, scene)),
    rim: take(CreateTorus('rim', { diameter: 1, thickness: 0.34, tessellation: 18 }, scene)),
    wedge: take(wedge()),
  }
  const M = new Matrix(), Q = new Quaternion(), S = new Vector3(), P = new Vector3()
  const compose = (x, y, z, sx, sy, sz, ry, rx, rz) => {
    Quaternion.RotationYawPitchRollToRef(ry, rx, rz, Q); S.set(sx, sy, sz); P.set(x, y, z)
    return Matrix.ComposeToRef(S, Q, P, M)
  }
  // a part placed relative to an object { x, y, z, yaw, s } (s scales offsets and sizes)
  const relative = (o, dx, dy, dz) => {
    const k = o.s || 1, c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0)
    dx *= k; dy *= k; dz *= k
    return [o.x + dx * c + dz * s, o.y + dy, o.z - dx * s + dz * c]
  }

  /** Thin instances: put() as many shapes as you like, then build(). `opts.fire`: unlit, glowing. */
  function batch(name, opts = {}) {
    const parts = {} // shape → { m: [], c: [] }
    const meshes = {}
    const b = {
      name, meshes, count: 0,
      put(shape, x, y, z, sx, sy, sz, ry = 0, col = [1, 1, 1], rx = 0, rz = 0) {
        const p = parts[shape] || (parts[shape] = { m: [], c: [] })
        compose(x, y, z, sx, sy, sz, ry, rx, rz)
        for (let i = 0; i < 16; i++) p.m.push(M.m[i])
        p.c.push(col[0], col[1], col[2], 1)
        b.count++
      },
      /** A shape placed relative to an object { x, y, z, yaw, s }. */
      part(shape, o, dx, dy, dz, sx, sy, sz, col, rx = 0, rz = 0, dry = 0) {
        const k = o.s || 1, [x, y, z] = relative(o, dx, dy, dz)
        b.put(shape, x, y, z, sx * k, sy * k, sz * k, (o.yaw || 0) + dry, col, rx, rz)
      },
      build() {
        for (const [shape, p] of Object.entries(parts)) {
          let m = meshes[shape]
          if (!m) {
            m = meshes[shape] = new Mesh(`${name}-${shape}`, scene)
            SHAPES[shape].applyToMesh(m)
            m.material = opts.fire ? fireMat : mat; m.isPickable = false; m.receiveShadows = !opts.fire
            if (opts.parent) m.parent = opts.parent
            if (opts.layer) m.layerMask = opts.layer
            if (!opts.fire && opts.shadows !== false) look?.caster(m)
            if (opts.fire) look?.glow(m)
          }
          m.thinInstanceSetBuffer('matrix', new Float32Array(p.m), 16, true)
          m.thinInstanceSetBuffer('color', new Float32Array(p.c), 4, true)
          m.thinInstanceRefreshBoundingInfo(false)
          m.setEnabled(p.c.length > 0)
        }
        for (const [shape, m] of Object.entries(meshes)) if (!parts[shape]) m.setEnabled(false)
        return b
      },
      clear() { for (const k of Object.keys(parts)) delete parts[k]; b.count = 0; return b },
      setEnabled(on) { for (const [shape, m] of Object.entries(meshes)) m.setEnabled(on && !!parts[shape]?.c.length) },
      dispose() { for (const m of Object.values(meshes)) { look?.uncast(m); look?.unglow(m); m.dispose() } },
      get drawCalls() { return Object.keys(parts).length },
    }
    return b
  }

  /**
   * One mesh from parts: list of [shape, x, y, z, sx, sy, sz, ry, col, rx, rz]
   * (or made with the same part() helper as a batch, on a recorder). Vertex
   * colours, flat shaded. `opts.fire` for an unlit glowing mesh.
   */
  function merge(name, draw, opts = {}) {
    const pos = [], nor = [], col = [], idx = []
    const rec = {
      put(shape, x, y, z, sx, sy, sz, ry = 0, c = [1, 1, 1], rx = 0, rz = 0) {
        const vd = SHAPES[shape], m = compose(x, y, z, sx, sy, sz, ry, rx, rz), base = pos.length / 3
        const nm = m.clone(); nm.setTranslationFromFloats(0, 0, 0)
        const v = new Vector3(), n = new Vector3()
        for (let i = 0; i < vd.positions.length; i += 3) {
          Vector3.TransformCoordinatesFromFloatsToRef(vd.positions[i], vd.positions[i + 1], vd.positions[i + 2], m, v)
          Vector3.TransformNormalFromFloatsToRef(vd.normals[i], vd.normals[i + 1], vd.normals[i + 2], nm, n); n.normalize()
          pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(c[0], c[1], c[2], 1)
        }
        for (const k of vd.indices) idx.push(base + k)
      },
      part(shape, o, dx, dy, dz, sx, sy, sz, c, rx = 0, rz = 0, dry = 0) {
        const k = o.s || 1, [x, y, z] = relative(o, dx, dy, dz)
        rec.put(shape, x, y, z, sx * k, sy * k, sz * k, (o.yaw || 0) + dry, c, rx, rz)
      },
    }
    draw(rec)
    const m = new Mesh(name, scene), vd = new VertexData()
    vd.positions = pos; vd.normals = nor; vd.colors = col; vd.indices = idx
    vd.applyToMesh(m)
    m.material = opts.fire ? fireMat : vcMat; m.isPickable = false; m.receiveShadows = !opts.fire
    return m
  }

  return { batch, merge, mat, fireMat, vcMat, SHAPES }
}
