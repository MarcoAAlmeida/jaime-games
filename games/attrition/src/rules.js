// The rules: everything the page and the match room (rooms/src/attrition.ts)
// both run, from one place, so a match between two people is resolved by the
// same code as one against the AI. Plain JavaScript with no Babylon and no
// DOM (scripts/check.mjs fails if either sneaks into anything imported from
// here); the rooms Worker bundles these files where they are.
//
// RULES_VERSION goes with every message the room sends; a page whose own
// differs reloads, and a match keeps the version it started on. Raise it
// whenever a change here would make a page and a room disagree, a unit
// card's value included (src/cards.js). 1: slices 3 to 4; 2: slice 5 (drones,
// range, driving, unit cards, the hex board); 3: barracks near the front, the
// drone's square loop, the primary skipping targets out of reach; 4: a
// stalemate after ROUND.max rounds, barracks within 2.4 km of the front; 5:
// the terraced hex ground, craters as marks, buildings on level ground; 6: the
// drone's FOLLOW order.
export const RULES_VERSION = 6

export {
  CONTRACT, CRATER, FIRE, RANK, SEEN, DRONE_ORDERS,
  toOrder, makeMatch, viewFor, playedFor, resolveRound, surrender, outcomeFor, logsOf, visibleTo, patternFor, supplied, moveGoal,
} from './controller.js'
export { CARDS, ROUND, BOARD, antiDroneChance, reachOnFlat, roundSeconds } from './cards.js'
export { gridFor, hexAt, centreOf, neighbours, hexDistance, hexesWithin, groundOf, groundAt } from './hex.js'
export { makeTerrain, heightAt, seedFrom, random, TILE } from './terrain.js'
export { sectorsFor, seededLayout, pieces, whyNot, segmentOf, bandOf, nameOf, KINDS, SEGMENTS } from './layout.js'
export { windFor, playbackFor } from './ballistics.js'
