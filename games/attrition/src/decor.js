// Draws the decoration plan (src/decorplan.js) as thin instances: every
// house, palm, pumpjack, tent, scrub and stone of the map in a handful of
// draw calls. Props are built in real metres and drawn PROP_SCALE times that
// (src/models.js). Flat things (roads, tracks, irrigation circles, pebbles)
// cast no shadows. set(footprints) lays it again without whatever would
// cover a building (own pieces, and the enemy's once seen).
import { decorPlan, clearOf } from './decorplan.js'
import { heightAt } from './terrain.js'
import { hex, mul, mix } from './tiles.js'
import { PROP_SCALE } from './models.js'

const C = {
  asphalt: hex('#4d4844'), dash: hex('#d9cfba'), track: hex('#b48a5c'), field: hex('#87a043'), fieldRim: hex('#7a933c'), pipe: hex('#d8d8d0'), pivotLeg: hex('#9a9a92'),
  houseQ: [hex('#f1ebe0'), hex('#e5d5b7')], houseD: [hex('#c4996b'), hex('#b48a60')], palmTrunk: hex('#7a5a3c'), palmLeaf: hex('#4f7a32'),
  scrubQ: hex('#7f8a45'), scrubD: hex('#8c8748'), boulder: hex('#8d6b55'), pebble: hex('#b39270'), tent: hex('#d9c6a0'),
  pumpBase: hex('#6c6a66'), pumpLeg: hex('#3f3d3a'), pumpBeam: hex('#d8a23a'), tank: hex('#eeeeea'), tankBand: hex('#1f9b93'), post: hex('#5b5954'),
}

export function makeDecor({ scene, kit, terrain, nations, density = 1 }) {
  const half = terrain.size / 2, S = PROP_SCALE
  const solid = kit.batch('decor'), flat = kit.batch('ground-marks', { shadows: false })
  let plan = decorPlan(terrain, nations, density), footprints = [], shown = []
  const y = (x, z) => heightAt(terrain, x + half, z + half)
  const shade = (c, it) => mul(c, 0.9 + it.v * 0.2)

  function draw(it) {
    if (it.a) { // a strip of road, track or the road's centre dashes
      const ax = it.a[0] - half, az = it.a[1] - half, bx = it.b[0] - half, bz = it.b[1] - half
      const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az)
      const col = shade(it.kind === 'road' ? C.asphalt : it.kind === 'dash' ? C.dash : C.track, it)
      if (it.kind === 'dash') { const mx = (ax + bx) / 2, mz = (az + bz) / 2; flat.put('box', mx, y(mx, mz) + 0.9, mz, it.w, 0.6, L * 0.45, ry, col); return }
      const n = Math.max(1, Math.ceil(L / 14)) // short pieces, each on its own terrace (no strip floating over a step)
      for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, mx = ax + (bx - ax) * u, mz = az + (bz - az) * u; flat.put('box', mx, y(mx, mz) + 0.5, mz, it.w, 0.6, L / n + 1.5, ry, col) }
      return
    }
    const x = it.x - half, z = it.z - half, h = y(x, z), o = { x, y: h, z, yaw: it.yaw || 0, s: (it.s || 1) * S }
    switch (it.kind) {
      case 'house': {
        const pal = it.q ? C.houseQ : C.houseD, c = pal[it.v < 0.5 ? 0 : 1], w = 8 + it.v * 5, d = 7 + (1 - it.v) * 4, hh = 3.5 + it.v * 3
        solid.part('box', o, 0, 0, 0, w, hh, d, shade(c, it)); solid.part('box', o, 0, hh, 0, w + 0.6, 0.6, d + 0.6, mul(c, 0.86))
        if (it.q && it.v > 0.6) solid.part('box', o, 0.5, hh, 0, w * 0.4, hh * 0.6, d * 0.45, shade(c, it))
        break
      }
      case 'palm': {
        const hh = 9 + it.v * 4
        solid.part('cyl', o, 0, 0, 0, 0.7, hh, 0.7, C.palmTrunk, 0, (it.v - 0.5) * 0.25)
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + it.v; solid.part('box', o, Math.cos(a) * 1.6, hh - 0.4, Math.sin(a) * 1.6, 4.6, 0.3, 1.2, mul(C.palmLeaf, 0.85 + ((k * 3) % 4) * 0.08), 0, -0.45, -a) }
        break
      }
      case 'tent': solid.part('tent', o, 0, 0, 0, 6, 3.6, 5, shade(C.tent, it)); break
      case 'scrub': solid.part('ico', { ...o, y: h + 0.6 * o.s }, 0, 0, 0, 2.2, 1.5, 2.2, shade(it.q ? C.scrubQ : C.scrubD, it)); break
      case 'stone': solid.part('ico', { ...o, y: h + 0.3 * o.s }, 0, 0, 0, 3.4, 2, 2.8, shade(C.boulder, it)); break
      case 'boulder': solid.part('ico', { ...o, y: h + 0.6 * o.s }, 0, 0, 0, 7, 4.2, 5.6, shade(C.boulder, it)); break
      case 'pebble': flat.part('ico', o, 0, 0, 0, 1.2, 0.5, 1.1, shade(C.pebble, it)); break
      case 'pump':
        solid.part('box', o, 0, 0, 0, 10, 0.9, 2.8, C.pumpBase)
        solid.part('box', o, -0.6, 0.9, 0.8, 0.7, 4.6, 0.7, C.pumpLeg, 0, 0.15); solid.part('box', o, -0.6, 0.9, -0.8, 0.7, 4.6, 0.7, C.pumpLeg, 0, 0.15)
        solid.part('box', o, 0, 5.2, 0, 10, 1, 1.1, C.pumpBeam, 0, -0.18 + it.v * 0.36)
        solid.part('box', o, 4.8, 3.4, 0, 1.4, 2.8, 1.7, C.pumpLeg); solid.part('box', o, -4.2, 0.9, 0, 2.2, 1.7, 1.7, C.pumpBase)
        break
      case 'tank': solid.part('cyl', o, 0, 0, 0, 13, 9, 13, C.tank); solid.part('cyl', o, 0, 5.6, 0, 13.1, 1.4, 13.1, C.tankBand); break
      case 'post': solid.part('box', o, 0, 0, 0, 0.4, 2, 0.4, C.post); break
      case 'pivot': { // the field, its rings, and the pivot's arm on its legs: true size, not a prop's
        const r = it.r
        flat.put('disc', x, h + 0.4, z, r * 2, 0.4, r * 2, 0, shade(C.field, it))
        for (let k = 1; k < 4; k++) flat.put('rim', x, h + 0.7, z, r * 2 * k / 4, 0.6, r * 2 * k / 4, 0, mix(C.fieldRim, C.field, 0.2))
        const a = it.yaw
        solid.put('box', x + Math.sin(a) * r / 2, h + 9, z + Math.cos(a) * r / 2, 4, 3, r, a, C.pipe)
        for (let k = 0; k <= 4; k++) solid.put('box', x + Math.sin(a) * r * k / 4, h, z + Math.cos(a) * r * k / 4, 2.5, 9, 2.5, a, C.pivotLeg)
        break
      }
    }
  }
  function lay() {
    solid.clear(); flat.clear()
    shown = clearOf(plan, footprints)
    for (const it of shown) draw(it)
    solid.build(); flat.build()
  }
  lay()
  return {
    /** The buildings decoration must keep off ([{ x, z, w, d }] in map metres). */
    set(fp) { const key = JSON.stringify(fp); if (key === JSON.stringify(footprints)) return; footprints = fp; lay() },
    /** Another holder's style (a nation picked after the map was made), or another density. */
    remake(n = nations, d = density) { nations = n; density = d; plan = decorPlan(terrain, nations, density); lay() },
    get items() { return shown.length },
    get instances() { return solid.count + flat.count },
    get drawCalls() { return solid.drawCalls + flat.drawCalls },
  }
}
