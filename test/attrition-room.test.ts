import { describe, expect, it } from 'vitest'
// the game's rules are its own JavaScript (rooms/tsconfig.json allows it)
import { aiMemory, aiOrder } from '../games/attrition/src/ai.js'
import { sectorsFor, seededLayout } from '../games/attrition/src/rules.js'
import { apply, checkOrder, type Game, newGame, presence, record, RULES_VERSION, type Seat, terrainOf, tick, view, wakeAt } from '../rooms/src/attrition-game'

// Attrition between two people, played headless through the room's rules (rooms/src/attrition-game.ts),
// as the Durable Object runs them: two fake seats, a fake clock.
const S = 1000
type View = NonNullable<ReturnType<typeof view>>

class Table {
  game: Game
  now = 1_000_000
  constructor(id = 'testmatch1', seed = 4242) {
    this.game = newGame(id, seed)
  }

  send(seat: Seat, message: Record<string, unknown>) {
    this.game = apply(this.game, seat, message, this.now)
    return this
  }

  here(a: boolean, b: boolean) {
    this.game = presence(this.game, [a, b], this.now)
    return this
  }

  /** time passes, and the alarm rings whenever it is due on the way */
  wait(ms: number) {
    const end = this.now + ms
    for (let i = 0; i < 50; i++) {
      const at = wakeAt(this.game)
      if (at === null || at > end) break
      this.now = Math.max(this.now, at)
      this.game = tick(this.game, this.now)
    }
    this.now = end
    this.game = tick(this.game, this.now)
    return this
  }

  view(seat: Seat | null) {
    return view(this.game, seat, this.now) as View
  }
}

function started(t = new Table()) {
  t.here(true, false).send(0, { type: 'create', nation: 'dunes', settings: { orders: 20, grace: 40 } })
  expect(t.game.phase).toBe('waiting')
  t.here(true, true)
  expect(t.game.phase).toBe('setup')
  const { t: terrain } = terrainOf(t.game)
  const sectors = sectorsFor(t.game.settings.size)
  t.send(0, { type: 'layout', layout: seededLayout(t.game.seed + 1, terrain, sectors[0]) })
  t.send(1, { type: 'layout', layout: { battery: { x: 10, z: 10 } } }) // not a whole layout: ignored
  t.send(0, { type: 'ready' }).send(1, { type: 'ready' })
  return t
}

/** A whole round: each side's AI orders, both ready, both played back, the report's clock. */
function round(t: Table, mem: Record<Seat, unknown>) {
  for (const s of [0, 1] as Seat[]) t.send(s, { type: 'order', order: aiOrder(t.view(s).view, mem[s]) })
  t.send(0, { type: 'ready' }).send(1, { type: 'ready' })
  if (t.game.phase === 'over') return
  expect(t.game.phase).toBe('resolve')
  t.send(0, { type: 'played' }).send(1, { type: 'played' })
  expect(t.game.phase).toBe('report')
  t.wait(t.game.settings.report * S + 10)
}

/**
 * Nothing of the other side's that seat `viewer` hasn't uncovered appears in what the room sends it:
 * no building its drones haven't found, no enemy battery but where a drone saw it, and nothing of
 * the enemy's shell or drone but over its own sector.
 */
function keepsSecrets(t: Table, viewer: Seat) {
  const v = t.view(viewer), sent = JSON.stringify(v)
  const me = t.game.match.sides[viewer], theirs = t.game.match.sides[1 - viewer]
  const known = new Set(me.detected.map((d: { id: string }) => d.id))
  for (const q of theirs.structures) {
    if (known.has(q.id) || !q.alive) continue // found, or destroyed (and so named where it stood)
    if (q.kind === 'battery' && me.ghost && me.ghost.x === q.x && me.ghost.z === q.z) continue // where a drone of ours saw it
    expect(sent.includes(`"x":${q.x},"z":${q.z}`), `${q.id} at ${q.x},${q.z} is hidden from seat ${viewer}`).toBe(false)
    const whole = (n: number) => new RegExp(`(?<![\\d.])${n}(?![\\d.])`).test(sent) // the number itself, not digits inside another
    expect(whole(q.x) && whole(q.z), `${q.id}'s coordinates`).toBe(false)
  }
  const sector = sectorsFor(t.game.settings.size)[viewer]
  const over = (p: number[]) => p[0]! >= sector.x0 && p[0]! <= sector.x1
  for (const p of v.last?.theirs?.track ?? []) expect(over(p), 'their shell, only over our ground').toBe(true)
  for (const p of v.last?.enemyDrone?.track ?? []) expect(over(p), 'their drone, only over our ground').toBe(true)
  for (const d of v.view?.enemy.drones ?? []) expect(d.x >= sector.x0 && d.x <= sector.x1).toBe(true)
}

describe('a match between two people, in the room', { timeout: 90_000 }, () => { // each match makes its 10 km terrain
  it('sets up hidden and at once, the creator picking the nation; a bad layout gets the seed\'s', () => {
    const t = started()
    expect(t.game.phase).toBe('orders')
    expect(t.game.nations).toEqual(['dunes', 'qasr'])
    expect(t.view(1).nation).toBe('qasr')
    expect(t.game.settings.orders).toBe(20)
    expect(t.game.layouts[1]).toBe(null) // ignored: seat 1 plays the seed's layout
    expect(t.view(0).rules).toBe(RULES_VERSION)
    expect(t.view(null)).toBe(null) // a watcher sees nothing
    keepsSecrets(t, 0)
    keepsSecrets(t, 1)
  })

  it('checks orders: shape and ranges, points on the map, only keys the side may know', () => {
    const t = started()
    const known = t.view(0).view!.targets[0].key
    const o = checkOrder(t.game, 0, { fire: 'bogus', manual: { x: -50, z: 99999 }, priorities: ['2:battery', known], mode: 'shoot', drone: 'everywhere', override: { az: 400, el: 99, charge: 'x' } })!
    expect(o.fire).toBe('primary')
    expect(o.drone).toBe(null)
    expect(checkOrder(t.game, 0, { drone: 'follow' })).toMatchObject({ drone: 'follow' })
    expect(checkOrder(t.game, 0, { drone: 'north', mode: 'move', move: { x: 500, z: 500 } })).toMatchObject({ drone: 'north', mode: 'move', move: { x: 500, z: 500 } })
    expect(o.manual).toEqual({ x: 0, z: t.game.settings.size })
    expect(o.priorities).toEqual([known]) // their battery isn't known to side 1
    expect(o.override).toEqual({ az: 40, el: 85, charge: null })
  })

  it('plays a whole match: clocks, a pause both agree to, a reconnect, and no secrets sent', () => {
    const t = started()
    const mem = { 0: aiMemory('hard'), 1: aiMemory('normal') } as Record<Seat, unknown>
    round(t, mem)
    expect(t.game.match.round).toBe(2)
    keepsSecrets(t, 0)
    keepsSecrets(t, 1)

    // a pause: asked by one, starts only when the other agrees; at least pauseMin; then either resumes
    t.send(0, { type: 'pause' })
    expect(t.game.pause.state).toBe('asked')
    expect(t.view(1).pause).toMatchObject({ state: 'asked', mine: false })
    t.send(0, { type: 'pause-answer', accept: true }) // not yours to accept
    expect(t.game.pause.state).toBe('asked')
    t.send(1, { type: 'pause-answer', accept: true })
    expect([t.game.pause.state, t.game.until]).toEqual(['on', 0])
    const left = t.game.pause.left
    t.wait(10 * 60 * S) // the clock is frozen: still the same round's orders
    expect([t.game.phase, t.game.match.round]).toEqual(['orders', 2])
    t.send(1, { type: 'ready' })
    expect(t.game.ready).toEqual([false, false]) // nothing moves while paused
    t.send(1, { type: 'resume' })
    expect(t.game.pause.state).toBe('none')
    expect(t.game.resumed).toEqual({ by: 1, at: t.now })
    expect(t.view(0).resumed).toMatchObject({ byMe: false })
    expect(t.game.until).toBe(t.now + left)
    // and one asked and declined
    t.send(1, { type: 'pause' }).send(0, { type: 'pause-answer', accept: false })
    expect(t.game.pause.state).toBe('none')

    // a phone locked for a while: back within the grace period, the match goes on
    t.here(true, false)
    expect(t.view(0).away.theirs).toBe(t.now + 40 * S)
    t.wait(30 * S)
    expect(t.game.phase).not.toBe('over')
    t.here(true, true)
    expect(t.game.away).toEqual([0, 0])

    // a round nobody readies: the clock ends the orders, and a side that sent none repeats its last
    for (let i = 0; i < 60 && t.game.phase !== 'orders'; i++) t.wait(S) // the 30 s away ran the clocks on
    const before = t.game.match.round
    t.wait(t.game.until - t.now + 10)
    expect(t.game.match.round).toBe(before + 1)
    t.wait(t.game.settings.playback * S + t.game.settings.report * S + 20) // playback cap, then the report's clock
    expect(t.game.phase).toBe('orders')

    for (let i = 0; i < 150 && (t.game.phase as string) !== 'over'; i++) {
      round(t, mem)
      if (t.game.phase !== 'over') {
        keepsSecrets(t, 0)
        keepsSecrets(t, 1)
      }
    }
    expect(t.game.phase).toBe('over')
    const [a, b] = [t.view(0).outcome, t.view(1).outcome]
    expect([a!.result, b!.result].sort()).toEqual(a!.result === 'draw' ? ['draw', 'draw'] : ['lost', 'won'])
    const { file, row } = record(t.game)
    expect(file.eventLog.length).toBeGreaterThan(5)
    expect(file.inputLog.orders.length).toBeGreaterThan(5)
    expect(row).toMatchObject({ id: 'testmatch1', nations: 'dunes v qasr', rules_version: RULES_VERSION })
    expect(wakeAt(t.game)).toBe(null) // nothing left to wake for
  })

  it('a seat gone past the grace period forfeits: the match ends, "left"', () => {
    const t = started(new Table('testmatch2', 777))
    round(t, { 0: aiMemory('normal'), 1: aiMemory('normal') })
    t.here(false, true)
    t.wait(39 * S)
    expect(t.game.phase).not.toBe('over')
    t.wait(2 * S)
    expect(t.game.phase).toBe('over')
    expect(t.view(0).outcome).toMatchObject({ result: 'lost', reason: 'you left the match' })
    expect(t.view(1).outcome).toMatchObject({ result: 'won', reason: 'the enemy left the match' })
    expect(record(t.game).row.reason).toBe('left')
  })

  it('a surrender ends it at once; so does a change of rules under a running match', () => {
    const t = started(new Table('testmatch3', 31))
    t.send(1, { type: 'surrender' })
    expect(t.view(1).outcome).toMatchObject({ result: 'lost', reason: 'you surrendered' })

    const u = started(new Table('testmatch4', 32))
    u.game = { ...u.game, rules: RULES_VERSION - 1 }
    u.wait(10)
    expect([u.game.phase, u.game.note]).toEqual(['over', 'the game was updated during the match'])
  })
})
