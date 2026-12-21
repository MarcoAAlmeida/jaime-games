// The terrain on screen: the grid cut into square chunks of `CHUNK` cells,
// each one flat-shaded mesh (every triangle its own three vertices, its own
// normal and one colour). A crater rebuilds only the chunks it touches.
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js'
import { triangleColor } from './terrain.js'

export const CHUNK = 32

/** A small repeatable number per triangle, so the facets vary a little. */
const jitterOf = (i, j, tri) => {
  let h = Math.imul(i * 374761393 + j * 668265263 + tri * 1442695041, 1274126177)
  h ^= h >>> 13
  return ((Math.imul(h, 1103515245) >>> 8) & 0xffff) / 0xffff
}

export function makeChunks(scene, t, material) {
  const per = Math.ceil(t.n / CHUNK)
  const half = t.size / 2
  const chunks = []
  const color = [0, 0, 0]

  // Fills the vertex arrays of one chunk from the current heights.
  function fill(ci, cj, pos, nor, col) {
    const s = t.side, h = t.height
    let v = 0
    const i1 = Math.min(t.n, (ci + 1) * CHUNK), j1 = Math.min(t.n, (cj + 1) * CHUNK)
    for (let j = cj * CHUNK; j < j1; j++) {
      for (let i = ci * CHUNK; i < i1; i++) {
        const x0 = i * t.cell - half, x1 = x0 + t.cell, z0 = j * t.cell - half, z1 = z0 + t.cell
        const a = j * s + i, b = a + 1, c = a + s, d = c + 1
        // two triangles per cell, the diagonal alternating like a checkerboard
        const flip = (i + j) & 1
        const tris = flip
          ? [[x0, z0, a, x0, z1, c, x1, z0, b], [x1, z0, b, x0, z1, c, x1, z1, d]]
          : [[x0, z0, a, x0, z1, c, x1, z1, d], [x0, z0, a, x1, z1, d, x1, z0, b]]
        for (let tri = 0; tri < 2; tri++) {
          const q = tris[tri]
          const ax = q[0], ay = h[q[2]], az = q[1]
          const bx = q[3], by = h[q[5]], bz = q[4]
          const cx = q[6], cy = h[q[8]], cz = q[7]
          // face normal from two edges; the order above keeps it pointing up
          const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az
          let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx
          const len = Math.hypot(nx, ny, nz) || 1
          nx /= len; ny /= len; nz /= len
          if (ny < 0) { nx = -nx; ny = -ny; nz = -nz }
          const bed = (t.bed[q[2]] + t.bed[q[5]] + t.bed[q[8]]) / 3
          const burn = Math.max(t.scorch[q[2]], t.scorch[q[5]], t.scorch[q[8]]) * 0.5 + (t.scorch[q[2]] + t.scorch[q[5]] + t.scorch[q[8]]) / 6
          triangleColor(t, (ay + by + cy) / 3, ny, bed, burn, jitterOf(i, j, tri), color)
          // Babylon draws clockwise triangles as the front, seen from above: a, c, b
          for (const [px, py, pz] of [[ax, ay, az], [cx, cy, cz], [bx, by, bz]]) {
            pos[v * 3] = px; pos[v * 3 + 1] = py; pos[v * 3 + 2] = pz
            nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz
            col[v * 4] = color[0]; col[v * 4 + 1] = color[1]; col[v * 4 + 2] = color[2]; col[v * 4 + 3] = 1
            v++
          }
        }
      }
    }
  }

  for (let cj = 0; cj < per; cj++) {
    for (let ci = 0; ci < per; ci++) {
      const cells = (Math.min(t.n, (ci + 1) * CHUNK) - ci * CHUNK) * (Math.min(t.n, (cj + 1) * CHUNK) - cj * CHUNK)
      const count = cells * 6
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 4)
      fill(ci, cj, pos, nor, col)
      const data = new VertexData()
      data.positions = pos
      data.normals = nor
      data.colors = col
      data.indices = count > 65535 ? Uint32Array.from({ length: count }, (_, k) => k) : Uint16Array.from({ length: count }, (_, k) => k)
      const mesh = new Mesh(`chunk-${ci}-${cj}`, scene)
      data.applyToMesh(mesh, true)
      mesh.material = material
      mesh.isPickable = false
      mesh.freezeWorldMatrix()
      chunks.push({ ci, cj, mesh, pos, nor, col })
    }
  }

  return {
    count: chunks.length,
    triangles: t.n * t.n * 2,
    /** Rebuilds the chunks holding samples i0..i1, j0..j1 (a crater's range). */
    rebuild({ i0, i1, j0, j1 }) {
      // a sample on a chunk's edge belongs to the cells on both sides of it
      const c0 = Math.max(0, Math.floor((i0 - 1) / CHUNK)), c1 = Math.min(per - 1, Math.floor(i1 / CHUNK))
      const r0 = Math.max(0, Math.floor((j0 - 1) / CHUNK)), r1 = Math.min(per - 1, Math.floor(j1 / CHUNK))
      let rebuilt = 0
      for (let cj = r0; cj <= r1; cj++) {
        for (let ci = c0; ci <= c1; ci++) {
          const ch = chunks[cj * per + ci]
          fill(ci, cj, ch.pos, ch.nor, ch.col)
          ch.mesh.updateVerticesData(VertexBuffer.PositionKind, ch.pos)
          ch.mesh.updateVerticesData(VertexBuffer.NormalKind, ch.nor)
          ch.mesh.updateVerticesData(VertexBuffer.ColorKind, ch.col)
          ch.mesh.refreshBoundingInfo()
          rebuilt++
        }
      }
      return rebuilt
    },
  }
}
