// Smoke and fire, particle systems only (no physics): a record of where the
// fighting has been.
//   - a fresh crater smokes in a column that thins out over SMOKE.rounds rounds
//   - a destroyed fuel depot burns: flames, a black column, the odd flare-up
//   - the wind leans every column
// Phones keep at most SMOKE.cap.phone columns (fires first, then the newest
// craters), and every column far from the camera sends up fewer puffs.
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import { Color4 } from '@babylonjs/core/Maths/math.color.js'
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem.js'
import '@babylonjs/core/Particles/particleSystemComponent.js'
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js'

export const SMOKE = {
  rounds: 3, // a crater smokes for this many rounds, thinner each
  cap: { phone: 6, desk: 14 }, // columns at once
  near: 2500, // m: within this, a column at full rate; beyond, fewer puffs
}

export function makeSmoke({ scene, camera, at }) {
  const phone = matchMedia('(pointer: coarse)').matches
  const cap = phone ? SMOKE.cap.phone : SMOKE.cap.desk
  // one soft round puff, white, tinted by each system
  const puff = new DynamicTexture('puff', 64, scene, false)
  const g = puff.getContext(), grad = g.createRadialGradient(32, 32, 2, 32, 32, 31)
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.45, 'rgba(255,255,255,0.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64); puff.update(); puff.hasAlpha = true

  let drift = new Vector3(0, 0, 0)
  function system(name, pos, o) {
    const ps = new ParticleSystem(name, o.capacity, scene)
    ps.particleTexture = puff
    ps.emitter = pos.clone()
    ps.minEmitBox = new Vector3(-o.spread, 0, -o.spread); ps.maxEmitBox = new Vector3(o.spread, 0, o.spread)
    ps.direction1 = new Vector3(-0.15, 1, -0.15); ps.direction2 = new Vector3(0.15, 1, 0.15)
    ps.minEmitPower = o.power[0]; ps.maxEmitPower = o.power[1]
    ps.minLifeTime = o.life[0]; ps.maxLifeTime = o.life[1]
    ps.addSizeGradient(0, o.size[0], o.size[1]); ps.addSizeGradient(1, o.size[0] * o.grow, o.size[1] * o.grow) // sizes in metres: a gradient replaces min and max size
    for (const [t, c] of o.colours) ps.addColorGradient(t, c)
    ps.blendMode = o.add ? ParticleSystem.BLENDMODE_ADD : ParticleSystem.BLENDMODE_STANDARD
    ps.updateSpeed = 1 / 60 // so lifetimes are seconds and powers metres a second
    ps.gravity = o.lift ? drift.add(new Vector3(0, o.lift, 0)) : drift.clone()
    ps.minAngularSpeed = -0.4; ps.maxAngularSpeed = 0.4
    ps.isLocal = false
    ps.emitRate = o.rate; ps.base = o.rate
    ps.start()
    return ps
  }
  const dust = (r, a) => new Color4(r, r * 0.92, r * 0.84, a)
  const CRATER = { capacity: 90, spread: 18, power: [22, 38], life: [5, 8], size: [55, 95], grow: 3.2, rate: 12,
    colours: [[0, dust(0.42, 0)], [0.08, dust(0.42, 0.5)], [0.6, dust(0.55, 0.28)], [1, dust(0.6, 0)]] }
  const BLACK = { capacity: 150, spread: 14, power: [30, 48], life: [7, 10], size: [60, 110], grow: 3.6, rate: 16,
    colours: [[0, new Color4(0.08, 0.07, 0.06, 0)], [0.06, new Color4(0.08, 0.07, 0.06, 0.8)], [0.7, new Color4(0.2, 0.18, 0.16, 0.38)], [1, new Color4(0.3, 0.28, 0.26, 0)]] }
  const FIRE = { capacity: 70, spread: 16, power: [14, 30], life: [0.5, 1.1], size: [26, 58], grow: 0.5, rate: 40, add: true, lift: 6,
    colours: [[0, new Color4(1, 0.85, 0.4, 0.9)], [0.4, new Color4(1, 0.45, 0.1, 0.75)], [1, new Color4(0.6, 0.1, 0, 0)]] }

  const columns = [] // { key, fire, round, at, systems, on }
  let round = 1
  function add(key, x, z, fire) {
    if (columns.some(c => c.key === key)) return
    columns.push({ key, fire, round, pos: at(x, z, 4), systems: [], on: false })
    arrange()
  }
  const start = c => {
    c.systems = c.fire ? [system('black', c.pos, BLACK), system('fire', c.pos, FIRE)] : [system('crater', c.pos, CRATER)]
    c.on = true
  }
  const stop = c => { c.systems.forEach(s => s.dispose(false)); c.systems = []; c.on = false }
  // which columns smoke: fires first, then the newest craters, up to the cap; a crater thins with its age
  function arrange() {
    for (let i = columns.length - 1; i >= 0; i--) {
      const c = columns[i]
      if (!c.fire && round - c.round >= SMOKE.rounds) { stop(c); columns.splice(i, 1) }
    }
    const ranked = [...columns].sort((a, b) => (b.fire - a.fire) || (b.round - a.round))
    ranked.forEach((c, i) => {
      if (i < cap && !c.on) start(c)
      if (i >= cap && c.on) stop(c)
      if (!c.fire) c.thin = 1 - (round - c.round) / SMOKE.rounds * 0.75
    })
  }
  // fewer puffs far away, and the fires' flare-ups
  let flare = 0
  scene.onBeforeRenderObservable.add(() => {
    const now = performance.now()
    for (const c of columns) {
      if (!c.on) continue
      const d = Vector3.Distance(camera.position, c.pos), far = Math.max(0.3, Math.min(1, SMOKE.near / d))
      for (const s of c.systems) s.emitRate = s.base * far * (c.fire ? 1 : c.thin)
      if (c.fire && now > flare) { c.systems[1].emitRate *= 5; if (Math.random() < 0.02) flare = now + 3000 + Math.random() * 4000 }
    }
  })

  return {
    /** a shell's crater, in centred metres */
    crater: (x, z) => add(`c${columns.length}:${Math.round(x)}:${Math.round(z)}:${round}`, x, z, false),
    /** a destroyed fuel depot, burning from now on */
    burn: (key, x, z) => add(key, x, z, true),
    /** a new round, and its wind ({ speed, dir }: blowing toward, degrees from north): older craters thin out, the columns lean */
    round(n, wind) {
      round = n
      const a = wind.dir * Math.PI / 180
      drift = new Vector3(Math.sin(a), 0, Math.cos(a)).scale(wind.speed * 0.9)
      for (const c of columns) for (const s of c.systems) s.gravity = s.name === 'fire' ? drift.add(new Vector3(0, 6, 0)) : drift.clone()
      arrange()
    },
    count: () => columns.filter(c => c.on).length,
  }
}
