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
const bed = a.bed.filter(v => v > 0.9).length / a.bed.length
assert.ok(bed > 0.01 && bed < 0.2, `one riverbed crosses the map (${(bed * 100).toFixed(1)}% of it)`)

const before = heightAt(a, 500, 500)
crater(a, 500, 500)
assert.ok(heightAt(a, 500, 500) < before - 3, 'a crater digs a bowl')
assert.ok(a.scorch[Math.round(500 / 8) * a.side + Math.round(500 / 8)] > 0.9, 'and scorches the ground')
console.log(`attrition: ok, heights ${lo.toFixed(1)} to ${hi.toFixed(1)} m, riverbed ${(bed * 100).toFixed(1)}% of the map`)
