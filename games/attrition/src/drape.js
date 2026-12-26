// Marks laid over the board: circles with a dashed edge and a faint fill
// (the reaches, src/reaches.js), and lines (a drone's loop). They follow the
// terraces but are drawn over whatever stands there, so a cliff never cuts
// one, and only the map camera sees them. An edge keeps its width in pixels
// at any zoom; its dashes keep about theirs (they step by halves and doubles,
// so they don't crawl while zooming). move() slides a circle without making
// new meshes. Positions are centred on the map.
import { Mesh } from '@babylonjs/core/Meshes/mesh.js'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer.js'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial.js'
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { Vector2 } from '@babylonjs/core/Maths/math.vector.js'
import { LAYER } from './models.js'

const ALWAYS = 519 // the depth test that always passes
const UP = 8 // m above the ground
// the picture's grading (src/look.js) takes linear colours, so these give them linear
const EDGE = {
  vertexSource: `precision highp float; attribute vec3 position; attribute vec4 way; attribute vec2 uv;
    uniform mat4 viewProjection; uniform vec2 screen; uniform float width; varying float vAlong;
    void main() {
      vec4 a = viewProjection * vec4(position, 1.), b = viewProjection * vec4(position + way.xyz * 10., 1.);
      vec2 d = (b.xy * a.w - a.xy * b.w) * screen; float l = length(d);
      vec2 n = l > 0. ? vec2(-d.y, d.x) / l : vec2(0.);
      a.xy += n * way.w * width / screen * a.w; vAlong = uv.x; gl_Position = a; }`,
  fragmentSource: `precision highp float; uniform vec3 colour; uniform float alpha; uniform float dash; varying float vAlong;
    void main() { if (dash > 0. && fract(vAlong / dash) > .6) discard; gl_FragColor = vec4(pow(colour, vec3(2.2)), alpha); }`,
}
const FILL = {
  vertexSource: `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 viewProjection; varying float vOut;
    void main() { vOut = uv.x; gl_Position = viewProjection * vec4(position, 1.); }`,
  fragmentSource: `precision highp float; uniform vec3 colour; uniform float alpha; varying float vOut;
    void main() { gl_FragColor = vec4(pow(colour, vec3(2.2)), alpha * (.55 + .45 * pow(vOut, 6.))); }`,
}

export function makeDrape({ scene, canvas, camera, groundY, size }) {
  const half = size / 2, keep = v => Math.min(half, Math.max(-half, v))
  const dashed = new Set()
  function material(name, src, attributes, colour, alpha) {
    const m = new ShaderMaterial(name, scene, src, { attributes, uniforms: ['viewProjection', 'screen', 'width', 'colour', 'alpha', 'dash'], needAlphaBlending: true })
    m.backFaceCulling = false; m.depthFunction = ALWAYS; m.disableDepthWrite = true
    m.setColor3('colour', Color3.FromHexString(colour)); m.setFloat('alpha', alpha)
    return m
  }
  function mesh(name, mat) {
    const m = new Mesh(name, scene)
    m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.layerMask = LAYER.map
    return m
  }
  scene.onBeforeRenderObservable.add(() => {
    if (!dashed.size) return
    const h = Math.max(1, canvas.clientHeight), w = Math.max(1, canvas.clientWidth)
    const perPx = 2 * camera.radius * Math.tan(camera.fov / 2) / h, dash = 2 ** Math.round(Math.log2(14 * perPx))
    for (const e of dashed) { e.mat.setVector2('screen', new Vector2(w, h)); e.mat.setFloat('dash', e.dash ? dash : 0) }
  })

  /** A line of `n` points in screen pixels' width; set(points) moves it: [{ x, z, gone }], a `gone` point draws nothing. */
  function edge(n, { colour, alpha = 1, px = 2, dash = false, closed = false }) {
    const mat = material('edge', EDGE, ['position', 'way', 'uv'], colour, alpha), m = mesh('edge', mat)
    mat.setFloat('width', px)
    const N = closed ? n + 1 : n, pos = new Float32Array(N * 6), way = new Float32Array(N * 8), uv = new Float32Array(N * 4), idx = []
    for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    const vd = new VertexData(); vd.positions = pos; vd.uvs = uv; vd.indices = idx; vd.applyToMesh(m, true)
    m.setVerticesBuffer(new VertexBuffer(scene.getEngine(), way, 'way', true, false, 4))
    const entry = { mat, dash }
    dashed.add(entry)
    return {
      set(points) {
        let along = 0
        for (let i = 0; i < N; i++) {
          const p = points[i % n], b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], a = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]
          const y = groundY(p.x, p.z) + UP, dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1
          if (i) { const q = points[(i - 1) % n]; along += Math.hypot(p.x - q.x, p.z - q.z) }
          for (const k of [0, 1]) {
            const v = i * 2 + k
            pos[v * 3] = p.x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = p.z
            way[v * 4] = dx / L; way[v * 4 + 1] = 0; way[v * 4 + 2] = dz / L; way[v * 4 + 3] = p.gone ? 0 : k ? 1 : -1
            uv[v * 2] = along
          }
        }
        m.updateVerticesData('position', pos); m.updateVerticesData('way', way); m.updateVerticesData('uv', uv)
      },
      show(on) { m.setEnabled(on) },
      dispose() { dashed.delete(entry); m.dispose(false, true) },
    }
  }

  function disc(n, rings, { colour, alpha }) {
    const mat = material('fill', FILL, ['position', 'uv'], colour, alpha), m = mesh('fill', mat)
    const count = 1 + n * rings, pos = new Float32Array(count * 3), uv = new Float32Array(count * 2), idx = []
    for (let k = 0; k < n; k++) {
      const l = (k + 1) % n
      idx.push(0, 1 + k, 1 + l)
      for (let r = 1; r < rings; r++) { const a = 1 + (r - 1) * n, b = a + n; idx.push(a + k, b + k, b + l, a + k, b + l, a + l) }
    }
    for (let r = 1; r <= rings; r++) for (let k = 0; k < n; k++) uv[(1 + (r - 1) * n + k) * 2] = r / rings
    const vd = new VertexData(); vd.positions = pos; vd.uvs = uv; vd.indices = idx; vd.applyToMesh(m, true)
    return {
      set(x, z, radius) {
        const put = (i, px, pz) => { px = keep(px); pz = keep(pz); pos[i * 3] = px; pos[i * 3 + 1] = groundY(px, pz) + UP; pos[i * 3 + 2] = pz }
        put(0, x, z)
        for (let r = 1; r <= rings; r++) for (let k = 0; k < n; k++) { const a = k / n * 2 * Math.PI, d = radius * r / rings; put(1 + (r - 1) * n + k, x + Math.sin(a) * d, z + Math.cos(a) * d) }
        m.updateVerticesData('position', pos)
      },
      show(on) { m.setEnabled(on) },
      dispose() { m.dispose(false, true) },
    }
  }

  /**
   * A circle on the ground: a dashed edge over a faint fill, cut at the
   * map's edge. `inner`: a smaller one inside it. `under(x, z)`: true where
   * the edge should not be drawn (inside a neighbour of the same kind).
   */
  function circle({ x, z, r, inner = 0, colour, alpha = 0.08, under = null }) {
    const n = Math.round(Math.min(600, Math.max(64, 2 * Math.PI * r / 60)))
    const parts = [[edge(n, { colour, alpha: 0.95, dash: true, closed: true }), n, r]]
    if (inner) parts.push([edge(40, { colour, alpha: 0.95, closed: true }), 40, inner])
    const fill = alpha ? disc(Math.min(96, n), 6, { colour, alpha }) : null
    const c = {
      move(nx, nz) {
        x = nx; z = nz
        for (const [e, count, radius] of parts) e.set(Array.from({ length: count }, (_, i) => {
          const a = i / count * 2 * Math.PI, px = x + Math.sin(a) * radius, pz = z + Math.cos(a) * radius
          return { x: keep(px), z: keep(pz), gone: Math.abs(px) > half || Math.abs(pz) > half || !!under?.(px, pz) }
        }))
        fill?.set(x, z, r)
      },
      show(on) { parts.forEach(([e]) => e.show(on)); fill?.show(on) },
      dispose() { parts.forEach(([e]) => e.dispose()); fill?.dispose() },
    }
    c.move(x, z)
    return c
  }
  return { circle, edge }
}
