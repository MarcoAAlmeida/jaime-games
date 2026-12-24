// Attrition between two people: the match as the room runs it (AttritionRoom,
// ./attrition.ts, wires it to a Durable Object). No Durable Object in here:
// every function takes the game and the time and returns the next game, so a
// whole match plays headless in a test (test/attrition-room.test.ts).
//
// The rules are the page's own (games/attrition/src/rules.js), bundled where
// they are. Seat 0 plays side 1 (the west sector), seat 1 side 2 (the east).
//
//   waiting → setup → orders → resolve → report → orders … → over
//   waiting: until the creator has set the match up and both seats are taken
//   setup:   both sides lay out their sectors at once, hidden; ends when both are ready or on the clock
//            (a side that sent no layout gets the one the seed gives)
//   orders:  each side sends its order (contract 4) as often as it likes; ends when both are ready or
//            on the clock; a side that sent none this round repeats its last
//   resolve: the room resolves the round at once; this phase is the pages playing it back, and ends
//            when both say they're done, or at a cap
//   report:  its own short clock, or both ready; then the next round's orders
//   over:    a battery destroyed, a front collapsed, a surrender, or a seat gone past the grace period
// The room keeps every clock (`until`, ms since the epoch); pages only show them. A pause, asked by
// one side and accepted by the other, freezes the phase's clock; it lasts at least pauseMin, then
// either side may resume. A seat with no connection for `grace` forfeits ("left").
import {
  CRATER, FOG, RULES_VERSION, crater, makeMatch, makeTerrain, pieces, resolveRound, sectorsFor, seededLayout, surrender, toOrder, viewFor, whyNot, logsOf, outcomeFor
} from '../../games/attrition/src/rules.js'

export { RULES_VERSION }

export type Seat = 0 | 1
export type Phase = 'waiting' | 'setup' | 'orders' | 'resolve' | 'report' | 'over'
export type NationId = 'qasr' | 'dunes'
type Point = { x: number, z: number }

/** Match settings, in seconds; the creator may change the clocks within LIMITS. */
export interface Settings { setup: number, orders: number, report: number, playback: number, pauseMin: number, grace: number, size: number }
export const DEFAULTS: Settings = { setup: 90, orders: 30, report: 5, playback: 25, pauseMin: 15, grace: 60, size: 10240 }
export const LIMITS: Record<keyof Settings, [number, number]> = {
  setup: [30, 300], orders: [10, 120], report: [3, 30], playback: [10, 60], pauseMin: [5, 120], grace: [15, 300], size: [10240, 10240]
}
const CELL = 8 // metres between height samples, as the page draws it

/** A shell's flight as one side may see it, for playback. Tracks are [x, y, z] in map metres. */
export interface Flight {
  n: number
  track: number[][]
  playback: number
  seconds: number
  impact: Point | null
  /** only for your own shell: how it was laid, what it aimed at, what its path showed you */
  aim?: { az: number, el: number, charge: number }
  target?: Point
  seen?: { side: number, id: string }[]
}
/** The last resolve, as one side may see it. */
export interface Played {
  round: number
  wind: { speed: number, dir: number }
  mine: Flight | null
  theirs: Flight | null
  moved: { to: Point } | null
  collapsed: { side: number, segment: string }[]
}

interface Pause { state: 'none' | 'asked' | 'on', by: Seat | null, since: number, left: number }

export interface Game {
  rules: number
  id: string
  created: boolean
  settings: Settings
  seed: number
  /** the nation of each seat: the creator's pick, and the other */
  nations: [NationId, NationId]
  phase: Phase
  /** when the phase ends by itself; 0 while paused or with no clock */
  until: number
  ready: [boolean, boolean]
  layouts: [Record<string, Point> | null, Record<string, Point> | null]
  orders: [unknown, unknown]
  played: [boolean, boolean]
  match: any
  last: [Played | null, Played | null]
  pause: Pause
  /** a notice for both: who resumed, after a pause */
  resumed: { by: Seat, at: number } | null
  /** since when each seat has had no connection (0: connected, or not yet seated) */
  away: [number, number]
  started: number
  ended: number
  /** why the match ended, when nothing in the rules says (the rules changed under it) */
  note: string | null
}

const sideOf = (seat: Seat) => seat + 1
const other = (seat: Seat): Seat => seat === 0 ? 1 : 0
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function newGame(id: string, seed = Math.floor(Math.random() * 2 ** 31)): Game {
  return {
    rules: RULES_VERSION, id, created: false, settings: { ...DEFAULTS }, seed, nations: ['qasr', 'dunes'],
    phase: 'waiting', until: 0, ready: [false, false], layouts: [null, null], orders: [null, null], played: [false, false],
    match: null, last: [null, null], pause: { state: 'none', by: null, since: 0, left: 0 }, resumed: null,
    away: [0, 0], started: 0, ended: 0, note: null
  }
}

// ---------- the terrain: rebuilt from the seed and the craters whenever the room wakes ----------
const terrains = new Map<string, { t: any, craters: number }>()
export function terrainOf(game: Game) {
  const key = `${game.id}:${game.seed}`
  let it = terrains.get(key)
  if (!it) {
    terrains.clear() // one match per room
    it = { t: makeTerrain(game.seed, game.settings.size, CELL), craters: 0 }
    terrains.set(key, it)
  }
  const craters: Point[] = game.match?.craters ?? []
  for (; it.craters < craters.length; it.craters++) crater(it.t, craters[it.craters]!.x, craters[it.craters]!.z, CRATER.radius, CRATER.depth)
  return it
}

// ---------- phases ----------
const clock = (game: Game, now: number, seconds: number): Game => ({ ...game, until: now + seconds * 1000 })
function enter(game: Game, phase: Phase, now: number): Game {
  const g: Game = { ...game, phase, ready: [false, false], played: [false, false] }
  if (phase === 'setup') return clock(g, now, g.settings.setup)
  if (phase === 'orders') return clock({ ...g, orders: [null, null] }, now, g.settings.orders)
  if (phase === 'resolve') return clock(g, now, g.settings.playback)
  if (phase === 'report') return clock(g, now, g.settings.report)
  return { ...g, until: 0, ended: g.ended || now, pause: { state: 'none', by: null, since: 0, left: 0 } }
}

/** The creator sets the match up: their nation, and any clocks. */
export function create(game: Game, message: Record<string, unknown>): Game {
  if (game.created || game.phase !== 'waiting') return game
  const nation: NationId = message.nation === 'dunes' ? 'dunes' : 'qasr'
  const settings = { ...game.settings }
  const asked = (message.settings ?? {}) as Record<string, unknown>
  for (const k of Object.keys(LIMITS) as (keyof Settings)[]) {
    const v = Number(asked[k])
    if (asked[k] !== undefined && Number.isFinite(v)) settings[k] = Math.round(clamp(v, ...LIMITS[k]))
  }
  const seed = Number(message.seed) // the creator's map: the one they are looking at
  return {
    ...game, created: true, settings, nations: [nation, nation === 'qasr' ? 'dunes' : 'qasr'],
    seed: Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32 ? seed : game.seed
  }
}

function begin(game: Game, now: number): Game {
  const { t } = terrainOf(game)
  const sectors = sectorsFor(game.settings.size)
  const layouts = ([0, 1] as Seat[]).map(s => game.layouts[s] ?? seededLayout(game.seed, t, sectors[s]))
  const match = makeMatch({ seed: game.seed, size: game.settings.size, sides: sectors.map((sector: any, i: number) => ({ id: i + 1, sector, layout: layouts[i] })) })
  return enter({ ...game, match, started: now }, 'orders', now)
}

/** A layout from a page: every piece where whyNot allows it in that seat's sector, or null. */
export function checkLayout(game: Game, seat: Seat, raw: unknown): Record<string, Point> | null {
  if (!raw || typeof raw !== 'object') return null
  const { t } = terrainOf(game)
  const sector = sectorsFor(game.settings.size)[seat]
  const placed: any[] = [], out: Record<string, Point> = {}
  for (const p of pieces()) {
    const q = (raw as Record<string, any>)[p.id]
    const x = Number(q?.x), z = Number(q?.z)
    if (!Number.isFinite(x) || !Number.isFinite(z) || whyNot(t, sector, p, x, z, placed)) return null
    out[p.id] = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 }
    placed.push({ ...p, x, z })
  }
  return out
}

/** An order from a page, checked: the controller's shape and ranges, points on the map, only target keys this side may know. */
export function checkOrder(game: Game, seat: Seat, raw: unknown) {
  if (!raw || typeof raw !== 'object' || !game.match) return null
  const side = game.match.sides.find((s: any) => s.id === sideOf(seat))
  const o = toOrder(raw as Record<string, unknown>, side.lastOrder)
  const size = game.settings.size, inMap = (p: Point | null) => p && { x: clamp(p.x, 0, size), z: clamp(p.z, 0, size) }
  const known = new Set(side.priorities as string[]) // the side's own list: what it has seen, and the front
  return {
    ...o,
    manual: inMap(o.manual), move: inMap(o.move),
    priorities: o.priorities ? o.priorities.filter((k: string) => known.has(k)) : null
  }
}

/** Every point of a track inside `box` (a sector), kept or dropped together with its neighbours in order. */
const inside = (p: number[], sector: { x0: number, x1: number }) => p[0]! >= sector.x0 && p[0]! <= sector.x1
const near = (p: number[], q: Point | null, r: number) => !!q && Math.hypot(p[0]! - q.x, p[2]! - q.z) <= r
const short = (track: number[][]) => track.map(p => p.map(v => Math.round(v * 10) / 10))

/**
 * What one side sees of the other's shell: only the part over its own sector, or within FOG.impact
 * of where it burst (the spotters see it come down), and never any of it over the shooter's own
 * sector, so no track leads back to their battery.
 */
export function incomingPart(track: number[][], impact: Point | null, mine: { x0: number, x1: number }, theirs: { x0: number, x1: number }) {
  return track.filter(p => !inside(p, theirs) && (inside(p, mine) || near(p, impact, FOG.impact)))
}

function resolve(game: Game, now: number): Game {
  const { t } = terrainOf(game)
  const match = structuredClone(game.match)
  const orders: Record<number, unknown> = {}
  for (const s of [0, 1] as Seat[]) if (game.orders[s]) orders[sideOf(s)] = game.orders[s]
  const result: any = resolveRound(match, t, orders) // the rules are untyped JavaScript
  terrainOf({ ...game, match }) // the round's craters are dug already: count them
  const sectors = sectorsFor(game.settings.size)
  const last = ([0, 1] as Seat[]).map((seat): Played => {
    const side = sideOf(seat)
    const mine = result.shots.find((f: any) => f.side === side), theirs = result.shots.find((f: any) => f.side !== side)
    let them: Flight | null = null
    if (theirs) {
      const part = incomingPart(theirs.track, theirs.impact, sectors[seat], sectors[other(seat)])
      const share = theirs.track.length ? part.length / theirs.track.length : 0
      them = part.length > 1 ? { n: theirs.n, track: short(part), playback: Math.max(1.5, theirs.playback * share), seconds: theirs.seconds * share, impact: theirs.impact && { x: theirs.impact.x, z: theirs.impact.z } } : null
    }
    return {
      round: result.round, wind: result.wind,
      mine: mine ? {
        n: mine.n, track: short(mine.track), playback: mine.playback, seconds: mine.seconds,
        impact: mine.impact && { x: mine.impact.x, z: mine.impact.z }, aim: { ...mine.aim }, target: { ...mine.order.target },
        seen: mine.seen.map((x: any) => ({ side: x.side, id: x.id }))
      } : null,
      theirs: them,
      moved: result.moves[side] ? { to: { ...result.moves[side].to } } : null,
      collapsed: (result.front.collapsed ?? []).map((c: any) => ({ side: c.side, segment: c.segment }))
    }
  }) as [Played, Played]
  const g = enter({ ...game, match, last }, 'resolve', now)
  return match.outcome ? enter(g, 'over', now) : g
}

function next(game: Game, now: number): Game {
  if (game.phase === 'setup') return begin(game, now)
  if (game.phase === 'orders') return resolve(game, now)
  if (game.phase === 'resolve') return enter(game, 'report', now)
  if (game.phase === 'report') return enter(game, 'orders', now)
  return game
}

/** Ends the match for a seat that gave up or left: the other side wins. */
function concede(game: Game, seat: Seat, reason: 'surrender' | 'left', now: number): Game {
  if (game.phase === 'over' || game.phase === 'waiting') return game
  const g = game.match ? game : begin(game, now) // gone during setup: the seed's layouts, then out
  const match = structuredClone(g.match)
  surrender(match, sideOf(seat), reason)
  return enter({ ...g, match }, 'over', now)
}

const moving = (game: Game) => ['setup', 'orders', 'resolve', 'report'].includes(game.phase)

/** A seated player's message. Returns the same object when it changes nothing. */
export function apply(game: Game, seat: Seat, message: Record<string, unknown>, now: number): Game {
  const type = message.type
  if (type === 'create') return seat === 0 ? create(game, message) : game
  if (type === 'surrender') return concede(game, seat, 'surrender', now)
  if (type === 'pause') {
    if (!moving(game) || game.pause.state !== 'none') return game
    return { ...game, pause: { state: 'asked', by: seat, since: now, left: 0 } }
  }
  if (type === 'pause-answer') {
    if (game.pause.state !== 'asked' || game.pause.by === seat) return game
    if (!message.accept) return { ...game, pause: { state: 'none', by: null, since: 0, left: 0 } }
    return { ...game, until: 0, pause: { state: 'on', by: game.pause.by, since: now, left: Math.max(0, game.until - now) } }
  }
  if (type === 'resume') {
    if (game.pause.state === 'asked' && game.pause.by === seat) return { ...game, pause: { state: 'none', by: null, since: 0, left: 0 } } // withdrawn
    if (game.pause.state !== 'on' || now < game.pause.since + game.settings.pauseMin * 1000) return game
    return { ...game, until: now + game.pause.left, pause: { state: 'none', by: null, since: 0, left: 0 }, resumed: { by: seat, at: now } }
  }
  if (game.pause.state === 'on') return game // everything else waits for the resume
  if (type === 'layout' && game.phase === 'setup') {
    const layout = checkLayout(game, seat, message.layout)
    if (!layout) return game
    const layouts = [...game.layouts] as Game['layouts']; layouts[seat] = layout
    return { ...game, layouts }
  }
  if (type === 'order' && game.phase === 'orders') {
    const order = checkOrder(game, seat, message.order)
    if (!order) return game
    const orders = [...game.orders] as Game['orders']; orders[seat] = order
    return { ...game, orders }
  }
  if (type === 'played' && game.phase === 'resolve') {
    const played = [...game.played] as Game['played']; played[seat] = true
    const g = { ...game, played }
    return played[0] && played[1] ? next(g, now) : g
  }
  if (type === 'ready' && moving(game) && game.phase !== 'resolve') {
    if (game.ready[seat]) return game
    const ready = [...game.ready] as Game['ready']; ready[seat] = true
    const g = { ...game, ready }
    return ready[0] && ready[1] ? next(g, now) : g
  }
  return game
}

/** The clocks: a phase that has run out moves on; a seat away past the grace period forfeits. */
export function tick(game: Game, now: number): Game {
  for (const s of [0, 1] as Seat[]) if (game.away[s] && moving(game) && now >= game.away[s] + game.settings.grace * 1000) return concede(game, s, 'left', now)
  let g = game
  // a match from older rules can't go on with these: it ends, a draw
  if (moving(g) && g.rules !== RULES_VERSION) return { ...enter(g, 'over', now), note: 'the game was updated during the match' }
  for (let i = 0; i < 4 && moving(g) && g.until && now >= g.until && g.pause.state !== 'on'; i++) g = next(g, Math.max(now, g.until))
  return g
}

/** Who is connected: setup starts once the creator has set up and both are here; the grace clock runs for whoever is gone. */
export function presence(game: Game, here: [boolean, boolean], now: number): Game {
  let g = game
  const away: [number, number] = [here[0] ? 0 : (g.away[0] || now), here[1] ? 0 : (g.away[1] || now)]
  if (g.phase === 'waiting') away[0] = away[1] = 0
  if (away[0] !== g.away[0] || away[1] !== g.away[1]) g = { ...g, away }
  if (g.phase === 'waiting' && g.created && here[0] && here[1]) g = enter(g, 'setup', now)
  return g
}

/** When the room must wake: the phase's clock, or a grace period ending. */
export function wakeAt(game: Game): number | null {
  const times: number[] = []
  if (moving(game) && game.until && game.pause.state !== 'on') times.push(game.until)
  for (const s of [0, 1] as Seat[]) if (game.away[s] && moving(game)) times.push(game.away[s] + game.settings.grace * 1000)
  return times.length ? Math.min(...times) : null
}

/** What a seated player may see; null for a watcher (nothing hidden goes to anyone else, even after the end). */
export function view(game: Game, seat: Seat | null, now: number) {
  if (seat === null) return null
  const side = sideOf(seat)
  return {
    rules: game.rules, now, created: game.created, settings: game.settings, seed: game.seed,
    phase: game.phase, until: game.until, side, seat,
    nation: game.nations[seat], theirNation: game.nations[other(seat)],
    ready: { mine: game.ready[seat], theirs: game.ready[other(seat)] },
    played: { mine: game.played[seat], theirs: game.played[other(seat)] },
    pause: { state: game.pause.state, mine: game.pause.by === seat, until: game.pause.state === 'on' ? game.pause.since + game.settings.pauseMin * 1000 : 0, left: game.pause.left },
    resumed: game.resumed && { byMe: game.resumed.by === seat, at: game.resumed.at },
    away: { mine: game.away[seat] ? game.away[seat] + game.settings.grace * 1000 : 0, theirs: game.away[other(seat)] ? game.away[other(seat)] + game.settings.grace * 1000 : 0 },
    layoutIn: !!game.layouts[seat],
    view: game.match ? viewFor(game.match, side, Math.max(0, game.until - now)) : null,
    last: game.last[seat],
    outcome: game.match ? outcomeFor(game.match, side) : null,
    note: game.note
  }
}

/** The match's record for R2 and D1, once it is over. */
export function record(game: Game) {
  const logs = logsOf(game.match)
  const o = game.match.outcome
  const reasons = Object.values(o?.why ?? {}).filter(Boolean)
  return {
    file: { rulesVersion: game.rules, settings: game.settings, nations: game.nations, inputLog: logs.inputs, eventLog: logs.events, outcome: o, note: game.note },
    row: {
      id: game.id, started: game.started, ended: game.ended, nations: `${game.nations[0]} v ${game.nations[1]}`,
      result: !o ? 'none' : o.winner === null ? 'draw' : `side ${o.winner} won`,
      reason: game.note ? 'rules' : String(reasons[0] ?? (o?.winner === null ? 'both out' : 'unknown')),
      rounds: o?.round ?? game.match.round, rules_version: game.rules
    }
  }
}
