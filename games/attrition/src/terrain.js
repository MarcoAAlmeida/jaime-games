// The desert, as numbers: heights on a square grid of samples `cell` metres
// apart, made from a seed, so the same seed always gives the same map. No
// Babylon here: this file can run in a worker or on the server later.
//
// The ground is built from layers: broad hills, a few sharp ridges, dune
// fields whose crests run across the wind, and one dry riverbed that
// meanders from one edge of the map to the other. Craters change it later.

/** A seed from the URL: digits are taken as they are, anything else is hashed. */
export function seedFrom(text) {
  if (/^\d{1,9}$/.test(text)) return Number(text) >>> 0
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619)
  return h >>> 0
}

/** mulberry32: small, fast, and the same in every browser. */
export function random(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GRAD = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]]
const fade = t => t * t * t * (t * (t * 6 - 15) + 10)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** Perlin gradient noise in 2D, about -0.7..0.7, from its own shuffle. */
function noise(rand) {
  const order = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]]
  }
  const perm = new Uint8Array(512)
  for (let i = 0; i < 512; i++) perm[i] = order[i & 255]
  const g = (i, j, dx, dy) => {
    const v = GRAD[perm[perm[i] + j] & 7]
    return v[0] * dx + v[1] * dy
  }
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y)
    const xf = x - X, yf = y - Y, xi = X & 255, yi = Y & 255
    const u = fade(xf), v = fade(yf)
    return lerp(lerp(g(xi, yi, xf, yf), g(xi + 1, yi, xf - 1, yf), u),
      lerp(g(xi, yi + 1, xf, yf - 1), g(xi + 1, yi + 1, xf - 1, yf - 1), u), v)
  }
}

function fbm(n, x, y, octaves) {
  let sum = 0, amp = 1, f = 1, norm = 0
  for (let o = 0; o < octaves; o++) {
    sum += amp * n(x * f, y * f)
    norm += amp
    amp *= 0.5
    f *= 2.03
  }
  return sum / norm
}

/**
 * A new map. `size` is its width in metres, `cell` the distance between
 * height samples. Returns the grid and what the colours need: the riverbed
 * mask and the scorch left by craters.
 */
export function makeTerrain(seed, size, cell) {
  const rand = random(seed)
  const hills = noise(rand), ridges = noise(rand), dunes = noise(rand), duneWarp = noise(rand), river = noise(rand)
  const n = Math.round(size / cell) // cells per side
  const side = n + 1 // samples per side
  const height = new Float32Array(side * side)
  const bed = new Float32Array(side * side) // 1 in the riverbed, 0 away from it
  const scorch = new Float32Array(side * side)

  const wind = rand() * Math.PI // dune crests run across this direction
  const cw = Math.cos(wind), sw = Math.sin(wind)
  const across = rand() < 0.5 // the river crosses the map along x or along z
  const riverShift = rand() * 100

  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const x = i * cell, z = j * cell
      // broad hills, and ridgelines only where a slow mask allows them
      let h = 28 * fbm(hills, x / 900, z / 900, 4)
      const ridgeLine = 1 - Math.abs(fbm(ridges, x / 650, z / 650, 3) * 1.6)
      h += 55 * ridgeLine ** 4 * smooth(-0.05, 0.3, hills(x / 2100 + 7.3, z / 2100))
      // dunes: crests across the wind, bent by noise, in patches
      const u = (x * cw + z * sw) / 38 + 4 * duneWarp(x / 260, z / 260)
      const field = smooth(-0.1, 0.35, dunes(x / 800, z / 800))
      h += 10 * (1 - Math.abs(Math.sin(u))) ** 1.6 * field
      // the dry riverbed: a channel along a meandering line across the map
      const along = across ? x : z, off = across ? z : x
      const line = size * (0.5 + 0.28 * river(along / size * 2.2 + riverShift, 0.5) + 0.06 * river(along / 180, 3.7))
      const d = Math.abs(off - line)
      const inBed = smooth(42, 14, d) // 1 on the bed floor, 0 beyond the banks
      const floor = 22 * fbm(hills, x / 3000, z / 3000, 2) - 9 // low and smooth, so the bed runs level-ish
      h = lerp(h, Math.min(h, floor), inBed)
      height[j * side + i] = h
      bed[j * side + i] = smooth(30, 10, d)
    }
  }
  return { seed, size, cell, n, side, height, bed, scorch }
}

/** Height at a point in map metres (0..size), between the samples. */
export function heightAt(t, x, z) {
  const fx = Math.min(Math.max(x / t.cell, 0), t.n - 1e-6), fz = Math.min(Math.max(z / t.cell, 0), t.n - 1e-6)
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j
  const h = t.height, s = t.side
  return lerp(lerp(h[j * s + i], h[j * s + i + 1], u), lerp(h[(j + 1) * s + i], h[(j + 1) * s + i + 1], u), v)
}

/**
 * Blows a crater at (x, z): a bowl `depth` deep and `radius` wide with a
 * low rim, and a scorch mark around it. Returns the range of samples it
 * changed, so only the chunks under it are rebuilt.
 */
export function crater(t, x, z, radius = 14, depth = 5) {
  const reach = radius * 1.8
  const i0 = Math.max(0, Math.floor((x - reach) / t.cell)), i1 = Math.min(t.n, Math.ceil((x + reach) / t.cell))
  const j0 = Math.max(0, Math.floor((z - reach) / t.cell)), j1 = Math.min(t.n, Math.ceil((z + reach) / t.cell))
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * t.side + i
      const d = Math.hypot(i * t.cell - x, j * t.cell - z) / radius
      if (d < 1) t.height[k] -= depth * (1 - d * d)
      else if (d < 1.35) t.height[k] += depth * 0.22 * Math.sin((d - 1) / 0.35 * Math.PI) // the thrown-up rim
      t.scorch[k] = Math.max(t.scorch[k], smooth(1.8, 0.6, d))
    }
  }
  return { i0, i1, j0, j1 }
}

// Palette: sand, pale dune crests, darker hollows, rock on steep faces, dry
// scrub on gentle low ground, cracked clay in the riverbed, soot for scorch.
const SAND = [0.91, 0.76, 0.53], CREST = [0.96, 0.84, 0.62], HOLLOW = [0.82, 0.64, 0.42]
const ROCK = [0.62, 0.45, 0.31], DARKROCK = [0.5, 0.36, 0.26], SCRUB = [0.66, 0.62, 0.38]
const CLAY = [0.79, 0.7, 0.58], SOOT = [0.2, 0.15, 0.12]

/** The colour of one triangle, from its height, slope and what lies there. */
export function triangleColor(t, avgHeight, slopeY, bedAmount, scorchAmount, jitter, out) {
  let c
  if (slopeY < 0.8) c = slopeY < 0.66 ? DARKROCK : ROCK
  else if (avgHeight > 30) c = CREST
  else if (avgHeight < -2 && bedAmount < 0.2 && jitter > 0.9) c = SCRUB
  else c = avgHeight < 4 ? HOLLOW : SAND
  const b = bedAmount, s = scorchAmount * 0.85, k = 0.97 + jitter * 0.05
  for (let a = 0; a < 3; a++) {
    let v = lerp(c[a], CLAY[a], b)
    v = lerp(v, SOOT[a], s)
    out[a] = Math.min(1, v * k)
  }
  return out
}
