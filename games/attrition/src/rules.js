// The rules: everything the page and the match room (rooms/src/attrition.ts)
// both run, from one place, so a match between two people is resolved by the
// same code as one against the AI. Plain JavaScript with no Babylon and no
// DOM (scripts/check.mjs fails if either sneaks into anything imported from
// here); the rooms Worker bundles these files where they are.
//
// RULES_VERSION goes with every message the room sends; a page whose own
// differs reloads, and a match keeps the version it started on. Raise it
// whenever a change here would make a page and a room disagree.
export const RULES_VERSION = 1

export {
  CONTRACT, CRATER, MOVE, FOG, FIRE, RANK, SEEN,
  toOrder, makeMatch, viewFor, resolveRound, surrender, outcomeFor, logsOf, visibleTo,
} from './controller.js'
export { makeTerrain, crater, heightAt, seedFrom, random } from './terrain.js'
export { sectorsFor, seededLayout, pieces, whyNot, segmentOf, nameOf, KINDS, SEGMENTS } from './layout.js'
export { windFor, playbackFor } from './ballistics.js'
