// The front on screen: trenches instead of a strip of hexes. For each side
// a main line of square-wave fire bays (with jitter) running north to south,
// a dark cut with a darker floor and sandbag parapets of small boxes;
// communication trenches zigzagging back to the side's rear, with dugouts;
// wire in front of each line; and a cratered no man's land between. The
// ground under it is drained to bleak browns and greys (src/tiles.js).
//
// The lines sit where the rules' front line is: each segment's line leans
// toward whoever is being pushed back (view.front.segments' pushed and
// pushing), LEAN metres at the breaking point, blended smoothly from one
// segment to the next. When a line moves the trenches are laid again from
// the same seed, so they keep their shape and only shift. Emplacements
// stand where the rules put them, as sandbagged forts (src/models.js) with a
// sap trench back to their line; knocked out, they show as wrecks. A
// collapsed segment looks overrun: its trenches broken and scattered, its
// wire gone.
//
// Also here, from slice 3: a status label per segment, and tracers between
// the emplacements all the time, so the battle always goes on.
import { Color3 } from '@babylonjs/core/Maths/math.color.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder.js'
import { FRONT } from './front.js'
import { SEGMENTS, bandOf } from './layout.js'
import { random } from './terrain.js'
import { hex, mul, mix } from './tiles.js'

export const TRENCH = {
  lean: 700, // m the line moves toward a side at the breaking point
  line: 330, // m from the front's centre to each side's main line
  wire: 120, // m in front of each line
  bay: [55, 95], // m: a fire bay's length along the line
  jog: [26, 44], // m: how far each bay steps in or out
  cut: 22, bagSpacing: 8.5, // m: the main trench's width; a sandbag every so often along each parapet
}
const RATE = 90 // ms between tracers
const FLIGHT = 0.7 // s a tracer takes to cross
const bagCol = hex('#b5a07e'), cutCol = hex('#3a2d24'), cutDeep = hex('#1f1812'), wireCol = hex('#2c241e'), scorch = hex('#4e443b'), dugout = hex('#5a4a3b')

export function makeTrenches({ scene, camera, size, kit, models, pin, nations, me = 1, groundY, look, density = 1 }) {
  const them = 3 - me, half = size / 2
  const work = kit.batch('trenches'), spurs = kit.batch('saps', { shadows: false })
  let drawn = '', lean = { north: 0, centre: 0, south: 0 }, overrun = { 1: {}, 2: {} }

  // the line's offset from the centre at z (centred metres): each segment's lean, blended between segment centres
  function offsetAt(z) {
    const pts = SEGMENTS.map(seg => { const b = bandOf(size, seg); return [(b.z0 + b.z1) / 2 - half, lean[seg]] }).sort((a, b) => a[0] - b[0])
    if (z <= pts[0][0]) return pts[0][1]
    for (let i = 1; i < pts.length; i++) if (z <= pts[i][0]) { const [z0, a] = pts[i - 1], [z1, b] = pts[i], u = (z - z0) / (z1 - z0); return a + (b - a) * (u * u * (3 - 2 * u)) }
    return pts.at(-1)[1]
  }
  const segAt = z => SEGMENTS.find(seg => { const b = bandOf(size, seg); return z + half >= b.z0 && z + half <= b.z1 }) || 'centre'
  const strip = (b, a, c, w, col, y, hgt) => { // a flat strip from a to c on the ground
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 1e-3) return
    b.put('box', mx, groundY(mx, mz) + y, mz, w, hgt, L + w, Math.atan2(c[0] - a[0], c[1] - a[1]), col)
  }
  function parapet(rnd, a, c, off, layers, ruined) {
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 1e-3) return
    const ux = (c[0] - a[0]) / L, uz = (c[1] - a[1]) / L, nx = uz, nz = -ux, ry = Math.atan2(ux, uz)
    const step = TRENCH.bagSpacing / Math.max(0.35, density)
    for (const o of [off, -off * 0.85]) for (let s = 0; s < L; s += step) for (let k = 0; k < layers; k++) {
      if (ruined && rnd() < 0.45) continue
      const sc = ruined ? 18 : 1.5
      const x = a[0] + ux * (s + (k % 2) * step / 2) + nx * o + (rnd() - 0.5) * sc, z = a[1] + uz * (s + (k % 2) * step / 2) + nz * o + (rnd() - 0.5) * sc
      work.put('box', x, groundY(x, z) + (ruined ? 0 : k * 2.3), z, 3.6, 2.5, 7.2, ry + (rnd() - 0.5) * (ruined ? 2 : 0.25), mul(bagCol, (ruined ? 0.6 : 0.9) + rnd() * 0.18))
    }
  }
  function trench(rnd, pts, main, ruined) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i]
      if (Math.abs(a[1]) > half - 30 || Math.abs(c[1]) > half - 30) continue
      strip(work, a, c, main ? TRENCH.cut : TRENCH.cut * 0.7, ruined ? mix(cutCol, scorch, 0.5) : cutCol, 0.3, 0.6)
      if (main && !ruined) strip(work, a, c, TRENCH.cut * 0.45, cutDeep, 0.5, 0.6)
      parapet(rnd, a, c, main ? TRENCH.cut * 0.78 : TRENCH.cut * 0.6, main ? 2 : 1, ruined)
    }
  }
  function lay() {
    work.clear()
    for (const side of [1, 2]) {
      const sign = side === 1 ? -1 : 1, rnd = random(0x7e4c0 + side * 7919)
      // the main line: square-wave bays down the whole front
      const pts = []
      let z = -half + 40, i = 0
      while (z < half - 40) {
        const len = TRENCH.bay[0] + rnd() * (TRENCH.bay[1] - TRENCH.bay[0]), jog = (i % 2 ? 1 : -1) * (TRENCH.jog[0] + rnd() * (TRENCH.jog[1] - TRENCH.jog[0]))
        const wob = 40 * Math.sin(z / 600 + side) + 18 * Math.sin(z / 140)
        const x0 = offsetAt(z) + sign * TRENCH.line + jog + wob, z1 = Math.min(half - 40, z + len)
        pts.push([x0, z], [offsetAt(z1) + sign * TRENCH.line + jog + wob, z1])
        z = z1; i++
      }
      // overrun segments: their stretch of line broken; elsewhere whole
      let run = [], ruinedRun = null
      const flush = () => { if (run.length > 1) trench(rnd, run, true, ruinedRun); run = [] }
      for (const p of pts) { const r = !!overrun[side][segAt(p[1])]; if (r !== ruinedRun) { flush(); ruinedRun = r } run.push(p) }
      flush()
      // communication trenches back to the rear, each with a dugout
      for (let zc = -half + 120 + rnd() * 200; zc < half - 120; zc += 280 + rnd() * 320) {
        const cp = []; let x = offsetAt(zc) + sign * (TRENCH.line + 30), zz = zc
        for (let k = 0; k < 10; k++) { cp.push([x, zz]); x += sign * (55 + rnd() * 40); zz += (k % 2 ? 1 : -1) * (14 + rnd() * 14) }
        const ruined = !!overrun[side][segAt(zc)]
        trench(rnd, cp, false, ruined)
        const [dx, dz] = cp[3 + Math.floor(rnd() * 5)]
        work.put('box', dx + sign * 14, groundY(dx, dz), dz, 16, 3.4, 12, 0, ruined ? mul(dugout, 0.5) : dugout)
      }
      // wire in front of the line (none where the line was overrun)
      let prev = null
      for (let wz = -half + 40; wz < half - 40; wz += 22 + rnd() * 6) {
        if (overrun[side][segAt(wz)]) { prev = null; continue }
        const wx = offsetAt(wz) + sign * (TRENCH.line - TRENCH.wire) + 10 * Math.sin(wz / 90)
        work.put('box', wx, groundY(wx, wz), wz, 1, 6.5, 1, 0, wireCol)
        if (prev) {
          const mx = (prev[0] + wx) / 2, mz = (prev[1] + wz) / 2, L = Math.hypot(wx - prev[0], wz - prev[1]), ry = Math.atan2(wx - prev[0], wz - prev[1])
          for (const [y, rz] of [[5.2, 0], [3, 0.22], [3, -0.22]]) work.put('box', mx, groundY(mx, mz) + y, mz, 0.4, 0.4, L * 1.05, ry, wireCol, rz)
        }
        prev = [wx, wz]
      }
    }
    // no man's land: shell holes and scorch between the lines, thicker near the middle
    const rnd = random(0x4a11)
    const n = Math.round(900 * density)
    for (let k = 0; k < n; k++) {
      const z = (rnd() - 0.5) * (size - 120), u = rnd()
      const spread = u < 0.65 ? (rnd() - 0.5) * 2 * (TRENCH.line - 40) : (rnd() < 0.5 ? -1 : 1) * (TRENCH.line + 60 + rnd() * 700)
      const x = offsetAt(z) + spread, r = 8 + rnd() ** 2 * 34, y = groundY(x, z)
      work.put('disc', x, y + 0.25, z, r * 2.4, 0.3, r * 2.4, rnd() * 6, mul(scorch, 0.95 + rnd() * 0.25))
      work.put('disc', x, y + 0.45, z, r * 1.3, 0.3, r * 1.3, 0, mul(hex('#2e251f'), 0.9 + rnd() * 0.3))
      if (rnd() < 0.4) for (let c = 0; c < 3; c++) { const a = rnd() * 6.28, d = r * (1.2 + rnd() * 0.5); work.put('ico', x + Math.cos(a) * d, y, z + Math.sin(a) * d, r * 0.4, r * 0.25, r * 0.34, a, mul(hex('#6a5a4a'), 0.8 + rnd() * 0.2)) }
    }
    work.build()
  }

  // ---------- the emplacements: forts where the rules put them, a sap back to the line ----------
  const forts = new Map() // id → piece
  function drawEmplacements(list) {
    const seen = new Set()
    spurs.clear()
    for (const e of list) {
      seen.add(e.id)
      let f = forts.get(e.id)
      if (!f) { f = models.piece({ kind: 'emplacement', nation: nations[e.side] }); f.side = e.side; forts.set(e.id, f) }
      const x = e.x - half, z = e.z - half, sign = e.side === 1 ? -1 : 1
      f.place(x, groundY(x, z), z, e.side === 1 ? Math.PI / 2 : -Math.PI / 2)
      f.setState(e.hp > 0 ? 'ok' : 'lost')
      const lx = offsetAt(z) + sign * TRENCH.line
      if (Math.abs(lx - x) > 30) strip(spurs, [x, z], [lx, z + 8 * Math.sign(lx - x)], TRENCH.cut * 0.6, cutCol, 0.35, 0.6)
    }
    spurs.build()
    for (const [id, f] of forts) if (!seen.has(id)) { f.dispose(); forts.delete(id) }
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
      const b = bandOf(size, g.segment), z = (b.z0 + b.z1) / 2 - half
      labels[g.segment].move(offsetAt(z), z)
    }
  }

  // ---------- tracers: who fires at whom, all the time ----------
  const mat = h => { const m = new StandardMaterial('tracer', scene); m.disableLighting = true; m.emissiveColor = Color3.FromHexString(h); return m }
  const tracerMat = mat('#fff2b0'), flashMat = mat('#feb168')
  let pairs = []
  const flying = [], pool = [], flashes = []
  let wait = 0
  scene.onBeforeRenderObservable.add(() => {
    const dt = scene.getEngine().getDeltaTime() / 1000
    const k = Math.min(8, Math.max(1, camera.radius / 1500))
    wait -= dt * 1000
    if (pairs.length && wait <= 0) {
      wait = RATE * (0.5 + Math.random())
      const p = pairs[Math.floor(Math.random() * pairs.length)]
      let m = pool.pop()
      if (!m) { m = CreateSphere('tracer', { diameter: 10, segments: 4 }, scene); m.material = tracerMat; m.isPickable = false; look?.glow(m) }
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
        const fl = CreateSphere('flash', { diameter: 40, segments: 6 }, scene); fl.material = flashMat; fl.isPickable = false; look?.glow(fl)
        fl.position.copyFrom(f.p.to)
        flashes.push({ m: fl, t: 0 })
      }
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]
      f.t += dt / 0.35
      f.m.scaling.setAll((0.3 + 0.7 * f.t) * k * 0.6)
      if (f.t >= 1) { look?.unglow(f.m); f.m.dispose(); flashes.splice(i, 1) }
    }
  })

  /** Shows the front as the view has it (view.front). */
  function update(front) {
    const st = Object.fromEntries(front.segments.map(g => [g.segment, g]))
    for (const seg of SEGMENTS) {
      const g = st[seg]; if (!g) continue
      const pushed1 = me === 1 ? g.pushed : g.pushing, pushed2 = me === 1 ? g.pushing : g.pushed
      lean[seg] = Math.round((pushed2 - pushed1) * TRENCH.lean) // pushed back is toward that side's own rear
      overrun[me][seg] = g.state === 'collapsed'; overrun[them][seg] = g.theirState === 'collapsed'
    }
    const key = JSON.stringify([lean, overrun])
    if (key !== drawn) { drawn = key; lay() }
    drawEmplacements(front.emplacements)
    drawLabels(front.segments)
    pairs = []
    for (const e of front.emplacements) {
      if (e.hp <= 0) continue
      let best = null, bd = FRONT.range
      for (const o of front.emplacements) if (o.side !== e.side && o.hp > 0) { const d = Math.hypot(o.x - e.x, o.z - e.z); if (d <= bd) { bd = d; best = o } }
      if (best) pairs.push({ from: new Vector3(e.x - half, groundY(e.x - half, e.z - half) + 14, e.z - half), to: new Vector3(best.x - half, groundY(best.x - half, best.z - half) + 8, best.z - half) })
    }
  }
  function setNations(n) { nations = n; for (const f of forts.values()) f.setNation(n[f.side]) }
  lay()
  return { update, labels, setNations, offsetAt, get instances() { return work.count + spurs.count }, get drawCalls() { return work.drawCalls + spurs.drawCalls } }
}
