// Crew gunnery: the crew solves the shot, and you can see it walking its
// shells in (see "Crew gunnery" in the concept). The same code aims your
// battery and the enemy's. No Babylon and no DOM, and no randomness of its
// own: it draws from the random-number source it is given, which the match
// makes from the seed, so the same seed and orders give the same shots.
//
// The model: the crew aims at the target plus an error. On the first shot
// at a spot the error grows with distance; each further shot at the same
// spot from the same place comes in by the level's `close` factor, landing
// long and short in turn (a bracket). A battery that didn't move last round
// gets a better solution (`stationary`); moving starts the bracket again.
// The crew reads the wind with the level's `windRead` chance; when it
// doesn't, it aims as if there were none and the wind carries the shell
// off. A stationary battery's `sure`-th shot at a spot is exact, so it
// always hits by then; and any shot has a slim `luck` chance to be exact.
//
// Every number is here, to tune by simulating many rounds headless
// (`npm run tune -w games/attrition`) before anyone plays them.
import { solve, aimAt, STILL } from './ballistics.js'

export const CREW = {
  levels: [ // xp: experience needed; windRead: chance the wind is read; close: the miss left after each shot; sure: a stationary battery hits by this shot
    { name: 'green', xp: 0, windRead: 0.3, close: 0.55, sure: 7 },
    { name: 'trained', xp: 6, windRead: 0.45, close: 0.5, sure: 6 },
    { name: 'seasoned', xp: 15, windRead: 0.6, close: 0.45, sure: 5 },
    { name: 'veteran', xp: 28, windRead: 0.75, close: 0.4, sure: 4 },
    { name: 'elite', xp: 45, windRead: 0.9, close: 0.33, sure: 3 },
  ],
  firstMiss: { base: 60, perKm: 40 }, // metres along the line of fire on a first shot: base, plus this much per km to the target
  spread: [0.7, 1], // the first miss is this share of that, at random
  across: 0.2, // and a share of it this big falls left or right of the line
  stationary: 0.5, // a battery that didn't move last round: its error is this share
  luck: { near: 0.05, perKm: 0.005, least: 0.005 }, // the chance of an exact shot: near, less per km, never under least
  elevation: 40, // degrees: the crew fires at this elevation
}

/** The crew's level for its experience. */
export function levelFor(xp) {
  let at = 0
  CREW.levels.forEach((l, i) => { if (xp >= l.xp) at = i })
  return { index: at, ...CREW.levels[at] }
}

const keyOf = p => `${Math.round(p.x)},${Math.round(p.z)}`
const sameBracket = (bracket, from, target, moved) =>
  !!bracket && !moved && bracket.key === keyOf(target) && bracket.from.x === from.x && bracket.from.z === from.z

/**
 * What the crew can say before it fires at `target` from `from`: which shot
 * of the bracket this is, about how far it will miss (wind aside), and
 * whether it is sure to hit. No randomness: an outlook, for the panel.
 */
export function outlook({ from, target, xp, moved, bracket }) {
  const level = levelFor(xp), d = Math.hypot(target.x - from.x, target.z - from.z) / 1000
  const same = sameBracket(bracket, from, target, moved)
  const k = same ? bracket.shots + 1 : 1
  const raw = same ? Math.hypot(bracket.raw.along, bracket.raw.across) : (CREW.firstMiss.base + CREW.firstMiss.perKm * d) * (CREW.spread[0] + CREW.spread[1]) / 2
  const sure = !moved && k >= level.sure
  const expected = sure ? 0 : raw * level.close ** (k - 1) * (moved ? 1 : CREW.stationary)
  return { k, level, expected, sure, sureBy: moved ? null : level.sure }
}

/**
 * The crew's firing solution. `from`, `target`: map metres; `wind`: the
 * round's; `moved`: whether the battery moved last round; `bracket`: the
 * crew's last bracket (null at first); `rnd`: the match's random source;
 * `override`: { az, el, charge } to fire with instead (any of them null: the crew's), or null.
 * Returns { aim: { az, el, charge }, bracket, shot: { k, level, error, windRead, lucky, sure } }.
 */
export function crewAim(terrain, { from, target, wind, xp, moved, bracket, rnd, override = null }) {
  // the same draws every time, whichever are used, so one shot never shifts the next
  const r = { spread: rnd(), along: rnd(), across: rnd(), luck: rnd(), wind: rnd() }
  const level = levelFor(xp), d = Math.hypot(target.x - from.x, target.z - from.z)
  const same = sameBracket(bracket, from, target, moved)
  const k = same ? bracket.shots + 1 : 1
  let raw = same ? bracket.raw : null
  if (!raw) {
    const size = (CREW.firstMiss.base + CREW.firstMiss.perKm * d / 1000) * (CREW.spread[0] + r.spread * (CREW.spread[1] - CREW.spread[0]))
    raw = { along: size * (r.along < 0.5 ? -1 : 1), across: size * CREW.across * (r.across < 0.5 ? -1 : 1) }
  }
  const luck = Math.max(CREW.luck.least, CREW.luck.near - CREW.luck.perKm * d / 1000)
  const lucky = r.luck < luck, sure = !moved && k >= level.sure
  const exact = lucky || sure
  const share = exact ? 0 : level.close ** (k - 1) * (moved ? 1 : CREW.stationary)
  const along = raw.along * (-1) ** (k - 1) * share, across = raw.across * share // long, short, long…
  const windRead = exact || r.wind < level.windRead
  // the point the crew actually lays the gun on: the target, off by its error
  const ux = (target.x - from.x) / (d || 1), uz = (target.z - from.z) / (d || 1)
  const point = { x: target.x + ux * along + uz * across, z: target.z + uz * along - ux * across }
  const el = aimAt(from, point, CREW.elevation).charge < 100 ? CREW.elevation : 45 // a far target: the crew goes up to 45°, the gun's longest
  const sol = solve(terrain, from, point, windRead ? wind : STILL, el)
  const r2 = v => Math.round(v * 100) / 100
  return {
    aim: { az: r2(override?.az ?? sol.az), el: r2(override?.el ?? sol.el), charge: r2(override?.charge ?? sol.charge) },
    bracket: { key: keyOf(target), from: { x: from.x, z: from.z }, shots: k, raw },
    shot: { k, level: level.name, error: Math.round(Math.hypot(along, across)), windRead, lucky, sure },
  }
}
