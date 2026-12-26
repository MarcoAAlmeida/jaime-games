// The map camera's arithmetic, apart from Babylon and the DOM so the checks
// can run it: the compass azimuth it looks along, the readout under the
// compass (enough to rebuild a screenshot's view), the view a match starts
// on, and what two fingers on the map mean.
//
// Azimuths are the battery's: 0 looks north, 90 east. Tilt is degrees from
// straight down. Positions are centred on the map (−half..half).
const RAD = Math.PI / 180
export const FOV = 0.8 // radians, top to bottom of the screen

/** Babylon's alpha as the azimuth the camera looks along, 0..360, and back. */
export const azimuthOf = alpha => (((-alpha / RAD - 90) % 360) + 360) % 360
export const alphaOf = az => -Math.PI / 2 - az * RAD

// ---------- the readout ----------
/** The mark for a place on the map, drawn (few fonts have ⌖): the readout's, and SHOW ON MAP's. */
export const SPOT = '<svg class="spot" viewBox="-8 -8 16 16" width="11" height="11" aria-hidden="true"><path d="M0 -7.5V-2.5M0 7.5V2.5M-7.5 0H-2.5M7.5 0H2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle r="5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>'
const minus = t => t.replace('-', '−')
/** One line that rebuilds the view: `AZ 90° · TILT 38° · R 9.1 KM · ⌖ −2.10, 0.40` (the target in km from the map's centre, east and north). */
export function readout({ az, tilt, radius, x, z }) {
  const near = radius < 1000, d = near ? 3 : 2 // closer in, the target needs the metre
  const fix = v => { const t = (v / 1000).toFixed(d); return Number(t) === 0 ? (0).toFixed(d) : minus(t) }
  return `AZ ${Math.round(az) % 360}° · TILT ${Math.round(tilt)}° · R ${near ? `${Math.round(radius)} M` : `${(radius / 1000).toFixed(1)} KM`} · ⌖ ${fix(x)}, ${fix(z)}`
}
/** The view a readout names ({ az, tilt, radius, x, z }, degrees and metres), or null. Also takes just its five numbers, commas between, for ?view=. */
export function viewFrom(text) {
  const t = String(text || '').replaceAll('−', '-')
  const n = (t.match(/-?\d+(?:\.\d+)?/g) || []).map(Number)
  if (n.length !== 5) return null
  return { az: n[0], tilt: n[1], radius: / M\b/.test(t) ? n[2] : n[2] * 1000, x: n[3] * 1000, z: n[4] * 1000 }
}

// ---------- the starting view ----------
export const START = {
  tilt: 50, // degrees from straight down
  margin: { top: 50, bottom: 14, side: 62 }, // px kept clear: the top band, the edge, the advisors' chips (and as much on the right)
}
/**
 * The view a match starts on, on a screen `w` × `h` px: from behind side
 * `side`'s own sector, looking straight across the front, the whole board in
 * frame. Side 2's mirrors side 1's.
 */
export function startView({ size, side, w, h, tilt = START.tilt, margin = START.margin }) {
  const half = size / 2, S = Math.sin(tilt * RAD), C = Math.cos(tilt * RAD), T = Math.tan(FOV / 2)
  const top = 1 - 2 * margin.top / h, bottom = -1 + 2 * margin.bottom / h, across = Math.max(0.2, 1 - 2 * margin.side / w) * T * w / h
  // a board edge `a` metres ahead of the centre, seen from R with the target `s` ahead: how high on screen (−1..1)
  const high = (a, s, R) => { const d = R + (a - s) * S; return d <= 0 ? -Infinity : (a - s) * C / (d * T) }
  const fits = R => {
    let lo = -half, hi = half // the target slides until the far edge touches the top of the clear area…
    for (let i = 0; i < 40; i++) { const s = (lo + hi) / 2; if (high(half, s, R) > top) lo = s; else hi = s }
    // …then the near edge has to be above the bottom, and its corners inside the sides
    return high(-half, hi, R) >= bottom && half / (R - (half + hi) * S) <= across ? hi : null
  }
  let lo = size * 0.3, hi = size * 4
  for (let i = 0; i < 40; i++) { const R = (lo + hi) / 2; if (fits(R) === null) lo = R; else hi = R }
  const ahead = fits(hi), east = side === 1 ? 1 : -1
  return { az: side === 1 ? 90 : 270, tilt, radius: hi, x: east * ahead, z: 0 }
}

// ---------- two fingers ----------
export const TWO = {
  start: 6, // px a finger moves before it counts
  alone: 26, // px one finger moves while the other stays put before that is a pinch or a twist
  steep: 1, // each finger's travel up or down is at least this many times its travel sideways (45°)
  even: 0.35, // the slower finger's travel up or down is at least this share of the faster one's
}
/**
 * What two fingers have done since the second came down: 'tilt' when both
 * move mostly up, or both mostly down; 'pinch' (zoom, twist and pan) for
 * anything else; null while it is too soon to say. The browser reports each
 * finger on its own, so one finger's first move says nothing yet about the
 * other: it waits for the second, or until the same finger has reported twice
 * running (`again`: the other is really still) and gone `alone` px. `a0`,
 * `b0`: where the fingers came down; `a`, `b`: where they are ({ x, y } in px).
 */
export function readTwo(a0, b0, a, b, again) {
  const p = { x: a.x - a0.x, y: a.y - a0.y }, q = { x: b.x - b0.x, y: b.y - b0.y }
  const far = Math.max(Math.hypot(p.x, p.y), Math.hypot(q.x, q.y)), slow = Math.min(Math.hypot(p.x, p.y), Math.hypot(q.x, q.y))
  if (far < TWO.start) return null
  const settled = again && far >= TWO.alone
  if (slow < TWO.start) return settled ? 'pinch' : null
  const steep = v => Math.abs(v.y) >= TWO.steep * Math.abs(v.x)
  if (!steep(p) || !steep(q) || Math.sign(p.y) !== Math.sign(q.y)) return 'pinch'
  const up = [Math.abs(p.y), Math.abs(q.y)]
  if (Math.min(...up) >= TWO.even * Math.max(...up)) return 'tilt'
  return settled ? 'pinch' : null
}
