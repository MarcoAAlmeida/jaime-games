// Runs with `npm test` (test/games.test.ts): the map is the seed's, every time.
import assert from 'node:assert/strict'
import { makeTerrain, seedFrom, crater, heightAt } from '../src/terrain.js'

const sum = t => t.height.reduce((a, h, i) => (a + h * ((i % 97) + 1)) % 1e9, 0)
const a = makeTerrain(seedFrom('dunes'), 1024, 8), b = makeTerrain(seedFrom('dunes'), 1024, 8)
assert.deepEqual(a.height, b.height, 'the same seed gives the same map')
assert.notEqual(sum(a), sum(makeTerrain(seedFrom('ridges'), 1024, 8)), 'another seed gives another map')
assert.ok(a.height.every(Number.isFinite), 'every height is a number')

let lo = Infinity, hi = -Infinity
for (const h of a.height) { lo = Math.min(lo, h); hi = Math.max(hi, h) }
let inBed = 0
for (let k = 0; k < a.marks.length; k += 2) if (a.marks[k] > 230) inBed++
const bed = inBed / (a.side * a.side)
assert.ok(bed > 0.01 && bed < 0.2, `one riverbed crosses the map (${(bed * 100).toFixed(1)}% of it)`)

const before = heightAt(a, 500, 500)
crater(a, 500, 500)
assert.ok(heightAt(a, 500, 500) < before - 3, 'a crater digs a bowl')
assert.ok(a.marks[(Math.round(500 / 8) * a.side + Math.round(500 / 8)) * 2 + 1] > 230, 'and scorches the ground')
console.log(`attrition: ok, heights ${lo.toFixed(1)} to ${hi.toFixed(1)} m, riverbed ${(bed * 100).toFixed(1)}% of the map`)
