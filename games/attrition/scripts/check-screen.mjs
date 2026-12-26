// Runs with `npm run check`, beside check.mjs: what the screen works out
// apart from Babylon. The map camera's views and gestures, how far things
// reach, and (over a whole match, both seats) that the map and the cameras
// get nothing a side's view doesn't hold.
import assert from 'node:assert/strict'
import { makeTerrain, seedFrom } from '../src/terrain.js'
import { makeMatch, viewFor, resolveRound } from '../src/controller.js'
import { CARDS } from '../src/cards.js'
import { sectorsFor, seededLayout } from '../src/layout.js'
import { aiOrder, aiMemory } from '../src/ai.js'
import { startView, readout, viewFrom, readTwo, azimuthOf, alphaOf, FOV, START } from '../src/view.js'
import { reachesOf, reachOf } from '../src/reaches.js'
import { heldBy, pressedBy } from '../src/keys.js'
import { sightOf, enemyLoop, nearestOn, stretchOf, headingOn } from '../src/sight.js'

// ---------- the map camera's arithmetic (src/view.js) ----------
{
  for (const az of [0, 45, 90, 225, 270, 359]) assert.ok(Math.abs(azimuthOf(alphaOf(az)) - az) < 1e-9, `azimuth ${az} there and back`)
  // the readout rebuilds the view, to its own precision
  for (const v of [{ az: 225, tilt: 38, radius: 9100, x: -2100, z: 400 }, { az: 0, tilt: 7, radius: 340, x: 1234, z: -5003 }, { az: 359.8, tilt: 77, radius: 13312, x: 0, z: -4 }]) {
    const t = readout(v), r = viewFrom(t), near = v.radius < 1000
    assert.ok(Math.abs(((r.az - v.az + 540) % 360) - 180) <= 0.5 && Math.abs(r.tilt - v.tilt) <= 0.5, `${t}: the angles come back`)
    assert.ok(Math.abs(r.radius - v.radius) <= (near ? 0.5 : 50) && Math.abs(r.x - v.x) <= (near ? 0.5 : 5) && Math.abs(r.z - v.z) <= (near ? 0.5 : 5), `${t}: the distance and the place come back`)
  }
  assert.equal(readout({ az: 225, tilt: 38, radius: 9100, x: -2100, z: 400 }), 'AZ 225° · TILT 38° · R 9.1 KM · ⌖ −2.10, 0.40')
  assert.deepEqual(viewFrom('225,38,9.1,-2.1,0.4'), { az: 225, tilt: 38, radius: 9100, x: -2100, z: 400 }, 'the five numbers alone will do')
  assert.equal(viewFrom('nonsense'), null)
  // the starting view has the whole board in frame on any landscape screen, each side's the other's mirror
  for (const [w, h] of [[844, 390], [667, 375], [1280, 720], [1920, 1080], [1024, 768]]) {
    const size = 10240, a = startView({ size, side: 1, w, h }), b = startView({ size, side: 2, w, h })
    assert.deepEqual({ ...b, x: -b.x, az: 90 }, a, 'side 2 starts on side 1\'s view, mirrored')
    assert.ok(a.az === 90 && b.az === 270 && a.radius < size * 1.3, 'each looks from its own rear, within the zoom limits')
    const S = Math.sin(a.tilt * Math.PI / 180), C = Math.cos(a.tilt * Math.PI / 180), T = Math.tan(FOV / 2)
    for (const x of [-size / 2, size / 2]) {
      const d = a.radius + (x - a.x) * S, up = (x - a.x) * C / (d * T), across = size / 2 / (d * T * w / h)
      const py = (1 - up) / 2 * h, px = (1 - across) / 2 * w
      assert.ok(py >= START.margin.top - 1 && py <= h - START.margin.bottom + 1 && px >= START.margin.side - 1, `the board's edges are in frame at ${w}x${h} (${px.toFixed(0)}, ${py.toFixed(0)})`)
    }
  }
}
// two fingers: each reported on its own, one step at a time, as a browser does
{
  const play = (da, db, { steps = 30, gap = [160, 20], first = 'a' } = {}) => {
    const a0 = { x: 300, y: 200 }, b0 = { x: 300 + gap[0], y: 200 + gap[1] }, a = { ...a0 }, b = { ...b0 }
    let last = null
    for (let i = 1; i <= steps; i++) for (const f of first === 'a' ? ['a', 'b'] : ['b', 'a']) {
      const [p, p0, d] = f === 'a' ? [a, a0, da] : [b, b0, db]
      if (!d[0] && !d[1]) continue // a still finger reports nothing
      p.x = p0.x + d[0] * i / steps; p.y = p0.y + d[1] * i / steps
      const r = readTwo(a0, b0, a, b, last === f)
      last = f
      if (r) return r
    }
    return null
  }
  for (const first of ['a', 'b']) for (const steps of [3, 6, 30]) {
    const o = { first, steps }
    for (const dy of [90, -90]) {
      assert.equal(play([0, dy], [0, dy], o), 'tilt', 'both up or both down tilts')
      assert.equal(play([25, dy], [-20, dy * 0.8], o), 'tilt', 'also when they drift apart a little')
      assert.equal(play([40, dy], [40, dy * 0.6], o), 'tilt', 'or lean the way a thumb and a finger do')
      assert.equal(play([0, dy], [0, dy], { ...o, gap: [20, 160] }), 'tilt', 'or one stands above the other')
    }
    assert.equal(play([-60, 0], [60, 0], o), 'pinch', 'spreading sideways zooms')
    assert.equal(play([-20, -60], [20, 60], o), 'pinch', 'spreading up and down zooms')
    assert.equal(play([0, -60], [0, 60], o), 'pinch', 'one up, one down twists')
    assert.equal(play([0, 0], [0, 80], o), 'pinch', 'one finger held still, the other moving: a pinch or a twist')
    assert.equal(play([80, 10], [80, 12], o), 'pinch', 'both sideways pans')
  }
  assert.equal(play([2, 3], [1, 4]), null, 'resting fingers mean nothing yet')
}
// ---------- the reaches (src/reaches.js): radii from the unit cards, centres from the view ----------
{
  const size = 10240, seed = seedFrom('s3'), t = makeTerrain(seed, size, 8), sec = sectorsFor(size)
  const m = makeMatch({ seed, size, sides: sec.map(x => ({ id: x.side, sector: x, layout: seededLayout(seed, t, x), xp: 30 })) })
  const mem = { 1: aiMemory('normal'), 2: aiMemory('hard') }
  const R = { battery: CARDS.battery.muzzle ** 2 / 9.81, drone: CARDS.drone.sensor, depot: CARDS.depot.supply, barracks: CARDS.barracks.antiDrone.radius, emplacement: CARDS.emplacement.range }
  for (const [kind, r] of Object.entries(R)) assert.ok(Math.abs(reachOf(kind).r - r) < 1e-6, `the ${kind}'s reach is its card's`)
  assert.equal(reachOf('barracks').inner, CARDS.barracks.antiDrone.kill, 'and so is the circle no drone survives')
  assert.equal(reachOf('base'), null)
  let enemy = 0, hidden = 0, found = 0, ghosts = 0, loops = 0
  while (!m.outcome && m.round <= 60) {
    resolveRound(m, t, { 1: aiOrder(viewFor(m, 1), mem[1]), 2: aiOrder(viewFor(m, 2), mem[2]) })
    for (const id of [1, 2]) {
      const v = viewFor(m, id), plain = reachesOf(v).map(r => r.key).sort(), all = reachesOf(v, { all: true })
      const expect = [v.me.battery.alive && `${id}:battery`, v.me.drone.flying && `${id}:drone`, ...v.enemy.drones.map(() => `${3 - id}:drone`)].filter(Boolean).sort()
      assert.deepEqual(plain, expect, 'always: the gun and the drones in sight, nothing else')
      for (const r of all) {
        assert.ok(Math.abs(r.r - R[r.kind]) < 1e-6)
        if (r.side === id) continue
        enemy++ // the enemy's: only at places the view gives
        const known = r.kind === 'battery' ? [v.enemy.battery] : r.kind === 'drone' ? v.enemy.drones : v.detected.filter(d => d.key === r.key && d.alive && d.kind === 'barracks')
        assert.ok(known.some(k => k.x === r.x && k.z === r.z), `an enemy reach (${r.key}) stands where side ${id} knows it to`)
      }
      // what the map and both cameras may draw (src/sight.js): of the enemy, only what the view holds
      const mine = m.sides[id - 1], foe = m.sides[2 - id], sight = sightOf(v), theirs = sight.filter(x => x.side !== id && x.kind !== 'emplacement')
      for (const x of foe.structures) {
        const drawn = theirs.filter(q => q.key === `${foe.id}:${x.id}`)
        if (x.kind === 'battery') { // where it was last seen, never where it is
          assert.deepEqual(drawn.map(q => [q.x, q.z]), mine.ghost ? [[mine.ghost.x, mine.ghost.z]] : [])
          if (drawn[0]?.state === 'ghost') ghosts++
        } else if (mine.detected.some(d => d.id === x.id)) { found++; assert.equal(drawn.length, 1, `side ${id} sees the ${x.id} it found`) }
        else { hidden++; assert.equal(drawn.length, 0, `no camera of side ${id} shows the ${x.id} it hasn't found`); assert.ok(!sight.some(q => q.x === x.x && q.z === x.z), 'nor anything standing where it is') }
      }
      const up = foe.drone.state === 'out' || foe.drone.state === 'back', over = up && foe.drone.x >= mine.sector.x0 && foe.drone.x <= mine.sector.x1
      assert.equal(theirs.filter(q => q.kind === 'drone').length, over ? 1 : 0, 'their drone only over our ground')
      assert.equal(theirs.length, theirs.filter(q => q.kind === 'drone').length + (mine.ghost ? 1 : 0) + mine.detected.length, 'and nothing else of theirs')
      for (const e of v.enemy.drones) {
        const l = enemyLoop(v, e)
        if (l) { loops++; assert.ok(nearestOn(l, e).d <= 60, 'their loop is drawn only under a drone flying it') }
      }
      for (const d of v.me.depots) assert.equal(reachesOf(v, { focus: `${id}:${d.id}` }).some(r => r.kind === 'depot'), d.alive, 'a standing depot shows its supply on focus')
    }
  }
  assert.ok(enemy > 0, 'some of the enemy\'s reaches were known')
  assert.ok(hidden > 0 && found > 0 && ghosts > 0 && loops > 0, `the match tried it all: ${hidden} hidden, ${found} found, ${ghosts} ghosts, ${loops} loops`)
}
{ // a loop: where a drone is on it, the stretch around it, and the way it faces
  const loop = [{ x: 0, z: 1000 }, { x: 1000, z: 1000 }, { x: 1000, z: 0 }, { x: 0, z: 0 }]
  assert.equal(headingOn(loop, { x: 500, z: 1010 }), Math.PI / 2, 'east along its north side')
  const s = stretchOf(loop, { x: 900, z: 1000 }, 300, 7)
  assert.deepEqual([s[0], s[3], s[6]].map(p => [Math.round(p.x), Math.round(p.z)]), [[600, 1000], [900, 1000], [1000, 800]], 'round the corner')
  assert.equal(stretchOf(loop, { x: 500, z: 500 }, 300, 7), null, 'none off the loop')
}
{ // the keyboard: held keys by place, + and - by what they type, and each other key to one button
  assert.deepEqual(['KeyW', 'ArrowUp', 'KeyA', 'KeyE', 'PageUp'].map(code => heldBy({ code, key: '' })), [['y', 1], ['y', 1], ['x', -1], ['turn', 1], ['tilt', 1]])
  assert.deepEqual(['+', '=', '-'].map(key => heldBy({ code: 'x', key })), [['zoom', 1], ['zoom', 1], ['zoom', -1]])
  assert.equal(heldBy({ code: 'KeyF', key: 'f' }), null, 'F stays full screen')
  assert.deepEqual([' ', 'Enter', 'Escape', '6', 'x'].map(key => pressedBy({ key })), ['#pauseBtn', '#skipBtn', '#mapBtn, #unit.picked #unitClose', null, null])
  assert.equal(pressedBy({ key: 'Enter' }, true), '#startBtn')
}
console.log('attrition: the screen ok, views, gestures, reaches and what the cameras may draw')
